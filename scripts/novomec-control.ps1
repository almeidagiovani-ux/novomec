param(
  [ValidateSet("Start", "Stop", "Status")]
  [string]$Action = "Status",
  [switch]$Quiet
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$RuntimeDirectory = Join-Path $ProjectRoot ".tmp\novomec-runtime"
$ServerPidFile = Join-Path $RuntimeDirectory "server.pid"
$TunnelPidFile = Join-Path $RuntimeDirectory "tunnel.pid"
$WhatsAppPidFile = Join-Path $RuntimeDirectory "whatsapp.pid"
$ServerOutputLog = Join-Path $RuntimeDirectory "server.stdout.log"
$ServerErrorLog = Join-Path $RuntimeDirectory "server.stderr.log"
$TunnelOutputLog = Join-Path $RuntimeDirectory "tunnel.stdout.log"
$TunnelErrorLog = Join-Path $RuntimeDirectory "tunnel.stderr.log"
$WhatsAppOutputLog = Join-Path $RuntimeDirectory "whatsapp.stdout.log"
$WhatsAppErrorLog = Join-Path $RuntimeDirectory "whatsapp.stderr.log"
$PublicUrlFile = Join-Path $RuntimeDirectory "public-url.txt"
$AccessFile = Join-Path $ProjectRoot "NOVOMEC-ACESSO.txt"
$EnvFile = Join-Path $ProjectRoot ".env"
$SecretsDirectory = Join-Path $ProjectRoot "data\secrets"
$StripeKeyFile = Join-Path $SecretsDirectory "stripe-live-key.dpapi"
$StripeWebhookSecretFile = Join-Path `
  $SecretsDirectory `
  "stripe-webhook-secret.dpapi"
$CloudflareTokenFile = Join-Path `
  $SecretsDirectory `
  "cloudflare-tunnel-token.dpapi"
$CloudflareHostnameFile = Join-Path `
  $SecretsDirectory `
  "cloudflare-tunnel-hostname.txt"
$LocalUrl = "http://127.0.0.1:3000"

New-Item -ItemType Directory -Force -Path $RuntimeDirectory | Out-Null

function Write-Message {
  param([string]$Message)
  if (-not $Quiet) {
    Write-Host $Message
  }
}

function Read-ProtectedSecret {
  param([string]$Path)

  if (-not (Test-Path -LiteralPath $Path)) {
    return $null
  }
  $serialized = (Get-Content -LiteralPath $Path -Raw).Trim()
  try {
    $secureValue = ConvertTo-SecureString $serialized
  } catch {
    return $null
  }
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR(
    $secureValue
  )
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

function Save-ProtectedSecret {
  param(
    [string]$Path,
    [string]$Value
  )

  New-Item -ItemType Directory -Force -Path $SecretsDirectory | Out-Null
  ConvertTo-SecureString $Value -AsPlainText -Force |
    ConvertFrom-SecureString |
    Set-Content -LiteralPath $Path -Encoding ascii
}

function Import-StripeSecrets {
  $stripeKey = Read-ProtectedSecret -Path $StripeKeyFile
  if ($stripeKey) {
    $env:STRIPE_SECRET_KEY = $stripeKey
  }
  $webhookSecret = Read-ProtectedSecret -Path $StripeWebhookSecretFile
  if ($webhookSecret) {
    $env:STRIPE_WEBHOOK_SECRET = $webhookSecret
  }
}

function Import-CloudflareSettings {
  $token = Read-ProtectedSecret -Path $CloudflareTokenFile
  if ($token) {
    $env:TUNNEL_TOKEN = $token
  }
  if (Test-Path -LiteralPath $CloudflareHostnameFile) {
    $hostname = (Get-Content -LiteralPath $CloudflareHostnameFile -Raw).Trim()
    if ($hostname -match "^[a-z0-9.-]+\.[a-z]{2,}$") {
      $env:NOVOMEC_PUBLIC_HOSTNAME = $hostname
    }
  }
}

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

function Normalize-PathEnvironment {
  $variables = [Environment]::GetEnvironmentVariables()
  $pathKeys = @($variables.Keys | Where-Object { $_ -imatch "^path$" })
  if ($pathKeys.Count -le 1) {
    return
  }

  $pathValue = @($pathKeys | ForEach-Object { $variables[$_] }) -join ";"
  [Environment]::SetEnvironmentVariable(
    "PATH",
    $null,
    [EnvironmentVariableTarget]::Process
  )
  [Environment]::SetEnvironmentVariable(
    "Path",
    $pathValue,
    [EnvironmentVariableTarget]::Process
  )
}

function Resolve-Executable {
  param(
    [string]$Command,
    [string[]]$Candidates
  )

  $resolved = Get-Command $Command -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if ($resolved -and $resolved.Source) {
    return $resolved.Source
  }

  foreach ($candidate in $Candidates) {
    if (Test-Path -LiteralPath $candidate) {
      return $candidate
    }
  }

  throw "Executavel nao encontrado: $Command"
}

function Get-ManagedProcess {
  param(
    [string]$PidFile,
    [string]$ExpectedName
  )

  if (-not (Test-Path -LiteralPath $PidFile)) {
    return $null
  }

  $storedId = 0
  $storedValue = Get-Content -LiteralPath $PidFile -Raw
  if (
    [string]::IsNullOrWhiteSpace($storedValue) -or
    -not [int]::TryParse($storedValue.Trim(), [ref]$storedId)
  ) {
    Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
    return $null
  }

  $process = Get-Process -Id $storedId -ErrorAction SilentlyContinue
  if (-not $process -or $process.ProcessName -ne $ExpectedName) {
    Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
    return $null
  }

  return $process
}

function Test-LocalServer {
  try {
    $response = Invoke-WebRequest `
      -Uri $LocalUrl `
      -UseBasicParsing `
      -TimeoutSec 3
    return $response.StatusCode -eq 200
  } catch {
    return $false
  }
}

function Wait-ForLocalServer {
  param([int]$TimeoutSeconds = 45)

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-LocalServer) {
      return $true
    }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Get-PublicUrl {
  if (Test-Path -LiteralPath $PublicUrlFile) {
    $storedUrl = (Get-Content -LiteralPath $PublicUrlFile -Raw).Trim()
    if ($storedUrl -match "^https://[a-z0-9.-]+$") {
      return $storedUrl
    }
  }

  $logs = ""
  foreach ($logFile in @($TunnelOutputLog, $TunnelErrorLog)) {
    if (Test-Path -LiteralPath $logFile) {
      $logs += Get-Content -LiteralPath $logFile -Raw
      $logs += "`n"
    }
  }

  $match = [regex]::Match(
    $logs,
    "https://[a-z0-9-]+\.trycloudflare\.com"
  )
  if ($match.Success) {
    return $match.Value
  }

  return $null
}

function Save-PublicUrl {
  param([string]$Url)

  Set-Content -LiteralPath $PublicUrlFile -Value $Url -Encoding utf8
  $content = @"
NOVOMEC

Endereco publico atual:
$Url

Este endereco funciona enquanto o notebook, o servidor Novomec e o
Cloudflare Tunnel estiverem ligados.

Para consultar o estado, execute NOVOMEC-STATUS.cmd.
Para encerrar o acesso, execute NOVOMEC-PARAR.cmd.
"@
  Set-Content -LiteralPath $AccessFile -Value $content -Encoding utf8
}

function Start-LocalServer {
  if (Test-LocalServer) {
    Write-Message "Servidor Novomec: ja esta ligado."
    return
  }

  $managedServer = Get-ManagedProcess `
    -PidFile $ServerPidFile `
    -ExpectedName "node"
  if ($managedServer) {
    Write-Message "Servidor Novomec: aguardando inicializacao..."
    if (Wait-ForLocalServer) {
      Write-Message "Servidor Novomec: ligado em $LocalUrl"
      return
    }

    Stop-Process `
      -Id $managedServer.Id `
      -Force `
      -ErrorAction SilentlyContinue
    Remove-Item `
      -LiteralPath $ServerPidFile `
      -Force `
      -ErrorAction SilentlyContinue
  }

  $node = Resolve-Executable `
    -Command "node.exe" `
    -Candidates @("C:\Program Files\nodejs\node.exe")
  $next = Join-Path $ProjectRoot "node_modules\next\dist\bin\next"
  $prisma = Join-Path $ProjectRoot "node_modules\prisma\build\index.js"
  $bootstrap = Join-Path $ProjectRoot "scripts\control\bootstrap-local.ts"

  if (-not (Test-Path -LiteralPath $next)) {
    throw "Dependencias ausentes. Execute a instalacao do projeto antes de ligar."
  }
  if (-not (Test-Path -LiteralPath $prisma)) {
    throw "Ferramentas do banco local nao encontradas."
  }

  Write-Message "Preparando bancos e a versao atual da aplicacao..."
  Push-Location $ProjectRoot
  try {
    $env:TEMP = Join-Path $ProjectRoot ".tmp"
    $env:TMP = $env:TEMP
    & $node $prisma migrate deploy --schema prisma/control/schema.prisma
    if ($LASTEXITCODE -ne 0) {
      throw "Nao foi possivel atualizar o banco de controle do Novomec."
    }
    & $node --import tsx $bootstrap
    if ($LASTEXITCODE -ne 0) {
      throw "Nao foi possivel preparar os bancos do Novomec."
    }
    & $node $next build
    if ($LASTEXITCODE -ne 0) {
      throw "Nao foi possivel compilar o Novomec."
    }
  } finally {
    Pop-Location
  }

  Set-Content -LiteralPath $ServerOutputLog -Value "" -Encoding utf8
  Set-Content -LiteralPath $ServerErrorLog -Value "" -Encoding utf8

  $quotedNext = '"{0}"' -f $next
  $process = Start-Process `
    -FilePath $node `
    -ArgumentList @(
      $quotedNext,
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3000"
    ) `
    -WorkingDirectory $ProjectRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $ServerOutputLog `
    -RedirectStandardError $ServerErrorLog `
    -PassThru
  Set-Content -LiteralPath $ServerPidFile -Value $process.Id -Encoding ascii

  if (-not (Wait-ForLocalServer)) {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $ServerPidFile -Force -ErrorAction SilentlyContinue
    $errorTail = Get-Content `
      -LiteralPath $ServerErrorLog `
      -Tail 20 `
      -ErrorAction SilentlyContinue
    throw "O servidor nao respondeu.`n$errorTail"
  }

  Write-Message "Servidor Novomec: ligado em $LocalUrl"
}

