using System.Globalization;
using System.Text.Json;

namespace Ritmo.Application.Notifications;

public static class AutomaticReportBuilder
{
    public static string RoutineFingerprint(NotificationSnapshot snapshot) => NotificationUseCases.Hash(JsonSerializer.Serialize(
        snapshot.Plans.OrderBy(p => p.Id).Select(p => new
        {
            p.Id,
            p.Name,
            p.Objective,
            days = p.Days.OrderBy(d => d.Position).ThenBy(d => d.Id).Select(d => new
            {
                d.Id,
                d.Name,
                d.Weekday,
                d.Position,
                exercises = d.Exercises.OrderBy(e => e.Position).ThenBy(e => e.Id).Select(e => new
                {
                    e.Id,
                    e.Name,
                    e.Position,
                    e.Sets,
                    e.Reps,
                    e.RepsMax,
                    e.Measurement,
                    e.DurationSeconds,
                    e.RestSeconds,
                    e.DistanceMeters,
                    e.LoadKg,
                    e.LoadPlates,
                    e.LoadNote,
                    e.SupersetGroup
                })
            })
        }), NotificationUseCases.Json));

    public sealed record LoadPoint(DateOnly Day, string Key, string Label, string Unit, decimal Value);
    public sealed record WeeklyMetric(string Label, decimal? Value, string Unit, int RegisteredDays, decimal? PreviousValue);

    public static List<LoadPoint> Loads(NotificationSnapshot snapshot)
    {
        var points = new List<LoadPoint>();
        foreach (var workout in snapshot.Workouts.Where(w => w.CardioActivity is null))
            foreach (var exercise in workout.Exercises)
            {
                var key = exercise.RoutineExerciseId?.ToString() ?? $"free:{exercise.Name.Trim().ToUpperInvariant()}";
                if (exercise.CompletedSets.Count > 0)
                {
                    foreach (var set in exercise.CompletedSets.Where(s => s.Reps > 0 || s.DurationSeconds > 0 || s.DistanceMeters > 0))
                    {
                        Add(set.LoadKg, "kg");
                        Add(set.LoadPlates, "placas");
                    }
                }
                else
                {
                    Add(exercise.LoadKg, "kg");
                    Add(exercise.LoadPlates, "placas");
                }
                void Add(decimal? value, string unit)
                {
                    if (value is not null)
                        points.Add(new(workout.Day, $"{key}:{unit}", exercise.Name, unit, value.Value));
                }
            }
        foreach (var load in snapshot.Loads)
        {
            if (load.LoadKg is not null)
                points.Add(new(load.Day, $"{load.RoutineExerciseId}:kg", load.ExerciseName, "kg", load.LoadKg.Value));
            if (load.LoadPlates is not null)
                points.Add(new(load.Day, $"{load.RoutineExerciseId}:placas", load.ExerciseName, "placas", load.LoadPlates.Value));
        }
        return points.GroupBy(p => (p.Key, p.Day)).Select(g => g.MaxBy(p => p.Value)!).ToList();
    }

