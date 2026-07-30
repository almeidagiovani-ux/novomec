$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$EnvFile = Join-Path $ProjectRoot ".env"
$SecretsDirectory = Join-Path $ProjectRoot "data\secrets"
$StripeKeyFile = Join-Path $SecretsDirectory "stripe-live-key.dpapi"
$ControlScript = Join-Path $ProjectRoot "scripts\novomec-control.ps1"

function Set-DotEnvValue {
  param(
    [string]$Name,
    [string]$Value
  )

  $lines = if (Test-Path -LiteralPath $EnvFile) {
    @(Get-Content -LiteralPath $EnvFile)
  } else {
    @()
  }
  $replacement = "$Name=$Value"
  $found = $false
  $updated = foreach ($line in $lines) {
    if ($line -match "^$([regex]::Escape($Name))=") {
      if (-not $found) {
        $replacement
        $found = $true
      }
    } else {
      $line
    }
  }
  if (-not $found) {
    $updated += $replacement
  }
  Set-Content -LiteralPath $EnvFile -Value $updated -Encoding utf8
}

Write-Host ""
Write-Host "CONFIGURACAO STRIPE - NOVOMEC" -ForegroundColor Yellow
Write-Host ""
Write-Host "Use uma chave live NOVA. A chave enviada por chat deve ser revogada."
Write-Host "A chave sera protegida pelo Windows e nao sera gravada no Git."
Write-Host ""

$secureKey = Read-Host "Cole a chave sk_live_ ou rk_live_" -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
  $plainKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  if ($plainKey -notmatch "^(sk|rk)_live_") {
    throw "A chave informada nao e uma chave live valida."
  }

  New-Item -ItemType Directory -Force -Path $SecretsDirectory | Out-Null
  $secureKey |
    ConvertFrom-SecureString |
    Set-Content -LiteralPath $StripeKeyFile -Encoding ascii

  Set-DotEnvValue -Name "STRIPE_MODE" -Value "live"
  Set-DotEnvValue -Name "STRIPE_PRODUCT_ID" -Value "prod_UyXz90PDUdKIkV"
  Set-DotEnvValue -Name "STRIPE_PRICE_ID" -Value "price_1Tyb9LJaTgxNlhTp1qXWZCga"
  Set-DotEnvValue -Name "STRIPE_EXPECTED_CURRENCY" -Value "brl"
  Set-DotEnvValue -Name "STRIPE_EXPECTED_UNIT_AMOUNT" -Value "12700"
  Set-DotEnvValue -Name "STRIPE_EXPECTED_INTERVAL" -Value "month"

  Write-Host ""
  Write-Host "Reiniciando e validando a cobranca..." -ForegroundColor Yellow
  & $ControlScript -Action Stop -Quiet
  & $ControlScript -Action Start
  if ($LASTEXITCODE -ne 0) {
    throw "A configuracao nao foi concluida. Consulte os logs do Novomec."
  }

  Write-Host ""
  Write-Host "Stripe em producao configurada com sucesso." -ForegroundColor Green
  Write-Host "Produto: Novomec Essencial"
  Write-Host "Valor: R$ 127,00 por mes"
} finally {
  if ($pointer -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
  $plainKey = $null
}
