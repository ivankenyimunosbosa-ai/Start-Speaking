# Project context — Start Speaking

*Learn by speaking.* Resumen operativo del Documento Maestro v1.0 (5-dic-2026). Si hay conflicto, manda el Documento Maestro.

## Qué es
Web app para que ingenieros (B1–C1) practiquen inglés profesional hablando con un agente de IA. El agente es amigo y mentor. Se aprende inglés y también ingeniería.

## Público
Ingenieros recién graduados, junior y sénior, y técnicos de empresas internacionales. Nivel autodeclarado y sin examen en el MVP.

## Especialidades (cinco)
Electrical, Civil, Industrial Organization, Process Engineering (más profundidad: agua, desalación, RO), Technical Sales. El usuario elige una principal, pero tiene acceso a todas.

## Reglas de producto (confirmadas)
- Interfaz y conversación en inglés. El usuario puede pedir una explicación en español por voz.
- **Sin escritura en el uso habitual**: solo voz y selección.
- Pantalla de conversación solo con voz, sin subtítulos. Estados: Connecting, Listening, Thinking, Speaking, Paused, Connection lost.
- Respetar silencios. Ayudar ante bloqueos solo si el contexto lo permite (umbral inicial de 3,5 s, configurable, y nunca solo por tiempo).
- Barge-in: el usuario puede interrumpir al agente.
- Correcciones breves después del turno, sin cortar al usuario.
- Dos modos: **guiado** (escenarios) y **libre** (lo describe hablando).
- Al terminar: duración, XP, *Take a quiz* (opcional) y *View summary*.
- Historial básico. Sin memoria avanzada en el MVP.
- XP provisional: 2/min, 10/acierto, 10/sesión válida. Validado en servidor.
- Rankings **solo privados por empresa**. No hay ranking global.
- Saldo de 720 min/mes. Pausas, lectura y tests no consumen minutos.
- B2C y B2B en la misma app. **Sin pagos reales en el prototipo.**

## Pantalla principal
Start Speaking · Learn · Practice · Discover · Daily Life. Barra inferior: Home / History / Ranking / Profile.

## Restricciones
- Coste tecnológico ≤ 15 €/usuario/mes para 720 min.
- Plazo: 4 días (16–32 h).
- Stack propuesto: Next.js + TypeScript, Supabase, Vercel, y Gemini Live u OpenAI Realtime. Todo está pendiente de validar.