function Start-WhatsAppBridge {
  $managedBridge = Get-ManagedProcess `
    -PidFile $WhatsAppPidFile `
    -ExpectedName "node"
  if ($managedBridge) {
    Write-Message "WhatsApp: ponte local ja esta ligada."
    return
  }

  $node = Resolve-Executable `
    -Command "node.exe" `
    -Candidates @("C:\Program Files\nodejs\node.exe")
  $bridge = Join-Path $ProjectRoot "scripts\whatsapp-bridge.mjs"
  if (-not (Test-Path -LiteralPath $bridge)) {
    throw "Ponte do WhatsApp nao encontrada."
  }

  Set-Content -LiteralPath $WhatsAppOutputLog -Value "" -Encoding utf8
  Set-Content -LiteralPath $WhatsAppErrorLog -Value "" -Encoding utf8
  $quotedBridge = '"{0}"' -f $bridge
  $process = Start-Process `
    -FilePath $node `
    -ArgumentList @($quotedBridge) `
    -WorkingDirectory $ProjectRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $WhatsAppOutputLog `
    -RedirectStandardError $WhatsAppErrorLog `
    -PassThru
  Set-Content -LiteralPath $WhatsAppPidFile -Value $process.Id -Encoding ascii
  Start-Sleep -Seconds 3

  if (-not (Get-Process -Id $process.Id -ErrorAction SilentlyContinue)) {
    Remove-Item -LiteralPath $WhatsAppPidFile -Force -ErrorAction SilentlyContinue
    $errorTail = Get-Content `
      -LiteralPath $WhatsAppErrorLog `
      -Tail 20 `
      -ErrorAction SilentlyContinue
    throw "A ponte do WhatsApp nao iniciou.`n$errorTail"
  }
  Write-Message "WhatsApp: ponte local ligada."
}

