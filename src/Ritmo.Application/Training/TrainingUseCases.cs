namespace Ritmo.Application.Training;

public sealed class TrainingUseCases(IRitmoSession session)
{

    public async Task<UseCaseResult> SaveRoutine(
        Guid? id,
        RoutineInput input,
        CancellationToken ct)
    {
        if (!IsName(input.Name) || !AreExercises(input.Exercises) || !AreSupersets(input.Exercises))
            return Invalid("Revisá el nombre, las series, las repeticiones y la carga de cada ejercicio.");
        if (input.Weekday is < 1 or > 7)
            return Invalid("Elegí un día de la semana válido.");

        await using var transaction = await session.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var day = id.HasValue ? await session.Training.FindRoutineDayAsync(id, ct)
        : new Routine { UserId = session.CurrentUserId, Name = input.Name.Trim() };
        if (day is null)
            return Missing();
        if (id.HasValue)
            await session.Training.LoadRoutineExercisesAsync(ct, day);
        var plan = id.HasValue ? null : await session.Training.GetActivePlanAsync(ct);
        var planId = id.HasValue ? day.RoutinePlanId : plan?.Id;
        if (planId.HasValue && input.Weekday.HasValue
            && await session.Training.HasWeekdayConflictAsync(input, ct, day, planId))
            return UseCaseResult.Failure(FailureKind.Conflict, "Ya hay un día con ese horario en la rutina.");
        if (!RetainsExercises(day, input.Exercises))
            return Invalid("La rutina cambió. Volvé a abrirla para editarla.");

        ApplyRoutineDay(day, input.Name, input.Weekday, input.Exercises);
        if (!id.HasValue)
        {
            if (plan is null)
            {
                plan = new RoutinePlan { UserId = session.CurrentUserId, Name = input.Name.Trim(), IsActive = true };
                session.Add(plan);
            }
            day.Position = plan.Days.Count == 0 ? 0 : plan.Days.Max(d => d.Position) + 1;
            day.RoutinePlanId = plan.Id;
            plan.Days.Add(day);
            session.Add(day);
        }
        await session.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return UseCaseResult.Ok(new
        {
            day.Id
        });
    }

    public async Task<UseCaseResult> SaveRoutinePlan(
        Guid? id,
        RoutinePlanInput input,
        CancellationToken ct)
    {
        var objective = input.Objective?.Trim();
        if (objective is { Length: > 120 })
            return Invalid("El objetivo de la rutina puede tener hasta 120 caracteres.");
        if (!IsName(input.Name) || input.Days is not { Count: > 0 and <= 50 }
            || input.Days.Any(d =>
            d is null || !IsName(d.Name) || d.Weekday is < 1 or > 7 || !AreExercises(d.Exercises) || !AreSupersets(d.Exercises)))
            return Invalid("Poné un nombre a la rutina y agregá entre 1 y 50 días con sus ejercicios.");
        var scheduled = input.Days.Where(d => d.Weekday.HasValue).Select(d => d.Weekday).ToArray();
        if (scheduled.Distinct().Count() != scheduled.Length)
            return Invalid("Elegí un solo día de rutina por cada día de la semana. Podés dejar días sin fecha fija.");

        await using var transaction = await session.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var plan = id.HasValue ? await session.Training.GetPlanWithExercisesAsync(id, ct) : new RoutinePlan { UserId = session.CurrentUserId, Name = input.Name.Trim() };
        if (plan is null)
            return Missing();
        var existing = plan.Days.ToDictionary(d => d.Id);
        var retained = input.Days.Where(d => d.Id.HasValue).Select(d => d.Id!.Value).ToArray();
        if (retained.Distinct().Count() != retained.Length || retained.Any(key => !existing.ContainsKey(key)))
            return Invalid("La rutina cambió. Volvé a abrirla para editarla.");
        var days = input.Days
            .Select(d => d.Id.HasValue ? existing[d.Id.Value]
            : new Routine { UserId = session.CurrentUserId, Name = d.Name.Trim() }).ToList();
        if (days
            .Where((day, position) => !RetainsExercises(day, input.Days[position].Exercises)).Any())
            return Invalid("Los ejercicios cambiaron. Volvé a abrir la rutina para editarla.");

        // Release old weekday assignments inside the transaction before rearranging days.
        if (id.HasValue && plan.Days.Any(day => day.Weekday.HasValue))
        {
            foreach (var day in plan.Days)
                day.Weekday = null;
            await session.SaveChangesAsync(ct);
        }
        for (var position = 0; position < days.Count; position++)
        {
            var source = input.Days[position];
            days[position].Position = position;
            days[position].RoutinePlanId = plan.Id;
            ApplyRoutineDay(days[position], source.Name, source.Weekday, source.Exercises);
        }
        plan.Name = input.Name.Trim();
        if (objective is not null)
            plan.Objective = objective.Length > 0 ? objective : null;
        plan.Days = days;
        if (!id.HasValue)
        {
            plan.IsActive = !await session.Training.HasActivePlanAsync(ct);
            session.Add(plan);
        }
        else
        {
            session.AddRange(days.Where(day => !existing.ContainsKey(day.Id)));
        }
        await session.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return UseCaseResult.Ok(new
        {
            plan.Id
        });
    }

