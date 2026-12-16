# Issue F13-01 — Acceso a la API con token Bearer compartido y vista de Configuración en el SPA

> **Estado:** ✅ revisado y cerrado (2026-12-15, rama
> `seguridad/f13-01-autenticacion-api-token`): revisión de cierre del agente + revisión
> manual y confirmación del responsable — ver §11.
> **Prioridad:** alta — la API desplegada en Render hoy es pública sin autenticación:
> cualquiera con la URL puede leer/borrar documentos y resultados y gastar los tokens de la
> api-key del LLM. La api-key en sí no está expuesta (ver §1.1); el hueco es el acceso.
> **Depende de:** nada nuevo que construir. No cambia `schema.sql`, el pipeline, las
> llamadas al proveedor LLM ni el contrato funcional de las respuestas de negocio. La suite
> actual construye `Settings` sin `ACCESS_TOKEN` y debe seguir verde con la auth desactivada
> (D-1). El frontend no tiene runner de tests: se valida con build + lint + checklist manual.
> **Tipo:** seguridad — backend + frontend en el mismo issue y rama (pedido del responsable).
> **Rama:** implementar en rama nueva desde `main`; este .md vive en
> `seguridad/auditoria-credenciales`, que se fusiona a `main` con la Fase 13. Refs
> verificadas el 2026-12-15 sobre `main` con `feature/embeddings-gateway` (`5dbec57`) ya
> integrado (incluye el endpoint `GET /documents/{id}/download` de d-12-v2, `requestBlob()`
> en el SPA y `embeddings_extra_headers` en `Settings`).
> **Nota de uso:** las refs de §1 y los mapas de §4 son la recolección hecha al redactar
> sobre la base indicada, no verdad congelada: el implementador contrasta con el árbol vivo y una
> corrida antes de tocar código. Si algo no coincide (línea desplazada, contrato distinto),
> lo anota en §11 y lo consulta; no lo corrige en silencio.

---

## Qué hay que hacer (resumen ejecutivo)

Añadir autenticación por token Bearer compartido a la API desplegada: una variable
`ACCESS_TOKEN` en el backend que, si está definida, exige `Authorization: Bearer <token>` en
las **17 operaciones de datos y acciones** (documentos, generaciones y resultados) y responde
`401 UNAUTHORIZED` sin él; si no está definida o está vacía, la autenticación queda
desactivada (local y tests actuales intactos). `GET /api/v1/health` y
`GET /api/v1/health/components` siguen públicos (D-6 de F9-01). En el SPA: una vista
**Configuración** (`/settings`, botón de engranaje en el topbar) con campo de clave
(tipo contraseña), «Guardar y probar» y «Salir»; la clave se guarda en `localStorage`; un
estado global de acceso hace un sondeo único al abrir, bloquea las vistas de datos mientras
falta una clave válida (redirige a Configuración, sin errores en cascada) y ante cualquier
`401` posterior borra la clave y vuelve a Configuración. El token nunca se envía al LLM:
`LLM_API_KEY` y `LLM_EXTRA_HEADERS` siguen siendo tráfico backend→proveedor (§1.4). No se
cambia el esquema ni el pipeline; `docs/openapi.yaml` documenta el esquema Bearer y el 401.

---

## 1. Contexto del problema (estado actual del código)

### 1.1 Lo que ya está bien: la api-key del LLM no sale del servidor

- `ai_service/config.py:19,27,57,89`: docstring «la clave de servicio nunca sale del
  servidor» y las tres credenciales son `SecretStr | None` (`supabase_service_role_key`,
  `llm_api_key`, `embeddings_api_key`).
- Solo las factories extraen el valor: `ai_service/clients/llm_factory.py:67-70`,
  `ai_service/clients/embeddings_factory.py:47-50`, `ai_service/clients/supabase.py:9-13`.
  Los clientes OpenAI/Anthropic reciben la clave ahí (`llm_factory.py:26-48`).
- El SPA solo compila `VITE_API_URL` (`frontend/src/shared/api/http.ts:7-8`;
  `frontend/.env.example:1-5`); no hay `supabase-js` ni peticiones directas a Supabase, y
  todo el HTTP pasa por `shared/api/http.ts` (`request()` :74-87, `requestBlob()` :94-118,
  `uploadFormData()` :124-135, `send()` :50-71). No hay `fetch` fuera de ese archivo, ni
  `EventSource`/WebSocket, ni descargas por URL directa a la API (los ZIP de descarga se arman
  en cliente; la descarga binaria del documento pasa por `requestBlob()`).
- Errores y logs tachan secretos: `ai_service/core/startup_checks.py:183-197`
  (`secret_values` + `describe_error`) y `ai_service/core/preflight.py:21-22,83` (campos
  `_SECRET_FIELDS`). Hay test de que `/health/components` no filtra claves
  (`tests/test_health_components.py:89-101`).
- `config_snapshot` solo guarda `semantic_clustering_enabled` y `method_type`
  (`ai_service/services/generations.py:102-105`); `Document` no expone `storage_path`
  (`ai_service/schemas/documents.py:13-22`). No hay `.env` commiteado en ninguna rama del
  historial (solo `.env.example`); `.gitignore` de backend y frontend excluye `.env`.
- `/api/v1/health/components` es público a propósito: D-6 de
  `Fase 9/issue_f9-01_diagnostico_arranque.md:337` y `tests/test_health_components.py:93`
  («sin cabecera ni cookie especial»); varios tests lo llaman sin auth
  (`tests/test_main_startup.py:103,119,133,163,174,215,270,294`).

### 1.2 Lo que falta: la API desplegada no pide ninguna credencial

- Ninguna ruta usa autenticación: los routers solo dependen del servicio
  (`ai_service/api/dependencies.py:10-22`); no existe `Authorization`/`Bearer`/`APIKeyHeader`
  en `ai_service/`.
- CORS (`ai_service/main.py:370-376`) tiene `allow_origins` desde `FRONTEND_ORIGINS`,
  `allow_credentials=False`, `allow_methods=["GET","POST","DELETE"]` y
  `allow_headers=["Content-Type"]`. CORS **solo lo aplica el navegador**: `curl`, Postman u
  otro servidor lo ignoran; además un `POST` multipart a `/api/v1/documents` es una petición
  CORS «simple» (sin preflight), así que una página maliciosa puede enviarla y ejecutar la
  subida aunque no pueda leer la respuesta.
- Inventario real: **19 operaciones en 15 paths**; 17 operaciones de datos/acciones en 13
  paths se protegen; las 2 de salud quedan públicas (D-2):

| Archivo de rutas | Operaciones | Refs | Se protege |
|---|---|---|---|
| `health.py` | 2: `GET /health`, `GET /health/components` | `ai_service/api/routes/health.py:10-23` | No (D-2 / D-6 de F9-01) |
| `documents.py` | 5: `POST /documents`, `GET /documents`, `GET /documents/{id}`, `GET /documents/{id}/download` (binario, d-12-v2), `DELETE /documents/{id}` | `ai_service/api/routes/documents.py:26-116` | Sí |
| `generations.py` | 6: `POST /generations`, `GET /generations`, `GET /generations/{id}`, `DELETE /generations/{id}`, `POST /generations/{id}/cancel`, `GET /generations/{id}/events` (hoy 501) | `ai_service/api/routes/generations.py:25-104` | Sí |
| `results.py` | 6: `GET .../user-stories`, `.../requirements`, `.../clusters`, `.../test-cases`, `.../test-cases/{id}`, `.../traceability` | `ai_service/api/routes/results.py:34-125` | Sí |

- Además FastAPI publica por defecto `/docs`, `/redoc` y `/openapi.json`
  (`ai_service/main.py:369` no desactiva nada). No los consume el SPA; el contrato versionado
  está en `docs/openapi.yaml`. `tests/test_results_api.py:446-460` consulta `/openapi.json`
  con la configuración de test (sin token), así que se pueden ocultar solo cuando
  `ACCESS_TOKEN` esté definido (D-3).
