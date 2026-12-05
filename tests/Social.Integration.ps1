# Runs inside the disposable Connect fixture; never reads or writes a real diary.
$socialA = Json (Send $a GET '/api/social')
$socialB = Json (Send $b GET '/api/social')
$socialHeadersA = @{'X-Ritmo-CSRF'=$socialA.csrfToken}
$socialHeadersB = @{'X-Ritmo-CSRF'=$socialB.csrfToken}
$userA = (Json (Send $a GET '/api/access')).user.id
$userB = (Json (Send $b GET '/api/access')).user.id
$c = Browser
$null = Json (Send $c POST '/api/access/register' @{username='cuenta3';password=$demoPassword}) 204
$socialC = Json (Send $c GET '/api/social')
$socialHeadersC = @{'X-Ritmo-CSRF'=$socialC.csrfToken}
$userC = (Json (Send $c GET '/api/access')).user.id
$privateRecipe = Json (Send $a POST '/api/recipes' @{name='Ensalada privada QA';servings=2;ingredients=@(@{foodId=$food.id;quantity=100})})
Require (@((Json (Send $a GET '/api/catalog')).recipes | Where-Object {$_.id -eq $privateRecipe.id -and !$_.isPublic}).Count -eq 1) 'A recipe was public by default'
Require (@((Json (Send $b GET '/api/social/community')).recipes | Where-Object sourceRecipeId -eq $privateRecipe.id).Count -eq 0) 'Community leaked a private recipe'
Require ((Send $b POST "/api/social/community/$($privateRecipe.id)/copy" $null $socialHeadersB).status -eq 404) 'Private recipe could be copied by guessing its ID'
Require ((Send $a POST '/api/social/friends' @{username='cuenta2'}).status -eq 403) 'Friend requests lack CSRF protection'
Require ((Send $a POST '/api/social/friends' @{username='alternativa'} $socialHeadersA).status -eq 400) 'An account befriended itself'
$relation = Json (Send $a POST '/api/social/friends' @{username='cuenta2'} $socialHeadersA)
$opposite = Json (Send $b POST '/api/social/friends' @{username='alternativa'} $socialHeadersB)
Require ($relation.id -eq $opposite.id -and $opposite.status -eq 'incoming') 'Opposite friend requests duplicated or bypassed acceptance'
Require ((Send $a POST "/api/social/friends/$($relation.id)/accept" $null $socialHeadersA).status -eq 404) 'Requester accepted their own friend request'
Require ((Send $a POST "/api/social/recipes/$($privateRecipe.id)/share" @{friendId=$userB} $socialHeadersA).status -eq 403) 'Sharing did not require accepted friendship'
$null = Json (Send $b POST "/api/social/friends/$($relation.id)/accept" $null $socialHeadersB) 204
Require ((Json (Send $a GET '/api/social')).friendships[0].status -eq 'accepted') 'Accepted friendship is missing'
Require ((Send $a POST "/api/social/recipes/$($privateRecipe.id)/share" @{friendId=$userC} $socialHeadersA).status -eq 403) 'Sharing bypassed the chosen friend'
$share = Json (Send $a POST "/api/social/recipes/$($privateRecipe.id)/share" @{friendId=$userB} $socialHeadersA)
$again = Json (Send $a POST "/api/social/recipes/$($privateRecipe.id)/share" @{friendId=$userB} $socialHeadersA)
Require ($share.id -eq $again.id -and $again.alreadyShared) 'Sharing an unchanged recipe duplicated the invitation'
Require ((Send $c POST "/api/social/shares/$($share.id)/copy" $null $socialHeadersC).status -eq 404) 'A third account copied a private share'
Require ((Json (Send $c GET '/api/social')).shares.Count -eq 0) 'A third account saw private shares'
$received = (Json (Send $b GET '/api/social')).shares[0]
Require ($received.recipe.name -eq 'Ensalada privada QA' -and $received.recipe.ingredients.Count -eq 1 -and $received.recipe.nutrition.calories -eq 190) 'Shared snapshot lost ingredients or portion nutrition'
$copy = Json (Send $b POST "/api/social/shares/$($share.id)/copy" $null $socialHeadersB)
$copyAgain = Json (Send $b POST "/api/social/shares/$($share.id)/copy" $null $socialHeadersB)
Require ($copy.recipeId -eq $copyAgain.recipeId -and $copyAgain.alreadySaved) 'Copying the same share created duplicate recipes'
$own = (Json (Send $b GET '/api/catalog')).recipes | Where-Object id -eq $copy.recipeId
Require (!$own.isPublic -and $own.sourceAuthor -eq 'alternativa' -and $own.ingredients[0].foodId -ne $food.id) 'Recipe copy was public or kept another account food references'
$ownIngredients = @($own.ingredients | ForEach-Object {@{foodId=$_.foodId;quantity=$_.quantity}})
$null = Json (Send $b PUT "/api/recipes/$($copy.recipeId)" @{name='Mi ensalada ajustada';servings=1;ingredients=$ownIngredients})
$null = Json (Send $b POST "/api/social/shares/$($share.id)/copy" $null $socialHeadersB)
Require (@((Json (Send $b GET '/api/catalog')).recipes | Where-Object {$_.id -eq $copy.recipeId -and $_.name -eq 'Mi ensalada ajustada'}).Count -eq 1) 'Recopy overwrote a personal adjustment'
$null = Json (Send $b POST '/api/meals' @{day=$today;mealType='lunch';source='recipe';sourceId=$copy.recipeId;quantity=1})
Require (@((Json (Send $b GET "/api/day/$today")).meals | Where-Object name -eq 'Mi ensalada ajustada').Count -eq 1) 'Copied recipe could not be added to diary'
$null = Json (Send $a PUT "/api/recipes/$($privateRecipe.id)" @{name='Ensalada pública QA';servings=2;isPublic=$true;ingredients=@(@{foodId=$food.id;quantity=200})})
$public = (Json (Send $c GET '/api/social/community?query=Ensalada')).recipes | Where-Object sourceRecipeId -eq $privateRecipe.id
Require ($public.name -eq 'Ensalada pública QA' -and $public.author -eq 'alternativa') 'Public recipe did not appear in community'
$publicCopy = Json (Send $c POST "/api/social/community/$($privateRecipe.id)/copy" $null $socialHeadersC)
Require (@((Json (Send $c GET '/api/catalog')).recipes | Where-Object {$_.id -eq $publicCopy.recipeId -and !$_.isPublic}).Count -eq 1) 'Public recipe copy was not private'
Require ((Send $b POST "/api/social/recipes/$($privateRecipe.id)/share" @{friendId=$userA} $socialHeadersB).status -eq 404) 'A friend could share another account source recipe'
$null = Json (Send $a PUT "/api/recipes/$($privateRecipe.id)" @{name='Ensalada otra vez privada';servings=2;isPublic=$false;ingredients=@(@{foodId=$food.id;quantity=300})})
Require ((Send $c POST "/api/social/community/$($privateRecipe.id)/copy" $null $socialHeadersC).status -eq 404) 'A formerly public recipe remained accessible'
$received = (Json (Send $b GET '/api/social')).shares[0]
Require ($received.recipe.name -eq 'Ensalada privada QA' -and $received.recipe.ingredients[0].quantity -eq 100) 'Editing source changed an already shared snapshot'
Require ((Send $c DELETE "/api/social/friends/$($relation.id)" $null $socialHeadersC).status -eq 404) 'A third account could remove a friendship'
$null = Json (Send $a DELETE "/api/social/friends/$($relation.id)" $null $socialHeadersA) 204
Require ((Send $a POST "/api/social/recipes/$($privateRecipe.id)/share" @{friendId=$userB} $socialHeadersA).status -eq 403) 'A removed friendship could still receive new shares'
$null = Json (Send $a DELETE "/api/recipes/$($privateRecipe.id)") 204
$null = Json (Send $b POST "/api/social/shares/$($share.id)/copy" $null $socialHeadersB)
Require ((Json (Send $b GET '/api/social')).shares.Count -eq 1) 'A received recipe disappeared after the source was deleted'
Write-Output 'Passed: friend acceptance/CSRF, cross-account privacy, private sharing, independent copies, editable diary, public community, unpublish, stable snapshots, safe replay, unfriend.'

