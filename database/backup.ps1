[CmdletBinding()]
param(
    [ValidatePattern('^[A-Za-z_][A-Za-z0-9_]{0,62}$')]
    [string]$DatabaseName = 'stadium_ticketing_dev',

    [ValidateRange(1, 65535)]
    [int]$PgPort = 5432
)

$ErrorActionPreference = 'Stop'
$pgDump = Get-Command pg_dump -ErrorAction SilentlyContinue
if (-not $pgDump) {
    throw 'PostgreSQL 17 command-line tools (pg_dump) must be installed and available on PATH.'
}

$backupDirectory = Join-Path $PSScriptRoot 'backups'
New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$baseName = '{0}-schema-{1}' -f $DatabaseName, $timestamp
$partialFile = Join-Path $backupDirectory ($baseName + '.dump.partial')
$backupFile = Join-Path $backupDirectory ($baseName + '.dump')

$environmentNames = @('PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD')
$previousEnvironment = @{}
foreach ($name in $environmentNames) {
    $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

try {
    $env:PGHOST = 'localhost'
    $env:PGPORT = [string]$PgPort
    if (-not $env:PGUSER -and $env:DB_USERNAME) {
        $env:PGUSER = $env:DB_USERNAME
    }
    if ([string]::IsNullOrEmpty($env:PGPASSWORD) -and
        -not [string]::IsNullOrEmpty($env:DB_PASSWORD)) {
        $env:PGPASSWORD = $env:DB_PASSWORD
    }

    $arguments = @(
        '--format=custom',
        '--schema-only',
        '--no-owner',
        '--no-acl',
        '--file', $partialFile,
        '--dbname', $DatabaseName
    )
    & $pgDump.Source @arguments
    if ($LASTEXITCODE -ne 0) {
        if (Test-Path $partialFile) {
            Remove-Item -LiteralPath $partialFile -Force
        }
        throw 'Schema-only backup failed. No table data was exported.'
    }

    Move-Item -LiteralPath $partialFile -Destination $backupFile
    Write-Output "Schema-only backup saved locally: $backupFile"
    Write-Output 'This backup contains no table rows and is excluded from Git.'
}
finally {
    foreach ($name in $environmentNames) {
        [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process')
    }
}
