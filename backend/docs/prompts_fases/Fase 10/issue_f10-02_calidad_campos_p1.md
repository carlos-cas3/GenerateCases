# Issue F10-02 — P1: calidad de colocación de campos (rol / objetivo / beneficio)

> **Estado:** ✅ cerrado — auditoría humana y decisiones (2026-12-06, tabla en §11.4:
> revisadas=43, 6 errores, todos de corte temprano del marcador); **D-2 decidida: sí →**
> **F10-03**; **D-1 decidida: sí, UNA advertencia generalizada no bloqueante**, entregada y
> verificada en F10-03 (`P1_FIELD_SUSPECT`, D-4 de ese issue, revisión en vivo §11.5). Cierra
> junto con F10-03 en la revisión del responsable (2026-12-08).
> **Prioridad:** media — F10-01 cerró la captura (100 % esperado tras su held-out); este issue
> mide si lo capturado quedó **colocado** en el campo correcto y decide si P1 marca sospechas
> de campo en runtime.
> **Depende de:** F10-01 (adoptó el candidato A; held-out US28 en su §11.5). Cita hacia atrás:
> Fase 4 (`plantilla_hu.md`, camino B sin LLM), Fase 8 (`issue_v3_p1.md`).
> **Tipo:** calidad de etapa (Fase 10 §1). No cambia contratos de negocio ni base de datos.

**Flujo (heredado de Fase 9 §2):** quien implementa actualiza este issue EN SITIO al terminar
(cabecera 🟡, checklist marcado, sección «Estado de implementación» con output real de pytest);
el revisor valida en sesión nueva y solo él pasa la fila a ✅.

---

## 0. Qué hay que hacer (resumen ejecutivo)

El banco de F10-01 mide dos cosas: **captura** (¿se encontró la HU?) y **presencia de
beneficio** (¿trae «para…»?). No mide la **colocación**: si el rol quedó en `role`, el
objetivo en `objective` y el beneficio en `benefit`. Un parser posicional puede capturar al
100 % y aún así equivocar la casilla (corte temprano/tardío del marcador, texto de la
plantilla en el campo que no es).

La pregunta del responsable (2026-12-06): «¿cómo verifico la calidad de la captura? ¿esa
etapa debe tener una métrica?». Son dos cosas distintas y este issue las separa:

1. **La métrica (evidencia, una vez sobre el corpus): auditoría manual por muestreo.** No hay
   forma automática de saber si un campo quedó bien sin tener la respuesta correcta de
   antemano: cualquier verificador automático necesitaría otro parser mejor (circular) o un
   LLM. El estándar es muestreo + revisión a ojo con criterios escritos → **tasa de error por
   campo**, el número citable para la tesis. Es el mismo método con el que F10-01 confirmó
   los `missing_benefit` («ausencia real»), extendido a los tres campos.
2. **El mecanismo runtime (permanente, si se decide): reglas de sanidad no bloqueantes.**
   Advertencias por HU en el framework de issues que P1 ya tiene (`MISSING_BENEFIT` como
   precedente): marcan sospechas de campo que viajan con la HU. No «miden» calidad — son
   alarma visible para P2 y para el usuario. Adoptarlas o no lo decide el responsable con la
   tabla de la auditoría en mano (D-1).

**Lo que NO se hace:** una etapa de verificación nueva entre P1 y P2 — sería un cambio de
diseño de Fase 3 y es innecesaria: el framework de issues ya viaja con cada HU.

## 1. Contexto

### 1.1 Dónde se colocan los campos hoy

- Cabecera v3 (`p1_statement.py:43-51`, `_V3_WISH_VERB` + `_V3_HEADER`): `role` = entre
  «Como» y la primera coma antes del verbo de deseo; `objective` = tras el verbo. La regex es
  lazy (`.+?`), así que un rol con comas internas se captura entero (§1.2: 0 casos de
  `rol_con_coma` en el corpus).
