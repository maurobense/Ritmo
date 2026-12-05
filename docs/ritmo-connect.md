# Ritmo Connect

Ritmo Connect comparte la validación y persistencia de comidas, fuerza, cardio, pasos, peso y Wellness entre MCP y la importación JSON. La PC puede usar la importación desde Ritmo Connect en la navegación principal con la base actual y la migración aplicada.

También permite crear o completar rutinas con sus días y ejercicios, importar cargas históricas, alimentos y recetas de biblioteca, altura y objetivos. No requiere nuevas tablas.

## Reutilización de alimentos por nombre

Connect busca el nombre completo normalizado contra el catálogo compartido, aunque el alimento no haya viajado en el contexto del prompt. Ignora tildes, mayúsculas, puntuación y espacios repetidos. Si existe, la fila queda como ya registrada y se reutilizan sus valores, sin crear otra definición ni cambiar sus macros por una estimación nueva. Las recetas y comidas referenciadas por nombre utilizan la misma resolución. No se usa búsqueda aproximada para asociar automáticamente alimentos.

Una corrección deliberada requiere el identificador real y `replaceExisting: true`, respetando el permiso del contribuyente. Una unidad distinta requiere revisar las cantidades antes de importar; no se transforma una cantidad en gramos a unidades silenciosamente. Ocultar un alimento sigue siendo personal y no habilita a recrear una definición compartida. Si existen varias definiciones antiguas con el mismo nombre, se elige de forma estable por identificador entre las visibles, con respaldo en las activas ocultas.

## Rutinas desde fotos

Los ejercicios admiten cuatro mediciones: Repeticiones, Tiempo, Distancia e Intervalos. Tiempo usa duración; distancia usa metros; intervalos usa pasadas, segundos de trabajo y segundos de pausa. No se necesitan repeticiones ficticias. Las indicaciones completas y claras de notas antiguas (por ejemplo «25 minutos», «500 metros» o «10 pasadas de 30 segundos de trabajo y 15 segundos de pausa») pueden importarse como objetivos estructurados, manteniendo la nota original.

En texto se usan Medición, Duración (minutos) o Duración (segundos), Distancia (metros) o Distancia (km), Pasadas, Trabajo (segundos) y Pausa (segundos). En JSON: measurement (reps, time, distance, intervals), durationSeconds, distanceMeters y restSeconds. Los ejercicios sin repeticiones guardan reps 0, sin inventar movimientos. En las series realizadas se guardan también los valores reales; pueden diferir del objetivo.

La migración Code First ExerciseMeasurements agrega campos a RoutineExercises, WorkoutExercises y WorkoutSets. Los registros existentes conservan su medición por repeticiones. Las rutinas planificadas no generan calorías: el gasto sigue siendo una estimación única de la sesión realizada según duración, peso y esfuerzo.

1. Entrá a **Connect** y elegí **Crear una rutina desde fotos** o **Completar o revisar una rutina**. Para completar, podés elegir la rutina existente.
2. Copiá el mensaje para ChatGPT. Incluye el contexto de tu cuenta para comparar los días, ejercicios y cargas ya registrados.
3. Abrí ChatGPT y adjuntá ahí una o varias fotos. Pedile completar lo que falta. Las fotos no se almacenan en Ritmo ni requieren un servicio de imágenes.
4. Pedile **Exportá mis registros para Ritmo**, copiá su único recuadro de texto y pegalo en Connect. El contenido técnico queda plegado.
5. Revisá qué se agrega, se actualiza o se conserva. Podés corregir nombres, días, series, repeticiones y cargas antes de guardar.

Por defecto se completan elementos faltantes. Los días, ejercicios e ingredientes omitidos se conservan. Para corregir valores existentes hay que marcar actualizar y validar de nuevo. La revisión vence si cambiaron sus datos de origen; revalidar evita pisar modificaciones de otro dispositivo.

