# Fase 9 — Operación y observabilidad del servicio

> **Estado:** ✅ cerrada (2026-12-15; ver [cierre_documental_fase9.md](cierre_documental_fase9.md)). Este archivo ya **no** es el plan monolítico de una sola
> workstream como `fase7.md`/`fase8.md`: es el **índice de la fase**. Cada problema de operación
> que se detecte (arranque, logs faltantes, trazas, diagnóstico) vive en su propio issue `.md`
> dentro de esta carpeta y se registra en la tabla de §3. La implementación de un issue no
> empieza sin estar antes en esa tabla.
> **Fase anterior:** Fase 8 — ✅ capa de integración escrita (ver `../Fase 8/fase8.md`).
> **Ámbito:** el backend (`backend/ai_service`) desplegado en Render + Supabase; el SPA en
> Vercel solo se toca si un issue lo exige explícitamente.

---

## 1. Objetivo de la fase

Cerrar las brechas de **operación** que no eran bloqueantes para construir el pipeline (fases
3–7) ni para probarlo (fase 8), pero que sí lo son para *mantenerlo desplegado*:

- saber **qué pasó y qué falló** al arrancar el backend (hoy: silencio total y un traceback
  crudo si algo revienta);
- poder **consultar el estado de los componentes** en cualquier momento (hoy: `/health`
  estático que no consulta nada);
- ir **mapeando los logs que faltan**: cada hueco de observabilidad que se detecte entra como
  issue nuevo en esta fase, no como parche suelto.

```
arranque → [log por paso] → [verificación por componente] → StartupReport
                                                     │
GET /api/v1/health        (liveness, no cambia)       │
GET /api/v1/health/components  ← lee el reporte ──────┘
```

## 2. Cómo funciona esta fase (workflow de issues)

Mejora respecto a las fases 7/8: allí cada hallazgo intermedio acababa en archivos ad hoc
(`issue_v3_p1.md`, `calibracion_stop.md`, …) y el plan de fase era una sola workstream grande.
Aquí la fase **es** su registro:

1. Aparece un problema de operación (lo reporta el usuario al probar, o un despliegue).
2. Se crea `issue_f9-XX_<slug>.md` con la plantilla de §5 (nada de código antes del issue) y se
   agrega su fila en la tabla de §3 con estado 🔲.
3. **El implementador** lo implementa — solo los archivos de la tabla §5 del issue, respetando el
   «No tocar» y las decisiones ya cerradas — y registra el resultado **dentro del propio issue**:
   cabecera a 🟡 implementado (pendiente de revisión), checklist de cierre marcado, y una sección
   final «Estado de implementación» (§5.13) con fecha, archivos tocados, output real de pytest y
   desviaciones. **No se crea un `resuelto_issueXX.md` aparte**: el issue es el registro único.
4. **El revisor** valida contra el checklist del issue (con Hermes: sesión nueva apuntando al
   .md, no la sesión donde se planificó) y solo tras esa revisión la fila de §3 pasa a ✅ con
   fecha. Nadie cierra su propio issue.
5. Los problemas detectados pero que aún no se implementan se anotan en el semillero §6; cuando
   alguno madura, se convierte en issue y sale del semillero.

Estados de fila: 🔲 sin empezar · 🟡 en curso / implementado (pendiente de revisión) · 🔴
bloqueado (y por qué) · ✅ revisado y cerrado (fecha).

## 3. Registro de issues (tabla índice — fuente de verdad de la fase)