- `docs/openapi.yaml` tiene 19 paths (el último, `/documents/{document_id}/download`, de
  d-12-v2): documenta 4 paths propuestos sin handler (`x-status: proposed` en la relación
  PATCH `:734-738`, y `/metrics`, `/metrics/{metric_name}`, `/findings` en `:780`, `:810`,
  `:844`). El esquema de seguridad se añade sin tocar handlers; la seguridad global cubre
  también esos paths propuestos. `components` empieza en `:878`, `responses` en `:936` y
  `schemas` en `:998`; los errores usan `$ref: "#/components/schemas/Error"`.

### 1.3 Qué no es el token de acceso: `LLM_EXTRA_HEADERS` va en sentido contrario

- `LLM_EXTRA_HEADERS` es un objeto JSON opcional del backend
  (`ai_service/config.py:67-70`) que se pasa como `default_headers` al SDK del proveedor
  (`ai_service/clients/llm_factory.py:33,47`). Existe para gateways OpenAI-compatibles que
  exigen una cabecera de sesión (p. ej. `x-opencode-session` en OpenCode Go;
  `backend/.env.example:64-66`). Es tráfico **backend → proveedor**, no SPA → backend.
- El token de acceso nuevo es **SPA → backend** y no se reenvía al LLM; las llamadas al
  proveedor siguen usando `LLM_API_KEY` (D-6). No hay que cambiar ni el modo de enviar
  `LLM_EXTRA_HEADERS` ni el cliente del proveedor.
- Detalle de higiene: hoy `llm_extra_headers` y `embeddings_extra_headers` (este último,
  añadido con `feature/embeddings-gateway`) no están en `_SECRET_FIELDS`
  (`ai_service/core/preflight.py:22`) ni en `secret_values()` (`startup_checks.py:183-186`),
  así que un error de validación de esas variables podría imprimir su valor crudo (una
  cabecera de sesión del gateway) en logs/pre-flight. Se incluyen en la redacción (§4.5).

### 1.4 Frontend: un único punto HTTP y un hueco para Configuración

- `frontend/src/app/App.tsx:7-9` envuelve `RouterProvider` en `AppProviders`;
  `frontend/src/app/providers/AppProviders.tsx:7-13` solo monta `ThemeProvider` +
  `CssBaseline` (no hay estado de auth ni token).
- La ruta raíz monta `AppShell` como layout (`frontend/src/app/routes.tsx:31-58`) y
  `AppShell` usa `AppLayout` sin pasar `actions` (`frontend/src/app/AppShell.tsx:23-31`),
  aunque `AppLayout` ya acepta `actions?: ReactNode` para el lado derecho del topbar
  (`frontend/src/components/layout/AppLayout.tsx:32`). Los ítems de navegación actuales son
  cuatro (`generation`, `generation-list`, `results`, `documents`;
  `frontend/src/app/navigation.tsx:9-34`); `ROUTES` está en `frontend/src/app/paths.ts:4-11`.
  Las vistas pesadas se cargan con
  `lazy()` desde `frontend/src/app/lazyRoutes.tsx:9-27`.
- `ApiError` ya expone `status` y `code` (`frontend/src/shared/api/ApiError.ts:8-19`), así
  que el `401` se detecta sin tocar cada servicio. El proxy de desarrollo reenvía `/api` a
  `127.0.0.1:8000` (`frontend/vite.config.ts:9,18`).
- El `.env` local del responsable (revisado solo por nombres de variable el 2026-12-15) no
  define `ACCESS_TOKEN`; el backend local actual arranca sin auth hasta que se le añada.

---

## 2. Objetivos medibles

1. Con `ACCESS_TOKEN` definido, las 17 operaciones de §1.2 sin cabecera, con esquema
   distinto de Bearer o con token incorrecto responden `401` con el cuerpo común
   `{"error": {"code": "UNAUTHORIZED", "message": "...", "details": {}}}`; con
   `Authorization: Bearer <ACCESS_TOKEN>` responden exactamente como hoy (mismos códigos y
   cuerpos: 200/201/202/204/400/404/409/501 según cada caso).
2. Con `ACCESS_TOKEN` ausente o vacío, el comportamiento es idéntico al actual: ninguna
   petición exige cabecera y la suite existente queda verde sin modificaciones.
3. `GET /api/v1/health` y `GET /api/v1/health/components` devuelven 200 sin cabecera también
   con `ACCESS_TOKEN` definido (se conserva D-6 de F9-01).
4. Ni `ACCESS_TOKEN` ni los valores de `LLM_EXTRA_HEADERS`/`EMBEDDINGS_EXTRA_HEADERS`
   aparecen en logs, pre-flight, `/health/components`, respuestas de error ni en el SPA; hay
   tests que lo comprueban.
5. Con `ACCESS_TOKEN` definido, `/docs`, `/redoc` y `/openapi.json` responden `404` con el
   formato de error común; sin `ACCESS_TOKEN` siguen disponibles (el test existente de
   `/openapi.json` sigue verde).
6. `docs/openapi.yaml` documenta `bearerAuth`, la seguridad global con excepción de Health y
   la respuesta `401` en las operaciones protegidas; el contrato valida el cuerpo 401 contra
   el esquema `Error` y `tests/test_contract.py` sigue verde.
7. En el SPA: con auth activa y sin clave válida, al abrir se muestra Configuración y ninguna
   vista de datos dispara peticiones; guardar una clave válida entra a la app; recargar o
   abrir otra pestaña conserva la clave (`localStorage`); «Salir» la borra; un 401 en
   cualquier petición posterior borra la clave y vuelve a Configuración; con auth desactivada
   (local) entra directo sin pedir clave. La descarga y la vista previa de un documento
   (vía `requestBlob()`) llevan `Authorization` y se comportan igual ante un 401.
8. `npm run build` y `npm run lint` en `frontend/` pasan; suite backend completa verde;
   output real pegado en §11.

---

## 3. Alcance

**Dentro**

- Backend: campo `access_token` en `Settings`, dependencia `require_access_token`,
  `Unauthorized` → 401, wiring en `include_router`, CORS con `Authorization`, docs
  condicionadas, redacción de `access_token`, `llm_extra_headers` y
  `embeddings_extra_headers`, `docs/openapi.yaml`, `.env.example`, `README.md` y tests.
- Frontend: módulo del token en `localStorage`, cabecera `Authorization` en todas las
  peticiones del SPA, estado global de acceso con sondeo inicial, vista Configuración con
  «Guardar y probar» / «Salir», botón de engranaje en el topbar, guard de rutas y manejo
  global del 401.
- Checklist manual de navegador en §6 (no hay runner de frontend).
- **Manual del responsable (no va en el repo):** definir `ACCESS_TOKEN` en el dashboard de
  Render; confirmar que `FRONTEND_ORIGINS` tiene el origen exacto de Vercel; rotar el token
  cambiando la variable en Render y re-compartiendo la nueva clave.

**Fuera**

- Tokens por usuario, login, cuentas, Supabase Auth o multi-token (semillero F13 §5).
- Rate limit, cuota o tope de generaciones activas.
- Cambiar el uso de `LLM_API_KEY`/`LLM_EXTRA_HEADERS`/`EMBEDDINGS_API_KEY`/
  `EMBEDDINGS_EXTRA_HEADERS` hacia el proveedor (solo su redacción en logs/pre-flight).
- Cambiar `supabase/schema.sql`, RLS, RPC, `ai_service/pipeline/**`, `config_snapshot` o
  respuestas de negocio.
- Proteger `/api/v1/health/components` (se mantiene público por D-6 de F9-01).
- Rediseñar la navegación: Configuración se abre desde el botón de engranaje del topbar
  (`actions`), no se añade a `NAV_ITEMS`.

---

## 4. Diseño

### 4.1 Configuración y secreto (`ACCESS_TOKEN`)

- `ai_service/config.py`: nuevo campo `access_token: SecretStr | None = None` (variable de
  entorno `ACCESS_TOKEN`, junto al bloque de credenciales). Añadirlo al validador
  `_empty_secret_as_none` (`config.py:173-179`): vacío ≡ ausente (además
  `env_ignore_empty=True` en `config.py:22-24`). Semántica: `None` → auth desactivada;
  valor no vacío → auth activada.