function Start-CloudflareTunnel {
  $fixedHostname = $env:NOVOMEC_PUBLIC_HOSTNAME
  $fixedUrl = if ($env:TUNNEL_TOKEN -and $fixedHostname) {
    "https://$fixedHostname"
  } else {
    $null
  }
  $managedTunnel = Get-ManagedProcess `
    -PidFile $TunnelPidFile `
    -ExpectedName "cloudflared"
  if ($managedTunnel) {
    $existingUrl = $null
    $existingDeadline = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $existingDeadline -and -not $existingUrl) {
      $existingUrl = Get-PublicUrl
      if (-not $existingUrl) {
        Start-Sleep -Seconds 1
      }
    }

    $canReuseTunnel = $existingUrl -and (
      -not $fixedUrl -or $existingUrl -eq $fixedUrl
    )
    if ($canReuseTunnel) {
      Save-PublicUrl -Url $existingUrl
      Write-Message "Cloudflare Tunnel: ja esta ligado."
      Write-Message "Acesso publico: $existingUrl"
      return
    }

    Stop-Process `
      -Id $managedTunnel.Id `
      -Force `
      -ErrorAction SilentlyContinue
    Remove-Item `
      -LiteralPath $TunnelPidFile `
      -Force `
      -ErrorAction SilentlyContinue
  }

  $cloudflared = Resolve-Executable `
    -Command "cloudflared.exe" `
    -Candidates @(
      "C:\Program Files (x86)\cloudflared\cloudflared.exe",
      "C:\Program Files\cloudflared\cloudflared.exe"
    )

  Set-Content -LiteralPath $TunnelOutputLog -Value "" -Encoding utf8
  Set-Content -LiteralPath $TunnelErrorLog -Value "" -Encoding utf8
  Remove-Item -LiteralPath $PublicUrlFile -Force -ErrorAction SilentlyContinue

  $arguments = if ($fixedUrl) {
    @(
      "tunnel",
      "--no-autoupdate",
      "run"
    )
  } else {
    @(
      "tunnel",
      "--url",
      $LocalUrl,
      "--no-autoupdate"
    )
  }
  $process = Start-Process `
    -FilePath $cloudflared `
    -ArgumentList $arguments `
    -WorkingDirectory $ProjectRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $TunnelOutputLog `
    -RedirectStandardError $TunnelErrorLog `
    -PassThru
  Set-Content -LiteralPath $TunnelPidFile -Value $process.Id -Encoding ascii

  $deadline = (Get-Date).AddSeconds($(if ($fixedUrl) { 20 } else { 90 }))
  $url = $fixedUrl
  while ((Get-Date) -lt $deadline) {
    $running = Get-Process -Id $process.Id -ErrorAction SilentlyContinue
    if (-not $running) {
      $url = $null
      break
    }

    if ($fixedUrl) {
      $connected = Select-String `
        -Path $TunnelErrorLog `
        -Pattern "Registered tunnel connection" `
        -Quiet `
        -ErrorAction SilentlyContinue
      if ($connected) {
        break
      }
    } else {
      $url = Get-PublicUrl
    }
    if (-not $fixedUrl -and $url) {
      break
    }
    Start-Sleep -Seconds 1
  }

  if (-not $url) {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $TunnelPidFile -Force -ErrorAction SilentlyContinue
    $errorTail = Get-Content `
      -LiteralPath $TunnelErrorLog `
      -Tail 30 `
      -ErrorAction SilentlyContinue
    throw "A Cloudflare nao gerou um endereco publico.`n$errorTail"
  }

  Save-PublicUrl -Url $url
  Write-Message "Cloudflare Tunnel: ligado."
  Write-Message "Acesso publico: $url"
}

