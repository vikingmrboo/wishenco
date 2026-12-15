<?php

use App\Http\Controllers\Api\CherryController;
use App\Http\Controllers\Api\ConditionController;
use App\Http\Controllers\Api\GameController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\PlayerController;
use App\Http\Controllers\Api\WishController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/_health', HealthController::class);
    Route::get('/restart', [GameController::class, 'restart']);

    Route::post('/users/create', [PlayerController::class, 'create']);

    Route::get('/cherry/get', [CherryController::class, 'get']);
    Route::post('/cherry/set', [CherryController::class, 'set']);
    Route::post('/cherry/select', [CherryController::class, 'select']);

    Route::post('/wish/create', [WishController::class, 'create']);
    Route::post('/wish/make', [WishController::class, 'make']);
    Route::post('/wish/add', [WishController::class, 'add']);
    Route::get('/wish/conditions/list', [WishController::class, 'conditionsList']);
    Route::post('/wish/condition/set', [WishController::class, 'setCondition']);
    Route::post('/wish/complete', [WishController::class, 'complete']);

    Route::get('/wish/saved', [WishController::class, 'savedList']);
    Route::delete('/wish/saved/{id}', [WishController::class, 'savedDelete'])
        ->where(['id' => '[a-f0-9]+']);

    Route::post('/condition/create', [ConditionController::class, 'create']);
});
