using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class FriendsRecipesAndPreciseMinutes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Recipes_UserId",
                table: "Recipes");

            migrationBuilder.AlterColumn<decimal>(
                name: "Minutes",
                table: "Workouts",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.AddColumn<bool>(
                name: "IsPublic",
                table: "Recipes",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "SourceAuthor",
                table: "Recipes",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "SourceRecipeId",
                table: "Recipes",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SourceSignature",
                table: "Recipes",
                type: "varchar(64)",
                unicode: false,
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "Friendships",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequesterId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RecipientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PairFirstId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PairSecondId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    AcceptedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Friendships", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Friendships_Accounts_RecipientId",
                        column: x => x.RecipientId,
                        principalTable: "Accounts",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_Friendships_Accounts_RequesterId",
                        column: x => x.RequesterId,
                        principalTable: "Accounts",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "RecipeShares",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SenderId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RecipientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceRecipeId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceSignature = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                    Snapshot = table.Column<string>(type: "nvarchar(max)", maxLength: -1, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RecipeShares", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RecipeShares_Accounts_RecipientId",
                        column: x => x.RecipientId,
                        principalTable: "Accounts",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_RecipeShares_Accounts_SenderId",
                        column: x => x.SenderId,
                        principalTable: "Accounts",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateIndex(
                name: "IX_Recipes_IsPublic_Name",
                table: "Recipes",
                columns: new[] { "IsPublic", "Name" });

            migrationBuilder.CreateIndex(
                name: "IX_Recipes_UserId_SourceRecipeId_SourceSignature",
                table: "Recipes",
                columns: new[] { "UserId", "SourceRecipeId", "SourceSignature" },
                unique: true,
                filter: "[SourceRecipeId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Friendships_PairFirstId_PairSecondId",
                table: "Friendships",
                columns: new[] { "PairFirstId", "PairSecondId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Friendships_RecipientId",
                table: "Friendships",
                column: "RecipientId");

            migrationBuilder.CreateIndex(
                name: "IX_Friendships_RequesterId",
                table: "Friendships",
                column: "RequesterId");

            migrationBuilder.CreateIndex(
                name: "IX_RecipeShares_RecipientId_CreatedAt",
                table: "RecipeShares",
                columns: new[] { "RecipientId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_RecipeShares_SenderId_RecipientId_SourceRecipeId_SourceSignature",
                table: "RecipeShares",
                columns: new[] { "SenderId", "RecipientId", "SourceRecipeId", "SourceSignature" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Friendships");

            migrationBuilder.DropTable(
                name: "RecipeShares");

            migrationBuilder.DropIndex(
                name: "IX_Recipes_IsPublic_Name",
                table: "Recipes");

            migrationBuilder.DropIndex(
                name: "IX_Recipes_UserId_SourceRecipeId_SourceSignature",
                table: "Recipes");

            migrationBuilder.DropColumn(
                name: "IsPublic",
                table: "Recipes");

            migrationBuilder.DropColumn(
                name: "SourceAuthor",
                table: "Recipes");

            migrationBuilder.DropColumn(
                name: "SourceRecipeId",
                table: "Recipes");

            migrationBuilder.DropColumn(
                name: "SourceSignature",
                table: "Recipes");

            migrationBuilder.AlterColumn<int>(
                name: "Minutes",
                table: "Workouts",
                type: "int",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(24,4)",
                oldPrecision: 24,
                oldScale: 4);

            migrationBuilder.CreateIndex(
                name: "IX_Recipes_UserId",
                table: "Recipes",
                column: "UserId");
        }
    }
}
