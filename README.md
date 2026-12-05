# Ritmo

**Entrenamiento, nutrición y seguimiento personal en una misma aplicación.**

Proyecto personal de **Mauro Bense**, construido de punta a punta: backend .NET, persistencia SQL, interfaz responsive, funcionamiento sin conexión y cliente de Windows.

> **Instantánea pública de portafolio · Solo lectura.** Este repositorio se archiva para mostrar el código y sus decisiones de ingeniería. Se archiva esta copia de presentación; el producto continúa desarrollándose fuera de esta instantánea. No incluye bases de datos ni información de usuarios reales.

[Arquitectura](docs/backend-architecture.md) · [Decisión de diseño](docs/adr/0001-layered-modular-backend.md) · [Pruebas](docs/backend-testing.md) · [Alcance de esta copia](docs/PUBLICATION.md)

<img src="docs/screenshots/dashboard-demo.png" alt="Ritmo en tablet: dashboard, balance calórico y registro del día con una cuenta de demostración" width="800">

## Qué hace

- **Entrenamiento:** rutinas reutilizables, repeticiones, tiempo, distancia e intervalos; registro por serie, cargas en kg o placas, superseries y descansos. Los borradores permiten continuar una sesión interrumpida.
- **Nutrición:** diario por fecha, alimentos, recetas con ingredientes, planificación semanal y lista de compras. Las comidas conservan el valor nutricional que tenían al registrarse.
- **Objetivos:** presupuesto calórico con créditos configurables de entrenamiento y pasos, y macros proporcionales que cierran con la energía objetivo. Las metas tienen vigencia por fecha.
- **Agua y bienestar:** registro gradual de hidratación, metas y seguimiento de sueño, energía, ánimo, recuperación y otras medidas.
- **Progreso:** visualizaciones y comparaciones actuales hasta ayer, más un historial de reportes guardados. Las comparaciones descriptivas se distinguen de los patrones estadísticos.
- **Ritmo Connect:** revisión y confirmación de importaciones de texto o JSON; adaptadores MCP y OAuth para integrar clientes autorizados. El backend no necesita llamar a un modelo de IA para procesar el formato de importación.
- **Social:** solicitudes de amistad, recetas públicas o privadas y copias independientes de recetas compartidas.
- **PWA y escritorio:** interfaz instalable, caché local, operaciones pendientes, Web Push configurable y cliente Electron con bandeja, pantalla completa y avisos nativos.

## Stack real

| Área | Tecnología |
| --- | --- |
| Backend | C# 14, .NET 10, ASP.NET Core Minimal APIs |
| Persistencia | SQL Server, Entity Framework Core 10, migraciones Code First |
| Identidad | Cookies HttpOnly, protección CSRF, OpenIddict y OAuth con PKCE para Connect |
| Frontend | HTML, CSS y JavaScript con módulos ES; sin framework de interfaz |
| Sin conexión | Service Worker, IndexedDB, cola de operaciones e idempotencia en el servidor |
| Integraciones | Model Context Protocol, Web Push con VAPID |
| Escritorio | Electron y empaquetado NSIS para Windows |
| Verificación | xUnit, pruebas de arquitectura, Node Test Runner y scripts de integración SQL/HTTP |

Las versiones de paquetes están en los proyectos `.csproj` y en `desktop/package-lock.json`.

## Arquitectura y decisiones

Ritmo es un **monolito modular por capas**, con un solo backend desplegable y dependencias explícitas entre proyectos.

```mermaid
flowchart TD
    Browser[PWA / Windows] --> HTTP[API HTTP y adaptadores MCP]
    HTTP --> App[Application: casos de uso y contratos]
    App --> Domain[Domain: modelos y reglas]
    Infra[Infrastructure: EF, repositorios e identidad] --> App
    Infra --> Domain
    Infra --> SQL[(SQL Server)]
    Host[Composition root / Inyección de dependencias] --> Infra
```

| Carpeta | Responsabilidad |
| --- | --- |
| `src/Ritmo.Domain` | Modelos, cálculos nutricionales, actividad y reglas estadísticas |
| `src/Ritmo.Application` | Casos de uso, validaciones, contratos de repositorio e importaciones |
| `src/Ritmo.Infrastructure` | EF Core, SQL Server, repositorios, transacciones, identidad y transporte push |
| `src/Ritmo.Api` | Endpoints, autenticación, filtros HTTP, configuración y adaptadores MCP |
| `wwwroot` | Interfaz, navegación, almacenamiento local y funcionalidades de la PWA |
| `desktop` | Cliente nativo, puente IPC acotado y empaquetado |
| `tests` | Pruebas unitarias e integraciones con cuentas y bases de demostración |

