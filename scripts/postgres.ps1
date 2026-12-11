param([Parameter(Mandatory=$true)][ValidateSet('setup','start','stop','status')][string]$Action)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'Novomec'
$toolsDir = Join-Path $root 'tools'
$package = 'postgresql-17.12-3-windows-x64-binaries.zip'
$url = "https://get.enterprisedb.com/postgresql/$package"
$digest = '6ae2465747d38647b156ad2465b16a3e463e88e4b22bd8e154333144c7b04ef4'
$archive = Join-Path $toolsDir $package
$installation = Join-Path $toolsDir 'postgresql-17.12-3'
$bin = Join-Path $installation 'pgsql/bin'
$data = Join-Path $root 'data/postgres17'
$logs = Join-Path $root 'logs'
$log = Join-Path $logs 'postgres17.log'
$credentialsPath = Join-Path $root 'postgres-credentials.json'
$port = 55432
$ctl = Join-Path $bin 'pg_ctl.exe'

function Run-Native($Executable, $Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL command failed: $LASTEXITCODE" }
}

function Start-LocalDatabase {
    & $ctl status -D $data *> $null
    if ($LASTEXITCODE -ne 0) {
        Run-Native $ctl @('start','-w','-D',$data,'-l',$log,'-o',"-h 127.0.0.1 -p $port")
    }
}

if ($Action -eq 'setup') {
    New-Item -ItemType Directory -Force -Path $toolsDir,$logs,(Split-Path $data) | Out-Null
    if (!(Test-Path (Join-Path $bin 'initdb.exe'))) {
        if (!(Test-Path $archive)) { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $archive }
        if ((Get-FileHash $archive).Hash -ne $digest) { throw 'PostgreSQL ZIP SHA-256 mismatch.' }
        Expand-Archive -LiteralPath $archive -DestinationPath $installation -Force
    }
    if (!(Test-Path $credentialsPath)) {
        @{
            admin = [guid]::NewGuid().ToString('N')
            app = [guid]::NewGuid().ToString('N')
            session = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
        } | ConvertTo-Json | Set-Content -LiteralPath $credentialsPath -Encoding ASCII
    }
    $credentials = Get-Content -Raw -LiteralPath $credentialsPath | ConvertFrom-Json
    if (!(Test-Path (Join-Path $data 'PG_VERSION'))) {
        $pwFile = [IO.Path]::GetTempFileName()
        try {
            Set-Content -LiteralPath $pwFile -Value $credentials.admin -Encoding ASCII
            Run-Native (Join-Path $bin 'initdb.exe') @('-D',$data,'-U','novomec_admin','--encoding=UTF8','--locale=C','--auth=scram-sha-256',("--pwfile=" + $pwFile))
        } finally {
            Remove-Item -LiteralPath $pwFile
        }
    }
    Start-LocalDatabase
    $psql = Join-Path $bin 'psql.exe'
    $adminArgs = @('-h','127.0.0.1','-p',"$port",'-U','novomec_admin','-d','postgres','-v','ON_ERROR_STOP=1')
    $previousPassword = $env:PGPASSWORD
    try {
        $env:PGPASSWORD = $credentials.admin
        $role = Run-Native $psql ($adminArgs + @('-Atc',"SELECT 1 FROM pg_roles WHERE rolname='novomec'"))
        if ($role -ne '1') {
            Run-Native $psql ($adminArgs + @('-c',"CREATE ROLE novomec LOGIN PASSWORD '$($credentials.app)'"))
        }
        foreach ($dbName in @('novomec_dev','novomec_demo','novomec_test')) {
            $created = Run-Native $psql ($adminArgs + @('-Atc',"SELECT 1 FROM pg_database WHERE datname='$dbName'"))
            if ($created -ne '1') { Run-Native $psql ($adminArgs + @('-c',"CREATE DATABASE $dbName OWNER novomec")) }
        }
    } finally { $env:PGPASSWORD = $previousPassword }
    if (!(Test-Path -LiteralPath '.env.local')) {
        @(
            "DATABASE_URL=postgres://novomec:$($credentials.app)@127.0.0.1:$port/novomec_demo"
            "AUTH_SECRET=$($credentials.session)"
            'AUTH_URL=http://localhost:3000'
            'AUTH_GOOGLE_ID='
            'AUTH_GOOGLE_SECRET='
            'DEMO_MODE=true'
        ) | Set-Content -LiteralPath '.env.local' -Encoding ASCII
    }
    Write-Output 'Local PostgreSQL databases are ready.'
} elseif ($Action -eq 'start') {
    Start-LocalDatabase
} elseif ($Action -eq 'stop') {
    Run-Native $ctl @('stop','-w','-D',$data)
} else {
    Run-Native $ctl @('status','-D',$data)
}
