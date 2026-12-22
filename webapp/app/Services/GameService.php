<?php

namespace App\Services;

use App\Models\Condition;
use App\Models\Wish;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * Игровая сессия живёт в кэше Laravel (см. CACHE_STORE),
 * а шаблоны желаний и условий — в базе: они сохраняются между партиями.
 *
 * Каждая игра изолирована: идентификатор сессии приходит заголовком
 * X-Game-Session (его генерирует фронт) и входит во все ключи кэша:
 *   wishenco:{session}:users — игроки (имя, вишенка);
 *   wishenco:{session}:state — стадия, ход, дерево, ответы, условия партии;
 *   wishenco:{session}:saved — пилюли сохранённых событий (saveEvents()).
 * Запрос без корректного заголовка (curl, тесты) попадает в сессию "default".
 * TTL продлевается при каждой записи, брошенная партия сама исчезает.
 */
class GameService
{
    public const SESSION_HEADER = 'X-Game-Session';
    private const TTL_MINUTES = 240;

    private string $session;

    public function __construct(string $session)
    {
        $this->session = $session;
    }

    /** Читает и валидирует сессию из запроса; без корректного заголовка — default. */
    public static function fromRequest(Request $request): self
    {
        $id = trim((string) $request->header(self::SESSION_HEADER, ''));

        if (!preg_match('/^[A-Za-z0-9_-]{8,64}$/', $id)) {
            $id = 'default';
        }

        return new self($id);
    }

    private function usersKey(): string
    {
        return "wishenco:{$this->session}:users";
    }

    private function stateKey(): string
    {
        return "wishenco:{$this->session}:state";
    }

    private function savedCacheKey(): string
    {
        return "wishenco:{$this->session}:saved";
    }

    // ------------------------------------------------------------------
    //  Хранилище
    // ------------------------------------------------------------------

    private function users(): array
    {
        return Cache::get($this->usersKey(), []);
    }

    private function putUsers(array $users): void
    {
        Cache::put($this->usersKey(), $users, now()->addMinutes(self::TTL_MINUTES));
    }

    public function state(): array
    {
        return array_merge($this->defaultState(), Cache::get($this->stateKey(), []));
    }

    public function putState(array $state): void
    {
        Cache::put($this->stateKey(), $state, now()->addMinutes(self::TTL_MINUTES));
    }

    private function defaultState(): array
    {
        return [
            'stage'          => 'wishes',  // wishes | exec | finish | done
            'turnUserId'     => null,
            'cherries'       => [],        // [userId, ...]
            'byCherry'       => null,      // исполнение вишенкой или вместе с ней
            'selectedWishId' => null,      // корневое действие текущего дерева
            'answers'        => [],        // [questionWishId] = answerWishId
            'conditions'     => [          // условия текущей партии
                'exec'   => [],           // [ ['userId' => int|null, 'conditionId' => int], ... ]
                'finish' => [],
            ],
        ];
    }

    // ------------------------------------------------------------------
    //  Сохранённые события — пилюли на доске
    //  Хранятся в кэше своей сессии так же, как набор игроков: той же
    //  записью, с тем же TTL. Отдельной базы нет, в другие сессии пилюли
    //  не переносятся. Новая партия (restart) их сохраняет.
    // ------------------------------------------------------------------

    public function savedEvents(): array
    {
        return Cache::get($this->savedCacheKey(), []);
    }

    private function putSaved(array $saved): void
    {
        Cache::put($this->savedCacheKey(), $saved, now()->addMinutes(self::TTL_MINUTES));
    }

    /**
     * Добавляет события на доску сохранённых пилюль. Дубликаты не плодятся:
     * та же вишенка с тем же условием, действием и условием выхода
     * во второй раз не сохранится.
     */
    public function saveEvents(array $events): void
    {
        if (!$events) {
            return;
        }

        $saved = $this->savedEvents();
        $seen  = [];

        foreach ($saved as $existing) {
            $seen[$this->pillKey($existing)] = true;
        }

        foreach ($events as $event) {
            $key = $this->pillKey($event);
            if (isset($seen[$key])) {
                continue;
            }

            $seen[$key] = true;
            $saved[] = $event + ['id' => bin2hex(random_bytes(8))];
        }

        $this->putSaved($saved);
    }

    /** Ключ дедупликации: вишенка + условие + действие + условие выхода. */
    private function pillKey(array $event): string
    {
        return implode('|', [
            (string) ($event['user']['id'] ?? ''),
            (string) ($event['condition']['id'] ?? ''),
            (string) ($event['action'] ?? ''),
            (string) ($event['finish']['title'] ?? ''),
        ]);
    }

    /** Удаляет пилюлю по id. Возвращает false, если такой пилюли нет. */
    public function deleteSavedEvent(string $id): bool
    {
        $saved = $this->savedEvents();
        $kept  = array_values(array_filter(
            $saved,
            fn (array $event) => (string) ($event['id'] ?? '') !== $id
        ));

        if (count($kept) === count($saved)) {
            return false;
        }

        $this->putSaved($kept);

        return true;
    }

    /**
     * Полный сброс партии своей сессии: чистятся игроки и состояние.
     * Шаблоны желаний и условий остаются в базе, сохранённые пилюли — в кэше
     * той же сессии: они переходят от игры к игре, TTL продлевается.
     */
    public function restart(): void
    {
        Cache::forget($this->usersKey());
        Cache::forget($this->stateKey());

        if (($saved = Cache::get($this->savedCacheKey())) !== null) {
            Cache::put($this->savedCacheKey(), $saved, now()->addMinutes(self::TTL_MINUTES));
        }
    }

