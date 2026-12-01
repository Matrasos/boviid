param([switch]$Build, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
& ./start.ps1 -NoBrowser -Build:$Build
if ($LASTEXITCODE -ne 0) { throw 'Основное приложение не запущено.' }
$demoExists = docker compose exec -T db psql -U boviid -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='boviid_demo'"
if ($LASTEXITCODE -ne 0) { throw 'Не удалось проверить учебную базу.' }
if (-not ($demoExists -eq '1')) {
    docker compose exec -T db createdb -U boviid boviid_demo
    if ($LASTEXITCODE -ne 0) { throw 'Не удалось создать учебную базу.' }
}
if ($Build) { docker compose -f docker-compose.yml -f compose.demo.yaml up -d --build demo }
else { docker compose -f docker-compose.yml -f compose.demo.yaml up -d demo }
if ($LASTEXITCODE -ne 0) { throw 'Не удалось запустить учебную версию.' }
$ready = $false
for ($attempt = 0; $attempt -lt 150; $attempt++) {
    try { $response = Invoke-WebRequest 'http://localhost:8001/api/csrf/' -TimeoutSec 3; if ($response.StatusCode -eq 200) { $ready=$true; break } } catch {}
    Start-Sleep -Seconds 2
}
if (-not $ready) { throw 'Учебная версия ещё не готова.' }
docker compose -f docker-compose.yml -f compose.demo.yaml exec -T demo test -f /app/runtime/local-access.txt
if ($LASTEXITCODE -eq 0) { docker compose -f docker-compose.yml -f compose.demo.yaml cp demo:/app/runtime/local-access.txt ./demo-access.txt }
if (Test-Path -LiteralPath './demo-access.txt') {
    $demoAccessPath = Join-Path $PSScriptRoot 'demo-access.txt'
    $demoAccessText = [IO.File]::ReadAllText($demoAccessPath)
    [IO.File]::WriteAllText($demoAccessPath, $demoAccessText.Replace('http://localhost:8000', 'http://localhost:8001'))
}
Write-Host 'Учебная версия: http://localhost:8001 — отдельная база; начальные роли, затем загрузка Excel.'
Write-Host 'Логины и пароли: demo-access.txt. Повторный запуск сохраняет изменения.'
Write-Host 'Порядок проверки всех разделов: TESTING.md'
if (-not $NoBrowser) { Start-Process 'http://localhost:8001' }
$global:LASTEXITCODE = 0
