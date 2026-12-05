using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using OpenIddict.EntityFrameworkCore.Models;

namespace Ritmo;

public partial class RitmoDb(DbContextOptions<RitmoDb> options) : DbContext(options)
{
    public Guid CurrentUserId
    {
        get; set;
    }
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Food> Foods => Set<Food>();
    public DbSet<HiddenFood> HiddenFoods => Set<HiddenFood>();
    public DbSet<Recipe> Recipes => Set<Recipe>();
    public DbSet<Friendship> Friendships => Set<Friendship>();
    public DbSet<RecipeShare> RecipeShares => Set<RecipeShare>();
    public DbSet<MealEntry> Meals => Set<MealEntry>();
    public DbSet<MealPlanItem> MealPlanItems => Set<MealPlanItem>();
    public DbSet<Routine> Routines => Set<Routine>();
    public DbSet<RoutinePlan> RoutinePlans => Set<RoutinePlan>();
    public DbSet<Workout> Workouts => Set<Workout>();
    public DbSet<Goal> Goals => Set<Goal>();
    public DbSet<SheetLoad> SheetLoads => Set<SheetLoad>();
    public DbSet<BodyWeight> BodyWeights => Set<BodyWeight>();
    public DbSet<WellnessEntry> Wellness => Set<WellnessEntry>();
    public DbSet<DailySteps> Steps => Set<DailySteps>();
    public DbSet<WaterIntake> Water => Set<WaterIntake>();
    public DbSet<WaterGoal> WaterGoals => Set<WaterGoal>();
    public DbSet<PersonalProfile> Profiles => Set<PersonalProfile>();
    public DbSet<ConnectBatch> ConnectBatches => Set<ConnectBatch>();
    public DbSet<ConnectReceipt> ConnectReceipts => Set<ConnectReceipt>();
    public DbSet<ProtectionKey> ProtectionKeys => Set<ProtectionKey>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configuration)
    {
        configuration.Properties<decimal>().HavePrecision(24, 4);
        configuration.Properties<string>().HaveMaxLength(120);
    }

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.UseOpenIddict();
        ConfigureNotifications(model);
        model.Entity<ProtectionKey>().ToTable("DataProtectionKeys");
        model.Entity<ProtectionKey>().Property(x => x.FriendlyName).HasMaxLength(200);
        model.Entity<ProtectionKey>().Property(x => x.Xml).HasMaxLength(-1);
        // The domain's 120-character convention does not apply to OpenIddict's JSON and token payload columns.
        foreach (var entity in model.Model.GetEntityTypes()
            .Where(e =>
            e.ClrType.Namespace == typeof(OpenIddictEntityFrameworkCoreApplication).Namespace))
            foreach (var property in entity.GetProperties()
                .Where(p => p.ClrType == typeof(string) &&
                p.GetMaxLength() == 120
                    && p.Name is not ("Id" or "ApplicationId" or "AuthorizationId")))
                property.SetMaxLength(-1);
        model.Entity<Account>().HasIndex(x => x.NormalizedUsername).IsUnique();
        model.Entity<Account>().Property(x => x.PasswordHash).HasMaxLength(512);
        // Keep the original integer column readable by the previous deployed backend during an upgrade.
        model.Entity<Workout>().Property(x => x.RecordedMinutes).HasColumnName("Minutes");
        model.Entity<Recipe>().HasIndex(x => new { x.IsPublic, x.Name });
        model.Entity<Recipe>().Property(x => x.SourceSignature).HasMaxLength(64).IsUnicode(false);
        model.Entity<Recipe>().HasIndex(x => new { x.UserId, x.SourceRecipeId, x.SourceSignature }).IsUnique()
            .HasFilter("[SourceRecipeId] IS NOT NULL");
        model.Entity<Friendship>().HasIndex(x => new { x.PairFirstId, x.PairSecondId }).IsUnique();
        model.Entity<Friendship>().HasOne<Account>().WithMany().HasForeignKey(x => x.RequesterId).OnDelete(DeleteBehavior.NoAction);
        model.Entity<Friendship>().HasOne<Account>().WithMany().HasForeignKey(x => x.RecipientId).OnDelete(DeleteBehavior.NoAction);
        model.Entity<RecipeShare>().Property(x => x.Snapshot).HasMaxLength(-1);
        model.Entity<RecipeShare>().Property(x => x.SourceSignature).HasMaxLength(64).IsUnicode(false);
        model.Entity<RecipeShare>().HasIndex(x => new { x.RecipientId, x.CreatedAt });
        model.Entity<RecipeShare>().HasIndex(x => new { x.SenderId, x.RecipientId, x.SourceRecipeId, x.SourceSignature }).IsUnique();
        model.Entity<RecipeShare>().HasOne<Account>().WithMany().HasForeignKey(x => x.SenderId).OnDelete(DeleteBehavior.NoAction);
        model.Entity<RecipeShare>().HasOne<Account>().WithMany().HasForeignKey(x => x.RecipientId).OnDelete(DeleteBehavior.NoAction);
        // Food definitions are shared; UserId remains the contributor for editing permissions.
        model.Entity<Food>().HasOne<Account>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        Scope<HiddenFood>(model);
        model.Entity<HiddenFood>().HasKey(x => new { x.UserId, x.FoodKey });
        model.Entity<HiddenFood>().Property(x => x.FoodKey).HasMaxLength(64).IsUnicode(false);
        Scope<Recipe>(model);
        Scope<MealEntry>(model);
        Scope<MealPlanItem>(model);
        Scope<Routine>(model);
        Scope<RoutinePlan>(model);
        Scope<Workout>(model);
        Scope<Goal>(model);
        Scope<SheetLoad>(model);
        Scope<BodyWeight>(model);
        Scope<WellnessEntry>(model);
        Scope<DailySteps>(model);
        Scope<WaterIntake>(model);
        Scope<WaterGoal>(model);
        Scope<PersonalProfile>(model);
        Scope<ConnectBatch>(model);
        Scope<ConnectReceipt>(model);
        Scope<OfflineWrite>(model);
        model.Entity<OfflineWrite>().HasKey(r => new { r.UserId, r.Id });
        model.Entity<OfflineWrite>().Property(r => r.RequestHash).HasMaxLength(64).IsUnicode(false);
        model.Entity<OfflineWrite>().Property(r => r.Response).HasMaxLength(-1);
        model.Entity<ConnectBatch>().Property(b => b.Payload).HasMaxLength(-1);
        model.Entity<ConnectBatch>().Property(b => b.Rows).HasMaxLength(-1);
        model.Entity<ConnectBatch>().Property(b => b.UndoPayload).HasMaxLength(-1);
        model.Entity<ConnectBatch>().HasIndex(b => new { b.UserId, b.SavedAt });
        model.Entity<ConnectReceipt>().HasKey(r => new { r.UserId, r.Fingerprint });
        model.Entity<ConnectReceipt>().Property(r => r.Fingerprint).HasMaxLength(64).IsUnicode(false);
        model.Entity<Food>().OwnsOne(x => x.Nutrition, ConfigureNutrition);
        model.Entity<MealEntry>().OwnsOne(x => x.Nutrition, ConfigureNutrition);
        model.Entity<MealEntry>().OwnsMany(x => x.Ingredients, ingredient =>
            {
                ingredient.ToTable("MealIngredients");
                ingredient.WithOwner().HasForeignKey("MealId");
                ingredient.HasKey(x => x.Id);
                ingredient.Property(x => x.Id).ValueGeneratedNever();
                ingredient.OwnsOne(x => x.Nutrition, ConfigureNutrition);
            });
        model.Entity<MealEntry>().HasIndex(x => x.Day);
        model.Entity<MealPlanItem>().HasIndex(x => x.Day);
        model.Entity<MealPlanItem>().HasOne(x => x.Recipe).WithMany().HasForeignKey(x => x.RecipeId).OnDelete(DeleteBehavior.NoAction);
        model.Entity<Recipe>().OwnsMany(x => x.Ingredients, ingredient =>
            {
                ingredient.ToTable("RecipeIngredients");
                ingredient.WithOwner().HasForeignKey("RecipeId");
                ingredient.HasKey(x => x.Id);
                ingredient.Property(x => x.Id).ValueGeneratedNever();
                ingredient.HasOne(x => x.Food).WithMany().HasForeignKey(x => x.FoodId)
                    .OnDelete(DeleteBehavior.NoAction);
            });
        model.Entity<Routine>().OwnsMany(x => x.Exercises, exercise =>
            {
                ConfigureExercises(exercise, "RoutineExercises", "RoutineId");
                exercise.Ignore(x => x.RoutineExerciseId);
                exercise.Ignore(x => x.CompletedSets);
                exercise.Ignore(x => x.Effort);
            });
        model.Entity<RoutinePlan>().HasMany(x => x.Days).WithOne().HasForeignKey(x => x.RoutinePlanId);
        model.Entity<RoutinePlan>().HasIndex(x => new { x.UserId, x.IsActive }).IsUnique().HasFilter("[IsActive] = 1");
        model.Entity<Routine>().HasIndex(x => new { x.RoutinePlanId, x.Weekday }).IsUnique();
        model.Entity<Workout>().OwnsMany(x => x.Exercises, exercise =>
            {
                ConfigureExercises(exercise, "WorkoutExercises", "WorkoutId");
                exercise.OwnsMany(x => x.CompletedSets, set =>
                    {
                        set.ToTable("WorkoutSets");
                        set.WithOwner().HasForeignKey("WorkoutExerciseId");
                        set.HasKey("WorkoutExerciseId", nameof(WorkoutSet.Number));
                        set.Property(x => x.Number).ValueGeneratedNever();
                    });
            });
        model.Entity<Workout>().HasIndex(x => x.Day);
        model.Entity<SheetLoad>().HasIndex(x => new { x.RoutineId, x.RoutineExerciseId, x.Day }).IsUnique();
        model.Entity<BodyWeight>().HasKey(x => new { x.UserId, x.Day });
        model.Entity<WellnessEntry>().HasKey(x => new { x.UserId, x.Day });
        model.Entity<WellnessEntry>().Property(x => x.BorgCr10).HasPrecision(3, 1);
        model.Entity<WellnessEntry>().Property(x => x.Notes).HasMaxLength(500);
        model.Entity<DailySteps>().HasKey(x => new { x.UserId, x.Day });
        model.Entity<WaterIntake>().HasKey(x => new { x.UserId, x.Day });
        model.Entity<WaterGoal>().HasKey(x => new { x.UserId, x.Day });
        model.Entity<WaterIntake>().ToTable("WaterIntakes", table =>
        {
            table.HasCheckConstraint("CK_WaterIntakes_Amounts", "[TotalMl] BETWEEN 0 AND 15000 AND [TargetMl] BETWEEN 250 AND 10000");
        });
        model.Entity<PersonalProfile>().HasKey(x => new { x.UserId, x.Id });
        model.Entity<PersonalProfile>().Property(x => x.Id).ValueGeneratedNever();
        model.Entity<Goal>().HasKey(x => new { x.UserId, x.Day });
    }

    private void Scope<T>(ModelBuilder model) where T : class, IUserRecord
    {
        model.Entity<T>().HasQueryFilter(x => x.UserId == CurrentUserId);
        model.Entity<T>().HasOne<Account>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        foreach (var entry in ChangeTracker.Entries<IUserRecord>())
        {
            if (entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted

                && (CurrentUserId == Guid.Empty || entry.Entity.UserId != CurrentUserId))
                throw new InvalidOperationException("El registro no pertenece a la cuenta activa.");
        }
        return base.SaveChangesAsync(cancellationToken);
    }

    private static void ConfigureNutrition<T>(OwnedNavigationBuilder<T, Nutrients> nutrition) where T : class
    {
        nutrition.Property(x => x.Calories);
        nutrition.Property(x => x.Protein);
        nutrition.Property(x => x.Carbs);
        nutrition.Property(x => x.Fat);
    }

    private static void ConfigureExercises<T>(
        OwnedNavigationBuilder<T, Exercise> exercise,
        string table,
        string foreignKey) where T : class
    {
        exercise.ToTable(table);
        exercise.WithOwner().HasForeignKey(foreignKey);
        exercise.HasKey(x => x.Id);
        exercise.Property(x => x.Id).ValueGeneratedNever();
        exercise.Property(x => x.Measurement).HasMaxLength(12).HasDefaultValue("reps");
        exercise.Property(x => x.SupersetGroup).HasMaxLength(64);
    }
}

