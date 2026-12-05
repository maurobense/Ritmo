[CmdletBinding()]
param([string]$SqlServer='localhost',[int]$HttpPort=5117,[switch]$KeepRunning)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$database='RitmoNotificationTest_'+[guid]::NewGuid().ToString('N')
$work=Join-Path $root ('bin/notification-test/'+$database)
$null=New-Item -ItemType Directory -Path $work -Force
$base="http://127.0.0.1:$HttpPort"
$password='Notification-Test-'+[guid]::NewGuid().ToString('N')
$jobKey=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
function Encode([byte[]]$bytes){[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')}
$vapid=[Security.Cryptography.ECDsa]::Create([Security.Cryptography.ECCurve]::CreateFromFriendlyName('nistP256'))
$parameters=$vapid.ExportParameters($true)
$publicKey=Encode ([byte[]](@(4)+$parameters.Q.X+$parameters.Q.Y))
$privateKey=Encode $parameters.D
$vapid.Dispose()
$variables=@{
 ConnectionStrings__Ritmo="Server=$SqlServer;Database=$database;Integrated Security=True;Encrypt=True;TrustServerCertificate=True"
 ASPNETCORE_ENVIRONMENT='Development'
 Connect__PublicOrigin='https://localhost:5467'
 Connect__ClientId='notification-integration'
 Connect__ClientSecret=$jobKey
 Connect__RedirectUri='https://example.invalid/callback'
 Connect__DevelopmentKeys='true'
 Notifications__WorkerEnabled='false'
 Notifications__PublicKey=$publicKey
 Notifications__PrivateKey=$privateKey
 Notifications__Subject='mailto:notification-test@example.invalid'
 Notifications__SchedulerToken=$jobKey
}
$previous=@{};$server=$null;$passed=$false
function Require([bool]$condition,[string]$description){if(!$condition){throw $description}}
function Api($session,$method,$path,$body=$null,$headers=@{}){
 $args=@{Uri="$base/api/$path";Method=$method;WebSession=$session;Headers=$headers;TimeoutSec=30}
 if($null-ne $body){$args.ContentType='application/json';$args.Body=ConvertTo-Json -InputObject $body -Depth 20 -Compress}
 Invoke-RestMethod @args
}
function Job(){Invoke-RestMethod -Uri "$base/internal/jobs/notifications" -Method Post -Headers @{'X-Ritmo-Job-Key'=$jobKey} -TimeoutSec 60}
Push-Location $root
try{
 if(Get-NetTCPConnection -State Listen -LocalPort $HttpPort -ErrorAction SilentlyContinue){throw 'El puerto de prueba está ocupado.'}
 foreach($key in $variables.Keys){$previous[$key]=[Environment]::GetEnvironmentVariable($key,'Process');[Environment]::SetEnvironmentVariable($key,$variables[$key],'Process')}
 dotnet tool run dotnet-ef database update --project src/Ritmo.Infrastructure/Ritmo.Infrastructure.csproj --startup-project Ritmo.csproj --configuration Release --no-build *> (Join-Path $work 'migrations.log')
 if($LASTEXITCODE){throw 'Falló la migración aislada. Revisá el log privado de la prueba.'}
 $server=Start-Process -FilePath (Join-Path $root 'bin/Release/net10.0/Ritmo.exe') -WorkingDirectory $root -ArgumentList @('--urls',$base) -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $work 'stdout.log') -RedirectStandardError (Join-Path $work 'stderr.log')
 $ready=$false
 for($i=0;$i-lt 50;$i++){try{$null=Invoke-RestMethod "$base/api/access" -TimeoutSec 2;$ready=$true;break}catch{Start-Sleep -Milliseconds 200}}
 Require $ready 'No inició el backend de pruebas.'
 $a=[Microsoft.PowerShell.Commands.WebRequestSession]::new();$b=[Microsoft.PowerShell.Commands.WebRequestSession]::new()
 $null=Api $a Post 'access/setup' @{username='patrones.demo';password=$password}
 $null=Api $b Post 'access/register' @{username='otra.demo';password=$password}
 $overview=Api $a Get 'notifications';$overviewB=Api $b Get 'notifications'
 Require ($overview.push.configured -and !$overview.push.workerEnabled) 'La prueba necesita claves válidas y el worker desactivado para no usar servicios externos.'
 $headers=@{'X-Ritmo-CSRF'=$overview.csrfToken}
 $preferences=@($overview.preferences|ForEach-Object{@{category=$_.category;enabled=($_.category-in @('weekly','patterns'));pushEnabled=$false;times=@('00:00');days=127}})
 $settings=@{timeZone='UTC';pushEnabled=$false;sensitivePreview=$false;quietStart='00:00';quietEnd='00:00';maxDailyPush=2;preferences=$preferences}
 $null=Api $a Put 'notifications/settings' $settings $headers
 $today=[DateOnly]::FromDateTime([DateTime]::UtcNow)
 for($offset=45;$offset-ge 1;$offset--){
  $day=$today.AddDays(-$offset).ToString('yyyy-MM-dd');$energy=[int]((($offset*17+[math]::Floor($offset/3))%7)+1)
  $null=Api $a Put "wellness/$day" @{sleepHours=(5+$energy*.3);energy=$energy;mood=$energy;stress=(8-$energy);recovery=$energy;fatigue=(8-$energy)}
 }
 # A recorded meal in the previous week provides real nutrition evidence; unrecorded days remain unknown.
 $previousSunday=$today.AddDays(-((([int]$today.DayOfWeek+6)%7)+1)).ToString('yyyy-MM-dd')
 $null=Api $a Post 'meals' @{day=$previousSunday;mealType='lunch';source='manual';name='Almuerzo de prueba';quantity=1;referenceAmount=1;unit='porción';nutrition=@{calories=600;protein=35;carbs=60;fat=24}}
 for($offset=10;$offset-ge 1;$offset--){
  $day=$today.AddDays(-$offset).ToString('yyyy-MM-dd')
  $null=Api $a Put "steps/$day" @{totalSteps=(3000+$offset*700)}
  $null=Api $a Post 'meals' @{day=$day;mealType='dinner';source='manual';name='Cena de prueba';quantity=1;referenceAmount=1;unit='porción';nutrition=@{calories=(500+$offset*40);protein=35;carbs=60;fat=24}}
 }
 $null=Job
 $reports=Api $a Get 'notifications/reports?includeComparisons=true';$inbox=Api $a Get 'notifications/inbox'
 Require (@($reports.reports|Where-Object kind -eq 'weekly').Count-eq 1) 'No se generó el resumen semanal.'
 Require (@($reports.reports|Where-Object kind -eq 'pattern').Count-gt 0) 'No se detectó el patrón de la serie sintética.'
 Require (@($reports.reports|Where-Object kind -eq 'observation').Count-gt 0) 'No se generaron observaciones iniciales.'
 Require (@((Api $a Get 'notifications/reports').reports|Where-Object kind -eq 'observation').Count-eq 0) 'Un cliente anterior recibió un tipo de reporte que no sabe dibujar.'
 $stepsFood=$reports.coverage.comparisons|Where-Object {$_.firstKey-eq 'steps'-and $_.secondKey-eq 'calories'-and $_.lagDays-eq 0}
 Require ($stepsFood.samples-eq 10) 'No se contaron correctamente los días con pasos y comidas.'
 Require ($inbox.unread-ge 2) 'Los reportes no generaron avisos en la campana.'
 $count=@($inbox.items).Count;$null=Job
 Require (@((Api $a Get 'notifications/inbox').items).Count-eq $count) 'Se duplicaron avisos al repetir el trabajo.'
 Require (@((Api $b Get 'notifications/reports?includeComparisons=true').reports).Count-eq 0) 'Se filtraron reportes a otra cuenta.'
 Require (@((Api $b Get 'notifications/inbox').items).Count-eq 0) 'Se filtraron avisos a otra cuenta.'
 # Multiple devices use valid test cryptographic keys but no delivery job runs after this point.
 $deviceKey=[Security.Cryptography.ECDiffieHellman]::Create([Security.Cryptography.ECCurve]::CreateFromFriendlyName('nistP256'))
 $deviceParameters=$deviceKey.ExportParameters($false);$p256dh=Encode ([byte[]](@(4)+$deviceParameters.Q.X+$deviceParameters.Q.Y));$deviceKey.Dispose()
 $auth=Encode ([Security.Cryptography.RandomNumberGenerator]::GetBytes(16));$deviceOne=[guid]::NewGuid();$deviceTwo=[guid]::NewGuid()
 $endpoint='https://fcm.googleapis.com/fcm/send/ritmo-test-'+[guid]::NewGuid().ToString('N')
 $subscription=Api $a Post 'notifications/subscriptions' @{deviceId=$deviceOne;name='Celular de prueba';endpoint=$endpoint;keys=@{p256dh=$p256dh;auth=$auth}} $headers
 $second=Api $a Post 'notifications/subscriptions' @{deviceId=$deviceTwo;name='Tablet de prueba';endpoint=($endpoint+'-two');keys=@{p256dh=$p256dh;auth=$auth}} $headers
 Require (@((Api $a Get 'notifications').devices|Where-Object enabled).Count-eq 2) 'No se guardaron los dos dispositivos.'
 # Schedule only on the requested device; cancelled/stale timers can never be resurrected.
 $restWorkout=[guid]::NewGuid();$revision=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
 $rest=@{deviceId=$deviceOne;workoutId=$restWorkout;revision=$revision;endsAt=[DateTimeOffset]::UtcNow.AddMinutes(2).ToString('o')}
 Require ((Api $a Put 'notifications/rest' $rest $headers).scheduled) 'No se programó el descanso.'
 $restHistory=Api $a Get 'notifications/deliveries'
 Require (@($restHistory).Count-eq 1 -and $restHistory[0].subscriptionId-eq $subscription.id) 'El descanso no quedó restringido al dispositivo correcto.'
 Require (@((Api $a Get 'notifications/inbox').items).Count-eq $count) 'El descanso contaminó la campana de novedades.'
 $rest.revision=$revision+1;$rest.endsAt=$null
 $null=Api $a Put 'notifications/rest' $rest $headers
 $rest.revision=$revision;$rest.endsAt=[DateTimeOffset]::UtcNow.AddMinutes(2).ToString('o')
 Require ((Api $a Put 'notifications/rest' $rest $headers).stale) 'Una petición atrasada reactivó un descanso cancelado.'
 sqlcmd -S $SqlServer -E -C -b -d $database -Q "UPDATE NotificationDeliveries SET NextAttemptAt=SYSDATETIMEOFFSET() WHERE Id='$($restHistory[0].id)';" | Out-Null
 if($LASTEXITCODE){throw 'No se pudo adelantar la entrega de prueba.'}
 $null=Job
 $restAfter=Api $a Get 'notifications/deliveries'
 Require ($restAfter[0].state-eq 'cancelled' -and $restAfter[0].attempts-eq 0) 'El descanso cancelado intentó enviar un push.'
 $cross=Invoke-WebRequest -Uri "$base/api/notifications/subscriptions/$($subscription.id)" -Method Delete -WebSession $b -Headers @{'X-Ritmo-CSRF'=$overviewB.csrfToken} -SkipHttpErrorCheck
 Require ($cross.StatusCode-eq 404) 'Otra cuenta pudo quitar la suscripción.'
 $duplicate=Invoke-WebRequest -Uri "$base/api/notifications/subscriptions" -Method Post -WebSession $b -Headers @{'X-Ritmo-CSRF'=$overviewB.csrfToken} -ContentType application/json -Body (ConvertTo-Json @{deviceId=[guid]::NewGuid();name='No permitido';endpoint=$endpoint;keys=@{p256dh=$p256dh;auth=$auth}} -Compress) -SkipHttpErrorCheck
 Require ($duplicate.StatusCode-eq 409) 'Otra cuenta pudo apropiarse de un endpoint push.'
 # Exercise real SQL leasing and cancellation without making an external push request.
 $null=Api $a Put 'notifications/settings' $settings $headers
 $queueId=[guid]::NewGuid();$deliveryId=[guid]::NewGuid();$accountId=[guid](Api $a Get 'access').user.id;$subscriptionId=[guid]$subscription.id
 if($database-notmatch '^RitmoNotificationTest_[a-f0-9]{32}$'){throw 'Base de prueba inesperada.'}
 sqlcmd -S $SqlServer -E -C -b -d $database -Q "INSERT INTO Notifications (Id,UserId,DeduplicationKey,Category,Title,Body,Url,CreatedAt,ExpiresAt,Hidden) VALUES ('$queueId','$accountId','test-cancel-$queueId','weekly','Prueba de cola','Sin envío externo','#notificaciones',SYSDATETIMEOFFSET(),DATEADD(hour,1,SYSDATETIMEOFFSET()),0); INSERT INTO NotificationDeliveries (Id,UserId,NotificationId,SubscriptionId,State,Attempts,NextAttemptAt) VALUES ('$deliveryId','$accountId','$queueId','$subscriptionId','pending',0,SYSDATETIMEOFFSET());" | Out-Null
 if($LASTEXITCODE){throw 'No se pudo preparar la prueba aislada de entrega.'}
 $deliveryJob=Job
 $allDeliveries=Api $a Get 'notifications/deliveries'
 $delivery=$allDeliveries|Where-Object id -eq $deliveryId.ToString()
 if(!$delivery){
    Write-Output ('Diagnóstico de historial: '+(ConvertTo-Json -InputObject $allDeliveries -Depth 4 -Compress))
    sqlcmd -S $SqlServer -E -C -b -d $database -Q "SET NOCOUNT ON;SELECT Id,UserId,State,Attempts,NextAttemptAt FROM NotificationDeliveries WHERE Id='$deliveryId';" 
 }
 Require ($delivery.state-eq 'cancelled'-and $delivery.attempts-eq 0) "La entrega quedó en '$($delivery.state)' con $($delivery.attempts) intentos; cuentas procesadas: $($deliveryJob.processed)."
 $null=Api $a Delete "notifications/inbox/$queueId" $null $headers
 $csrf=Invoke-WebRequest -Uri "$base/api/notifications/read" -Method Post -WebSession $a -Headers @{'X-Ritmo-CSRF'='invalid-test-token'} -ContentType application/json -Body '{"ids":null}' -SkipHttpErrorCheck
 Require ($csrf.StatusCode-eq 403) 'La mutación no exigió CSRF.'
 $null=Api $a Post 'notifications/read' @{ids=$null} $headers
 Require ((Api $a Get 'notifications/activity').unread-eq 0) 'No se marcaron todos los avisos como leídos.'
 $null=Api $a Delete "notifications/inbox/$($inbox.items[0].id)" $null $headers
 Require (@((Api $a Get 'notifications/inbox').items).Count-eq ($count-1)) 'No se ocultó el aviso.'
 $null=Api $a Post 'access/logout' $null @{'X-Ritmo-Device'=$deviceOne.ToString()}
 $null=Api $a Post 'access/login' @{username='patrones.demo';password=$password}
 $after=Api $a Get 'notifications'
 Require (!($after.devices|Where-Object deviceId -eq $deviceOne.ToString()).enabled) 'Cerrar sesión dejó la suscripción activa.'
 Require (($after.devices|Where-Object deviceId -eq $deviceTwo.ToString()).enabled) 'Cerrar un dispositivo desactivó otro.'
 $transferred=Api $b Post 'notifications/subscriptions' @{deviceId=[guid]::NewGuid();name='Dispositivo compartido';endpoint=$endpoint;keys=@{p256dh=$p256dh;auth=$auth}} @{'X-Ritmo-CSRF'=$overviewB.csrfToken}
 Require ($transferred.enabled) 'No se pudo volver a vincular un endpoint liberado al cerrar la sesión anterior.'
 $oldAccount=Invoke-WebRequest -Uri "$base/api/notifications/subscriptions" -Method Post -WebSession $a -Headers @{'X-Ritmo-CSRF'=$after.csrfToken} -ContentType application/json -Body (ConvertTo-Json @{deviceId=$deviceOne;name='No permitido';endpoint=$endpoint;keys=@{p256dh=$p256dh;auth=$auth}} -Compress) -SkipHttpErrorCheck
 Require ($oldAccount.StatusCode-eq 409) 'La cuenta anterior pudo apropiarse de un endpoint que ahora está activo en otra cuenta.'
 # Restore a predictable state for optional browser QA; this does not run a job or send a real push.
 $null=Api $a Put 'notifications/settings' $settings @{'X-Ritmo-CSRF'=$after.csrfToken}
 $cookie=@($a.Cookies.GetCookies([uri]$base)|ForEach-Object{@{name=$_.Name;value=$_.Value}})
 @{database=$database;pid=$server.Id;httpOrigin=$base;username='patrones.demo';password=$password;userId=(Api $a Get 'access').user.id;cookies=$cookie;jobKey=$jobKey;private=$work}|ConvertTo-Json -Depth 5|Set-Content (Join-Path $root 'bin/notification-test/session.json')
 $passed=$true
 [pscustomobject]@{Passed=$true;Reports=@($reports.reports).Count;Notifications=$count;BroadComparisons=$true;InitialObservations=$true;StepsFoodCoverage=$true;AccountIsolation=$true;Idempotent=$true;MultiDevice=$true;SqlDeliveryLease=$true;RestCancellation=$true;Csrf=$true;Logout=$true;SharedDevice=$true;ExternalPushSent=$false}
}finally{
 foreach($key in $variables.Keys){[Environment]::SetEnvironmentVariable($key,$previous[$key],'Process')}
 if(!$KeepRunning-or !$passed){
  if($server-and !$server.HasExited){Stop-Process -Id $server.Id -ErrorAction SilentlyContinue;Start-Sleep -Milliseconds 300}
  if($database-notmatch '^RitmoNotificationTest_[a-f0-9]{32}$'){throw 'Nombre de base inesperado; no se elimina.'}
  sqlcmd -S $SqlServer -E -C -b -d master -Q "IF DB_ID('$database') IS NOT NULL BEGIN ALTER DATABASE [$database] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$database]; END" | Out-Null
 }
 Pop-Location
}
