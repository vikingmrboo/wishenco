<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GameService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlayerController extends Controller
{
    public function __construct(private GameService $game)
    {
    }

    /**
     * POST /api/v1/users/create
     * Тело: JSON-массив имён, например ["Вова", "Юля", "Саша", "Катя"].
     * Пустые слоты формы отфильтровываются до валидации.
     */
    public function create(Request $request): JsonResponse
    {
        // Фильтруем пустые слоты ДО валидации: фронт может присылать
        // незаполненные поля формы пустыми строками
        $names = collect($request->json()->all())
            ->filter(fn ($name) => is_string($name) && trim($name) !== '')
            ->map(fn ($name) => trim($name))
            ->values()
            ->all();

        if (count($names) < 2 || count($names) > 8) {
            return response()->json([
                'message' => 'Нужно от 2 до 8 игроков с непустыми именами',
            ], 422);
        }

        $this->game->restart();
        $this->game->createPlayers($names);

        return response()->json(['users' => $this->game->getUsers()]);
    }
}
