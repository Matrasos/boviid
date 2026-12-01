param([switch]$Build, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
docker info --format '{{.ServerVersion}}' *> $null
if ($LASTEXITCODE -ne 0) { throw 'Запустите Docker Desktop и повторите .\start.ps1' }
if ($Build) { docker compose up -d --build } else { docker compose up -d }
if ($LASTEXITCODE -ne 0) { throw 'Не удалось запустить контейнеры. Проверьте вывод Docker.' }
$ready = $false
for ($attempt = 0; $attempt -lt 150; $attempt++) {
    try { $response = Invoke-WebRequest 'http://localhost:8000/api/csrf/' -TimeoutSec 3; if ($response.StatusCode -eq 200) { $ready=$true; break } } catch {}
    Start-Sleep -Seconds 2
}
if (-not $ready) { throw 'Приложение ещё не готово. Выполните docker compose logs app' }
# Existing local credentials stay valid; bootstrap never resets passwords.
docker compose exec -T app test -f /app/runtime/local-access.txt
if ($LASTEXITCODE -eq 0) { docker compose cp app:/app/runtime/local-access.txt ./local-access.txt }
Write-Host 'Стадо запущен: http://localhost:8000'
Write-Host 'На новой установке выберите роль; в существующей используйте прежние доступы. Остановка: docker compose stop'
if (-not $NoBrowser) { Start-Process 'http://localhost:8000' }
$global:LASTEXITCODE = 0
