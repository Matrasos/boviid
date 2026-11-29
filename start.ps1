param([switch]$Build, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath '.env')) {
    function New-Secret {
        $bytes = [byte[]]::new(40)
        [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
        [Convert]::ToHexString($bytes).ToLowerInvariant()
    }
    $secretKey = New-Secret
    $databasePassword = New-Secret
    @"
SECRET_KEY=$secretKey
DEBUG=0
ALLOWED_HOSTS=localhost,127.0.0.1
DB_NAME=boviid
DB_USER=boviid
DB_PASSWORD=$databasePassword
DB_HOST=127.0.0.1
DB_PORT=55432
COOKIE_SECURE=0
"@ | Set-Content -LiteralPath '.env' -Encoding utf8
}
docker info --format '{{.ServerVersion}}' *> $null
if ($LASTEXITCODE -ne 0) { throw 'Запустите Docker Desktop и повторите .\start.ps1' }
if ($Build) { docker compose up -d --build } else { docker compose up -d }
if ($LASTEXITCODE -ne 0) { throw 'Не удалось запустить контейнеры. Проверьте вывод Docker.' }
$ready = $false
for ($attempt = 0; $attempt -lt 60; $attempt++) {
    try { $response = Invoke-WebRequest 'http://localhost:8000/api/csrf/' -TimeoutSec 3; if ($response.StatusCode -eq 200) { $ready=$true; break } } catch {}
    Start-Sleep -Seconds 2
}
if (-not $ready) { throw 'Приложение ещё не готово. Выполните docker compose logs app' }
docker compose exec -T app python manage.py bootstrap
if ($LASTEXITCODE -ne 0) { throw 'Не удалось подготовить учётные записи.' }
# Existing local credentials stay valid; bootstrap never resets passwords.
docker compose exec -T app test -f /app/local-access.txt
if ($LASTEXITCODE -eq 0) { docker compose cp app:/app/local-access.txt ./local-access.txt }
Write-Host 'BoviID запущен: http://localhost:8000'
Write-Host 'Логины и пароли: local-access.txt. Для остановки: docker compose stop'
if (-not $NoBrowser) { Start-Process 'http://localhost:8000' }
$global:LASTEXITCODE = 0
