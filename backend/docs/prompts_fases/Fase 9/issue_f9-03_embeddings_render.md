# Issue F9-03 — Despliegue en Render sin torch: proveedor de embeddings por entorno y build liviano

> **Estado:** ✅ revisado y cerrado (2026-12-15): revisión de cierre del agente + pasos del dashboard de Render aplicados por el responsable (confirmado) — ver «Estado de implementación» al final.
> **Prioridad:** alta — bloquea la demo del sistema desplegado (generación end-to-end en el plan
> gratuito de Render, 512 MB / 0.1 CPU).
> **Depende de:** nada de código nuevo. Reusa lo ya construido: checks de arranque `soft` y
> `GET /health/components` (F9-01), credenciales opcionales al arranque (F9-02) y la dualidad de
> proveedor D-EMB-2 (Fase 3). No toca el pipeline.
> **Tipo:** operación / despliegue. No cambia ningún contrato de negocio (D-F9-3).

---

## Qué hay que hacer (resumen ejecutivo)

Hoy el despliegue de Render arranca con `EMBEDDINGS_PROVIDER=local` (default, `config.py:80`):
el factory carga `SentenceTransformer("all-mpnet-base-v2")` durante el arranque
(`embeddings_factory.py:21-25`) e importa torch — ~438 MB de pesos fp32 más el runtime de torch
contra un tope de 512 MB. Además, cada build instala la cadena torch/sentence-transformers
(`requirements.txt:17`) aunque el despliegue no la importe.

La tarea **no** es cambiar el diseño: la dualidad ya existe (D-EMB-2 — proveedor configurable, la
misma lógica que `LLM_PROVIDER`) y el artefacto experimental no se toca (D-EMB-3: all-mpnet
sigue siendo el modelo local para calibración y experimento). Es separar **por entorno**: la
demo desplegada usa el proveedor remoto de embeddings (cabe en 512 MB y su costo es <1 % del
LLM de la misma corrida); la PC local sigue igual. Entregables: (1) un archivo de dependencias
liviano para el build de Render, (2) variables de entorno en el dashboard, (3) verificación
con `/health/components` y una generación end-to-end. **Cero cambios de código del backend.**

---

## 1. Contexto del problema (estado actual del código)

### 1.1 Qué hace hoy el código

| Dónde | Hoy |
|---|---|
| `config.py:12,80-83` | `embeddings_provider: local\|openai`, default `local`; modelo `all-mpnet-base-v2`; `EMBEDDINGS_API_KEY` obligatoria solo para `openai`. |
| `embeddings_factory.py:18-25` | Rama `local`: importa `sentence_transformers` (lazy) y **carga el modelo en el arranque**. Rama `openai` (`:26-37`): construye `AsyncOpenAI` sin tocar torch. |
| `local_embeddings.py:13-17` | `embed()` consume CPU en un hilo: además de no caber en RAM, en 0.1 vCPU P3 sería lentísima. |
| `requirements.txt:17` | `sentence-transformers` instala torch; el build de Render lo instala siempre (build largo, imagen grande). |
| `requirements.txt:18-19` | `hdbscan` + `numpy`: P4 real los necesita **aunque los embeddings sean remotos** — se quedan. |
| `requirements.txt:22-26` | Deps solo de tests (`pytest`, `pytest-asyncio`, `pyyaml`, `jsonschema`, `rfc3339-validator`): verificado que `ai_service/` no las importa — pueden salir del despliegue. |
| `config.py:39-43,174-176` | `FRONTEND_ORIGINS`: default solo `localhost:5173`; el validador quita la `/` final y rechaza `*`. Producción debe listar el origen real del SPA. |

RAM estimada (estimación, no medición): pesos fp32 de all-mpnet ≈ 438 MB + runtime torch
≈ 200–300 MB en contenedor → **~650–750 MB contra un tope de 512 MB** (planes free de Render,
render.com/pricing, consultado 2026-12-09). En la PC del responsable la carga tardó ~12 s
(log canónico de F9-01 §4.5, `ms=12033`); en 0.1 CPU sería varias veces peor.

### 1.2 Qué SÍ existe y se conserva (no se re-implementa nada)

- Factory dual y lazy (D-EMB-2/D-EMB-3, Fase 3): `test_embeddings_clients.py:92-114` cubre la
  factory por proveedor y `:134` los imports lazy.
