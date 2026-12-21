# TestGen — Generación automática de casos de prueba funcionales

TestGen es un sistema que genera casos de prueba funcionales a partir de un documento de historias de usuario (TXT, PDF o DOCX). El backend expone una API REST, coordina un pipeline de inteligencia artificial en siete etapas (P1–P7) y persiste documentos, generaciones y resultados en Supabase; el frontend es una SPA que consume esa API.

**Demo:** https://generate-cases.vercel.app

> **Sobre la primera carga:** la API de la demo corre en el plan gratuito de Render, que suspende el servicio tras 15 minutos sin tráfico; la primera petición lo despierta y puede tardar hasta ~1 minuto. Mientras arranca, la SPA muestra «No se pudo conectar con el servidor. Puede estar arrancando; reintenta en unos segundos.»: pulsa **Reintentar** y la aplicación queda lista; las peticiones siguientes responden con normalidad.

Este repositorio es un **monorepo** con dos aplicaciones independientes:

```text
GenerateCases/
├── backend/                 # API REST en Python (FastAPI) + pipeline P1–P7
│   ├── ai_service/          # código de la aplicación (api, services, repositories, pipeline, clients…)
│   ├── docs/                # openapi.yaml, diseño del cliente LLM, prompts por fase
│   ├── scripts/             # scripts de evaluación / calibración
│   ├── supabase/schema.sql  # esquema de base de datos, RPC y bucket de Storage
│   ├── tests/               # suite de pruebas (pytest)
│   ├── requirements.txt         # dependencias completas (local, incluye torch y tests)
│   ├── requirements-render.txt  # dependencias del despliegue en Render (sin torch ni tests)
│   ├── requirements-test.txt    # dependencias solo de test (las incluyen requirements.txt y requirements-ci.txt)
│   ├── requirements-ci.txt      # dependencias de la CI (runtime de Render sin torch + tests)
│   └── .env.example         # plantilla comentada de variables de entorno
├── frontend/                # SPA en React + TypeScript + Vite (MUI)
│   ├── src/                 # app, features, shared
│   ├── docs/                # issues del frontend
│   ├── vercel.json          # configuración de la SPA en Vercel (fallback, cabeceras y despliegue)
│   └── .env.example         # plantilla de variables de entorno del SPA
├── docs/
│   └── img/                 # capturas de la SPA usadas en este README
└── .github/workflows/       # CI/CD del frontend y del backend (validación, SonarCloud, deploy)
```

---

## Capturas de la SPA

![Nueva generación](docs/img/captura-nueva-generacion.png)

*Nueva generación: carga del documento, opción de agrupación semántica y generaciones recientes.*

![Detalle de una generación](docs/img/captura-detalle-generacion.png)

*Detalle de una generación: estado global, métricas del resultado (HU, RF y casos de prueba) y avance de las etapas P1–P6. Aquí P3 y P4 aparecen omitidas porque la generación se lanzó sin agrupación semántica.*

![Resultados](docs/img/captura-resultados.png)

*Resultados: listado paginado de generaciones con filtros por nombre, estado y clustering, y acciones para ver, descargar o eliminar.*

![Documentos](docs/img/captura-documentos.png)

*Documentos: listado paginado de los archivos subidos, con filtros por nombre y tipo, y acciones para ver, descargar o eliminar.*

---

## Requisitos previos

