param(
  [string]$Hostname = "novomec.com.br"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$SecretsDirectory = Join-Path $ProjectRoot "data\secrets"
$TokenFile = Join-Path $SecretsDirectory "cloudflare-tunnel-token.dpapi"
$HostnameFile = Join-Path $SecretsDirectory "cloudflare-tunnel-hostname.txt"

function SecureStringToText {
  param([Security.SecureString]$Value)

  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

Write-Host ""
Write-Host "CONFIGURAR TUNEL FIXO DO NOVOMEC" -ForegroundColor Yellow
Write-Host ""
Write-Host "Na Cloudflare, copie o comando de instalacao do conector Windows."
Write-Host "Cole abaixo o comando inteiro ou somente o token."
Write-Host ""

$protectedInput = Read-Host "Token da Cloudflare" -AsSecureString
$inputText = SecureStringToText -Value $protectedInput
$tokenMatch = [regex]::Match($inputText, "eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")
if (-not $tokenMatch.Success) {
  throw "Token invalido. Copie novamente o comando exibido pela Cloudflare."
}
if ($Hostname -notmatch "^[a-z0-9.-]+\.[a-z]{2,}$") {
  throw "Nome de dominio invalido."
}

New-Item -ItemType Directory -Force -Path $SecretsDirectory | Out-Null
ConvertTo-SecureString $tokenMatch.Value -AsPlainText -Force |
  ConvertFrom-SecureString |
  Set-Content -LiteralPath $TokenFile -Encoding ascii
Set-Content -LiteralPath $HostnameFile -Value $Hostname -Encoding ascii

Write-Host ""
Write-Host "Configuracao salva com seguranca." -ForegroundColor Green
Write-Host "Endereco fixo: https://$Hostname"
Write-Host ""
Write-Host "Agora use NOVOMEC-PARAR e NOVOMEC-LIGAR para reiniciar."
Write-Host ""
Read-Host "Pressione Enter para fechar"
