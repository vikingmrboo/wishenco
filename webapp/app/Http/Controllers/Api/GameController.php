<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GameService;
use Illuminate\Http\JsonResponse;

class GameController extends Controller
{
    /**
     * GET /api/v1/restart
     * Полный сброс партии: чистится только кэш — игроки, ход, выборы и условия
     * партии не переносятся в новую игру. Шаблоны желаний и условий остаются
     * в базе. Ответ 201.
     */
    public function restart(): JsonResponse
    {
        GameService::restart();

        return response()->json([], 201);
    }
}
