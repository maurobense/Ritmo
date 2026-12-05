# Agua que responde al teléfono

La sección de agua permite activar «Mover con el celu» en dispositivos táctiles con orientación y transformaciones CSS compatibles, desde un contexto seguro. El control solicita permiso directamente al tocarlo cuando el navegador ofrece `DeviceOrientationEvent.requestPermission`; no abre permisos al cargar la página.

El movimiento usa beta y gamma para proyectar la gravedad sobre los ejes de pantalla, ajustándose al giro entre vertical y horizontal. La primera lectura válida define una referencia neutral. Un resorte amortiguado acerca el líquido a una inclinación de hasta 18 grados y una pequeña variación de altura visual. El llenado sigue dependiendo exclusivamente del agua registrada. El efecto no recarga ni vuelve a montar el personaje y no transmite ni guarda lecturas de sensores; solo recuerda la elección de activar o pausar en este dispositivo.

Se detienen sensores y frames al ocultar la app, salir de la sección, quedar fuera de vista o reducir las animaciones. Se vuelve a calibrar al retomar y al girar la pantalla. La preferencia propia de movimiento y la del sistema se respetan. Los frames solo se solicitan mientras el resorte se está asentando. Si se deniega el permiso o no llegan lecturas válidas, se conserva el registro de agua y el efecto normal. La ausencia de sensores tiene un tiempo máximo de espera de cuatro segundos.

Los archivos están incluidos en la caché de la PWA: después de cargar esta versión, el efecto no depende de una petición a internet. La disponibilidad del sensor y del permiso sigue dependiendo del navegador y el dispositivo.

Validación: 85 pruebas unitarias del frontend, incluidas proyección de orientación, posiciones sin datos, límites, calibración y estabilidad del resorte. Chrome headless ejecuta los componentes reales con lecturas y permisos simulados para comprobar activación por toque, denegación, falta de sensor, cambio de dirección, guardado de agua, pausa por visibilidad/animaciones, limpieza de listeners y anchos de 320, 390 y 820 px. No se ha probado con sensores físicos de un iPhone o Android.

Referencias: [Device Orientation and Motion, W3C](https://www.w3.org/TR/orientation-event/), [evento deviceorientation, MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/deviceorientation_event).