- Documentar en `backend/.env.example` (bloque nuevo junto a `FRONTEND_ORIGINS` o al inicio
  de la sección de credenciales) y en `backend/README.md` (§8 Configuración / §9): qué hace
  la variable, que ausente/vacía desactiva, que se genera con
  `python -c "import secrets; print(secrets.token_urlsafe(32))"`, que vive solo en el
  servidor (dashboard de Render) y que **nunca** se pone en una variable `VITE_*` ni en el
  repositorio. La rotación es cambiar el valor en Render (el servicio se reinicia) y
  compartir la clave nueva; no requiere redeploy del SPA.

### 4.2 Dependencia `require_access_token` (`ai_service/api/security.py`, nuevo)

- Fábrica `make_require_access_token(settings: Settings)` que devuelve la dependencia de
  FastAPI (recibe `Request`); se construye en `create_app` con `app_settings` (evita leer
  `app.state` y funciona también sin lifespan).
- Lógica:
  1. Si `settings.access_token is None` → `return` (auth desactivada; D-1).
  2. Leer `Authorization`; debe ser `Bearer <token>` (esquema sin distinguir mayúsculas,
     un espacio, token no vacío). Cualquier otra cosa → `Unauthorized`.
  3. Comparar con `secrets.compare_digest` **en bytes UTF-8** (la comparación en `str`
     exige ASCII y un header no ASCII lanzaría `TypeError`): `candidate.encode("utf-8")`
     contra `settings.access_token.get_secret_value().encode("utf-8")`.
  4. No registrar nunca el header ni el token (ni en logs de error ni en `details`).
- `ai_service/core/errors.py`: `Unauthorized(AppError)` con `code = "UNAUTHORIZED"` y
  mensaje por defecto «Se requiere una clave de acceso válida.».
  `ai_service/api/errors.py`: añadir `Unauthorized: 401` a `_STATUS_BY_ERROR` (`:29-42`);
  el handler existente (`:81-86`) ya devuelve el formato común. Sin cabecera
  `WWW-Authenticate` en v1 (el SPA usa el status 401 y el código; D-4).

### 4.3 Wiring de routers y CORS (`ai_service/main.py`)

- En `create_app`, crear `require = make_require_access_token(app_settings)` y pasar
  `dependencies=[Depends(require)]` a los tres routers de datos/acciones
  (`main.py:378-381`): `documents`, `generations`, `results`. `health` se incluye sin la
  dependencia (sigue público; D-2).
- **No** implementarlo como middleware global: el preflight `OPTIONS` del navegador no
  lleva `Authorization` y `CORSMiddleware` debe poder responderlo. Con dependencias de
  router, `CORSMiddleware` atiende el `OPTIONS` antes de enrutar y no se ve afectado.
- `allow_headers=["Content-Type", "Authorization"]` en `main.py:375`: sin esto el navegador
  falla el preflight al mandar el token.
- Docs condicionadas en la construcción de `FastAPI` (`main.py:369`): cuando
  `app_settings.access_token` está definido, `docs_url=None`, `redoc_url=None` y
  `openapi_url=None`; cuando no, los valores por defecto actuales (D-3).

### 4.4 Contrato (`backend/docs/openapi.yaml`)

- En `components` (`:878`), añadir:
  ```yaml
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
  ```
- `security:` global a nivel raíz (`- bearerAuth: []`) y `security: []` en `GET /api/v1/health`
  y `GET /api/v1/health/components` (`:91-106` y `:108-134`).
- En `components.responses` (`:936`), nuevo `Unauthorized` (401) con
  `$ref: "#/components/schemas/Error"` y ejemplo `{error: {code: UNAUTHORIZED, message: ...}}`;
  añadir `"401": {"$ref": "#/components/responses/Unauthorized"}` a las 17 operaciones
  protegidas (documents 5, generations 6, results 6), incluida
  `GET /api/v1/documents/{document_id}/download`. Los paths propuestos (`:734-738`,
  `:780`, `:810`, `:844`) heredan la seguridad global; no se tocan handlers.
- Actualizar la descripción del YAML (cabecera, `:1-71`) con una línea sobre el acceso Bearer
  cuando `ACCESS_TOKEN` está configurado. `tests/test_contract.py:17-36` y
  `tests/test_contracts.py` deben seguir cargando el YAML sin cambios.

### 4.5 Higiene de secretos

- `ai_service/core/preflight.py:22`: añadir `"access_token"`, `"llm_extra_headers"` y
  `"embeddings_extra_headers"` a `_SECRET_FIELDS` (no se imprime su valor en `config_invalida`;
  el nombre de variable sí).
- `ai_service/core/startup_checks.py:183-186`: `secret_values()` incluye
  `settings.access_token` (si no es `None`) y los valores de `settings.llm_extra_headers` y
  `settings.embeddings_extra_headers` (dicts de cabeceras de los gateways), para que
  `describe_error` (`:189-197`) también los tache en `detail` de `/health/components` y logs.

### 4.6 Frontend: almacenamiento, estado global y vista Configuración

- **Almacén del token** (`frontend/src/shared/api/accessToken.ts`, nuevo): clave constante
  `testgen.access_token` en `localStorage`; `getAccessToken()`, `setAccessToken(token)`,
  `clearAccessToken()` con `try/catch` por si `localStorage` no está disponible. Exportar
  desde `frontend/src/shared/api/index.ts`.
- **HTTP** (`frontend/src/shared/api/http.ts`): en `send()`/`request()`/`requestBlob()`/
  `uploadFormData()`, adjuntar `Authorization: Bearer <token>` cuando haya token guardado
  (también en `uploadFormData`, que hoy solo manda `Accept`, `:132`). Ojo con
  `requestBlob()` (`:94-118`), que hace su propio `fetch` (`:100`) con `Accept: */*` (`:103`)
  para la descarga binaria del documento y la usa la vista previa: también debe llevar el
  `Authorization` y notificar el 401 global (conviene centralizar las cabeceras y el
  tratamiento del 401 en un helper común para que `send()` y `requestBlob()` no diverjan).
  Al recibir `401` con code `UNAUTHORIZED` en una petición normal, notificar a un manejador
  global registrado (limpiar token + pasar a `needs_token`) y seguir lanzando `ApiError` como
  hoy. La llamada
  de prueba con una clave candidata (Configuración) **no** debe disparar ese manejador:
  usar un helper aparte (p. ej. `probeAccess(candidate?: string | null)`) que hace
  `fetch` a `GET /api/v1/documents?limit=1` con la cabecera explícita y devuelve
  `ok` / `unauthorized` (los errores de red se propagan como `ApiError`).
- **Estado global** (`frontend/src/app/providers/AuthProvider.tsx`, nuevo; montado en
  `AppProviders.tsx` dentro de `ThemeProvider`): contexto con
  `status: "checking" | "disabled" | "ready" | "needs_token"`, `notice` y acciones
  `retry()`, `signIn(candidate)`, `signOut()`.
  - Al montar: si hay token guardado se prueba con él; si no, se prueba sin cabecera. `200`
    → `ready` (con token) o `disabled` (sin token guardado: el backend no pide clave);
    `401` → borrar token guardado y `needs_token`. Error de red (Render dormido, caída) →
    seguir en `checking` con `notice` y botón «Reintentar»; no confundir con clave inválida.
  - `signIn(candidate)`: `probeAccess(candidate)`; `200` → `setAccessToken(candidate)` +
    `ready`; `401` → devolver error «Clave de acceso incorrecta.» sin guardar nada; error
    de red → mensaje de conexión.
  - `signOut()`: `clearAccessToken()` + `needs_token` (en `disabled` no aplica).
  - Un 401 global posterior: `clearAccessToken()`, `needs_token` y aviso «La clave de acceso
    ya no es válida. Introdúcela de nuevo.».
- **Guard de rutas**: mientras `status === "needs_token"` y la ruta no sea `/settings`, el
  SPA redirige a `/settings` (`replace`); mientras `checking`, pantalla de carga
  «Comprobando acceso…». Las vistas de datos no deben montarse ni lanzar peticiones fuera
  de los estados `ready`/`disabled` (implementable en `AppShell.tsx` o en un wrapper de
  ruta; el efecto observable es el de la tabla de §4.7).
