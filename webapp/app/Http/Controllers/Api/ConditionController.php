<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Condition;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class ConditionController extends Controller
{
    /**
     * POST /api/v1/condition/create
     * Тело: {"title": "2 глотка", "trigger": true}
     * trigger: true — условие исполнения, false — условие завершения.
     * Ошибка валидации — HTTP 400 {"message": "..."}.
     * Успех — HTTP 200 {"id": 20, "title": "condition 1", "trigger": true}
     */
    public function create(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'title' => ['required', 'string', 'min:2', 'max:255'],
            'trigger' => ['required', 'boolean'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => $validator->errors()->first(),
            ], 400);
        }

        $condition = Condition::create([
            'title' => trim($request->input('title')),
            'trigger' => (bool) $request->boolean('trigger'),
        ]);

        return response()->json([
            'id' => $condition->id,
            'title' => $condition->title,
            'trigger' => (bool) $condition->trigger,
        ]);
    }
}
