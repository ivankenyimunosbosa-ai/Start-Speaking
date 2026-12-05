# Roadmap — plan de 16/32 h y riesgos (entregables H e I)

**Estado: PROPUESTA (v0.1).** El camino crítico es la **voz**. Si la voz no funciona bien, nada más importa.

## Plan priorizado

| # | Tarea | Depende de | 16 h | 32 h | Criterio de aceptación |
|---|---|---|:-:|:-:|---|
| 1 | Aprobar decisiones D1–D6 (`DECISIONS.md`) | — | 0,5 | 0,5 | Decisiones registradas |
| 2 | Cuentas: GitHub repo, Supabase, Vercel, claves de API con límite de gasto | 1 | 0,5 | 0,5 | `.env.local` funcionando, nada en git |
| 3 | Spike de voz Gemini + OpenAI (prueba mínima en el navegador) | 2 | 2 | 3 | Conversación de 10 min en ambos |
| 4 | Benchmark (10 casos) + €/h real → **elegir proveedor** | 3 | 1 | 2 | Tabla de resultados + decisión |
| 5 | Proyecto Next.js, layout y estados de la pantalla de conversación | 2 | 1,5 | 2 | Desplegado en Vercel |
| 6 | `VoiceProvider` + adaptador elegido + barge-in + reconexión | 4,5 | 3 | 5 | Casos 1–3 y 8 superados |
| 7 | Persona mentor: nivel, especialidad, escenario, correcciones, español | 6 | 1,5 | 3 | Casos 4–6 superados |
| 8 | Endpoint de token + heartbeat + `usage_ledger` + coste por sesión | 6 | 1,5 | 2 | Sin saldo no hay token |
| 9 | Modos guiado/libre (5–8 escenarios iniciales) | 7 | 1 | 2 | Se elige y se habla, sin escribir |
| 10 | Auth (Google + email) + onboarding + perfil | 5 | 1 | 2 | Registro y login OK |
| 11 | Resumen + test bajo demanda + historial | 8 | 1,5 | 3 | Pantalla final completa |
| 12 | XP (servidor) | 11 | — | 1 | Sin puntos duplicados |
| 13 | Biblioteca RAG mínima (RO/desalación) como *tool* | 7 | — | 3 | Cita la fuente en el resumen |
| 14 | Pruebas, seguridad (RLS), costes, documentación | todo | 1 | 3 | Checklist de aceptación del núcleo |
| | **Total** | | **16** | **32** | |

**Con 16 h** se entrega: voz de calidad, persona, modos guiado/libre, login, saldo, resumen, test e historial.
**Con 32 h** se añade: XP, biblioteca RAG inicial, más escenarios y más pruebas.
**Queda fuera en ambos casos (P2 o posterior):** noticias, búsqueda externa, empresas/rankings/invitaciones, pagos.

## Riesgos (entregable I)

| Riesgo | Prob. | Impacto | Mitigación |
|---|:-:|:-:|---|
| **Coste de voz > 1,25 €/h** por re-facturación del contexto | Alta | Crítico | Ventana corta + resumen textual, OpenAI mini, plan B en cascada, presupuestar por uso medio |
| Turnos poco naturales (corta en pausas o espera demasiado) | Media | Crítico | VAD semántico, ajuste de *eagerness*, prompt; benchmark de casos 1–2 |
| Ayudas inventadas ante bloqueos | Media | Alto | Regla en la persona: solo con contexto claro; pruebas |
| Funciones *preview* (tokens efímeros de Gemini en Preview, modelos que caducan) | Media | Alto | Adaptador de proveedor; fijar versiones del modelo; vigilar los avisos de retirada |
| Precio del modelo de texto Gemini se duplica el 1-ene-2027 | Cierta | Medio | Ya incluido en el modelo de costes |
| Usuario manipula minutos o XP | Media | Medio | Token con TTL + renovación en servidor; RLS de solo lectura |
| Derechos de uso de catálogos de fabricantes | Media | Alto | Solo documentos públicos con condiciones revisadas; campo `usage_rights` |
| RGPD (voz = dato personal; proveedores en EE. UU.) | Media | Alto | Sin grabaciones, transcripción no persistida, aviso de privacidad, revisar términos de tratamiento de datos de cada proveedor |
| Alcance > tiempo disponible | Alta | Alto | Prioridades P0/P1/P2 estrictas; cortar por el final del plan |
| Navegadores móviles (iOS Safari: audio y permisos de micro) | Media | Medio | Probar en iPhone/Android el Día 2 |
