# Script rápido para iniciar Backend + Admin ArtDoor + App Mobile (Web/Expo)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Iniciando ARTDOOR Backend (Supabase PostGIS — porta 3333)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\Backend'; npm run start"
Start-Sleep -Seconds 2
Write-Host "Iniciando Admin Artdoor (porta 5173)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\Admin Artdoor'; npm run dev"
Write-Host "Iniciando App Mobile Expo (porta 8081)..." -ForegroundColor Magenta
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\App Mobile'; npx expo start --web --port 8081"
Write-Host "`nAdmin Artdoor: http://localhost:5173" -ForegroundColor Yellow
Write-Host "App Mobile:    http://localhost:8081" -ForegroundColor Yellow
