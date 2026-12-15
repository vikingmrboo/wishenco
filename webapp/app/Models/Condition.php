<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Condition extends Model
{
    protected $table = 'conditions';

    protected $fillable = ['title', 'trigger'];

    protected $casts = [
        'trigger' => 'boolean',
    ];
}
