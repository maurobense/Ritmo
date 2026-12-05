[CmdletBinding()]
param(
    [string]$SqlServer = 'localhost',
    [int]$HttpsPort = 5449,
    [int]$HttpPort = 5099,
    [switch]$KeepRunning
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$suffix = [Guid]::NewGuid().ToString('N')
$database = "RitmoConnectTest_$suffix"
$work = Join-Path ([IO.Path]::GetTempPath()) $database
$origin = "https://localhost:$HttpsPort"
$resource = "$origin/mcp"
$clientId = 'ritmo-connect-integration'
$secret = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$demoPassword = 'Ritmo-Connect-Integration-2026'
$redirect = 'https://example.invalid/callback'
$server = $null
$passed = $false
$clients = [Collections.Generic.List[Net.Http.HttpClient]]::new()

function Require([bool]$condition, [string]$description) {
    if (!$condition) { throw $description }
}

function Browser([Net.CookieContainer]$CookieJar = [Net.CookieContainer]::new()) {
    # The certificate is generated for this loopback fixture only.
    $handler = [Net.Http.HttpClientHandler]::new()
    $handler.ServerCertificateCustomValidationCallback = [Net.Http.HttpClientHandler]::DangerousAcceptAnyServerCertificateValidator
    $handler.AllowAutoRedirect = $false
    $handler.CookieContainer = $CookieJar
    $instance = [Net.Http.HttpClient]::new($handler)
    $instance.Timeout = [TimeSpan]::FromSeconds(15)
    $clients.Add($instance)
    return $instance
}

function Query([hashtable]$values) {
    ($values.GetEnumerator() | ForEach-Object {
        [Uri]::EscapeDataString([string]$_.Key) + '=' + [Uri]::EscapeDataString([string]$_.Value)
    }) -join '&'
}

function Send($client, [string]$method, [string]$path, $body = $null, [hashtable]$headers = @{}, [switch]$Form) {
    $request = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::new($method), "$origin$path")
    try {
        foreach ($key in $headers.Keys) { $null = $request.Headers.TryAddWithoutValidation($key, [string]$headers[$key]) }
        if ($null -ne $body) {
            $raw = if ($Form) { Query $body } elseif ($body -is [string]) { $body } else { ConvertTo-Json -InputObject $body -Depth 28 -Compress }
            $media = if ($Form) { 'application/x-www-form-urlencoded' } else { 'application/json' }
            $request.Content = [Net.Http.StringContent]::new($raw, [Text.Encoding]::UTF8, $media)
        }
        $response = $client.Send($request)
        try {
            [pscustomobject]@{
                status = [int]$response.StatusCode
                path = $path.Split('?')[0]
                body = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
                challenge = [string]$response.Headers.WwwAuthenticate
                location = [string]$response.Headers.Location
                cookies = @($response.Headers.Where({$_.Key -eq 'Set-Cookie'}).Value)
            }
        } finally { $response.Dispose() }
    } finally { $request.Dispose() }
}

function Json($response, [int]$expected = 200) {
    Require ($response.status -eq $expected) "Expected HTTP $expected on $($response.path), got $($response.status): $($response.body)"
    if ($response.body) { ConvertFrom-Json -InputObject $response.body -Depth 32 }
}

function Token($client, [string]$scope) {
    $verifier = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $challenge = [Convert]::ToBase64String([Security.Cryptography.SHA256]::HashData([Text.Encoding]::ASCII.GetBytes($verifier))).TrimEnd('=').Replace('+','-').Replace('/','_')
    $parameters = @{ client_id=$clientId; response_type='code'; redirect_uri=$redirect; scope=$scope
        state='integration-test'; resource=$resource; code_challenge_method='S256'; code_challenge=$challenge }
    $page = Send $client GET ("/connect/oauth/authorize?" + (Query $parameters))
    Require ($page.status -eq 200 -and $page.body.Contains('Autorizar conexión')) "Consent did not render: $($page.status) $($page.body)"
    $anti = [regex]::Match($page.body, 'name="__RequestVerificationToken" value="([^"]+)"')
    Require $anti.Success 'OAuth consent is missing antiforgery protection'
    $parameters['ritmoDecision'] = 'allow'
    $missingCsrf = Send $client POST '/connect/oauth/authorize' $parameters -Form
    Require ($missingCsrf.status -eq 400) 'Consent without CSRF token was accepted'
    $parameters['__RequestVerificationToken'] = [Net.WebUtility]::HtmlDecode($anti.Groups[1].Value)
    $consent = Send $client POST '/connect/oauth/authorize' $parameters -Form
    Require ($consent.status -in 302,303 -and $consent.location.StartsWith($redirect)) "OAuth callback failed: $($consent.status) $($consent.body) $($consent.location)"
    $code = [regex]::Match(([Uri]$consent.location).Query, '(?:\?|&)code=([^&]+)')
    Require $code.Success "OAuth code is missing: $($consent.location -replace '\?.*','')"
    $form = @{ client_id=$clientId; client_secret=$secret; redirect_uri=$redirect; grant_type='authorization_code'
        code=[Uri]::UnescapeDataString($code.Groups[1].Value); code_verifier=$verifier; resource=$resource }
    Json (Send $client POST '/connect/oauth/token' $form -Form)
}

