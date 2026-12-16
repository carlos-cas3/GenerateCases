# Fase 13 — Seguridad y control de acceso a la API

> **Estado:** 🔲 abierta (2026-12-15). Igual que F10–F12: este archivo es el **índice** de la
> fase; cada problema va en su propio `issue_f13-XX_<slug>.md` (plantilla de
> `../Fase 9/fase9.md` §5) y se registra como fila en §3. **Nada de código sin issue ni fila**
> (hereda D-F9-1).
> **Fases anteriores:** F10 (P1/P2), F11 (P3/P4) y F12 (P5/P6 y lectura de resultados) siguen
> 🟡 abiertas en paralelo con sus pendientes; F9 está ✅ cerrada y se cita. Esta fase no las
> bloquea.
> **Ámbito:** la API del backend desplegada en Render (autenticación, exposición de endpoints,
> secretos en tránsito) y el acceso desde el SPA en Vercel. Calidad del pipeline → F10–F12.
> **Origen (2026-12-15, responsable):** auditoría de credenciales pedida por el responsable al
> dudar de si la api-key del LLM puesta en Render quedaba expuesta. Hallazgo: la api-key no
> sale del servidor (`SecretStr`, solo las factories la leen; el SPA solo compila
> `VITE_API_URL`), pero la API pública de Render **no tiene autenticación ni rate limit**:
> CORS solo lo respeta el navegador y cualquiera con la URL puede leer/borrar documentos y
> resultados y gastar los tokens de la clave. La fase nace para **cerrar ese acceso** con un
> token Bearer compartido (`ACCESS_TOKEN`) gestionado en el backend y una vista de
> Configuración en el SPA; la api-key del LLM sigue únicamente en el servidor.

---

## 1. Objetivo de la fase

Cerrar el acceso público a la API desplegada sin cambiar la arquitectura del pipeline ni las
credenciales del proveedor LLM: un token de acceso compartido por entorno (`ACCESS_TOKEN`
definido en Render) que el SPA guarda en el navegador y envía en `Authorization: Bearer`.
Las operaciones de datos y acciones responden `401` sin token; `/api/v1/health` y
`/api/v1/health/components` (D-6 de F9-01) siguen públicos. Sin `ACCESS_TOKEN` (local y
tests) la autenticación queda desactivada para no romper el desarrollo. El primer issue es
F13-01 (control de acceso + vista de Configuración).

## 2. Mapa de rutas: dónde vive cada cambio

| Tipo de cambio | Dónde va |
|---|---|
| Seguridad y control de acceso a la API (autenticación, tokens, exposición) | Fase 13 (`issue_f13-XX`) — esta fase |
| Logs, trazabilidad de operación, diagnóstico, arranque, observabilidad | Fase 9 (cerrada; se cita) |
| Calidad de P1/P2 (prompts, extracción) | Fase 10 (`issue_f10-XX`) |
| Calidad de P3/P4 (modelo de embeddings, parámetros de HDBSCAN) | Fase 11 (`issue_f11-XX`) |
| API de lectura de resultados y calidad de P5/P6 (contexto, generación de casos) | Fase 12 (`issue_f12-XX`) |
| Contratos del pipeline, RPC, `schema.sql` | La fase activa que lo necesite lo declara, coordina y cita el origen hacia atrás |
| Bug de una fase cerrada | Issue de la fase activa según su tipo; cita la fase de origen |

- Las fases 1–8 siguen cerradas: se citan (`archivo:línea`, `D-FN-x`), no se editan.
- Un issue de F13 puede tocar backend y frontend si lo declara en su tabla de archivos; el
  backend va en commit propio (§7.1 del issue).

## 3. Registro de issues (tabla índice — fuente de verdad de la fase)

| ID | Problema | Issue | Prioridad | Estado | Creada | Cerrada |
|---|---|---|---|---|---|---|
| F13-01 | Acceso a la API con token Bearer compartido (`ACCESS_TOKEN`) y vista de Configuración en el SPA: protege las 17 operaciones de datos/acciones, deja públicos los dos `/health`, oculta docs cuando hay token y añade el portero con `localStorage` | [issue_f13-01_autenticacion_api_token.md](issue_f13-01_autenticacion_api_token.md) | alta | ✅ cerrado (2026-12-15: revisión de cierre del agente — 949 passed/15 deselected, build y lint verdes, prueba viva con token — + revisión manual del responsable; merge y definición de `ACCESS_TOKEN` en Render quedan como pasos operativos posteriores) | 2026-12-15 | 2026-12-15 |

## 4. Decisiones de la fase

