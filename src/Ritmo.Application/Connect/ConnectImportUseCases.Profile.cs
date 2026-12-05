using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Ritmo.Application.Connect;

public sealed partial class ConnectImportUseCases
{
    private async Task<Staged> ImportProfile(
        int index,
        ConnectRecord record,
        CancellationToken ct)
    {
        var input = Parse<ProfileInput>(record.Data);
        if (input.HeightCm is < 50 or > 275)
            throw new ApplicationProblem("Ingresá la altura en centímetros.");
        var profile = await session.Connect.FindProfileForUpdateAsync(ct);
        var before = profile is null ? null : (object)new
        {
            profile.HeightCm
        };
        if (profile is null)
        {
            profile = new PersonalProfile
            {
                UserId = session.CurrentUserId,
                HeightCm = input.HeightCm
            };
            session.Add(profile);
        }
        else if (record.ReplaceExisting)
            profile.HeightCm = input.HeightCm;
        var after = new
        {
            profile.HeightCm
        };
        return Imported(index, record, before, after, after, null, "Se actualizará la altura de tu perfil.");
    }

    private async Task<Staged> ImportGoal(
        int index,
        ConnectRecord record,
        CancellationToken ct)
    {
        var input = Parse<GoalInput>(record.Data);
        var previous = await session.Connect.FindGoalForImportAsync(record, ct);
        var before = previous is null ? null : GoalShape(previous);
        var result = await goals.StageGoal(record.Day, input, ct);
        if (!result.IsSuccess || result.Value is not Goal goal)
            throw new ApplicationProblem(result.Error?.Detail ?? "Revisá el objetivo.");
        var after = GoalShape(goal);
        if (before is not null && Fingerprint("goal", record.Day, before) != Fingerprint("goal", record.Day, after)
            && !record.ReplaceExisting)
            throw new ApplicationProblem("Ya hay un objetivo para esa fecha. Marcá actualizar para modificarlo.");
        return Imported(index, record, before, after, after, null, "Se guardará el objetivo para la fecha elegida.");
    }

    private static object GoalShape(Goal goal)
    {
        return new
        {
            goal.Mode,
            goal.MaintenanceCalories,
            goal.Adjustment,
            goal.ExerciseCredit,
            goal.StepCredit,
            goal.WeightKg,
            goal.Protein,
            goal.Carbs,
            goal.Fat,
            goal.WeeklyWeightChangeKg,
            goal.BaseCalories
        }
        ;
    }
}

