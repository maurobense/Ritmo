using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class MealIngredientSnapshots : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "MealIngredients",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Position = table.Column<int>(type: "int", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Unit = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    ReferenceAmount = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: false),
                    Nutrition_Calories = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: false),
                    Nutrition_Protein = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: false),
                    Nutrition_Carbs = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: false),
                    Nutrition_Fat = table.Column<decimal>(type: "decimal(24,4)", precision: 24, scale: 4, nullable: false),
                    MealId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MealIngredients", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MealIngredients_Meals_MealId",
                        column: x => x.MealId,
                        principalTable: "Meals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MealIngredients_MealId",
                table: "MealIngredients",
                column: "MealId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MealIngredients");
        }
    }
}