- **D-F13-1 — La protección vive en FastAPI con `Authorization: Bearer` (2026-12-15,
  responsable).** Render no ofrece auth nativa para un web service público del plan gratuito;
  el control de acceso es una dependencia de FastAPI aplicada a los routers de datos/acciones.
  La api-key del LLM (`LLM_API_KEY`) y las cabeceras opcionales del gateway
  (`LLM_EXTRA_HEADERS`) no cambian de uso ni de dirección: siguen solo en el servidor y solo
  viajan backend→proveedor.
- **D-F13-2 — Un único `ACCESS_TOKEN` compartido por entorno; ausente o vacío = auth
  desactivada (2026-12-15, responsable).** Se define en el dashboard de Render (secreto); en
  local y en la suite no está definido y todo sigue igual. No es un sistema de usuarios:
  todos comparten el mismo token hasta que existan tokens por usuario (semillero §5). Nunca
  se pone en una variable `VITE_*` ni en el repositorio.
- **D-F13-3 — La clave de acceso del SPA se guarda en `localStorage` (2026-12-15,
  responsable).** Se eligió sobre `sessionStorage` para no tener que reescribirla al cerrar
  el navegador o al hacer otra prueba; es un token revocable (cambiarlo en Render lo invalida
  el siguiente request) y no la api-key del LLM. La vista de Configuración permite guardarlo,
  cambiarlo y borrarlo con «Salir».
- **D-F13-4 — El token se pide en una vista de Configuración, no en un portero fuera de la
  app (2026-12-15, responsable).** Con un estado global de acceso (`checking` /
  `disabled` / `ready` / `needs_token`) las vistas de datos no montan ni disparan peticiones
  mientras falte una clave válida: no hay que ir desbloqueando operación por operación. Al
  abrir con auth activa y sin clave válida se redirige a Configuración.

## 5. Semillero (pendientes sin issue; promocionan a §3 cuando maduren)

- **Tokens por usuario.** Varios tokens (lista en env o tabla en Supabase con hash) o Supabase
  Auth JWT; la cabecera `Authorization: Bearer` ya queda preparada para ese cambio.
- **Rate limit / cuota.** Tope de generaciones activas o de peticiones por minuto por token;
  el límite de gasto del proveedor sigue siendo la red de seguridad externa.
- **Validación de longitud mínima del token.** Hoy se documenta generar con
  `secrets.token_urlsafe(32)`; un valor corto debilita el control.
- **Proteger o reducir el detalle de `/health/components`.** Hoy es público por D-6 de F9-01
  y no muestra secretos; si molesta, issue nuevo.
- **Higiene de secretos de plataforma.** Límites de gasto del proveedor y rotación periódica
  del token; revisar si conviene documentar un procedimiento de rotación en el README.

## 6. Criterios de cierre de la fase

- [ ] Toda fila de §3 en ✅ o re-planificada con motivo en la fila.
- [ ] Semillero §5 vacío o cada ítem con destino explícito.
- [ ] `cierre_documental_fase13.md` con lo implementado, hallazgos y qué quedó abierto.
- [ ] `evidencias_fase13.md` con las afirmaciones citables de los issues cerrados (diferido:
      lo crea el primer issue que produzca una afirmación medible citable; F13-01 es un
      control de acceso, no una afirmación de calidad).
- [ ] Suite rápida y capas gated como las dejó la fase anterior, salvo lo añadido por issues
      cerrados de esta fase.

## 7. Estado de implementación

2026-12-15: fase abierta en la rama `seguridad/auditoria-credenciales` (base `origin/main`
`aafa4d1`). F13-01 redactado (🔲 pendiente de implementación). Refs refrescadas el
2026-12-15 sobre `main` con `feature/embeddings-gateway` ya integrado: 17 operaciones
protegidas (+`GET /documents/{id}/download` de d-12-v2), `requestBlob()` y
`embeddings_extra_headers` cubiertos. `evidencias_fase13.md` diferido a la primera afirmación citable (F13-01 es control de
acceso, no una afirmación medible de calidad). Los pasos manuales de Render (definir
`ACCESS_TOKEN`) los aplica el responsable al desplegar (§11 del issue).

2026-12-15: F13-01 implementado en la rama `seguridad/f13-01-autenticacion-api-token` y
cerrado (✅): revisión de cierre del agente (suite 949 passed, 15 deselected; `npm run build`
y `npm run lint` verdes; prueba viva con `ACCESS_TOKEN`: 401 en las 17 sin cabecera, salud
pública, docs en 404 y preflight con `Authorization`) y revisión manual del responsable en
local. Queda para el responsable mergear la rama a `main` y, después de que desplieguen
Render y el workflow `Frontend CI/CD`, definir `ACCESS_TOKEN` en Render (orden de §11 del
issue). La fase sigue abierta (sin `cierre_documental_fase13.md`).
