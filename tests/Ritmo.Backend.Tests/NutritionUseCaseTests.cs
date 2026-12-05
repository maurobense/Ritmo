using System.Reflection;
using Ritmo;
using Ritmo.Application.Abstractions.Persistence;
using Ritmo.Application.Common;
using Ritmo.Application.Contracts;
using Ritmo.Application.Goals;
using Ritmo.Application.Nutrition;
using Ritmo.Application.Wellness;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class NutritionUseCaseTests
{
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Hiding_food_only_records_visibility_for_the_active_account(bool contributor)
    {
        var user = Guid.NewGuid();
        var food = new Food
        {
            UserId = contributor ? user : Guid.NewGuid(),
            Name = "Pollo",
            Unit = "g",
            ReferenceAmount = 100,
            Nutrition = new Nutrients(165, 31, 0, 3.6m)
        };
        Guid? hiddenFor = null;
        string? hiddenKey = null;
        var repository = StubProxy.For<INutritionRepository>((method, arguments) => method.Name switch
            {
                nameof(INutritionRepository.FindFoodAsync) => Task.FromResult<Food?>(food),
                nameof(INutritionRepository.HideFoodForUserAsync) => Hide(arguments!),
                _ => throw new InvalidOperationException("Unexpected repository call: " + method.Name)
            });
        var session = StubProxy.For<IRitmoSession>((method, _) => method.Name switch
            {
                "get_Nutrition" => repository,
                "get_CurrentUserId" => user,
                _ => throw new InvalidOperationException("Hiding must not modify shared food data: " + method.Name)
            });

        var result = await new NutritionUseCases(session).DeleteFood(food.Id, CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(user, hiddenFor);
        Assert.Equal(SharedFoods.VisibilityKey(food), hiddenKey);
        Assert.False(food.IsArchived);
        Assert.Equal(165, food.Nutrition.Calories);

        Task<int> Hide(object?[] arguments)
        {
            hiddenKey = (string)arguments[1]!;
            hiddenFor = (Guid)arguments[2]!;
            return Task.FromResult(1);
        }
    }

    [Fact]
    public async Task Editing_another_contributors_food_is_rejected_before_staging_changes()
    {
        var repository = StubProxy.For<INutritionRepository>((method, _) => method.Name == nameof(INutritionRepository.CanEditFoodAsync)
            ? Task.FromResult(false) : throw new InvalidOperationException(method.Name));
        var session = StubProxy.For<IRitmoSession>((method, _) => method.Name == "get_Nutrition"
            ? repository : throw new InvalidOperationException(method.Name));
        var input = new FoodInput("Pollo", 100, "g", new Nutrients(165, 31, 0, 3.6m));

        var result = await new NutritionUseCases(session).SaveFood(Guid.NewGuid(), input, CancellationToken.None);

        Assert.Equal(FailureKind.Forbidden, result.Error?.Kind);
    }

    [Fact]
    public async Task Invalid_wellness_is_rejected_without_reading_or_saving_data()
    {
        var session = StubProxy.For<IRitmoSession>((method, _) => throw new InvalidOperationException(method.Name));
        var input = new WellnessInput(null, null, null, null, null, null, null, null, null, 11, null);

        var result = await new WellnessUseCases(session, new GoalUseCases(session)).SaveWellness(new DateOnly(2026, 11, 19), input, CancellationToken.None);

        Assert.Equal(FailureKind.Validation, result.Error?.Kind);
    }
}

public class StubProxy : DispatchProxy
{
    private Func<MethodInfo, object?[]?, object?> handler = null!;

    public static T For<T>(Func<MethodInfo, object?[]?, object?> handler) where T : class
    {
        var proxy = Create<T, StubProxy>();
        ((StubProxy)(object)proxy).handler = handler;
        return proxy;
    }

    protected override object? Invoke(MethodInfo? targetMethod, object?[]? args) => handler(targetMethod!, args);
}

