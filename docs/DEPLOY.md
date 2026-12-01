# Despliegue en un servidor propio

## Preparar el servidor

1. Prepara un servidor Linux con Git, Docker Engine y el complemento Compose. Crea un usuario de despliegue capaz de ejecutar Docker. Conserva el acceso operativo fuera de la aplicación.
2. Apunta el DNS del dominio al servidor. Abre TCP 80 y 443. Caddy solicita y renueva el certificado HTTPS.
3. Prepara un directorio para el proyecto, por ejemplo `/opt/start-speaking`. Clona el repositorio si vas a compilar en el servidor.
4. Copia `infra/production.env.example` a `.env` y restringe su lectura al usuario de despliegue. Define DOMAIN, POSTGRES_PASSWORD, DATABASE_URL y JWT_SECRET. Usa un secreto aleatorio para JWT_SECRET. Codifica los caracteres reservados de la contraseña en DATABASE_URL.
5. Define las credenciales de voz y texto del proveedor para probar Hablar. Configura SMTP para enlaces mágicos e invitaciones. Para habilitar avisos web, genera un par VAPID y configura WEB_PUSH_PUBLIC_KEY, WEB_PUSH_PRIVATE_KEY y WEB_PUSH_SUBJECT. Para móvil, configura el proyecto EAS y sus credenciales APNs y FCM, y activa EXPO_PUSH_ENABLED. Las demás opciones pueden añadirse después desde la consola o desde el entorno.
6. Sube el archivo de privacidad y los términos como valores de PRIVACY_NOTICE y TERMS_NOTICE. La aplicación muestra un texto pendiente mientras esos valores estén vacíos.

## Arranque manual

```bash
docker compose build api web
docker compose up -d --wait postgres redis
docker compose run --rm migrate
docker compose up -d --no-build --wait api web worker proxy backup
```

Comprueba `https://<dominio>/api/health` y abre la web. El servicio de migración se ejecuta antes de iniciar la API y el worker. Los contenedores PostgreSQL y Redis solo son accesibles desde la red de Compose.

## Crear la cuenta de administración

Genera un secreto TOTP base32 en un entorno seguro y añádelo a tu autenticador. Establece ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_TOTP_SECRET y, opcionalmente, ADMIN_NAME en el entorno de la sesión del servidor. Ejecuta:

```bash
docker compose run --rm -e ADMIN_EMAIL -e ADMIN_PASSWORD -e ADMIN_TOTP_SECRET -e ADMIN_NAME api \
  pnpm --filter @start/api admin:provision
```

Accede a Administración con esa cuenta y el código TOTP. Al reprovisionar una cuenta se revocan sus sesiones anteriores.

## GitHub Actions y GHCR

El workflow Release publica dos imágenes etiquetadas con el SHA de `main`. El worker y las migraciones usan la imagen de API. Para activar el despliegue, configura las variables del repositorio DEPLOY_HOST, DEPLOY_USER y DEPLOY_PATH y los secretos DEPLOY_SSH_PRIVATE_KEY y DEPLOY_KNOWN_HOSTS. Obtén la huella del servidor por un canal de confianza. Para imágenes privadas, autentica previamente al usuario de despliegue en GHCR con permiso de solo lectura.

El workflow carga la configuración de Compose, Caddy y los scripts, descarga las imágenes, verifica una copia de PostgreSQL, ejecuta las migraciones y comprueba la salud de API y web. Sin DEPLOY_HOST, GitHub publica las imágenes y omite el paso SSH.

## Copias y restauración

El servicio backup guarda un dump de PostgreSQL cada 24 horas en el volumen `postgres-backups`. BACKUP_RETENTION_DAYS controla el borrado de copias antiguas. Copia esos archivos a un almacenamiento separado y prueba la restauración en una base aislada. Para inspeccionar un dump ejecuta `pg_restore --list <archivo>`. Para restaurar, crea una base vacía, aplica `pg_restore --exit-on-error --no-owner --dbname <base> <archivo>` y comprueba acceso, permisos y migraciones antes de cambiar el tráfico.

## Móvil y PWA

En el perfil production de EAS define EXPO_PUBLIC_API_URL con `https://<dominio>/api`, EXPO_PUBLIC_EAS_PROJECT_ID, EXPO_PUBLIC_IOS_BUNDLE_ID y EXPO_PUBLIC_ANDROID_PACKAGE. Vincula el proyecto a tu cuenta de Expo y configura las credenciales de las tiendas.

```bash
cd apps/mobile
eas build --profile production --platform all
eas submit --profile production --platform ios
eas submit --profile production --platform android
```

Distribuye las compilaciones de prueba mediante TestFlight y la pista interna de Google Play. Prueba el micrófono, la grabación por turnos y los avisos en dispositivos físicos. Para instalar la PWA, abre la web por HTTPS y usa la opción de instalación de tu navegador. En iOS, añade la web a la pantalla de inicio antes de activar Web Push.
