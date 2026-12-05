# Shared food definitions; private recipes and immutable diary snapshots.
$sharedFood=Json (Send $c POST '/api/foods' @{name='Tomate compartido QA';unit='g';referenceAmount=100;nutrition=@{calories=20;protein=1;carbs=4;fat=.2}})
foreach($client in @($a,$b,$c)){Require (@((Json (Send $client GET '/api/catalog')).foods | Where-Object id -eq $sharedFood.id).Count -eq 1) 'Shared food is not visible to every account'}
Require ((Send $a PUT "/api/foods/$($sharedFood.id)" @{name='Cambio ajeno';unit='g';referenceAmount=100;nutrition=@{calories=1;protein=0;carbs=0;fat=0}}).status -eq 403) 'Another account edited the contributor food'
$sameFood=Json (Send $a POST '/api/foods' @{name='Tomate compartido QA';unit='g';referenceAmount=100;nutrition=@{calories=20;protein=1;carbs=4;fat=.2}})
Require ($sameFood.id -eq $sharedFood.id) 'Identical shared food was duplicated'
$foodRecipe=Json (Send $b POST '/api/recipes' @{name='Receta con alimento compartido';servings=1;ingredients=@(@{foodId=$sharedFood.id;quantity=100})})
$null=Json (Send $b POST '/api/meals' @{day=$today;mealType='snack';source='food';sourceId=$sharedFood.id;quantity=100})
$null=Json (Send $a DELETE "/api/foods/$($sharedFood.id)") 204
Require (@((Json (Send $a GET '/api/catalog')).foods | Where-Object id -eq $sharedFood.id).Count -eq 0) 'Hidden food remained visible to the deleting account'
foreach($client in @($b,$c)){Require (@((Json (Send $client GET '/api/catalog')).foods | Where-Object id -eq $sharedFood.id).Count -eq 1) 'Hiding food affected another account'}
$null=Json (Send $a DELETE "/api/foods/$($sharedFood.id)") 204
$restored=Json (Send $a POST '/api/foods' @{name='Tomate compartido QA';unit='g';referenceAmount=100;nutrition=@{calories=20;protein=1;carbs=4;fat=.2}})
Require ($restored.id -eq $sharedFood.id -and @((Json (Send $a GET '/api/catalog')).foods | Where-Object id -eq $sharedFood.id).Count -eq 1) 'Re-adding a hidden food did not restore it'
$null=Json (Send $c DELETE "/api/foods/$($sharedFood.id)") 204
Require (@((Json (Send $c GET '/api/catalog')).foods | Where-Object id -eq $sharedFood.id).Count -eq 0) 'Contributor could not hide their own food'
foreach($client in @($a,$b)){Require (@((Json (Send $client GET '/api/catalog')).foods | Where-Object id -eq $sharedFood.id).Count -eq 1) 'Contributor hiding a food removed it for others'}
$preserved=(Json (Send $b GET '/api/catalog')).recipes | Where-Object id -eq $foodRecipe.id
Require ($preserved.nutrition.calories -eq 20 -and $preserved.ingredients.Count -eq 1) 'Removing shared food broke an existing recipe'
Require (@((Json (Send $b GET "/api/day/$today")).meals | Where-Object {$_.name -eq 'Tomate compartido QA' -and $_.total.calories -eq 20}).Count -eq 1) 'Shared food removal changed history'
$null=Json (Send $b PUT "/api/recipes/$($foodRecipe.id)" @{name='Receta con alimento compartido';servings=1;ingredients=@(@{foodId=$sharedFood.id;quantity=200})})

$recipeDay=([datetime]$today).AddDays(-3).ToString('yyyy-MM-dd')
$convertible=Record meal $recipeDay @{mealType='lunch';source='manual';name='Almuerzo convertible QA';quantity=1;referenceAmount=1;unit='porción';nutrition=@{calories=100;protein=10;carbs=5;fat=4}}
$firstPreview=Json (Send $c POST '/api/connect/preview' @{version=1;records=@($convertible)} $socialHeadersC)
$null=Json (Send $c POST "/api/connect/confirm/$($firstPreview.previewId)" $null $socialHeadersC)
Require (@((Json (Send $c GET '/api/catalog')).recipes | Where-Object name -eq 'Almuerzo convertible QA').Count -eq 0) 'An unchecked meal was automatically saved as recipe'
$convertible.data.saveAsRecipe=$true
$recipePreview=Json (Send $c POST '/api/connect/preview' @{version=1;records=@($convertible)} $socialHeadersC)
Require ($recipePreview.rows[0].status -eq 'ready' -and $recipePreview.rows[0].record.savedRecipeId) 'A previously logged meal could not be saved as recipe'
Require (@((Json (Send $c GET '/api/catalog')).recipes | Where-Object name -eq 'Almuerzo convertible QA').Count -eq 0) 'Recipe preview persisted its library changes'
$null=Json (Send $c POST "/api/connect/confirm/$($recipePreview.previewId)" $null $socialHeadersC)
$fromMeal=(Json (Send $c GET '/api/catalog')).recipes | Where-Object name -eq 'Almuerzo convertible QA'
Require (!$fromMeal.isPublic -and $fromMeal.nutrition.calories -eq 100 -and $fromMeal.ingredients.Count -eq 1) 'Saved meal recipe lost its values or was public'
Require (@((Json (Send $c GET "/api/day/$recipeDay")).meals | Where-Object name -eq 'Almuerzo convertible QA').Count -eq 1) 'Saving a recipe duplicated its existing meal'
$again=Json (Send $c POST '/api/connect/preview' @{version=1;records=@($convertible)} $socialHeadersC)
Require ($again.rows[0].status -eq 'duplicate') 'Save-as-recipe replay duplicated a meal or recipe'
Require (@((Json (Send $b GET '/api/catalog')).recipes | Where-Object id -eq $fromMeal.id).Count -eq 0) 'Recipe created from a meal leaked into another private library'

