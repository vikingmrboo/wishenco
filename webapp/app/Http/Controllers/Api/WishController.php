<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Condition;
use App\Models\Wish;
use App\Services\GameService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class WishController extends Controller
{
    public function __construct(private readonly GameService $game)
    {
    }

    /**
     * POST /api/v1/wish/create
     * Тело: {"parentId": null, "title": "Пить"}.
     * parentId = null — новое действие (корневое желание), иначе — вариант ответа на вопрос.
     * Шаблон пишется в базу; выбор в партии остаётся в кэше.
     * Ошибка — HTTP 400 {"message": "..."}.
     * Успех — HTTP 200 {"id": 22, "title": "..."}
     */
    public function create(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'parentId' => ['nullable', 'integer', 'exists:wishes,id'],
            'title' => ['required', 'string', 'min:2', 'max:255'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => $validator->errors()->first(),
            ], 400);
        }

        $parentId = $request->input('parentId');

        // Корень запоминает способ исполнения партии: вишенка делает сама
        // («что делает») или действие над вишенкой («что делать»).
        // Ребёнок наследует способ корня; страховка — false (NOT NULL DEFAULT false).
        $byCherry = $parentId === null
            ? (bool) ($this->game->state()['byCherry'] ?? false)
            : (Wish::find($parentId)->by_cherry ?? false);

        $wish = Wish::create([
            'parent_id' => $parentId,
            'title' => trim($request->input('title')),
            'chosen' => false,
            'by_cherry' => $byCherry,
        ]);

        return response()->json([
            'id' => $wish->id,
            'title' => $wish->title,
        ]);
    }

    /**
     * POST /api/v1/wish/make
     * Тело: {"id": 10} — id выбранного действия, вопроса или ответа.
     * В ответе wish — всегда выбранный узел, wishes — его прямые потомки.
     * Выбор хранится в кэше; ход передаётся следующему не-вишенке.
     */
    public function make(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id' => ['required', 'integer', 'exists:wishes,id'],
        ]);

        $wish  = Wish::findOrFail($data['id']);
        $state = $this->game->state();

        // Действие должно соответствовать способу исполнения, выбранному в партии:
        // корень «делает вишенка» не выбирается после «На вишенке» и наоборот.
        if ($wish->parent_id === null
            && (bool) $wish->by_cherry !== (bool) $state['byCherry']) {
            return response()->json([
                'message' => 'Это действие не подходит к выбранному способу исполнения',
            ], 400);
        }

        if ($wish->parent_id === null) {
            // Выбрано действие (корневое желание) — новое дерево, ответы сбрасываются.
            $state['selectedWishId'] = $wish->id;
            $state['chosenWishId']   = $wish->id;
            $state['answers']        = [];
        } elseif ((int) $wish->parent_id === (int) $state['selectedWishId']) {
            // Выбран вопрос дерева — сам выбор никуда не пишется.
        } else {
            // Выбран ответ на вопрос: фиксируем его в кэше.
            // Переписываем ключ с конца массива, чтобы порядок $answers
            // всегда отражал последний выбор пользователя.
            unset($state['answers'][$wish->parent_id]);
            $state['answers'][$wish->parent_id] = $wish->id;
        }

        // Если вопросов у корня нет вовсе или все закрыты — переходим к условиям исполнения.
        $hasOpenQuestions = Wish::where('parent_id', $state['selectedWishId'])
            ->get()
            ->contains(fn (Wish $q) => !isset($state['answers'][$q->id]));

        if (!$hasOpenQuestions && $wish->parent_id !== null) {
            $state['stage'] = 'exec';
        }

        $this->game->putState($state);
        $this->game->nextTurn();

        $wishes = Wish::where('parent_id', $wish->id)->orderBy('id')->get();

        return response()->json($this->makeResponse(
            $wish,
            $wishes->map(fn (Wish $w) => $this->game->wishShape($w))->values()->all(),
            $wishes->isEmpty()
        ));
    }

    /**
     * POST /api/v1/wish/add
     * Тело: {"parentId": 10, "title": "Что пьёт?"} — новый дополнительный вопрос (шаблон в базе).
     * Ход передаётся следующему игроку, который отвечает на вопрос вариантами.
     */
    public function add(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'parentId' => ['required', 'integer', 'exists:wishes,id'],
            'title' => ['required', 'string', 'min:2', 'max:255'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => $validator->errors()->first(),
            ], 400);
        }

        // Вопрос наследует способ исполнения от своего корня.
        $parent = Wish::find($request->input('parentId'));

        $question = Wish::create([
            'parent_id' => $request->input('parentId'),
            'title' => trim($request->input('title')),
            'chosen' => false,
            'by_cherry' => $parent->by_cherry ?? false,
        ]);

        $this->game->nextTurn();

        return response()->json($this->makeResponse($question, [], false));
    }

    /**
     * GET /api/v1/wish/conditions/list?wishId=10
     * Условия-шаблоны исполнения (trigger = true) из базы + вишенки текущей партии из кэша.
     */
    public function conditionsList(Request $request): JsonResponse
    {
        $request->validate([
            'wishId' => ['required', 'integer', 'exists:wishes,id'],
        ]);

        return response()->json([
            'conditions' => Condition::query()->where('trigger', 1)->orderBy('id')->get()
                ->map(fn (Condition $c) => [
                    'id'      => $c->id,
                    'title'   => $c->title,
                    'trigger' => (bool) $c->trigger,
                ])
                ->all(),
            'cherries' => $this->game->cherries(),
        ]);
    }

    /**
     * POST /api/v1/wish/condition/set
     * Тело: {"conditions": [{"userId": 5, "conditionId": 10}, {"userId": null, "conditionId": 10}]}
     * userId = null — общее условие; {"conditions": []} — ход без условия (валидно).
     * Условия партии хранятся в кэше. Ответ переводит игру к условию завершения,
     * в каталоге conditions — только условия завершения (trigger = false).
     */
    public function setCondition(Request $request): JsonResponse
    {
        $conditions = $this->validateConditions($request);
        if ($conditions === null) {
            return response()->json([
                'message' => 'Некорректный список условий',
            ], 400);
        }

        $state = $this->game->state();

        if (!$state['selectedWishId']) {
            return response()->json(['message' => 'Желание не выбрано'], 400);
        }

        $rows = [];
        $triggerConditions = [];

        foreach ($conditions as $row) {
            if (empty($row['conditionId'])) {
                continue;
            }

            $rows[] = [
                'userId'      => isset($row['userId']) && $row['userId'] !== null
                    ? (int) $row['userId'] : null,
                'conditionId' => (int) $row['conditionId'],
            ];

            $condition = Condition::find($row['conditionId']);
            if ($condition && $condition->trigger) {
                $user = !empty($row['userId'])
                    ? collect($this->game->getUsers())->firstWhere('id', (int) $row['userId'])
                    : null;

                $triggerConditions[] = [
                    'userName' => $user ? $user['name'] : 'Общее условие',
                    'title'    => $condition->title,
                ];
            }
        }

        $state['conditions']['exec'] = $rows;

        if ($state['stage'] === 'exec') {
            $state['stage'] = 'finish';
        }
        $this->game->putState($state);
        $this->game->nextTurn();

        return response()->json([
            'user'              => $this->game->currentUser(),
            'triggerConditions' => $triggerConditions,
            'cherries'          => $this->game->cherries(),
            // Каталог для слайда условия завершения: только trigger = false.
            'conditions'        => Condition::query()
                ->where('trigger', false)
                ->orderBy('id')
                ->get()
                ->map(fn (Condition $c) => $this->game->conditionShape($c))
                ->values()
                ->all(),
        ]);
    }

    /**
     * POST /api/v1/wish/complete
     * Тело такое же, как у /wish/condition/set; {"conditions": []} валидно —
     * значит, условий завершения нет. Условия завершения запоминаются в кэше,
     * затем возвращается итог партии. События (conditions) собираются
     * ТОЛЬКО из исполнительных условий партии (trigger = true), сохранённых
     * в /wish/condition/set — присланное тело на события не влияет.
     *
     * Условие выхода (trigger = false): если в присланном списке есть строка
     * с userId = null — оно общее и отдаётся одним блоком в поле finishGeneral,
     * без повтора по игрокам. Разделённые условия собираются только по вишенкам.
     */
    public function complete(Request $request): JsonResponse
    {
        $finishRows = $this->validateConditions($request);
        if ($finishRows === null) {
            return response()->json([
                'message' => 'Некорректный список условий',
            ], 400);
        }

        $state = $this->game->state();
        $root = Wish::find($state['selectedWishId']);

        if (!$root) {
            return response()->json(['message' => 'Желание не выбрано'], 400);
        }

        // Условия завершения — только в кэш, на события не влияют.
        $state['conditions']['finish'] = $finishRows;
        $state['stage'] = 'done';
        $this->game->putState($state);

        // События — строго из исполнительных условий партии (trigger = true).
        $execRows = $state['conditions']['exec'] ?? [];

        $execConditions = Condition::query()
            ->whereIn('id', collect($execRows)->pluck('conditionId')->unique()->all())
            ->where('trigger', true)
            ->get()
            ->keyBy('id');

        // Условия выхода (trigger = false): одним запросом к базе.
        $finishConditions = Condition::query()
            ->whereIn('id', collect($finishRows)->pluck('conditionId')->unique()->all())
            ->where('trigger', false)
            ->get()
            ->keyBy('id');

        /** Условие выхода игрока: персональное (по userId) или общее (userId = null). */
        $finishFor = function (int $userId) use ($finishRows, $finishConditions): ?Condition {
            $row = collect($finishRows)->firstWhere('userId', $userId)
                ?? collect($finishRows)->firstWhere('userId', null);
            if (!$row) {
                return null;
            }

            $condition = $finishConditions[$row['conditionId']] ?? null;

            return $condition && !$condition->trigger ? $condition : null;
        };

        $action = $this->actionTitle($root);
        // byCherry = false — исполнение направлено на вишенку: префикс добавляет
        // бэкенд, чтобы действие приходило одинаковым в условиях и в действиях.
        if ($state['byCherry'] === false) {
            $action = 'На вишенке ' . $action;
        }

        $conditions = [];
        $actions = [];

        foreach ($this->game->cherries() as $cherry) {
            $finish      = $finishFor((int) $cherry['id']);
            $finishShape = $finish ? $this->game->conditionShape($finish) : null;

            $row = collect($execRows)->firstWhere('userId', (int) $cherry['id'])
                ?? collect($execRows)->firstWhere('userId', null);

            if ($row) {
                $condition = $execConditions[$row['conditionId']] ?? null;
                // Двойная защита: даже если что-то протекло мимо SQL-фильтра,
                // trigger = false отсекается на уровне сборки массива.
                if ($condition && $condition->trigger) {
                    $conditions[] = [
                        'user'      => $cherry,
                        'condition' => $this->game->conditionShape($condition),
                        'action'    => $action,
                        'finish'    => $finishShape,
                    ];
                }
            }

            $actions[] = [
                'user'   => $cherry,
                'action' => $action,
                'finish' => $finishShape,
            ];
        }

        // Галочка «сохранить события» с экрана условия исполнения: события
        // уходят в кэш — туда же, где живёт набор игроков. Условие выхода
        // к этому моменту уже известно, сохраняем вместе с ним. База не
        // используется: пилюли живут только в сессии кэша.
        if ($request->boolean('saveEvents') && $conditions) {
            $this->game->saveEvents(array_map(
                fn (array $c) => [
                    'user'      => ['id' => $c['user']['id'], 'name' => $c['user']['name']],
                    'condition' => ['id' => $c['condition']['id'], 'title' => $c['condition']['title']],
                    'action'    => $c['action'],
                    'finish'    => $c['finish']
                        ? ['id' => $c['finish']['id'], 'title' => $c['finish']['title']]
                        : null,
                ],
                $conditions
            ));
        }

        // Общее условие выхода: есть строка с userId = null — одно общее условие,
        // в finishes по игрокам его не повторяем (в том числе не-вишенкам).
        $generalRow = collect($finishRows)->first(fn (array $r) => $r['userId'] === null);
        $finishGeneral = null;
        if ($generalRow) {
            $condition = $finishConditions[$generalRow['conditionId']] ?? null;
            if ($condition && !$condition->trigger) {
                $finishGeneral = $this->game->conditionShape($condition);
            }
        }

        // Разделённые условия выхода — только для вишенок.
        $finishes = [];
        if ($finishGeneral === null) {
            foreach ($this->game->cherries() as $cherry) {
                $condition = $finishFor((int) $cherry['id']);
                if ($condition) {
                    $finishes[] = [
                        'user'      => $this->game->userShape($cherry),
                        'condition' => $this->game->conditionShape($condition),
                    ];
                }
            }
        }

        return response()->json([
            // byCherry = false — бэкенд сам добавил префикс «На вишенке» к действию.
            'byCherry'      => $state['byCherry'],
            'conditions'    => $conditions,
            'actions'       => $actions,
            'finishes'      => $finishes,
            // Общее условие выхода одним блоком или null.
            'finishGeneral' => $finishGeneral,
            // Доска целиком: пилюли этой партии + сохранённые из прошлых игр.
            'saved'         => $this->game->savedEvents(),
        ]);
    }

    /**
     * GET /api/v1/wish/saved
     * Пилюли сохранённых событий из кэша — живут вместе с набором игроков,
     * из сессии в сессию не переносятся.
     */
    public function savedList(): JsonResponse
    {
        return response()->json(['saved' => $this->game->savedEvents()]);
    }

    /**
     * DELETE /api/v1/wish/saved/{id}
     * Удаляет сохранённую пилюлю с доски. Нет такой пилюли — HTTP 404.
     */
    public function savedDelete(string $id): JsonResponse
    {
        $deleted = $this->game->deleteSavedEvent($id);

        return response()->json([], $deleted ? 200 : 404);
    }

    /**
     * Валидация тела условия: [{"userId": 5, "conditionId": 10}, ...].
     * Пустой массив — валидный ход без условий, поэтому 'present', а не 'required':
     * 'required' в Laravel падает на пустом массиве и ломал пропуск хода (HTTP 400).
     */
    private function validateConditions(Request $request): ?array
    {
        $validator = Validator::make($request->all(), [
            'conditions' => ['present', 'array'],
            'conditions.*.userId' => ['nullable', 'integer'],
            'conditions.*.conditionId' => ['nullable', 'integer', 'exists:conditions,id'],
        ]);

        if ($validator->fails()) {
            return null;
        }

        // игроки теперь живут в кэше, а не в таблице players
        $userIds = array_map(fn ($u) => (int) $u['id'], $this->game->getUsers());

        foreach ($request->input('conditions', []) as $row) {
            if (!empty($row['userId']) && !in_array((int) $row['userId'], $userIds, true)) {
                return null;
            }
        }

        return collect($request->input('conditions', []))
            ->map(fn ($row) => [
                'userId'      => isset($row['userId']) && $row['userId'] !== null
                    ? (int) $row['userId'] : null,
                'conditionId' => isset($row['conditionId']) && $row['conditionId'] !== null
                    ? (int) $row['conditionId'] : null,
            ])
            ->all();
    }

    /** Сборка ответа для слайдов желаний/вариантов/условий. */
    private function makeResponse(?Wish $wish, array $wishes, bool $showConditions): array
    {
        return [
            'user' => $this->game->currentUser(),
            'wish' => $wish ? $this->game->wishShape($wish) : null,
            'wishes' => $wishes,
            'showConditions' => $showConditions,
        ];
    }

    /**
     * Полный текст действия: корневое желание + вся цепочка выбранных ответов.
     * Порядок звеньев — порядок ответов пользователя (порядок ключей в $answers,
     * который make() поддерживает как хронологию последнего выбора).
     */
    private function actionTitle(Wish $root): string
    {
        $answers = $this->game->state()['answers'];
        if ($answers === []) {
            return $root->title;
        }

        // Все выбранные ответы одним запросом, ключ — id.
        $answerModels = Wish::whereIn('id', array_values($answers))
            ->get()
            ->keyBy('id');

        // Все вопросы цепочки: дети корня + дети самих ответов, сгруппированы по родителю.
        $questions = Wish::query()
            ->where('parent_id', $root->id)
            ->orWhereIn('parent_id', $answerModels->keys())
            ->orderBy('id')
            ->get()
            ->groupBy('parent_id');

        // Идём от корня: у текущего узла ищем вопрос с записанным ответом.
        $parts    = [$root->title];
        $parentId = $root->id;

        while (true) {
            $question = ($questions[$parentId] ?? collect())
                ->first(fn (Wish $q) => isset($answers[$q->id]));

            if (!$question) {
                break;
            }

            $answer = $answerModels[$answers[$question->id]] ?? null;
            if (!$answer) {
                break;
            }

            $parts[]  = $answer->title;
            $parentId = $answer->id;
        }

        return implode(' ', $parts);
    }
}
