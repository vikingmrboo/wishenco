<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Состояние партии (одна строка на партию).
 * stage: wish — игроки выбирают действия/вопросы, exec — условия исполнения, finish — условия завершения.
 */
class GameState extends Model
{
    protected $table = 'game_state';

    protected $fillable = ['current_player_id', 'root_wish_id', 'stage'];
}
