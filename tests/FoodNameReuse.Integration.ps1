$foodReuseClient=Browser
$null=Json (Send $foodReuseClient POST '/api/access/register' @{username='reusefoodqa';password=$demoPassword}) 204
$foodReuseHeaders=@{'X-Ritmo-CSRF'=(Json (Send $foodReuseClient GET '/api/connect')).csrfToken}
$knownName='Pescado ángelito nombre QA'
$knownFood=Json (Send $b POST '/api/foods' @{name=$knownName;unit='g';referenceAmount=100;nutrition=@{calories=120;protein=24;carbs=0;fat=2}})
$beforeFoodCount=(Json (Send $foodReuseClient GET '/api/catalog')).foods.Count
$redundantFood=Record food $today @{name=' PESCADO ANGELITO NOMBRE QA ';unit='g';referenceAmount=200;nutrition=@{calories=999;protein=1;carbs=99;fat=10}}
$redundantFood.replaceExisting=$true
$reuseRecipe=Record recipe $today @{name='Receta con alimento ya conocido QA';servings=1;ingredients=@(@{foodName='pescado angelito nombre qa';quantity=50})}
$reusePreview=Json (Send $foodReuseClient POST '/api/connect/preview' @{version=1;records=@($redundantFood,$reuseRecipe)} $foodReuseHeaders)
Require ($reusePreview.rows[0].status -eq 'duplicate' -and $reusePreview.rows[0].record.id -eq $knownFood.id -and $reusePreview.rows[0].record.nutrition.calories -eq 120) 'Same name did not reuse the existing shared definition'
Require ($reusePreview.rows[1].status -eq 'ready' -and $reusePreview.rows[1].record.nutrition.calories -eq 60) 'Dependent recipe used incoming invented nutrition'
$null=Json (Send $foodReuseClient POST "/api/connect/confirm/$($reusePreview.previewId)" $null $foodReuseHeaders)
$reuseCatalog=Json (Send $foodReuseClient GET '/api/catalog')
Require ($reuseCatalog.foods.Count -eq $beforeFoodCount -and @($reuseCatalog.foods|Where-Object id -eq $knownFood.id)[0].nutrition.calories -eq 120) 'Name reuse created or edited shared foods'
$reuseSaved=@($reuseCatalog.recipes|Where-Object name -eq 'Receta con alimento ya conocido QA')[0]
Require ($reuseSaved.ingredients[0].foodId -eq $knownFood.id -and $reuseSaved.ingredients[0].quantity -eq 50 -and $reuseSaved.nutrition.calories -eq 60) 'Recipe was not linked to preserved food'
$onlyDuplicate=Json (Send $foodReuseClient POST '/api/connect/preview' @{version=1;records=@($redundantFood)} $foodReuseHeaders)
Require ($onlyDuplicate.rows[0].status -eq 'duplicate' -and !$onlyDuplicate.previewId) 'Repeated photo offered a new food insertion'
$redundantFood.data.unit='unidad'
$wrongUnit=Json (Send $foodReuseClient POST '/api/connect/preview' @{version=1;records=@($redundantFood)} $foodReuseHeaders)
Require ($wrongUnit.rows[0].status -eq 'invalid') 'Different measurement units were silently reused with incorrect quantities'
$redundantFood.data.unit='g'
$redundantFood.data.id=$knownFood.id
$forbiddenEdit=Json (Send $foodReuseClient POST '/api/connect/preview' @{version=1;records=@($redundantFood)} $foodReuseHeaders)
Require ($forbiddenEdit.rows[0].status -eq 'invalid') 'Explicit shared food editing lost contributor permissions'
$null=Json (Send $foodReuseClient DELETE "/api/foods/$($knownFood.id)") 204
$redundantFood.data.Remove('id')
$hiddenReuse=Json (Send $foodReuseClient POST '/api/connect/preview' @{version=1;records=@($redundantFood)} $foodReuseHeaders)
Require ($hiddenReuse.rows[0].status -eq 'duplicate') 'Hiding food allowed the same name to be recreated'
Require (@((Json (Send $foodReuseClient GET '/api/catalog')).foods|Where-Object id -eq $knownFood.id).Count -eq 0) 'Duplicate preview undid personal hiding'
Write-Output 'Passed: normalized name reuse, cross-account catalog, unchanged nutrition, dependent recipes, repeated imports, unit checks, contributor permissions and personal hiding.'