- **Vista Configuración**: ruta `ROUTES.settings = "/settings"` en `paths.ts`; página en
  `frontend/src/features/settings/pages/SettingsPage.tsx` (nuevo) con wrapper
  `frontend/src/app/SettingsRoute.tsx` (nuevo) y entrada `lazy()` en `lazyRoutes.tsx`
  (mismo patrón que las otras vistas); ruta hija dentro de `AppShell` en `routes.tsx`.
  - Botón de engranaje en el topbar: `AppShell` pasa `actions` a `AppLayout` con un
    `IconButton` (aria-label «Configuración») que navega a `ROUTES.settings` (`AppLayout.tsx:32`).
  - Contenido: título «Configuración»; estado del acceso (`disabled`: texto «El acceso con
    clave está desactivado en este entorno.» sin formulario; `needs_token`/`ready`:
    formulario con `TextField` `type="password"`, label «Clave de acceso», botón
    «Guardar y probar» y, si hay clave guardada, botón «Salir»). En `needs_token` mostrar el
    aviso correspondiente (inicial o «ya no es válida»); en `ready`, permitir cambiar la
    clave con el mismo formulario. Al guardar con éxito, navegar a `ROUTES.generation` («/»).
  - Accesibilidad: botón con aria-label, campo con label visible, mensajes de error en
    `role="alert"` o equivalente MUI.
- Sin variables `VITE_*` nuevas: la clave la escribe el usuario y nunca se compila en el
  bundle; el SPA no la reenvía al proveedor LLM.

### 4.7 Tabla de estados del acceso en el SPA

| Estado | Cuándo | Qué ve el usuario | ¿Vistas de datos montan? |
|---|---|---|---|
| `checking` | arranque: sondeo en curso | «Comprobando acceso…»; si falla la red, aviso + «Reintentar» | No |
| `disabled` | sondeo `200` sin token guardado (backend sin `ACCESS_TOKEN`) | app normal; Configuración informa «desactivado» | Sí |
| `needs_token` | sondeo `401`, o 401 en cualquier petición posterior | Configuración con aviso (inicial o «ya no es válida») | No (redirige a `/settings`) |
| `ready` | sondeo `200` con token guardado, o `signIn` correcto | app normal; Configuración permite cambiar clave o «Salir» | Sí |

### 4.8 Lo que no cambia

- `LLM_API_KEY`, `LLM_EXTRA_HEADERS` (y `EMBEDDINGS_API_KEY`/`EMBEDDINGS_EXTRA_HEADERS`) y
  las llamadas backend→proveedor: mismo uso y misma dirección; solo se añaden a la redacción
  de logs/pre-flight.
- `supabase/schema.sql`, RLS, RPC, bucket privado, pipeline P1–P7, `config_snapshot`,
  `services/generations.py` y las respuestas de negocio de todos los endpoints.
- `/api/v1/health` y `/api/v1/health/components` siguen públicos y sin cabecera especial.
- `FRONTEND_ORIGINS` y CORS siguen igual salvo añadir `Authorization` a `allow_headers`.

---

## 5. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `backend/ai_service/config.py` | `access_token: SecretStr \| None = None`; añadir al validador `_empty_secret_as_none` |
| 2 | `backend/ai_service/api/security.py` | **NUEVO**: `make_require_access_token(settings)` (Bearer, `compare_digest` en bytes, sin logs del header) |
| 3 | `backend/ai_service/core/errors.py` | `Unauthorized(AppError)` con `code = "UNAUTHORIZED"` |
| 4 | `backend/ai_service/api/errors.py` | `Unauthorized: 401` en `_STATUS_BY_ERROR` |
| 5 | `backend/ai_service/main.py` | construir dependencia; `include_router` con `dependencies=[Depends(...)]` en documents/generations/results; `allow_headers` con `Authorization`; `docs_url`/`redoc_url`/`openapi_url` condicionados a `access_token` |
| 6 | `backend/ai_service/core/preflight.py` | `_SECRET_FIELDS` += `access_token`, `llm_extra_headers`, `embeddings_extra_headers` |
| 7 | `backend/ai_service/core/startup_checks.py` | `secret_values()` incluye `access_token` y valores de `llm_extra_headers` y `embeddings_extra_headers` |
| 8 | `backend/docs/openapi.yaml` | `securitySchemes.bearerAuth`; `security` global y `security: []` en Health; componente `responses.Unauthorized` (401) y `401` en las 17 operaciones protegidas; nota en la descripción |
| 9 | `backend/.env.example` | bloque de `ACCESS_TOKEN` (vacío en local = auth desactivada; generación con `secrets.token_urlsafe(32)`; nunca `VITE_*`) |
| 10 | `backend/README.md` | documentar acceso con token, variable `ACCESS_TOKEN`, cabecera `Authorization: Bearer` y rotación (§8/§9 y §4.3 si aplica) |
| 11 | `backend/tests/test_auth.py` | **NUEVO**: casos de §6 |
| 12 | `backend/tests/test_http_errors_and_cors.py` | test de preflight con `Access-Control-Request-Headers: authorization` y `allow-headers` resultante |
| 13 | `backend/tests/test_health_components.py` | extender el test de «sin secretos» para incluir `ACCESS_TOKEN`, `llm_extra_headers` y `embeddings_extra_headers` |
| 14 | `backend/tests/test_contract.py` | validar el cuerpo `401` contra el esquema `Error` (y `securitySchemes`/`security` del YAML) |
| 15 | `frontend/src/shared/api/accessToken.ts` | **NUEVO**: `localStorage` con clave `testgen.access_token` (`get/set/clear`) |
| 16 | `frontend/src/shared/api/http.ts` | `Authorization: Bearer` en `request()`/`requestBlob()`/`uploadFormData()`/`send()` (helper común de cabeceras); manejo global del 401; `probeAccess()` para la prueba de clave |
| 17 | `frontend/src/shared/api/index.ts` | exportar helpers del token/probe |
| 18 | `frontend/src/app/providers/AuthProvider.tsx` | **NUEVO**: estado global del acceso, sondeo inicial, `signIn`/`signOut`, aviso de 401 |
| 19 | `frontend/src/app/providers/AppProviders.tsx` | montar `AuthProvider` |
| 20 | `frontend/src/features/settings/pages/SettingsPage.tsx` | **NUEVO**: vista Configuración (estado, campo clave, Guardar y probar, Salir) |
| 21 | `frontend/src/app/SettingsRoute.tsx` | **NUEVO**: wrapper de ruta de la vista (patrón de las otras) |
| 22 | `frontend/src/app/lazyRoutes.tsx` | exportar `SettingsRoute` con `lazy()` |
| 23 | `frontend/src/app/paths.ts` | `ROUTES.settings = "/settings"` |
| 24 | `frontend/src/app/routes.tsx` | registrar la ruta de Configuración dentro de `AppShell`; guard de redirección a `/settings` cuando `needs_token` |
| 25 | `frontend/src/app/AppShell.tsx` | botón de engranaje en `actions` del topbar; pantalla de `checking`/redirección si el guard no vive aparte |

**No se toca**

- `backend/supabase/schema.sql` (tablas, RLS, RPC, bucket), `backend/ai_service/pipeline/**`,
  `services/generations.py`, `schemas/**`, `repositories/**`.
- `backend/ai_service/clients/llm_factory.py`, `openai_llm.py`, `anthropic_llm.py`,
  `ollama_llm.py`, `embeddings_factory.py`, `supabase.py` (el comportamiento del proveedor
  y de las credenciales no cambia; la redacción se hace en `preflight.py` y
  `startup_checks.py`).
- `backend/tests/**` existentes salvo los archivos 12–14 (añadir casos, no quitar ni
  cambiar los existentes); `conftest.py` no necesita cambios (`make_settings` acepta
  `access_token=...` por `**overrides`).
