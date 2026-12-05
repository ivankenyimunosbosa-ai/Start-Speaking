# Architecture — Start Speaking MVP

**Estado: PROPUESTA (v0.1, 5-dic-2026). Pendiente de aprobación y del benchmark de voz.**
Cubre los entregables A (general), C (voz), D (conocimiento) y G (repositorio) del Documento Maestro.

---

## A. Arquitectura general

### Principio rector
Un único proyecto **Next.js (monolito modular)** desplegado en Vercel, con **Supabase** para la base de datos, la autenticación y el almacenamiento. El audio **no pasa por nuestro servidor**: el navegador se conecta directamente al proveedor de voz con una **credencial temporal** emitida por nuestro backend.

Por qué así:
- Vercel (funciones serverless) no es adecuado para mantener WebSockets de audio de 10–60 min. Con la conexión directa no hace falta un servidor de streaming propio. Eso supone menos coste, menos latencia y menos piezas.
- Los dos proveedores candidatos ofrecen tokens efímeros pensados para esto. Gemini: [ephemeral tokens](https://ai.google.dev/gemini-api/docs/ephemeral-tokens). OpenAI: [client secrets](https://developers.openai.com/api/reference/cli/resources/realtime/subresources/client_secrets/index.md).
- Los *engines* del documento maestro son **módulos dentro del mismo repositorio**, no servicios independientes.

### Diagrama de componentes

```
┌──────────────────────── Navegador (Next.js client, PWA) ─────────────────────────┐
│  UI (Home, Practice, Learn, Session, Summary, Quiz, History, Ranking, Profile)    │
│  VoiceClient ──(adapter)──► GeminiLiveAdapter | OpenAIRealtimeAdapter             │
│     mic → AudioWorklet → stream ─────────────────────────────┐                    │
│     speaker ◄─ playback buffer (se vacía en barge-in) ◄──────┤                    │
└───────────────┬──────────────────────────────────────────────┼────────────────────┘
                │ HTTPS (sesión Supabase)                       │ WebSocket / WebRTC
                ▼                                               ▼  (token efímero)
┌──────── Backend: Next.js Route Handlers en Vercel ───────┐   ┌──────────────────────┐
│ /api/voice/token    → comprueba saldo, emite token TTL   │   │ Proveedor de voz     │
│ /api/session/*      → start / heartbeat / end            │   │ (Gemini Live u       │
│ /api/session/:id/summary | quiz → Learning Engine (LLM)  │   │  OpenAI Realtime)    │
│ /api/library/search → Knowledge Engine (RAG)             │   └──────────────────────┘
│ /api/xp, /api/company/* → Gamification                   │
│ Secretos de proveedor SOLO aquí                          │──► LLM de texto (resumen, test)
└───────────────┬──────────────────────────────────────────┘
                ▼
┌──────────── Supabase ────────────┐
│ Auth (Google + email) · Postgres │
│ RLS · pgvector · Storage         │
└──────────────────────────────────┘
```

### Responsabilidades

| Módulo | Carpeta | Responsabilidad | Fase |
|---|---|---|---|
| UI | `src/app`, `src/components` | Pantallas, estados de turno, navegación | P0/P1 |
| Voice Engine | `src/lib/voice` | Interfaz `VoiceProvider`, adaptadores, audio y barge-in | **P0** |
| Prompting | `src/lib/agent` | Persona, nivel, especialidad, escenario → *system instruction* | **P0** |
| Session & Usage | `src/lib/session` | Inicio/fin, *heartbeat*, minutos, coste estimado | **P0** |
| Learning Engine | `src/lib/learning` | Resumen y test a partir de la transcripción | P1 |
| Knowledge Engine | `src/lib/knowledge` | Biblioteca, embeddings y búsqueda (*tool* del agente) | P1 |
| Gamification | `src/lib/gamification` | XP, ligas de empresa | P1/P2 |
| Auth & Profile | `src/lib/auth` | Supabase Auth, onboarding | P1 |

---

## C. Arquitectura de voz

### Interfaz de proveedor (permite cambiar de proveedor)

```ts
interface VoiceProvider {
  connect(opts: { token: string; systemInstruction: string; voice: 'male' | 'female' }): Promise<void>;
  sendAudio(chunk: Int16Array): void;      // PCM 16 kHz mono
  interrupt(): void;                        // barge-in: cancelar respuesta en curso
  pause(): void; resume(): void;            // pausa real: deja de enviar audio
  close(): Promise<void>;
  on(event: 'state', cb: (s: TurnState) => void): void;            // Listening | Thinking | Speaking …
  on(event: 'audio', cb: (pcm: Int16Array) => void): void;
  on(event: 'transcript', cb: (t: { role: 'user' | 'agent'; text: string }) => void): void;
  on(event: 'usage', cb: (u: TokenUsage) => void): void;           // tokens reales por turno
  on(event: 'disconnected', cb: (reason: string) => void): void;
}
```

### Turnos, silencios y bloqueos
| Requisito | Mecanismo propuesto | A validar en el benchmark |
|---|---|---|
| No cortar al usuario en pausas | **Detección semántica de fin de turno** del proveedor. OpenAI: `semantic_vad` con `eagerness: "low"`. Gemini: detección automática de actividad con duración de silencio ampliada | Frases incompletas, "eh…", autocorrecciones |
| Ayuda ante bloqueo (~3,5 s) | Lo decide el **modelo por contexto**, guiado por el prompt de la persona ("si la frase está incompleta y el usuario busca una palabra, sugiere una sola, en forma de pregunta"). **No hay temporizador que dispare la ayuda.** | ¿Ayuda cuando debe? ¿Inventa cuando no hay contexto? |
| Barge-in | VAD del proveedor (interrupción automática) + en el cliente: **vaciar el buffer de reproducción** y descartar el audio de la respuesta cancelada (marcarlo por id de respuesta) | Que no se reproduzca audio viejo tras interrumpir |
| Corrección tras el turno | Instrucción de persona: "una corrección breve como máximo y continuar". Sin pipeline separado en el MVP | Calidad y frecuencia de las correcciones |
| Explicación en español | Instrucción de persona: responder en español solo si se pide, y volver al inglés | Cambio de idioma estable |

### Sesiones largas y reconexión
- Gemini: sin compresión de contexto, una sesión de solo audio [está limitada a 15 minutos](https://ai.google.dev/gemini-api/docs/live-api/best-practices). Cada conexión individual [dura unos 10 minutos](https://ai.google.dev/gemini-api/docs/live-session?authuser=4). → **Obligatorio**: `contextWindowCompression` (ventana deslizante) + `sessionResumption` + gestión del mensaje `GoAway`.
- OpenAI: truncado con `retention_ratio` para no romper la caché en cada turno.
- Cliente: estado *Connection lost* y reconexión automática con el mismo `session_id` de nuestra base de datos.

### Control de minutos y coste (seguro frente a manipulación)
1. `POST /api/voice/token`: el servidor comprueba el saldo y emite un token de **un solo uso y TTL corto** (p. ej., 10 min).
2. El cliente envía un *heartbeat* cada 30 s y renueva el token antes de que caduque. **Sin saldo no hay renovación**, así que el límite real lo aplica el servidor.
3. Los minutos se registran en `usage_ledger` a partir de los *heartbeats* (en pausa no se envían).
4. El cliente reporta los tokens reales del proveedor por turno (`usage`). Es un dato informativo para `COST_ANALYSIS`. La fuente de verdad es la facturación del proveedor, que se concilia cada semana.

### Transcripción
Se usa la **transcripción integrada del proveedor** (entrada y salida) para el resumen y el test. No se añade Whisper aparte (evita duplicar costes, como pide el documento). Las transcripciones no se muestran durante la conversación.

---

## D. Arquitectura de conocimiento

- **RAG sobre Supabase pgvector.** No se entrena ningún modelo.
- Jerarquía: especialidad → categoría → equipo → fabricante → concepto → documento → fragmento (tablas en `DATABASE.md`).
- **Ingesta** con un script offline (`scripts/ingest.ts`): PDF/HTML → texto → fragmentos (~800 tokens) → embeddings → `document_chunks`. Solo documentos con `usage_rights` verificado.
- **Uso en conversación**: el agente dispone de una *tool* `search_library(query, specialty)` que llama a `/api/library/search`. Devuelve 3–5 fragmentos con su fuente. Las fuentes consultadas se guardan en la sesión para el resumen.
- **Reglas anti-invención** en la persona: no dar valores, modelos ni normas sin fuente. Si no hay evidencia, decirlo. Distinguir simulación de hecho.
- **Búsqueda externa y noticias**: P2. Opción a evaluar: *grounding* con Google Search del propio Gemini ([5.000 consultas/mes gratis y después 14 $ por cada 1.000](https://ai.google.dev/gemini-api/docs/pricing?hl=fi)) frente a una API de búsqueda propia.
- **MVP**: 10–20 documentos públicos de *Process Engineering* (RO/desalación) y un glosario breve por especialidad.

---

## G. Estructura del repositorio

```
StartspeakingApp/
├── CLAUDE.md
├── README.md
├── .env.example                 # nombres de variables, nunca valores
├── docs/                        # arquitectura, decisiones, costes, tareas
├── tools/cost_model.py          # modelo de costes
├── spikes/voice-benchmark/      # Día 1: pruebas mínimas por proveedor (desechables)
├── supabase/migrations/         # SQL versionado + políticas RLS
├── supabase/tests/              # pruebas de RLS en Postgres local
├── tests/                       # pruebas unitarias (node:test)
├── scripts/ingest.ts            # ingesta de biblioteca
└── src/
    ├── app/                     # rutas Next.js (App Router) + api/
    ├── components/              # UI reutilizable
    └── lib/
        ├── voice/               # VoiceProvider + adaptadores + audio worklet
        ├── agent/               # persona y prompts
        ├── session/             # minutos, heartbeat, coste
        ├── learning/            # resumen, test
        ├── knowledge/           # RAG
        ├── gamification/        # XP, ligas
        └── supabase/            # clientes (browser/server) y tipos
```

**Dependencias previstas** (versiones a fijar al crear el proyecto): `next`, `react`, `typescript`, `@supabase/supabase-js`, `@supabase/ssr`, el SDK del proveedor elegido (`@google/genai` u `openai`), `zod` (validación de peticiones) y `tailwindcss`. Pruebas: `vitest` y `playwright` (solo el flujo crítico).
