<?php

use App\Http\Controllers\Api\AiController;
use App\Http\Controllers\Api\WorkflowController;
use Illuminate\Support\Facades\Route;

Route::apiResource('workflows', WorkflowController::class);
Route::post('/ai/chat', [AiController::class, 'chat']);
Route::post('/ai/generate-pdf', [AiController::class, 'generatePdf']);