| ID | Problema | Issue | Prioridad | Estado | Creada | Cerrada |
|---|---|---|---|---|---|---|
| F9-01 | Diagnóstico de arranque: log por paso, verificación de componentes (Supabase/bucket/Ollama/modelo local), modos off/soft/strict y endpoint `/health/components` | [issue_f9-01_diagnostico_arranque.md](issue_f9-01_diagnostico_arranque.md) | alta | ✅ revisado y cerrado (2026-12-05) | 2026-12-05 | 2026-12-05 |
| F9-02 | Credenciales del LLM/embeddings ausentes matan el arranque del despliegue; en `soft` deben degradar (obligatorias al usar, opcionales al arrancar) | [issue_f9-02_credenciales_opcionales_arranque.md](issue_f9-02_credenciales_opcionales_arranque.md) | alta | ✅ revisado y cerrado (2026-12-15) | 2026-12-07 | 2026-12-15 |
| F9-03 | Despliegue en Render sin torch: proveedor de embeddings por entorno + build liviano (la demo usa el proveedor remoto; local/experimento mantiene all-mpnet) | [issue_f9-03_embeddings_render.md](issue_f9-03_embeddings_render.md) | alta | ✅ revisado y cerrado (2026-12-15; revisión del agente + pasos de Render confirmados por el responsable) | 2026-12-09 | 2026-12-15 |
| F9-04 | Pre-flight de arranque: vacía ≡ ausente uniforme y reporte legible de TODAS las variables faltantes/inválidas en un solo bloque (sin traceback crudo) | [issue_f9-04_preflight_arranque.md](issue_f9-04_preflight_arranque.md) | media | ✅ revisado y cerrado (2026-12-10) | 2026-12-09 | 2026-12-10 |
| F9-05 | Cancelación de generaciones en curso: estado `cancelled` (generación y etapas), `POST /generations/{id}/cancel`, corte cooperativo entre etapas y en los bucles de P2/P3/P6, persistencia parcial de P2/P6 y `summary` parcial | [issue_f9-05_cancelacion_generaciones.md](issue_f9-05_cancelacion_generaciones.md) | alta | ✅ revisado y cerrado (2026-12-15; revisión del agente + DDL aplicado en Supabase, confirmado) | 2026-12-13 | 2026-12-15 |

## 4. Decisiones de la fase

- **D-F9-1 — Un problema, un issue, una fila.** Todo trabajo de la fase 9 tiene issue propio y
  fila en §3; si algo se implementa «de paso», se registra igual (retroactivamente si hace
  falta). La tabla es lo primero que se mira para saber dónde está la fase.
- **D-F9-2 — Los issues son autónomos.** Cada issue se entiende solo (contexto, diseño, archivos,
  pruebas, criterios de cierre) y no exige releer este archivo. Referencias cruzadas solo hacia
  atrás (fases ≤ 8), nunca hacia issues futuros.
- **D-F9-3 — Sin cambios de contrato de negocio.** Esta fase toca operación, no semántica: los
  contratos del pipeline, las RPC y el `schema.sql` solo cambian si un issue lo declara
  explícitamente (y entonces se coordina con la fase que los introdujo).
- **D-F9-4 — Sin nuevo estado global.** Cada issue reusa la inyección por parámetros
  (`create_app(...)`) y los fakes de `tests/conftest.py`; nada de singletons ni lecturas de
  settings dispersas fuera de `config.py`.
- **D-F9-5 — Idioma y convención de logs.** Todo log nuevo en español técnico de mensajería
  corta, formato `clave=valor` ya usado por el orquestador (`orchestrator.py:62-114`); sin
  secretos en logs ni en respuestas (hereda del criterio de F9-01 §2.5).

## 5. Plantilla de issue (convención para los `issue_f9-XX_*.md`)

Secciones, en este orden (F9-01 es el ejemplo canónico):

1. Cabecera: `> **Estado:**` · `**Prioridad:**` · `**Depende de:**` · `**Tipo:**`.
2. **Qué hay que hacer (resumen ejecutivo)** — 1 párrafo, sin adjetivos.
3. **Contexto del problema** — qué hace hoy el código, con `archivo:línea`.
4. **Objetivos medibles** — verificables, no aspiracionales.
5. **Alcance** (dentro/fuera).
6. **Diseño** — contratos, pasos, con las decisiones abiertas numeradas (D-1, D-2, …) y una
   recomendación por decisión.
7. **Archivos que cambian** (tabla) + qué NO se toca.
8. **Pruebas** — casos concretos; la suite rápida debe seguir verde.
9. **Decisiones abiertas** (si quedaron fuera del diseño).
10. **Riesgos**.
11. **Criterios de cierre** (checklist) — incluye «fila de §3 actualizada».
12. **Referencias** (tabla).
13. **Estado de implementación** — no va en la plantilla inicial; la **añade quien implementa**
    al terminar: fecha, archivos tocados, output real de `pytest`, desviaciones respecto al
    diseño. El revisor la valida antes de cerrar el issue.