- **Python 3.13** (versión con la que se desarrolla el backend).
- **Node.js 24** y **Bun 1.5** (solo si vas a levantar el frontend; la CI usa Node 24 y Bun 1.5).
- Una **cuenta/proyecto de Supabase** (PostgreSQL + Storage). El backend lo necesita para arrancar: guarda los metadatos de documentos y generaciones y los archivos originales.
- Un proveedor de LLM si quieres generar casos reales (ver [Modos del pipeline](#modos-del-pipeline)). Para probar la API sin credenciales de LLM existe el modo simulado (`stub`).

---

## 1. Backend en local

### 1.1. Preparar Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com) (o usa uno existente de pruebas).
2. Abre el **SQL Editor** y ejecuta el contenido completo de `backend/supabase/schema.sql`. Crea las tablas, las funciones RPC y el bucket **privado** `docs_testgen` (nombre configurable con `DOCUMENTS_BUCKET`).
3. Copia las credenciales del proyecto: **Project URL** y la clave **`service_role`** (Settings → API).

> La `service_role` salta RLS y es privilegiada: vive solo en el backend. Nunca la pongas en una variable `VITE_*` del frontend ni la subas al repositorio.

### 1.2. Entorno Python y dependencias

Desde la raíz del repositorio:

```bash
cd backend
python -m venv .venv

# Activar el entorno virtual
# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# Windows (Git Bash):
source .venv/Scripts/activate
# Linux / macOS:
source .venv/bin/activate

pip install -r requirements.txt
```

`requirements.txt` es el conjunto completo para local: incluye `sentence-transformers` (que instala **torch**) para calcular embeddings con el modelo local, y las dependencias de test. El primer arranque con `EMBEDDINGS_PROVIDER=local` (el valor por defecto) descarga el modelo `all-mpnet-base-v2` (unos 400 MB) la primera vez.

### 1.3. Variables de entorno

La configuración se lee de `backend/.env` (relativo al directorio de trabajo: **arranca siempre desde `backend/`**). Copia la plantilla comentada y edita los valores:

```bash
cp .env.example .env
```

Lo mínimo para arrancar (credenciales de Supabase):

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role key>
```

Para el camino completo (generación real con LLM) añade además:

```env
PIPELINE_STAGES=real
LLM_PROVIDER=openai          # openai | anthropic | ollama
LLM_API_KEY=<tu api key>
LLM_MODEL=<modelo, p. ej. gpt-4o-mini>
EMBEDDINGS_PROVIDER=local    # local | openai
```

- Con `LLM_PROVIDER=ollama`, en lugar de `LLM_API_KEY` se usa `LLM_BASE_URL=http://localhost:11434` y `LLM_MODEL` con el nombre del modelo local.
- Con `EMBEDDINGS_PROVIDER=openai` hay que definir `EMBEDDINGS_API_KEY` (y, si es un gateway OpenAI-compatible, `EMBEDDINGS_BASE_URL`).
- El resto de variables (`P1_*` a `P6_*`, `STARTUP_CHECKS`, `FRONTEND_ORIGINS`, `MAX_UPLOAD_SIZE_BYTES`…) tienen valores por defecto y están documentadas dentro del propio `.env.example`.

### 1.4. Arrancar y comprobar

Desde `backend/`, con el entorno virtual activado:

```bash
python -m ai_service.main
```

La API queda en `http://127.0.0.1:8000`. Alternativa con recarga automática:

```bash
uvicorn ai_service.main:app --reload
```

Comprobaciones rápidas:

| URL | Qué muestra |
|---|---|
| `http://127.0.0.1:8000/api/v1/health` | Liveness de la API. |
| `http://127.0.0.1:8000/api/v1/health/components` | Estado de Supabase, LLM y embeddings (sin secretos). |
| `http://127.0.0.1:8000/docs` | Swagger UI (**solo si `ACCESS_TOKEN` está vacío**; ver más abajo). |
| `http://127.0.0.1:8000/openapi.json` | Esquema OpenAPI en vivo. |

Las credenciales de Supabase son **obligatorias para arrancar**: sin `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` el servicio no inicia. En cambio, con `STARTUP_CHECKS=soft` (por defecto), si falta una credencial del LLM o de embeddings el servicio arranca igualmente en estado `degraded`, lo reporta en `/api/v1/health/components` y las generaciones fallan en la etapa que corresponda (P2 para el LLM, P3 para embeddings). Si quieres que cualquier fallo de arranque aborte el servicio, usa `STARTUP_CHECKS=strict`.

---

## 2. Frontend en local (opcional)

El frontend es una SPA independiente que consume la API. Necesitas Node.js 24 (ejecuta `tsc`, Vite, ESLint y Vitest) y Bun 1.5 (instala las dependencias y lanza los scripts).

```bash
cd frontend
bun install
cp .env.example .env    # deja VITE_API_URL vacío
bun run dev             # http://localhost:5173
```

Con `VITE_API_URL` vacío, las peticiones van a rutas relativas `/api/...` y el **proxy de desarrollo de Vite** (`frontend/vite.config.ts`) las reenvía a `http://127.0.0.1:8000`, sin CORS. Si el backend corre en otra URL, define `VITE_API_URL=http://host:puerto` y añade el origen del frontend a `FRONTEND_ORIGINS` en el `backend/.env`.

Scripts disponibles (desde `frontend/`):

| Comando | Qué hace |
|---|---|
| `bun run dev` | Servidor de desarrollo en `http://localhost:5173`. |
| `bun run build` | Verificación de tipos (`tsc -b`) y build de producción en `dist/`. |
| `bun run preview` | Sirve el build de producción. |
| `bun run lint` | ESLint. |
| `bun run test` | Suite de tests (Vitest). |
| `bun run test:coverage` | Tests con cobertura (`coverage/`). |

Vistas principales de la SPA: Nueva generación (`/`), Historial de generaciones (`/generations`), Resultados (`/results`), Documentos (`/documents`) y Configuración (`/settings`).

---

## 3. Usar la API sin frontend

No necesitas el SPA para usar TestGen: con el backend arriba puedes manejar todo el flujo con `curl` (o Swagger en `/docs` si la auth está desactivada en local). Documentos y generaciones son operaciones independientes: un documento puede reutilizarse en varias generaciones.

1. **Subir un documento** (`multipart/form-data`, campo `file`; TXT, PDF o DOCX; máximo 20 MiB). Responde `201` con el `id` del documento:

   ```bash
   curl -F "file=@historias.txt" http://127.0.0.1:8000/api/v1/documents
   ```

   Formato esperado del contenido: historias de usuario en español (p. ej. «Como <rol>, quiero <funcionalidad> para <beneficio>»), delimitadas por encabezados de nivel 2 (`## Historia 1`) según `P1_STORY_DELIMITER_PATTERN`.

2. **Crear una generación** para ese documento. Responde `202 Accepted` de inmediato; el pipeline se ejecuta en segundo plano:

   ```bash
   curl -X POST http://127.0.0.1:8000/api/v1/generations \
     -H "Content-Type: application/json" \
     -d '{"document_id": "<ID_DEL_DOCUMENTO>"}'
   ```

   Cuerpo opcional: `{"document_id": "...", "configuration": {"semantic_clustering_enabled": true}}`.

3. **Consultar el estado** (estados: `queued`, `running`, `completed`, `failed`, `cancelled`):

   ```bash
   curl http://127.0.0.1:8000/api/v1/generations/<ID_GENERACION>
   ```

4. **Leer los resultados** cuando termine:

   ```bash
   curl http://127.0.0.1:8000/api/v1/generations/<ID_GENERACION>/user-stories
   curl http://127.0.0.1:8000/api/v1/generations/<ID_GENERACION>/requirements
   curl http://127.0.0.1:8000/api/v1/generations/<ID_GENERACION>/clusters
   curl http://127.0.0.1:8000/api/v1/generations/<ID_GENERACION>/test-cases
   curl http://127.0.0.1:8000/api/v1/generations/<ID_GENERACION>/traceability
   curl http://127.0.0.1:8000/api/v1/generations/<ID_GENERACION>/metrics
   ```

Otras operaciones útiles: `GET /api/v1/documents` (listado paginado), `GET /api/v1/documents/{id}/download`, `DELETE /api/v1/documents/{id}` (solo si no tiene generaciones), `DELETE /api/v1/generations/{id}` (solo si no está activa) y `POST /api/v1/generations/{id}/cancel`. El contrato completo está en `backend/docs/openapi.yaml`.

---

## 4. `ACCESS_TOKEN` en local (control de acceso a la API)

El backend puede exigir un **token Bearer compartido** (`ACCESS_TOKEN`), pensado para el despliegue público en Render. Su comportamiento está controlado por una única variable en `backend/.env`:

| `ACCESS_TOKEN` | Comportamiento |
|---|---|
| Vacío o ausente (**recomendado en local**) | Autenticación **desactivada**. Todas las rutas responden sin cabecera; `/docs`, `/redoc` y `/openapi.json` se publican con normalidad. El SPA entra directo, sin pedir clave. |
| Con valor | Todas las rutas **salvo** `GET /api/v1/health` y `GET /api/v1/health/components` exigen `Authorization: Bearer <token>` (si no, `401 UNAUTHORIZED`). Dejan de publicarse `/docs`, `/redoc` y `/openapi.json` (**responden 404**). |

Detalles que conviene saber si lo activas en local:

- **Generar un token:** `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
- **Con `curl`** hay que añadir `-H "Authorization: Bearer <token>"` a todas las peticiones salvo las dos de health.
- **Con el SPA:** al abrir, el SPA sondea `GET /api/v1/documents?limit=1`; si recibe `401` te lleva a **Configuración** y te pide la clave. Escribe el mismo valor que pusiste en `backend/.env`. Se guarda en `localStorage` del navegador (clave `testgen.access_token`), no se compila en el bundle y se puede borrar con «Salir» en Configuración. Un `401` posterior (p. ej. tras rotar el token en el backend) borra la clave y vuelve a pedirla.

  ![Configuración: clave de acceso](docs/img/captura-acceso-clave.png)

  *Vista de Configuración con la clave de acceso: es la pantalla que muestra el SPA cuando la API responde `401` (es decir, con `ACCESS_TOKEN` definido en el backend).*
- **Si `/docs` te da 404** estando en local, es precisamente porque tienes `ACCESS_TOKEN` definido: vacíala en `backend/.env` y reinicia el backend para recuperar Swagger (la especificación estática sigue en `backend/docs/openapi.yaml`).
- **Si el SPA se queda en «necesita clave» y no quieres lidiar con el token en local:** deja `ACCESS_TOKEN=` vacío en `backend/.env`, reinicia el backend y recarga el SPA. (Si tenías una clave guardada, pulsa «Salir» o límpiala.)
- `ACCESS_TOKEN` nunca va en una variable `VITE_*` ni en el repositorio: solo vive en el servidor (`.env` local o dashboard de Render).

---

## Modos del pipeline

La variable `PIPELINE_STAGES` decide qué se ejecuta:

- **`stub`** — las siete etapas son simuladas (`PIPELINE_STUB_DELAY_SECONDS`, por defecto 2 s por etapa; `PIPELINE_STUB_FAIL_AT_STAGE` permite inyectar un fallo). No llama al LLM ni calcula embeddings reales, así que sirve para probar la API y la SPA sin credenciales de IA. Aun así necesita Supabase y construye los clientes al arrancar (con `EMBEDDINGS_PROVIDER=local` se carga el modelo local; si algo falta, con `soft` arranca `degraded`). Con `stub` no se ejecutan las comprobaciones de arranque.
- **`real`** (valor por defecto) — P1–P6 reales (P1 heurística sobre historias, P2 requisitos con LLM, P3 embeddings, P4 clustering HDBSCAN, P5 contexto, P6 generación de casos con LLM) y P7 simulada. Exige `LLM_MODEL` y las credenciales del proveedor; sin ellas, con `STARTUP_CHECKS=soft` el servicio arranca `degraded` y las generaciones fallan en P2 (`LLM_UNAVAILABLE`).

Los vectores de embeddings locales (`all-mpnet-base-v2`, 768 dimensiones) y los de OpenAI (`text-embedding-3-small`, 1536) no son comparables entre sí: corridas de la demo desplegada y del experimento local no deben mezclarse.

---

## Pruebas

**Backend** (desde `backend/`, con el venv activado):

```bash
pytest
```

La suite por defecto no toca servicios externos (excluye los marcadores `integration`, `e2e` y `llm`). Las pruebas contra Supabase real se piden explícitamente y usan un proyecto de pruebas:

```bash
RUN_SUPABASE_TESTS=1 pytest -m integration
# con SUPABASE_URL_TEST y SUPABASE_SERVICE_ROLE_KEY_TEST definidas en .env
```

**Frontend** (desde `frontend/`):

```bash
bun run lint
bun run test
bun run test:coverage
bun run build
```

La CI (`.github/workflows/frontend-ci.yml`) ejecuta esos mismos pasos en todos los PR a `main` y en cada push a `main` que toque `frontend/**`, y además lanza el análisis de SonarCloud.

La CI del backend (`.github/workflows/backend-ci.yml`) hace lo equivalente en todos los PR a `main` y en cada push a `main` que toque `backend/**`: instala `backend/requirements-ci.txt` (el runtime de Render sin torch más las dependencias de test), ejecuta `pytest` con cobertura para SonarCloud y, tras pasar en `main`, dispara el despliegue en Render si el secret `RENDER_DEPLOY_HOOK` está definido.

---

## Despliegue (resumen)

- **SPA en Vercel.** El `vercel.json` de `frontend/` define el fallback de la SPA a `/index.html`, las cabeceras de seguridad —incluida una CSP cuyo `connect-src` solo permite el propio dominio y `https://generatecases.onrender.com`— y `git.deploymentEnabled: false`, que desactiva el despliegue automático de Vercel: la CI lo dispara con un *deploy hook* tras pasar en `main`. Vercel detecta `frontend/bun.lock` y ejecuta `bun install` con Bun 1; el build sigue siendo `tsc -b && vite build` y el resultado son archivos estáticos (no hay Bun en producción).
- **Backend en Render.** Build command `pip install -r requirements-render.txt` (núcleo runtime sin torch ni dependencias de test, porque el plan gratuito no soporta el modelo local de embeddings). En el dashboard deben definirse, como mínimo, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `EMBEDDINGS_PROVIDER=openai`, `EMBEDDINGS_API_KEY`, `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `FRONTEND_ORIGINS` con el origen exacto del SPA, `STARTUP_CHECKS=soft` y `ACCESS_TOKEN` (protege la API pública). El despliegue lo dispara la CI con un *deploy hook* (`secrets.RENDER_DEPLOY_HOOK`) tras pasar en `main`; para que la CI sea el único disparador hay que desactivar *Auto-Deploy* en Render. Si el secret no está definido, la CI omite el despliegue.
- Al activar `ACCESS_TOKEN` por primera vez, publica primero backend y SPA con soporte de token y define la variable en Render después.

El detalle de variables y operación está en `backend/README.md` (§8 y §9).

---

## Documentación de referencia

- `backend/README.md` — arquitectura por capas, API REST, estados del pipeline, configuración, ejecución local y estado de implementación.
- `backend/docs/openapi.yaml` — contrato OpenAPI de la API.
- `backend/docs/prompts_fases/` — especificaciones e issues por fase (datos, pipeline, despliegue, seguridad…).
- `backend/docs/llm_client_design.md` y `backend/docs/llm_ollama_context.md` — cliente LLM y particularidades de Ollama.
- `backend/supabase/schema.sql` — esquema SQL desplegable y bucket de Storage.
- `backend/datasets/README.md` — dataset de calibración (PyUNML) y cómo regenerarlo.
- `frontend/docs/issues/` — issues y decisiones del frontend.

---

## Seguridad

- Los archivos `.env` están ignorados por git en backend y frontend; no los subas ni pegues su contenido en issues o PRs.
- La clave `SUPABASE_SERVICE_ROLE_KEY`, las claves del proveedor LLM y `ACCESS_TOKEN` viven solo en el backend.
- El frontend únicamente compila `VITE_API_URL`; nunca pongas secretos en variables `VITE_*`.
- Sube siempre el mismo valor de `ACCESS_TOKEN` a la API y al SPA (se escribe en Configuración) cuando la auth esté activa.
