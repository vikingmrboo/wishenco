<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('wishes', function (Blueprint $table) {
            // by_cherry: true — вишенка делает сама («что делает», «Танцует»),
            // false — действие над вишенкой («что делать», «Дёргать»).
            // NOT NULL DEFAULT false: значение никогда не null; действия,
            // созданные до миграции, становятся действиями «над вишенкой».
            $table->boolean('by_cherry')->default(false)->after('parent_id');
        });
    }

    public function down(): void
    {
        Schema::table('wishes', function (Blueprint $table) {
            $table->dropColumn('by_cherry');
        });
    }
};
