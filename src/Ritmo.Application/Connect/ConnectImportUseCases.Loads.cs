using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Ritmo.Application.Connect;

public sealed partial class ConnectImportUseCases
{
    private sealed record LoadMerge(
        object? Before,
        object After,
        ConnectImportChange? Change);
    private static object LoadShape(
        Routine day,
        Exercise exercise,
        decimal? kg,
        decimal? plates,
        string? note,
        string? effort,
        DateOnly date,
        Guid? session = null,
        int? calories = null)
    {
        return new
        {
            day = date,
            routineId = day.Id,
            routineExerciseId = exercise.Id,
            routineName = day.Name,
            exerciseName = exercise.Name,
            loadKg = kg,
            loadPlates = plates,
            loadNote = note,
            effort,
            sessionId = session,
            sessionCalories = calories
        }
        ;
    }
    private async Task<LoadMerge> MergeLoad(
        Routine day,
        Exercise exercise,
        ConnectLoadPoint point,
        bool replace,
        bool preserve,
        CancellationToken ct)
    {
        if (point is null || point.Day == default || point.Day > Today || !IsLoad(point.LoadKg, point.LoadPlates)
            || (point.LoadKg is null && point.LoadPlates is null)
            || point.LoadNote?.Trim().Length > 120)
            throw new ApplicationProblem("Cada carga histórica necesita fecha hasta hoy, kilos o placas y una nota de hasta 120 caracteres.");
        var effort = Effort(point.Effort);
        if (effort is not null && !Energy.Met.ContainsKey(effort))
            throw new ApplicationProblem("Usá esfuerzo suave, moderado o intenso.");
        var workoutSession = await session.Connect.FindWorkoutForLoadAsync(day, exercise, point, ct);
        var done = workoutSession is null ? null : Unique(workoutSession.Exercises.Where(e => e.RoutineExerciseId == exercise.Id), "un ejercicio registrado en esa sesión");
        var sheet = session.Tracked<SheetLoad>().FirstOrDefault(s => s.RoutineId == day.Id && s.RoutineExerciseId == exercise.Id && s.Day == point.Day) ?? await session.Connect.FindSheetLoadAsync(day, exercise, point, ct);
        var last = done?.CompletedSets.OrderBy(s => s.Number).LastOrDefault(s => s.LoadKg.HasValue || s.LoadPlates.HasValue);
        var oldKg = last?.LoadKg ?? done?.LoadKg ?? sheet?.LoadKg;
        var oldPlates = last?.LoadPlates ?? done?.LoadPlates ?? sheet?.LoadPlates;
        var oldNote = done?.LoadNote ?? sheet?.LoadNote;
        var oldEffort = done?.Effort ?? workoutSession?.Effort ?? sheet?.Effort;
        object? before = done is null && sheet is null ? null : LoadShape(day, exercise, oldKg, oldPlates, oldNote, oldEffort, point.Day, workoutSession?.Id, workoutSession?.Calories);
        var changed = before is null || oldKg != point.LoadKg || oldPlates != point.LoadPlates
            || (point.LoadNote is not null && oldNote != point.LoadNote.Trim())
            || (effort is not null && effort != oldEffort);
        var label = day.Name + " · " + exercise.Name + " · " + point.Day.ToString("dd/MM/yyyy");
        if (before is not null && changed && !replace)
        {
            if (!preserve)
                throw new ApplicationProblem("Ya existe esa carga. Marcá actualizar solo si querés corregirla.");
            return new(before, before, new("keep", label, LoadText(oldKg, oldPlates), "Se conserva tu registro"));
        }

        if (!changed)
            return new(before, before!, null);
        if (done is not null)
        {
            if (done.CompletedSets.Count > 0)
                throw new ApplicationProblem("Ese ejercicio tiene series detalladas. Revisá la sesión antes de cambiar su carga histórica.");
            done.LoadKg = point.LoadKg;
            done.LoadPlates = point.LoadPlates;
            if (point.LoadNote is not null)
                done.LoadNote = point.LoadNote.Trim();
            if (effort is not null)
                done.Effort = effort;
            workoutSession!.Calories = Energy.WorkoutCalories(workoutSession.Minutes, workoutSession.WeightKg, workoutSession.Exercises, workoutSession.Effort);
            return new(before, LoadShape(day, exercise, done.LoadKg, done.LoadPlates, done.LoadNote, done.Effort, point.Day, workoutSession.Id, workoutSession.Calories), new("update", label, LoadText(oldKg, oldPlates), LoadText(done.LoadKg, done.LoadPlates)));
        }

        if (sheet is null)
        {
            sheet = new SheetLoad
            {
                Id = ImportId("load/" + day.Id + "/" + exercise.Id + "/" + point.Day),
                UserId = session.CurrentUserId,
                Day = point.Day,
                RoutineId = day.Id,
                RoutineExerciseId = exercise.Id,
                RoutineName = day.Name,
                ExerciseName = exercise.Name
            };
            session.Add(sheet);
        }

        sheet.LoadKg = point.LoadKg;
        sheet.LoadPlates = point.LoadPlates;
        sheet.LoadNote = point.LoadNote?.Trim() ?? sheet.LoadNote;
        sheet.Effort = effort ?? sheet.Effort;
        var after = LoadShape(day, exercise, sheet.LoadKg, sheet.LoadPlates, sheet.LoadNote, sheet.Effort, point.Day);
        return new(before, after, new(before is null ? "add" : "update", label, before is null ? null : LoadText(oldKg, oldPlates), LoadText(sheet.LoadKg, sheet.LoadPlates)));
    }

