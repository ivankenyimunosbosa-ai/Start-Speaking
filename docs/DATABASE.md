# Database — Start Speaking (entregable E)

**Estado: PROPUESTA (v0.1).** Postgres en Supabase. Todas las tablas con **RLS activado**. Migraciones SQL versionadas en `supabase/migrations/`.

## Modelo entidad-relación

```
auth.users 1─1 profiles ─┬─< sessions ─┬─1 session_summaries
                         │             ├─< quizzes ─< quiz_questions
                         │             │            └─< quiz_attempts >─ profiles
                         │             └─< session_sources >─ document_chunks
                         ├─< xp_transactions (>─ sessions opcional)
                         ├─< usage_ledger    (>─ sessions)
                         └─< company_members >─ companies ─< company_invites

specialties ─< topics ─< scenarios
specialties ─< technical_documents >─ technical_sources ; technical_documents ─< document_chunks
news_sources (P2)
```

## Tablas (MVP: P0/P1 en negrita)

| Tabla | Columnas clave | Notas |
|---|---|---|
| **profiles** | `id` (= auth.users.id), `display_name`, `english_level` (B1/B2/C1), `main_specialty_id`, `goals text[]`, `voice` (male/female), `created_at` | 1 fila por usuario |
| **specialties** | `id`, `slug`, `name` | Las 5 iniciales (*seed*) |
| **topics** / **scenarios** | `id`, `specialty_id` (nullable = general), `kind` (meeting, negotiation…), `title`, `prompt_context` | Contenido guiado |
| **sessions** | `id`, `user_id`, `mode` (guided/free/learn/daily), `scenario_id?`, `specialty_id`, `provider`, `status`, `started_at`, `ended_at`, `active_seconds`, `est_cost_usd`, `tokens jsonb` | Coste y tokens para medición |
| **session_summaries** | `session_id` PK, `summary jsonb`, `model`, `created_at` | Generado bajo demanda |
| **quizzes** / **quiz_questions** | `quiz_id`, `session_id`; `question`, `options jsonb`, `correct_index`, `explanation` | 3–5 preguntas |
| **quiz_attempts** | `id`, `quiz_id`, `user_id`, `answers jsonb`, `score`, `created_at` | Único por (quiz, usuario) para XP |
| **usage_ledger** | `id`, `user_id`, `session_id`, `seconds`, `period` (YYYY-MM), `created_at` | Saldo = 720 min − Σ segundos del mes |
| **xp_transactions** | `id`, `user_id`, `source` (minutes/quiz/session), `source_id`, `amount`, `created_at` | **UNIQUE (source, source_id)** para evitar duplicar puntos |
| companies / company_members / company_invites | `company_id`, `user_id`, `role`, `show_in_ranking bool`; `token`, `expires_at` | P2 |
| technical_sources / technical_documents | `publisher`, `url`, `usage_rights`, `review_status`, `published_at`, `language`, `version` | Metadatos del documento maestro |
| document_chunks | `id`, `document_id`, `content`, `embedding vector(N)`, `metadata jsonb` | Índice HNSW de pgvector |
| session_sources | `session_id`, `chunk_id` | Fuentes citadas en el resumen |
| news_sources | — | P2 |

## Reglas de seguridad (RLS)
- `profiles`, `sessions`, `session_summaries`, `quiz_attempts`: el usuario solo lee y escribe **sus** filas (`user_id = auth.uid()`).
- `usage_ledger`, `xp_transactions`: **solo lectura** para el usuario. Escribe únicamente el servidor (rol `service_role` en Route Handlers). Así nadie se regala minutos ni XP.
- `quiz_questions.correct_index`: no se expone al cliente antes de responder. La corrección se hace en servidor.
- Rankings: una **vista** que devuelve solo alias, XP semanal y especialidad, para miembros de la misma empresa con `show_in_ranking = true`. Nunca conversaciones, errores ni resúmenes.
- Contenido (`specialties`, `scenarios`, `document_chunks`): lectura para usuarios autenticados y escritura solo para el servidor.

## Privacidad y retención (propuesta)
- **No se guarda audio.**
- La transcripción completa se usa en memoria para generar el resumen y el test, y **no se persiste** en el MVP. Solo se conservan el resumen y el test. Esta propuesta está pendiente de aprobación en `DECISIONS.md`.
- Borrado de cuenta: borrado en cascada desde `auth.users`.
- Página de privacidad que indique qué datos se envían a cada proveedor (Google/OpenAI, Supabase, Vercel).
