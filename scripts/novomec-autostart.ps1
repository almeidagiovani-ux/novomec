param(
  [ValidateSet("Install", "Remove")]
  [string]$Action = "Install"
)

$ErrorActionPreference = "Stop"

$TaskName = "Novomec"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$ControlScript = Join-Path $PSScriptRoot "novomec-control.ps1"
$PowerShell = Join-Path `
  $env:SystemRoot `
  "System32\WindowsPowerShell\v1.0\powershell.exe"

if ($Action -eq "Remove") {
  $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  if ($task) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "Inicializacao automatica removida."
  } else {
    Write-Host "A inicializacao automatica ja estava desativada."
  }
  exit 0
}

$arguments = @(
  "-NoProfile",
  "-WindowStyle Hidden",
  "-ExecutionPolicy Bypass",
  "-File `"$ControlScript`"",
  "-Action Start",
  "-Quiet"
) -join " "

$taskAction = New-ScheduledTaskAction `
  -Execute $PowerShell `
  -Argument $arguments `
  -WorkingDirectory $ProjectRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$trigger.Delay = "PT20S"
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 5)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $taskAction `
  -Trigger $trigger `
  -Settings $settings `
  -Description "Inicia o servidor Novomec e o Cloudflare Tunnel." `
  -Force | Out-Null

Write-Host "Inicializacao automatica ativada."
Write-Host "O Novomec sera ligado 20 segundos depois de entrar no Windows."
