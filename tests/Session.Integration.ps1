# The parent fixture creates a disposable database and loopback-only server.
$rememberedJar = [Net.CookieContainer]::new()
$closingBrowser = Browser $rememberedJar
$loginResponse = Send $closingBrowser POST '/api/access/login' @{username='alternativa';password=$demoPassword}
$null = Json $loginResponse 204
$sessionCookie = $rememberedJar.GetCookies([Uri]$origin)['Ritmo.Account']
Require ($null -ne $sessionCookie -and $sessionCookie.Expires.ToUniversalTime() -gt [DateTime]::UtcNow.AddDays(89)) 'Login did not create a persistent 90-day cookie'
Require ($sessionCookie.HttpOnly -and $sessionCookie.Secure) 'Persistent session lost its secure cookie flags'
Require (($loginResponse.cookies -join ';') -match 'samesite=strict') 'Persistent session weakened SameSite'
$rememberedUser = (Json (Send $closingBrowser GET '/api/access')).user.id
$closingBrowser.Dispose()
$reopenedBrowser = Browser $rememberedJar
Require ((Json (Send $reopenedBrowser GET '/api/access')).user.id -eq $rememberedUser) 'Closing and reopening a browser lost the session'
$keyProtection = sqlcmd -S $SqlServer -E -C -b -h -1 -d $database -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM DataProtectionKeys WHERE Xml LIKE '%encryptedSecret%' AND Xml LIKE '%DpapiXmlDecryptor%';"
Require ($LASTEXITCODE -eq 0 -and [int](($keyProtection -join '').Trim()) -gt 0) 'Windows session keys were not encrypted and persisted in SQL'
Require ($server.Path -eq (Join-Path $root 'bin/Release/net10.0/Ritmo.exe')) 'Unexpected fixture process'
Stop-Process -InputObject $server
$server.WaitForExit(5000) | Out-Null
$server = Start-Process -FilePath $exe -WorkingDirectory $root -ArgumentList "--urls `"$origin;http://127.0.0.1:$HttpPort`"" -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
$ready = $false
for($attempt=0;$attempt -lt 30;$attempt++) {
    if($server.HasExited){throw 'Restarted fixture exited unexpectedly'}
    try {$ready=(Send $reopenedBrowser GET '/api/access').status -eq 200;if($ready){break}}catch{}
    Start-Sleep -Milliseconds 300
}
Require $ready 'Restarted fixture was unavailable'
Require ((Json (Send $reopenedBrowser GET '/api/access')).user.id -eq $rememberedUser) 'Server restart invalidated a remembered session'
Require ((Send $a GET "/api/day/$today").status -eq 200 -and (Send $b GET "/api/day/$today").status -eq 200) 'Server restart signed out existing accounts'
$null = Json (Send $reopenedBrowser POST '/api/access/logout') 204
Require ($null -eq (Json (Send $reopenedBrowser GET '/api/access')).user) 'Explicit logout kept its browser signed in'
Require ((Send $a GET "/api/day/$today").status -eq 200) 'Logging out one browser signed out another device'
Write-Output 'Passed: persistent 90-day cookie, HttpOnly/Secure/SameSite, browser reopen, encrypted SQL key ring, server restart, device-local logout.'
