<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GameService;
use Illuminate\Http\JsonResponse;

class GameController extends Controller
{
    public function __construct(private readonly GameService $game)
    {
    }

    /**
     * GET /api/v1/restart
     * Полный сброс партии только своей сессии: чистятся игроки, ход, выборы
     * и условия текущей игры. Шаблоны желаний и условий остаются в базе,
     * сохранённые пилюли — в кэше той же сессии. Ответ 201.
     */
    public function restart(): JsonResponse
    {
        $this->game->restart();

        return response()->json([], 201);
    }
}