    public static Dictionary<string, MetricSeries> Series(NotificationSnapshot snapshot, DateOnly through)
    {
        var from = through.AddDays(-89);
        var result = new Dictionary<string, MetricSeries>();
        void Add(string key, string label, string unit, IEnumerable<(DateOnly Day, double? Value)> values)
        {
            var points = values.Where(p => p.Day >= from && p.Day <= through && p.Value is not null && double.IsFinite(p.Value.Value))
                .GroupBy(p => p.Day).ToDictionary(g => g.Key, g => g.Last().Value!.Value);
            result[key] = new(key, label, unit, points);
        }
        var wellness = new (string Key, string Label, string Unit, Func<WellnessEntry, double?> Get)[]
        {
            ("sleepHours", "Horas de sueño", "h", w => (double?)w.SleepHours), ("sleepQuality", "Calidad de sueño", "/7", w => w.SleepQuality),
            ("energy", "Energía", "/7", w => w.Energy), ("mood", "Ánimo", "/7", w => w.Mood),
            ("stress", "Estrés", "/7", w => w.Stress), ("recovery", "Recuperación", "/7", w => w.Recovery),
            ("fatigue", "Fatiga", "/7", w => w.Fatigue), ("soreness", "Dolor muscular", "/7", w => w.Soreness),
            ("motivation", "Motivación", "/7", w => w.Motivation),
            ("borg", "Esfuerzo percibido Borg CR10", "/10", w => (double?)w.BorgCr10)
        };
        foreach (var item in wellness)
            Add(item.Key, item.Label, item.Unit, snapshot.Wellness.Select(w => (w.Day, item.Get(w))));
        Add("weight", "Peso corporal", "kg", snapshot.Weights.Select(w => (w.Day, (double?)w.WeightKg)));
        Add("water", "Agua registrada", "ml", snapshot.Water.Select(w => (w.Day, (double?)w.TotalMl)));
        Add("steps", "Pasos registrados", "pasos", snapshot.Steps.Select(w => (w.Day, (double?)w.TotalSteps)));
        Add("training", "Minutos registrados de entrenamiento", "min", snapshot.Workouts.GroupBy(w => w.Day).Select(g => (g.Key, (double?)g.Sum(w => w.Minutes))));
        Add("strengthMinutes", "Minutos de fuerza registrados", "min", snapshot.Workouts.Where(w => w.CardioActivity == null).GroupBy(w => w.Day).Select(g => (g.Key, (double?)g.Sum(w => w.Minutes))));
        Add("cardioMinutes", "Minutos de cardio registrados", "min", snapshot.Workouts.Where(w => w.CardioActivity != null).GroupBy(w => w.Day).Select(g => (g.Key, (double?)g.Sum(w => w.Minutes))));
        Add("reportedCalories", "Calorías de actividad informadas por el equipo", "kcal", snapshot.Workouts.Where(w => w.ReportedCalories != null).GroupBy(w => w.Day).Select(g => (g.Key, (double?)g.Sum(w => w.ReportedCalories!.Value))));
        Add("reportedMet", "MET promedio informado por el equipo", "MET", snapshot.Workouts.Where(w => w.AverageMet != null).GroupBy(w => w.Day).Select(g => (g.Key, (double?)g.Average(w => w.AverageMet!.Value))));
        Add("completedSets", "Series efectivamente registradas", "series", snapshot.Workouts.Where(w => w.Exercises.Any(e => e.CompletedSets.Count > 0)).GroupBy(w => w.Day)
            .Select(g => (g.Key, (double?)g.Sum(w => w.Exercises.Sum(e => e.CompletedSets.Count)))));
        Add("calories", "Calorías consumidas registradas", "kcal", snapshot.Meals.GroupBy(m => m.Day).Select(g => (g.Key, (double?)g.Sum(m => m.Total.Calories))));
        Add("protein", "Proteína registrada", "g", snapshot.Meals.GroupBy(m => m.Day).Select(g => (g.Key, (double?)g.Sum(m => m.Total.Protein))));
        Add("carbs", "Carbohidratos registrados", "g", snapshot.Meals.GroupBy(m => m.Day).Select(g => (g.Key, (double?)g.Sum(m => m.Total.Carbs))));
        Add("fat", "Grasas registradas", "g", snapshot.Meals.GroupBy(m => m.Day).Select(g => (g.Key, (double?)g.Sum(m => m.Total.Fat))));
        var weights = snapshot.Weights.ToDictionary(w => w.Day, w => w.WeightKg);
        Add("weightChange7d", "Cambio de peso en siete días", "kg", snapshot.Weights.Where(w => weights.ContainsKey(w.Day.AddDays(-7)))
            .Select(w => (w.Day, (double?)(w.WeightKg - weights[w.Day.AddDays(-7)]))));
        foreach (var group in Loads(snapshot).Where(p => p.Day >= from).GroupBy(p => p.Key).OrderByDescending(g => g.Count()).ThenBy(g => g.Key))
            Add("exercise:" + group.Key, group.First().Label, group.First().Unit, group.Select(p => (p.Day, (double?)p.Value)));
        foreach (var group in snapshot.Workouts.Where(w => w.CardioActivity != null).GroupBy(w => w.CardioActivity!))
        {
            var label = Energy.CardioActivities.FirstOrDefault(c => c.Key == group.Key).Value?.Name ?? group.Key;
            Add($"cardio:{group.Key}:distance", $"Distancia registrada · {label}", "km", group.Where(w => w.DistanceKm != null).GroupBy(w => w.Day).Select(g => (g.Key, (double?)g.Sum(w => w.DistanceKm!.Value))));
            Add($"cardio:{group.Key}:pace", $"Ritmo informado · {label}", "s/km", group.Where(w => w.AveragePaceSecondsPerKm != null).GroupBy(w => w.Day).Select(g => (g.Key, (double?)g.Average(w => w.AveragePaceSecondsPerKm!.Value))));
            Add($"cardio:{group.Key}:maxSpeed", $"Velocidad máxima informada · {label}", "km/h", group.Where(w => w.MaxSpeedKph != null).GroupBy(w => w.Day).Select(g => (g.Key, (double?)g.Max(w => w.MaxSpeedKph!.Value))));
        }
        foreach (var (key, label) in new[] { ("steps", "Promedio de pasos en siete días completos"), ("calories", "Promedio de calorías registradas en siete días completos") })
        {
            var points = result[key].Points;
            Add(key + "7d", label, result[key].Unit, points.Keys.Where(d => Enumerable.Range(0, 7).All(offset => points.ContainsKey(d.AddDays(-offset))))
                .Select(d => (d, (double?)Enumerable.Range(0, 7).Average(offset => points[d.AddDays(-offset)]))));
        }
        return result;
    }

