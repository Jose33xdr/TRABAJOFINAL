$ErrorActionPreference = "Stop"
$base = "http://localhost:3000/api"

if (-not $env:ADMIN_PASSWORD) { throw "Define ADMIN_PASSWORD antes de ejecutar este script." }
$adminUsername = if ($env:ADMIN_USERNAME) { $env:ADMIN_USERNAME } else { "admin" }
$loginBody = @{ username = $adminUsername; password = $env:ADMIN_PASSWORD } | ConvertTo-Json -Compress

Write-Host "Login..." -ForegroundColor Cyan
$login = Invoke-RestMethod `
  -Uri "$base/auth/login" `
  -Method POST `
  -ContentType "application/json" `
  -Body $loginBody

$h = @{ Authorization = "Bearer $($login.accessToken)" }

function Test-Endpoint($label, $uri) {
  Write-Host "$label..." -ForegroundColor Cyan
  $r = Invoke-RestMethod -Uri $uri -Headers $h
  if (-not $r.ok) { throw "$label respondió ok=false" }
  Write-Host "OK - $label" -ForegroundColor Green
}

Test-Endpoint "Usuarios" "$base/users?limit=5"
Test-Endpoint "Roles" "$base/access/roles"
Test-Endpoint "Categorias" "$base/categories?limit=5"
Test-Endpoint "Productos" "$base/products?limit=5"
Test-Endpoint "Inventario" "$base/inventory/stock?limit=5"
Test-Endpoint "Cajas" "$base/cash/registers"
Test-Endpoint "Ventas" "$base/sales?limit=5"
Test-Endpoint "Controlados ISP" "$base/controlled-drugs?limit=5"
Test-Endpoint "Dashboard" "$base/reports/dashboard"
Test-Endpoint "Reporte ventas" "$base/reports/sales?range=last30"
Test-Endpoint "Reporte inventario" "$base/reports/inventory"
Test-Endpoint "Reporte compras" "$base/reports/purchases?range=last30"
Test-Endpoint "Reporte caja" "$base/reports/cash?range=last30"
Test-Endpoint "Reporte controlados" "$base/reports/controlled?range=last30"
Test-Endpoint "Reporte vencimientos" "$base/reports/expirations?range=last30"
Test-Endpoint "Auditoria" "$base/reports/audit?limit=5"
Test-Endpoint "Opciones de Auditoria" "$base/reports/audit/options"
Test-Endpoint "Configuracion" "$base/settings"

Write-Host ""
Write-Host "=================================================================" -ForegroundColor Green
Write-Host " BACKEND FARMACIA PRIVADA COMERCIAL - VALIDACIÓN EXITOSA" -ForegroundColor Green
Write-Host "=================================================================" -ForegroundColor Green
