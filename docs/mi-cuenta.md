# Mi cuenta

El ícono de usuario de la barra superior abre Mi cuenta. En computadora también se puede entrar desde el nombre de usuario al pie de la barra lateral. Cerrar sesión está dentro de esta pantalla.

Para cambiar la contraseña se pide la actual, una nueva de 10 a 128 caracteres y su confirmación. Se necesita conexión. Las contraseñas no se guardan en IndexedDB ni se agregan a los registros pendientes. Los campos se vacían al salir de la pantalla, al cerrar la página o después del cambio.

La API verifica autenticación, cuenta esperada, token antifalsificación, contraseña actual y confirmación. Limita los intentos y actualiza únicamente el hash con PasswordHasher de ASP.NET Core, con una comparación contra el hash anterior para evitar cambios simultáneos. No necesita cambios en el modelo ni una migración SQL.

La cookie lleva una versión derivada del hash, dentro del ticket cifrado de autenticación. El servidor la valida para rechazar cookies anteriores después de cambiar la contraseña. La sesión que hace el cambio recibe una cookie nueva; las otras sesiones web deberán iniciar sesión al conectarse. El cambio no revoca por sí solo los consentimientos OAuth de Connect.

Al publicar esta actualización, las cookies anteriores que no tienen versión deben iniciar sesión una vez. Los datos y los pendientes sin conexión continúan asociados a su cuenta.