- `frontend/src/features/generation/**`, `history/**`, `traceability/**` (salvo el uso
  transparente de `http.ts`), `frontend/.env.example` (no hay variables nuevas),
  `frontend/vite.config.ts`.
- `vercel.json` y `.github/workflows/frontend-ci.yml`.

---

## 6. Pruebas

Comandos (desde `backend/` salvo el bloque de frontend):

```bash
venv/Scripts/python.exe -m pytest tests/test_auth.py tests/test_http_errors_and_cors.py tests/test_health_components.py tests/test_contract.py -q
venv/Scripts/python.exe -m pytest -q

cd ../frontend
npm run build
npm run lint
```

Casos mínimos de backend (`tests/test_auth.py` nuevo; usar `client_factory(access_token=...)`
de `tests/conftest.py:59-82`, sin depender del `.env` local; `make_settings` ya usa
`_env_file=None`, `conftest.py:45-48`). Token de prueba p. ej. `TOKEN = "test-access-token-123"`.

1. **Auth desactivada (regresión)**: con `client_factory()` (sin `access_token`),
   `GET /api/v1/documents` sin cabecera → 200; `POST /api/v1/generations` sin cabecera →
   202; `GET /api/v1/health` y `/health/components` → 200. La suite completa existente
   sigue verde sin tocarla.
2. **401 en las 17 operaciones**: parametrizar método + path, incluido
   `GET /documents/{id}/download` (y cuerpo mínimo: JSON `{"document_id": ...}` en
   `POST /generations`, multipart en `POST /documents`, nada en
   GET/DELETE/cancel) y comprobar con `access_token=TOKEN`: sin cabecera → 401; con
   `Authorization: Bearer wrong-token` → 401; con `Authorization: Basic <TOKEN>` → 401;
   `Authorization: Bearer ` vacío → 401. Cuerpo con el formato común (sin `detail`),
   `error.code == "UNAUTHORIZED"`, `message` no vacío, `details == {}`, y el token no
   aparece en la respuesta.
3. **Token válido**: las 17 con `Authorization: Bearer <TOKEN>` pasan la autenticación y
   responden con la lógica de negocio de siempre (p. ej. `GET /documents` → 200,
   `GET /generations/{uuid4}` → 404 `GENERATION_NOT_FOUND`, `GET /generations/{uuid4}/events`
   → 501 si el id no existe o `NOT_IMPLEMENTED` con id válido, `POST /documents` con archivo
   TXT → 201, `GET /documents/{id}/download` → 200 con el binario o 404 si no existe).
   Comparar códigos con los de un cliente sin token (auth desactivada).
4. **Salud pública con token activo**: `GET /api/v1/health` sin cabecera → 200
   `{"status":"ok"}`; `GET /api/v1/health/components` sin cabecera → 200 y valida contra
   `StartupReport`; con `access_token=TOKEN` definido.
5. **Docs condicionadas**: con `access_token=TOKEN`, `GET /docs`, `/redoc` y
   `/openapi.json` → 404 con formato de error común; sin token → 200 en los tres (y el test
   existente `tests/test_results_api.py:446-460` sigue pasando).
6. **Sin secretos**: `client_factory(access_token=TOKEN, llm_extra_headers={"x-opencode-session": "sess_secreta"}, embeddings_extra_headers={"x-opencode-session": "sess_emb_secreta"})`
   con un error de arranque forzado que incluya los valores (mismo patrón que
   `tests/test_health_components.py:89-101`): el JSON de `/health/components` no contiene
   `TOKEN`, `sess_secreta` ni `sess_emb_secreta` y sí contiene `***`. Además,
   `describe_settings_errors` con `llm_extra_headers="no-json"` (y
   `embeddings_extra_headers="no-json"`) no imprime el valor crudo en `problem.line`, y
   `secret_values(settings)` incluye los tres.
7. **Preflight CORS**: `OPTIONS /api/v1/documents` con `Origin` permitido,
   `Access-Control-Request-Method: GET` y `Access-Control-Request-Headers: authorization` →
   200 y `access-control-allow-headers` contiene `authorization` (sin distinguir
   mayúsculas); repetir con `access_token=TOKEN` y sin cabecera `Authorization` → 200 (el
   preflight no debe quedar bloqueado). Mantener los tests CORS existentes
   (`tests/test_http_errors_and_cors.py:44-52,83-90`).
8. **Contrato**: en `tests/test_contract.py`, pedir una ruta protegida sin token con
   `client_factory(access_token=TOKEN)` → 401 y validar el cuerpo contra `"Error"`; cargar
   el YAML y comprobar `components.securitySchemes.bearerAuth` (`type: http`, `scheme:
   bearer`), `security` global y `security: []` en `/api/v1/health` y
   `/api/v1/health/components`.
9. **Higiene**: `git diff --stat` no toca `schema.sql`, `ai_service/pipeline/**` ni los
   clientes del proveedor; la auth no añade dependencias nuevas a `requirements*.txt`.

Checklist manual del frontend (navegador; sin runner):

1. **Local sin `ACCESS_TOKEN`** (backend con `.env` actual, sin la variable): abrir el SPA →
   no queda en «Comprobando acceso…», entra directo; botón de engranaje → Configuración
   muestra «El acceso con clave está desactivado en este entorno.»; ninguna petición lleva
   `Authorization` (Network).
2. **Local con `ACCESS_TOKEN`** (p. ej. `ACCESS_TOKEN=... uvicorn ...` o variable en
   `backend/.env`): abrir el SPA → «Comprobando acceso…» → redirige a `/settings` con aviso;
   en Network solo el sondeo a `/api/v1/documents?limit=1` devuelve 401; ninguna vista de
   datos dispara peticiones.
3. **Clave incorrecta**: escribir un valor erróneo y «Guardar y probar» → mensaje «Clave de
   acceso incorrecta.», no se guarda nada (Application → Local Storage sin
   `testgen.access_token`), se queda en Configuración.
4. **Clave correcta**: guardar → redirige a «/» (Nueva generación) y funciona; F5 conserva
   la sesión sin pedir clave; abrir una pestaña nueva con la misma URL también entra
   (`localStorage`); moverse por las vistas no pierde el acceso.
5. **Salir**: botón «Salir» en Configuración → se borra `testgen.access_token` y vuelve a
   pedir clave al recargar.
6. **401 en caliente (rotación)**: estando dentro con token válido, cambiar `ACCESS_TOKEN`
   en el backend (reiniciar con otro valor) → la siguiente petición devuelve 401 → el SPA
   borra la clave y redirige a Configuración con el aviso de clave no válida; introducir la
   nueva y entrar.
7. **Red caída / Render dormido**: apagar el backend y abrir el SPA → mensaje de error de
   conexión con «Reintentar», no «clave incorrecta» ni bloqueo permanente; al volver el
   backend, «Reintentar» resuelve.
8. **Accesibilidad y consola**: botón del topbar con `aria-label="Configuración"`, campo de
   contraseña con label, foco visible en el formulario; consola sin logs del token;
   `npm run build` y `npm run lint` sin errores.
9. **Documentos (descarga y vista previa con `requestBlob()`)**: con clave guardada, entrar a
   Documentos, descargar un documento y abrir su vista previa → funcionan y en Network esas
   peticiones llevan `Authorization: Bearer`; rotar `ACCESS_TOKEN` en el backend y repetir →
   la primera descarga/vista previa devuelve 401, borra la clave y redirige a Configuración.

Orden de despliegue (manual del responsable, riesgo de §8): **primero** backend (sin
`ACCESS_TOKEN` sigue igual) y la SPA nueva; **después** definir `ACCESS_TOKEN` en Render. Si
se define antes de que la SPA nueva esté en Vercel, el SPA viejo fallará con 401 en todo.

---

