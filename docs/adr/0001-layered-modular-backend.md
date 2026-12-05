# ADR 0001: backend modular con capas y contratos de persistencia

Estado: aceptada. Fecha: 19 de noviembre de 2026.

## Contexto

El backend creció dentro de un proyecto ASP.NET Core. Los endpoints mezclaban respuestas HTTP, reglas y consultas EF. Connect invocaba funciones definidas en la API y el acceso a la base se repetía entre módulos. La aplicación ya contenía información personal real y contratos usados por un frontend con soporte sin conexión.

## Decisión

Separar Domain, Application, Infrastructure y el host API en proyectos que el compilador pueda comprobar. Mantener los nombres y el esquema de las entidades persistidas. Extraer casos de uso por funcionalidad, repositorios específicos y una unidad de trabajo compartida por petición.

Los casos de uso devuelven resultados o errores de aplicación. Los adaptadores HTTP y MCP resuelven sus detalles de transporte. Las consultas devuelven datos materializados, sin filtrar EF hacia la capa de aplicación.

## Alternativas consideradas

- Mover las clases a carpetas dentro del mismo proyecto: ordena archivos, pero no impide referencias indebidas ni elimina la dependencia de Connect respecto de HTTP.
- Un repositorio genérico con operaciones CRUD para todo: no expresa las búsquedas, los snapshots ni las restricciones específicas de esta aplicación.
- Microservicios: añadirían despliegues y transacciones distribuidas sin resolver una necesidad actual. Los lotes de Connect dependen de una transacción local entre varias funcionalidades.
- Un dispatcher o mediador para todas las llamadas: no aporta una necesidad concreta a los flujos actuales. Los casos de uso se invocan explícitamente por DI.

## Consecuencias

Las reglas pueden probarse sin HTTP o SQL. El modelo y las migraciones no cambian. Las proyecciones, filtros de cuenta, operaciones masivas y bloqueos siguen ejecutándose en SQL Server.

Se añaden contratos explícitos e implementaciones de persistencia. Es necesario mantener juntas las firmas de ambos lados. Las operaciones de una misma petición comparten la unidad de trabajo para preservar los cambios pendientes y la atomicidad.

Se conserva compatibilidad con los modelos existentes, incluidos sus atributos JSON. Una evolución futura del dominio puede introducir DTO de salida por agregado sin alterar esta dirección de dependencias.
