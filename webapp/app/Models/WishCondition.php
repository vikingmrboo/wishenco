<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Привязка условия к желанию и вишенке.
 * player_id = null — общее условие для всех вишенок.
 */
class WishCondition extends Model
{
    protected $table = 'wish_conditions';

    protected $fillable = ['wish_id', 'player_id', 'condition_id'];

    public function condition(): BelongsTo
    {
        return $this->belongsTo(Condition::class);
    }

    public function player(): BelongsTo
    {
        return $this->belongsTo(Player::class);
    }
}