    public async Task<UseCaseResult> ActivateRoutinePlan(Guid id, CancellationToken ct)
    {
        await using var transaction = await session.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var plan = await session.Training.FindPlanAsync(id, ct);
        if (plan is null)
            return Missing();
        if (!plan.IsActive)
        {
            await session.Training.DeactivatePlansAsync(ct);
            plan.IsActive = true;
            await session.SaveChangesAsync(ct);
        }
        await transaction.CommitAsync(ct);
        return UseCaseResult.NoContent();
    }

    public async Task<UseCaseResult> DeleteRoutineDay(Guid id, CancellationToken ct)
    {
        await using var transaction = await session.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var deletedPlan = await session.Training.DeleteSingleDayPlanAsync(id, ct);
        var result = deletedPlan == 0 ? await Delete<Routine>(session, id, ct) : UseCaseResult.NoContent();
        await transaction.CommitAsync(ct);
        return result;
    }

    private static bool RetainsExercises(Routine day, List<ExerciseInput> exercises)
    {
        var retained = exercises.Where(e => e.Id.HasValue).Select(e => e.Id!.Value).ToArray();
        return retained.Distinct().Count() == retained.Length && retained.All(id => day.Exercises.Any(e => e.Id == id));
    }

    private static void ApplyRoutineDay(
        Routine day,
        string name,
        int? weekday,
        List<ExerciseInput> exercises)
    {
        var existing = day.Exercises.ToDictionary(e => e.Id);
        day.Name = name.Trim();
        day.Weekday = weekday;
        day.Exercises = exercises
            .Select((e, position) =>
            ApplyExercise(e, position, e.Id.HasValue ? existing[e.Id.Value] : null)).ToList();
    }

    public Task<UseCaseResult> SaveWorkout(
        Guid? id,
        WorkoutInput input,
        CancellationToken ct,
        bool live = false)
    {
        return Commit(StageWorkout(id, input, ct, live), session, ct);
    }
    internal async Task<UseCaseResult> StageWorkout(
        Guid? id,
        WorkoutInput input,
        CancellationToken ct,
        bool live = false)
    {
        input = input with
        {
            Minutes = Math.Round(input.Minutes, 4, MidpointRounding.AwayFromZero)
        };
        if (input.Exercises is not null)
            input = input with
            {
                Exercises = input.Exercises
                    .Select(e => e is null ? e! : ExerciseInputNormalizer.Normalize(e)).ToList()
            };
        if (id == Guid.Empty || input.Day == default || !IsName(input.Name) || !AreExercises(input.Exercises)

            || input.Minutes is < 0.01m or > 1440
            || !IsWeight(input.WeightKg))
            return Invalid("Revisá los ejercicios, los rangos de repeticiones, la duración y tu peso corporal.");
        if (input.Exercises!.Any(e => (live || e.CompletedSets is not null) && !AreCompletedSets(e)))
            return Invalid("Cada serie hecha necesita su valor: repeticiones, tiempo o distancia, según el tipo de ejercicio.");
        if (!AreSupersets(input.Exercises))
            return Invalid("Cada superserie necesita exactamente dos ejercicios con la misma cantidad de series.");
        if ((input.Effort is not null && !Energy.Met.ContainsKey(input.Effort))
            ||
        input.Exercises.Any(e => !Energy.Met.ContainsKey(e.Effort ?? input.Effort ?? "")))
            return Invalid("Elegí el nivel de esfuerzo para cada ejercicio que hiciste.");

        var workout = id.HasValue ? await session.Training.FindWorkoutAsync(id, ct) : null;
        if (id.HasValue && workout is null && !live)
            return Missing();
        if (workout?.CardioActivity is not null)
            return Missing();
        var isNew = workout is null;
        if (workout is not null)
            await session.Training.LoadWorkoutExercisesAsync(ct, workout);
        if (input.RoutineId is Guid routineId)
        {
            var routine = await session.Training.GetRoutineForWorkoutAsync(ct, routineId);
            if (routine is null && workout?.RoutineId != routineId)
                return Missing();
            var requested = input.Exercises.Where(e => e.RoutineExerciseId.HasValue)
                .Select(e => e.RoutineExerciseId).ToHashSet();
            var linked = routine?.Exercises.Select(e => (Guid?)e.Id).ToHashSet() ?? [];
            if (workout?.RoutineId == routineId)
                linked.UnionWith(workout.Exercises.Select(e => e.RoutineExerciseId));
            if (!requested.IsSubsetOf(linked))
                return Invalid("Uno de los ejercicios no pertenece a ese día de rutina.");
        }
        workout ??= new Workout { UserId = session.CurrentUserId, Id = id ?? Guid.NewGuid(), Name = input.Name.Trim() };
        workout.Day = input.Day;
        workout.RoutineId = input.RoutineId;
        workout.RecordedAt ??= DateTimeOffset.UtcNow;
        workout.Name = input.Name.Trim();
        workout.Minutes = input.Minutes;
        workout.WeightKg = input.WeightKg;
        workout.Effort = input.Effort;
        workout.Exercises = input.Exercises
            .Select((e, position) =>
            {
                var exercise = ApplyExercise(e, position);
                exercise.RoutineExerciseId = input.RoutineId.HasValue ? e.RoutineExerciseId : null;
                exercise.Effort = e.Effort;
                if (e.CompletedSets is not null)
                {
                    exercise.CompletedSets = e.CompletedSets.OrderBy(s => s.Number)
                        .Select(s => new WorkoutSet
                        {
                            Number = s.Number,
                            Reps = exercise.Measurement == "reps" ? s.Reps : 0,
                            LoadKg = s.LoadKg,
                            LoadPlates = s.LoadPlates,
                            DurationSeconds = s.DurationSeconds,
                            RestSeconds = s.RestSeconds,
                            DistanceMeters = s.DistanceMeters
                        }).ToList();
                    exercise.Sets = exercise.CompletedSets.Count;
                    exercise.Reps = exercise.CompletedSets.Min(s => s.Reps);
                    var maxReps = exercise.CompletedSets.Max(s => s.Reps);
                    exercise.RepsMax = maxReps == exercise.Reps ? null : maxReps;
                    var lastLoad = exercise.CompletedSets.LastOrDefault(s => s.LoadKg.HasValue || s.LoadPlates.HasValue);
                    exercise.LoadKg = lastLoad?.LoadKg;
                    exercise.LoadPlates = lastLoad?.LoadPlates;
                }
                return exercise;
            }).ToList();
        workout.Calories = Energy.WorkoutCalories(input.Minutes, input.WeightKg, workout.Exercises, workout.Effort);
        if (isNew)
            session.Add(workout);
        return UseCaseResult.Ok(workout);
    }

