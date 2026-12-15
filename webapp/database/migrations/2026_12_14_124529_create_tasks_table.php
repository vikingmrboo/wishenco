<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('players', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->boolean('cherry')->default(false);
            $table->boolean('my_turn')->default(false);
            $table->unsignedInteger('order')->default(0);
        });

        Schema::create('wishes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('parent_id')->nullable()->constrained('wishes')->cascadeOnDelete();
            $table->string('title');
            $table->boolean('chosen')->default(false);
            $table->timestamps();
        });

        // trigger: true — условие исполнения, false — условие завершения
        Schema::create('conditions', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->boolean('trigger')->default(true);
            $table->timestamps();
        });

        Schema::create('wish_conditions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wish_id')->constrained('wishes')->cascadeOnDelete();
            $table->foreignId('player_id')->nullable()->constrained('players')->cascadeOnDelete();
            $table->foreignId('condition_id')->nullable()->constrained('conditions')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('game_state', function (Blueprint $table) {
            $table->id();
            $table->foreignId('current_player_id')->nullable()->constrained('players')->nullOnDelete();
            $table->foreignId('root_wish_id')->nullable()->constrained('wishes')->nullOnDelete();
            $table->string('stage')->default('setup');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('game_state');
        Schema::dropIfExists('wish_conditions');
        Schema::dropIfExists('conditions');
        Schema::dropIfExists('wishes');
        Schema::dropIfExists('players');
    }
};