    private static string LoadText(decimal? kg, decimal? plates)
    {
        return (kg ?? plates)?.ToString("0.####", CultureInfo.GetCultureInfo("es-UY")) + (kg.HasValue ? " kg" : " placas");
    }
    private async Task<Routine> ResolveRoutine(
        Guid? id,
        string? planName,
        string? dayName,
        DateOnly date,
        CancellationToken ct)
    {
        Guid? resolvedPlanId = null;
        if (id.HasValue)
            return await session.Connect.FindRoutineByIdAsync(id, ct) ?? throw new ApplicationProblem("Ese día de rutina no está disponible en tu cuenta.");
        if (string.IsNullOrWhiteSpace(planName) && string.IsNullOrWhiteSpace(dayName))
            throw new ApplicationProblem("Indicá la rutina y el día al que corresponde el registro.");
        if (!string.IsNullOrWhiteSpace(planName))
        {
            var plans = await session.Connect.ListPlanNamesAsync(ct);
            var plan = Unique(plans.Where(p => MatchName(p.Name) == MatchName(planName)), "una rutina") ?? throw new ApplicationProblem("Primero importá la rutina o incluí su creación en este mismo lote.");
            resolvedPlanId = plan.Id;
        }

        var days = await session.Connect.ListRoutineDaysAsync(ct, resolvedPlanId);
        var candidates = !string.IsNullOrWhiteSpace(dayName) ? days.Where(d => MatchName(d.Name) == MatchName(dayName)) : days
            .Where(d => d.Weekday == ((int)date.DayOfWeek == 0 ? 7 : (int)date.DayOfWeek));
        return Unique(candidates, "un día de rutina") ?? throw new ApplicationProblem("No se encontró ese día dentro de la rutina.");
    }

    private static Exercise ResolveExercise(
        Routine day,
        Guid? id,
        string? name)
    {
        return (id.HasValue ? day.Exercises.SingleOrDefault(e => e.Id == id) : Unique(day.Exercises.Where(e => MatchName(e.Name) == MatchName(name)), "un ejercicio")) ?? throw new ApplicationProblem("No se encontró el ejercicio en ese día de rutina.");
    }
    private async Task<Staged> ImportLoad(
        int index,
        ConnectRecord record,
        CancellationToken ct)
    {
        var input = Parse<ConnectLoadInput>(record.Data);
        var day = await ResolveRoutine(input.RoutineId, input.PlanName, input.RoutineName, record.Day, ct);
        var exercise = ResolveExercise(day, input.RoutineExerciseId, input.ExerciseName);
        var merged = await MergeLoad(day, exercise, new(record.Day, input.LoadKg, input.LoadPlates, input.LoadNote, input.Effort), record.ReplaceExisting, false, ct);
        return Imported(index, record, merged.Before, merged.After, new
        {
            load = merged.After,
            changes = merged.Change is null ? Array.Empty<ConnectImportChange>() : [merged.Change]
        }, null, "Se guardará la carga en el historial. Una carga aislada no crea una sesión ni suma calorías.");
    }

    private async Task<WorkoutInput> ResolveTraining(
        JsonElement data,
        DateOnly date,
        CancellationToken ct)
    {
        var input = Parse<ConnectTrainingInput>(data);
        if (input.Exercises is null || input.Exercises.Any(e => e is null))
            throw new ApplicationProblem("Indicá los ejercicios realizados.");
        if (input.RoutineId.HasValue || !string.IsNullOrWhiteSpace(input.PlanName)
            || !string.IsNullOrWhiteSpace(input.RoutineName))
        {
            var routine = await ResolveRoutine(input.RoutineId, input.PlanName, input.RoutineName, date, ct);
            return new(date, input.Name, input.Minutes, input.WeightKg, input.Effort, input.Exercises
                    .Select(e => e with { RoutineExerciseId = ResolveExercise(routine, e.RoutineExerciseId, e.Name).Id }).ToList(), routine.Id);
        }

        return new(date, input.Name, input.Minutes, input.WeightKg, input.Effort, input.Exercises);
    }
}

