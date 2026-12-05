using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class ExerciseRepRangesAndLoadUnits : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "LoadNote",
                table: "WorkoutExercises",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "LoadPlates",
                table: "WorkoutExercises",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RepsMax",
                table: "WorkoutExercises",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LoadNote",
                table: "RoutineExercises",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "LoadPlates",
                table: "RoutineExercises",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RepsMax",
                table: "RoutineExercises",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LoadNote",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "LoadPlates",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "RepsMax",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "LoadNote",
                table: "RoutineExercises");

            migrationBuilder.DropColumn(
                name: "LoadPlates",
                table: "RoutineExercises");

            migrationBuilder.DropColumn(
                name: "RepsMax",
                table: "RoutineExercises");
        }
    }
}
