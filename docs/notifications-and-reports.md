# Notificaciones y reportes automáticos

Implementación del 25/11/2026. Usa el backend y la PWA actuales de Ritmo; no requiere una aplicación nativa, Firebase ni una cuenta de desarrollador de Apple/Google.

## Dónde está cada función

- **Progreso → Reportes automáticos** (`#progreso/reportes`): resúmenes semanales e informes de patrones, con filtros Todos / Comparaciones / Patrones / Semanas. Los datos que justifican un patrón se pueden consultar en la misma tarjeta.
- **Campana** (`#notificaciones`): historial por fecha/categoría, leídos/no leídos, marcar todos leídos, quitar avisos y entrar al registro o reporte relacionado.
- **Mi cuenta → Notificaciones** (`#cuenta/notificaciones`): permisos, dispositivos, prueba, categorías, horarios, días, zona horaria, silencio, límite diario y privacidad en pantalla bloqueada.

El centro y los reportes funcionan sin habilitar Web Push. Nadie recibe un pedido de permiso al entrar: la solicitud ocurre únicamente al tocar **Activar aquí**. Los recordatorios de hábitos están desactivados inicialmente. Los resúmenes, patrones, mejores cargas, cambios de rutina e hitos quedan habilitados para el centro interno; el envío push requiere vincular un dispositivo y permitirlo en las preferencias.

## Qué se genera automáticamente

**Semanas.** Se informa sobre la última semana completa, de lunes a domingo: sesiones registradas, minutos, calorías/proteínas por día con comidas, pesajes, sueño, energía, agua registrada y comparación con el período anterior. Cada promedio indica cuántos días aportaron ese dato. Un día sin comidas no se interpreta como consumo cero. Un cambio de peso semanal necesita dos pesajes en esa semana. Los registros no acreditan por sí mismos que el diario del día esté completo.

**Patrones.** El servidor analiza los últimos 90 días completos, sin incluir el día todavía en curso. Se revisa una vez por semana, en el primer día/horario seleccionado que corresponda. Por defecto, resúmenes los lunes a las 09:00 y patrones los lunes a las 09:30, en la zona horaria de cada cuenta. Si el servidor estuvo detenido, recupera la revisión pendiente dentro de esa semana. Al abrir por primera vez el sistema después de un lunes también puede generarse el resumen de la semana terminada.

Los cruces se generan desde las medidas realmente registradas, según las reglas explícitas de `PatternComparisons`. Se incluyen pasos, calorías consumidas, proteína, carbohidratos, grasas, hidratación, todas las medidas de Wellness (incluidos dolor muscular, motivación y Borg CR10), peso, cambio de peso con dos pesajes separados por siete días, minutos de fuerza/cardio, series efectivamente registradas, calorías/MET informados por el equipo, distancia/ritmo/velocidad de cada actividad y cargas de TODOS los ejercicios presentes en los últimos 90 días. Se cruzan medidas del mismo día y, cuando corresponde al tema, del día siguiente o a dos días del entrenamiento. No existe el límite anterior de seis ejercicios. No se interpreta el gasto calculado a partir de pasos como un descubrimiento sobre pasos; se excluyen también las comparaciones internas entre calorías y sus macros, entre minutos de entrenamiento y sus componentes y entre kg y placas del mismo ejercicio. Las variables de cardio se separan por actividad. Los promedios de siete días requieren siete registros reales consecutivos y sus cruces usan ventanas sin solapamiento.

Controles antes de producir un aviso:

