$waterDay = '2026-01-05'
$waterGoal = @{baseMl=2000;trainingHourMl=500;thousandStepsMl=25}
$null = Json (Send $a PUT "/api/water-goals/$waterDay" $waterGoal)
$null = Json (Send $a PUT "/api/steps/$waterDay" @{totalSteps=10000})
$waterInput = @{totalMl=750;targetMl=2250}
$operationHeaders = @{'X-Ritmo-Operation'=[guid]::NewGuid().ToString()}
$firstWater = Json (Send $a PUT "/api/water/$waterDay" $waterInput $operationHeaders)
$replayedWater = Json (Send $a PUT "/api/water/$waterDay" $waterInput $operationHeaders)
Require ($replayedWater.totalMl -eq 750) 'Replayed offline water was counted twice'
Require ((Json (Send $b GET "/api/day/$waterDay")).water -eq $null) 'Water leaked to another account'
Require ((Json (Send $a GET "/api/day/$waterDay")).waterTargetMl -eq 2250) 'Steps did not adjust water target'
$waterCardio = Json (Send $a POST '/api/cardio' @{day=$waterDay;activity='walking';minutes=60;weightKg=80;effort='moderate'})
$waterAfter = Json (Send $a GET "/api/day/$waterDay")
Require ($waterAfter.waterTarget.trainingMl -eq 500 -and $waterAfter.waterTarget.stepsMl -eq 100 -and $waterAfter.waterTargetMl -eq 2600) 'Cardio walking steps were counted twice in water target'
Require ($waterAfter.water.totalMl -eq 750) 'Training changed consumed water'
$waterHistory = @(Json (Send $a GET "/api/water-history/$waterDay"))
Require ($waterHistory[0].totalMl -eq 750 -and $waterHistory[0].targetMl -eq 2600) 'Water history did not use adjusted target'
$null = Json (Send $a PUT '/api/water-goals/2026-01-06' @{baseMl=2400;trainingHourMl=0;thousandStepsMl=0})
Require ((Json (Send $a GET "/api/day/$waterDay")).waterTargetMl -eq 2600) 'New water goal changed a past day'
Require ((Json (Send $a GET '/api/day/2026-01-07')).waterTargetMl -eq 2400) 'Water goal did not carry forward'
$null = Json (Send $a DELETE "/api/cardio/$($waterCardio.id)") 204
Require ((Json (Send $a GET "/api/day/$waterDay")).waterTargetMl -eq 2250) 'Deleting activity left stale water extra'
Require ((Send $a PUT "/api/water/$waterDay" @{totalMl=-1;targetMl=2000}).status -eq 400) 'Negative water was accepted'
Require ((Send $a PUT "/api/water-goals/$waterDay" @{baseMl=2000;trainingHourMl=9999;thousandStepsMl=25}).status -eq 400) 'Invalid water extra was accepted'
Write-Output 'Passed: water SQL round trip, offline replay, account isolation, dated goals, activity adjustment, walking deduplication, history and validation.'