## 6. Semillero (pendientes sin issue; promocionan a §3 cuando maduren)

- ~~Re-verificación en vivo y monitoreo continuo (polling de componentes)~~ — **descartado por
  el usuario** (2026-12-05, F9-01 D-5): la verificación ocurre solo durante el arranque, una vez
  por proceso; el polling consumiría llamadas sin necesidad.
- Nivel de log configurable por entorno (`LOG_LEVEL` para Render vs local) — hoy
  `configure_logging()` es fijo INFO.
- Hallazgos de la revisión de F9-01 (detalle en su §11): `PIPELINE_STAGES=stub` sin inyección
  sigue construyendo Supabase y las factories de LLM/embeddings aunque las etapas stub no las
  usan (valorar verificar Supabase también en `stub`); `recover_interrupted_generations`
  registra línea por generación y el conteo lo emite `main.py`; consola de Windows cp1252
  tuerce los acentos de los logs.
- Hallazgos de la revisión de F9-04 (detalle en su §11): `PIPELINE_STAGES` tiene default
  `real` (`config.py:31`) y `supabase_db` es fatal de construcción, así que un arranque sin
  `.env` muere antes de llegar al pre-flight (el reporte de F9-04 exige Supabase
  configurado); la demo 2 de ese issue («resto inyectado») se reproduce offline inyectando
  `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` y `LLM_BASE_URL` (con ollama), o corriendo con
  `STARTUP_CHECKS=soft` y aceptando las líneas de degradación de llm/recovery.

## 7. Criterios de cierre de la fase

La Fase 9 cerró el 2026-12-15; ver [`cierre_documental_fase9.md`](cierre_documental_fase9.md).

- [x] Toda fila de §3 está en ✅ (F9-01 … F9-05; F9-02, F9-03 y F9-05 cerrados el 2026-12-15).
- [x] El semillero §6 queda documentado en el cierre: sus notas de operación (LOG_LEVEL,
      hallazgos de F9-01 y F9-04) no bloquean y siguen sin issue ni dueño asignado; el ítem de
      polling se descartó por D-5 de F9-01.
- [x] Existe `cierre_documental_fase9.md` con lo implementado, hallazgos y qué quedó abierto.
- [x] La suite rápida (`python -m pytest -q`) y las capas gated (integration, e2e, llm) quedan
      en el estado declarado por la fase: 799 passed, 15 deselected (F9-05 §11), sin cambios
      en las capas gated.

## 8. Estado de implementación

**F9-01 cerrado (2026-12-05).** Revisión en sesión nueva contra el issue: suite rápida verde
(`635 passed, 15 deselected`), demo con config real local (Supabase + Ollama + embeddings)
con la secuencia de logs íntegra y `/health/components` sin secretos, y diff limitado a la
tabla §5 del issue. Queda por confirmar la secuencia en Render en el próximo despliegue. Los
hallazgos fuera de alcance del issue pasaron al semillero §6. Cada issue cerrado actualiza su
fila en §3 y, si cambia el panorama global, esta sección.

**F9-04 cerrado (2026-12-10).** Revisión en sesión nueva contra el issue: suite re-ejecutada
(757 passed, 15 deselected — 744 + 13 nuevos), demos reproducidas en vivo (vacía ≡ ausente
con defaults; compuerta 1 listando dos inválidas antes del traceback; compuerta 3 con el
bloque completo de fatales + informativa de origins y un solo `ConfigurationError`
agregado), arranque sano con el `.env` real sirviendo, y diff limitado a la tabla §5. El
responsable confirmó el despliegue funcionando en Render. Hallazgos fuera de alcance al
semillero §6.

**F9-02, F9-03 y F9-05 cerrados (2026-12-15).** Revisión de cierre y confirmación del
responsable: F9-03 con los pasos manuales del dashboard de Render aplicados y F9-05 con el
DDL aplicado y verificado en Supabase (`generations.cancelled_at` y los check de status con
`cancelled`). El cierre documental de la fase está en
[`cierre_documental_fase9.md`](cierre_documental_fase9.md).
