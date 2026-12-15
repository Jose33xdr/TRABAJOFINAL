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

$headers = @{
  Authorization = "Bearer $($login.accessToken)"
}

Write-Host "Usuarios..." -ForegroundColor Cyan
$users = Invoke-RestMethod -Uri "$base/users?limit=5" -Headers $headers
Write-Host "OK - usuarios: $($users.meta.total)" -ForegroundColor Green

Write-Host "Roles..." -ForegroundColor Cyan
$roles = Invoke-RestMethod -Uri "$base/access/roles" -Headers $headers
Write-Host "OK - roles: $($roles.roles.Count)" -ForegroundColor Green

Write-Host "Permisos..." -ForegroundColor Cyan
$permissions = Invoke-RestMethod -Uri "$base/access/permissions" -Headers $headers
Write-Host "OK - permisos: $($permissions.permissions.Count)" -ForegroundColor Green

Write-Host "Categorías..." -ForegroundColor Cyan
$categories = Invoke-RestMethod -Uri "$base/categories?limit=10" -Headers $headers
Write-Host "OK - categorías: $($categories.meta.total)" -ForegroundColor Green

Write-Host "Proveedores..." -ForegroundColor Cyan
$suppliers = Invoke-RestMethod -Uri "$base/suppliers?limit=10" -Headers $headers
Write-Host "OK - proveedores: $($suppliers.meta.total)" -ForegroundColor Green

Write-Host "Productos..." -ForegroundColor Cyan
$products = Invoke-RestMethod -Uri "$base/products?limit=10" -Headers $headers
Write-Host "OK - productos: $($products.meta.total)" -ForegroundColor Green

Write-Host ""
Write-Host "TODOS LOS ENDPOINTS BASE COMERCIALES RESPONDEN CORRECTAMENTE." -ForegroundColor Green
