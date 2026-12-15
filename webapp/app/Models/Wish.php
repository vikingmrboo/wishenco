<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Wish extends Model
{
    protected $table = 'wishes';

    protected $fillable = ['parent_id', 'title', 'chosen'];

    protected $casts = [
        'chosen' => 'boolean',
    ];

    public function parent(): BelongsTo
    {
        return $this->belongsTo(Wish::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(Wish::class, 'parent_id');
    }
}