- Beneficio: marcadores de cinco niveles (`p1_statement.py:54-83`, `_MarkerRule`);
  `benefit` = tras el marcador elegido; se registra `benefit_marker`/`benefit_strength`.
- Advertencias hoy: `MISSING_BENEFIT` por HU (`p1_normalize.py:48-50`), viaja en
  `UserStory.issues` (`contracts/p1.py:64-101`) — el precedente de «marcar sin bloquear».
- Banco de captura: `scripts/eval_p1_capture.py` (F10-01): cuenta capturas, no valida
  colocación.

### 1.2 Sonda del revisor (2026-12-06, v3 sobre los 3 docs, 189 HUs)

Heurísticas baratas sobre los campos ya parseados (proxies, no errores):

```text
rol_con_coma=0 rol_vacio_o_largo=1 verbo_deseo_en_objetivo=1 objetivo_vacio_o_corto=0
beneficio_contiene_para=8 beneficio_contiene_como=2 beneficio_igual_objetivo=0
sospechosas_union=12/189
```

Ejemplos: rol doble largo en US21 HU-074 («administrador de extensión o administrador de
contenido del personal», probablemente legítimo); beneficio con otro «para» en US21
HU-012/HU-024/HU-053 (posibles cortes tempranos — los casos más interesantes); «como» en US24
HU-003 («poder usarlas como referencia…») y HU-018 («prescriptivos como predictivos»): falsas
positivas a la vista — español normal, no escapes de plantilla.

Lectura: el error real es ≤ 12/189 (6,3 %) y solo la auditoría lo fija.

## 2. Objetivos medibles

1. Script de auditoría (§4.1) vuelca por HU: doc, código, rol, objetivo, beneficio,
   marcador, flags.
2. Auditoría manual sobre las 12 sospechosas + 30 limpias al azar (semilla fija; la lista de
   HUs se fija ANTES de revisar y queda pegada en §11): cada campo marcado ok/error/dudoso
   con los criterios de §4.2.
3. Tabla final pegada en §11, formato `clave=valor`: `revisadas=… errores_rol=…
   errores_objetivo=… errores_beneficio=… dudosos=… falsos_positivos_flags=…`.
4. D-1 (reglas de sanidad runtime) decidida por el responsable con la tabla en mano.
5. Si D-1 es sí: reglas implementadas como códigos no bloqueantes en `UserStory.issues`,
   tests por regla, `python -m pytest -q` verde.
6. Ninguna regla bloquea el pipeline sin decisión explícita del responsable.

## 3. Alcance

### Dentro

- Script de auditoría de campos (offline, puro, mismo estilo del banco de F10-01).
- Revisión manual de la muestra con los criterios de §4.2.
- Si D-1 es sí: reglas de sanidad no bloqueantes y sus tests.

### Fuera

- `p1_statement.py` (la regex de colocación): si la auditoría muestra errores sistemáticos
  de CORTE, se registran y abren su propio issue con su evaluación — este no lo toca.
- Etapa nueva de pipeline (P1.5): cambio de diseño de Fase 3, no procede.
- P2–P7 y prompts, RPC, `schema.sql`, `main.py`, corpus nuevo, LLM en P1.

## 4. Diseño

### 4.1 Auditoría (PASO 1)

Script nuevo `scripts/eval_p1_fields.py`: reutiliza `NormalizeStage.segment` como el banco de
F10-01 (offline puro), imprime por HU una línea con los campos y los flags de §1.2, y acepta
`--sample N --seed S` para fijar la muestra. La revisión es a ojo sobre ese volcado; los
errores se anotan por tipo de campo. El script corre también sobre el fixture
`tests/fixtures/p1_variantes.txt` para CI.

### 4.2 Criterios por escrito ANTES de revisar

- Error de rol: contiene verbo de deseo o texto del objetivo; vacío; o se tragó «Como…,».
- Error de objetivo: contiene el rol o parte del beneficio (corte temprano del marcador);
  pierde cola del objetivo (corte tardío); vacío.
