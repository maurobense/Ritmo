[CmdletBinding()]
param([string]$Name = 'Ritmo-Frontend-Netlify-Corregido')

$ErrorActionPreference = 'Stop'
if ($Name -notmatch '^Ritmo-Frontend-[A-Za-z0-9-]+$') { throw 'Nombre de paquete inválido.' }
$workspace = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$destination = Join-Path $workspace 'bin/Netlify'
$null = New-Item -ItemType Directory -Path $destination -Force
$staging = Join-Path $destination ('frontend-' + [Guid]::NewGuid().ToString('N'))
$archive = Join-Path $destination ($Name + '.zip')
if (Test-Path -LiteralPath $archive) { throw 'El paquete ya existe. Elegí otro nombre para conservarlo.' }
$null = New-Item -ItemType Directory -Path $staging
Get-ChildItem -LiteralPath (Join-Path $workspace 'wwwroot') -Force | Copy-Item -Destination $staging -Recurse
Copy-Item -LiteralPath (Join-Path $workspace 'deploy/netlify/_redirects') -Destination (Join-Path $staging '_redirects')

[IO.Compression.ZipFile]::CreateFromDirectory($staging, $archive, [IO.Compression.CompressionLevel]::Optimal, $false)
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
    foreach ($name in @('index.html', '_headers', '_redirects', 'app.js', 'meal-planner.js', 'sw.js', 'icons/icon-192-v2.png')) {
        if (!$zip.GetEntry($name)) { throw "Falta $name en la raíz del ZIP." }
    }
    $reader = [IO.StreamReader]::new($zip.GetEntry('_redirects').Open())
    try {
        if ($reader.ReadToEnd().Trim() -ne '/api/* https://ritmo.somee.com/api/:splat 200') {
            throw 'La conexión de Netlify al backend no coincide con la configuración esperada.'
        }
    } finally { $reader.Dispose() }
    if ($zip.Entries.FullName | Where-Object { $_ -match '(^|/)(private|bin|obj)/|web\.config$|appsettings.*\.json$|\.(dll|sql|pdb)$' }) {
        throw 'El paquete contiene archivos ajenos al frontend.'
    }
    foreach ($source in Get-ChildItem -LiteralPath (Join-Path $workspace 'wwwroot') -File -Recurse) {
        $relative = [IO.Path]::GetRelativePath((Join-Path $workspace 'wwwroot'), $source.FullName).Replace('\', '/')
        $entry = $zip.GetEntry($relative)
        if (!$entry) { throw "Falta $relative" }
        $stream = $entry.Open()
        try {
            if ([Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)) -ne (Get-FileHash -LiteralPath $source.FullName).Hash) {
                throw "No coincide el archivo publicado: $relative"
            }
        } finally { $stream.Dispose() }
    }
    [pscustomobject]@{ Path = $archive; Files = $zip.Entries.Count; Bytes = (Get-Item -LiteralPath $archive).Length; Verified = $true }
} finally { $zip.Dispose() }
