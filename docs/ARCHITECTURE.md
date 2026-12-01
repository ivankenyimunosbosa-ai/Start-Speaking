# Arquitectura de Start-Speaking

El nombre comercial se configura mediante variables de entorno. Start-Speaking identifica el repositorio.

## Aplicaciones y datos

- NestJS ofrece autenticación, permisos y REST. Los clientes web y móvil utilizan el mismo contrato Zod.
- Next.js sirve las entradas `/app`, `/empresa` y `/admin`. Expo Router ofrece la entrada de empleado para iOS y Android.
- PostgreSQL es la fuente de verdad. Prisma versiona el esquema y las migraciones. Redis y BullMQ gestionarán trabajos de avisos, noticias y ranking.
- pnpm y Turborepo coordinan las aplicaciones y los paquetes compartidos. Los textos se organizan por idioma y los tokens viven en `packages/ui`.

## Identidad y aislamiento

User representa una cuenta. Membership vincula a una cuenta con una empresa mediante uno o ambos roles de empresa. Las consultas de empresa filtran por empresa activa y los filtros se validan a partir de la identidad autenticada. El rol global SUPER_ADMIN exige un segundo factor TOTP. El acceso de soporte se auditará.

Las credenciales se protegen con Argon2id. El JWT de acceso es de corta duración. Los tokens de refresco se rotan mediante una actualización atómica y los enlaces mágicos son de un solo uso. Los tokens persistentes se guardan como hashes. El navegador guarda la sesión en cookies HttpOnly de mismo origen. El cliente móvil usa almacenamiento seguro. Las invitaciones definirán los roles en la fase de onboarding.

## Dominios

| Dominio | Entidades y relaciones |
| --- | --- |
| Organización | Company tiene Team, Membership, Invite y solicitudes de alta. Account y empresa se relacionan mediante Membership. |
| Personalización | EmployeeProfile y Schedule pertenecen a User. El horario usa una zona IANA. |
| Práctica | ConversationSession tiene ConversationTurn y SessionFeedback. Term y UserTerm representan vocabulario y repasos. |
| Noticias | NewsSource tiene NewsArticle. NewsInteraction registra acciones de User sobre un artículo. |
| Evaluación | Quiz tiene QuizQuestion y QuizAttempt. QuizAnswer registra una respuesta del intento. |
| Actividad | ActivityEvent origina apuntes en PointsLedger. LeaderboardSnapshot conserva el histórico por empresa o equipo. |
| Avisos | NotificationTemplate, ScheduledNotification y DeviceToken registran plantillas, entrega y dispositivos. |
| Administración | ScoringConfig conserva pesos configurables. AuditLog registra acciones sensibles. |

El mapa de flujos de `docs` guía la navegación. El encargo escrito prevalece donde difiere del PDF: Google y Microsoft quedan para una fase posterior y las solicitudes de empresa requieren aprobación.

## Integraciones y despliegue

El backend construirá las instrucciones de conversación a partir del modo, escenario y perfil. La interfaz AiProvider permitirá usar voz Realtime con credenciales efímeras y un modo STT, LLM y TTS por turnos. Las claves viven en el backend. El audio se procesa con consentimiento y su almacenamiento está desactivado por defecto. El panel de empresa consume métricas y no accede a transcripciones, audios ni correcciones individuales.

Caddy, PostgreSQL, Redis y contenedores OCI permiten desplegar el sistema en un servidor propio. El dominio, proveedor, credenciales, políticas, fuentes y reglas comerciales se proporcionarán mediante configuración. Las fases de producto se desarrollan en ramas revisables.

## Incorporación de empleados

El asistente de cuatro pasos guarda cada paso en la cuenta y permite retomarlo en web o móvil. Se puede practicar sin pertenecer a una empresa. Los enlaces de invitación son de un solo uso, caducan y se guardan por hash. Para aceptar una invitación dirigida a una dirección concreta, el empleado primero verifica esa dirección mediante un enlace por correo. La primera verificación invalida la contraseña provisional y las sesiones abiertas de esa cuenta. La persona conserva el acceso por enlace, con lo que una contraseña elegida por un tercero antes de verificar el correo no adquiere permisos corporativos. Si el dominio verificado identifica una sola empresa activa, se concede el rol de empleado. Las solicitudes de alta requieren una decisión del administrador de plataforma y quedan auditadas.

## Práctica de conversación

El navegador negocia WebRTC con una credencial efímera. El flujo alternativo procesa cada grabación en memoria, transcribe el audio, obtiene una respuesta del tutor y sintetiza su voz. Expo usa grabación por turnos y archivos temporales de caché durante la grabación y reproducción. La API solo acepta operaciones sobre sesiones del propietario y genera el contexto a partir del perfil, el escenario y las correcciones recientes. El sistema guarda el consentimiento por sesión, las transcripciones y el resumen privado. Una limpieza programada elimina los textos y correcciones al vencer la retención. Las métricas futuras del ranking deberán basarse en actividad de habla verificada por el servidor.

La transcripción permite señalar correcciones de idioma y vocabulario. Una evaluación de pronunciación requiere información acústica y un proveedor apto para evaluarla. La API conserva el campo para ese resultado.

## Operación y datos personales

El ranking aplica pesos y topes a eventos verificables y guarda una instantánea por periodo y ámbito. Para voz Realtime, el servidor observa el intervalo de habla y un resultado de transcripción del mismo segmento. En grabaciones por turnos, se usan segmentos temporizados cuando el modelo los ofrece. Ningún audio de usuario se escribe en la base de datos. El portal de empresa consulta métricas de actividad asociadas a su empresa al registrar el evento.

La exportación de cuenta selecciona los datos propios y excluye credenciales y tokens. El borrado elimina las filas relacionadas y las referencias personales en instantáneas de ranking. Las copias anteriores caducan según la retención del servidor. La PWA solo conserva una página pública para el estado sin conexión. El servidor aplica las migraciones y valida una copia antes de cada actualización automática.