Decisiones que se pueden comprobar en el código:

1. **Casos de uso compartidos por HTTP y Connect.** Las importaciones reutilizan las mismas validaciones que el diario.
2. **Repository por módulo y Unit of Work.** Los contratos no exponen `IQueryable`; las operaciones relacionadas comparten sesión y transacción.
3. **Escrituras offline idempotentes.** Los reintentos tienen comprobantes; los conflictos entre dispositivos se detectan antes de reemplazar datos.
4. **Importaciones revisables y atómicas.** La vista previa evalúa una transacción que se revierte; al confirmar se revisa el estado de origen.
5. **Historial estable.** Las comidas guardan snapshots nutricionales y los objetivos tienen fecha efectiva; editar una biblioteca no reescribe el pasado.
6. **Lectura separada de notificación.** Las comparaciones actuales se calculan sin escribir reportes ni enviar avisos al abrir la vista. Los patrones mantienen controles estadísticos y reglas de novedad.

## Ejecutar localmente

Requisitos: SDK .NET 10 o posterior compatible con `net10.0`, SQL Server y Node.js 22 o posterior para las pruebas de frontend. La configuración incluida usa exclusivamente SQL Server local con autenticación integrada de Windows.

```powershell
git clone https://github.com/maurobense/Ritmo.git
cd Ritmo
dotnet restore Ritmo.slnx
dotnet tool restore
dotnet build Ritmo.slnx -c Release

# Usar una base local vacía de demostración.
$env:ConnectionStrings__Ritmo = 'Server=localhost;Database=RitmoDemo;Integrated Security=True;Encrypt=True;TrustServerCertificate=True'
dotnet tool run dotnet-ef database update --project src/Ritmo.Infrastructure/Ritmo.Infrastructure.csproj --startup-project Ritmo.csproj -c Release --no-build
dotnet run --project Ritmo.csproj --no-launch-profile -- --urls http://localhost:5080
```

Abrir `http://localhost:5080` y crear una cuenta nueva. Para otro método de autenticación SQL, definir la conexión en el entorno o en un almacén de secretos local. No se incluyen usuarios precargados.

El diario local funciona sin configurar OAuth externo o Web Push. Esas integraciones necesitan HTTPS, certificados o claves propios y un cliente autorizado; ver [Connect](docs/ritmo-connect.md) y [notificaciones](docs/notifications-and-reports.md). El frontend estático necesita un backend para trabajar con datos persistentes.

## Verificar

```powershell
dotnet build Ritmo.slnx -c Release --no-restore -warnaserror
dotnet test tests/Ritmo.Backend.Tests/Ritmo.Backend.Tests.csproj -c Release --no-build
node --test tests/*.test.mjs
node --test desktop/tests/*.test.cjs
```

La copia pública pasó **77 pruebas de backend, 90 de frontend y 17 de escritorio**, además de compilar en Release sin advertencias. [Detalle de la verificación](docs/VERIFICATION.md).

La compilación y las pruebas unitarias no requieren acceder a producción. Las integraciones SQL se ejecutan aparte con PowerShell, SQL Server local y `sqlcmd`; crean sus propias bases temporales. Los comandos y límites están en [la guía de pruebas](docs/backend-testing.md).

## Capturas auténticas

Las imágenes se obtuvieron de la aplicación con cuentas y datos ficticios en bases locales aisladas. Las composiciones de dashboard y entrenamiento corresponden a noviembre de 2026; la captura de comparaciones muestra «Al día / Guardados». No representan datos personales ni resultados clínicos.

<details>
<summary>Entrenamiento en celular y comparaciones actualizadas</summary>

<img src="docs/screenshots/entrenamiento-demo.png" alt="Registro de una superserie y elección del esfuerzo en celular, con datos de demostración" width="800">

<img src="docs/screenshots/comparaciones-demo.png" alt="Comparaciones descriptivas hasta ayer en la vista Al día, con datos de demostración" width="390">

</details>

## Alcance

Las estimaciones de nutrición, gasto, hidratación y asociaciones describen reglas y registros del producto; no son diagnósticos ni una prescripción clínica. Las funciones dependientes del navegador, conectividad o sistema operativo tienen los límites documentados en sus guías. Las pruebas headless no equivalen a una validación en todos los dispositivos físicos.

Esta publicación permite consultar el código. No incluye una licencia de código abierto ni acceso de escritura para terceros; ver [COPYRIGHT.md](COPYRIGHT.md). Las dependencias conservan sus licencias respectivas.
