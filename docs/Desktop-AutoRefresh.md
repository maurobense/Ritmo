# Actualización del diario en PC — 1.2.0

El cliente de Windows y los navegadores de PC consultan el diario cada 20 segundos mientras la ventana está visible y hay conexión. También consultan al volver a la ventana, recuperar conexión o cerrar un editor. No se recarga el documento y no se abre ni enfoca ninguna ventana.

Se comparan el día seleccionado, el catálogo, el progreso y el historial del período visible. La vista solo se actualiza cuando los datos cambian. Se conservan el desplazamiento, los acordeones y los filtros locales de la biblioteca. El agua actualiza su medidor sin desmontar el personaje.

La consulta espera mientras hay un diálogo, un campo enfocado, una escritura en curso o registros pendientes de enviar. No reemplaza un entrenamiento abierto ni su borrador. Las respuestas se descartan si cambian la cuenta, el día, la sección o la revisión de escrituras locales durante la petición. Una falla de conexión conserva la pantalla y permite reintentar automáticamente.

El alcance es el diario, las bibliotecas propias, las sesiones, el progreso y Wellness. Connect, objetivos, cuenta, planificación semanal y las bibliotecas de comunidad/compartidas conservan sus flujos actuales; amigos y notificaciones ya tienen su propia actualización. Es consulta periódica, no WebSockets.

No requiere cambios de backend ni de base de datos. La aplicación instalada necesita el instalador 1.2.0, porque sus archivos web están incluidos en el ejecutable. Una publicación web por sí sola no actualiza ese paquete.

En celular se puede tirar hacia abajo desde el inicio de la página y soltar para actualizar. El indicador muestra el gesto, la consulta y su finalización. Los arrastres horizontales, los gestos cortos y los que empiezan a mitad de página conservan el desplazamiento normal. También hay un botón «Actualizar datos» junto a la fecha, disponible en celular y PC.

La actualización manual permite traer objetivos y planificación mientras no haya cambios sin guardar; también actualiza comunidad, recetas compartidas, amigos, novedades y reportes mediante sus controladores existentes. No solicita recargar el documento ni envía los registros pendientes del modo offline. Las consultas manuales del diario requieren una respuesta de red y no presentan la caché como si fuera una consulta exitosa. Sin conexión se mantiene la vista local. Los formularios modificados bloquean la actualización para no perder cambios.

Validación: pruebas unitarias de frecuencia, datos sin cambios, edición durante una petición, aislamiento de cuenta/día, escrituras concurrentes, pausa y recuperación de red. Pruebas integradas en Chrome sin interfaz con una base SQL local de demostración; no se modifican datos de producción ni se ejecuta la aplicación de Windows instalada.