function Sync-StripeWebhook {
  if (-not $env:STRIPE_SECRET_KEY) {
    return $false
  }

  $node = Resolve-Executable `
    -Command "node.exe" `
    -Candidates @("C:\Program Files\nodejs\node.exe")
  $script = Join-Path $ProjectRoot "scripts\billing\sync-webhook.ts"
  if (-not (Test-Path -LiteralPath $script)) {
    throw "Sincronizador da Stripe nao encontrado."
  }

  Write-Message "Stripe: validando plano e webhook de producao..."
  Push-Location $ProjectRoot
  try {
    $json = & $node `
      "--env-file=$EnvFile" `
      "--import" `
      "tsx" `
      $script
    if ($LASTEXITCODE -ne 0 -or -not $json) {
      throw "Nao foi possivel validar a Stripe em producao."
    }
  } finally {
    Pop-Location
  }

  $result = $json | ConvertFrom-Json
  if (
    -not $result.endpointId -or
    -not $result.endpointUrl -or
    $result.amount -ne 12700 -or
    $result.currency -ne "brl" -or
    $result.interval -ne "month" -or
    -not $result.chargesEnabled
  ) {
    throw "A configuracao retornada pela Stripe nao corresponde ao plano."
  }

  Set-DotEnvValue `
    -Name "STRIPE_WEBHOOK_ENDPOINT_ID" `
    -Value $result.endpointId

  $secretCreated = $false
  if ($result.webhookSecret) {
    Save-ProtectedSecret `
      -Path $StripeWebhookSecretFile `
      -Value $result.webhookSecret
    $env:STRIPE_WEBHOOK_SECRET = $result.webhookSecret
    $secretCreated = $true
  }

  Write-Message "Stripe: Novomec Essencial, R$ 127,00/mes, conectado."
  Write-Message "Stripe webhook: $($result.endpointUrl)"
  return $secretCreated
}

