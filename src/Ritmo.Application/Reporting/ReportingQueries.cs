namespace Ritmo.Application.Reporting;

public sealed class ReportingQueries(IRitmoSession session)
{

    public async Task<UseCaseResult> GetDay(DateOnly day, CancellationToken ct)
    {
        var goal = await session.Reporting.GetEffectiveGoalAsync(day, ct);
        var meals = await session.Reporting.ListMealsOnDateAsync(day, ct);
        var workouts = await session.Reporting.ListWorkoutsOnDateAsync(day, ct);
        var steps = await session.Reporting.FindStepsOnDateAsync(day, ct);
        var wellness = await session.Reporting.FindWellnessOnDateAsync(day, ct);
        var water = await session.Wellness.FindWaterAsync(day, ct);
        var waterGoal = await session.Wellness.EffectiveWaterGoalAsync(day, ct);
        var measurement = await session.Reporting.GetLatestWeightAsync(day, ct);
        var profile = await session.Reporting.FindProfileAsync(ct);
        var weightKg = measurement?.WeightKg ?? goal?.WeightKg;
        var activity = SumActivity(workouts.Select(w => (w.Calories, w.CardioActivity, w.Minutes)));
        var waterTarget = (waterGoal ?? new WaterGoal()).Calculate(activity.Minutes, Math.Max(0, (steps?.TotalSteps ?? 0) - activity.CardioSteps));
        var balance = CalculateBalance(goal, meals.Select(m => m.Total), activity, steps, weightKg);
        return UseCaseResult.Ok(new
        {
            day,
            goal,
            meals,
            workouts,
            steps,
            wellness,
            water,
            waterGoal,
            waterTarget,
            waterTargetMl = waterTarget.TotalMl,
            weightKg,
            heightCm = profile?.HeightCm,
            balance.Consumed,
            balance.Burned,
            balance.Credited,
            balance.Budget,
            macroTargets = MacroPlan.ForGoal(goal, balance.Budget),
            balance.Remaining,
            balance.StepCalories,
            balance.StepCredited,
            balance.Activity
        });
    }

    public async Task<UseCaseResult> GetBalanceHistory(
        DateOnly through,
        int? days,
        CancellationToken ct)
    {
        var count = Math.Min(Math.Clamp(days ?? 14, 1, 90), through.DayNumber + 1);
        var start = through.AddDays(1 - count);
        var goals = await session.Reporting.ListGoalsThroughDateAsync(through, ct);
        var weights = await session.Reporting.ListWeightsThroughDateAsync(through, ct);
        var meals = (await session.Reporting.ListMealTotalsInPeriodAsync(through, ct, start))
            .ToLookup(m => m.Day, m => m.Nutrition.Scale(m.Quantity / m.ReferenceAmount).Rounded());
        var workouts = await session.Reporting.ListWorkoutTotalsInPeriodAsync(through, ct, start);
        var activity = workouts.GroupBy(w => w.Day).ToDictionary(g => g.Key,
            g => SumActivity(g.Select(w => (w.Calories, w.CardioActivity, w.Minutes))));
        var steps = await session.Reporting.GetStepsInPeriodAsync(through, ct, start);
        var wellness = await session.Reporting.GetWellnessInPeriodAsync(through, ct, start);

        return UseCaseResult.Ok(Enumerable.Range(0, count)
                .Select(offset =>
                {
                    var day = through.AddDays(-offset);
                    var goal = goals.FirstOrDefault(g => g.Day <= day);
                    var weightKg = weights.FirstOrDefault(w => w.Day <= day)?.WeightKg ?? goal?.WeightKg;
                    var stepEntry = steps.GetValueOrDefault(day);
                    var balance = CalculateBalance(goal, meals[day], activity.GetValueOrDefault(day), stepEntry, weightKg);
                    return new
                    {
                        day,
                        baseCalories = goal?.BaseCalories,
                        steps = stepEntry?.TotalSteps,
                        balance,
                        wellness = wellness.GetValueOrDefault(day),
                        trainingMinutes = activity.GetValueOrDefault(day).Minutes,
                        targetMacros = MacroPlan.ForGoal(goal, balance.Budget)
                    };
                }));
    }

    private static ActivityTotals SumActivity(IEnumerable<(int Calories, string? CardioActivity, decimal Minutes)> workouts)
    {
        var strength = 0;
        var cardio = 0;
        var cardioSteps = 0;
        var minutes = 0m;
        foreach (var workout in workouts)
        {
            minutes += workout.Minutes;
            if (workout.CardioActivity is null)
                strength += workout.Calories;
            else
            {
                cardio += workout.Calories;
                cardioSteps += Energy.EstimatedCardioSteps(workout.CardioActivity, workout.Minutes);
            }
        }
        return new ActivityTotals(strength, cardio, cardioSteps, minutes);
    }

