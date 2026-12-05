using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class BorgCr10Wellness : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "BorgCr10",
                table: "Wellness",
                type: "decimal(3,1)",
                precision: 3,
                scale: 1,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BorgCr10",
                table: "Wellness");
        }
    }
}
