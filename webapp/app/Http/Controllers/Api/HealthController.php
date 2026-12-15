<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;

class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $checks = [
            'database' => $this->checkDatabase(),
            'redis' => $this->checkRedis(),
        ];

        $healthy = !in_array(false, $checks, true);

        return response()->json([
            'status' => $healthy ? 'ok' : 'fail',
            'checks' => $checks,
        ], $healthy ? 200 : 500);
    }

    private function checkDatabase(): bool
    {
        try {
            DB::select('SELECT 1');

            return true;
        } catch (\Throwable $e) {
            report($e);

            return false;
        }
    }

    private function checkRedis(): bool
    {
        try {
            $reply = Redis::connection('default')->ping();

            // phpredis возвращает true, predis — строку "PONG"
            return $reply === true || strtoupper((string) $reply) === 'PONG';
        } catch (\Throwable $e) {
            report($e);

            return false;
        }
    }
}
