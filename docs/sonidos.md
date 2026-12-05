# Sonidos de registro

Los registros nuevos de comidas tienen una confirmación de dos notas suaves. Las cargas positivas de agua usan tres burbujas cortas. Se generan con Web Audio; no se descargan archivos de audio y funcionan sin conexión cuando la aplicación está preparada.

En **Mi cuenta → Sonidos** se puede activar o silenciar, cambiar el volumen y probar ambos efectos. La preferencia se conserva en ese navegador/dispositivo (`ritmo.sounds.v1`), con volumen inicial del 60% de una salida atenuada.

`sounds.js` mantiene un único `AudioContext` y lo prepara desde el gesto de carga, antes de esperar la petición. La función de confirmación solo reproduce una vez y después de guardar, incluyendo un registro persistido en la cola local. No suenan las validaciones fallidas, las eliminaciones, el deshacer agua, ni el reenvío de registros que ya estaban pendientes. Connect reproduce una única confirmación cuando guarda comidas nuevas en un lote.

Al ocultar la aplicación se cancelan efectos y confirmaciones pendientes. También se descartan confirmaciones tardías de más de 15 segundos. Los errores de audio o las restricciones de reproducción del navegador no afectan el guardado. El navegador y la configuración de audio del dispositivo conservan el control de la salida.

Validación: pruebas unitarias de desbloqueo, repetición, silencio, persistencia y errores; renderizado con `OfflineAudioContext` para comprobar amplitud, duración y efectos distintos; pruebas en Chrome con gesto de usuario para la reproducción y controles de volumen; pruebas del flujo completo de registro y de una comida rechazada sin sonido.

Publicación: solo frontend. No requiere cambios de base de datos ni de backend.
