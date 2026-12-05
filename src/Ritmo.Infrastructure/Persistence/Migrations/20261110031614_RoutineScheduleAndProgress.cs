using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class RoutineScheduleAndProgress : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "RecordedAt",
                table: "Workouts",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RoutineId",
                table: "Workouts",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RoutineExerciseId",
                table: "WorkoutExercises",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Weekday",
                table: "Routines",
                type: "int",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "BodyWeights",
                columns: table => new
                {
                    Day = table.Column<DateOnly>(type: "date", nullable: false),
                    WeightKg = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BodyWeights", x => x.Day);
                });

            migrationBuilder.CreateTable(
                name: "SheetLoads",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Day = table.Column<DateOnly>(type: "date", nullable: false),
                    RoutineId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RoutineExerciseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RoutineName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    ExerciseName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    LoadKg = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: true),
                    LoadPlates = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: true),
                    LoadNote = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SheetLoads", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Routines_Weekday",
                table: "Routines",
                column: "Weekday",
                unique: true,
                filter: "[Weekday] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_SheetLoads_RoutineId_RoutineExerciseId_Day",
                table: "SheetLoads",
                columns: new[] { "RoutineId", "RoutineExerciseId", "Day" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BodyWeights");

            migrationBuilder.DropTable(
                name: "SheetLoads");

            migrationBuilder.DropIndex(
                name: "IX_Routines_Weekday",
                table: "Routines");

            migrationBuilder.DropColumn(
                name: "RecordedAt",
                table: "Workouts");

            migrationBuilder.DropColumn(
                name: "RoutineId",
                table: "Workouts");

            migrationBuilder.DropColumn(
                name: "RoutineExerciseId",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "Weekday",
                table: "Routines");
        }
    }
}