    public static AutomaticReport? Weekly(Guid user, NotificationSnapshot snapshot, DateOnly through, DateTimeOffset now)
    {
        var from = through.AddDays(-6);
        var previous = from.AddDays(-7);
        var workouts = snapshot.Workouts.Where(w => w.Day >= from && w.Day <= through).ToList();
        var meals = snapshot.Meals.Where(m => m.Day >= from && m.Day <= through).ToList();
        var weights = snapshot.Weights.Where(w => w.Day >= from && w.Day <= through).OrderBy(w => w.Day).ToList();
        var wellness = snapshot.Wellness.Where(w => w.Day >= from && w.Day <= through).ToList();
        var water = snapshot.Water.Where(w => w.Day >= from && w.Day <= through).ToList();
        if (workouts.Count == 0 && meals.Count == 0 && weights.Count == 0 && wellness.Count == 0 && water.Count == 0)
            return null;
        var oldWorkouts = snapshot.Workouts.Where(w => w.Day >= previous && w.Day < from).ToList();
        var oldMeals = snapshot.Meals.Where(m => m.Day >= previous && m.Day < from).ToList();
        var days = meals.Select(m => m.Day).Distinct().Count();
        var oldDays = oldMeals.Select(m => m.Day).Distinct().Count();
        var oldWeights = snapshot.Weights.Where(w => w.Day >= previous && w.Day < from).OrderBy(w => w.Day).ToList();
        decimal? WeightChange(List<BodyWeight> entries) => entries.Count >= 2 ? entries[^1].WeightKg - entries[0].WeightKg : null;
        WeeklyMetric WellnessMetric(string label, string unit, Func<WellnessEntry, decimal?> value)
        {
            var current = wellness.Select(value).Where(v => v.HasValue).Select(v => v!.Value).ToArray();
            var earlier = snapshot.Wellness.Where(w => w.Day >= previous && w.Day < from).Select(value).Where(v => v.HasValue).Select(v => v!.Value).ToArray();
            return new(label, current.Length == 0 ? null : Math.Round(current.Average(), 1), unit, current.Length,
                earlier.Length == 0 ? null : Math.Round(earlier.Average(), 1));
        }
        var oldWater = snapshot.Water.Where(w => w.Day >= previous && w.Day < from).ToList();
        var metrics = new WeeklyMetric[]
        {
            new("Sesiones registradas", workouts.Count, "sesiones", workouts.Select(w => w.Day).Distinct().Count(), oldWorkouts.Count),
            new("Tiempo de entrenamiento", workouts.Sum(w => w.Minutes), "min", workouts.Select(w => w.Day).Distinct().Count(), oldWorkouts.Sum(w => w.Minutes)),
            new("Calorías registradas por día con comidas", days > 0 ? Math.Round(meals.Sum(m => m.Total.Calories) / (decimal)days) : null, "kcal/día", days,
                oldDays > 0 ? Math.Round(oldMeals.Sum(m => m.Total.Calories) / (decimal)oldDays) : null),
            new("Proteína por día con comidas", days > 0 ? Math.Round(meals.Sum(m => m.Total.Protein) / days, 1) : null, "g/día", days,
                oldDays > 0 ? Math.Round(oldMeals.Sum(m => m.Total.Protein) / oldDays, 1) : null),
            new("Cambio entre pesajes de la semana", WeightChange(weights), "kg", weights.Count, WeightChange(oldWeights)),
            WellnessMetric("Horas de sueño registradas", "h/día", w => w.SleepHours),
            WellnessMetric("Energía registrada", "/7", w => w.Energy),
            new("Agua por día con registro", water.Count == 0 ? null : Math.Round(water.Average(w => (decimal)w.TotalMl)), "ml/día", water.Count,
                oldWater.Count == 0 ? null : Math.Round(oldWater.Average(w => (decimal)w.TotalMl)))
        };
        return new()
        {
            UserId = user,
            Kind = "weekly",
            ReportKey = $"weekly:{from:yyyy-MM-dd}",
            From = from,
            Through = through,
            CreatedAt = now,
            Title = "Tu semana en Ritmo",
            Summary = $"{workouts.Count} {(workouts.Count == 1 ? "sesión registrada" : "sesiones registradas")} · {days} {(days == 1 ? "día" : "días")} con comidas · {weights.Count} {(weights.Count == 1 ? "pesaje" : "pesajes")} · {wellness.Count} check-ins.",
            Evidence = JsonSerializer.Serialize(new
            {
                metrics,
                previousFrom = previous,
                previousThrough = from.AddDays(-1),
                note = "Los días sin registro no se consideran consumo cero. Un registro no garantiza que el día esté completo. Los cambios de peso requieren al menos dos pesajes dentro de cada semana."
            }, NotificationUseCases.Json)
        };
    }