- Error de beneficio: contiene texto del objetivo (corte temprano); idéntico al objetivo.
- `MISSING_BENEFIT` no es error de colocación (ausencia, ya confirmada en F10-01).
- Duda genuina → columna «dudoso», no error.
- **Quién revisa:** una persona (el responsable o el implementador humano), no el agente que
  implementa el script. Si la adjudicación termina haciéndola un LLM, la evidencia cambia de
  naturaleza («auditoría asistida por LLM») y se declara así en §11 — el valor citable de la
  métrica depende de que la revisión sea humana.
- Si el doc held-out de F10-01 §11.5 ya está convertido al fijarse la muestra, entra a la
  auditoría como doc adicional (mismas filas por versión).

### 4.3 Reglas de sanidad runtime (solo si D-1 es sí)

Un código tipo `P1_FIELD_SUSPECT` (nombre final a criterio del implementador) adjuntado en
`p1_normalize.py` junto a donde nace `MISSING_BENEFIT`; no bloquea; P2 y el frontend ya saben
leer `issues`. *(Marcada pendiente de evaluar por el responsable, 2026-12-08: el wiring actual
no respalda esa frase — el lote del LLM de P2 no incluye `issues` (`p2_requirements.py`,
`_build_request`) y el SPA no muestra nada por HU; si P2 debe consumir el canal se decide con
banco propio (candidato F10-04) y esta frase se corrige o se confirma según ese resultado.)*
Las reglas son las heurísticas de §1.2 formalizadas — gramaticales, no enumeración de frases
(anti-sobreajuste, mismo principio de F10-01 §8).

## 5. Archivos que cambian

| Archivo | Qué hacer |
|---|---|
| `scripts/eval_p1_fields.py` | **Crear.** Volcado de campos + flags + muestra (§4.1). |
| `tests/test_eval_p1_fields.py` | **Crear.** El volcado sobre el fixture (filas exactas). |
| `ai_service/pipeline/stages/p1_normalize.py` | Solo si D-1 es sí: adjuntar los issues nuevos. |
| `tests/test_p1_normalize.py` | Solo si D-1 es sí: tests por regla; solo añadidos. |
| `ai_service/pipeline/contracts/p1.py` | Solo si los códigos exigen registro formal. |
| `docs/prompts_fases/Fase 10/fase10.md` | Fila §3 al cerrar. |

**No tocar:** `p1_statement.py` (ver §3 Fuera), stages/prompts de P2–P7, `main.py`,
`conftest.py`, `services/*`, `clients/*`.

## 6. Pruebas

- Script de auditoría sobre el fixture: filas exactas por versión.
- Unit por regla de sanidad nueva (un caso que dispara y uno que no).
- Regresión: `python -m pytest -q` verde; tests existentes de P1 sin editar.

## 7. Decisiones

| ID | Decisión | Estado / recomendación |
|---|---|---|
| D-1 | ¿Reglas de sanidad de campo en runtime? | **Decidida (2026-12-06, con la tabla §11.4 en mano): sí — UNA advertencia generalizada no bloqueante** (un código, no más reglas dispersas; mismo trato que `MISSING_BENEFIT`), con disparador definido y validado contra las 43 revisadas por el banco de F10-03; P2 (etapa con LLM) la lee e interpreta el detalle — idea del responsable. Implementación y tests viajan en `issue_f10-03_corte_marcadores.md` (declarado en su tabla de archivos). |
| D-2 | ¿Umbral de error que exige tocar la colocación del parser? | **Decidida (2026-12-06): sí — objetivo 14,0 % y beneficio 11,6 % superan la referencia de 2 %** → `issue_f10-03_corte_marcadores.md` (banco de evaluación como PASO 1: los 6 errores como semilla, las 43 revisadas como regresión, captura 189/189 intacta). |

## 8. Riesgos

