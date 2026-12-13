param([string]$Origin = 'http://localhost:3000')
$ErrorActionPreference = 'Stop'

function Status($Path, $Cookie = '') {
    $arguments = @('-sS','-o','NUL','-w','%{http_code}')
    if ($Cookie) { $arguments += @('-H',"Cookie: $Cookie") }
    $result = & curl.exe @arguments "$Origin$Path"
    if ($LASTEXITCODE -ne 0) { throw 'HTTP request failed.' }
    return $result
}

function Location($Path, $Cookie = '') {
    $arguments = @('-sS','-D','-','-o','NUL')
    if ($Cookie) { $arguments += @('-H',"Cookie: $Cookie") }
    $headers = & curl.exe @arguments "$Origin$Path"
    if ($LASTEXITCODE -ne 0) { throw 'HTTP request failed.' }
    $line = @($headers | Where-Object { $_ -match '^location:' }) | Select-Object -First 1
    if ($line) { return ($line -replace '^location:\s*','').Trim() }
    return ''
}

function RevokeSession($Cookie) {
    $csrf = Invoke-WebRequest -UseBasicParsing -Uri "$Origin/api/auth/csrf"
    $csrfToken = ($csrf.Content | ConvertFrom-Json).csrfToken
    $csrfCookie = (($csrf.Headers['Set-Cookie'] -split ';',2)[0])
    if (!$csrfToken -or !$csrfCookie) { throw 'Sign-out CSRF token missing.' }
    & curl.exe -sS -o NUL -H "Cookie: $Cookie; $csrfCookie" --data-urlencode "csrfToken=$csrfToken" "$Origin/api/auth/signout"
    if ($LASTEXITCODE -ne 0 -or (Status '/conta' $Cookie) -ne '307' -or (Location '/conta' $Cookie) -ne '/entrar') {
        throw 'The original session remains valid after sign-out.'
    }
}

if ((Status '/conta') -ne '307') { throw 'Visitor must be redirected.' }
$landing = & curl.exe -sS "$Origin/"
if ($LASTEXITCODE -ne 0 -or ($landing -join '') -notmatch 'com o combinado') { throw 'Landing page server output is missing its main message.' }
if (($landing -join '') -notmatch 'hero-cozinha\.jpg' -or ($landing -join '') -match 'freelancer-limeira-(explore|regiao)\.png') { throw 'The initial landing response should include only the first hero image.' }
if (([regex]::Matches(($landing -join ''), 'fetchpriority="high"')).Count -ne 1) { throw 'Only the first hero carousel image should be high priority.' }
$demo = & curl.exe -sS -i -H "Origin: $Origin" -d 'profile=demo-trabalhador' "$Origin/api/demo"
if ($LASTEXITCODE -ne 0) { throw 'Demo request failed.' }
$header = @($demo | Where-Object { $_ -match '^set-cookie: authjs.session-token=' })
if ($header.Count -ne 1) { throw 'Demo session was not created.' }
$cookie = (($header[0] -split ': ',2)[1] -split ';',2)[0]
try {
    $workerLocation = Location '/conta' $cookie
    if ($workerLocation -eq '/conta/perfil') {
        $profile = & curl.exe -sS -H "Cookie: $cookie" "$Origin/conta/perfil"
        if (($profile -join '') -notmatch 'id="function-selected-cumim"' -or ($profile -join '') -notmatch 'name="availabilityWeekday"') { throw 'Worker onboarding fields are missing.' }
    } elseif ((Status '/conta' $cookie) -ne '200') { throw 'Worker account route is inaccessible.' }
    if ((Status '/conta' $cookie) -eq '200') {
        $account = & curl.exe -sS -H "Cookie: $cookie" "$Origin/conta"
        $accountHtml = $account -join ''
        if ($LASTEXITCODE -ne 0 -or $accountHtml -notmatch 'href="/vagas"' -or $accountHtml -notmatch 'href="/vagas/interesses"') {
            throw 'Worker account must provide contextual links to find vacancies and manage interests.'
        }
    }
} finally {
    RevokeSession $cookie
}
$hirer = & curl.exe -sS -i -H "Origin: $Origin" -d 'profile=demo-contratante' "$Origin/api/demo"
$hirerHeader = @($hirer | Where-Object { $_ -match '^set-cookie: authjs.session-token=' })
if ($LASTEXITCODE -ne 0 -or $hirerHeader.Count -ne 1) { throw 'Hirer session was not created.' }
$hirerCookie = (($hirerHeader[0] -split ': ',2)[1] -split ';',2)[0]
try {
    if ((Location '/conta' $hirerCookie) -eq '/conta/perfil') {
        $hirerProfile = & curl.exe -sS -H "Cookie: $hirerCookie" "$Origin/conta/perfil"
        if (($hirerProfile -join '') -notmatch 'name="establishmentName"') { throw 'Hirer establishment fields are missing.' }
    } elseif ((Status '/conta' $hirerCookie) -ne '200') { throw 'Hirer account route is inaccessible.' }
if ((Status '/conta' $hirerCookie) -eq '200') {
    $account = & curl.exe -sS -H "Cookie: $hirerCookie" "$Origin/conta"
    $accountHtml = $account -join ''
    if ($LASTEXITCODE -ne 0 -or $accountHtml -notmatch 'href="/vagas/nova"' -or $accountHtml -notmatch 'href="/vagas/minhas"') {
        throw 'Hirer account must provide contextual links to publish and manage vacancies.'
    }
}
} finally {
    RevokeSession $hirerCookie
}
Write-Output 'Visitor redirect, demo onboarding for both modes and server-side session revocation verified.'