## 7. Decisiones (cerradas salvo indicación)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Un único `ACCESS_TOKEN` por entorno en el backend; ausente o vacío → auth desactivada (local, tests y arranque actual intactos). Se define en el dashboard de Render; nunca en el repo ni en `VITE_*`. | Cerrada (responsable, 2026-12-15) |
| D-2 | Se protegen las 17 operaciones de datos/acciones (documents 5, generations 6, results 6); `GET /api/v1/health` y `GET /api/v1/health/components` quedan públicos (D-6 de F9-01). | Cerrada (responsable, 2026-12-15) |
| D-3 | Con `ACCESS_TOKEN` definido, `/docs`, `/redoc` y `/openapi.json` no se publican (`docs_url=None`, `redoc_url=None`, `openapi_url=None`); sin token quedan como hoy. | Cerrada (responsable, 2026-12-15) |
| D-4 | El 401 usa el formato común `{"error":{"code":"UNAUTHORIZED","message":...,"details":{}}}`; sin cabecera `WWW-Authenticate` en v1. | Cerrada (responsable, 2026-12-15) |
| D-5 | En el SPA el acceso vive en una vista de Configuración (`/settings`, engranaje en el topbar) con campo de clave (password), «Guardar y probar» y «Salir»; un estado global (`checking`/`disabled`/`ready`/`needs_token`) hace un sondeo único al abrir, redirige a Configuración mientras falte clave válida (sin errores en cascada), conserva la clave en `localStorage` y la limpia ante 401. | Cerrada (responsable, 2026-12-15) |
| D-6 | El token de acceso es solo SPA→backend: `LLM_API_KEY` y `LLM_EXTRA_HEADERS` (y, tras integrar `feature/embeddings-gateway`, `EMBEDDINGS_API_KEY`/`EMBEDDINGS_EXTRA_HEADERS`) no cambian de uso ni de dirección; solo se añaden a la redacción de secretos de logs/pre-flight. | Cerrada (responsable, 2026-12-15) |

No bloqueantes (fuera de este issue; semillero F13 §5):

| O | Tema | Estado |
|---|---|---|
| O-1 | Tokens por usuario / Supabase Auth (misma cabecera Bearer) | Abierta — no bloqueante |
| O-2 | Rate limit / cuota / tope de generaciones activas | Abierta — no bloqueante |
| O-3 | Validación de longitud mínima del token (hoy se documenta `token_urlsafe(32)`) | Abierta — no bloqueante |
| O-4 | Proteger o reducir el detalle de `/health/components` (hoy público por D-6 de F9-01) | Abierta — no bloqueante |

---

## 8. Riesgos

- **`localStorage` legible desde el navegador**: cualquier script del origen (XSS o extensión)
  o quien use ese navegador puede leer el token; se acepta (D-5) porque es un token
  compartido revocable, no la api-key del LLM; «Salir» lo borra y rotarlo en Render invalida
  el anterior. Es por origen: una preview de Vercel con otro dominio pedirá la clave otra vez
  (comportamiento esperado).
- **Arranque en frío de Render**: el sondeo inicial puede tardar decenas de segundos; la UI
  debe quedarse en «Comprobando acceso…» y los fallos de red mostrar «Reintentar», no
  «clave incorrecta» ni bucle de redirección. El sondeo usa `limit=1` (barato).
- **Preflight/CORS**: si se olvida `Authorization` en `allow_headers` o se implementa la auth
  como middleware que intercepta `OPTIONS`, el SPA deja de funcionar en cuanto hay token; el
  test §6.7 y la dependencia en `include_router` lo evitan.
- **Orden de despliegue**: activar `ACCESS_TOKEN` en Render antes de que la SPA nueva esté
  publicada deja al SPA viejo con 401 en todo; ver §6 (manual) — backend/SPA primero,
  variable después.
- **Docs y test existente**: con `ACCESS_TOKEN` definido `/openapi.json` da 404; la suite
  actual no lo define (`conftest.py:45-48`), así que sigue verde. Si alguien define
  `ACCESS_TOKEN` en su `.env` local, los tests no lo leen (`_env_file=None`), pero el
  servidor local sí lo aplica.
- **Token único**: no permite distinguir usuarios ni revocar a uno solo; rotar el token
  compartido afecta a todos (van a Configuración y reingresan la nueva). Es el alcance
  acordado (D-1); tokens por usuario quedan en O-1.
- **Fuga por logs**: cualquier `logger` que imprima cabeceras o el header `Authorization`
  filtraría el token; la dependencia no debe registrar el header y las pruebas de §6.6 lo
  cubren.

---

## 9. Criterios de cierre (checklist)

- [x] `Settings.access_token` (`SecretStr | None`, vacío ≡ ausente) y documentación en
      `.env.example` y `README.md` (generación y rotación incluidas).
- [x] `require_access_token` (Bearer, `compare_digest` en bytes, sin log del header);
      `Unauthorized` mapeado a 401 con el formato común.
- [x] 17 operaciones protegidas vía dependencia en `include_router`; `health` y
      `health/components` públicos (D-2); CORS `allow_headers` con `Authorization`.
- [x] `/docs`, `/redoc`, `/openapi.json` ocultos solo cuando `ACCESS_TOKEN` está definido.
- [x] `access_token`, `llm_extra_headers` y `embeddings_extra_headers` redactados en logs,
      pre-flight y `/health/components`; tests que lo verifican.
- [x] `docs/openapi.yaml` con `bearerAuth`, seguridad global, `security: []` en Health y
      `401` en las operaciones protegidas; contrato valida el 401.
- [x] Frontend: token en `localStorage`, `Authorization` en todas las peticiones (incluida
      `requestBlob()` para descarga/vista previa de Documentos), estado global con sondeo,
      vista Configuración con «Guardar y probar»/«Salir», engranaje en el topbar, redirección
      a `/settings` sin clave válida y limpieza ante 401.
- [x] `tests/test_auth.py` verde, tests de CORS/health/contrato ampliados, suite completa
      verde; `npm run build` y `npm run lint` verdes; checklist manual de §6 ejecutado.
- [x] `git diff --stat`: solo los archivos de §5; sin cambios en `schema.sql`,
      `ai_service/pipeline/**`, `config_snapshot` ni clientes del proveedor.
- [x] Fila F13-01 de `fase13.md` §3 actualizada a 🟡 y luego a ✅ al cierre, y §11 con fecha,
      archivos tocados, output real de pytest/build/lint, desviaciones y «Revisión y cierre».

---

## 10. Referencias

| Tema | Archivo:línea |
|---|---|
| Credenciales como `SecretStr` y docstring | `ai_service/config.py:19,27,57,89` |
| Validador vacío ≡ ausente | `ai_service/config.py:173-179` (con `feature/embeddings-gateway` integrado) |
| `LLM_EXTRA_HEADERS` (backend→proveedor) | `ai_service/config.py:67-70`; `clients/llm_factory.py:33,47`; `backend/.env.example:64-66` |
| Factories consumen las claves | `clients/llm_factory.py:26-48,67-70`; `clients/embeddings_factory.py:47-50`; `clients/supabase.py:9-13` |
| CORS actual | `ai_service/main.py:370-376` |
| Routers incluidos y FastAPI | `ai_service/main.py:369,378-381` |
| Dependencias solo de servicio | `ai_service/api/dependencies.py:10-22` |
| Rutas documents (5) | `ai_service/api/routes/documents.py:26-116` |
| Rutas generations (6) | `ai_service/api/routes/generations.py:25-104` |
| Rutas results (6) | `ai_service/api/routes/results.py:34-125` |
| Rutas health (2, públicas) | `ai_service/api/routes/health.py:10-23` |
| Mapa de errores y handlers | `ai_service/api/errors.py:29-42,53-62,81-86` |
| `AppError` | `ai_service/core/errors.py:9-18` |
| Redacción de secretos | `ai_service/core/startup_checks.py:183-197`; `ai_service/core/preflight.py:21-22,83` |
| `config_snapshot` sin secretos | `ai_service/services/generations.py:102-105` |
| `Document` no expone `storage_path` | `ai_service/schemas/documents.py:13-22` |
| `health/components` público (D-6) | `docs/prompts_fases/Fase 9/issue_f9-01_diagnostico_arranque.md:337`; `tests/test_health_components.py:89-101` |
| Tests que llaman health/components sin auth | `tests/test_main_startup.py:103,119,133,163,174,215,270,294` |
| Contrato OpenAPI (componentes) | `docs/openapi.yaml:878,936,998`; health `:91-106,108-134`; paths propuestos `:734-738,780,810,844` |
| Fixture de contrato | `tests/test_contract.py:17-36,88-105` |
| Test de `/openapi.json` | `tests/test_results_api.py:446-460` |
| Tests de CORS/preflight | `tests/test_http_errors_and_cors.py:44-52,83-90` |
| `make_settings` y `client_factory` | `tests/conftest.py:45-48,59-82` |
| Cliente HTTP del SPA | `frontend/src/shared/api/http.ts:7-8,50-71,74-87,94-118,124-135` |
| `ApiError` (status/code) | `frontend/src/shared/api/ApiError.ts:8-19` |
| Providers y router | `frontend/src/app/App.tsx:7-9`; `providers/AppProviders.tsx:7-13`; `routes.tsx:31-58`; `paths.ts:4-11` |
| Layout: hueco `actions` y AppShell | `frontend/src/components/layout/AppLayout.tsx:32`; `frontend/src/app/AppShell.tsx:23-31` |
| Navegación actual | `frontend/src/app/navigation.tsx:9-34` (4 ítems) |
| Variables del SPA y proxy dev | `frontend/.env.example:1-5`; `frontend/vite.config.ts:9,18` |
| Scripts de frontend | `frontend/package.json:8-9` |
| Deploy Vercel y CI | `vercel.json:2-5`; `.github/workflows/frontend-ci.yml` |
| RLS y bucket privado (contexto) | `supabase/schema.sql:318-331,646-651,657-659` |