- **Subjetividad de la auditoría**: criterios de §4.2 por escrito antes de revisar; si dos
  pasadas difieren, tercera persona dirime y se registra.
- **Heurísticas = proxies**: las falsas positivas se cuentan aparte; el flag no es el error.
- **Sobreajuste de reglas al dialecto**: reglas gramaticales, no frases; el held-out de US28
  (F10-01 §11.5) es el control de que no se calibró solo contra los 3 docs.
- **Corpus con 1 HU duplicada** (US21 Historias 107 = 115, censo en `bitacora/p1.md`): la
  muestra al azar puede caer dos veces en la misma historia; se permite y se cuenta como copia.

## 9. Criterios de cierre

- [x] Auditoría corrida; lista de la muestra fijada antes de revisar; tabla de errores por
      campo pegada en §11. *(Revisión humana del responsable, 2026-12-06: §11.4 con sus notas;
      veredictos por campo en la hoja local `auditoria_f10-02_muestra.tsv`.)*
- [x] D-1 y D-2 decididas por el responsable con la tabla en mano. *(2026-12-06, §7: D-2 sí →
      F10-03; D-1 sí, una sola advertencia generalizada, disparador validado por el banco de
      F10-03.)*
- [x] Si D-1 es sí: reglas no bloqueantes implementadas, tests por regla verdes, suite verde.
      *(Cerrado 2026-12-08: la advertencia generalizada se implementó y midió en
      `issue_f10-03_corte_marcadores.md` — `P1_FIELD_SUSPECT`, D-4 de ese issue, revisión en
      vivo §11.5: precisión 1.00 / sensibilidad 0.50 sobre las 43, unit de disparo/no disparo,
      suite 708 passed — y este issue cerró junto con F10-03.)*
- [x] Fila de `fase10.md` §3 actualizada (el ✅ lo pone el revisor).

## 10. Referencias

| Recurso | Para qué |
|---|---|
| `ai_service/pipeline/stages/p1_statement.py:43-83` | Cabecera v3 (`_V3_WISH_VERB`), marcadores de beneficio. |
| `ai_service/pipeline/stages/p1_normalize.py:48-50` | Donde nacen los issues por HU (`MISSING_BENEFIT`). |
| `ai_service/pipeline/contracts/p1.py:64-101` | `UserStory.issues` — el canal de las advertencias. |
| `scripts/eval_p1_capture.py` | Banco de captura de F10-01, estilo a reutilizar. |
| `Fase 10/issue_f10-01_lectura_hu_simples.md` | Captura 100 %, adopción de A, held-out US28 (§11.5). |
| `docs/calibracion_resultados/bitacora/p1.md` | Procedencia del corpus y censo de duplicados. |
| `tests/fixtures/p1_variantes.txt` | Fixture sintético para CI. |

## 11. Estado de implementación

**Fecha:** 2026-12-06 · **Rama:** `revision_fase10` (base `e2793b2`) · **Hecho:** paso 1 (§4.1) —
script de auditoría + volcado + muestra fijada. **Pendiente:** revisión a ojo de la muestra
(humana, §4.2), tabla de errores, D-1/D-2. La revisión NO la hizo el agente que implementó el
script.

### 11.1 Archivos tocados

| Archivo | Cambio |
|---|---|
| `scripts/eval_p1_fields.py` | **Nuevo.** Volcado por HU (`doc`, `code`, `pos`, `flags`, `marcador`, `rol`, `objetivo`, `beneficio`) en `clave=valor`, resumen por doc con conteo por flag, `--sample N --seed S` (todas las sospechosas + N limpias al azar, orden estable) y `--sheet RUTA` (TSV de revisión con columnas vacías de veredicto por campo). Reutiliza `segment`/`doc_label` del banco de F10-01 (→ `NormalizeStage.segment`); default `--versions v3`. |
| `tests/test_eval_p1_fields.py` | **Nuevo.** Filas exactas del fixture en v3, resumen v2/v3, un caso por flag (dispara / no dispara), `NO_STORIES_FOUND`, muestra reproducible que conserva todas las sospechosas, CLI + hoja TSV. 18 tests. |

