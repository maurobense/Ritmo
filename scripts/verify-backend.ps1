[CmdletBinding()]
param([switch]$SqlIntegration)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot

function Run-Dotnet([string[]]$DotnetArguments) {
    & dotnet @DotnetArguments
    if ($LASTEXITCODE -ne 0) {
        throw "Falló dotnet $($DotnetArguments -join ' ')"
    }
}

Push-Location $workspace
try {
    Run-Dotnet @('restore', 'Ritmo.slnx')
    Run-Dotnet @('tool', 'restore')
    Run-Dotnet @('build', 'Ritmo.slnx', '-c', 'Release', '--no-restore', '-warnaserror')
    Run-Dotnet @('test', 'tests/Ritmo.Backend.Tests/Ritmo.Backend.Tests.csproj', '-c', 'Release', '--no-build')
    Run-Dotnet @('format', 'whitespace', 'Ritmo.slnx', '--no-restore', '--verify-no-changes', '--exclude', 'src/Ritmo.Infrastructure/Persistence/Migrations')
    if ($SqlIntegration) {
        & (Join-Path $workspace 'tests/Connect.Integration.ps1')
        if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de integración SQL.' }
    }
}
finally {
    Pop-Location
}
