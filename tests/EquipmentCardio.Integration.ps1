$equipmentInput = @{activity='running';minutes=20;weightKg=105.3;effort='hard';distanceKm=2.6;
    reportedCalories=235;averageMet=8;maxSpeedKph=13;averagePaceSecondsPerKm=462;notes='Lectura del equipo QA'}
$beforeEquipment = Json (Send $a GET "/api/day/$today")
$equipmentRecord = Record cardio $today $equipmentInput
$equipmentPreview = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($equipmentRecord)} $headersA)
Require ($equipmentPreview.rows[0].status -eq 'ready' -and $equipmentPreview.rows[0].record.calories -eq 235 -and
    $equipmentPreview.rows[0].record.reportedCalories -eq 235 -and $equipmentPreview.rows[0].record.averagePaceSecondsPerKm -eq 462) 'Equipment readings were not preserved in review'
Require ((Json (Send $a GET "/api/day/$today")).workouts.Count -eq $beforeEquipment.workouts.Count) 'Equipment preview changed diary'
$null = Json (Send $a POST "/api/connect/confirm/$($equipmentPreview.previewId)" $null $headersA)
$afterEquipment = Json (Send $a GET "/api/day/$today")
$equipment = @($afterEquipment.workouts | Where-Object notes -eq 'Lectura del equipo QA')[0]
Require ($equipment.calories -eq 235 -and $equipment.averageMet -eq 8 -and $equipment.maxSpeedKph -eq 13 -and
    $equipment.distanceKm -eq 2.6 -and $equipment.averagePaceSecondsPerKm -eq 462) 'Equipment values were lost on SQL round trip'
Require ($afterEquipment.burned - $beforeEquipment.burned -eq 235) 'Reported energy was added twice or replaced by MET estimate'
$equipmentAgain = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($equipmentRecord)} $headersA)
Require ($equipmentAgain.rows[0].status -eq 'duplicate') 'Equipment photo duplicated a session'
$equipmentInput['day']=$today
$equipmentInput.reportedCalories = 0
$editedEquipment = Json (Send $a PUT "/api/cardio/$($equipment.id)" $equipmentInput)
Require ($editedEquipment.calories -eq 0 -and $editedEquipment.reportedCalories -eq 0) 'Explicit zero equipment calories were recalculated'
$equipmentInput.reportedCalories = -1
Require ((Send $a PUT "/api/cardio/$($equipment.id)" $equipmentInput).status -eq 400) 'Invalid device energy was accepted'
$equipmentInput.reportedCalories = $null
$withoutEquipment = Json (Send $a PUT "/api/cardio/$($equipment.id)" $equipmentInput)
Require ($null -eq $withoutEquipment.reportedCalories -and $withoutEquipment.calories -eq 258) 'Removing device energy did not return to MET calculation'
$equipmentInput.reportedCalories = 235
$equipmentInput.effort = $null
$noInventedEffort = Json (Send $a PUT "/api/cardio/$($equipment.id)" $equipmentInput)
Require ($noInventedEffort.calories -eq 235 -and $null -eq $noInventedEffort.effort) 'Equipment photo required an invented intensity'
Require ((Send $b PUT "/api/cardio/$($equipment.id)" $equipmentInput).status -eq 404) 'Another account edited equipment session'
Write-Output 'Passed: equipment photo energy/metrics, preview rollback, calorie replacement, SQL round trip, duplicate prevention, zero/removal/editing and account isolation.'
