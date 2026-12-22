<?php

namespace App\Providers;

use App\Services\GameService;
use Illuminate\Http\Request;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Сессия игры берётся из заголовка X-Game-Session текущего запроса:
        // у каждой игры свой набор ключей кэша.
        $this->app->singleton(GameService::class, function ($app) {
            return GameService::fromRequest($app->make(Request::class));
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
