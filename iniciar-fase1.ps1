# Script rápido para iniciar a Fase 1 do ARTDOOR (Backend + Admin ArtDoor)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Iniciando ARTDOOR Backend (porta 3333)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\Backend'; npm run dev"
Start-Sleep -Seconds 2
Write-Host "Iniciando Admin Artdoor (porta 5173)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\Admin Artdoor'; npm run dev"
Write-Host "Acesse http://localhost:5173 no seu navegador!" -ForegroundColor Yellow
