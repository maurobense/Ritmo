namespace Ritmo;

public sealed record NotificationCategory(string Id, string Label, string Group, string Description,
    bool Available = true, bool DefaultEnabled = false, string DefaultTimes = "09:00", int DefaultDays = 127)
{
    public bool Scheduled => Id is not ("records" or "routines" or "milestones" or "measurements" or "system" or "coaching");
}

public static class NotificationRules
{
    public static readonly NotificationCategory[] Categories =
    [
        new("training", "Tu entrenamiento", "Entrenamiento", "Rutina del día, si todavía no registraste una sesión.", DefaultTimes: "18:00", DefaultDays: 62),
        new("inactivity", "Volver al movimiento", "Entrenamiento", "Un aviso semanal después de siete días sin sesiones.", DefaultDays: 2),
        new("records", "Nuevas mejores cargas", "Entrenamiento", "Una carga registrada supera las anteriores del mismo ejercicio y unidad.", DefaultEnabled: true),
        new("routines", "Cambios en tu rutina", "Entrenamiento", "Cuando cambia tu rutina activa.", DefaultEnabled: true),
        new("breakfast", "Desayuno", "Nutrición", "Si falta un registro de desayuno.", DefaultTimes: "09:00"),
        new("lunch", "Almuerzo", "Nutrición", "Si falta un registro de almuerzo.", DefaultTimes: "13:30"),
        new("snack", "Merienda", "Nutrición", "Si falta un registro de merienda.", DefaultTimes: "17:00"),
        new("dinner", "Cena", "Nutrición", "Si falta un registro de cena.", DefaultTimes: "21:00"),
        new("foodlog", "Tu diario de comidas", "Nutrición", "Si hoy todavía no registraste comidas.", DefaultTimes: "20:00"),
        new("protein", "Proteínas del día", "Nutrición", "Diferencia con tu objetivo, cuando hay comidas registradas.", DefaultTimes: "19:00"),
        new("calories", "Balance del día", "Nutrición", "Un resumen de lo registrado frente a tu meta base.", DefaultTimes: "20:30"),
        new("weight", "Registrar tu peso", "Progreso", "Si pasaron siete días desde tu último pesaje.", DefaultDays: 2),
        new("measurements", "Medidas corporales", "Progreso", "Disponible cuando Ritmo permita registrar estas medidas.", false),
        new("milestones", "Hitos de peso", "Progreso", "Cambios registrados acordes al objetivo configurado.", DefaultEnabled: true),
        new("water", "Un momento para el agua", "Bienestar", "Si no alcanzaste la referencia de hidratación del día.", DefaultTimes: "11:00,16:00,19:00"),
        new("wellness", "Tu check-in", "Bienestar", "Si hoy todavía no registraste cómo te sentís.", DefaultTimes: "20:00"),
        new("sleep", "Tu descanso", "Bienestar", "Si falta el registro de horas de sueño.", DefaultTimes: "09:00"),
        new("weekly", "Tu semana en Ritmo", "Reportes", "Entrenamiento, nutrición y peso de la semana anterior.", DefaultEnabled: true, DefaultDays: 2),
        new("patterns", "Patrones en tus datos", "Reportes", "Asociaciones repetidas con suficiente información, sin atribuir causas.", DefaultEnabled: true, DefaultTimes: "09:30", DefaultDays: 2),
        new("system", "Novedades de Ritmo", "Sistema", "Preparado para comunicaciones verificadas desde el servidor.", false),
        new("coaching", "Tu gimnasio o entrenador", "Sistema", "Preparado para cuando existan organizaciones y entrenadores.", false)
    ];

    public static NotificationPreference Default(Guid user, NotificationCategory category) => new()
    {
        UserId = user,
        Category = category.Id,
        Enabled = category.DefaultEnabled,
        Times = category.DefaultTimes,
        Days = category.DefaultDays
    };

    public static bool ValidTime(string? value) => value is { Length: 5 }
        && TimeOnly.TryParseExact(value, "HH:mm", System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.None, out _);

    public static bool Quiet(NotificationSettings settings, DateTimeOffset utc)
    {
        var time = TimeOnly.FromDateTime(Local(settings, utc).DateTime);
        var from = TimeOnly.ParseExact(settings.QuietStart, "HH:mm");
        var to = TimeOnly.ParseExact(settings.QuietEnd, "HH:mm");
        return from != to && (from < to ? time >= from && time < to : time >= from || time < to);
    }

    public static DateTimeOffset Local(NotificationSettings settings, DateTimeOffset utc) =>
        TimeZoneInfo.ConvertTime(utc, TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZone));

    public static IEnumerable<string> DueSlots(NotificationPreference preference, NotificationSettings settings, DateTimeOffset utc)
    {
        var local = Local(settings, utc);
        if (!preference.Enabled)
            yield break;
        if (preference.Category is "weekly" or "patterns")
        {
            // Catch up within this week when a server restarts after the selected reporting day.
            var sinceMonday = ((int)local.DayOfWeek + 6) % 7;
            for (var ago = 0; ago <= sinceMonday; ago++)
            {
                var scheduled = local.AddDays(-ago);
                if ((preference.Days & (1 << (int)scheduled.DayOfWeek)) == 0)
                    continue;
                foreach (var slot in preference.Times.Split(','))
                    if (ago > 0 || TimeOnly.FromDateTime(local.DateTime) >= TimeOnly.ParseExact(slot, "HH:mm"))
                    {
                        yield return slot;
                        yield break;
                    }
            }
            yield break;
        }
        if ((preference.Days & (1 << (int)local.DayOfWeek)) == 0)
            yield break;
        var minute = local.Hour * 60 + local.Minute;
        foreach (var slot in preference.Times.Split(','))
        {
            var time = TimeOnly.ParseExact(slot, "HH:mm");
            var elapsed = minute - time.Hour * 60 - time.Minute;
            // Reminders expire after two hours; reports can catch up during their scheduled day.
            if (elapsed >= 0 && (elapsed < 120 || preference.Category is "weekly" or "patterns"))
                yield return slot;
        }
    }

    public static (DateTimeOffset From, DateTimeOffset Until) DayRange(NotificationSettings settings, DateTimeOffset utc)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZone);
        var day = Local(settings, utc).Date;
        DateTimeOffset Convert(DateTime value)
        {
            value = DateTime.SpecifyKind(value, DateTimeKind.Unspecified);
            while (zone.IsInvalidTime(value))
                value = value.AddMinutes(30);
            if (zone.IsAmbiguousTime(value))
                return new DateTimeOffset(value, zone.GetAmbiguousTimeOffsets(value).Max()).ToUniversalTime();
            return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(value, zone));
        }
        return (Convert(day), Convert(day.AddDays(1)));
    }
}