---

## 11. Estado de implementación

**2026-12-15 — 🟡 implementado, pendiente de revisión.** Rama
`seguridad/f13-01-autenticacion-api-token` desde `main` (`d679e67`). Dos commits de código:
backend propio (`feat(backend): f13-01 …`) y frontend (`feat(frontend): f13-01 …`); este
documento va en un tercer commit `docs`.

**Contraste previo de refs (§1/§4).** Verificadas contra `main` antes de tocar código:
`main.py:369,375,378`, `config.py:175` (validador; el issue decía `:173-179`, dentro del
rango), `preflight.py:22`, `startup_checks.py:183`, `api/errors.py:29`, `http.ts:50,94,124`,
`openapi.yaml:878,936,998`. Coinciden. Única discrepancia: §1.2 dice que los 4 paths
propuestos llevan `x-status: proposed`; en el YAML solo lo tiene el `PATCH` (`:783`);
`/metrics`, `/metrics/{metric_name}` y `/findings` no tienen la marca. No cambia el diseño
(heredan la seguridad global); sí el test de contrato (ver desviación 6).

### Archivos tocados (contraste con §5)

| # §5 | Archivo | Estado |
|---|---|---|
| 1 | `backend/ai_service/config.py` | ✅ `access_token: SecretStr \| None`; añadido a `_empty_secret_as_none` |
| 2 | `backend/ai_service/api/security.py` | ✅ NUEVO: `make_require_access_token(settings)` |
| 3 | `backend/ai_service/core/errors.py` | ✅ `Unauthorized` (`UNAUTHORIZED`, «Se requiere una clave de acceso válida.») |
| 4 | `backend/ai_service/api/errors.py` | ✅ `Unauthorized: 401` |
| 5 | `backend/ai_service/main.py` | ✅ dependencia en los 3 routers, `allow_headers` + `Authorization`, docs condicionadas |
| 6 | `backend/ai_service/core/preflight.py` | ✅ `_SECRET_FIELDS` += `access_token`, `llm_extra_headers`, `embeddings_extra_headers` |
| 7 | `backend/ai_service/core/startup_checks.py` | ✅ `secret_values()` incluye token y valores de ambas cabeceras |
| 8 | `backend/docs/openapi.yaml` | ✅ `bearerAuth`, `security` global, `security: []` en Health, `responses.Unauthorized`, `401` en las 17, sección «Acceso» en la descripción |
| 9 | `backend/.env.example` | ✅ bloque `ACCESS_TOKEN=` (vacío) |
| 10 | `backend/README.md` | ✅ §4.3 (acceso con token), §6 (fila `401 UNAUTHORIZED`), §8 (variable, generación, rotación, orden de despliegue), línea de Render en §9 |
| 11 | `backend/tests/test_auth.py` | ✅ NUEVO (72 casos) |
| 12 | `backend/tests/test_http_errors_and_cors.py` | ✅ preflight con `authorization`, con y sin token (casos añadidos) |
| 13 | `backend/tests/test_health_components.py` | ✅ test nuevo de token + cabeceras de gateway tachados |
| 14 | `backend/tests/test_contract.py` | ✅ 401 contra `Error`; `securitySchemes`/`security`/`401` en las 17 |
| 15 | `frontend/src/shared/api/accessToken.ts` | ✅ NUEVO |
| 16 | `frontend/src/shared/api/http.ts` | ✅ helper común `fetchApi()` (cabeceras + 401 global) usado por `send()` y `requestBlob()`; `setUnauthorizedHandler()`; `probeAccess()` |
| 17 | `frontend/src/shared/api/index.ts` | ✅ exporta token, `probeAccess`, `setUnauthorizedHandler` |
| 18 | `frontend/src/app/providers/AuthProvider.tsx` | ✅ NUEVO |
| 19 | `frontend/src/app/providers/AppProviders.tsx` | ✅ monta `AuthProvider` dentro de `ThemeProvider` |
| 20 | `frontend/src/features/settings/pages/SettingsPage.tsx` | ✅ NUEVO |
| 21 | `frontend/src/app/SettingsRoute.tsx` | ✅ NUEVO |
| 22 | `frontend/src/app/lazyRoutes.tsx` | ✅ `SettingsRoute` con `lazy()` |
| 23 | `frontend/src/app/paths.ts` | ✅ `ROUTES.settings = "/settings"` |
| 24 | `frontend/src/app/routes.tsx` | ✅ ruta de Configuración dentro de `AppShell` (el guard vive en `AppShell`, desviación 2) |
| 25 | `frontend/src/app/AppShell.tsx` | ✅ engranaje en `actions`; pantalla «Comprobando acceso…»/«Reintentar» y redirección a `/settings` |
| — | `frontend/src/app/providers/authContext.ts` | ➕ fuera de §5 (desviación 1) |
| — | `frontend/src/features/settings/index.ts` | ➕ fuera de §5 (desviación 1) |

**No se tocó** (comprobado con `git diff --stat origin/main -- backend/supabase
backend/ai_service/pipeline backend/ai_service/clients backend/ai_service/services
backend/ai_service/schemas backend/ai_service/repositories backend/requirements*.txt
vercel.json .github frontend/.env.example frontend/vite.config.ts` → vacío): `schema.sql`,
`ai_service/pipeline/**`, `config_snapshot` (`services/generations.py`), los clientes y las
llamadas al proveedor LLM/embeddings, `requirements*.txt` (sin dependencias nuevas),
`vercel.json` y el CI. Los tests existentes no se modificaron: solo se añadieron casos.

### Output real

```text
$ venv/Scripts/python.exe -m pytest tests/test_auth.py tests/test_http_errors_and_cors.py tests/test_health_components.py tests/test_contract.py -q
........................................................................ [ 71%]
.............................                                            [100%]
101 passed in 19.31s

$ venv/Scripts/python.exe -m pytest -q
...
949 passed, 15 deselected in 69.70s (0:01:09)

$ cd ../frontend && npm run build
> tsc -b && vite build
vite v8.3.4 building client environment for production...
✓ 844 modules transformed.
dist/assets/SettingsRoute-DUeJzXjk.js           2.31 kB │ gzip:   1.18 kB
...
✓ built in 2.23s

$ npm run lint
> generatecases@0.0.0 lint
> eslint .
(sin salida; exit 0)
```

### Checklist manual de §6 (ejecutado el 2026-12-15)