1. Al menos **12 pares de registros reales** en fechas distintas, distribuidos en **21 días o más**. No se interpolan mediciones ni se rellenan valores ausentes con cero. En desfases de un día se emparejan las fechas expresamente.
2. Se necesitan al menos cuatro valores distintos en cada serie. Spearman utiliza rangos promedio para los empates y descarta series constantes.
3. Magnitud de Spearman **≥ 0,65**, contraste Monte Carlo reproducible con **1.999 permutaciones en bloques de dos observaciones**, más la observación original.
4. Corrección **Benjamini–Hochberg** sobre todas las comparaciones elegibles, incluidas las débiles. Se exige p ajustado ≤ 0,05.
5. Asociación del mismo signo y magnitud ≥ 0,4 en ambas mitades temporales de la muestra.
6. Si ambas series tienen una tendencia temporal muy fuerte, se exige que la asociación también persista al controlar linealmente el tiempo sobre los rangos. Dos tendencias comunes por sí solas no producen un aviso.
7. Hasta **ocho hallazgos por revisión** y **28 días sin repetir el mismo par, aun si cambia el desfase**. Una revisión sin hallazgos solo deja un comprobante invisible, no una notificación de relleno.

Cada reporte conserva coeficiente, muestra, fechas, unidades, desfase, p ajustado, método y los pares observados que lo respaldan. Las cargas se separan por identidad de ejercicio y unidad: kg y placas no se convierten ni se mezclan. Las mediciones de peso se usan solo en sus fechas registradas.

Son **análisis exploratorios de datos personales**, no diagnósticos ni evidencia de causalidad. La dependencia temporal, muestras pequeñas, variables no medidas, el registro selectivo, cambios de equipo o rutina y la repetición de análisis pueden influir en los resultados. Los controles reducen señales débiles; no garantizan una tasa clínica de falsos positivos ni justifican cambiar una dieta o tratamiento. Las tendencias descriptivas siguen disponibles en las gráficas manuales y los resúmenes aunque no pasen el filtro de patrones.

**Otros avisos.** Se evalúa si falta registrar una sesión/comida/peso/wellness/sueño, la proteína registrada frente al objetivo, el balance frente a la meta base, hidratación, mejores cargas del mismo ejercicio/unidad, cambios de rutina y hitos del peso en la dirección configurada. No se recuerda entrenar si ya existe una sesión de hoy. Los avisos pendientes se vuelven a comprobar antes del envío. La referencia de agua usa las reglas existentes de sesiones/pasos y descuenta pasos estimados del cardio. Inactividad produce como máximo un aviso por semana.

Las mejores cargas no se anuncian por importar un historial antiguo: se consideran los registros de hoy/ayer y se necesita una carga anterior comparable. El primer barrido establece una base para rutina y eventos, evitando una ráfaga retrospectiva. No se equipara una carga máxima anotada con un diagnóstico de mejora física.

Medidas corporales, comunicaciones administrativas y gimnasio/entrenador figuran **preparados pero no activables** porque faltan los modelos y permisos correspondientes. No se crearon interfaces administrativas ficticias ni acceso entre organizaciones.

## Arquitectura y persistencia

Se conserva el monolito en capas:

- `Ritmo.Domain/Notifications`: modelos, catálogo de categorías, horarios y estadística independiente de EF/HTTP.
- `Ritmo.Application/Notifications`: casos de uso, validación, informes, generación de eventos y política de entrega. `IPushSender` e `INotificationRepository` son puertos de aplicación.
- `Ritmo.Infrastructure/Notifications`: repositorio EF, transporte Web Push y proceso de trabajo. `IRitmoSession` conserva la unidad de trabajo de la cuenta.
- `Ritmo.Api/Endpoints/NotificationEndpoints.cs`: adaptadores autenticados, protección CSRF y entrada restringida para un programador externo.
- `wwwroot/notifications.js`, `push-client.js`, `notifications.css`: pantallas y preferencias. `notification-sw.js` amplía el Service Worker existente.

Se agregan **seis tablas**:

| Tabla | Contenido |
| --- | --- |
| `NotificationSettings` | Zona horaria, silencio, privacidad, límite, próximo barrido y lease de despacho. |
| `NotificationPreferences` | Categoría, habilitación, push, días y horarios persistidos. |
| `PushSubscriptions` | Dispositivo, endpoint, claves del navegador, versión de contraseña, estado y actividad. |
| `Notifications` | Evento y clave de deduplicación, categoría, texto, destino, leído/oculto y vencimiento para envío. |
| `NotificationDeliveries` | Una entrega por evento/dispositivo, intentos, lease, próximo intento y resultado. |
| `AutomaticReports` | Resúmenes y patrones con una copia de su evidencia. |

