# Start-Speaking

Repositorio de la aplicación de inglés hablado para ingenieros. Incluye una web instalable, la app Expo para iOS y Android y los paneles de empresa y administración. El backend usa PostgreSQL y el worker usa Redis.

## Desarrollo local

Necesitas Node.js 24, pnpm 11.25.0 y Docker con Compose.

1. Ejecuta `pnpm install --frozen-lockfile` y `docker compose -f docker-compose.dev.yml up -d --wait`.
2. Copia `.env.example` a `apps/api/.env`. Genera `JWT_SECRET` con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` y elige `DEMO_PASSWORD` y `DEMO_TOTP_SECRET` para la demo.
3. Ejecuta `pnpm db:migrate` y `pnpm db:seed`.
4. Para usar HTTP local, crea `apps/web/.env.local` con `SECURE_COOKIES=false`. Ejecuta `pnpm build`. En dos terminales, ejecuta `pnpm --filter @start/api start` y `pnpm --filter @start/web dev`.
5. Abre http://localhost:3000. Las cuentas de ejemplo son `empleado1@example.test`, `empresa@example.test` y `admin@example.test`. Administración también requiere el código de un autenticador TOTP con el secreto de la demo.

Para móvil, define `EXPO_PUBLIC_API_URL` en `apps/mobile/.env` con la dirección de la API accesible desde el dispositivo y ejecuta `pnpm --filter @start/mobile dev`. Usa un emulador o un cliente Expo compatible con la versión del proyecto.

## Verificación

Ejecuta `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build`. Para Playwright, instala Chromium con `pnpm --filter @start/web exec playwright install chromium` y ejecuta `pnpm --filter @start/web test:e2e`.

Consulta [la arquitectura](docs/ARCHITECTURE.md) y [el despliegue](docs/DEPLOY.md).

## Práctica por voz

Configura las variables OPENAI de `.env.example` en la API con los modelos y una voz disponibles para tu cuenta. En «Hablar», el navegador intenta Realtime y pasa a grabación por turnos si falla. La app móvil usa grabaciones por turnos. El micrófono web requiere HTTPS o localhost. La prueba de 30 segundos estima gramática y vocabulario a partir de la transcripción.

## Noticias de ingeniería

El seed incluye tres noticias ficticias, con sus fuentes desactivadas y marcadas como ejemplos. Define NEWS_ALLOWED_HOSTS con los nombres de dominio HTTPS de tus fuentes autorizadas. En Administración, añade una fuente RSS o JSON y prueba la ingesta. El formato JSON acepta una lista o un campo items con elementos que incluyen title, link, description y publishedAt.

## Ranking y avisos

El seed aplica pesos y topes de ejemplo. El ranking semanal y mensual usa la zona horaria de la empresa y las preferencias de alias. Los minutos de voz puntúan cuando el proveedor devuelve segmentos de habla verificables. Para el modo por turnos, activa OPENAI_STT_TIMESTAMPS solo si el modelo de transcripción admite verbose_json. En Realtime, el servidor solo puntúa segmentos con actividad de habla y transcripción observadas en la conexión de control del proveedor. Las transcripciones enviadas por el navegador sirven para el feedback.

Para probar el trabajo en segundo plano desde local, con Redis en marcha configura REDIS_URL y ejecuta pnpm --filter @start/api worker después de compilar. Los avisos web requieren VAPID. Configura EXPO_PUSH_ENABLED y el identificador público de EAS en el cliente móvil para permitir el registro de avisos nativos.

## Estado y pruebas

La CI ejecuta lint, TypeScript, unitarios, migraciones, seed, Playwright, exportación de Expo y un arranque de los contenedores con datos de prueba. Revisa docs/DEPLOY.md para configurar los proveedores, el servidor y las tiendas. Los textos legales, dominio, tarifas y marca comercial siguen siendo configurables. Las credenciales y los textos legales se cargan fuera del repositorio.
