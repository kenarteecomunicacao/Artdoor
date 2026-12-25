# Script rápido para iniciar todo o ecossistema ARTDOOR (Backend + Admin + App Mobile + Site)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Iniciando ARTDOOR Backend (Supabase PostGIS — porta 3333)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\Backend'; npm run start"
Start-Sleep -Seconds 2
Write-Host "Iniciando Admin Artdoor (porta 5173)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\Admin Artdoor'; npm run dev"
Write-Host "Iniciando Site Publico (porta 5174)..." -ForegroundColor Blue
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\Site'; npm run dev"
Write-Host "Iniciando App Mobile Expo (porta 8081)..." -ForegroundColor Magenta
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\App Mobile'; npx expo start --web --port 8081"
Write-Host "`nAdmin Artdoor: http://localhost:5173" -ForegroundColor Yellow
Write-Host "Site Publico:  http://localhost:5174" -ForegroundColor Yellow
Write-Host "App Mobile:    http://localhost:8081" -ForegroundColor Yellow
