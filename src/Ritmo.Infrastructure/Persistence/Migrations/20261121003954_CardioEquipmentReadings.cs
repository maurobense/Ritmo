using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CardioEquipmentReadings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "AverageMet",
                table: "Workouts",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "AveragePaceSecondsPerKm",
                table: "Workouts",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "MaxSpeedKph",
                table: "Workouts",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ReportedCalories",
                table: "Workouts",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AverageMet",
                table: "Workouts");

            migrationBuilder.DropColumn(
                name: "AveragePaceSecondsPerKm",
                table: "Workouts");

            migrationBuilder.DropColumn(
                name: "MaxSpeedKph",
                table: "Workouts");

            migrationBuilder.DropColumn(
                name: "ReportedCalories",
                table: "Workouts");
        }
    }
}