# Decimal duration is exact across API, Connect and the daily balance.
$cardioDay = ([datetime]$today).AddDays(-4).ToString('yyyy-MM-dd')
$fraction = Record cardio $cardioDay @{activity='walking';minutes=32.58;weightKg=105.3;effort='hard';distanceKm=4;notes='Caminata en cinta QA'}
$fractionPreview = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($fraction)} $headersA)
Require ($fractionPreview.rows[0].status -eq 'ready') "Fractional cardio rejected: $($fractionPreview.rows[0].detail)"
$null = Json (Send $a POST "/api/connect/confirm/$($fractionPreview.previewId)" $null $headersA)
$fractionDay = Json (Send $a GET "/api/day/$cardioDay")
$fractionWorkout = $fractionDay.workouts | Where-Object cardioActivity -eq walking
Require ($fractionWorkout.minutes -eq 32.58 -and $fractionWorkout.calories -gt 0) 'Fractional minutes were rounded or calories missing'
$fractionAgain = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($fraction)} $headersA)
Require ($fractionAgain.rows[0].status -eq 'duplicate') 'Fractional cardio import was not idempotent'
$fractionBad = Record cardio $cardioDay @{activity='walking';minutes=0;weightKg=105.3;effort='hard'}
$badPreview = Json (Send $a POST '/api/connect/preview' @{version=1;records=@($fractionBad)} $headersA)
Require ($badPreview.rows[0].status -eq 'invalid' -and $badPreview.rows[0].detail -match 'duración') 'Cardio validation did not identify the incorrect field'
Write-Output 'Passed: exact 32.58 minute cardio import, calorie estimate, duplicate prevention and specific validation.'