No tocados: `p1_statement.py`, `p1_normalize.py`, `contracts/`, P2–P7 (D-1 sigue abierta).

**Flags = heurísticas de la sonda §1.2, formalizadas.** Umbrales elegidos para reproducir la
sonda del revisor exactamente: `rol_vacio_o_largo` = rol vacío o **> 7 palabras**;
`objetivo_vacio_o_corto` = objetivo vacío o **< 3 palabras**; `verbo_deseo_en_objetivo` = la misma
clase `_V3_WISH_VERB` del parser como palabra completa; `beneficio_contiene_para`/`_como` =
`\bpara\b`/`\bcomo\b` (no dispara con «comparar»/«separar»); `beneficio_igual_objetivo`
sin distinguir mayúsculas. Sobre los 3 docs de calibración el script da **los mismos 7 conteos y
`sospechosas_union=12/189`** que §1.2, con las mismas HU citadas allí (US21 HU-012/024/053/074,
US24 HU-003/018…). Con `rol > 6` saldrían 16 y con `> 5` 50: el umbral importa y queda fijado aquí.

### 11.2 Muestra fijada ANTES de revisar

Comando (corpus local de 4 docs: los 3 de calibración + **US28 held-out**, que ya estaba
convertido al fijarse la muestra → entra como doc adicional según §4.2; solo `v3`, el default
desde F10-01 D-3):

```text
py scripts/eval_p1_fields.py --sample 30 --seed 20261206 --sheet datasets/pyunml/auditoria_f10-02_muestra.tsv
```

Resumen y cabecera de la muestra (salida real):

```text
resumen doc=U27 version=v3 historias=34 rol_con_coma=0 rol_vacio_o_largo=0 verbo_deseo_en_objetivo=0 objetivo_vacio_o_corto=0 beneficio_contiene_para=1 beneficio_contiene_como=0 beneficio_igual_objetivo=0 sospechosas_union=1
resumen doc=US21 version=v3 historias=115 rol_con_coma=0 rol_vacio_o_largo=1 verbo_deseo_en_objetivo=1 objetivo_vacio_o_corto=0 beneficio_contiene_para=6 beneficio_contiene_como=0 beneficio_igual_objetivo=0 sospechosas_union=8
resumen doc=US24 version=v3 historias=40 rol_con_coma=0 rol_vacio_o_largo=0 verbo_deseo_en_objetivo=0 objetivo_vacio_o_corto=0 beneficio_contiene_para=1 beneficio_contiene_como=2 beneficio_igual_objetivo=0 sospechosas_union=3
resumen doc=US28 version=v3 historias=30 rol_con_coma=0 rol_vacio_o_largo=0 verbo_deseo_en_objetivo=0 objetivo_vacio_o_corto=1 beneficio_contiene_para=0 beneficio_contiene_como=0 beneficio_igual_objetivo=0 sospechosas_union=1
muestra seed=20261206 sospechosas=13 limpias=30 total=43 de=219
```

US28 agrega 1 sospechosa (HU-028, objetivo de 2 palabras «recibir notificaciones»), así que la
muestra es **13 sospechosas + 30 limpias = 43 HU** (no 12 + 30 como decía §2.2 con 3 docs).
La copia duplicada US21 HU-115 (= HU-107, §8) salió entre las limpias: se revisa y se cuenta como
copia; HU-107 no está en la muestra.

Lista fijada (orden doc/posición; «Historia» = `## Historia N` del doc):

