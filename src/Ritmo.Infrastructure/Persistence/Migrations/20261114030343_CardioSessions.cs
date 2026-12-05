using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class CardioSessions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CardioActivity",
                table: "Workouts",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "DistanceKm",
                table: "Workouts",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Notes",
                table: "Workouts",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CardioActivity",
                table: "Workouts");

            migrationBuilder.DropColumn(
                name: "DistanceKm",
                table: "Workouts");

            migrationBuilder.DropColumn(
                name: "Notes",
                table: "Workouts");
        }
    }
}
