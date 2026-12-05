# Tasks — estado

| # | Tarea | Responsable | Estado |
|---|---|---|---|
| 0 | Propuesta de arquitectura A–J (`docs/`) | Claude | ✅ Hecho (5-dic) |
| 1 | Revisar y aprobar D1–D6 en `DECISIONS.md` | Fundador | ✅ Hecho (5-dic) |
| 2 | Repositorio GitHub privado `ivankenyimunosbosa-ai/Start-Speaking` + app de Claude | Fundador | ✅ Hecho (5-dic) |
| 2b | Crear proyecto Supabase (región UE) y cuenta Vercel | Fundador | ⏳ |
| 2c | Claves de API: Google AI Studio (de pago) y OpenAI, **con límite de gasto** | Fundador | ⏳ |
| 3 | Spike de voz en `spikes/voice-benchmark/` | Claude | Bloqueado por 2c |
| 4 | Benchmark (10 casos) y elección del proveedor | Claude + fundador | Bloqueado por 3 |
| 5 | Migraciones SQL (núcleo + biblioteca) con RLS + seed (5 especialidades, 8 escenarios) | Claude | ✅ Hecho (5-dic) · probado en Postgres 16 local |
| 6 | Lógica central: contrato `VoiceProvider`, protección de barge-in, persona/prompt, XP, saldo de minutos | Claude | ✅ Hecho (5-dic) · 13 pruebas OK |
| 7 | Proyecto Next.js (UI) | Claude | Bloqueado: hay que permitir la instalación de paquetes npm |
| 8 | pgvector y dimensión de embeddings (768 provisional) | Claude | Pendiente de elegir el modelo de embeddings |

Ver el plan completo en `ROADMAP.md`.
