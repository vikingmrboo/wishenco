<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Player extends Model
{
    protected $table = 'players';

    protected $fillable = ['name', 'cherry', 'my_turn', 'order'];

    protected $casts = [
        'cherry' => 'boolean',
        'my_turn' => 'boolean',
    ];
}