| # | Doc | Código | Historia | Flags | Marcador |
|---|---|---|---|---|---|
| 1 | U27 | HU-006 | 6 | limpia | — |
| 2 | U27 | HU-016 | 16 | limpia | — |
| 3 | U27 | HU-018 | 18 | limpia | para |
| 4 | U27 | HU-025 | 25 | sospechosa: `beneficio_contiene_para` | para |
| 5 | US21 | HU-006 | 6 | limpia | para que |
| 6 | US21 | HU-012 | 12 | sospechosa: `beneficio_contiene_para` | para |
| 7 | US21 | HU-021 | 21 | limpia | para |
| 8 | US21 | HU-024 | 24 | sospechosa: `beneficio_contiene_para` | de modo que |
| 9 | US21 | HU-032 | 32 | limpia | — |
| 10 | US21 | HU-039 | 39 | limpia | para |
| 11 | US21 | HU-048 | 48 | limpia | para |
| 12 | US21 | HU-049 | 49 | limpia | para |
| 13 | US21 | HU-051 | 51 | limpia | — |
| 14 | US21 | HU-052 | 52 | limpia | para |
| 15 | US21 | HU-053 | 53 | sospechosa: `beneficio_contiene_para` | para |
| 16 | US21 | HU-060 | 60 | limpia | de modo que |
| 17 | US21 | HU-070 | 70 | limpia | para que |
| 18 | US21 | HU-072 | 72 | limpia | para |
| 19 | US21 | HU-074 | 74 | sospechosa: `rol_vacio_o_largo` | — |
| 20 | US21 | HU-075 | 75 | limpia | de modo que |
| 21 | US21 | HU-084 | 84 | sospechosa: `verbo_deseo_en_objetivo` | para |
| 22 | US21 | HU-089 | 89 | limpia | — |
| 23 | US21 | HU-092 | 92 | limpia | para |
| 24 | US21 | HU-100 | 100 | limpia | para |
| 25 | US21 | HU-102 | 102 | sospechosa: `beneficio_contiene_para` | de modo que |
| 26 | US21 | HU-103 | 103 | limpia | para |
| 27 | US21 | HU-108 | 108 | sospechosa: `beneficio_contiene_para` | para |
| 28 | US21 | HU-109 | 109 | sospechosa: `beneficio_contiene_para` | para |
| 29 | US21 | HU-115 | 115 | limpia | — |
| 30 | US24 | HU-003 | 3 | sospechosa: `beneficio_contiene_como` | para |
| 31 | US24 | HU-014 | 14 | limpia | — |
| 32 | US24 | HU-018 | 18 | sospechosa: `beneficio_contiene_como` | para |
| 33 | US24 | HU-024 | 24 | limpia | para |
| 34 | US24 | HU-025 | 25 | limpia | para que |
| 35 | US24 | HU-026 | 26 | sospechosa: `beneficio_contiene_para` | para que |
| 36 | US24 | HU-027 | 27 | limpia | de modo que |
| 37 | US24 | HU-028 | 28 | limpia | — |
| 38 | US24 | HU-031 | 31 | limpia | — |
| 39 | US24 | HU-039 | 39 | limpia | para |
| 40 | US28 | HU-001 | 1 | limpia | de modo que |
| 41 | US28 | HU-012 | 12 | limpia | de modo que |
| 42 | US28 | HU-017 | 17 | limpia | de modo que |
| 43 | US28 | HU-028 | 28 | sospechosa: `objetivo_vacio_o_corto` | para |

**Material de revisión (local, no se commitea — datos de terceros, `datasets/README.md`):**

- `datasets/pyunml/auditoria_f10-02_muestra.tsv` — hoja de revisión: las 43 HU con campos
  parseados, texto original y columnas vacías `veredicto_rol` / `veredicto_objetivo` /
  `veredicto_beneficio` (`ok` / `error` / `dudoso`) y `nota`. Abre en Excel/Sheets (UTF-8 con BOM).
- `datasets/pyunml/auditoria_f10-02_muestra.txt` — la misma muestra en `clave=valor` (salida de consola).
- `datasets/pyunml/auditoria_f10-02_volcado_completo.txt` — volcado de las 219 HU sin muestrear.