No hace falta una segunda cola `ScheduledNotification`: la programación se conserva en preferencias y los eventos preparados en una outbox SQL. Los filtros por usuario y claves foráneas compuestas de entrega/reporte impiden referencias entre cuentas.

La creación de reportes/avisos usa el bloqueo de cuenta existente y una transacción. Hay índices únicos para deduplicación y evento/dispositivo. El envío reclama un lease persistente por cuenta y por entrega, sin mantener una transacción abierta durante la llamada de red. El lease expira en dos minutos si cae el proceso. Los reinicios no pierden preferencias, informes ni entregas pendientes.

El proceso comprueba tareas cada cinco segundos y evalúa la información de cada cuenta como máximo cada cinco minutos. Cada pasada tiene un presupuesto de 45 segundos y hasta 100 cuentas. Hay hasta cuatro intentos por entrega, espera creciente, respeto de `Retry-After`, HTTP con plazo de diez segundos y sin redirecciones. Respuestas 404/410 desactivan la suscripción; errores permanentes terminan el envío. Se vuelve a comprobar consentimiento, categoría, cuenta, versión de contraseña, vencimiento y condición del recordatorio. El silencio posterga el push; el centro conserva el evento. Un aviso antiguo puede caducar antes de salir del silencio, evitando mensajes desactualizados.

El límite diario cuenta **eventos distintos**, no copias en varios dispositivos. Su ventana sigue el calendario de la zona elegida, incluidos días de 23/25 horas. Los avisos que exceden el límite no se acumulan para molestar al día siguiente. La prueba iniciada expresamente no usa los horarios de silencio ni el límite de recordatorios y se deduplica por dispositivo/minuto.

Retención: avisos/comprobantes 90 días, reportes 180 días, entregas finalizadas 14 días y pendientes abandonadas siete días. Se limpian también dispositivos desactivados antiguos sin entregas relacionadas. Estas decisiones limitan el crecimiento de SQL; no se borra información de entrenamientos, comidas, bienestar ni peso.

Web Push ofrece entrega dependiente del proveedor/sistema operativo: no existe garantía de recepción exactamente una vez. Una aceptación del proveedor no demuestra que el teléfono la mostró. La outbox evita duplicar eventos propios y el Service Worker utiliza una etiqueta estable, con `renotify: false`, para reemplazar reintentos del mismo aviso.

## Dependencia incorporada

**`Lib.Net.Http.WebPush` 3.3.1**, únicamente en Infrastructure. Implementa Web Push estándar, cifrado **aes128gcm** y VAPID. Se usa el esquema de autorización VAPID actual, sin GCM API keys ni Firebase obligatorio. Se desactiva el reintento automático de la biblioteca para que la política quede en nuestra outbox.

No se añadió Hangfire, Quartz ni un segundo almacenamiento. `BackgroundService` + SQL ya disponible cubren el tamaño actual. El ejecutor también puede ser invocado por un programador externo, reutilizando las mismas reglas y leases.

## Seguridad y privacidad