    public Task<UseCaseResult> SaveCardio(
        Guid? id,
        CardioInput input,
        CancellationToken ct)
    {
        return Commit(StageCardio(id, input, ct), session, ct);
    }
    internal async Task<UseCaseResult> StageCardio(
        Guid? id,
        CardioInput input,
        CancellationToken ct)
    {
        input = input with
        {
            Minutes = Math.Round(input.Minutes, 4, MidpointRounding.AwayFromZero)
        };
        if (input.Day == default)
            return Invalid("Elegí la fecha de la sesión.");
        if (input.Activity is null || !Energy.CardioActivities.TryGetValue(input.Activity, out var activity))
            return Invalid("Elegí una actividad de cardio de la lista.");
        var met = 0m;
        if (input.Effort is not null && !activity.Met.TryGetValue(input.Effort, out met)
            || input.Effort is null && input.ReportedCalories is null && input.AverageMet is null)
            return Invalid("Elegí el esfuerzo de la sesión: suave, moderado o intenso.");
        if (input.Minutes is < 0.01m or > 1440)
            return Invalid("Duración: indicá entre 0,01 y 1440 minutos. Podés usar decimales.");
        if (!IsWeight(input.WeightKg))
            return Invalid("Peso corporal: ingresá un valor entre 1 y 650 kg.");
        if (input.DistanceKm is <= 0 or > 1000)
            return Invalid("Distancia: ingresá entre 0 y 1000 km, o dejala vacía.");
        if (input.Notes?.Trim().Length > 120)
            return Invalid("Las notas de cardio admiten hasta 120 caracteres.");
        if (input.ReportedCalories is < 0 or > 20000 || input.AverageMet is <= 0 or > 40
            || input.MaxSpeedKph is <= 0 or > 150 || input.AveragePaceSecondsPerKm is <= 0 or > 86400)
            return Invalid("Revisá las calorías y métricas del equipo: deben ser valores válidos, sin texto ni unidades.");

        var workout = id.HasValue ? await session.Training.FindCardioSessionAsync(id, ct)
        : new Workout { UserId = session.CurrentUserId, Name = activity.Name };
        if (workout is null || (id.HasValue && workout.CardioActivity is null))
            return Missing();
        workout.Name = activity.Name;
        workout.Day = input.Day;
        workout.CardioActivity = input.Activity;
        workout.RecordedAt ??= DateTimeOffset.UtcNow;
        workout.Minutes = input.Minutes;
        workout.WeightKg = input.WeightKg;
        workout.Effort = input.Effort;
        workout.DistanceKm = input.DistanceKm;
        workout.Notes = string.IsNullOrWhiteSpace(input.Notes) ? null : input.Notes.Trim();
        workout.ReportedCalories = input.ReportedCalories;
        workout.AverageMet = input.AverageMet;
        workout.MaxSpeedKph = input.MaxSpeedKph;
        workout.AveragePaceSecondsPerKm = input.AveragePaceSecondsPerKm;
        workout.Calories = input.ReportedCalories ?? Energy.ActiveCalories(workout.Minutes, workout.WeightKg, (input.AverageMet ?? met) - 1m);
        if (!id.HasValue)
            session.Add(workout);
        return UseCaseResult.Ok(workout);
    }

}