function Rpc($client, [string]$token, [string]$method, [hashtable]$parameters = @{}) {
    $headers = @{ Authorization="Bearer $token"; Accept='application/json, text/event-stream'; 'MCP-Protocol-Version'='2025-11-25' }
    $response = Send $client POST '/mcp' @{ jsonrpc='2.0'; id=1; method=$method; params=$parameters } $headers
    if ($response.body -match '(?m)^data:\s*(\{.+\})\r?$') { $response.body = $Matches[1] }
    $rpc = Json $response
    Require ($null -eq $rpc.error) "RPC $method failed: $($rpc.error | ConvertTo-Json -Compress)"
    return $rpc.result
}

function Tool($client, [string]$token, [string]$name, [hashtable]$arguments = @{}) {
    $result = Rpc $client $token 'tools/call' @{ name=$name; arguments=$arguments }
    Require (!$result.isError) "Tool $name failed: $($result.content | ConvertTo-Json -Compress)"
    if ($result.structuredContent) {
        if ($result.structuredContent.PSObject.Properties['result']) { return $result.structuredContent.result }
        return $result.structuredContent
    }
    ConvertFrom-Json -InputObject $result.content[0].text -Depth 32
}

function Record([string]$kind, [string]$day, [hashtable]$data) {
    @{kind=$kind;day=$day;data=$data}
}

