# Runs inside the disposable SQL/HTTP fixture; never connects to a personal database.
$weightClient = Browser
$null = Json (Send $weightClient POST '/api/access/register' @{username='planpesoqa';password=$demoPassword}) 204
$weightCsrf = (Json (Send $weightClient GET '/api/connect')).csrfToken
$weightHeaders = @{'X-Ritmo-CSRF'=$weightCsrf}
$initialDay = ([datetime]$today).AddDays(-10).ToString('yyyy-MM-dd')
$initialGoal = @{mode='lose';maintenanceCalories=2450;adjustment=600;exerciseCredit=50;stepCredit=25;
    weightKg=100;protein=180;carbs=125;fat=70;weeklyWeightChangeKg=0.5}
$null = Json (Send $weightClient PUT "/api/goals/$initialDay" $initialGoal)
$otherAccountBefore = (Send $a GET "/api/day/$today").body

$null = Json (Send $weightClient PUT "/api/weights/$today" @{weightKg=90})
$weighed = Json (Send $weightClient GET "/api/day/$today")
Require ($weighed.goal.day -eq $today -and $weighed.goal.weightKg -eq 90 -and $weighed.goal.baseCalories -eq 1730) 'HTTP weight did not create the dated adjusted goal'
Require ($weighed.goal.adjustment -eq 600 -and $weighed.goal.exerciseCredit -eq 50 -and $weighed.goal.stepCredit -eq 25 -and
    $weighed.goal.weeklyWeightChangeKg -eq 0.5 -and $weighed.goal.protein -eq 168.3) 'Weight adjustment replaced personal plan choices'
Require ((Json (Send $weightClient GET "/api/day/$initialDay")).goal.baseCalories -eq 1850) 'Weight adjustment rewrote the earlier plan'
$history = Json (Send $weightClient GET "/api/balance-history/$today`?days=2")
Require ($history[0].baseCalories -eq 1730 -and $history[0].targetMacros.protein -eq 168.3 -and $history[1].baseCalories -eq 1850) 'History did not preserve dated calorie and macro targets'

$null = Json (Send $weightClient PUT "/api/weights/$today" @{weightKg=95})
$corrected = Json (Send $weightClient GET "/api/day/$today")
Require ($corrected.goal.baseCalories -eq 1790 -and $corrected.goal.weightKg -eq 95) 'Editing the latest weight did not update the same dated goal'
$correctedSnapshot = (Send $weightClient GET "/api/day/$today").body
$null = Json (Send $weightClient PUT "/api/weights/$today" @{weightKg=95})
Require ((Send $weightClient GET "/api/day/$today").body -eq $correctedSnapshot) 'Repeating the weight compounded the adjustment'
$null = Json (Send $weightClient PUT "/api/weights/$yesterday" @{weightKg=130})
Require ((Json (Send $weightClient GET "/api/day/$today")).goal.baseCalories -eq 1790 -and
    (Json (Send $weightClient GET "/api/day/$yesterday")).goal.baseCalories -eq 1850) 'A historical backfill reset the current plan'

# Offline delivery already owns a transaction; the shared weight case must participate without nesting it.
$offlineHeaders = @{'X-Ritmo-Operation'=[Guid]::NewGuid().ToString('D')}
$first = Send $weightClient PUT "/api/weights/$today" @{weightKg=94} $offlineHeaders
$null = Json $first
$replay = Send $weightClient PUT "/api/weights/$today" @{weightKg=94} $offlineHeaders
Require ($first.status -eq $replay.status -and $first.body -eq $replay.body) 'Offline weight delivery was not idempotent'
Require ((Json (Send $weightClient GET "/api/day/$today")).goal.baseCalories -eq 1778) 'Offline weight did not adjust the plan'

$weightRecord = Record weight $today @{weightKg=93}
$weightRecord.replaceExisting = $true
$weightPreview = Json (Send $weightClient POST '/api/connect/preview' @{version=1;records=@($weightRecord)} $weightHeaders)
Require ($weightPreview.rows[0].status -eq 'ready' -and $weightPreview.rows[0].detail.Contains('meta de calorías')) 'Connect did not explain its automatic plan adjustment'
Require ((Json (Send $weightClient GET "/api/day/$today")).goal.baseCalories -eq 1778) 'Connect preview changed the plan before approval'

# A manual plan change after review must make the review stale, even if the scale reading is unchanged.
$manualGoal = @{mode='lose';maintenanceCalories=2400;adjustment=500;exerciseCredit=50;stepCredit=25;
    weightKg=94;protein=190;carbs=100;fat=60;weeklyWeightChangeKg=0.5}
$null = Json (Send $weightClient PUT "/api/goals/$today" $manualGoal)
Require ((Send $weightClient POST "/api/connect/confirm/$($weightPreview.previewId)" $null $weightHeaders).status -eq 409) 'A stale weight review overrode a newer manual plan'
Require ((Json (Send $weightClient GET "/api/day/$today")).weightKg -eq 94 -and
    (Json (Send $weightClient GET "/api/day/$today")).goal.baseCalories -eq 1900) 'Rejecting a stale weight review did not roll back its effects'
$weightPreview = Json (Send $weightClient POST '/api/connect/preview' @{version=1;records=@($weightRecord)} $weightHeaders)
$null = Json (Send $weightClient POST "/api/connect/confirm/$($weightPreview.previewId)" $null $weightHeaders)
Require ((Json (Send $weightClient GET "/api/day/$today")).goal.baseCalories -eq 1888) 'A fresh weight review did not use the manually chosen plan'

# Fail a later row after the weight and target have been staged/saved in the transaction.
$failedWeight = Record weight $today @{weightKg=92}
$failedWeight.replaceExisting = $true
$failedSteps = Record steps $today @{totalSteps=100}
$failedPreview = Json (Send $weightClient POST '/api/connect/preview' @{version=1;records=@($failedWeight,$failedSteps)} $weightHeaders)
$null = Json (Send $weightClient PUT "/api/steps/$today" @{totalSteps=200})
Require ((Send $weightClient POST "/api/connect/confirm/$($failedPreview.previewId)" $null $weightHeaders).status -eq 409) 'A stale later row did not reject the batch'
$rolledBack = Json (Send $weightClient GET "/api/day/$today")
Require ($rolledBack.weightKg -eq 93 -and $rolledBack.goal.baseCalories -eq 1888 -and $rolledBack.steps.totalSteps -eq 200) 'Failed Connect batch partially saved a weight or adjusted goal'
Require ((Send $a GET "/api/day/$today").body -eq $otherAccountBefore) 'Weight adjustment changed another account'
Write-Output 'Passed: dated weight-based targets, preserved history/settings, HTTP edits, offline replay, Connect preview, stale-goal detection, atomic rollback, account isolation.'
