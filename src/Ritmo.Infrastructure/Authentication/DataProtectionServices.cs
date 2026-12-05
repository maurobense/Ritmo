using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.Extensions.DependencyInjection;
namespace Ritmo.Infrastructure.Authentication;

public static class DataProtectionServices
{
    public static void AddPersistentProtection(this IServiceCollection services, string connection)
    {
        var protection = services.AddDataProtection().SetApplicationName("Ritmo");
        if (OperatingSystem.IsWindows())
        {
            // IIS can recycle without a persistent user profile. Keep the ring in SQL, encrypted for this host.
            services.AddSingleton(new DatabaseProtectionKeys(connection));
            services.AddOptions<KeyManagementOptions>().Configure<DatabaseProtectionKeys>((options, repository) =>
                options.XmlRepository = repository);
            protection.ProtectKeysWithDpapi(protectToLocalMachine: true);
        }
    }
}

