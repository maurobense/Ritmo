# Arquitectura del backend

Ritmo es un monolito modular con arquitectura en capas. Se publica un único proceso ASP.NET Core, y las responsabilidades se separan en proyectos con referencias unidireccionales. El frontend y los contratos HTTP existentes se conservan.

```mermaid
flowchart TD
    HTTP[API HTTP y adaptadores MCP] --> APP[Application: casos de uso y contratos]
    APP --> DOMAIN[Domain: modelos y reglas]
    INFRA[Infrastructure: repositorios EF, SQL e identidad] --> APP
    INFRA --> DOMAIN
    HOST[Composition root de la API] --> INFRA
    INFRA --> SQL[(SQL Server)]
```

## Proyectos

| Proyecto | Responsabilidad | Dependencias propias |
| --- | --- | --- |
| `src/Ritmo.Domain` | Modelos, nutrición, mediciones y estimación de actividad | Ninguna |
| `src/Ritmo.Application` | Casos de uso, validaciones, resultados, importaciones y contratos de persistencia | Domain |
| `src/Ritmo.Infrastructure` | EF Core, SQL Server, repositorios, transacciones, hashing y claves de sesión | Application y Domain |
| `Ritmo.csproj` y `src/Ritmo.Api` | Host, endpoints, cookies, CSRF, OAuth/MCP y adaptación de errores a HTTP | Application e Infrastructure |
| `tests/Ritmo.Backend.Tests` | Pruebas de reglas, casos de uso y límites entre capas | Backend |

El host mantiene su nombre, su ubicación y su ensamblado `Ritmo.dll` para conservar el arranque, el sitio IIS y los scripts existentes. La solución que se abre en Visual Studio es `Ritmo.slnx`.

## Recorrido de un cambio

Por ejemplo, ocultar un alimento sigue este recorrido:

1. `NutritionEndpoints` recibe `DELETE /api/foods/{id}` y llama al caso de uso.
2. `NutritionUseCases.DeleteFood` comprueba el alimento y usa la identidad de la cuenta activa.
3. `INutritionRepository.HideFoodForUserAsync` expresa la operación de persistencia.
4. `EfNutritionRepository` guarda la preferencia personal de forma idempotente. El alimento compartido se conserva.
5. El caso de uso devuelve un resultado independiente de HTTP. `HttpResultMapping` decide cómo responder al cliente.

Los endpoints no contienen consultas EF ni reglas nutricionales. Las reglas de aplicación tampoco usan ASP.NET Core, SQL Server o tipos de EF. Estas restricciones se comprueban en las pruebas de arquitectura.

## Patrones utilizados

- **Repository por módulo.** Nutrición, entrenamiento, wellness, objetivos, consultas, cuentas, social, Connect y offline tienen contratos específicos. Los repositorios materializan sus resultados; no exponen `DbSet`, `IQueryable` ni entidades de seguimiento de EF a Application.
- **Unit of Work.** `IRitmoSession` coordina los repositorios de una misma petición, los cambios pendientes y su transacción. Todas las implementaciones usan el mismo `RitmoDb` con alcance scoped. Esto es necesario para un lote que crea alimentos, recetas y comidas conjuntamente.
- **Separación entre comandos y consultas.** Los casos de uso que modifican el diario se separan de `ReportingQueries` y `ConnectReadUseCases`. No se introduce un bus de mensajes para ejecutar llamadas dentro del mismo proceso.
- **Result y errores tipados.** `UseCaseResult` y `ApplicationProblem` representan éxito o errores de aplicación. Los códigos HTTP se asignan en la API.
- **Adapter e inversión de dependencias.** HTTP y MCP llaman a los mismos casos de uso. Los contratos de persistencia y hashing se definen hacia adentro; Infrastructure proporciona sus implementaciones.
- **Inyección de dependencias.** El host conecta las implementaciones al iniciar. Los casos de uso reciben sus dependencias y las pruebas pueden sustituirlas sin arrancar SQL.

