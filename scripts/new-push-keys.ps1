[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Subject,
    [string]$Output=(Join-Path (Split-Path -Parent $PSScriptRoot) 'bin/Somee/private/notifications-settings.json')
)
$ErrorActionPreference='Stop'
if($Subject-notmatch '^(mailto:[^\s@]+@[^\s@]+|https://[^\s]+)$'){throw 'Usá un correo de contacto mailto: o una URL HTTPS de contacto.'}
if(Test-Path -LiteralPath $Output){throw 'El archivo ya existe. Conservá las claves actuales o elegí otra ruta para evitar una rotación accidental.'}
$folder=Split-Path -Parent ([IO.Path]::GetFullPath($Output))
$null=New-Item -ItemType Directory -Path $folder -Force
function Encode([byte[]]$bytes){[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')}
$key=[Security.Cryptography.ECDsa]::Create([Security.Cryptography.ECCurve]::CreateFromFriendlyName('nistP256'))
try{
    $parameters=$key.ExportParameters($true)
    $settings=@{Notifications=@{
        PublicKey=Encode ([byte[]](@(4)+$parameters.Q.X+$parameters.Q.Y))
        PrivateKey=Encode $parameters.D
        Subject=$Subject
        SchedulerToken=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
        WorkerEnabled=$true
    }}
    $settings|ConvertTo-Json -Depth 4|Set-Content -LiteralPath $Output -Encoding utf8
    # No private key or job token is printed or added to the frontend/build package.
    [pscustomobject]@{File=[IO.Path]::GetFullPath($Output);Generated=$true;FrontendContainsPrivateKeys=$false}
}finally{$key.Dispose()}
