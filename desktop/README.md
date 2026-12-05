# Ritmo para Windows

Cliente de escritorio para Windows 10/11 x64. El instalador se genera en `bin/Desktop/Ritmo-Instalar-1.6.0.exe`, crea accesos en Inicio y escritorio e incluye el motor de ejecución; el usuario no tiene que instalar Node.js ni .NET.

La versión 1.6.0 incorpora «Al día» y «Guardados» en las comparaciones de progreso. Incluye el mismo frontend publicado en la web: datos disponibles hasta ayer, actualización al volver a la app y conservación de los reportes históricos. Requiere el backend `Ritmo-Backend-Comparaciones-Al-Dia.zip`; si el servidor aún es anterior, permite ver los guardados y explica la actualización pendiente. Se instala sobre la versión anterior conservando el perfil. La preparación y verificación del instalador no ejecuta Electron ni el instalable. Ver `docs/Current-Comparisons.md`.

La versión 1.5.0 incorpora las metas de macros proporcionales al presupuesto diario, incluidas las operaciones offline, y la validación de la energía del reparto base. En Objetivos se muestran porcentajes, suma de calorías y la acción «Adaptar a mi meta». No cambia automáticamente el mantenimiento, déficit ni créditos. El backend actualizado refuerza la validación para API/Connect y calcula metas de historial/notificaciones. Ver `docs/Macro-Targets.md`.

La versión 1.4.0 suma una barra inferior exclusiva de pantalla completa: Inicio, Nutrición, Agua, Entreno, notificaciones, preferencias, reloj local, conexión y un botón para volver al modo ventana. Reserva 88 px fuera de la vista web; no superpone controles a formularios o entrenamientos. La navegación usa las secciones existentes sin recargar y se bloquea ante un diálogo abierto o un formulario con cambios sin guardar. Los controles se desactivan si no hay sesión. La sección activa acompaña los cambios de ruta de la app. Es una modificación del cliente de Windows; no requiere publicar el frontend web ni cambiar el backend.

La validación 1.4.0 incluye 17 pruebas unitarias y el código real de navegación ejecutado con un DOM de prueba: rutas permitidas, protección de ediciones, origen de confianza, reserva del área inferior y conservación de la vista. Chrome headless verifica la barra a 800, 1024, 1380 y 1920 px, sus controles, estado de sesión, selección, reloj, mensajes y salida. Se usa un puente simulado; no se abre Electron ni se activa pantalla completa en Windows durante estas pruebas. Resultados: `bin/Desktop/verification/dock-unit-results.txt` y `dock-ui-1.4.0.json`.

La versión 1.3.0 agrega pantalla completa sin bordes: botón de la barra superior o F11; F11/Esc vuelve al modo ventana. La vista web ocupa toda el área en pantalla completa y no se recarga, por lo que mantiene formularios y entrenamientos. Se conserva la preferencia al volver a abrir; el arranque oculto nunca activa pantalla completa por sí solo.

La bandeja está presente durante toda la ejecución, con un GUID estable e independiente del de desarrollo. Un clic abre Ritmo y el menú permite cambiar de modo o salir. La X siempre oculta la ventana; se retiró la opción de terminar el proceso al cerrarla. Windows controla si el icono está visible o en el desbordamiento «^»: se puede arrastrar al reloj o activarlo desde Personalización → Barra de tareas → Otros iconos de la bandeja del sistema. Las preferencias incluyen un acceso a esa página; no se modifica el registro de Windows ni se reinicia Explorer.

La versión 1.2.0 actualiza el diario cada 20 segundos y al volver a la ventana, sin recargar la página. También incluye el botón «Actualizar datos» junto a la fecha y el gesto de tirar hacia abajo en pantallas táctiles. Espera durante ediciones, entrenamientos abiertos y escrituras pendientes. Conserva filtros, acordeones y desplazamiento; el agua se actualiza en su medidor. Alcance y validación en `docs/Desktop-AutoRefresh.md`.

La versión 1.1.0 incluye la revisión UX/UI del diario, navegación mobile de cinco destinos, biblioteca con favoritos/recientes por cuenta, espacio de entrenamiento dedicado y avance de ejercicios coordinado con el viewport móvil. Detalles en `docs/UX-UI-1.1.0.md`.

La versión 1.0.1 fija la identidad y el recurso del icono de cada ventana en Windows. Las ejecuciones de desarrollo usan otro AppUserModelID/ToastActivatorCLSID para que sus iconos de Electron no contaminen la identidad del producto instalado.

## Uso

1. Ejecutar el instalador e iniciar sesión con la cuenta habitual de Ritmo.
2. En la barra superior, abrir **Avisos de escritorio** y activar **Avisos en esta computadora**.
3. Elegir **Probar un aviso**. Windows puede enviarlo al centro de notificaciones si está activado No molestar.
4. La X oculta la ventana y Ritmo sigue recibiendo novedades. Para finalizar el proceso: icono junto al reloj → **Salir de Ritmo**.
5. **Abrir al iniciar Windows** es opcional y está desactivado inicialmente. El arranque automático queda oculto y no toma el foco.

La sesión se conserva en un perfil propio de Chromium con cookies HttpOnly persistentes. Es independiente de la sesión del navegador; hay que iniciar sesión una vez en la aplicación. Se respetan la caducidad, revocación y cambios de contraseña del servidor.

## Funcionalidad y límites

