# Issue F10-02 — P1: calidad de colocación de campos (rol / objetivo / beneficio)

> **Estado:** 🔲 sin empezar.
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
leer `issues`. Las reglas son las heurísticas de §1.2 formalizadas — gramaticales, no
enumeración de frases (anti-sobreajuste, mismo principio de F10-01 §8).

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
| D-1 | ¿Reglas de sanidad de campo en runtime? | **Abierta: la decide el responsable con la tabla de la auditoría en mano.** Recomendado: sí, no bloqueantes (mismo trato que `MISSING_BENEFIT`). |
| D-2 | ¿Umbral de error que exige tocar la colocación del parser? | **Abierta: se define con la tabla.** Referencia: errores reales > 2 % en un campo → issue propio de corte de marcadores, con su evaluación. |

## 8. Riesgos

- **Subjetividad de la auditoría**: criterios de §4.2 por escrito antes de revisar; si dos
  pasadas difieren, tercera persona dirime y se registra.
- **Heurísticas = proxies**: las falsas positivas se cuentan aparte; el flag no es el error.
- **Sobreajuste de reglas al dialecto**: reglas gramaticales, no frases; el held-out de US28
  (F10-01 §11.5) es el control de que no se calibró solo contra los 3 docs.
- **Corpus con 1 HU duplicada** (US21 Historias 107 = 115, censo en `bitacora/p1.md`): la
  muestra al azar puede caer dos veces en la misma historia; se permite y se cuenta como copia.

## 9. Criterios de cierre

- [ ] Auditoría corrida; lista de la muestra fijada antes de revisar; tabla de errores por
      campo pegada en §11.
- [ ] D-1 y D-2 decididas por el responsable con la tabla en mano.
- [ ] Si D-1 es sí: reglas no bloqueantes implementadas, tests por regla verdes, suite verde.
- [ ] Fila de `fase10.md` §3 actualizada (el ✅ lo pone el revisor).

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

Pendiente — lo llena el implementador al terminar (cabecera 🟡, checklist, output real de
pytest), según el flujo de Fase 9 §2.
