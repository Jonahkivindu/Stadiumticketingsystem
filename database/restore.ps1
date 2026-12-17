[CmdletBinding()]
param(
    [ValidatePattern('^[A-Za-z_][A-Za-z0-9_]{0,62}$')]
    [string]$DatabaseName = 'stadium_ticketing_dev',

    [ValidateRange(1, 65535)]
    [int]$PgPort = 5432,

    [string]$PgHost = 'localhost',

    [string]$DatabaseUser = $env:DB_USERNAME
)

$ErrorActionPreference = 'Stop'

if ($PgHost -notin @('localhost', '127.0.0.1')) {
    throw 'This restore script only connects to a local PostgreSQL server.'
}
if ($DatabaseName -in @('postgres', 'template0', 'template1', 'stadium_ticketing_test')) {
    throw 'Refusing to use a system database or the protected test database.'
}

$psql = Get-Command psql -ErrorAction SilentlyContinue
$createdb = Get-Command createdb -ErrorAction SilentlyContinue
if (-not $psql -or -not $createdb) {
    throw 'PostgreSQL 17 command-line tools (psql and createdb) must be installed and available on PATH.'
}

$repositoryRoot = Split-Path -Parent $PSScriptRoot
$backendDirectory = Join-Path $repositoryRoot 'stadium-ticketing-backend'
$mavenWrapper = Join-Path $backendDirectory 'mvnw.cmd'
$seedFile = Join-Path $PSScriptRoot 'seed.sql'
if (-not (Test-Path $mavenWrapper) -or -not (Test-Path $seedFile)) {
    throw 'The backend Maven wrapper or database seed file is missing.'
}

if ([string]::IsNullOrWhiteSpace($DatabaseUser)) {
    $DatabaseUser = Read-Host 'PostgreSQL role with CREATEDB permission'
}
if ([string]::IsNullOrWhiteSpace($DatabaseUser)) {
    throw 'A PostgreSQL role is required.'
}

$databasePassword = $env:DB_PASSWORD
if ([string]::IsNullOrEmpty([string]$databasePassword)) {
    $databasePassword = $env:PGPASSWORD
}
if ([string]::IsNullOrEmpty([string]$databasePassword)) {
    $securePassword = Read-Host 'PostgreSQL password (press Enter if not required)' -AsSecureString
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    try {
        $databasePassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    }
}

$environmentNames = @(
    'DATABASE_URL', 'DB_USERNAME', 'DB_PASSWORD',
    'PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD'
)
$previousEnvironment = @{}
foreach ($name in $environmentNames) {
    $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

try {
    $env:PGHOST = $PgHost
    $env:PGPORT = [string]$PgPort
    $env:PGUSER = $DatabaseUser
    $env:PGPASSWORD = $databasePassword
    $env:DB_USERNAME = $DatabaseUser
    $env:DB_PASSWORD = $databasePassword

    $serverVersion = & $psql.Source -X --no-align --tuples-only --set=ON_ERROR_STOP=1 --dbname postgres --command 'SHOW server_version_num;'
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not connect to the local PostgreSQL server.'
    }
    $serverVersionNumber = 0
    if (-not [int]::TryParse(($serverVersion | Out-String).Trim(), [ref]$serverVersionNumber) -or
        [Math]::Floor($serverVersionNumber / 10000) -ne 17) {
        throw 'PostgreSQL 17 is required for this setup.'
    }

    $existingDatabase = & $psql.Source -X --no-align --tuples-only --set=ON_ERROR_STOP=1 --dbname postgres --command "SELECT 1 FROM pg_database WHERE datname = '$DatabaseName';"
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not verify whether the requested database already exists.'
    }
    if (($existingDatabase | Out-String).Trim() -eq '1') {
        throw "Database '$DatabaseName' already exists; it was left untouched. Choose a new database name."
    }

    $createArguments = @(
        '--host', $PgHost,
        '--port', [string]$PgPort,
        '--username', $DatabaseUser,
        '--owner', $DatabaseUser,
        '--template', 'template0',
        $DatabaseName
    )
    & $createdb.Source @createArguments
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not create the new database. No existing database was dropped or replaced.'
    }

    $env:DATABASE_URL = "jdbc:postgresql://${PgHost}:$PgPort/$DatabaseName"
    Push-Location $backendDirectory
    try {
        & $mavenWrapper -q flyway:migrate
        $migrationExitCode = $LASTEXITCODE
    }
    finally {
        Pop-Location
    }
    if ($migrationExitCode -ne 0) {
        throw "Flyway migration failed. The new database '$DatabaseName' was left in place for inspection; no cleanup SQL was run."
    }

    & $psql.Source -X --set=ON_ERROR_STOP=1 --dbname $DatabaseName --file $seedFile
    if ($LASTEXITCODE -ne 0) {
        throw "The migrations completed, but demo seeding failed. The new database '$DatabaseName' was left in place for inspection."
    }

    Write-Output "Initialized fresh local PostgreSQL database '$DatabaseName' with Flyway and synthetic demo data."
}
finally {
    foreach ($name in $environmentNames) {
        [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process')
    }
}
