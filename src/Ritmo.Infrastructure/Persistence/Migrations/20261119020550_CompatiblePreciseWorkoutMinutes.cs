using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class CompatiblePreciseWorkoutMinutes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "PreciseMinutes",
                table: "Workouts",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            // Preserve fractional sessions before restoring the column used by the previous backend.
            migrationBuilder.Sql("EXEC(N'UPDATE [Workouts] SET [PreciseMinutes] = [Minutes], [Minutes] = ROUND([Minutes], 0) WHERE [Minutes] <> ROUND([Minutes], 0);');");
            migrationBuilder.AlterColumn<int>(
                name: "Minutes",
                table: "Workouts",
                type: "int",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(24,4)",
                oldPrecision: 24,
                oldScale: 4);

        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<decimal>(
                name: "Minutes",
                table: "Workouts",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int");
            migrationBuilder.Sql("UPDATE [Workouts] SET [Minutes] = [PreciseMinutes] WHERE [PreciseMinutes] IS NOT NULL;");
            migrationBuilder.DropColumn(name: "PreciseMinutes", table: "Workouts");
        }
    }
}