- Las claves VAPID privadas y el token del programador viven **solo en el backend**. La API entrega únicamente la clave VAPID pública y los nombres/estados de dispositivos; no devuelve endpoints ni claves de suscripción.
- Todas las operaciones del usuario requieren autenticación. Las mutaciones requieren CSRF y hay rate limiting. El cliente no puede enviar textos arbitrarios ni indicar destinatarios ajenos.
- Los endpoints de suscripción solo aceptan HTTPS/443 de los servicios push admitidos de Apple, Google, Mozilla y Windows, sin credenciales, fragmentos ni redirecciones. Se bloquean localhost, IP privadas y hosts arbitrarios para evitar SSRF. Un servicio nuevo se debe agregar conscientemente a la política del backend.
- Un endpoint activo de otra cuenta no se reasigna silenciosamente. Tras desactivarlo al cerrar la sesión anterior puede volver a vincularse de forma explícita, conservando las entregas históricas con su dueño original. Un índice único filtrado impide dos dueños activos a la vez. Hay hasta diez dispositivos activos por cuenta.
- El dispositivo queda asociado al usuario en almacenamiento local del Service Worker. Al cerrar sesión se desactiva ese dispositivo en SQL, se elimina la suscripción local y se cierran los avisos visibles. Cambiar la contraseña invalida la versión de autorización de las suscripciones antiguas.
- Un push en tránsito de otra cuenta se descarta localmente. Los mensajes normales son siempre visibles; no se usa Web Push como canal de sincronización silenciosa. No se intenta sostener una sesión de autenticación desde el Service Worker.
- Por defecto, la pantalla bloqueada muestra un texto genérico. Los detalles personales se muestran solo si el usuario habilita esa preferencia. Los enlaces se restringen a rutas internas conocidas.
- No se registran endpoints, claves, payloads privados ni mensajes completos de excepciones del transporte. Se quitan los loggers HTTP del cliente push.
- El centro comparte su estado en SQL. Las ventanas activas actualizan el contador cada 20 segundos y al volver a primer plano; los estados se actualizan entre dispositivos cuando consultan. Un badge de otra app cerrada puede quedar antiguo hasta su siguiente apertura/push: no se envían pushes silenciosos para actualizarlo.

## Migración y publicación

Migración aditiva: **`20261125151008_NotificationsAndAutomaticReports`**. Solo crea las nuevas tablas e índices; no altera ni elimina las tablas del diario existentes. El `Down` corresponde a revertir estas tablas nuevas y no se debe ejecutar en una instalación con reportes que se quieran conservar.

Script para una base ya actualizada hasta `AdaptiveWaterGoals`: **`deploy/notifications-and-reports.sql`**. Es idempotente respecto a la migración. Si la instalación está más atrasada, aplicar primero sus migraciones anteriores o generar un script desde su versión real.

```powershell
dotnet tool run dotnet-ef database update --project src/Ritmo.Infrastructure/Ritmo.Infrastructure.csproj --startup-project Ritmo.csproj --configuration Release
```

Ese comando usa la conexión configurada: verificar el entorno antes de ejecutarlo. **La implementación y sus pruebas no aplicaron esta migración a producción.**

Hay que publicar **backend y frontend**: el backend aporta tablas, análisis, tareas y envío; el frontend aporta centro, preferencias y recepción del Service Worker. Se conservaron los mecanismos de caché/offline: versión de recursos 46, shell 29, sin `skipWaiting` ni recarga forzada de entrenamientos abiertos. Tras la publicación, cerrar y volver a abrir la PWA permite completar el ciclo normal de actualización.

Antes de suscribir un dispositivo, el cliente comprueba por un canal de mensajes que el worker activo realmente sabe recibir notificaciones. Si todavía está activo el worker anterior, indica cerrar las ventanas y volver a abrir Ritmo. No fuerza una actualización durante una sesión de entrenamiento.

## Claves y variables de entorno

Generar una sola vez y conservar el par VAPID:

```powershell
./scripts/new-push-keys.ps1 -Subject 'mailto:tu-correo-de-contacto@example.com'
```

Se genera un archivo privado bajo `bin/Somee/private/notifications-settings.json`, excluido de los paquetes públicos. El comando no imprime claves. Transferir sus valores al sistema de secretos o variables de entorno del backend/IIS:

| Variable | Uso |
| --- | --- |
| `Notifications__PublicKey` | Clave VAPID pública, P-256, base64url. |
| `Notifications__PrivateKey` | Clave VAPID privada, exclusivamente backend. |
| `Notifications__Subject` | Correo `mailto:` o URL HTTPS de contacto. |
| `Notifications__WorkerEnabled` | `true` para el ejecutor dentro del proceso; `false` si solo se utiliza un programador externo. |
| `Notifications__SchedulerToken` | Token aleatorio de al menos 32 caracteres para el ejecutor externo. |