Se regeneran idénticos con el comando de arriba (semilla fija, parser determinista).

### 11.3 Output real de pytest

```text
$ python -m pytest -q tests/test_eval_p1_fields.py
..................                                                       [100%]
18 passed

$ python -m pytest -q
........................................................................ [ 10%]
........................................................................ [ 21%]
........................................................................ [ 32%]
........................................................................ [ 42%]
........................................................................ [ 53%]
........................................................................ [ 64%]
........................................................................ [ 74%]
........................................................................ [ 85%]
........................................................................ [ 96%]
...........................                                              [100%]
675 passed, 15 deselected in 43.72s
```

(657 → 675: +18 de `test_eval_p1_fields.py`; el resto, igual que tras el flip de F10-01 §11.5.)

### 11.4 Tabla de la auditoría (revisión humana del responsable, 2026-12-06)

Revisó el responsable sobre la muestra fijada de §11.2, con los criterios de §4.2; veredictos
y notas transcritos a la hoja TSV desde sus anotaciones (`datasets/pyunml/anotaciones_auditoria.txt`
y `datasets/pyunml/auditoria_f10-02_muestra.tsv`, locales, no commiteables — datos de terceros).

```text
revisadas=43 errores_rol=0 errores_objetivo=6 errores_beneficio=5 dudosos=0 falsos_positivos_flags=11
tasa_rol=0,0 % tasa_objetivo=14,0 % (6/43) tasa_beneficio=11,6 % (5/43)
```

Los 6 errores (5 en US21, 1 en US24; 0 en U27/US28) son de la MISMA clase: **corte temprano
del marcador** — el parser parte en el primer «para / para que» interno y el objetivo real
seguía ahí:

| # (muestra) | Doc | HU | Flag previo | Veredicto | Nota del revisor |
|---|---|---|---|---|---|
| 6 | US21 | HU-012 | `beneficio_contiene_para` | obj=error ben=error | el «para» de ahí va al objetivo; no hay beneficio explícito |
| 9 | US21 | HU-032 | — | obj=error ben=error | obj solo hasta «…búsqueda de Google»; «porque ese es mi boleto al estrellato» es el beneficio |
| 11 | US21 | HU-048 | — | obj=error | obj solo hasta «un tema en particular»; «que puedo usar» no va en el objetivo |
| 24 | US21 | HU-100 | — | obj=error ben=error | objetivo cortado; el ben describe parte del objetivo, no la finalidad |
| 26 | US21 | HU-103 | — | obj=error ben=error | objetivo corto; el ben describe la funcionalidad (parte del objetivo) |
| 35 | US24 | HU-026 | `beneficio_contiene_para` | obj=error ben=error | el ben se comió parte del obj: obj=«poder restringir los componentes para que los pacientes no los vean», ben el resto |

Ok con nota (observaciones del dataset, no del parser): «??» en HU-021/HU-060 (artefacto de
conversión del raw); HU-074 trae dos HU en una sola; HU-115 duplicada (Historia 107, §8).

**Calidad de los flags (evidencia para D-1):** dispararon en 13 HU y solo 2 eran errores
reales (precisión 2/13); dejaron pasar 4 de los 6 errores (sensibilidad 2/6). El error
dominante — corte temprano — casi nunca deja otro «para/como» dentro del beneficio, y los
falsos positivos son español normal («para ellos», «como referencia») que seguiría disparando
aunque el parser se arreglara: las heurísticas de §1.2 tal como están NO discriminan.

**Lectura frente a D-2 (referencia: errores reales > 2 % por campo):** objetivo 14,0 % y
beneficio 11,6 % superan el umbral con holgura → procede el issue propio del corte del
marcador (§3 Fuera de este issue), con banco de evaluación como PASO 1 y estos 6 casos como
semilla; la revisión de HU-032 aporta además evidencia sobre marcadores causales («porque»,
nivel 5 hoy desactivado por `issue_v3_p1.md` §8).
