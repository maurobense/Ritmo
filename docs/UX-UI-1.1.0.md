# Ritmo · Revisión de experiencia 1.1.0

## Alcance implementado

- Navegación mobile con cinco destinos: Inicio, Nutrición, Entreno, Progreso y Connect. Las rutas existentes de Bienestar y Objetivos se mantienen: acceso contextual desde Progreso, Inicio y Mi cuenta. El escritorio conserva la barra lateral completa. Amigos, campana y cuenta siguen arriba.
- Inicio con saludo compacto, accesos rápidos, balance legible y entrenamiento del día con acción según estado. Los cálculos y metas no cambian. El desglose de créditos de actividad y la lista de ejercicios quedan disponibles al desplegarlos.
- Sistema visual compartido: `design-tokens.css` centraliza tema, tipografía y colores; `product.css` define densidad, controles, tarjetas, navegación y composición adaptable. Se retiraron las declaraciones de tema claro que la interfaz oscura sobrescribía.
- Nutrición con resumen compacto, agua en un acceso propio, biblioteca con búsqueda tolerante existente, pestañas cortas y detalles de ingredientes plegables. Los botones de compartir, favoritos y edición mantienen tamaños táctiles. El alimento se presenta como «Ocultar», coherente con la eliminación solo para el usuario que ya implementa el backend.
- Favoritos y recientes en alimentos/recetas, más sugerencias de esos elementos al registrar comidas. Son preferencias locales por cuenta y dispositivo, persistidas en localStorage; no se presentan como una lista sincronizada entre dispositivos. Solo se recuerda la referencia del alimento o receta, sin copiar diarios de otra cuenta. Las comidas manuales quedan fuera de recientes de biblioteca.
- Entrenamiento como espacio de pantalla completa, con acciones fijas y área de edición desplazable. Una serie abierta por defecto; las anteriores siguen presentes, resumidas y editables. Las superseries mantienen ambos ejercicios agrupados y un único tick por serie. Se preservan los modelos, identificadores, cargas, repeticiones y borradores existentes.
- Esfuerzo al finalizar cada ejercicio o superserie, con nota opcional desplegable. El cierre y la apertura del siguiente bloque esperan a que el viewport se estabilice; se posiciona el bloque debajo del descanso. Se evita enfocar controles de texto durante el avance táctil, se conserva el foco de teclado cuando corresponde y se anuncia el siguiente ejercicio. Una nueva interacción del usuario invalida el movimiento pendiente.
- Progreso, Bienestar y Reportes comparten navegación. Se mantienen las gráficas interactivas, unidades, períodos, evidencia y distinción entre observaciones y asociaciones estadísticas; no se alteran umbrales ni cálculos.
- Estados de carga con esqueletos neutrales, sin números simulados; formularios y estados vacíos coherentes. Safe areas, preferencias de movimiento reducido, navegación por teclado y tamaños táctiles conservados.
- Caché PWA actualizada a shell v31 / módulos v48, con los nuevos recursos incluidos. No se fuerza una recarga durante un entrenamiento.

## Datos, backend y distribución

No hay cambios de esquema, migraciones ni escrituras en producción. Las pruebas usan exclusivamente una base SQL local de demostración. La web necesita publicar el nuevo paquete del frontend. La aplicación Windows incluye estos recursos y se actualiza instalando Ritmo 1.1.0 sobre la versión anterior, conservando su perfil y sesión. No se publicó automáticamente en Netlify ni se reemplazó la instalación que estaba abierta.

## Verificación

Pruebas unitarias de navegación, importación, búsqueda, temporizadores, persistencia de preferencias por cuenta, cancelación de desplazamientos y cola offline. Pruebas del navegador real en modo headless para 360, 390, 768 y 1440 píxeles, con comprobación de desbordamientos y errores de ejecución. Flujo real de esfuerzo → siguiente ejercicio, tick compartido, conservación de cargas y recuperación del borrador al cerrar/reabrir.

Los resultados y capturas están en `bin/product-ui/`. Las pruebas de tamaño y viewport no sustituyen una comprobación física en Safari/iPhone: no se afirma haberla realizado. Las pruebas no abrieron ventanas ni cambiaron el foco de otras aplicaciones.