function Stop-ManagedProcess {
  param(
    [string]$PidFile,
    [string]$ExpectedName,
    [string]$Label
  )

  $process = Get-ManagedProcess `
    -PidFile $PidFile `
    -ExpectedName $ExpectedName
  if (-not $process) {
    Write-Message "${Label}: ja estava parado."
    return
  }

  $descendants = New-Object System.Collections.Generic.List[int]
  $pending = New-Object System.Collections.Generic.Queue[int]
  $pending.Enqueue($process.Id)
  while ($pending.Count -gt 0) {
    $parentId = $pending.Dequeue()
    $children = Get-CimInstance Win32_Process `
      -Filter "ParentProcessId = $parentId" `
      -ErrorAction SilentlyContinue
    foreach ($child in $children) {
      $childId = [int]$child.ProcessId
      $descendants.Add($childId)
      $pending.Enqueue($childId)
    }
  }
  for ($index = $descendants.Count - 1; $index -ge 0; $index--) {
    Stop-Process `
      -Id $descendants[$index] `
      -Force `
      -ErrorAction SilentlyContinue
  }
  Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
  try {
    Wait-Process -Id $process.Id -Timeout 10 -ErrorAction SilentlyContinue
  } catch {
    # The process already exited.
  }
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
  Write-Message "${Label}: parado."
}

function Show-Status {
  $serverRunning = Test-LocalServer
  $tunnelProcess = Get-ManagedProcess `
    -PidFile $TunnelPidFile `
    -ExpectedName "cloudflared"
  $url = Get-PublicUrl
  $whatsAppProcess = Get-ManagedProcess `
    -PidFile $WhatsAppPidFile `
    -ExpectedName "node"

  if ($serverRunning) {
    Write-Host "Servidor Novomec: LIGADO"
    Write-Host "Acesso local: $LocalUrl"
  } else {
    Write-Host "Servidor Novomec: PARADO"
  }

  if ($tunnelProcess -and $url) {
    Write-Host "Cloudflare Tunnel: LIGADO"
    Write-Host "Acesso publico: $url"
  } elseif ($tunnelProcess) {
    Write-Host "Cloudflare Tunnel: INICIANDO"
  } else {
    Write-Host "Cloudflare Tunnel: PARADO"
  }

  if ($whatsAppProcess) {
    Write-Host "WhatsApp: PONTE LIGADA"
  } else {
    Write-Host "WhatsApp: PONTE PARADA"
  }

  if (Test-Path -LiteralPath $StripeKeyFile) {
    Write-Host "Stripe: PRODUCAO CONFIGURADA"
  } else {
    Write-Host "Stripe: NAO CONFIGURADA"
  }
}

Normalize-PathEnvironment

try {
  switch ($Action) {
    "Start" {
      Import-StripeSecrets
      Import-CloudflareSettings
      Write-Message ""
      Write-Message "Ligando o Novomec..."
      Start-LocalServer
      Start-WhatsAppBridge
      Start-CloudflareTunnel
      $stripeSecretCreated = Sync-StripeWebhook
      if ($stripeSecretCreated) {
        Write-Message "Stripe: carregando a assinatura do webhook..."
        Stop-ManagedProcess `
          -PidFile $ServerPidFile `
          -ExpectedName "node" `
          -Label "Servidor Novomec"
        Start-LocalServer
      }
      Write-Message ""
      Write-Message "Pronto. O endereco tambem esta em NOVOMEC-ACESSO.txt"
    }
    "Stop" {
      Write-Message ""
      Write-Message "Parando o Novomec..."
      Stop-ManagedProcess `
        -PidFile $TunnelPidFile `
        -ExpectedName "cloudflared" `
        -Label "Cloudflare Tunnel"
      Stop-ManagedProcess `
        -PidFile $WhatsAppPidFile `
        -ExpectedName "node" `
        -Label "Ponte do WhatsApp"
      Stop-ManagedProcess `
        -PidFile $ServerPidFile `
        -ExpectedName "node" `
        -Label "Servidor Novomec"
      Remove-Item -LiteralPath $AccessFile -Force -ErrorAction SilentlyContinue
      Remove-Item -LiteralPath $PublicUrlFile -Force -ErrorAction SilentlyContinue
      Write-Message "Novomec encerrado."
    }
    "Status" {
      Show-Status
    }
  }
} catch {
  Write-Host ""
  Write-Host "Nao foi possivel concluir:" -ForegroundColor Red
  Write-Host $_.Exception.Message -ForegroundColor Red
  exit 1
}