No introducir esos secretos en `wwwroot`, Netlify frontend, el repositorio, logs o un ZIP público. No rotar las claves en cada publicación: una rotación exige volver a vincular los dispositivos. Sin claves válidas siguen funcionando centro, reportes y recordatorios internos, pero no se envían push.

El sitio instalado necesita HTTPS válido. En Netlify el Service Worker y el permiso pertenecen al dominio del frontend; las rutas `/api/notifications/*` usan el proxy ya existente hacia el backend. El envío sale del backend directamente al proveedor push: el hosting debe permitir esas conexiones HTTPS salientes.

## Tareas aunque Ritmo esté cerrada y el caso Somee

Cerrar la PWA no detiene el worker del servidor. **Suspender el proceso IIS sí lo detiene**: persistencia no significa que un proceso apagado siga ejecutando código. En un hosting que duerme por inactividad se necesita un ejecutor externo o un backend/worker siempre activo.

Está implementado:

```text
POST https://DOMINIO-DEL-BACKEND/internal/jobs/notifications
X-Ritmo-Job-Key: TOKEN-PRIVADO
```

No recibe destinatarios ni textos. Solo ejecuta los trabajos vencidos con la misma validación/deduplicación del worker. Un token ausente/incorrecto devuelve 401. Configurar un programador confiable cada cinco minutos, con el token en sus secretos, sin exponerlo al navegador. `deploy/notification-scheduler.workflow.example.yml` muestra una opción para GitHub Actions con secrets `RITMO_JOB_URL` y `RITMO_JOB_TOKEN`. Copiarla al repositorio de despliegue y configurar esos secretos la activa; **no se creó un schedule remoto ni se subieron secretos durante este trabajo**. Otros cron/servicios pueden usar el mismo endpoint.

Los cron de un servicio compartido pueden retrasarse; para puntualidad comercial se recomienda un proceso siempre activo. La app recupera reportes de la semana y recordatorios con menos de dos horas de demora, pero no entrega una acumulación de recordatorios viejos. No se promete precisión de un reloj despertador ni entrega cuando el dispositivo/SO la impide.

## Pruebas

Pruebas automatizadas agregadas:

- `NotificationRulesTests`: empates/constantes, datos ausentes, cantidad y período mínimo, tendencias compartidas, reproducibilidad, silencio, DST y promedios semanales sin ceros inventados.
- `WebPushTransportTests`: payload realmente cifrado aes128gcm, autorización VAPID, lista segura de endpoints, 404/410 y `Retry-After`, usando HTTP simulado sin enviar notificaciones externas.
- `NotificationDeliveryTests`: reintentos/espera, no reenviar entregas terminadas, desactivación de vencidas, silencio, opt-out, límite diario, versión de contraseña y privacidad del payload.
- `Notifications.test.mjs`: rutas, capacidades/iOS, ausencia de prompts al detectar soporte, descarte de resultados de otra cuenta y Service Worker con identidad y enlaces internos.
- `Notifications.Integration.ps1`: base SQL nueva, migración real, generación de resumen y patrones sobre 45 días sintéticos, idempotencia, separación de cuentas, múltiples dispositivos, propiedad de endpoints, CSRF, lectura/borrado y logout de un solo dispositivo. No envía push a servicios externos.

```powershell
dotnet test Ritmo.slnx -c Release --no-restore
node --test tests/*.test.mjs
./tests/Notifications.Integration.ps1
```

La revisión visual se hizo en Chrome emulando celular de 375/430 px y tablet de 820 px. Se comprobó la navegación y el guardado real de las preferencias. Esto **no equivale a haber probado un iPhone o Android físico**.

