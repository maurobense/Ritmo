using System.Reflection;
using Microsoft.EntityFrameworkCore;
using Ritmo;
using Ritmo.Application.Abstractions.Persistence;
using Ritmo.Application.Nutrition;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class ArchitectureTests
{
    [Fact]
    public void Domain_has_no_application_or_infrastructure_dependencies()
    {
        var references = typeof(Food).Assembly.GetReferencedAssemblies();
        Assert.DoesNotContain(references, reference => reference.Name!.StartsWith("Ritmo."));
        Assert.DoesNotContain(references, reference => reference.Name!.StartsWith("Microsoft."));
    }

    [Fact]
    public void Application_depends_only_on_domain_and_the_base_class_library()
    {
        var references = typeof(NutritionUseCases).Assembly.GetReferencedAssemblies();
        Assert.Contains(references, reference => reference.Name == "Ritmo.Domain");
        Assert.DoesNotContain(references, reference => reference.Name!.StartsWith("Microsoft."));
        Assert.DoesNotContain(references, reference => reference.Name is "Ritmo.Infrastructure" or "Ritmo");
    }

    [Fact]
    public void Http_adapters_do_not_reference_entity_framework()
    {
        var references = typeof(Ritmo.Api.Endpoints.SocialEndpoints).Assembly.GetReferencedAssemblies();
        Assert.DoesNotContain(references, reference => reference.Name!.StartsWith("Microsoft.EntityFrameworkCore"));
    }

    [Fact]
    public void Repository_contracts_do_not_expose_queryables_or_framework_types()
    {
        var contracts = typeof(IRitmoSession).Assembly.GetTypes()

            .Where(type => type.IsInterface && type.Namespace!.Contains("Abstractions"));
        foreach (var method in contracts.SelectMany(type => type.GetMethods()))
        {
            foreach (var type in Flatten(method.ReturnType).Concat(method.GetParameters().SelectMany(parameter => Flatten(parameter.ParameterType))))
            {
                Assert.False(type.Namespace?.StartsWith("Microsoft.") == true, method.ToString());
                Assert.False(type.IsGenericType && type.GetGenericTypeDefinition() == typeof(IQueryable<>), method.ToString());
            }
        }
    }

    [Fact]
    public void Refactoring_requires_no_database_migration()
    {
        var options = new DbContextOptionsBuilder<RitmoDb>()
            .UseSqlServer("Server=localhost;Database=ArchitectureModelOnly;Integrated Security=True;TrustServerCertificate=True")
            .Options;
        using var db = new RitmoDb(options);
        // Model comparison does not connect to SQL Server.
        Assert.False(db.Database.HasPendingModelChanges());
        Assert.Equal("int", db.Model.FindEntityType(typeof(Workout))!.FindProperty(nameof(Workout.RecordedMinutes))!.GetColumnType());
        Assert.NotEmpty(db.Model.FindEntityType(typeof(HiddenFood))!.GetDeclaredQueryFilters());
        Assert.Empty(db.Model.FindEntityType(typeof(Food))!.GetDeclaredQueryFilters());
    }

    private static IEnumerable<Type> Flatten(Type type)
    {
        yield return type;
        foreach (var argument in type.GetGenericArguments().SelectMany(Flatten))
            yield return argument;
        if (type.IsArray)
            foreach (var element in Flatten(type.GetElementType()!))
                yield return element;
    }
}

