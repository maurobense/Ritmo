namespace Ritmo.Application.Wellness;

public sealed class WellnessUseCases(IRitmoSession session, GoalUseCases goals)
{
    public async Task<UseCaseResult> SaveWater(DateOnly day, WaterInput input, CancellationToken ct)
    {
        if (day == default || input.TotalMl is < 0 or > 15000 || input.TargetMl is < 250 or > 10000)
            return Invalid("Revisá las cantidades: total de 0 a 15.000 ml y meta de 250 a 10.000 ml.");
        var water = await session.Wellness.FindWaterAsync(day, ct);
        if (water is null)
        {
            water = new WaterIntake { UserId = session.CurrentUserId, Day = day };
            session.Add(water);
        }
        water.TotalMl = input.TotalMl;
        water.TargetMl = input.TargetMl;
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(water);
    }

    public async Task<UseCaseResult> WaterHistory(DateOnly through, CancellationToken ct)
    {
        if (through == default)
            return Invalid("Elegí una fecha válida.");
        var start = through.AddDays(-Math.Min(6, through.DayNumber));
        var water = await session.Wellness.ListWaterAsync(start, through, ct);
        var workouts = await session.Reporting.ListWorkoutTotalsInPeriodAsync(through, ct, start);
        var steps = await session.Reporting.GetStepsInPeriodAsync(through, ct, start);
        var rows = new List<object>();
        foreach (var row in water)
        {
            var goal = await session.Wellness.EffectiveWaterGoalAsync(row.Day, ct) ?? new WaterGoal();
            var sessions = workouts.Where(workout => workout.Day == row.Day).ToArray();
            var walkingSteps = Math.Max(0, (steps.GetValueOrDefault(row.Day)?.TotalSteps ?? 0) - sessions.Sum(workout => Energy.EstimatedCardioSteps(workout.CardioActivity ?? "", workout.Minutes)));
            rows.Add(new
            {
                row.Day,
                row.TotalMl,
                targetMl = goal.Calculate(sessions.Sum(workout => workout.Minutes), walkingSteps).TotalMl
            });
        }
        return UseCaseResult.Ok(rows);
    }

    public async Task<UseCaseResult> SaveWaterGoal(DateOnly day, WaterGoalInput input, CancellationToken ct)
    {
        if (day == default || input.BaseMl is < 250 or > 6000 || input.TrainingHourMl is < 0 or > 800 || input.ThousandStepsMl is < 0 or > 100)
            return Invalid("Revisá tu meta: base de 250 a 6.000 ml; extra por hora de 0 a 800 ml y por 1.000 pasos de 0 a 100 ml.");
        var goal = await session.Wellness.FindWaterGoalAsync(day, ct);
        if (goal is null)
        {
            goal = new WaterGoal { UserId = session.CurrentUserId, Day = day };
            session.Add(goal);
        }
        goal.BaseMl = input.BaseMl;
        goal.TrainingHourMl = input.TrainingHourMl;
        goal.ThousandStepsMl = input.ThousandStepsMl;
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(goal);
    }

    public Task<UseCaseResult> SaveSteps(
        DateOnly day,
        StepsInput input,
        CancellationToken ct)
    {
        return Commit(StageSteps(day, input, ct), session, ct);
    }
    internal async Task<UseCaseResult> StageSteps(
        DateOnly day,
        StepsInput input,
        CancellationToken ct)
    {
        if (day == default || input.TotalSteps is < 0 or > 100000)
            return Invalid("Ingresá un total entre 0 y 100.000 pasos.");
        var steps = await session.Wellness.FindStepsAsync(day, ct);
        if (steps is null)
        {
            steps = new DailySteps { UserId = session.CurrentUserId, Day = day };
            session.Add(steps);
        }
        steps.TotalSteps = input.TotalSteps;
        steps.WorkoutSteps = Math.Min(steps.WorkoutSteps, steps.TotalSteps);
        return UseCaseResult.Ok(steps);
    }

    public Task<UseCaseResult> SaveWellness(
        DateOnly day,
        WellnessInput input,
        CancellationToken ct)
    {
        return Commit(StageWellness(day, input, ct), session, ct);
    }
    internal async Task<UseCaseResult> StageWellness(
        DateOnly day,
        WellnessInput input,
        CancellationToken ct)
    {
        int?[] ratings = [input.SleepQuality, input.Energy, input.Mood, input.Stress, input.Fatigue, input.Soreness,
            input.Recovery, input.Motivation];
        var notes = input.Notes?.Trim();
        if (input.BorgCr10 is decimal score && (score is < 0 or > 10 || Math.Round(score, 1) != score))
            return Invalid("Ingresá un esfuerzo Borg entre 0 y 10, con hasta un decimal.");
        if (day == default || input.SleepHours is < 0 or > 24
            || ratings.Any(rating => rating is < 1 or > 7)
            || notes?.Length > 500)
            return Invalid("Revisá las horas de sueño, las escalas y el largo de la nota.");
        var entry = await session.Wellness.FindWellnessAsync(day, ct);
        if (input.SleepHours is null && input.BorgCr10 is null && entry?.BorgRpe is null

            && ratings.All(rating => rating is null)
            && string.IsNullOrEmpty(notes))
            return Invalid("Registrá al menos una respuesta o nota.");
        if (entry is null)
        {
            entry = new WellnessEntry { UserId = session.CurrentUserId, Day = day };
            session.Add(entry);
        }
        entry.SleepHours = input.SleepHours;
        entry.SleepQuality = input.SleepQuality;
        entry.Energy = input.Energy;
        entry.Mood = input.Mood;
        entry.Stress = input.Stress;
        entry.Fatigue = input.Fatigue;
        entry.Soreness = input.Soreness;
        entry.Recovery = input.Recovery;
        entry.Motivation = input.Motivation;
        entry.BorgCr10 = input.BorgCr10;
        entry.Notes = string.IsNullOrEmpty(notes) ? null : notes;
        return UseCaseResult.Ok(entry);
    }

    public Task<UseCaseResult> SaveWeight(
        DateOnly day,
        BodyWeightInput input,
        CancellationToken ct)
    {
        return Commit(StageWeight(day, input, ct), session, ct);
    }
    internal async Task<UseCaseResult> StageWeight(
        DateOnly day,
        BodyWeightInput input,
        CancellationToken ct)
    {
        if (day == default || !IsWeight(input.WeightKg))
            return Invalid("Ingresá un peso corporal válido.");

        var weight = await session.Wellness.FindWeightAsync(day, ct);
        var changed = weight?.WeightKg != input.WeightKg;
        if (weight is null)
        {
            weight = new BodyWeight { UserId = session.CurrentUserId, Day = day };
            session.Add(weight);
        }
        weight.WeightKg = input.WeightKg;
        // A historical backfill must not reset a plan based on a newer measurement.
        // HTTP, Connect and offline delivery all stage these writes in the same unit of work.
        if (changed && !await session.Wellness.HasWeightAfterAsync(day, ct))
            await goals.StageWeightAdjustment(day, input.WeightKg, ct);
        return UseCaseResult.Ok(weight);
    }

    public async Task<UseCaseResult> SaveProfile(ProfileInput input, CancellationToken ct)
    {
        if (input.HeightCm is < 50 or > 275)
            return Invalid("Ingresá la altura en centímetros.");
        var profile = await session.Wellness.FindProfileAsync(ct);
        if (profile is null)
        {
            profile = new PersonalProfile { UserId = session.CurrentUserId };
            session.Add(profile);
        }
        profile.HeightCm = input.HeightCm;
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(profile);
    }

}

