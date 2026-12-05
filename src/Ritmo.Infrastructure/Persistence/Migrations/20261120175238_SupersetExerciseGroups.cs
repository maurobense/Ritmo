using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class SupersetExerciseGroups : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SupersetGroup",
                table: "WorkoutExercises",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SupersetGroup",
                table: "RoutineExercises",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.Sql("""
                CREATE TABLE #RoutineSupersets (ParentId uniqueidentifier NOT NULL, FirstId uniqueidentifier NOT NULL, SecondId uniqueidentifier NOT NULL, GroupName nvarchar(64) NOT NULL);
                INSERT INTO #RoutineSupersets
                SELECT a.RoutineId, a.Id, b.Id, N'legacy-' + CONVERT(nvarchar(36), a.Id)
                FROM RoutineExercises a
                JOIN RoutineExercises b ON b.RoutineId = a.RoutineId AND a.Id < b.Id
                WHERE (LOWER(COALESCE(a.LoadNote, N'')) LIKE N'%superserie%' AND CHARINDEX(LOWER(b.Name), LOWER(a.LoadNote)) > 0)
                   OR (LOWER(COALESCE(b.LoadNote, N'')) LIKE N'%superserie%' AND CHARINDEX(LOWER(a.Name), LOWER(b.LoadNote)) > 0);
                UPDATE exercise SET SupersetGroup = pair.GroupName
                FROM RoutineExercises exercise
                JOIN #RoutineSupersets pair ON pair.ParentId = exercise.RoutineId AND exercise.Id IN (pair.FirstId, pair.SecondId);
                DROP TABLE #RoutineSupersets;

                CREATE TABLE #WorkoutSupersets (ParentId uniqueidentifier NOT NULL, FirstId uniqueidentifier NOT NULL, SecondId uniqueidentifier NOT NULL, GroupName nvarchar(64) NOT NULL);
                INSERT INTO #WorkoutSupersets
                SELECT a.WorkoutId, a.Id, b.Id, N'legacy-' + CONVERT(nvarchar(36), a.Id)
                FROM WorkoutExercises a
                JOIN WorkoutExercises b ON b.WorkoutId = a.WorkoutId AND a.Id < b.Id
                WHERE (LOWER(COALESCE(a.LoadNote, N'')) LIKE N'%superserie%' AND CHARINDEX(LOWER(b.Name), LOWER(a.LoadNote)) > 0)
                   OR (LOWER(COALESCE(b.LoadNote, N'')) LIKE N'%superserie%' AND CHARINDEX(LOWER(a.Name), LOWER(b.LoadNote)) > 0);
                UPDATE exercise SET SupersetGroup = pair.GroupName
                FROM WorkoutExercises exercise
                JOIN #WorkoutSupersets pair ON pair.ParentId = exercise.WorkoutId AND exercise.Id IN (pair.FirstId, pair.SecondId);
                DROP TABLE #WorkoutSupersets;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SupersetGroup",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "SupersetGroup",
                table: "RoutineExercises");
        }
    }
}