Resultado de la validación: **62 pruebas .NET y 56 pruebas JavaScript aprobadas**, formato de la solución verificado y compilación Release sin advertencias. La integración con SQL generó cuatro reportes y sus avisos sobre datos sintéticos, comprobó idempotencia, cuentas separadas, múltiples dispositivos, CSRF, leases de entrega, logout y reutilización segura de un dispositivo compartido. El modelo coincide con el snapshot de la migración y el script SQL idempotente se comprobó sobre una base aislada. No se usó la base de producción ni se enviaron push a servicios externos durante estas pruebas.

### Comprobación manual en iPhone

1. Publicar ambos componentes, migración y claves; dejar funcionando el worker o programador.
2. En **iOS/iPadOS 16.4+**, abrir el frontend HTTPS en Safari → Compartir → Agregar a inicio. Abrir Ritmo desde ese icono.
3. Iniciar sesión → Mi cuenta → Notificaciones → Activar aquí. Verificar que el permiso solo aparece después del toque y aceptar.
4. Tocar Enviar prueba. Revisar el historial de entrega y el aviso. Cerrar Ritmo completamente y enviar otra prueba desde otro dispositivo de la misma cuenta o esperar un recordatorio que se haya configurado.
5. Tocar el aviso: debe enfocar/abrir Ritmo en la sección indicada y marcarlo leído. Probar silencio, categorías y detalles en pantalla bloqueada.
6. Rechazar/revocar el permiso en Ajustes, volver a Ritmo y comprobar las indicaciones. Cerrar sesión y comprobar que ese dispositivo no recibe nuevos avisos; otro dispositivo vinculado debe seguir activo.

### Comprobación manual en Android/escritorio

1. Abrir el frontend HTTPS en Chrome u otro navegador con las APIs detectadas; instalar como PWA cuando se prefiera.
2. Activar expresamente y probar con la app visible, en segundo plano y cerrada. Tocar el aviso y verificar la ruta.
3. Vincular dos dispositivos, leer un aviso en uno y comprobar el centro en el otro; quitar uno y comprobar que no afecta al restante.
4. Probar bloqueo de permisos, ahorro de batería, silencio del SO, offline y recuperación de red. El permiso web no evita restricciones del dispositivo.

## Límites conocidos

- No se realizó una prueba de recepción en hardware físico ni se activó el servicio en producción. Hace falta verificar allí HTTPS, permisos y salida de red del hosting.
- La renovación de suscripciones se comprueba al volver a la app; si falta la suscripción, se indica volver a vincular. No se intenta pedir permisos desde un evento en segundo plano.
- No hay campos de medidas corporales ni roles/organizaciones de gimnasio: sus categorías están reservadas y deshabilitadas.
- No se anuncia que se alcanzó un peso objetivo absoluto: el modelo actual conserva dirección/meta semanal, no un peso de llegada. Se informan únicamente hitos descriptivos respaldados por pesajes.
- No hay sistema administrativo de campañas, notificaciones remotas arbitrarias ni recomendaciones clínicas derivadas de correlaciones.
- Los reportes conservan una fotografía de los registros al generarse. Corregir después un diario no reescribe silenciosamente el informe anterior; las siguientes revisiones usan los datos nuevos.
- No hay garantía de entrega exacta o inmediata; intervienen proveedor, navegador, SO, conectividad y disponibilidad del backend.

## Archivos de la implementación

| Área | Archivos nuevos |
| --- | --- |
| Domain | `Notifications/NotificationModels.cs`, `NotificationRules.cs`, `PatternAnalysis.cs`. |
| Application | `Notifications/NotificationContracts.cs`, `NotificationUseCases.cs`, `NotificationJobs.cs`, `AutomaticReportBuilder.cs`. |
| Infrastructure | `Notifications/EfNotificationRepository.cs`, `StandardWebPushSender.cs`, `NotificationWorker.cs`, `Persistence/NotificationMapping.cs`. |
| API | `Endpoints/NotificationEndpoints.cs`. |
| Migraciones | `20261125151008_NotificationsAndAutomaticReports.cs` y su `.Designer.cs`. |
| Frontend | `wwwroot/notifications.js`, `push-client.js`, `notification-sw.js`, `notifications.css`. |
| Pruebas | `NotificationRulesTests.cs`, `WebPushTransportTests.cs`, `NotificationDeliveryTests.cs`, `Notifications.test.mjs`, `Notifications.Integration.ps1`. |
| Operación | `scripts/new-push-keys.ps1`, `deploy/notifications-and-reports.sql`, `deploy/notification-scheduler.workflow.example.yml`, este documento. |

