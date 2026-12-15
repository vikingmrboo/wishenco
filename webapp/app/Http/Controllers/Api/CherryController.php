<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GameService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CherryController extends Controller
{
    public function __construct(private readonly GameService $game)
    {
    }

    /**
     * GET /api/v1/cherry/get
     * Список игроков с их вишенками (из кэша).
     */
    public function get(): JsonResponse
    {
        return response()->json(['users' => $this->game->getUsers()]);
    }

    /**
     * POST /api/v1/cherry/set
     * Body: { "cherries": [<userId>, ...] }
     * Отмечает вишенок в кэше, ход получает первый игрок-не-вишенка.
     */
    public function set(Request $request): JsonResponse
    {
        $data = $request->validate([
            'cherries'   => 'required|array',
            'cherries.*' => 'integer',
        ]);

        try {
            $this->game->setCherries($data['cherries']);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }

        return response()->json(['users' => $this->game->getUsers()]);
    }

    /**
     * POST /api/v1/cherry/select
     * Body: { "byCherry": true|false } — исполняет вишенка или вместе с вишенкой.
     * Ответ: { user: {...игрок, который ходит...}, wishes: [{id, title}, ...] }.
     */
    public function select(Request $request): JsonResponse
    {
        $data = $request->validate([
            'byCherry' => 'required|boolean',
        ]);

        return response()->json($this->game->selectExecution($data['byCherry']));
    }
}