try {
    $listeners = Get-NetTCPConnection -State Listen -LocalPort $HttpPort,$HttpsPort -ErrorAction SilentlyContinue
    Require (!$listeners) 'The test ports must be free'
    $null = New-Item -ItemType Directory -Path $work
    $rsa = [Security.Cryptography.RSA]::Create(2048)
    $request = [Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost', $rsa,
        [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $certificate = $request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddDays(-1), [DateTimeOffset]::UtcNow.AddDays(1))
    $certPath = Join-Path $work 'local.pfx'
    [IO.File]::WriteAllBytes($certPath, $certificate.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx, $secret))
    $certificate.Dispose()
    $rsa.Dispose()

    Set-Location $root
    $env:ConnectionStrings__Ritmo = "Server=$SqlServer;Database=$database;Integrated Security=True;Encrypt=True;TrustServerCertificate=True"
    $env:ASPNETCORE_ENVIRONMENT = 'Development'
    $env:Connect__PublicOrigin = $origin
    $env:Connect__ClientId = $clientId
    $env:Connect__ClientSecret = $secret
    $env:Connect__RedirectUri = $redirect
    $env:Connect__DevelopmentKeys = 'true'
    $env:ASPNETCORE_Kestrel__Certificates__Default__Path = $certPath
    $env:ASPNETCORE_Kestrel__Certificates__Default__Password = $secret

    dotnet tool run dotnet-ef database update --project src/Ritmo.Infrastructure/Ritmo.Infrastructure.csproj --startup-project Ritmo.csproj --configuration Release --no-build | Out-Null
    if ($LASTEXITCODE) { throw 'Test migrations failed' }
    $exe = (Resolve-Path 'bin/Release/net10.0/Ritmo.exe').Path
    $stdout = Join-Path $work 'stdout.txt'
    $stderr = Join-Path $work 'stderr.txt'
    $server = Start-Process -FilePath $exe -WorkingDirectory $root -ArgumentList "--urls `"$origin;http://127.0.0.1:$HttpPort`"" -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    $a = Browser
    $b = Browser
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        if ($server.HasExited) { throw "Test server stopped: $(Get-Content $stderr -Raw)" }
        try { $ready = (Send $a GET '/api/access').status -eq 200; if ($ready) { break } } catch { }
        Start-Sleep -Milliseconds 300
    }
    Require $ready 'Test server did not start'

    $metadata = Json (Send $a GET '/.well-known/oauth-protected-resource/mcp')
    Require ($metadata.resource -eq $resource -and $metadata.authorization_servers[0] -eq "$origin/") 'Invalid protected resource metadata'
    $discovery = Json (Send $a GET '/.well-known/oauth-authorization-server')
    Require ($discovery.issuer -eq "$origin/" -and 'S256' -in $discovery.code_challenge_methods_supported) 'Invalid OAuth issuer or PKCE metadata'
    $guest = Send $a POST '/mcp' '{}' @{Accept='application/json, text/event-stream'}
    Require ($guest.status -eq 401 -and $guest.challenge.Contains('resource_metadata')) 'An anonymous client reached MCP'

    $null = Json (Send $a POST '/api/access/setup' @{username='alternativa';password=$demoPassword}) 204
    $null = Json (Send $b POST '/api/access/register' @{username='cuenta2';password=$demoPassword}) 204
    $notConnected = Json (Send $a GET '/api/connect')
    Require ($notConnected.connections.Count -eq 0) 'Copying a URL appeared as authorization'
    $tokenA = Token $a 'ritmo.read ritmo.write offline_access'
    $tokenB = Token $b 'ritmo.read ritmo.write'
    $readToken = Token $b 'ritmo.read'
    $connectionA = Json (Send $a GET '/api/connect')
    $connectionB = Json (Send $b GET '/api/connect')
    Require ($connectionA.connections.Count -eq 1 -and $connectionB.connections.Count -eq 2) 'OAuth connections do not reflect actual authorizations'
    $init = Rpc $a $tokenA.access_token 'initialize' @{protocolVersion='2025-11-25';capabilities=@{};clientInfo=@{name='ritmo-integration';version='1'}}
    Require ($null -ne $init.serverInfo) 'MCP initialize failed'
    $tools = Rpc $a $tokenA.access_token 'tools/list'
    Require ('save_multiple_records' -in $tools.tools.name -and 'get_user_profile' -in $tools.tools.name -and
        'save_routines' -in $tools.tools.name -and 'save_library' -in $tools.tools.name -and
        'save_settings' -in $tools.tools.name) 'MCP tool discovery failed'
    $profile = Tool $a $tokenA.access_token 'get_user_profile'
    Require ($null -ne $profile.today) "MCP profile lacked a date: $(ConvertTo-Json -InputObject $profile -Depth 7 -Compress)"
    $today = ([datetime]$profile.today).ToString('yyyy-MM-dd')
    $yesterday = ([datetime]$today).AddDays(-1).ToString('yyyy-MM-dd')

    $food = Json (Send $a POST '/api/foods' @{name='Avena QA';referenceAmount=100;unit='g';nutrition=@{calories=380;protein=13;carbs=65;fat=7}})
    Require (@((Tool $a $tokenA.access_token 'get_foods').foods).Count -eq 1) 'MCP catalog for A is missing'
    Require (@((Tool $b $tokenB.access_token 'get_foods').foods).Count -eq 1) 'MCP shared food catalog is missing for another account'
    $null = Json (Send $a POST '/api/routine-plans' @{name='Rutina de prueba';days=@(@{name='Piernas';exercises=@(@{name='Prensa';sets=2;reps=8})})})
    $routine = (Tool $a $tokenA.access_token 'get_routines').plans[0].days[0]
    $exercise = (Tool $a $tokenA.access_token 'get_exercises' @{routineDayId=$routine.id}).exercises[0]
    $null = Json (Send $a PUT "/api/goals/$yesterday" @{mode='lose';maintenanceCalories=2500;adjustment=300;exerciseCredit=100;stepCredit=100;weightKg=105;protein=150;carbs=140;fat=80})
    $meal = Record meal $today @{mealType='breakfast';source='food';sourceId=$food.id;quantity=60}
    $training = Record training $today @{name='Prensa';minutes=45;weightKg=105;routineId=$routine.id;exercises=@(
        @{name='Prensa';sets=2;reps=8;effort='hard';routineExerciseId=$exercise.id;
            completedSets=@(@{number=1;reps=8;loadKg=150},@{number=2;reps=8;loadKg=160})})}
    $steps = Record steps $yesterday @{totalSteps=11500}
    $weight = Record weight $today @{weightKg=105.8}
    $wellness = Record wellness $today @{sleepHours=7.5;borgCr10=7.5;energy=6}
    $cardio = Record cardio $today @{activity='cycling';minutes=25;weightKg=105.8;effort='moderate'}
    $invalid = Record weight $today @{weightKg=-1}
    $incomplete = Record training $today @{name='Ejercicios sin completar'}
    $batch = @{version=1;records=@($meal,$training,$steps,$weight,$wellness,$cardio,$invalid,$incomplete)}
    $denied = Tool $b $readToken.access_token 'preview_records' @{batch=$batch}
    Require ($denied.status -eq 'forbidden') 'Read-only scope can prepare writes'
    $preview = Tool $a $tokenA.access_token 'preview_records' @{batch=$batch}
    Require ($preview.previewId -and @($preview.rows | Where-Object status -eq ready).Count -eq 6 -and
        @($preview.rows | Where-Object status -eq invalid).Count -eq 2) 'Mixed preview omitted valid or rejected rows'
    Require ((Json (Send $a GET "/api/day/$today")).goal.baseCalories -eq 2200) 'A weight preview persisted its automatic goal adjustment'
    $saveArgs = @{previewId=$preview.previewId}
    $premature = Tool $a $tokenA.access_token 'save_multiple_records' $saveArgs
    Require ($premature.code -eq 409) 'MCP wrote without confirmation'
    $cross = Tool $b $tokenB.access_token 'save_multiple_records' $saveArgs
    Require ($cross.code -eq 404) 'B can access the preview of A'
    Require ((Send $a POST "/api/connect/confirm/$($preview.previewId)").status -eq 403) 'Confirmation without CSRF was accepted'
    $approved = Json (Send $a POST "/api/connect/confirm/$($preview.previewId)" $null @{'X-Ritmo-CSRF'=$connectionA.csrfToken})
    Require ($approved.status -eq 'approved') 'The web confirmation did not authorize the MCP batch'
    $saved = Tool $a $tokenA.access_token 'save_multiple_records' $saveArgs
    Require (@($saved.rows | Where-Object status -eq saved).Count -eq 6) 'MCP did not save all approved valid records'
    $replayed = Tool $a $tokenA.access_token 'save_multiple_records' $saveArgs
    Require ($replayed.previewId -eq $saved.previewId -and $replayed.rows[0].recordId -eq $saved.rows[0].recordId) 'Same operation did not replay the receipt'

    $current = Json (Send $a GET "/api/day/$today")
    Require ($current.goal.day -eq $today -and $current.goal.baseCalories -eq 2210 -and $current.goal.weightKg -eq 105.8 -and
        $current.goal.adjustment -eq 300 -and $current.goal.exerciseCredit -eq 100 -and $current.goal.stepCredit -eq 100) 'MCP weight did not rebase the goal while preserving the chosen settings'
    Require ((Json (Send $a GET "/api/day/$yesterday")).goal.baseCalories -eq 2200) 'A new weight changed the earlier calorie target'
    Require ($current.meals.Count -eq 1 -and $current.consumed.calories -eq 228 -and $current.workouts.Count -eq 2 -and
        $current.budget -gt 2200 -and $current.weightKg -eq 105.8 -and $current.wellness.borgCr10 -eq 7.5) 'Existing pages or balance disagree with saved records'
    $sets = ($current.workouts | Where-Object Name -eq Prensa).exercises[0].completedSets
    Require ($sets.Count -eq 2 -and $sets[0].loadKg -eq 150 -and $sets[1].loadKg -eq 160) 'The distinct loads per series were lost'
    Require ((Json (Send $a GET "/api/day/$yesterday")).steps.totalSteps -eq 11500) 'Yesterday steps not saved'
    Require (@((Json (Send $b GET "/api/day/$today")).meals).Count -eq 0) 'B sees records from A'

    $headersA = @{'X-Ritmo-CSRF'=$connectionA.csrfToken}
    $headersB = @{'X-Ritmo-CSRF'=$connectionB.csrfToken}
    $duplicate = Json (Send $a POST '/api/connect/preview' $batch $headersA)
    Require ($null -eq $duplicate.previewId -and @($duplicate.rows | Where-Object status -eq duplicate).Count -eq 6) 'Same inputs through JSON created new records'
    $manual = Record meal $today @{mealType='breakfast';source='manual';name='Avena QA';quantity=60;referenceAmount=100;unit='g';nutrition=@{calories=380;protein=13;carbs=65;fat=7}}
    $file = Json (Send $b POST '/api/connect/preview' @{version=1;records=@($manual,$steps,$weight,$wellness)} $headersB)
    $confirmed = Json (Send $b POST "/api/connect/confirm/$($file.previewId)" $null $headersB)
    Require (@($confirmed.rows | Where-Object status -eq saved).Count -eq 4 -and
        $confirmed.rows[0].record.total.calories -eq $saved.rows[0].record.total.calories) 'JSON did not use the same calculations and persistence'
    $correction = Record wellness $today @{borgCr10=8.5}
    $correction.replaceExisting = $true
    $updated = Json (Send $b POST '/api/connect/preview' @{version=1;records=@($correction)} $headersB)
    $null = Json (Send $b POST "/api/connect/confirm/$($updated.previewId)" $null $headersB)
    $preserved = (Json (Send $b GET "/api/day/$today")).wellness
    Require ($preserved.borgCr10 -eq 8.5 -and $preserved.energy -eq 6) 'Updating Wellness erased omitted measurements'
    $badBody = '{"version":1,"records":[{"kind":"steps","day":"' + $today + '","data":{"totalSteps":200,"userId":"other"}}]}'
    $bad = Json (Send $b POST '/api/connect/preview' $badBody $headersB)
    Require ($bad.rows[0].status -eq 'invalid') 'Unexpected account field was accepted'

    # A photographed plan can create its graph and link a completed session in the same batch.
    $photoName = 'Foto Connect QA'
    $photo = Record routine $today @{name=$photoName;objective='Fuerza progresiva';days=@(
        @{name='Lunes Pecho';weekday=1;exercises=@(@{name='Press QA';sets=4;reps=8;repsMax=10;history=@(
            @{day=$yesterday;loadPlates=7;effort='hard';loadNote='Otra máquina'})})})}
    $photoSession = Record training $yesterday @{name='Pecho foto QA';minutes=60;weightKg=105;planName=$photoName;routineName='Lunes Pecho';
        exercises=@(@{name='Press QA';sets=4;reps=8;repsMax=10;loadPlates=7;effort='hard'})}
    $catalogBefore = Json (Send $a GET '/api/catalog')
    $photoBatch = @{version=1;records=@($photoSession,$photo)}
    $photoPreview = Json (Send $a POST '/api/connect/preview' $photoBatch $headersA)
    Require (@($photoPreview.rows | Where-Object status -eq ready).Count -eq 2) 'Plan and session dependencies did not preview'
    Require ((Json (Send $a GET '/api/catalog')).routinePlans.Count -eq $catalogBefore.routinePlans.Count) 'Preview persisted a routine'
    $null = Json (Send $a POST "/api/connect/confirm/$($photoPreview.previewId)" $null $headersA)
    $plan = (Json (Send $a GET '/api/catalog')).routinePlans | Where-Object Name -eq $photoName
    Require ($plan.days.Count -eq 1 -and $plan.days[0].exercises[0].sets -eq 4) 'Photographed plan did not persist'
    $originalExerciseId = $plan.days[0].exercises[0].id
    $photoLoads = @((Json (Send $a GET '/api/progress')).loads | Where-Object {
        $_.routineId -eq $plan.days[0].id -and $_.routineExerciseId -eq $originalExerciseId -and $_.day -eq $yesterday })
    Require ($photoLoads.Count -eq 1 -and $photoLoads[0].loadPlates -eq 7 -and $photoLoads[0].source -eq 'workout') 'Sheet/session history was duplicated or lost units'
    $photoAgain = Json (Send $a POST '/api/connect/preview' $photoBatch $headersA)
    Require (@($photoAgain.rows | Where-Object status -eq duplicate).Count -eq 2) 'Repeating a plan and session created duplicates'

    $addition = Record routine $today @{name=$photoName;days=@(
        @{name='Lunes Pecho';weekday=1;exercises=@(@{name='Press QA';sets=99;reps=99},@{name='Remo QA';sets=3;reps=10})},
        @{name='Viernes Piernas';weekday=5;exercises=@(@{name='Prensa QA';sets=3;reps=8})})}
    $additionalPreview = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($addition)} $headersA)
    Require ($additionalPreview.rows[0].status -eq 'ready' -and @($additionalPreview.rows[0].record.changes | Where-Object action -eq keep).Count -eq 1) 'Completing a plan did not identify preserved values'
    $null = Json (Send $a POST "/api/connect/confirm/$($additionalPreview.previewId)" $null $headersA)
    $plan = (Json (Send $a GET '/api/catalog')).routinePlans | Where-Object Name -eq $photoName
    Require ($plan.days.Count -eq 2 -and $plan.days[0].exercises.Count -eq 2 -and $plan.days[0].exercises[0].sets -eq 4 -and
        $plan.days[0].exercises[0].id -eq $originalExerciseId) 'Completing replaced prescriptions or changed historical links'
    $repeatedAddition = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($addition)} $headersA)
    Require ($repeatedAddition.rows[0].status -eq 'duplicate') 'Completing twice duplicated exercises'

    $weeklyJson = & node --input-type=module -e "import fs from 'node:fs'; import {readExport} from './wwwroot/connect-import.js'; console.log(JSON.stringify(readExport(fs.readFileSync('tests/fixtures/rutina-semanal-notas.txt','utf8')).file));"
    if ($LASTEXITCODE) { throw 'The actual weekly photo fixture did not parse' }
    $weekly = $weeklyJson | ConvertFrom-Json -AsHashtable -Depth 28
    $dayBeforeWeekly = Json (Send $a GET '/api/day/2026-11-09')
    $weeklyPreview = Json (Send $a POST '/api/connect/preview' $weekly $headersA)
    Require ($weeklyPreview.rows[0].status -eq 'ready' -and $weeklyPreview.rows[0].record.days.Count -eq 5 -and
        $weeklyPreview.rows[0].record.loads.Count -eq 19) 'The full five-day photo could not be reviewed'
    $null = Json (Send $a POST "/api/connect/confirm/$($weeklyPreview.previewId)" $null $headersA)
    $weeklyPlan = (Json (Send $a GET '/api/catalog')).routinePlans | Where-Object Name -eq 'Rutina semanal 1'
    $legDays = @($weeklyPlan.days | Where-Object Name -eq 'Piernas')
    Require ($legDays.Count -eq 3 -and ($legDays.weekday -join ',') -eq '1,3,5' -and
        @($legDays.id | Select-Object -Unique).Count -eq 3) 'Repeated day names were merged across weekdays'
    Require (@($weeklyPlan.days | ForEach-Object exercises).Count -eq 34 -and
        $weeklyPlan.days[0].exercises[5].loadNote -eq '10 pasadas de 30 segundos de trabajo y 15 segundos de pausa' -and
        $weeklyPlan.days[1].exercises[1].loadNote -eq 'Solo peso propio de la máquina, sin peso agregado' -and
        $weeklyPlan.days[2].exercises[6].loadNote -eq '25 minutos') 'Exercise instructions were lost while saving'
    Require ($weeklyPlan.days[0].exercises[5].measurement -eq 'intervals' -and $weeklyPlan.days[0].exercises[5].reps -eq 0 -and
        $weeklyPlan.days[0].exercises[5].durationSeconds -eq 30 -and $weeklyPlan.days[0].exercises[5].restSeconds -eq 15 -and
        $weeklyPlan.days[1].exercises[5].measurement -eq 'distance' -and $weeklyPlan.days[1].exercises[5].distanceMeters -eq 500 -and
        $weeklyPlan.days[2].exercises[6].measurement -eq 'time' -and $weeklyPlan.days[2].exercises[6].durationSeconds -eq 1500) 'Legacy interval, distance and time notes were not imported as real targets'
    Require ((Json (Send $a GET '/api/day/2026-11-09')).workouts.Count -eq $dayBeforeWeekly.workouts.Count) 'A planned routine created a performed session'
    $weeklyAgain = Json (Send $a POST '/api/connect/preview' $weekly $headersA)
    Require ($weeklyAgain.rows[0].status -eq 'duplicate') 'The same photo duplicated named weekdays or notes'
    $weeklyIds = $weeklyPlan.days.id -join ','
    $wednesdayExtra = Record routine $today @{name='Rutina semanal 1';days=@(@{name='Piernas';weekday=3;exercises=@(
        @{name='Silla de cuádriceps';notes='Pausa al final del recorrido'})})}
    $wednesdayPreview = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($wednesdayExtra)} $headersA)
    Require ($wednesdayPreview.rows[0].status -eq 'ready') 'A partial photo could not target Wednesday legs'
    $null = Json (Send $a POST "/api/connect/confirm/$($wednesdayPreview.previewId)" $null $headersA)
    $afterWednesday = (Json (Send $a GET '/api/catalog')).routinePlans | Where-Object Name -eq 'Rutina semanal 1'
    Require (($afterWednesday.days.id -join ',') -eq $weeklyIds -and
        $afterWednesday.days[2].exercises[0].loadNote -eq 'Pausa al final del recorrido' -and
        !$afterWednesday.days[0].exercises[0].loadNote -and !$afterWednesday.days[4].exercises[0].loadNote) 'Completing Wednesday changed the wrong legs day'

    $intervalDay = $weeklyPlan.days[0]
    $bike = $intervalDay.exercises | Where-Object Name -eq 'Airbike'
    $mixedInput = @{day=$today;name='Entrenamiento mixto QA';minutes=60;weightKg=105;routineId=$intervalDay.id;exercises=@(
        @{name='Airbike';routineExerciseId=$bike.id;sets=2;measurement='intervals';durationSeconds=30;restSeconds=15;effort='hard';
            completedSets=@(@{number=1;durationSeconds=30;restSeconds=15},@{number=2;durationSeconds=28;restSeconds=10})},
        @{name='Remo 500 m';sets=1;measurement='distance';distanceMeters=500;effort='moderate';completedSets=@(@{number=1;distanceMeters=750})},
        @{name='Cinta';sets=1;measurement='time';durationSeconds=1500;effort='moderate';completedSets=@(@{number=1;durationSeconds=1200})},
        @{name='Press';sets=2;reps=8;effort='hard';completedSets=@(@{number=1;reps=8;loadKg=20},@{number=2;reps=7;loadKg=20})})}
    $mixedId = [Guid]::NewGuid().ToString()
    $mixedResponse = Json (Send $a PUT "/api/live-workouts/$mixedId" $mixedInput)
    Require ($mixedResponse.exercises[0].completedSets[1].durationSeconds -eq 28 -and
        $mixedResponse.exercises[0].completedSets[1].restSeconds -eq 10 -and $mixedResponse.exercises[0].completedSets[1].reps -eq 0 -and
        $mixedResponse.exercises[1].completedSets[0].distanceMeters -eq 750 -and
        $mixedResponse.exercises[2].completedSets[0].durationSeconds -eq 1200 -and
        $mixedResponse.exercises[3].completedSets[1].reps -eq 7 -and $mixedResponse.calories -gt 0) 'Mixed performed targets or actual values were lost'
    $mixedIdSaved = (Json (Send $a GET "/api/day/$today")).workouts | Where-Object id -eq $mixedId
    Require ($mixedIdSaved.exercises[0].measurement -eq 'intervals' -and $mixedIdSaved.exercises[1].distanceMeters -eq 500) 'Mixed session was not persisted'
    $mixedInput.exercises[0].completedSets[0].durationSeconds = 0
    Require ((Send $a PUT "/api/live-workouts/$([Guid]::NewGuid())" $mixedInput).status -eq 400) 'A completed zero-duration interval was accepted'
    $mixedInput.exercises[0].completedSets[0].durationSeconds = 30
    $incompleteTarget = Record routine $today @{name='Invalid interval QA';days=@(@{name='Circuito';weekday=1;exercises=@(
        @{name='Airbike';measurement='intervals';sets=10;durationSeconds=30})})}
    Require ((Json (Send $a POST '/api/connect/preview' @{version=1;records=@($incompleteTarget)} $headersA)).rows[0].status -eq 'invalid') 'Intervals silently invented a pause'
    $mixedHistory = (Json (Send $a GET '/api/progress')).loads | Where-Object { $_.routineId -eq $intervalDay.id -and $_.exerciseName -eq 'Airbike' }
    Require ($mixedHistory.measurement -eq 'intervals' -and $mixedHistory.completedSets[1].durationSeconds -eq 28) 'Actual interval history lost its units'

    $patch = Record routine $today @{id=$plan.id;name=$photoName;days=@(@{id=$plan.days[0].id;name='Lunes Pecho';exercises=@(
        @{id=$originalExerciseId;name='Press QA';sets=5;reps=8;repsMax=10})})}
    $patch.replaceExisting = $true
    $staleFood = Record food $today @{name='Rollback food QA';unit='g';referenceAmount=100;nutrition=@{calories=100;protein=10;carbs=5;fat=4}}
    $stale = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($staleFood,$patch)} $headersA)
    $otherPatch = Record routine $today @{id=$plan.id;name=$photoName;days=@(@{id=$plan.days[0].id;name='Lunes Pecho';exercises=@(
        @{id=$originalExerciseId;name='Press QA';sets=6;reps=8;repsMax=10})})}
    $otherPatch.replaceExisting = $true
    $other = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($otherPatch)} $headersA)
    $null = Json (Send $a POST "/api/connect/confirm/$($other.previewId)" $null $headersA)
    Require ((Send $a POST "/api/connect/confirm/$($stale.previewId)" $null $headersA).status -eq 409) 'A stale routine review overwrote a newer correction'
    $afterStale = Json (Send $a GET '/api/catalog')
    Require (@($afterStale.foods | Where-Object name -eq 'Rollback food QA').Count -eq 0) 'A stale batch partially committed its food'
    $updatedPlan = $afterStale.routinePlans | Where-Object Name -eq $photoName
    Require ($updatedPlan.days.Count -eq 2 -and $updatedPlan.days[0].exercises.Count -eq 2 -and
        $updatedPlan.days[0].exercises[0].sets -eq 6) 'An update deleted omitted days or exercises'
    $foreign = Json (Send $b POST '/api/connect/preview' @{version=1;records=@($patch)} $headersB)
    Require ($foreign.rows[0].status -eq 'invalid') 'Routine IDs crossed account boundaries'

    $incompleteFood = Record food $today @{name='Macros incompletos QA';unit='g';referenceAmount=100;nutrition=@{calories=143}}
    $incompletePreview = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($incompleteFood)} $headersA)
    Require ($incompletePreview.rows[0].status -eq 'invalid') 'Missing food macros were silently invented'
    $libraryFood = Record food $today @{name='Huevo biblioteca QA';unit='g';referenceAmount=100;
        nutrition=@{calories=143;protein=12.6;carbs=0.7;fat=9.5}}
    $libraryRecipe = Record recipe $today @{name='Tortilla biblioteca QA';servings=2;ingredients=@(@{foodName='Huevo biblioteca QA';quantity=200})}
    $libraryMeal = Record meal $today @{mealType='lunch';quantity=1;source='recipe';sourceName='Tortilla biblioteca QA'}
    $libraryBatch = @{version=1;records=@($libraryMeal,$libraryRecipe,$libraryFood)}
    $libraryPreview = Json (Send $a POST '/api/connect/preview' $libraryBatch $headersA)
    Require (@($libraryPreview.rows | Where-Object status -eq ready).Count -eq 3) 'Library dependencies failed'
    Require (@((Json (Send $a GET '/api/catalog')).foods | Where-Object name -eq 'Huevo biblioteca QA').Count -eq 0) 'Library preview wrote real catalog entries'
    $librarySaved = Json (Send $a POST "/api/connect/confirm/$($libraryPreview.previewId)" $null $headersA)
    Require ($librarySaved.rows[0].record.total.calories -eq 143) 'Recipe food quantities or portions were calculated incorrectly'
    $libraryDuplicate = Json (Send $a POST '/api/connect/preview' $libraryBatch $headersA)
    Require (@($libraryDuplicate.rows | Where-Object status -eq duplicate).Count -eq 3) 'Library import was not idempotent'
    $libraryFood.replaceExisting = $true
    $libraryFood.data.id = $librarySaved.rows[2].record.id
    $libraryFood.data.nutrition.calories = 150
    $foodCorrection = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($libraryFood)} $headersA)
    $null = Json (Send $a POST "/api/connect/confirm/$($foodCorrection.previewId)" $null $headersA)
    $oldMeal = (Json (Send $a GET "/api/day/$today")).meals | Where-Object Name -eq 'Tortilla biblioteca QA'
    Require ($oldMeal.total.calories -eq 143) 'Updating library values changed a historical meal'

    $profileImport = Record profile $today @{heightCm=183}
    $goalImport = Record goal $today @{mode='lose';maintenanceCalories=2500;adjustment=500;exerciseCredit=50;stepCredit=50;
        weightKg=105;protein=170;carbs=100;fat=90;weeklyWeightChangeKg=1}
    $goalImport.replaceExisting = $true
    $settingsPreview = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($goalImport,$profileImport)} $headersA)
    $null = Json (Send $a POST "/api/connect/confirm/$($settingsPreview.previewId)" $null $headersA)
    $settingsDay = Json (Send $a GET "/api/day/$today")
    Require ($settingsDay.heightCm -eq 183 -and $settingsDay.goal.baseCalories -eq 2000) 'Profile or goal import failed'
    $settingsAgain = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($goalImport,$profileImport)} $headersA)
    Require (@($settingsAgain.rows | Where-Object status -eq duplicate).Count -eq 2) 'Settings import was not idempotent'

    . (Join-Path $PSScriptRoot 'EquipmentCardio.Integration.ps1')
    . (Join-Path $PSScriptRoot 'Water.Integration.ps1')
    . (Join-Path $PSScriptRoot 'WeightPlan.Integration.ps1')

    . (Join-Path $PSScriptRoot 'Social.Integration.ps1')
    . (Join-Path $PSScriptRoot 'LibrarySocial.Integration.ps1')
    . (Join-Path $PSScriptRoot 'FoodNameReuse.Integration.ps1')

    $null = Json (Send $a POST "/api/connect/revoke/$($connectionA.connections[0].id)" $null $headersA) 204
    $revoked = Send $a POST '/mcp' '{}' @{Authorization="Bearer $($tokenA.access_token)";Accept='application/json, text/event-stream'}
    Require ($revoked.status -eq 401) 'A revoked connection can still access MCP'
    $refreshBody = @{client_id=$clientId;client_secret=$secret;grant_type='refresh_token';refresh_token=$tokenA.refresh_token;resource=$resource}
    Require ((Send $a POST '/connect/oauth/token' $refreshBody -Form).status -eq 400) 'A revoked connection can still refresh'
    . (Join-Path $PSScriptRoot 'Session.Integration.ps1')

    # Password changes are online-only, scoped to the cookie account, and require CSRF + the current password.
    $guestAccount = Browser
    Require ((Send $guestAccount GET '/api/access/security').status -eq 401) 'An anonymous client can administer passwords'
    $oldSession = Browser
    $null = Json (Send $oldSession POST '/api/access/login' @{username='alternativa';password=$demoPassword}) 204
    $accountBefore = Json (Send $a GET '/api/access')
    $dayBeforePassword = (Send $a GET "/api/day/$today").body
    $security = Json (Send $a GET '/api/access/security')
    $passwordHeaders = @{'X-Ritmo-CSRF'=$security.csrfToken;'X-Ritmo-Account'=$accountBefore.user.id}
    $newPassword = 'Ritmo-New-Integration-2026'
    $passwordInput = @{currentPassword=$demoPassword;newPassword=$newPassword;confirmPassword=$newPassword}
    Require ((Send $a POST '/api/access/password' $passwordInput).status -eq 403) 'Password change accepted without CSRF'
    $passwordInput.confirmPassword = 'Other-Confirmation-2026'
    Require ((Send $a POST '/api/access/password' $passwordInput $passwordHeaders).status -eq 400) 'Password confirmation was ignored'
    $passwordInput.confirmPassword = $newPassword
    $passwordInput.currentPassword = 'Wrong-Password-2026'
    Require ((Send $a POST '/api/access/password' $passwordInput $passwordHeaders).status -eq 400) 'Wrong current password was accepted'
    $passwordInput.currentPassword = $demoPassword
    $passwordInput.newPassword = 'short'
    $passwordInput.confirmPassword = 'short'
    Require ((Send $a POST '/api/access/password' $passwordInput $passwordHeaders).status -eq 400) 'Short new password was accepted'
    $passwordInput.newPassword = $demoPassword
    $passwordInput.confirmPassword = $demoPassword
    Require ((Send $a POST '/api/access/password' $passwordInput $passwordHeaders).status -eq 400) 'An unchanged password was accepted'
    $passwordInput.newPassword = $newPassword
    $passwordInput.confirmPassword = $newPassword
    $foreignHeaders = @{'X-Ritmo-CSRF'=$security.csrfToken;'X-Ritmo-Account'=(Json (Send $b GET '/api/access')).user.id}
    Require ((Send $a POST '/api/access/password' $passwordInput $foreignHeaders).status -eq 401) 'A stale browser could change another active account'
    $null = Json (Send $a POST '/api/access/password' $passwordInput $passwordHeaders) 204
    Require ((Json (Send $a GET '/api/access')).user.id -eq $accountBefore.user.id) 'Current session was lost after password change'
    Require ((Send $a GET "/api/day/$today").body -eq $dayBeforePassword) 'Changing password modified diary data'
    Require ((Send $oldSession GET "/api/day/$today").status -eq 401) 'An old session survived a password change'
    Require ((Send $b GET "/api/day/$today").status -eq 200) 'Changing one password signed out another user'
    $checkLogin = Browser
    Require ((Send $checkLogin POST '/api/access/login' @{username='alternativa';password=$demoPassword}).status -eq 401) 'The old password still works'
    $null = Json (Send $checkLogin POST '/api/access/login' @{username='alternativa';password=$newPassword}) 204
    Require ((Json (Send $checkLogin GET '/api/access')).user.id -eq $accountBefore.user.id) 'The new password cannot open the same diary'
    $passed = $true
    Write-Output 'Passed: password validation, CSRF, account isolation, existing data preserved, current session renewed, other sessions rejected, old password rejected, new login.'
    Write-Output 'Passed: OAuth/PKCE, MCP discovery/scopes, account isolation, approvals, all record types, atomic preview, routine completion, stable exercise links, historical units, replay, stale batch rollback, library dependencies, profile/goals, balance, revocation.'
    if ($KeepRunning) { Write-Output "QA HTTP http://127.0.0.1:$HttpPort, PID $($server.Id), DB $database, dir $work" }
}
catch {
    if ($stdout -and (Test-Path -LiteralPath $stdout)) {
        Get-Content -LiteralPath $stdout | Select-String 'Exception:|^\s+at Ritmo\.' | Select-Object -Last 15 | Write-Output
    }
    throw
}
finally {
    foreach ($instance in $clients) { $instance.Dispose() }
    if (!$KeepRunning -or !$passed) {
        if ($server -and !$server.HasExited) { Stop-Process -InputObject $server; $server.WaitForExit(5000) | Out-Null }
        sqlcmd -S $SqlServer -E -C -b -d master -Q "IF DB_ID('$database') IS NOT NULL DROP DATABASE [$database];" | Out-Null
        foreach ($name in 'local.pfx','stdout.txt','stderr.txt') {
            $path = Join-Path $work $name
            if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
        }
        if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work }
    }
}
