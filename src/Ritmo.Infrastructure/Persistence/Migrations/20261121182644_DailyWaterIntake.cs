using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DailyWaterIntake : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WaterIntakes",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Day = table.Column<DateOnly>(type: "date", nullable: false),
                    TotalMl = table.Column<int>(type: "int", nullable: false),
                    TargetMl = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WaterIntakes", x => new { x.UserId, x.Day });
                    table.CheckConstraint("CK_WaterIntakes_Amounts", "[TotalMl] BETWEEN 0 AND 15000 AND [TargetMl] BETWEEN 250 AND 10000");
                    table.ForeignKey(
                        name: "FK_WaterIntakes_Accounts_UserId",
                        column: x => x.UserId,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WaterIntakes");
        }
    }
}
