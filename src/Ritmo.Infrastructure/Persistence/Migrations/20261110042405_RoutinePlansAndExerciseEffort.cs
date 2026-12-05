using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class RoutinePlansAndExerciseEffort : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Routines_Weekday",
                table: "Routines");

            migrationBuilder.AlterColumn<string>(
                name: "Effort",
                table: "Workouts",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(120)",
                oldMaxLength: 120);

            migrationBuilder.AddColumn<string>(
                name: "Effort",
                table: "WorkoutExercises",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Position",
                table: "Routines",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<Guid>(
                name: "RoutinePlanId",
                table: "Routines",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "RoutinePlans",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RoutinePlans", x => x.Id);
                });

            migrationBuilder.Sql("""
                IF EXISTS (SELECT 1 FROM Routines WHERE Weekday IS NOT NULL)
                BEGIN
                    DECLARE @weeklyPlan uniqueidentifier = NEWID();
                    INSERT INTO RoutinePlans (Id, Name, IsActive) VALUES (@weeklyPlan, N'Rutina semanal', 1);
                    UPDATE Routines SET RoutinePlanId = @weeklyPlan, Position = Weekday - 1 WHERE Weekday IS NOT NULL;
                END;

                INSERT INTO RoutinePlans (Id, Name, IsActive)
                    SELECT Id, Name, 0 FROM Routines WHERE RoutinePlanId IS NULL;
                UPDATE Routines SET RoutinePlanId = Id WHERE RoutinePlanId IS NULL;

                IF NOT EXISTS (SELECT 1 FROM RoutinePlans WHERE IsActive = 1)
                    UPDATE RoutinePlans SET IsActive = 1
                    WHERE Id = (SELECT TOP (1) Id FROM RoutinePlans ORDER BY Name, Id);
                """);

            migrationBuilder.AlterColumn<Guid>(
                name: "RoutinePlanId",
                table: "Routines",
                type: "uniqueidentifier",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Routines_RoutinePlanId_Weekday",
                table: "Routines",
                columns: new[] { "RoutinePlanId", "Weekday" },
                unique: true,
                filter: "[Weekday] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_RoutinePlans_IsActive",
                table: "RoutinePlans",
                column: "IsActive",
                unique: true,
                filter: "[IsActive] = 1");

            migrationBuilder.AddForeignKey(
                name: "FK_Routines_RoutinePlans_RoutinePlanId",
                table: "Routines",
                column: "RoutinePlanId",
                principalTable: "RoutinePlans",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                IF EXISTS (SELECT Weekday FROM Routines WHERE Weekday IS NOT NULL GROUP BY Weekday HAVING COUNT(*) > 1)
                    THROW 50001, 'Cannot downgrade while routine plans share weekdays.', 1;
                IF EXISTS (SELECT 1 FROM WorkoutExercises WHERE Effort IS NOT NULL)
                    THROW 50002, 'Cannot downgrade without losing recorded exercise efforts.', 1;
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_Routines_RoutinePlans_RoutinePlanId",
                table: "Routines");

            migrationBuilder.DropTable(
                name: "RoutinePlans");

            migrationBuilder.DropIndex(
                name: "IX_Routines_RoutinePlanId_Weekday",
                table: "Routines");

            migrationBuilder.DropColumn(
                name: "Effort",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "Position",
                table: "Routines");

            migrationBuilder.DropColumn(
                name: "RoutinePlanId",
                table: "Routines");

            migrationBuilder.AlterColumn<string>(
                name: "Effort",
                table: "Workouts",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "nvarchar(120)",
                oldMaxLength: 120,
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Routines_Weekday",
                table: "Routines",
                column: "Weekday",
                unique: true,
                filter: "[Weekday] IS NOT NULL");
        }
    }
}
