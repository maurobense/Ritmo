using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ritmo.Migrations
{
    /// <inheritdoc />
    public partial class AccountsAndProgressTargets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_Steps",
                table: "Steps");

            migrationBuilder.DropIndex(
                name: "IX_RoutinePlans_IsActive",
                table: "RoutinePlans");

            migrationBuilder.DropPrimaryKey(
                name: "PK_Profiles",
                table: "Profiles");

            migrationBuilder.DropPrimaryKey(
                name: "PK_Goals",
                table: "Goals");

            migrationBuilder.DropPrimaryKey(
                name: "PK_BodyWeights",
                table: "BodyWeights");

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "Workouts",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "Steps",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "SheetLoads",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "Routines",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "RoutinePlans",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "Recipes",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "Profiles",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "Meals",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "Goals",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<decimal>(
                name: "WeeklyWeightChangeKg",
                table: "Goals",
                type: "decimal(24,4)",
                precision: 24,
                scale: 4,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "Foods",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "UserId",
                table: "BodyWeights",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddPrimaryKey(
                name: "PK_Steps",
                table: "Steps",
                columns: new[] { "UserId", "Day" });

            migrationBuilder.AddPrimaryKey(
                name: "PK_Profiles",
                table: "Profiles",
                columns: new[] { "UserId", "Id" });

            migrationBuilder.AddPrimaryKey(
                name: "PK_Goals",
                table: "Goals",
                columns: new[] { "UserId", "Day" });

            migrationBuilder.AddPrimaryKey(
                name: "PK_BodyWeights",
                table: "BodyWeights",
                columns: new[] { "UserId", "Day" });

            migrationBuilder.CreateTable(
                name: "Accounts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Username = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    NormalizedUsername = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(512)", maxLength: 512, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Accounts", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Workouts_UserId",
                table: "Workouts",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_SheetLoads_UserId",
                table: "SheetLoads",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Routines_UserId",
                table: "Routines",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_RoutinePlans_UserId_IsActive",
                table: "RoutinePlans",
                columns: new[] { "UserId", "IsActive" },
                unique: true,
                filter: "[IsActive] = 1");

            migrationBuilder.CreateIndex(
                name: "IX_Recipes_UserId",
                table: "Recipes",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Meals_UserId",
                table: "Meals",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Foods_UserId",
                table: "Foods",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Accounts_NormalizedUsername",
                table: "Accounts",
                column: "NormalizedUsername",
                unique: true);

            // Keep the existing diary attached to the locally claimed first account.
            migrationBuilder.Sql("""
                DECLARE @owner uniqueidentifier = '00000000-0000-4000-8000-000000000001';
                INSERT dbo.Accounts (Id, Username, NormalizedUsername) VALUES (@owner, N'', N'');
                UPDATE dbo.BodyWeights SET UserId = @owner;
                UPDATE dbo.Foods SET UserId = @owner;
                UPDATE dbo.Goals SET UserId = @owner;
                UPDATE dbo.Meals SET UserId = @owner;
                UPDATE dbo.Profiles SET UserId = @owner;
                UPDATE dbo.Recipes SET UserId = @owner;
                UPDATE dbo.RoutinePlans SET UserId = @owner;
                UPDATE dbo.Routines SET UserId = @owner;
                UPDATE dbo.SheetLoads SET UserId = @owner;
                UPDATE dbo.Steps SET UserId = @owner;
                UPDATE dbo.Workouts SET UserId = @owner;
                """);

            migrationBuilder.AddForeignKey(
                name: "FK_BodyWeights_Accounts_UserId",
                table: "BodyWeights",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Foods_Accounts_UserId",
                table: "Foods",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Goals_Accounts_UserId",
                table: "Goals",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Meals_Accounts_UserId",
                table: "Meals",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Profiles_Accounts_UserId",
                table: "Profiles",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Recipes_Accounts_UserId",
                table: "Recipes",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_RoutinePlans_Accounts_UserId",
                table: "RoutinePlans",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Routines_Accounts_UserId",
                table: "Routines",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SheetLoads_Accounts_UserId",
                table: "SheetLoads",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Steps_Accounts_UserId",
                table: "Steps",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Workouts_Accounts_UserId",
                table: "Workouts",
                column: "UserId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                IF EXISTS (SELECT 1 FROM dbo.Accounts WHERE Id <> '00000000-0000-4000-8000-000000000001')
                    THROW 51000, 'No se puede volver al esquema de una sola cuenta con varias cuentas registradas.', 1;
                """);
            migrationBuilder.DropForeignKey(
                name: "FK_BodyWeights_Accounts_UserId",
                table: "BodyWeights");

            migrationBuilder.DropForeignKey(
                name: "FK_Foods_Accounts_UserId",
                table: "Foods");

            migrationBuilder.DropForeignKey(
                name: "FK_Goals_Accounts_UserId",
                table: "Goals");

            migrationBuilder.DropForeignKey(
                name: "FK_Meals_Accounts_UserId",
                table: "Meals");

            migrationBuilder.DropForeignKey(
                name: "FK_Profiles_Accounts_UserId",
                table: "Profiles");

            migrationBuilder.DropForeignKey(
                name: "FK_Recipes_Accounts_UserId",
                table: "Recipes");

            migrationBuilder.DropForeignKey(
                name: "FK_RoutinePlans_Accounts_UserId",
                table: "RoutinePlans");

            migrationBuilder.DropForeignKey(
                name: "FK_Routines_Accounts_UserId",
                table: "Routines");

            migrationBuilder.DropForeignKey(
                name: "FK_SheetLoads_Accounts_UserId",
                table: "SheetLoads");

            migrationBuilder.DropForeignKey(
                name: "FK_Steps_Accounts_UserId",
                table: "Steps");

            migrationBuilder.DropForeignKey(
                name: "FK_Workouts_Accounts_UserId",
                table: "Workouts");

            migrationBuilder.DropTable(
                name: "Accounts");

            migrationBuilder.DropIndex(
                name: "IX_Workouts_UserId",
                table: "Workouts");

            migrationBuilder.DropPrimaryKey(
                name: "PK_Steps",
                table: "Steps");

            migrationBuilder.DropIndex(
                name: "IX_SheetLoads_UserId",
                table: "SheetLoads");

            migrationBuilder.DropIndex(
                name: "IX_Routines_UserId",
                table: "Routines");

            migrationBuilder.DropIndex(
                name: "IX_RoutinePlans_UserId_IsActive",
                table: "RoutinePlans");

            migrationBuilder.DropIndex(
                name: "IX_Recipes_UserId",
                table: "Recipes");

            migrationBuilder.DropPrimaryKey(
                name: "PK_Profiles",
                table: "Profiles");

            migrationBuilder.DropIndex(
                name: "IX_Meals_UserId",
                table: "Meals");

            migrationBuilder.DropPrimaryKey(
                name: "PK_Goals",
                table: "Goals");

            migrationBuilder.DropIndex(
                name: "IX_Foods_UserId",
                table: "Foods");

            migrationBuilder.DropPrimaryKey(
                name: "PK_BodyWeights",
                table: "BodyWeights");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Workouts");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Steps");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "SheetLoads");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Routines");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "RoutinePlans");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Recipes");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Profiles");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Meals");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Goals");

            migrationBuilder.DropColumn(
                name: "WeeklyWeightChangeKg",
                table: "Goals");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Foods");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "BodyWeights");

            migrationBuilder.AddPrimaryKey(
                name: "PK_Steps",
                table: "Steps",
                column: "Day");

            migrationBuilder.AddPrimaryKey(
                name: "PK_Profiles",
                table: "Profiles",
                column: "Id");

            migrationBuilder.AddPrimaryKey(
                name: "PK_Goals",
                table: "Goals",
                column: "Day");

            migrationBuilder.AddPrimaryKey(
                name: "PK_BodyWeights",
                table: "BodyWeights",
                column: "Day");

            migrationBuilder.CreateIndex(
                name: "IX_RoutinePlans_IsActive",
                table: "RoutinePlans",
                column: "IsActive",
                unique: true,
                filter: "[IsActive] = 1");
        }
    }
}