Modificados: `Ritmo.Infrastructure.csproj` (dependencia), `DependencyInjection.cs`, `RitmoDb.cs` y su snapshot; `ServiceConfiguration.cs`, `PipelineConfiguration.cs` y `AccountAccess.cs`; `wwwroot/app.js`, `account.js`, `views.js`, `navigation.js`, `progress.js`, `index.html` y `sw.js`; `README.md`. Los demás módulos JavaScript cambian su referencia de recursos a `v=46` para actualizar el conjunto offline de forma coherente.

## Fuentes técnicas

- [WebKit: Web Push en iOS/iPadOS y aplicaciones de pantalla de inicio](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
- [MDN: suscripción PushManager](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe).
- [Biblioteca Lib.Net.Http.WebPush](https://github.com/tpeczek/Lib.Net.Http.WebPush) y [API del transporte](https://tpeczek.github.io/Lib.Net.Http.WebPush/api/Lib.Net.Http.WebPush.PushServiceClient.html).
- [SciPy: Spearman y cautelas para muestras pequeñas](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.spearmanr.html).
- [Benjamini y Hochberg, 1995: comparaciones múltiples](https://rss.onlinelibrary.wiley.com/doi/10.1111/j.2517-6161.1995.tb02031.x).

## Aviso de fin de descanso

En el entrenamiento en vivo aparece **Avisarme al terminar**. Es un permiso adicional por borrador: no solicita permiso del navegador automáticamente. Primero se debe vincular el dispositivo en Notificaciones. El aviso se programa al marcar una serie, también en superserie; sumar 15 segundos lo reemplaza, Omitir o desmarcar la serie que originó ese descanso lo cancela. Finalizar o descartar el borrador también cancela el aviso pendiente; cerrar el diálogo para bloquear el teléfono conserva el descanso. El aviso es genérico y no contiene nombres de ejercicios ni cargas.

`PUT /api/notifications/rest` exige sesión, cuenta y CSRF. Programa solo el dispositivo vinculado indicado y acepta una duración restante de hasta una hora. Usa las tablas existentes `Notifications` / `NotificationDeliveries`, sin nueva migración. Versiones crecientes y un registro de cancelación impiden que una petición atrasada reactive un descanso. La cola persiste reinicios. Los eventos de descanso no llenan la campana ni cuentan como novedades diarias y se purgan a los dos días.

El usuario pide estos avisos durante una sesión: no están sujetos al horario de silencio o al cupo de recordatorios diarios, pero sí al permiso del dispositivo, al interruptor global de push, a su suscripción y a la versión de contraseña. El sistema operativo conserva sus propias reglas de silencio. La búsqueda de tareas corre cada cinco segundos si el proceso del servidor está activo; esto no constituye una garantía de precisión. Un programador externo cada cinco minutos sirve para reportes, pero **no alcanza para avisar descansos cortos** si el servidor está suspendido.

La entrega vence 90 segundos después de terminar el descanso. No se reintenta un fallo transitorio de estos avisos. El transporte usa urgencia alta y TTL máximo de 90 segundos; el Service Worker rechaza mensajes vencidos, de otra cuenta o de un descanso cancelado/reemplazado según su marca local. Un aviso que ya se mostró no se puede deshacer automáticamente en otro proceso; no se promete entrega exactamente una vez.

Sin internet, el reloj y el borrador siguen funcionando. Ritmo muestra un aviso al terminar y puede reproducir el sonido breve con la app visible, si los sonidos están habilitados y el navegador permitió iniciar audio desde el toque. No se programa una alarma local del sistema: con el teléfono bloqueado **el push necesita conexión**. Al reconectar no se suben descansos viejos; solo se programa el actual si sigue vigente. No se recarga la página. Se conserva una marca por borrador en IndexedDB para descartar avisos desactualizados incluso si la cancelación ocurrió offline.

Validación adicional: `RestAlert.test.mjs` comprueba reconexión sin repetición de avisos viejos, cancelación, extensión y respuestas tardías; `Notifications.test.mjs` comprueba filtros de recepción del descanso; `Sounds.test.mjs` verifica duración, visibilidad y silencio. Las pruebas .NET comprueban hora de entrega, caducidad, cancelación, exclusión de límites diarios y ausencia de reintentos. La integración SQL comprueba el dispositivo destinatario, el registro de cancelación, las peticiones atrasadas y que no se intente enviar un descanso cancelado. La prueba de Chrome a 375 px verifica que no hay desborde, el estado offline, Omitir y el fin del contador. No se envió un push real a un teléfono físico.

Publicación de este cambio: subir **backend y frontend**. Conservar el `web.config` con VAPID. **No ejecutar otra migración SQL** si ya está aplicada `NotificationsAndAutomaticReports`.
## Cruces amplios y primeras observaciones

Desde esta ampliación, la revisión semanal puede guardar dos tipos de resultados: hallazgos que superaron los controles estadísticos y **primeras comparaciones descriptivas**. Estas últimas requieren seis fechas coincidentes y dos grupos de al menos tres observaciones. El corte se calcula con valores reales de la primera medida, sin repartir un mismo valor entre ambos grupos. Se muestran medias, cantidades y los registros de respaldo; no se afirma que exista un patrón confirmado. La elección prioriza tema y cantidad de registros, no el mayor efecto encontrado. No se presentan como observación inicial los pares que ya superaron el análisis estadístico de esa misma revisión.

Se evalúan todos los cruces permitidos y se seleccionan hasta seis comparaciones descriptivas para que el reporte sea legible. Se evita repetir el mismo par durante catorce días para dar lugar a otros temas en revisiones posteriores. Solo se genera un aviso resumen de las nuevas comparaciones, con independencia del número de tarjetas. Los patrones mantienen un máximo de ocho hallazgos y un intervalo de 28 días por par. La corrección de comparaciones múltiples incluye todas las pruebas elegibles, incluso las débiles o inconsistentes (estas reciben p=1 sin gastar permutaciones). La revisión usa un comprobante de versión 2 para que las cuentas que ya habían sido revisadas por el algoritmo anterior puedan aprovechar la ampliación una vez durante su semana actual.

La pantalla muestra cuántas medidas y cruces tienen datos, días registrados de pasos/comidas/entrenamiento/sueño/agua y cuántos pares/período faltan en los cruces más próximos. Se distinguen muestras suficientes para evaluar de patrones efectivamente encontrados. Un día con comidas anotadas puede estar incompleto: los promedios corresponden al diario registrado, no necesariamente al consumo real total.

Compatibilidad: la PWA nueva pide `GET /api/notifications/reports?includeComparisons=true`. El endpoint sin esa opción conserva los tipos anteriores para que las versiones instaladas previas no fallen al dibujar una observación nueva. Los registros y reportes existentes se conservan. Para ver las tarjetas nuevas se publican backend y frontend; **no requiere otra migración SQL**.

Validación: pruebas de reglas de cruce, exclusión de relaciones incorporadas en fórmulas, todos los ejercicios, grupos descriptivos sin rellenar fechas, ventanas semanales sin solapamiento y corrección sobre muchas comparaciones. La integración SQL aislada generó reportes de ambos tipos y verificó pasos/comidas, idempotencia, CSRF, cuentas separadas y respuesta compatible con el cliente anterior. Revisión visual con Chrome a 375, 430 y 820 px, sin desbordes. Hubo además una auditoría separada de solo lectura de los datos de la cuenta solicitada; no guardó reportes ni ejecutó envíos en producción.