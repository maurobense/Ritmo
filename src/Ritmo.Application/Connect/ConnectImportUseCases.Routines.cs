using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Ritmo.Application.Connect;

public sealed partial class ConnectImportUseCases
{
    private static object PlanShape(RoutinePlan plan)
    {
        return new
        {
            plan.Id,
            plan.Name,
            plan.Objective,
            plan.IsActive,
            days = plan.Days.OrderBy(d => d.Position).ThenBy(d => d.Id)
            .Select(day => new
            {
                day.Id,
                day.Name,
                day.Weekday,
                exercises = day.Exercises.OrderBy(e => e.Position).ThenBy(e => e.Id)
                .Select(e => new { e.Id, e.Name, e.Sets, e.Reps, e.RepsMax, e.LoadNote, e.SupersetGroup, e.Measurement, e.DurationSeconds, e.RestSeconds, e.DistanceMeters }).ToArray()
            }).ToArray()
        }
        ;
    }
    private async Task<Staged> ImportRoutine(
        int index,
        ConnectRecord record,
        CancellationToken ct)
    {
        var input = Parse<ConnectRoutineInput>(record.Data);
        if (!IsName(input.Name) || input.Objective?.Trim().Length > 120 || input.Days is not { Count: > 0 and <= 50 })
            throw new ApplicationProblem("Indicá el nombre de la rutina y entre 1 y 50 días. El objetivo admite hasta 120 caracteres.");
        var plans = await session.Connect.ListPlansForImportAsync(ct);
        var plan = input.Id.HasValue ? plans.SingleOrDefault(p => p.Id == input.Id) : Unique(plans.Where(p => MatchName(p.Name) == MatchName(input.Name)), "una rutina");
        if (input.Id.HasValue && plan is null)
            throw new ApplicationProblem("La rutina elegida no está disponible en tu cuenta.");
        var existed = plan is not null;
        JsonElement? beforePlan = plan is null ? null : JsonSerializer.SerializeToElement(PlanShape(plan), Json);
        var changes = new List<ConnectImportChange>();
        plan ??= new RoutinePlan
        {
            UserId = session.CurrentUserId,
            Id = ImportId("plan/" + MatchName(input.Name)),
            Name = input.Name!.Trim(),
            Objective = input.Objective?.Trim(),
            IsActive = !plans.Any(p => p.IsActive)
        };
        if (!existed)
        {
            session.Add(plan);
            changes.Add(new("add", "Rutina: " + plan.Name));
        }
        else if (record.ReplaceExisting)
        {
            if (plan.Name != input.Name!.Trim())
                changes.Add(new("update", "Nombre de la rutina", plan.Name, input.Name.Trim()));
            plan.Name = input.Name!.Trim();
            if (input.Objective is not null && plan.Objective != input.Objective.Trim())
            {
                changes.Add(new("update", "Objetivo", plan.Objective, input.Objective.Trim()));
                plan.Objective = input.Objective.Trim();
            }
        }
        else if (string.IsNullOrWhiteSpace(plan.Objective) && !string.IsNullOrWhiteSpace(input.Objective))
        {
            plan.Objective = input.Objective.Trim();
            changes.Add(new("add", "Objetivo", null, plan.Objective));
        }

        var beforeLoads = new List<object?>();
        var afterLoads = new List<object>();
        var seenDays = new HashSet<Guid>();
        var pointCount = 0;
        foreach (var source in input.Days)
        {
            if (source is null || !IsName(source.Name) || source.Weekday is < 1 or > 7
                || source.Exercises is not { Count: > 0 and <= 50 })
                throw new ApplicationProblem("Cada día necesita nombre y ejercicios. Usá lunes a domingo o dejalo sin día fijo.");
            var day = source.Id.HasValue ? plan.Days.SingleOrDefault(d => d.Id == source.Id) : source.Weekday.HasValue ? plan.Days.SingleOrDefault(d => d.Weekday == source.Weekday) ?? Unique(plan.Days
                    .Where(d => d.Weekday == null && MatchName(d.Name) == MatchName(source.Name)), "un día sin asignar") : Unique(plan.Days.Where(d => MatchName(d.Name) == MatchName(source.Name)), "un día de rutina");
            if (source.Id.HasValue && day is null)
                throw new ApplicationProblem("El día elegido no pertenece a esta rutina.");
            if (day is null)
            {
                day = new Routine
                {
                    Id = ImportId("day/" + plan.Id + "/" + (source.Weekday?.ToString() ?? MatchName(source.Name))),
                    UserId = session.CurrentUserId,
                    RoutinePlanId = plan.Id,
                    Name = source.Name!.Trim(),
                    Weekday = source.Weekday,
                    Position = plan.Days.Count == 0 ? 0 : plan.Days.Max(d => d.Position) + 1
                };
                plan.Days.Add(day);
                session.Add(day);
                changes.Add(new("add", "Día: " + day.Name));
            }
            else if (record.ReplaceExisting)
            {
                if (day.Name != source.Name!.Trim())
                    changes.Add(new("update", "Nombre del día", day.Name, source.Name.Trim()));
                day.Name = source.Name!.Trim();
                if (source.Weekday.HasValue && day.Weekday != source.Weekday)
                {
                    if (plan.Days.Any(d => d.Id != day.Id && d.Weekday == source.Weekday))
                        throw new ApplicationProblem("Ese día de la semana ya está ocupado. Los días importados no se intercambian automáticamente.");
                    changes.Add(new("update", day.Name + " · día de la semana", day.Weekday?.ToString(), source.Weekday.ToString()));
                    day.Weekday = source.Weekday;
                }
            }
            else if (!day.Weekday.HasValue && source.Weekday.HasValue)
            {
                day.Weekday = source.Weekday;
                changes.Add(new("add", day.Name + " · día de la semana", null, source.Weekday.ToString()));
            }

            if (!seenDays.Add(day.Id))
                throw new ApplicationProblem("El mismo día aparece más de una vez en la importación.");
            var seenExercises = new HashSet<Guid>();
            foreach (var item in source.Exercises)
            {
                if (item is null || !IsName(item.Name))
                    throw new ApplicationProblem("Cada ejercicio necesita un nombre legible.");
                if (item.SupersetGroup?.Trim().Length > 64)
                    throw new ApplicationProblem("La etiqueta de superserie admite hasta 64 caracteres.");
                var exercise = item.Id.HasValue ? day.Exercises.SingleOrDefault(e => e.Id == item.Id) : Unique(day.Exercises
                        .Where(e => MatchName(e.Name) == MatchName(item.Name)), "un ejercicio de ese día");
                if (item.Id.HasValue && exercise is null)
                    throw new ApplicationProblem("El ejercicio elegido no pertenece a ese día.");
                var added = exercise is null;
                exercise ??= new Exercise
                {
                    Id = ImportId("exercise/" + day.Id + "/" + MatchName(item.Name)),
                    Name = item.Name!.Trim(),
                    Sets = item.Sets ?? 0,
                    Reps = item.Reps ?? 0,
                    RepsMax = item.RepsMax,
                    Position = day.Exercises.Count == 0 ? 0 : day.Exercises.Max(e => e.Position) + 1
                };
                if (!seenExercises.Add(exercise.Id))
                    throw new ApplicationProblem("Un ejercicio aparece repetido en el mismo día.");
                var noteText = item.Notes ?? item.LoadNote;
                var inferred = item.Measurement is null && item.DurationSeconds is null && item.DistanceMeters is null
                    && item.RestSeconds is null ? ExerciseMeasures.FromNote(noteText, item.Reps, item.RepsMax) : null;
                if (inferred?.Sets is int inferredSets && item.Sets.HasValue && inferredSets != item.Sets)
                    throw new ApplicationProblem("Las pasadas de " + exercise.Name + " no coinciden con las indicadas en sus notas.");
                var kind = item.Measurement is not null ? ExerciseMeasures.Kind(item.Measurement) : inferred?.Measurement ?? (item.RestSeconds.HasValue ? "intervals" : item.DurationSeconds.HasValue ? "time" : item.DistanceMeters.HasValue ? "distance" : exercise.Measurement);
                var switching = kind != exercise.Measurement;
                var target = ExerciseInputNormalizer.Normalize(new ExerciseInput(item.Name!, item.Sets ?? inferred?.Sets ?? (added && kind != "reps" ? 1 : exercise.Sets), item.Reps ?? exercise.Reps, null, item.Reps.HasValue || item.RepsMax.HasValue ? item.RepsMax : exercise.RepsMax, Measurement: kind, DurationSeconds: item.DurationSeconds ?? inferred?.DurationSeconds ?? (switching ? null : exercise.DurationSeconds), RestSeconds: item.RestSeconds ?? inferred?.RestSeconds ?? (switching ? null : exercise.RestSeconds), DistanceMeters: item.DistanceMeters ?? inferred?.DistanceMeters ?? (switching ? null : exercise.DistanceMeters)));
                if (!AreExercises([target]))
                    throw new ApplicationProblem(exercise.Name + ": elegí cómo se mide y completá su objetivo. Repeticiones necesita reps; tiempo necesita duración; distancia necesita metros; intervalos necesita trabajo y pausa.");
                var previousTarget = Prescription(exercise);
                var legacyInstruction = inferred is not null && exercise.Measurement == "reps" && exercise.Reps == 1
                    && string.Equals(exercise.LoadNote?.Trim(), noteText?.Trim(), StringComparison.Ordinal);
                if (added || record.ReplaceExisting || legacyInstruction)
                {
                    exercise.Name = item.Name!.Trim();
                    exercise.Sets = target.Sets;
                    exercise.Reps = target.Reps;
                    exercise.RepsMax = target.RepsMax == target.Reps ? null : target.RepsMax;
                    exercise.Measurement = target.Measurement!;
                    exercise.DurationSeconds = target.DurationSeconds;
                    exercise.RestSeconds = target.RestSeconds;
                    exercise.DistanceMeters = target.DistanceMeters;
                    exercise.SupersetGroup = string.IsNullOrWhiteSpace(item.SupersetGroup) ? exercise.SupersetGroup : item.SupersetGroup.Trim();
                    if (added)
                    {
                        day.Exercises.Add(exercise);
                        changes.Add(new("add", day.Name + " · " + exercise.Name, null, Prescription(exercise)));
                    }
                    else if (previousTarget != Prescription(exercise))
                        changes.Add(new("update", day.Name + " · " + exercise.Name, previousTarget, Prescription(exercise)));
                }
                else
                {
                    var proposed = new Exercise
                    {
                        Name = exercise.Name,
                        Sets = target.Sets,
                        Reps = target.Reps,
                        RepsMax = target.RepsMax,
                        Measurement = target.Measurement!,
                        DurationSeconds = target.DurationSeconds,
                        RestSeconds = target.RestSeconds,
                        DistanceMeters = target.DistanceMeters
                    };
                    if (previousTarget != Prescription(proposed))
                        changes.Add(new("keep", day.Name + " · " + exercise.Name, previousTarget, "Se conserva tu configuración"));
                }

                if (item.Notes is not null || item.LoadNote is not null)
                {
                    var note = string.Join(" · ", new[] { item.Notes?.Trim(), item.LoadNote?.Trim() }
                            .Where(value => !string.IsNullOrWhiteSpace(value)).Distinct());
                    if (note.Length > 120)
                        throw new ApplicationProblem("Las notas de " + exercise.Name + " admiten hasta 120 caracteres.");
                    var nextNote = note.Length == 0 ? null : note;
                    if (exercise.LoadNote != nextNote)
                    {
                        var update = added || string.IsNullOrWhiteSpace(exercise.LoadNote) || record.ReplaceExisting;
                        changes.Add(new(update ? (exercise.LoadNote is null ? "add" : "update") : "keep", day.Name + " · " + exercise.Name + " · notas", exercise.LoadNote, update ? nextNote : "Se conserva tu nota"));
                        if (update)
                            exercise.LoadNote = nextNote;
                    }
                }

                if (item.History?.Count > 100 || item.History?.Select(h => h.Day).Distinct().Count() != item.History?.Count)
                    throw new ApplicationProblem("Cada ejercicio admite hasta 100 fechas de cargas, sin fechas repetidas.");
                foreach (var point in item.History ?? [])
                {
                    if (++pointCount > 1000)
                        throw new ApplicationProblem("Importá hasta 1000 cargas históricas por rutina.");
                    var merged = await MergeLoad(day, exercise, point, record.ReplaceExisting, true, ct);
                    beforeLoads.Add(merged.Before);
                    afterLoads.Add(merged.After);
                    if (merged.Change is not null)
                        changes.Add(merged.Change);
                }
            }
            var invalidSuperset = day.Exercises.Where(e => !string.IsNullOrWhiteSpace(e.SupersetGroup))
                .GroupBy(e => e.SupersetGroup!, StringComparer.OrdinalIgnoreCase)
                .FirstOrDefault(group => group.Count() != 2 || group.Select(e => e.Sets).Distinct().Count() != 1);
            if (invalidSuperset is not null)
                throw new ApplicationProblem("La superserie «" + invalidSuperset.Key + "» necesita exactamente dos ejercicios con la misma cantidad de series.");
        }

        if (plan.Days.Count > 50 || plan.Days.Any(d => d.Exercises.Count > 50))
            throw new ApplicationProblem("La rutina completa admite hasta 50 días y 50 ejercicios por día.");
        var scheduled = plan.Days.Where(d => d.Weekday.HasValue).Select(d => d.Weekday).ToArray();
        if (scheduled.Distinct().Count() != scheduled.Length)
            throw new ApplicationProblem("La rutina tiene días de semana repetidos.");
        var before = beforePlan is null ? null : (object)new
        {
            plan = beforePlan,
            loads = beforeLoads
        };
        var after = new
        {
            plan = PlanShape(plan),
            loads = afterLoads
        };
        return Imported(index, record, before, after, new
        {
            plan.Id,
            plan.Name,
            plan.Objective,
            plan.IsActive,
            days = ((JsonElement)JsonSerializer.SerializeToElement(PlanShape(plan), Json)).GetProperty("days"),
            changes,
            loads = afterLoads
        }, plan.Id, existed ? "Se completará tu rutina. Ningún día o ejercicio omitido se elimina." : "Se creará la rutina con sus días, ejercicios y cargas históricas.");
    }
}