## Connect y escrituras sin conexión

Los métodos `Stage...` son internos a Application: preparan cambios dentro de una transacción existente. Los métodos `Save...` atienden la carga normal y confirman los cambios válidos. Connect reutiliza las mismas reglas al revisar y confirmar un lote.

La vista previa ejecuta los cambios dentro de una transacción que se revierte. Solo se conserva la revisión. Al confirmar se vuelven a comprobar sus huellas y el estado anterior: si algún registro cambió, se revierte todo el lote.

El bloqueo por cuenta pertenece a la unidad de trabajo y se conserva para las importaciones, las recetas compartidas y los comprobantes offline. No se confunden los datos de cuentas diferentes. El filtro offline permanece en la API porque interpreta el protocolo HTTP, captura su respuesta y maneja los encabezados del teléfono; su persistencia se hace a través del contrato de repositorio.

## Ajuste del plan al registrar peso

`WellnessUseCases` registra el peso y pide a `GoalUseCases` preparar el ajuste en la misma unidad de trabajo. `NutritionPlanAdjustment` contiene la regla independiente de SQL y HTTP. El backend existente puede responder con el objetivo actualizado sin cambiar el contrato del frontend ni el esquema SQL.

El ajuste parte del objetivo personal vigente: estima un cambio de mantenimiento de 12 kcal diarias por kg de diferencia con el peso de referencia, conserva el déficit o superávit elegido, los créditos de entrenamiento/pasos y la meta semanal, y mantiene la distribución de macros en proporción a las nuevas calorías base. Se usa el término de peso de [Mifflin–St Jeor](https://pubmed.ncbi.nlm.nih.gov/2305711/) (10 kcal/kg) con una base sedentaria asumida de 1,2 porque la actividad se acredita por separado. Esa base es una decisión conservadora del producto, no una medición de actividad personal. No se vuelven a inferir edad, altura ni sexo. Es una extrapolación del plan configurado, no una nueva prescripción. Las recetas y las comidas registradas conservan sus cantidades.

Un pesaje más reciente crea un objetivo con vigencia desde esa fecha. Corregir ese pesaje actualiza el objetivo de esa misma fecha; repetir el mismo valor no vuelve a ajustarlo. Las metas anteriores, los objetivos futuros configurados y las otras cuentas se conservan. Completar una medición anterior a otra ya registrada guarda el dato histórico sin recalcular objetivos. El ajuste automático no reduce la meta por debajo de 1.500 kcal ni reduce una meta personalizada que ya fuera inferior; ese límite exige una revisión manual del plan. Si no hay objetivo o el cálculo excede esos límites o los del contrato, se conserva la medición sin inventar una meta.

HTTP, Connect y la entrega offline reutilizan este recorrido. La vista previa de Connect revierte tanto el peso como su ajuste; la confirmación valida también que el objetivo de referencia no haya cambiado. Un fallo posterior revierte ambos cambios. Los pesos de un mismo lote se preparan en orden cronológico.

## Compatibilidad y decisiones deliberadas

- No se modifica el esquema SQL ni el contenido del diario. Las migraciones y el snapshot se trasladan a `src/Ritmo.Infrastructure/Persistence/Migrations`.
- Los modelos existentes conservan sus nombres CLR y sus atributos de serialización para mantener los contratos y las migraciones. No se presenta este cambio como una reescritura DDD de los agregados existentes.
- La unidad de trabajo conserva el seguimiento necesario para las colecciones propias de EF y las importaciones dependientes. No se intercambian entidades de EF entre peticiones.
- La estimación de calorías, las unidades kg/placas, las sesiones persistentes y los contratos de Connect no cambian.
- Se mantiene un solo despliegue. La separación en proyectos no exige microservicios, servicios externos ni hosting adicional.

La [decisión de arquitectura](adr/0001-layered-modular-backend.md) explica la elección y sus consecuencias. La [guía de pruebas](backend-testing.md) permite comprobarla.
