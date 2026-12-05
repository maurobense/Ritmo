# Registro de agua

La tarjeta **Tu agua de hoy** en Nutrición abre un espacio propio, fuera de las pestañas de alimentos y recetas. Permite sumar 150, 250 o 500 ml, agregar otra cantidad o reemplazar el total del día. La última carga puede deshacerse. El personaje y el líquido permanecen montados: el nivel y el contador cambian gradualmente, con un guiño y pequeñas gotas al sumar. Se respetan la preferencia de movimiento y los tamaños de pantalla móviles. Si falla el guardado, vuelve al valor confirmado. Los siete días anteriores permiten abrir y corregir otra fecha.

Las cantidades personalizadas se cargan en un panel modal. Su altura sigue el espacio visible (`visualViewport`) para mantener el campo y Guardar por encima del teclado; las acciones quedan fuera del área desplazable del formulario. Cancelar conserva el total y devuelve el foco al botón de origen. El personaje sigue montado detrás del panel.

Mientras una escritura se está enviando automáticamente con conexión, no se muestra como un pendiente que requiera acción del usuario. La operación sí queda persistida antes de enviarse. Si se pierde la conexión o falla el envío, el aviso de pendiente vuelve a estar disponible. Esto evita los saltos de altura del aviso durante un guardado normal.

Las metas se configuran en **Objetivos**, independientes de las calorías y los macros. Son fechadas: un cambio no reescribe metas anteriores. Valores iniciales editables: 2.000 ml de base, 500 ml por hora de entrenamiento y 25 ml por cada 1.000 pasos de caminata fuera del cardio registrado. Se puede desactivar cada extra poniéndolo en cero.

La meta del día se calcula al consultar el diario, usando las sesiones y los pasos registrados de esa fecha. Editar o eliminar una sesión vuelve a calcularla; no acumula extras repetidos. Los pasos estimados del cardio se restan del total de pasos antes de calcular la caminata. Los extras se limitan a 2.000 ml por entrenamiento y 1.000 ml por pasos **por día**, como límites de la estimación, no como límites fisiológicos. El agua consumida nunca se incrementa automáticamente.

Estos coeficientes son referencias de producto editables, no una fórmula clínica validada para necesidades individuales. La posición del [ACSM sobre ejercicio y reposición de líquidos](https://pubmed.ncbi.nlm.nih.gov/17277604/) destaca la necesidad de individualizar la reposición. Las pérdidas de sudor dependen del ambiente y de la persona; alimentos y otras bebidas también aportan agua. La pantalla explica esta diferencia y no anima a beber de golpe para completar una barra.

## Persistencia y guardado sin conexión

- `WaterIntakes`: clave `(UserId, Day)`, total en ml y meta capturada al cargarlo.
- `WaterGoals`: clave `(UserId, Day)`, base, extra por hora y extra por 1.000 pasos. Se usa la última meta vigente para cada fecha.
- `PUT /api/water/{day}` guarda un **total absoluto**, para que reenviar un pendiente no duplique vasos.
- `PUT /api/water-goals/{day}` guarda la configuración fechada.
- `GET /api/water-history/{through}` devuelve los días registrados de la semana con sus metas recalculadas.
- `GET /api/day/{day}` incluye `water`, `waterGoal`, `waterTarget` (desglose) y `waterTargetMl`.

El registro y las metas usan la cola persistente del teléfono, comprobación de conflictos e identificadores de operación existentes. Las cargas sucesivas del mismo día se agrupan si aún no se enviaron. El cálculo local replica el cálculo del servidor para mostrar la meta al registrar actividad sin internet.

## Publicación

Migraciones aditivas: `DailyWaterIntake` y `AdaptiveWaterGoals`. Publicar el backend antes del frontend. No se cambian objetivos nutricionales, registros de comidas ni entrenamientos existentes.