Los días pueden repetir su nombre, por ejemplo Piernas el lunes, miércoles y viernes: el día de la semana o su identificador los distingue. Las notas de cada ejercicio se importan, se ven en la rutina, se pueden editar y aparecen al iniciar el entrenamiento. Usá Notas para tiempos, distancias, pausas u otras indicaciones de hasta 120 caracteres; una Nota de carga sin fecha también se conserva como indicación del ejercicio. Una Nota de carga después de Carga histórica corresponde únicamente a esa medición. El texto pegado admite los saltos de línea con barra final que puede agregar Markdown.

Las columnas de pesos de una planilla son **historial de cargas**. No se convierten en pesos obligatorios de la rutina ni en sesiones con calorías. Las sesiones requieren fecha, duración, peso corporal y esfuerzo confirmados. Si una carga ya tiene una sesión, se muestra una sola vez en progreso. Una carga con series detalladas no se sobrescribe a partir de un único número de una foto.

Podés importar una rutina, sus cargas y una sesión vinculada en el mismo lote; también alimentos, una receta que los use y una comida. Las dependencias se resuelven por nombre exacto o identificadores de la cuenta. La vista previa evalúa los cambios en una transacción que se revierte: solo se persiste la revisión hasta confirmar.

### Tipos agregados al contrato v1

| Tipo | Datos |
| --- | --- |
| routine | name, objective opcional, id opcional del plan y days. Cada día: name, weekday opcional (1–7), id opcional y exercises. Cada ejercicio: name, sets, reps, repsMax e id opcionales; los nuevos necesitan series/repeticiones. history: day, loadKg o loadPlates, effort y loadNote opcionales. |
| load | routineId o planName + routineName; routineExerciseId o exerciseName; loadKg o loadPlates, effort y loadNote opcionales. Fecha real de la carga. |
| food | name, unit, referenceAmount, nutrition con calories, protein, carbs y fat. id opcional. |
| recipe | name, servings, ingredients con quantity y foodId o foodName. id opcional. Se conservan ingredientes omitidos. |
| profile | heightCm. |
| goal | mode (lose, maintain, gain), maintenanceCalories, adjustment, exerciseCredit, stepCredit, weightKg, protein, carbs, fat y weeklyWeightChangeKg opcional. |

En training podés usar planName y routineName para vincular por nombre; en meal, sourceName identifica el alimento o receta. routine, food, recipe y profile pueden omitir day en JSON. En texto, su fecha es informativa y no genera actividad.

Las herramientas MCP adicionales son **save_routines**, **save_library** y **save_settings**. **save_multiple_records** admite todos los tipos en una misma revisión aprobada.

## Preparar el servidor MCP

1. Publicá Ritmo en un origen HTTPS accesible para el cliente MCP. Por ejemplo, `https://ritmo.tu-dominio.example`. Protegé SQL Server en la red del servidor. Configurá el certificado TLS en Kestrel. Si terminás TLS en un proxy, reenviá el esquema y host originales mediante un proxy de confianza configurado en ASP.NET Core.
2. Guardá dos certificados RSA PKCS#12 con sus claves privadas para que OpenIddict firme y cifre las credenciales de OAuth. Usá certificados distintos y guardalos fuera del repositorio con permisos de lectura para el proceso de Ritmo. El certificado TLS es independiente.
3. Generá un identificador de cliente y un secreto aleatorio de 32 caracteres o más. Configurá en el servidor el redirect exacto que muestra la pantalla de gestión del plugin en ChatGPT. Ingresá el mismo identificador y secreto al configurar el plugin con OAuth y credenciales estáticas. Conservá estos valores en un gestor de secretos. Si ChatGPT muestra un redirect específico para esa instalación, usá ese valor.
4. Aplicá las migraciones y arrancá Ritmo con la configuración. El servidor registra el cliente OAuth al iniciar.