    private static DayBalance CalculateBalance(
        Goal? goal,
        IEnumerable<Nutrients> meals,
        ActivityTotals activity,
        DailySteps? steps,
        decimal? weightKg)
    {
        var consumed = meals.Aggregate(Nutrients.Zero, (sum, meal) => sum + meal);
        int? credited = goal is null ? null : Energy.CreditedCalories(activity.Calories, goal.ExerciseCredit);
        int? strengthCredit = goal is null ? null : Energy.CreditedCalories(activity.Strength, goal.ExerciseCredit);
        // Split the rounded total so the two displayed credits always add up to the daily balance.
        var cardioCredit = credited - strengthCredit;
        var walkingSteps = steps is null ? (int?)null : Math.Max(0, steps.TotalSteps - Math.Max(steps.WorkoutSteps, activity.CardioSteps));
        int? stepCalories = walkingSteps.HasValue && weightKg.HasValue ? Energy.WalkingCalories(walkingSteps.Value, weightKg.Value) : null;
        var stepCredited = goal is not null && stepCalories.HasValue
        ? Energy.CreditedCalories(stepCalories.Value, goal.StepCredit)
        : 0;
        var budget = goal?.BaseCalories + credited + stepCredited;
        var breakdown = new ActivityBreakdown(activity.Strength, strengthCredit, activity.Cardio, cardioCredit, walkingSteps);
        return new DayBalance(consumed, activity.Calories, credited, stepCalories, stepCredited, budget,
            budget - consumed.Calories, meals.Count(), breakdown);
    }

    public async Task<UseCaseResult> GetCatalog(CancellationToken ct)
    {
        var foods = await SharedFoods.List(session, ct);
        var recipes = await session.Reporting.ListRecipesWithIngredientsAsync(ct);
        var routinePlans = await session.Reporting.ListPlansWithDaysAsync(ct);
        return UseCaseResult.Ok(new
        {
            foods = foods
                .Select(f => new { f.Id, f.Name, f.Unit, f.ReferenceAmount, f.Nutrition, canEdit = f.UserId == session.CurrentUserId }),
            recipes = recipes
                .Select(r => new
                {
                    r.Id,
                    r.Name,
                    r.Servings,
                    r.IsPublic,
                    r.SourceAuthor,
                    Ingredients = r.Ingredients
                    .Select(i => new { i.Id, i.FoodId, i.Food, i.Quantity }),
                    nutrition = RecipePortion(r)
                }),
            routines = routinePlans.SelectMany(p => p.Days).OrderBy(d => d.Name),
            routinePlans,
            cardioActivities = Energy.CardioActivities
        });
    }

    public async Task<UseCaseResult> GetProgress(CancellationToken ct)
    {
        var loads = await LoadHistory(ct);
        var weights = await session.Reporting.ListWeightHistoryAsync(ct);
        return UseCaseResult.Ok(new
        {
            loads,
            weights
        });
    }

    public async Task<List<LoadRecord>> LoadHistory(
        CancellationToken ct,
        Guid? routineId = null,
        DateOnly? through = null)
    {
        var sheets = await session.Reporting.ListSheetLoadsAsync(ct, routineId, through);
        var sessions = await session.Reporting.ListWorkoutLoadsAsync(ct, routineId, through);
        var workouts = sessions.SelectMany(w => w.Exercises

                .Where(e => e.LoadKg != null || e.LoadPlates != null || e.LoadNote != null || e.CompletedSets.Count > 0)

                .Select(e => new LoadRecord(w.Day, w.RecordedAt, w.RoutineId, e.RoutineExerciseId, w.Name, e.Name,
                    e.LoadKg, e.LoadPlates, e.LoadNote, e.Sets, e.Reps, e.RepsMax, "workout", e.CompletedSets, e.Effort,
                    e.Measurement, e.DurationSeconds, e.RestSeconds, e.DistanceMeters))).ToList();
        var linked = workouts
            .Where(w => w.RoutineId.HasValue && w.RoutineExerciseId.HasValue)

            .Select(w => (w.Day, w.RoutineId, w.RoutineExerciseId)).ToHashSet();
        return workouts.Concat(sheets
                .Where(s => !linked.Contains((s.Day, s.RoutineId, s.RoutineExerciseId))))

            .OrderByDescending(x => x.Day)
            .ThenByDescending(x => x.RecordedAt).ToList();
    }

}

