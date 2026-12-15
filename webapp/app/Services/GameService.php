<?php

namespace App\Services;

use App\Models\Condition;
use App\Models\Wish;
use Illuminate\Support\Facades\Cache;

/**
 * Игровая сессия живёт в кэше (Redis, см. CACHE_STORE=redis),
 * а шаблоны желаний и условий — в базе: они сохраняются между партиями.
 *
 * В кэше лежат два ключа:
 *   wishenco:users — игроки (имя, вишенка);
 *   wishenco:state — стадия, ход, выбранное дерево, ответы, условия партии.
 * TTL продлевается при каждой записи, брошенная партия сама исчезает,
 * а restart() стирает кэш: игроки, ход и выборы не переносятся в новую партию.
 */
class GameService
{
    private const USERS_KEY = 'wishenco:users';
    private const STATE_KEY = 'wishenco:state';
    private const TTL_MINUTES = 240;

    // ------------------------------------------------------------------
    //  Хранилище
    // ------------------------------------------------------------------

    private static function users(): array
    {
        return Cache::get(self::USERS_KEY, []);
    }

    private static function putUsers(array $users): void
    {
        Cache::put(self::USERS_KEY, $users, now()->addMinutes(self::TTL_MINUTES));
    }

    public static function state(): array
    {
        return array_merge(self::defaultState(), Cache::get(self::STATE_KEY, []));
    }

    public static function putState(array $state): void
    {
        Cache::put(self::STATE_KEY, $state, now()->addMinutes(self::TTL_MINUTES));
    }

    private static function defaultState(): array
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

    /**
     * Полный сброс партии: чистится только кэш.
     * Шаблоны желаний и условий остаются в базе.
     */
    public static function restart(): void
    {
        Cache::forget(self::USERS_KEY);
        Cache::forget(self::STATE_KEY);
    }

    // ------------------------------------------------------------------
    //  Игроки
    // ------------------------------------------------------------------

    public static function getUsers(): array
    {
        return self::users();
    }

    public static function createPlayers(array $names): array
    {
        $users = [];
        foreach ($names as $i => $name) {
            $users[] = [
                'id'       => $i + 1,
                'name'     => $name,
                'isCherry' => false,
            ];
        }

        self::putUsers($users);

        return $users;
    }

    /**
     * Отмечает вишенок. Бросает InvalidArgumentException, если среди id есть
     * несуществующие игроки или не осталось ни одного не-вишенки.
     */
    public static function setCherries(array $userIds): array
    {
        $users = self::users();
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
        self::putUsers($users);

        // состояние: список вишенок + ход у первого игрока-не-вишенки
        $state = self::state();
        $state['cherries'] = $ids;

        foreach ($users as $user) {
            if (!in_array($user['id'], $ids, true)) {
                $state['turnUserId'] = $user['id'];
                break;
            }
        }
        self::putState($state);

        return self::users();
    }

    /**
     * Запоминает способ исполнения желания (byCherry) и возвращает данные
     * для фронта: { user: игрок, который сейчас ходит, wishes: корневые действия }.
     */
    public static function selectExecution(bool $byCherry): array
    {
        $state = self::state();
        $state['byCherry'] = $byCherry;
        self::putState($state);

        return [
            'user'   => self::currentUser(),
            'wishes' => self::wishTree(),
        ];
    }

    // ------------------------------------------------------------------
    //  Шаблоны желаний — в базе, живут между партиями
    // ------------------------------------------------------------------

    /** Корневые действия-шаблоны: [{id, title, parentId}, ...] */
    public static function wishTree(): array
    {
        return Wish::whereNull('parent_id')
            ->orderBy('id')
            ->get()
            ->map(fn (Wish $w) => self::wishShape($w))
            ->values()
            ->all();
    }

    // ------------------------------------------------------------------
    //  Ход игры — ход, выборы и ответы только в кэше
    // ------------------------------------------------------------------

    public static function currentUser(): ?array
    {
        $state = self::state();
        if (!$state['turnUserId']) {
            return null;
        }

        foreach (self::users() as $user) {
            if ((int) $user['id'] === (int) $state['turnUserId']) {
                return self::userShape($user);
            }
        }

        return null;
    }

    public static function currentRoot(): ?array
    {
        $state = self::state();
        if (!$state['selectedWishId']) {
            return null;
        }

        $root = Wish::find($state['selectedWishId']);

        return $root ? self::wishShape($root) : null;
    }

    /** Передаёт ход следующему не-вишенке по кругу. */
    public static function nextTurn(): void
    {
        $state = self::state();
        $users = self::users();

        $active = array_values(array_filter(
            $users,
            fn ($u) => !in_array((int) $u['id'], $state['cherries'], true)
        ));

        if (!$active) {
            $state['turnUserId'] = null;
            self::putState($state);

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
        self::putState($state);
    }

    /** Вишенки текущей партии в виде шейпов игроков. */
    public static function cherries(): array
    {
        $state = self::state();

        return array_values(array_filter(
            self::users(),
            fn ($u) => in_array((int) $u['id'], $state['cherries'], true)
        ));
    }

    // ------------------------------------------------------------------
    //  Шейпы для ответов API
    // ------------------------------------------------------------------

    public static function userShape(array $user): array
    {
        return [
            'id'       => (int) $user['id'],
            'name'     => (string) $user['name'],
            'isCherry' => (bool) $user['isCherry'],
        ];
    }

    public static function wishShape(Wish $wish): array
    {
        return [
            'id'       => (int) $wish->id,
            'title'    => (string) $wish->title,
            'parentId' => $wish->parent_id === null ? null : (int) $wish->parent_id,
        ];
    }

    public static function conditionShape(Condition $condition): array
    {
        return [
            'id'      => (int) $condition->id,
            'title'   => (string) $condition->title,
            'trigger' => (bool) $condition->trigger,
        ];
    }
}