| Configuración de entorno | Valor |
| --- | --- |
| `Connect__PublicOrigin` | Origen HTTPS, sin ruta |
| `Connect__ClientId` | Identificador del cliente OAuth de ChatGPT |
| `Connect__ClientSecret` | Secreto del cliente OAuth |
| `Connect__RedirectUri` | Redirect exacto de la pantalla de gestión de ChatGPT |
| `Connect__SigningCertificatePath` | Ruta del PKCS#12 de firma |
| `Connect__SigningCertificatePassword` | Contraseña del PKCS#12 de firma |
| `Connect__EncryptionCertificatePath` | Ruta del PKCS#12 de cifrado |
| `Connect__EncryptionCertificatePassword` | Contraseña del PKCS#12 de cifrado |
| `Connect__TimeZone` | Zona IANA para interpretar «hoy» y validar fechas. El valor inicial es `America/Montevideo` |

Con HTTPS directo, configurá `ASPNETCORE_URLS` para el puerto de escucha y las opciones de certificado de Kestrel. Aplicá la migración `RitmoConnect` con `dotnet ef database update`. La instalación local con el origen de Connect sin configurar ofrece la vía JSON.

La URL MCP termina en `/mcp` y usa Streamable HTTP del SDK oficial de C#. Los metadatos se sirven en `/.well-known/oauth-protected-resource/mcp` y `/.well-known/oauth-authorization-server`. El recurso y la audiencia son la URL MCP completa. OAuth usa Authorization Code con PKCE S256, tokens de acceso de 10 minutos y refresh tokens rotativos de hasta 14 días al pedir `offline_access`. El cliente registrado admite `ritmo.read` y `ritmo.write`. La aplicación verifica el emisor, la audiencia, los permisos y la vigencia del grant y del token.

## Usar el plugin en ChatGPT

En ChatGPT web, abrí Plugins, elegí **Agregar servidor MCP personalizado** y cargá la URL HTTPS de Ritmo. Elegí OAuth y usá el cliente estático configurado por el administrador. Completá el consentimiento con tu cuenta de Ritmo. Cuando el plugin esté instalado, elegilo desde el chat. La pantalla de Ritmo muestra la conexión después del intercambio de tokens y permite revocarla.

Las funciones disponibles dependen del plan y del espacio de trabajo. OpenAI documenta la escritura de MCP personalizado en ChatGPT web para Business, Enterprise y Edu durante su despliegue beta, sujeta a la configuración y permisos del espacio. OpenAI indica que Pro puede probar herramientas de lectura. Para instalarlo en un espacio se necesita acceso para crear o publicar plugins. Para una distribución pública, completá la revisión y el proceso de publicación de OpenAI.