    // ------------------------------------------------------------------
    //  Игроки
    // ------------------------------------------------------------------

    public function getUsers(): array
    {
        return $this->users();
    }

    public function createPlayers(array $names): array
    {
        $users = [];
        foreach ($names as $i => $name) {
            $users[] = [
                'id'       => $i + 1,
                'name'     => $name,
                'isCherry' => false,
            ];
        }

        $this->putUsers($users);

        return $users;
    }

    /**
     * Отмечает вишенок. Бросает InvalidArgumentException, если среди id есть
     * несуществующие игроки или не осталось ни одного не-вишенки.
     */
    public function setCherries(array $userIds): array
    {
        $users = $this->users();
        $known = array_column($users, 'id');
        $ids   = array_values(array_unique(array_map('intval', $userIds)));

        if (count(array_diff($ids, $known)) > 0) {
            throw new \InvalidArgumentException('Среди вишенок есть неизвестные игроки');
        }

        if (count(array_diff($known, $ids)) === 0) {
            throw new \InvalidArgumentException('Нужно оставить хотя бы одного игрока не вишенкой');
        }

        foreach ($users as &$user) {
            $user['isCherry'] = in_array($user['id'], $ids, true);
        }
        unset($user);
        $this->putUsers($users);

        // состояние: список вишенок + ход у первого игрока-не-вишенки
        $state = $this->state();
        $state['cherries'] = $ids;

        foreach ($users as $user) {
            if (!in_array($user['id'], $ids, true)) {
                $state['turnUserId'] = $user['id'];
                break;
            }
        }
        $this->putState($state);

        return $this->users();
    }

    /**
     * Запоминает способ исполнения желания (byCherry) и возвращает данные
     * для фронта: { user: игрок, который сейчас ходит, wishes: корневые действия }.
     */
    public function selectExecution(bool $byCherry): array
    {
        $state = $this->state();
        $state['byCherry'] = $byCherry;
        $this->putState($state);

        return [
            'user'     => $this->currentUser(),
            'byCherry' => $byCherry,
            'wishes'   => $this->wishTree($byCherry),
        ];
    }

    // ------------------------------------------------------------------
    //  Шаблоны желаний — в базе, живут между партиями
    // ------------------------------------------------------------------

    /**
     * Корневые действия-шаблоны: [{id, title, parentId}, ...].
     * Фильтр по способу исполнения применяется только к корням
     * (parent_id IS NULL): дети наследуют by_cherry от родителя
     * и в каталог не попадают.
     */
    public function wishTree(?bool $byCherry = null): array
    {
        return Wish::whereNull('parent_id')
            ->when($byCherry !== null, fn ($q) => $q->where('by_cherry', $byCherry))
            ->orderBy('id')
            ->get()
            ->map(fn (Wish $w) => $this->wishShape($w))
            ->values()
            ->all();
    }

    // ------------------------------------------------------------------
    //  Ход игры — ход, выборы и ответы только в кэше
    // ------------------------------------------------------------------

    public function currentUser(): ?array
    {
        $state = $this->state();
        if (!$state['turnUserId']) {
            return null;
        }

        foreach ($this->users() as $user) {
            if ((int) $user['id'] === (int) $state['turnUserId']) {
                return $this->userShape($user);
            }
        }

        return null;
    }

    public function currentRoot(): ?array
    {
        $state = $this->state();
        if (!$state['selectedWishId']) {
            return null;
        }

        $root = Wish::find($state['selectedWishId']);

        return $root ? $this->wishShape($root) : null;
    }

    /** Передаёт ход следующему не-вишенке по кругу. */
    public function nextTurn(): void
    {
        $state = $this->state();
        $users = $this->users();

        $active = array_values(array_filter(
            $users,
            fn ($u) => !in_array((int) $u['id'], $state['cherries'], true)
        ));

        if (!$active) {
            $state['turnUserId'] = null;
            $this->putState($state);

            return;
        }

        $index = 0;
        foreach ($active as $i => $user) {
            if ((int) $user['id'] === (int) $state['turnUserId']) {
                $index = ($i + 1) % count($active);
                break;
            }
        }

        $state['turnUserId'] = $active[$index]['id'];
        $this->putState($state);
    }

    /** Вишенки текущей партии в виде шейпов игроков. */
    public function cherries(): array
    {
        $state = $this->state();

        return array_values(array_filter(
            $this->users(),
            fn ($u) => in_array((int) $u['id'], $state['cherries'], true)
        ));
    }

    // ------------------------------------------------------------------
    //  Шейпы для ответов API
    // ------------------------------------------------------------------

    public function userShape(array $user): array
    {
        return [
            'id'       => (int) $user['id'],
            'name'     => (string) $user['name'],
            'isCherry' => (bool) $user['isCherry'],
        ];
    }

    public function wishShape(Wish $wish): array
    {
        return [
            'id'       => (int) $wish->id,
            'title'    => (string) $wish->title,
            'parentId' => $wish->parent_id === null ? null : (int) $wish->parent_id,
        ];
    }

    public function conditionShape(Condition $condition): array
    {
        return [
            'id'      => (int) $condition->id,
            'title'   => (string) $condition->title,
            'trigger' => (bool) $condition->trigger,
        ];
    }
}
