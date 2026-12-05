# Verificar el backend

Requisitos: SDK .NET 10 o posterior con soporte para `net10.0`. Las pruebas de integración completas requieren Windows, PowerShell 7, SQL Server local y `sqlcmd`.

## Compilación, arquitectura y reglas

Desde la raíz:

```powershell
dotnet restore Ritmo.slnx
dotnet build Ritmo.slnx -c Release --no-restore
dotnet test tests/Ritmo.Backend.Tests/Ritmo.Backend.Tests.csproj -c Release --no-build
```

Estas pruebas no necesitan una base de datos: comprueban las dependencias de los ensamblados, los contratos de repositorio, la compatibilidad del modelo con el snapshot, las reglas de calorías, las mediciones y el ocultado personal de alimentos. La comparación del modelo de EF no se conecta a SQL Server.

`WeightPlanTests` comprueba el ajuste relativo del plan para bajar, mantener y subir peso; la conservación de objetivos anteriores y futuros; las correcciones y repeticiones del pesaje; las cargas históricas y el registro sin una meta previa.

El comando reproducible es:

```powershell
./scripts/verify-backend.ps1
```

## Integración con SQL Server

```powershell
./scripts/verify-backend.ps1 -SqlIntegration
```

El script existente crea una base `RitmoConnectTest_<GUID>` y cuentas ficticias. Ejecuta migraciones en esa base, inicia un servidor en loopback y prueba HTTP y MCP. Al terminar elimina su servidor, su base y sus archivos temporales. No importa ni reemplaza datos de `Ritmo` o `ritmo_prod`.

Los escenarios cubren autenticación, contraseñas, reinicio del servidor y sesión persistente, aislamiento entre cuentas, solicitudes de amistad, recetas privadas y públicas, copias independientes, cardio decimal, rutinas, cargas kg/placas, dependencias de importación, duplicados y rollback atómico. Se comprueba que ocultar un alimento, incluso por su creador, no lo quite de otras cuentas.

El padre incluye `WeightPlan.Integration.ps1`, que verifica los objetivos por fecha y su historial con SQL real, los pesajes vía HTTP/MCP/Connect, la entrega offline idempotente y el rollback del peso y su meta cuando una revisión quedó desactualizada.

## Confirmar que el esquema no cambia

```powershell
dotnet tool restore
dotnet tool run dotnet-ef migrations has-pending-model-changes --project src/Ritmo.Infrastructure/Ritmo.Infrastructure.csproj --startup-project Ritmo.csproj -c Release --no-build
```

Este refactor no requiere ejecutar `database update` sobre las bases existentes. Para crear una instalación nueva se siguen usando las migraciones conservadas de Infrastructure.

## Formato y CI

```powershell
dotnet format whitespace Ritmo.slnx --no-restore --verify-no-changes --exclude src/Ritmo.Infrastructure/Persistence/Migrations
```

La política está en `.editorconfig`. El workflow `.github/workflows/backend.yml` restaura, compila, comprueba el formato y ejecuta las pruebas unitarias y de arquitectura. No necesita credenciales ni acceso a las bases personales. Las pruebas con SQL y persistencia DPAPI se ejecutan por separado en Windows.