- [Configuración de un servidor MCP personalizado](https://developers.openai.com/api/docs/guides/custom-mcp-server)
- [OAuth para plugins](https://developers.openai.com/plugins/build/auth)
- [Planes, modo desarrollador y permisos de escritura](https://help.openai.com/en/articles/12584461)
- [Presentación y publicación de plugins](https://developers.openai.com/plugins/deploy/submission)

Pedile a ChatGPT que consulte los alimentos o la rutina cuando haga falta, complete los datos faltantes y llame a `preview_records`. Abrí el enlace de revisión y aprobá los registros que figuran listos en Ritmo. Después decile en el chat que ya aprobaste el lote para que invoque la herramienta de guardado. El enlace identifica una revisión privada y cada solicitud requiere iniciar sesión con la cuenta que la creó.

## Traer registros desde ChatGPT

Entrá a **Ritmo Connect** desde la navegación principal (en el celular aparece como **Connect**), tocá **Copiar mensaje para ChatGPT** y pegalo al principio de un chat. Contale qué querés registrar y, cuando termines, escribí **Exportá mis registros para Ritmo**.

Usá **Copiar** en el recuadro de texto de ChatGPT y después **Pegar respuesta** en Ritmo. El contenido queda plegado y podés abrirlo con **Ver lo que pegué**. Para cambiarlo, usá **Volver a pegar** o **Borrar lo pegado**.

Tocá **Revisar mis registros**. Cada tarjeta muestra qué se puede guardar, qué es aproximado y qué dato merece revisión. Abrí **Corregir datos** para cambiar un valor o dejá fuera un registro, actualizá la revisión y guardá. El historial se muestra debajo del importador.

### Formato de los datos

El texto de ChatGPT acepta hasta 30 registros y 100 KB. Arranca con «Registros para Ritmo» y escribe la fecha de cada registro como `DD/MM/AAAA`. Los decimales se pueden escribir con coma o punto. El importador convierte el texto al mismo formato estructurado que usa la conexión directa. Las exportaciones anteriores en JSON también se pueden pegar.

En los datos estructurados, las fechas son `YYYY-MM-DD` y los decimales se escriben con punto. Incluí `estimated: true` y `estimateNote` cuando un dato sea aproximado. Las fotos pueden analizarse en el chat.

```json
{
  "version": 1,
  "records": [
    { "kind": "steps", "day": "2026-11-16", "data": { "totalSteps": 11500 } },
    { "kind": "weight", "day": "2026-11-17", "data": { "weightKg": 105.8 } },
    {
      "kind": "wellness",
      "day": "2026-11-17",
      "data": { "sleepHours": 7.5, "energy": 6, "borgCr10": 7.5 }
    }
  ]
}
```

| Tipo | Campos de `data` |
| --- | --- |
| `meal` | `mealType` (`breakfast`, `lunch`, `snack`, `dinner`), `quantity` y `source`. Usá `food` o `recipe` con `sourceId` real. Las recetas aceptan `ingredientAmounts` con UUID de ingrediente y cantidades por porción. Para `manual`, ingresá `name`, `referenceAmount`, `unit` y `nutrition` con `calories`, `protein`, `carbs` y `fat` por la referencia. |
| `training` | `name`, `minutes`, `weightKg`, `exercises` y opcional `routineId`. Por ejercicio, `name`, `sets`, `reps` y `effort` (`light`, `moderate`, `hard`), o un esfuerzo común en la sesión. `completedSets` acepta `number`, `reps` y opcionalmente `loadKg` o `loadPlates`. Para vincular la rutina usá el UUID del día en `routineId` y el del ejercicio en `routineExerciseId`. |
| `cardio` | `activity`, `minutes`, `weightKg`, `effort` y opcionalmente `distanceKm` y `notes`. Las claves de actividad están en el prompt de exportación. |
| `steps` | `totalSteps`. |
| `weight` | `weightKg`. |
| `wellness` | Completá uno o más de `sleepHours`, `sleepQuality`, `energy`, `mood`, `stress`, `fatigue`, `soreness`, `recovery`, `motivation`, `borgCr10` y `notes`. Las escalas de bienestar son 1 a 7 y Borg 0 a 10 con hasta un decimal. |

`replaceExisting: true` habilita corregir registros existentes, sujeto a revisión: pasos, peso, Wellness, rutinas, cargas, biblioteca, perfil y objetivos. Se conservan los campos y elementos omitidos según el tipo; las comidas y sesiones se importan como registros nuevos. Una revisión vence a los 30 minutos. Las filas inválidas o repetidas aparecen con su estado. Se guardan las filas válidas en una transacción. Si un registro diario o un valor del catálogo cambió después de la revisión, volvé a validar. Reintentar el mismo `previewId` devuelve el resultado guardado. Una comida, sesión o cardio ya importado con los mismos valores aparece como duplicado.

## Prueba automatizada

En una PC con SQL Server local, PowerShell 7 y `sqlcmd`, usá:

```powershell
dotnet restore
dotnet build -c Release
pwsh -NoProfile -File tests/Connect.Integration.ps1
```

La prueba genera una base temporal, una instancia HTTPS en loopback y dos cuentas ficticias. Ejecuta el consentimiento OAuth con PKCE, el transporte MCP, el guardado JSON, aislamiento, reintentos, rechazo de datos inválidos, actualización del balance y revocación. Las claves efímeras de OAuth solo se habilitan en desarrollo con un origen en loopback. Para una prueba desde ChatGPT hacen falta un endpoint alcanzable, el cliente OAuth de esa instalación y permisos de escritura en el espacio de trabajo.