- Misma interfaz real de Ritmo, incluida en el instalador. API mediante el dominio público existente `https://ritmou.netlify.app/api/`; no hay SQL, contraseñas de base de datos, claves VAPID ni tokens de Netlify dentro del ejecutable.
- Datos consultados, cachés, cola de operaciones y borradores usan el mismo flujo offline de la PWA. El primer inicio de sesión y la descarga de los datos requieren conexión.
- Novedades, recordatorios, reportes automáticos y cambios sociales se consultan cada 20 segundos mientras el proceso está abierto, incluso con la ventana oculta. Los trabajos automáticos siguen dependiendo del backend y su configuración.
- Avisos nativos de Windows con acceso a la sección correspondiente, sin recargar el diario. Se respetan categorías, silencio, zona horaria, privacidad de la pantalla bloqueada y límite diario. La activación del escritorio es local y no activa/desactiva los celulares. Los cambios sociales usan esta activación y los mismos límites de silencio/privacidad.
- El descanso se agenda en el proceso principal por fecha de finalización; cancelar o extender reemplaza el aviso anterior. Funciona sin internet con una sesión previamente identificada y el proceso ejecutándose, incluso con la ventana oculta o Windows bloqueado. No se promete despertarla desde suspensión ni avisar con la computadora apagada o tras **Salir de Ritmo**. Se descartan descansos atrasados más de 90 segundos.
- Consentimiento, deduplicación y estado aislados por cuenta. Cerrar sesión cancela el descanso y cierra los avisos activos de esa cuenta. Activar no reproduce avisos viejos del buzón.
- Windows puede silenciar carteles/sonidos por No molestar, juegos a pantalla completa o permisos del sistema. La app no abre ni enfoca ventanas al recibir un aviso; solamente al hacer clic en él.
- El frontend queda fijado a esta versión del instalador; actualizar la web no actualiza automáticamente el frontend del escritorio. Las nuevas versiones se instalan sobre la anterior conservando el perfil. No se implementó un actualizador automático ni se configuró firma Authenticode: Windows puede mostrar una advertencia de editor desconocido.

## Arquitectura

Electron 45.5.0 + electron-builder 26.18.0/NSIS. `main.cjs` coordina ventana, bandeja, sesión HTTP, puente y notificaciones. `policy.cjs` implementa decisiones comprobables; `window-mode.cjs` coordina pantalla completa, tamaño de la vista, teclas locales y cierre a la bandeja; `rest-timer.cjs` administra plazos sin depender del renderizador; `store.cjs` persiste preferencias; `social-notices.cjs` detecta cambios. `preload.cjs` expone solamente tres operaciones específicas, sin IPC genérico, shell ni acceso al disco. Los nuevos controles de ventana pertenecen al puente local `ui-preload.cjs` y no se exponen al frontend web.

El protocolo HTTPS de la sesión sirve únicamente un inventario exacto de recursos públicos empaquetados y reenvía `/api/` al dominio permitido mediante el contenedor de cookies del mismo perfil. No utiliza un servidor local ni desactiva TLS. Los renderizadores tienen sandbox, aislamiento de contexto y Node deshabilitado. Se validan remitente y frame de IPC, se bloquean webviews, descargas y navegación privilegiada, y los enlaces externos HTTPS se abren en el navegador. Se deshabilitan funciones de Node/depuración en el ejecutable empaquetado.

## Desarrollo y compilación

Desde `desktop`, con Node.js/npm:

```sh
npm ci
npm test
npm run dist
```

`prepare:web` copia solo archivos públicos desde `wwwroot`. El empaquetado usa una lista explícita de archivos; no incluye pruebas, perfiles, herramientas, configuración del backend o archivos privados. No modifica el esquema SQL ni exige publicar el backend o Netlify.

## Validación

Para 1.3.0, pruebas sin interfaz del controlador de ventana: transición de ida/vuelta, vista sin recreación, persistencia solo después del evento nativo, arranque oculto, atajos sin repetición, eliminación de listeners, compatibilidad de preferencias y cierre/fin explícito. La barra y las preferencias se comprueban con Chrome headless y un puente simulado. No se activa una ventana nativa de Electron ni se prueba la transición visual de Windows durante esta entrega para no interrumpir otras aplicaciones abiertas.

- Pruebas de política de origen, privacidad, horarios, deduplicación, límites, cambios sociales, cancelación/extensión de descansos e aislamiento de cuentas.
- Prueba real con Electron y una base SQL local de demostración: login real, recuperación de sesión después de cerrar el proceso, API autenticada/CSRF, navegación offline, temporizador con ventana oculta, cancelación, logout y bandeja.
- El sistema Windows aceptó los avisos nativos durante la prueba visual. Esto no garantiza que el usuario vea un cartel si Windows los silencia.
- Capturas y resultado de la comprobación: `bin/Desktop/verification/`. No se modificaron datos de producción.

La prueba integrada es exclusiva del código de desarrollo (`RITMO_DESKTOP_TEST=1`) y apunta únicamente al fixture local en `127.0.0.1:5117`. Por defecto no muestra ventanas ni avisos. La comprobación visual requiere además `RITMO_DESKTOP_VISUAL_TEST=1`. El ejecutable distribuido no contiene el módulo de pruebas y no acepta cambiar el backend mediante variables de entorno.

Referencias: [seguridad de Electron](https://www.electronjs.org/docs/latest/tutorial/security), [notificaciones de Windows](https://www.electronjs.org/docs/latest/tutorial/notifications), [sesión HTTP y protocolos](https://www.electronjs.org/docs/latest/api/session), [pantalla completa](https://www.electronjs.org/docs/latest/api/browser-window#winsetfullscreenflag), [bandeja](https://www.electronjs.org/docs/latest/api/tray), [visibilidad de iconos en Windows](https://support.microsoft.com/en-us/windows/experience/personalization/customize-the-taskbar-in-windows), [instalador NSIS](https://www.electron.build/docs/nsis/).
