using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class ExerciseMeasurements : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "DistanceMeters",
                table: "WorkoutSets",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DurationSeconds",
                table: "WorkoutSets",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RestSeconds",
                table: "WorkoutSets",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "DistanceMeters",
                table: "WorkoutExercises",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DurationSeconds",
                table: "WorkoutExercises",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Measurement",
                table: "WorkoutExercises",
                type: "nvarchar(12)",
                maxLength: 12,
                nullable: false,
                defaultValue: "reps");

            migrationBuilder.AddColumn<int>(
                name: "RestSeconds",
                table: "WorkoutExercises",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "DistanceMeters",
                table: "RoutineExercises",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DurationSeconds",
                table: "RoutineExercises",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Measurement",
                table: "RoutineExercises",
                type: "nvarchar(12)",
                maxLength: 12,
                nullable: false,
                defaultValue: "reps");

            migrationBuilder.AddColumn<int>(
                name: "RestSeconds",
                table: "RoutineExercises",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DistanceMeters",
                table: "WorkoutSets");

            migrationBuilder.DropColumn(
                name: "DurationSeconds",
                table: "WorkoutSets");

            migrationBuilder.DropColumn(
                name: "RestSeconds",
                table: "WorkoutSets");

            migrationBuilder.DropColumn(
                name: "DistanceMeters",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "DurationSeconds",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "Measurement",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "RestSeconds",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "DistanceMeters",
                table: "RoutineExercises");

            migrationBuilder.DropColumn(
                name: "DurationSeconds",
                table: "RoutineExercises");

            migrationBuilder.DropColumn(
                name: "Measurement",
                table: "RoutineExercises");

            migrationBuilder.DropColumn(
                name: "RestSeconds",
                table: "RoutineExercises");
        }
    }
}