$scaled=Record meal $recipeDay @{mealType='dinner';source='manual';name='Porción pesada QA';quantity=150;referenceAmount=100;unit='g';nutrition=@{calories=100;protein=10;carbs=5;fat=4};saveAsRecipe=$true}
$scaledPreview=Json (Send $c POST '/api/connect/preview' @{version=1;records=@($scaled)} $socialHeadersC)
$null=Json (Send $c POST "/api/connect/confirm/$($scaledPreview.previewId)" $null $socialHeadersC)
$scaledRecipe=(Json (Send $c GET '/api/catalog')).recipes | Where-Object name -eq 'Porción pesada QA'
Require ($scaledRecipe.nutrition.calories -eq 150 -and $scaledRecipe.ingredients[0].quantity -eq 150) 'Saving a measured meal applied its quantity twice'
$scaled.data.name='Rollback recipe QA'
$staleDay=([datetime]$today).AddDays(-8).ToString('yyyy-MM-dd')
$staleStep=Record steps $staleDay @{totalSteps=500}
$atomic=Json (Send $c POST '/api/connect/preview' @{version=1;records=@($scaled,$staleStep)} $socialHeadersC)
$null=Json (Send $c PUT "/api/steps/$staleDay" @{totalSteps=600})
Require ((Send $c POST "/api/connect/confirm/$($atomic.previewId)" $null $socialHeadersC).status -eq 409) 'A stale meal/recipe batch was committed'
Require (@((Json (Send $c GET '/api/catalog')).recipes | Where-Object name -eq 'Rollback recipe QA').Count -eq 0) 'Atomic rollback left a recipe behind'

# Recipient-specific live metadata, acceptance and seen markers.
$activityB=Json (Send $b GET '/api/social/activity')
Require ($activityB.unseenRecipes -eq 1) 'A received recipe did not create an unseen indicator'
$inboxB=Json (Send $b GET '/api/social')
$cutoff=$inboxB.shares[0].createdAt
$null=Json (Send $a POST '/api/social/shares/seen' @{through=$cutoff} $socialHeadersA) 204
Require ((Json (Send $b GET '/api/social/activity')).unseenRecipes -eq 1) 'Another account could clear the recipient badge'
$null=Json (Send $b POST '/api/social/shares/seen' @{through=$cutoff} $socialHeadersB) 204
Require ((Json (Send $b GET '/api/social/activity')).unseenRecipes -eq 0) 'Opening received recipes did not clear the badge'
Require ((Json (Send $b GET '/api/social')).shares.Count -eq 1) 'Seeing recipes removed their saved snapshots'
$requestC=Json (Send $a POST '/api/social/friends' @{username='cuenta3'} $socialHeadersA)
$activityC=Json (Send $c GET '/api/social/activity')
Require ($activityC.pendingRequests -eq 1 -and @($activityC.shares | Where-Object id -eq $inboxB.shares[0].id).Count -eq 0) 'Live activity was not scoped to its recipient'
$null=Json (Send $c POST "/api/social/friends/$($requestC.id)/accept" $null $socialHeadersC) 204
Require (@((Json (Send $a GET '/api/social/activity')).friendships | Where-Object {$_.id -eq $requestC.id -and $_.status -eq 'accepted'}).Count -eq 1) 'Friend acceptance was missing from live metadata'
$sharedC=Json (Send $c POST "/api/social/recipes/$($fromMeal.id)/share" @{friendId=$userA} $socialHeadersC)
Require (@((Json (Send $a GET '/api/social/activity')).shares | Where-Object id -eq $sharedC.id).Count -eq 1) 'A shared recipe was missing from live metadata'
Write-Output 'Passed: shared food visibility, contributor edits, personal hiding and restoration, contributor isolation, recipes/history preserved, optional meal-to-recipe, exact portions, replay, atomic rollback and private social updates.'
