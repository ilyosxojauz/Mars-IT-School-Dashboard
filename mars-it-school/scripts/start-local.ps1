[CmdletBinding()]
param([switch]$DatabaseOnly,[switch]$WithAlgo)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $project

function Get-LocalStatus([string]$component) {
    & node --env-file=.env scripts/check-local.mjs $component | Out-Host
    return $LASTEXITCODE
}

function Wait-ForLocalService([string]$component, [string]$logFile, [Diagnostics.Process]$process) {
    $deadline = [DateTime]::UtcNow.AddSeconds(75)
    do {
        $status = Get-LocalStatus $component
        if ($status -eq 0) { return }
        if ($status -eq 1 -or ($process -and $process.HasExited)) { break }
        Start-Sleep -Seconds 1
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "$component did not become ready. Log: $logFile"
}

function Invoke-LocalStartup([string]$name, [scriptblock]$action) {
    $startupLock = [Threading.Mutex]::new($false, "Local\MarsDashboardStartup-$name")
    $lockAcquired = $false
    try {
        try {
            $lockAcquired = $startupLock.WaitOne([TimeSpan]::FromSeconds(150))
        } catch [Threading.AbandonedMutexException] {
            $lockAcquired = $true
        }
        if (!$lockAcquired) { throw 'Another dashboard startup is still in progress.' }
        & $action
    } finally {
        if ($lockAcquired) { $startupLock.ReleaseMutex() }
        $startupLock.Dispose()
    }
}

function Start-LocalDatabase([string]$dataDirectory, [string]$versionFile, [string]$databasePort) {
    $databaseLog = Join-Path $dataDirectory 'start-postgres.stderr.log'
    $databaseStatus = Get-LocalStatus 'database'
    $databaseProcess = $null
    if ($databaseStatus -eq 2) {
        $major = (Get-Content -LiteralPath $versionFile -TotalCount 1).Trim()
        if ($major -notmatch '^\d+$') { throw 'The existing PostgreSQL version marker is invalid.' }
        $postgres = Join-Path $env:ProgramFiles "PostgreSQL\$major\bin\postgres.exe"
        if (!(Test-Path -LiteralPath $postgres -PathType Leaf)) {
            throw "PostgreSQL $major executable not found: $postgres"
        }
        Write-Host "Starting PostgreSQL on port $databasePort..."
        $databaseProcess = Start-Process -FilePath $postgres -ArgumentList @('-D', ('"{0}"' -f $dataDirectory), '-h', '127.0.0.1', '-p', $databasePort) `
            -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardError $databaseLog `
            -RedirectStandardOutput (Join-Path $dataDirectory 'start-postgres.stdout.log') -PassThru
    } elseif ($databaseStatus -eq 1) {
        throw 'The running PostgreSQL service does not match this project.'
    }
    if ($databaseStatus -ne 0) { Wait-ForLocalService 'database' $databaseLog $databaseProcess }
    Write-Host "PostgreSQL is ready on 127.0.0.1:$databasePort."
}

function Start-LocalDashboard([string]$dataDirectory) {
    $dashboardLog = Join-Path $dataDirectory 'start-dashboard.stderr.log'
    $dashboardStatus = Get-LocalStatus 'dashboard'
    $dashboardProcess = $null
    if ($dashboardStatus -eq 2) {
        Write-Host 'Starting MARS Dashboard...'
        $env:MARS_DEV_IN_PROCESS = '1'
        $env:PORT = '3000'
        $dashboardProcess = Start-Process -FilePath $env:ComSpec -ArgumentList '/d', '/c', 'npm.cmd run dev' `
            -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardError $dashboardLog `
            -RedirectStandardOutput (Join-Path $dataDirectory 'start-dashboard.stdout.log') -PassThru
    } elseif ($dashboardStatus -eq 1) {
        throw 'Port 3000 is occupied or the Dashboard returned an error.'
    }
    if ($dashboardStatus -ne 0) { Wait-ForLocalService 'dashboard' $dashboardLog $dashboardProcess }
    Write-Host 'MARS Dashboard is ready at http://127.0.0.1:3000/login'
}

function Start-LocalAlgo([string]$dataDirectory) {
    $tokenFile = Join-Path $dataDirectory 'algo-runner.token'
    if (!(Test-Path -LiteralPath $tokenFile -PathType Leaf)) {
        $token = & node -p "require('node:crypto').randomBytes(32).toString('hex')"
        if ($LASTEXITCODE -ne 0 -or $token -notmatch '^[a-f0-9]{64}$') { throw 'Cannot generate an Algo runner token.' }
        [System.IO.File]::WriteAllText($tokenFile, $token)
    }
    $status = Get-LocalStatus 'algo'
    if ($status -eq 2) {
        $log = Join-Path $dataDirectory 'algo-runner.stderr.log'
        $process = Start-Process -FilePath (Get-Command node).Source -ArgumentList @('--permission', '--allow-worker', '--allow-net', '--allow-fs-read=scripts/algo', '--allow-fs-read=.postgres/algo-runner.token', 'scripts/algo/server.mjs') `
            -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardError $log `
            -RedirectStandardOutput (Join-Path $dataDirectory 'algo-runner.stdout.log') -PassThru
        Wait-ForLocalService 'algo' $log $process
    } elseif ($status -ne 0) {
        throw 'Algo runner port is occupied or checking is unavailable.'
    }
    Write-Host 'Algo runner is ready on 127.0.0.1:3017.'
}

function Start-LocalNotifications([string]$dataDirectory) {
    $status=Get-LocalStatus 'notifications'
    if ($status -eq 2) {
        $log=Join-Path $dataDirectory 'notifications.stderr.log'
        $process=Start-Process -FilePath (Get-Command node).Source -ArgumentList @('--env-file=.env','scripts/notifications-worker.mjs') `
            -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardError $log `
            -RedirectStandardOutput (Join-Path $dataDirectory 'notifications.stdout.log') -PassThru
        Wait-ForLocalService 'notifications' $log $process
    } elseif ($status -ne 0) {
        throw 'Notification worker status unavailable.'
    }
    Write-Host 'Notification worker is ready.'
}

try {
    $dataDirectory = Join-Path $project '.postgres'
    $versionFile = Join-Path $dataDirectory 'PG_VERSION'
    if (!(Test-Path -LiteralPath $versionFile -PathType Leaf) -or
        !(Test-Path -LiteralPath (Join-Path $dataDirectory 'global\pg_control') -PathType Leaf)) {
        throw 'The existing PostgreSQL data directory is missing or incomplete.'
    }
    if (!(Test-Path -LiteralPath 'node_modules\next\package.json' -PathType Leaf)) {
        throw 'Dashboard dependencies are missing.'
    }
    $databasePort = & node --env-file=.env scripts/check-local.mjs port
    if ($LASTEXITCODE -ne 0 -or $databasePort -notmatch '^\d{1,5}$') {
        throw 'Cannot read the PostgreSQL port from .env.'
    }

    Invoke-LocalStartup "Database-$databasePort" { Start-LocalDatabase $dataDirectory $versionFile $databasePort }
    if (!$DatabaseOnly) {
        $null = Get-Command npm.cmd -ErrorAction Stop
        Invoke-LocalStartup 'Dashboard-3000' { Start-LocalDashboard $dataDirectory }
    }
    if (!$DatabaseOnly -or $WithAlgo) {
        try {
            Invoke-LocalStartup 'Algo-3017' { Start-LocalAlgo $dataDirectory }
        } catch {
            Write-Warning $_.Exception.Message
        }
    }
    if (!$DatabaseOnly -or $WithAlgo) {
        try { Invoke-LocalStartup 'Notifications' { Start-LocalNotifications $dataDirectory } }
        catch { Write-Warning $_.Exception.Message }
    }
    exit 0
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
