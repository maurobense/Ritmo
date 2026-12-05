[CmdletBinding()]
param([string]$Name = 'Ritmo-Backend-Plan-Automatico')

$ErrorActionPreference = 'Stop'
if ($Name -notmatch '^Ritmo-Backend-[A-Za-z0-9-]+$') { throw 'Nombre de paquete inválido.' }
$workspace = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$destination = Join-Path $workspace 'bin/Somee'
$null = New-Item -ItemType Directory -Path $destination -Force
$staging = Join-Path $destination ('publish-' + [Guid]::NewGuid().ToString('N'))
$archive = Join-Path $destination ($Name + '.zip')
if (Test-Path -LiteralPath $archive) { throw "Ya existe $archive. Elegí un nombre nuevo para conservar el paquete anterior." }

function Remove-PublishedFile([IO.FileInfo]$File) {
    $resolved = [IO.Path]::GetFullPath($File.FullName)
    if (!$resolved.StartsWith($staging + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'La limpieza salió de la carpeta de publicación.'
    }
    Remove-Item -LiteralPath $resolved
}

# Requires the Release build to have passed verification; no credentials are needed to package it.
& dotnet publish (Join-Path $workspace 'Ritmo.csproj') -c Release --no-build --no-restore -o $staging
if ($LASTEXITCODE -ne 0) { throw 'Falló la publicación del backend.' }
Get-ChildItem -LiteralPath $staging -Recurse -File |
    Where-Object { $_.Extension -eq '.pdb' -or $_.Name -in @('web.config', 'appsettings.Local.json', 'appsettings.Development.json') } |
    ForEach-Object { Remove-PublishedFile $_ }

# Production configuration belongs to the existing IIS environment, never to the downloadable ZIP.
$settingsPath = Join-Path $staging 'appsettings.json'
$settings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json -AsHashtable
$publicSettings = @{}
if ($settings.ContainsKey('Logging')) { $publicSettings['Logging'] = $settings['Logging'] }
$publicSettings | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $settingsPath -Encoding utf8

$assemblies = @{
    'Ritmo.dll' = Join-Path $workspace 'bin/Release/net10.0/Ritmo.dll'
    'Ritmo.Domain.dll' = Join-Path $workspace 'src/Ritmo.Domain/bin/Release/net10.0/Ritmo.Domain.dll'
    'Ritmo.Application.dll' = Join-Path $workspace 'src/Ritmo.Application/bin/Release/net10.0/Ritmo.Application.dll'
    'Ritmo.Infrastructure.dll' = Join-Path $workspace 'src/Ritmo.Infrastructure/bin/Release/net10.0/Ritmo.Infrastructure.dll'
}
foreach ($assembly in $assemblies.Keys) {
    $published = Join-Path $staging $assembly
    if ((Get-FileHash -LiteralPath $published).Hash -ne (Get-FileHash -LiteralPath $assemblies[$assembly]).Hash) {
        throw "El ensamblado publicado no coincide con el compilado: $assembly"
    }
}
[IO.Compression.ZipFile]::CreateFromDirectory($staging, $archive, [IO.Compression.CompressionLevel]::Optimal, $false)
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
    if ($zip.Entries.FullName | Where-Object { $_ -match '(^|/)(private|tests|bin|obj)/|\.(pdb|sql|cs|csproj|ps1)$|(^|/)web\.config$|appsettings\.(Local|Development)\.json$' }) {
        throw 'El paquete contiene archivos privados, de desarrollo o de configuración local.'
    }
    foreach ($assembly in $assemblies.Keys) {
        $entry = $zip.GetEntry($assembly)
        if ($null -eq $entry) { throw "Falta un ensamblado en el ZIP: $assembly" }
        $stream = $entry.Open()
        try {
            $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream))
            if ($hash -ne (Get-FileHash -LiteralPath $assemblies[$assembly]).Hash) { throw "Falló la verificación del ZIP: $assembly" }
        } finally { $stream.Dispose() }
    }
    [pscustomobject]@{ Path = $archive; Files = $zip.Entries.Count; Bytes = (Get-Item -LiteralPath $archive).Length; Verified = $true }
} finally { $zip.Dispose() }
