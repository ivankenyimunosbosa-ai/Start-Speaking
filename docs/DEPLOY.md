# Despliegue de la base

1. Instala Git, Docker y Compose en el servidor. Configura el DNS del dominio para apuntar al servidor. Abre TCP 80 y 443.
2. Clona el repositorio y crea un `.env` local en su raíz.
3. Define `DOMAIN`, `APP_NAME` (opcional), `POSTGRES_PASSWORD`, `DATABASE_URL` y `JWT_SECRET`. Usa secretos aleatorios. La URL de PostgreSQL debe usar el host `postgres` y codificar caracteres reservados de la contraseña. Configura `SMTP_URL` y `SMTP_FROM` para enlaces mágicos.
4. Ejecuta `docker compose up -d --build`. El servicio de migración debe finalizar correctamente antes de iniciar la API.
5. Comprueba `https://<dominio>/api/health` y abre la web.

La base requiere completar la provisión de administradores, backups automáticos, worker y publicación en GHCR antes de un despliegue del producto.