    public static AutomaticReport Pattern(Guid user, PatternFinding finding, DateOnly through, DateTimeOffset now)
    {
        var keys = finding.Key.Split('|');
        var direction = finding.Rho > 0 ? "tienden a subir juntos" : "tienden a moverse en sentidos opuestos";
        return new()
        {
            UserId = user,
            Kind = "pattern",
            ReportKey = $"pattern:v2:{NotificationUseCases.Hash(PatternComparisons.PairIdentity(keys[0], keys[1]))}:{through:yyyy-MM-dd}",
            From = finding.Evidence[0].Day,
            Through = through,
            CreatedAt = now,
            Title = "Un patrón para explorar",
            Summary = $"{finding.First} y {finding.Second} {direction}, en {finding.Samples} pares de registros{(finding.LagDays > 0 ? $" separados por {finding.LagDays} día(s)" : " del mismo día")}. Es una asociación, no una causa.",
            Evidence = JsonSerializer.Serialize(new
            {
                finding,
                method = "Spearman con empates, permutaciones por bloques de dos registros, corrección Benjamini–Hochberg, consistencia en dos mitades y filtro de tendencias compartidas en el tiempo.",
                note = "Análisis exploratorio de registros personales: no demuestra causalidad ni reemplaza una evaluación profesional. Las tendencias, el registro selectivo y otros factores pueden explicar una asociación. No se rellenan días sin datos ni se mezclan kg con placas."
            }, NotificationUseCases.Json)
        };
    }

    public static AutomaticReport Observation(Guid user, DataObservation observation, DateOnly through, DateTimeOffset now)
    {
        var week = through.AddDays(1).AddDays(-((int)through.AddDays(1).DayOfWeek + 6) % 7);
        var keys = observation.Key.Split('|');
        string Number(double value) => value.ToString("0.#", CultureInfo.GetCultureInfo("es-UY"));
        var summary = $"En los días con más {observation.First.ToLowerInvariant()}, el promedio de {observation.Second.ToLowerInvariant()} fue {Number(observation.Higher.SecondAverage)} {observation.SecondUnit}; con menos {observation.First.ToLowerInvariant()}, {Number(observation.Lower.SecondAverage)} {observation.SecondUnit}. Comparación de {observation.Samples} pares, no un patrón confirmado.";
        return new()
        {
            UserId = user,
            Kind = "observation",
            ReportKey = $"observation:v2:{NotificationUseCases.Hash(PatternComparisons.PairIdentity(keys[0], keys[1]))}:{week:yyyy-MM-dd}",
            From = observation.Evidence[0].Day,
            Through = through,
            CreatedAt = now,
            Title = "Una primera observación de tus registros",
            Summary = summary.Length > 600 ? summary[..597] + "…" : summary,
            Evidence = JsonSerializer.Serialize(new
            {
                observation,
                method = "Comparación descriptiva: dos grupos de al menos tres registros, separados por el valor observado de la primera medida. Las comparaciones se eligen por tema y cobertura, no por el efecto más grande.",
                note = "Primeras observaciones, no evidencia de un patrón estable ni de causalidad. Solo se usan fechas con ambas medidas; un día con comidas registradas puede estar incompleto. Los grupos pueden diferir por rutina, día de la semana u otros factores."
            }, NotificationUseCases.Json)
        };
    }
}