Entorno: backend local con repositorios **en memoria** y pipeline stub (script de apoyo
fuera del repo que llama a `create_app` con los mismos fakes que `conftest.py`, un documento
TXT sembrado y `ACCESS_TOKEN` desde el entorno), reiniciado con distintos tokens; Vite dev
(`/api` por el proxy); Edge headless manejado por CDP (clics, escritura, `localStorage` y
Network reales). No se usó el `.env` del responsable para no tocar Supabase (desviación 7).

| # | Resultado |
|---|---|
| 1 | ✅ Sin `ACCESS_TOKEN`: entra directo a «/»; peticiones `GET /documents?limit=1` (sondeo) y `GET /generations?limit=3` sin `Authorization`; engranaje → Configuración con «El acceso con clave está desactivado en este entorno.» y sin formulario. |
| 2 | ✅ Con `ACCESS_TOKEN`, abriendo `/documents`: redirige a `/settings` con el aviso inicial; en Network solo el sondeo `GET /api/v1/documents?limit=1` → 401; ninguna vista de datos pidió nada. |
| 3 | ✅ Clave errónea: «Clave de acceso incorrecta.», `testgen.access_token` = `null`, sigue en `/settings` (la petición de prueba llevó `Authorization: Bearer clave-mala` → 401). Con clave ya guardada (`ready`), una clave errónea tampoco reemplaza la guardada. |
| 4 | ✅ Clave correcta: redirige a «/»; `localStorage` con la clave; F5 sigue en «/»; navegación a Generaciones, Resultados y Documentos sin perder acceso, todas las peticiones con `Authorization: Bearer <TOKEN>` y 200; pestaña nueva en `/generations` entra sin pedir clave. |
| 5 | ✅ «Salir»: `testgen.access_token` → `null`; al recargar redirige a `/settings`. |
| 6 | ✅ Rotación en caliente (backend reiniciado con otro token): la siguiente petición (`GET /generations?limit=100`) → 401, el SPA borra la clave y redirige a `/settings` con «La clave de acceso ya no es válida. Introdúcela de nuevo.»; con la nueva clave vuelve a entrar. |
| 7 | ✅ Backend apagado: «No se pudo conectar con el servidor. Puede estar arrancando; reintenta en unos segundos.» + «Reintentar» (no «clave incorrecta», sin bucle); backend levantado → «Reintentar» entra a «/». |
| 8 | ✅ `button[aria-label="Configuración"]` presente; campo `type=password` con label «Clave de acceso»; foco visible (`Mui-focused`); consola sin el token (solo mensajes de Vite/React DevTools); build y lint verdes. |
| 9 | ✅ Con clave: vista previa (muestra el TXT) y descarga → `GET /documents/{id}/download` 200 con `Authorization: Bearer <TOKEN>`. Rotando el token con la tabla cargada: la primera descarga → 401, borra la clave y redirige a `/settings` (aviso «ya no es válida»); lo mismo repitiendo con la vista previa. |

Extra en vivo contra uvicorn con token: preflight `OPTIONS /api/v1/documents` con
`Access-Control-Request-Headers: authorization` → 200 y `access-control-allow-headers: …,
Authorization, …`; `GET /documents` sin cabecera → 401 con el cuerpo común; `/docs` → 404;
`/api/v1/health` → 200.

### Desviaciones

1. **Dos archivos fuera de §5.** `app/providers/authContext.ts` (contexto, tipos y hook
   `useAuth`) separado de `AuthProvider.tsx` porque la regla
   `react-refresh/only-export-components` del lint no admite exportar hook y componente en el
   mismo archivo; `features/settings/index.ts` como API pública de la feature (patrón del resto
   de features: la capa app importa solo desde el `index`).
2. **Guard en `AppShell`, no en `routes.tsx`.** §5 fila 25 lo admite («si el guard no vive
   aparte»): `AppShell` muestra «Comprobando acceso…» en `checking` y redirige a `/settings`
   en `needs_token`; `routes.tsx` solo registra la ruta. El topbar (con el engranaje) sigue
   visible en todos los estados.
3. **5xx en el sondeo = problema de conexión.** Además del fallo de red, un 5xx (proxy de
   Vite sin backend → 500; Render despertando → 502/503) se muestra con el mensaje de
   conexión + «Reintentar», nunca como clave incorrecta. Un 401 es lo único que pasa a
   `needs_token`.
4. **401 viejo no borra una clave nueva.** El manejador global solo actúa si la clave
   guardada es la misma con la que salió la petición (evita que un 401 en vuelo de la clave
   anterior borre la recién guardada).
5. **Formato Bearer estricto.** «Un espacio» se aplica literal: `Bearer  <token>` (dos
   espacios), espacios al final o el token sin esquema → 401. Esquema sin distinguir
   mayúsculas (`bearer` vale). Cubierto en `test_auth.py`.
6. **Recuento de las 17 en el test de contrato.** Como solo el `PATCH` lleva `x-status`, el
   test no puede filtrar los propuestos por esa marca: deriva las 17 operaciones del OpenAPI
   que genera la propia app (rutas con handler, sin Health) y comprueba que cada una tiene
   `401` en el YAML y no redefine `security`.
7. **Checklist manual con backend en memoria** en vez del `.env` real (puntos 1–2 hablan de
   «backend con `.env` actual»): mismo `create_app` y mismo código de auth, sin tocar
   Supabase. Queda para el responsable repetir en el entorno desplegado tras definir
   `ACCESS_TOKEN` en Render.
8. **README**: además de §8/§9, se añadió la fila `401 UNAUTHORIZED` a la tabla de errores
   (§6) y se reemplazó el párrafo genérico de «Autorización» de §4.3.

### Pendiente manual del responsable (no ejecutado)

Orden de §6: desplegar backend y SPA de esta rama (sin `ACCESS_TOKEN` todo sigue igual),
**después** definir `ACCESS_TOKEN` en Render
(`python -c "import secrets; print(secrets.token_urlsafe(32))"`), confirmar que
`FRONTEND_ORIGINS` tiene el origen exacto de Vercel y compartir la clave. Nada en Vercel:
no hay variables `VITE_*` nuevas.

### Revisión y cierre (2026-12-15)

Revisión de cierre del agente en sesión nueva sobre la rama (commits `d42c805` backend,
`a721bfe` frontend, `770649a` docs; base `main` `d679e67`, fast-forward sin conflictos contra
`main` verificado con `git merge-tree`):

- Suite re-ejecutada: focalizada (§6) 101 passed; completa 949 passed, 15 deselected.
- Frontend: `npm run build` y `npm run lint` verdes (exit 0).
- Diff auditado: solo archivos de §5 más los 2 extras declarados en la desviación 1; «No
  tocar» con diff vacío; tests existentes solo con casos añadidos.
- Prueba viva con uvicorn y `ACCESS_TOKEN` (Supabase dummy): `/api/v1/health` → 200;
  `/api/v1/health/components` → 200 sin cabecera y sin filtrar el token; `documents`,
  `generations` y `results` sin cabecera, con esquema distinto o token sin esquema → 401 con
  el cuerpo común; `/docs`, `/redoc`, `/openapi.json` → 404; preflight `OPTIONS` con
  `Access-Control-Request-Headers: authorization` → 200 y `Authorization` en
  `access-control-allow-headers`; `Bearer` válido supera la autenticación.
- Prosa de §11 cotejada contra el árbol vivo: sin contradicciones. Las desviaciones 1–8
  quedan registradas; sin observaciones bloqueantes.
- Revisión manual del responsable en local (2026-12-15): confirmó en chat que funciona
  («ya está, ya funciona») sobre esta rama con Vite y backend local.
- Pendiente operativo posterior al merge (manual del responsable, no ejecutado a la fecha de
  cierre): mergear la rama a `main`, esperar los despliegues de Render y del workflow
  `Frontend CI/CD`, y **después** definir `ACCESS_TOKEN` en Render (generar con
  `python -c "import secrets; print(secrets.token_urlsafe(32))"`), confirmar que
  `FRONTEND_ORIGINS` tiene el origen exacto de Vercel y comprobar en producción
  `/api/v1/documents` → 401 y `/api/v1/health` → 200. Rotación: cambiar el valor en Render
  (reinicia el servicio) y compartir la clave nueva; el SPA la pide de nuevo sin redeploy.