- Arranque protegido (F9-01): `STARTUP_CHECKS=soft` default (`config.py:45-47`) — un componente
  caído no mata el servicio, queda `degraded` y consultable; el check de embeddings remoto ya
  existe como `config_only` (F9-01 §4.2, fila embeddings/openai: solo valida coherencia de
  configuración, sin llamada de red).
- Credenciales opcionales al arranque (F9-02, `issue_f9-02_credenciales_opcionales_arranque.md`,
  ya en main vía PR #77): una credencial ausente o inválida no deja el deploy en crash-loop —
  el complemento exacto de `soft` para este caso.
- `.env.example:78-88` ya documenta ambos proveedores; `.env.example:28-31` ya documenta
  `FRONTEND_ORIGINS` para producción. Nada que añadir ahí.

### 1.3 Por qué proveedor remoto en el despliegue (y no otro modelo local)

Mismo criterio que el LLM (calibración local / experimento y demo con API): el artefacto
experimental **no cambia**; solo el entorno de la demo elige proveedor. El costo de P3 remota es
redondeo frente al LLM de la misma corrida (text-embedding-3-small, $0.02/1M tokens; LLM clase
económica $0.15/$0.60 por 1M in/out — precios de referencia 2026-12):

| Corrida | P3 (tokens) | P3 vía API | LLM misma corrida | P3 como % |
|---|---|---|---|---|
| doc mediano (150 RF) | ~9 000 | $0.0002 | ~$0.03 | <1 % |
| doc grande (500 RF) | ~40 000 | $0.0008 | ~$0.10 | <1 % |

### 1.4 Regla transversal (ya vigente para el LLM, se hace explícita para P3)

Corridas comparables solo dentro de un mismo modelo de embeddings: all-mpnet produce 768
dimensiones y el remoto 1536 — los vectores no se comparan ni se mezclan. Por construcción ya
está garantizado: P3→P4 corre dentro de una generación con un único proveedor. La demo en Render
y el experimento local no se comparan entre sí (igual que hoy no se comparan corridas de dos
modelos LLM distintos).

---

## 2. Objetivos medibles

1. El build de Render no instala `sentence-transformers`/torch (log del build sin torch; build
   notoriamente más corto).
2. `GET /api/v1/health/components` en Render: status global `ok`, componente embeddings
   `config_only` con el modelo remoto en `detail`, sin secretos en el payload.
3. Una generación end-to-end desde el SPA (Vercel) con un documento mediano queda `completed`
   en Render.
4. El entorno local NO cambia: default `EMBEDDINGS_PROVIDER=local` intacto (`config.py:80`),
   arranque local sigue cargando all-mpnet, suite rápida verde.
5. Cada paso tiene rollback propio documentado (dashboard: inmediato; build: un deploy).

---

## 3. Alcance

### Dentro

- `requirements-render.txt` nuevo (conjunto liviano para el build de Render).
- Nota de operación en `README.md`: por qué existen dos archivos de requirements.
- Variables de entorno y build command del dashboard de Render, documentados aquí con sus
  valores exactos (el dashboard no se commitea; los pasos que exigen credenciales los aplica el
  responsable o se le delegan con las instrucciones de §4.2).
- Verificación: `curl` a `/health/components` (antes/después) y una generación end-to-end.

### Fuera

- Cambiar defaults de `config.py` ni tocar factory/clientes/P3/P4: el mecanismo ya existe
  (D-F9-3 — esta fase toca operación, no semántica).
- Cambiar el modelo o el artefacto experimental: la reducción de dimensionalidad (UMAP) es el
  issue GitHub #70 y queda explícitamente **después** de la calibración del pipeline; este issue
  no lo evalúa ni lo implementa.
- Configurar Ollama en Render (issue GitHub #71 — mismo patrón de dualidad, otro issue).
- CI (`frontend-ci.yml` no toca requirements del backend) y `requirements.txt` (se conserva
  como el conjunto completo de desarrollo).

---

## 4. Diseño

### 4.1 `backend/requirements-render.txt` (nuevo)

Mismo núcleo runtime que `requirements.txt:1-19` **sin** `sentence-transformers` y **sin** las
deps de tests (`requirements.txt:22-26`). Con los mismos rangos de versión que el archivo
original:

```
fastapi>=0.115,<1.0
uvicorn[standard]>=0.30
pydantic>=2.7,<3.0
pydantic-settings>=2.3
supabase>=2.10,<3.0
python-multipart>=0.0.9
openai>=1.40,<3.0
anthropic>=0.34,<1.0
httpx>=0.27
pdfplumber>=0.11,<1.0
python-docx>=1.1,<2.0
hdbscan>=0.8.33
numpy>=1.26
```

`hdbscan`/`numpy` se quedan (P4 real). El **build command** (el comando que Render ejecuta para
instalar dependencias en cada despliegue) pasa de `pip install -r requirements.txt` a
`pip install -r requirements-render.txt`.

### 4.2 Secuencia de aplicación (ventana degradada cero; D-3)

Los pasos 1–2 ocurren en el dashboard de Render (credenciales del responsable); el paso 3 es el
cambio de repo y viene con este issue:

1. **Diagnóstico**: `curl https://<URL-RENDER>/api/v1/health/components` — anotar el estado
   actual (si hoy corre `provider=local` bajo el tope de RAM, lo esperable es `degraded`/error
   en embeddings o un servicio que nunca completó el arranque).
2. **Variables de entorno** (sin tocar el repo; Render redeploya el código actual, que aún
   tiene torch instalado — con `openai` torch no se importa y el servicio queda sano al
   instante):
   - `EMBEDDINGS_PROVIDER=openai`
   - `EMBEDDINGS_API_KEY=<clave del proveedor>`
   - Verificar `FRONTEND_ORIGINS`: debe incluir el origen exacto del SPA
     (`https://<dominio-vercel>`, sin `/` final; el validador la quita, `config.py:174`, y
     rechaza `*`, `config.py:175`). Sin él, el navegador bloquea las respuestas del backend a
     la SPA (CORS) y la demo muere en consola sin llegar al log de Render.
   - Mantener `STARTUP_CHECKS=soft`.
   - Verificar de nuevo `/health/components`: embeddings `config_only`, status global `ok`.
3. **Build liviano**: crear `requirements-render.txt` (§4.1) y cambiar el build command en el
   dashboard. El siguiente deploy instala el conjunto liviano; el runtime ya no dependía de
   torch desde el paso 2.

**Rollback**: el paso 2 se revierte cambiando la variable (inmediato; con el build aún completo
vuelve al estado previo — incluida su falta de RAM —, nunca a algo peor). Tras el paso 3, un
rollback parcial (`provider=local` con build liviano) deja el servicio **vivo en `degraded`**
gracias a `soft` (F9-01): las generaciones fallarían con `EmbeddingsError` claro, no un
crash-loop. Rollback completo = revertir ambos (variable + build command).

### 4.3 Qué NO cambia (garantía de no-romper)

Default `local` intacto — el `.env` local del responsable sigue valiendo sin edits; factory sin
edits; cero diffs de código del backend; CI sin edits; `.env.example` sin edits.

---

## 5. Archivos que cambian

| Archivo | Qué hacer |
|---|---|
| `backend/requirements-render.txt` | **Crear.** Núcleo runtime sin sentence-transformers ni deps de tests (§4.1). |
| `backend/README.md` | Párrafo en la sección de variables/despliegue: por qué existen dos archivos de requirements y cuál usar en cada entorno (local: completo; Render: liviano). |
| `backend/tests/test_requirements_render.py` | **Crear.** Guard contra drift (§6.2). |

**No tocar:** `config.py` (defaults), `embeddings_factory.py`, clientes de embeddings,
P3/P4, `requirements.txt`, `.env.example`, `schema.sql`, RPC, frontend.

---

## 6. Pruebas

### 6.1 Suite rápida

`python -m pytest -q` sigue verde (no hay cambios de código; la base queda intacta).

### 6.2 `test_requirements_render.py` (nuevo, offline)

| Caso | Resultado esperado |
|---|---|
| Archivo existe | `requirements-render.txt` presente en `backend/`. |
| Núcleo runtime completo | Contiene `fastapi`, `supabase`, `openai`, `anthropic`, `httpx`, `hdbscan`, `numpy`, `pdfplumber`, `python-docx`, `python-multipart`. |
| Sin cadena pesada | NO contiene `sentence-transformers`. |
| Sin deps de tests | NO contiene `pytest`, `pyyaml`, `jsonschema`, `rfc3339`. |

### 6.3 Verificación en Render (criterio «con config real»; no es test automatizado)

- Paso 1 y 2 de §4.2: `/health/components` pasa a status `ok` con embeddings `config_only`,
  sin secretos en el payload (salida del curl como evidencia).
- Paso 3: log del build sin `Installing torch` / `sentence-transformers`.
- Generación end-to-end desde el SPA con doc mediano → `completed` (id de generación anotado).

---

## 7. Decisiones (cerradas salvo indicación)

| # | Decisión | Estado |
|---|---|---|
| D-1 | Dualidad por entorno, igual que el LLM: local/experimento con all-mpnet; despliegue con proveedor remoto. El artefacto experimental (D-EMB-3) no cambia. | **Cerrada por el responsable (2026-12-09).** |
| D-2 | Mecanismo: segundo archivo aditivo (`requirements-render.txt`), no extras de pyproject ni editar `requirements.txt` — delta mínimo, CI y local intactos. | **Cerrada por el responsable (2026-12-09).** |
| D-3 | Orden de aplicación: variables primero (§4.2 paso 2), build liviano después (paso 3). Ventana degradada cero: el código actual ya tiene torch y con `openai` no lo importa. | Recomendación del redactor; confirmar al implementar. |
| D-4 | Excluir deps de tests del archivo de despliegue: la imagen de Render no corre tests (verificado: `ai_service/` no las importa). Costo de mantenerlas: solo tiempo de build. | Recomendación del redactor; confirmar al implementar. |

---

## 8. Riesgos

- **Estado intermedio tras rollback parcial** (provider=local con build liviano): `soft` deja el
  servicio vivo y `degraded` con error claro — es el mecanismo de F9-01 cumpliendo su propósito;
  rollback completo documentado en §4.2.
- **Free tier duerme** tras ~15 min sin tráfico: la primera petición de la demo llega tras un
  despertar lento (cold start). No es defecto de este issue; si molesta, se pide aparte
  (semillero de fase9.md).
- **Costo de la demo**: 6 corridas medianas ≈ $0.16 con LLM económico (≈ $3.69 con uno de clase
  media); P3 vía API añade ≈ $0.001. Fijar un tope de gasto en el dashboard del proveedor
  (recomendado: $5) elimina sorpresas.
- **Vectores no comparables entre proveedores** (768 vs 1536 dims): regla §1.4.
- **`.env` local pineando `EMBEDDINGS_PROVIDER=local`**: mismo valor que el default — sin
  efecto. Si pineara `openai` sin clave, la factory ya lo reporta con `ConfigurationError`.

---

## 9. Criterios de cierre (checklist)

- [x] `requirements-render.txt` creado según §4.1 y `test_requirements_render.py` verde.
- [x] `/health/components` en Render: status `ok`, embeddings `config_only`, sin secretos
      (evidencia en §11; pasos de Render confirmados por el responsable, 2026-12-15).
- [x] Log del build de Render sin torch/sentence-transformers (confirmado por el responsable,
      2026-12-15).
- [x] Generación end-to-end desde el SPA (doc mediano) → `completed` (confirmado por el
      responsable, 2026-12-15; sin id registrado en el repositorio).
- [x] Local intacto: suite rápida verde; arranque local sigue cargando all-mpnet (cero diffs en `config.py`/factory/`requirements.txt`; default `local` intacto).
- [x] Fila de §3 de `fase9.md` actualizada.

---

## 10. Referencias

| Referencia | Qué respalda |
|---|---|
| `ai_service/config.py:12,80-83` | Proveedor dual, default `local`, modelo y clave por proveedor. |
| `ai_service/clients/embeddings_factory.py:18-25` | Import lazy + carga del modelo local en el arranque. |
| `ai_service/clients/local_embeddings.py:13-17` | `embed()` en hilo, consume CPU. |
| `backend/requirements.txt:17,22-26` | Cadena pesada y deps solo de tests. |
| `backend/.env.example:28-31,78-88` | `FRONTEND_ORIGINS` de producción y ambos proveedores documentados. |
| `issue_f9-01_diagnostico_arranque.md` §4.2/§4.4/§4.6 | Check `config_only`, modo `soft`, endpoint de diagnóstico. |
| `issue_f9-02_credenciales_opcionales_arranque.md` (en main, PR #77) | Credenciales ausentes no abortan el arranque del deploy. |
| `../Fase 3/issue_resolver_embeddings.md` | D-EMB-2 (proveedor configurable) y D-EMB-3 (modelo local v1). |
| Issues GitHub #70, #71 | Reducción de dimensionalidad (post-calibración) y Ollama en despliegue — relacionados, fuera de alcance. |
| render.com/pricing (2026-12-09) | Plan free: 512 MB / 0.1 CPU. |

---

## 11. Estado de implementación

**Fecha:** 2026-12-09 · **Estado:** ✅ revisado y cerrado (2026-12-15; revisión de cierre del
agente + confirmación del responsable). Los pasos del dashboard de Render (§4.2) fueron
aplicados por el responsable (confirmado el 2026-12-15).

### Archivos tocados (todos de la tabla §5; nada del «No tocar»)

| Archivo | Qué se hizo |
|---|---|
| `backend/requirements-render.txt` | **Nuevo.** Exactamente la lista de §4.1 (mismos rangos que `requirements.txt:2-19`), sin `sentence-transformers` ni deps de tests, con cabecera que indica el build command y remite a este issue. |
| `backend/README.md` | §9: párrafo «Dos archivos de dependencias» — local `requirements.txt` (completo, all-mpnet), Render `requirements-render.txt` (liviano) con las variables del dashboard, el estado `degraded` en rollback parcial y la regla de no comparar vectores 768/1536 (§1.4). |
| `backend/tests/test_requirements_render.py` | **Nuevo.** Guard offline de §6.2: parsea nombres de paquete normalizados (PEP 503, sin extras/versiones/comentarios); existe el archivo, núcleo runtime completo (10 paquetes parametrizados), sin `sentence-transformers`/`torch`, sin deps de tests (prefijos `pytest`, `pyyaml`, `jsonschema`, `rfc3339`). |

Sin cambios en `config.py`, `embeddings_factory.py`, clientes, P3/P4, `requirements.txt`,
`.env.example`, `schema.sql`, RPC, frontend ni CI. Decisiones: D-1 y D-2 respetadas (dualidad por
entorno; segundo archivo aditivo). D-3 y D-4 confirmadas al implementar (orden variables → build;
deps de tests fuera del despliegue).

### Output real de pytest

Tests de este issue (`python -m pytest tests/test_requirements_render.py -v`, desde `backend/`):

```
tests/test_requirements_render.py::test_render_requirements_file_exists PASSED [  6%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[fastapi] PASSED [ 12%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[supabase] PASSED [ 18%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[openai] PASSED [ 25%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[anthropic] PASSED [ 31%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[httpx] PASSED [ 37%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[hdbscan] PASSED [ 43%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[numpy] PASSED [ 50%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[pdfplumber] PASSED [ 56%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[python-docx] PASSED [ 62%]
tests/test_requirements_render.py::test_render_requirements_has_runtime_core[python-multipart] PASSED [ 68%]
tests/test_requirements_render.py::test_render_requirements_excludes_heavy_chain PASSED [ 75%]
tests/test_requirements_render.py::test_render_requirements_excludes_test_deps[pytest] PASSED [ 81%]
tests/test_requirements_render.py::test_render_requirements_excludes_test_deps[pyyaml] PASSED [ 87%]
tests/test_requirements_render.py::test_render_requirements_excludes_test_deps[jsonschema] PASSED [ 93%]
tests/test_requirements_render.py::test_render_requirements_excludes_test_deps[rfc3339] PASSED [100%]
============================= 16 passed in 0.15s ==============================
```

Suite rápida completa (`python -m pytest -q`, desde `backend/`):

```
744 passed, 15 deselected in 55.69s
```

### Pasos del dashboard de Render (aplicados por el responsable, 2026-12-15)

Los tres ítems de §9 sin marcar dependían de estos pasos; el responsable confirmó haberlos
aplicado (2026-12-15), sin salida literal adjunta en el repositorio:

1. `curl https://<URL-RENDER>/api/v1/health/components` → estado previo.
2. Variables: `EMBEDDINGS_PROVIDER=openai`, `EMBEDDINGS_API_KEY=<clave>`, `FRONTEND_ORIGINS`
   con el origen exacto del SPA, `STARTUP_CHECKS=soft` → repetir el `curl` (esperado: `ok`,
   embeddings `config_only`, sin secretos).
3. Tras mergear: build command `pip install -r requirements-render.txt` → log del build sin
   torch/sentence-transformers.
4. Generación end-to-end desde el SPA con doc mediano → `completed` (anotar id).
