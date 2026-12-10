# Issue F10-03 — P1: corte del marcador de beneficio (objetivo cortado antes de tiempo)

> **Estado:** ✅ cerrado — implementado 2026-12-07, revisión y cierre del responsable 2026-12-08
> (verificación en vivo en §11.5) — banco corrido (§11.1), **D-1: regla B+B2+C+E+D adoptada**
> (arreglados 6/6, rotos 0/37, captura 219/219 intacta), **D-2: v4 nueva, default
> `P1_RULES_VERSION=v4`** (rollback `v3`), **D-3: «porque» activo en v4**, **D-4: advertencia
> `P1_FIELD_SUSPECT` con disparador cobertura < 20 %** (precisión 1.00, sensibilidad 0.50 sobre
> las 43). Suite 708 passed.
> **Prioridad:** alta — la auditoría humana de F10-02 midió errores de colocación en objetivo
> 14,0 % y beneficio 11,6 % (6/43), y P2 (etapa con LLM) recibe esos campos: lo que P1 corta
> mal, P2 lo razona mal.
> **Depende de:** F10-02 (auditoría §11.4 y decisiones D-1/D-2 tomadas con esa tabla). Cita
> hacia atrás: Fase 4 (`plantilla_hu.md`, marcadores de 5 niveles), Fase 8 (`issue_v3_p1.md`,
> nivel 5 desactivado), F10-01 (captura cerrada; su cabecera NO se toca).
> **Tipo:** calidad de etapa (Fase 10 §1). No cambia contratos de negocio ni base de datos.

**Flujo (heredado de Fase 9 §2):** quien implementa actualiza este issue EN SITIO al terminar
(cabecera 🟡, checklist marcado, sección «Estado de implementación» con output real de pytest);
el revisor valida en sesión nueva y solo él pasa la fila a ✅.

---

## 0. Qué hay que hacer (resumen ejecutivo)

La auditoría humana de F10-02 (§11.4) revisó 43 HU y encontró 6 con la misma clase de defecto:
**corte temprano del marcador** — el parser corta el objetivo en el primer marcador de bajo
nivel que aparece («para que», «para + infinitivo») y el objetivo real seguía ahí. La causa está
en `select_candidate` (`p1_statement.py:165-169`): gana el nivel más bajo sin mirar cobertura ni
posición semántica. Este issue:

1. **Banco de evaluación offline** (PASO 1, antes de tocar el parser): compara reglas de corte
   candidatas contra el parser actual sobre los 4 docs (219 HU), con los 6 errores de la
   auditoría como semilla (must-fix) y las 43 HU revisadas como regresión (must-not-break).
2. El responsable decide la adopción con la tabla en mano; solo la regla ganadora se implementa;
   «se queda el actual» con números también es un cierre válido.
3. Dos riders que viajan aquí porque comparten el mismo banco:
   - la **advertencia generalizada** aprobada en F10-02 (su D-1): un único código no
     bloqueante cuyo disparador se mide contra las 43 revisadas antes de adoptarlo;
   - la medición de **«porque» (nivel 5)**: el flag ya existe (`enable_porque`,
     `p1_statement.py:102`) y la auditoría aportó evidencia humana a su favor (HU-032).

## 1. Contexto (mecánica actual, con `archivo:línea`)

- `_parse_v3` (`p1_statement.py:127-144`): tras la cabecera «Como <rol>, <verbo>…», el resto se
  marca para el corte: `find_candidates` reúne TODOS los marcadores válidos y `select_candidate`
  elige uno; objetivo = texto antes, beneficio = texto después.
- `find_candidates` (`p1_statement.py:147-162`): candidatos ordenados por posición; descarta
  los que dejan objetivo o beneficio vacío.
- `select_candidate` (`p1_statement.py:165-169`): **gana el nivel más bajo; a igual nivel, el
  último en aparecer** — `min(candidates, key=(level, -start))`. Nivel 1 «para que»
  (`p1_statement.py:62`) le gana SIEMPRE a un nivel 4 «de modo que» (`:75`) que aparezca después.
- Marcadores (`p1_statement.py:61-77`): 1 «para que», 2 conectores formales, 3 «para +
  infinitivo» (`:74`, débil), 4 «de modo/manera/forma que» (`:75`), 5 «porque» (`:76`) detrás de
  `enable_porque` (`:102`, `:154`; desactivado por `issue_v3_p1.md` §8).
- `other_markers` (`p1_statement.py:90,136,143`): los marcadores no elegidos ya viajan en el
  parse — insumo natural para el disparador de la advertencia.
- Issues por HU nacen en `_structure` (`p1_normalize.py:188-229`): `MISSING_BENEFIT`
  (`:198-202`), `VALID_WITH_WARNINGS` (`:227-228`); la etapa ya reporta HUs con issues
  (`p1_normalize.py:244-250`). El canal es `UserStory.issues` (`contracts/p1.py:83`).
- Auditoría (evidencia ya registrada): `issue_f10-02_calidad_campos_p1.md` §11.4 + hoja local
  `datasets/pyunml/auditoria_f10-02_muestra.tsv` (veredictos por campo) + volcado de 219
  (`datasets/pyunml/auditoria_f10-02_volcado_completo.txt`).

### Los 6 casos semilla (de §11.4 de F10-02; «#» = posición en la muestra)

| # | Doc | HU | Patrón del defecto | Lectura del revisor |
|---|---|---|---|---|
| 6 | US21 | HU-012 | único nivel 3 «para recopilar» que continúa el objetivo | el «para» va al objetivo; no hay beneficio explícito |
| 9 | US21 | HU-032 | «porque» (nivel 5) desactivado → beneficio vacío | «porque ese es mi boleto al estrellato» es el beneficio |
| 11 | US21 | HU-048 | cola relativa «, que puedo usar» absorbida por el objetivo | objetivo solo hasta «un tema en particular» |
| 24 | US21 | HU-100 | único nivel 3 «para detectar» que continúa el objetivo | todo es objetivo; el «beneficio» describe parte del objetivo |
| 26 | US21 | HU-103 | único nivel 3 «para obtener»; objetivo de 2 palabras | todo es objetivo (el «beneficio» es la funcionalidad) |
| 35 | US24 | HU-026 | nivel 1 «para que» temprano le gana al nivel 4 «de modo que» tardío | objetivo = «poder restringir los componentes para que los pacientes no los vean»; beneficio = lo que sigue a «de modo que» |

## 2. Objetivos medibles

1. Banco offline (§4.1): por cada regla candidata × 4 docs (219 HU) reporta cortes cambiados
   vs el actual (conteo por doc) y, sobre las 43 revisadas, `arreglados=` (de 6) y `rotos=`
   (de 37; referencia 0). También `capturadas=` por doc (la captura de F10-01, 189/189 + 30/30,
   no debe cambiar).
2. Con la regla adoptada: **arreglados ≥ 5/6** (si un caso no se arregla sin romper otros, se
   documenta como residual con la tabla en mano — cierre válido) y **rotos = 0/37**.
3. Advertencia generalizada (D-1 de F10-02): disparador medido contra las 43 (precisión y
   sensibilidad reportadas en la tabla); el umbral lo fija el responsable con esos números.
4. «Porque» (nivel 5): fila aparte del banco con `enable_porque` activo — cuántas HU ganan
   beneficio y cuántos beneficios existentes cambiarían (incluye el MISSING_BENEFIT de HU-032).
5. Suite `python -m pytest -q` verde; tests existentes sin editar (solo añadidos); v1/v2
   intactos.
6. Decisión de adopción del responsable con la tabla en mano (D-1/D-2 de este issue).

## 3. Alcance

### Dentro

- La elección del corte en v3 (o una v4): `find_candidates`/`select_candidate` y, si hace
  falta, el pre-procesado del «resto» en `_parse_v3`.
- Banco de evaluación + fixture sintético commiteable.
- La advertencia generalizada en `p1_normalize.py` (un código nuevo, no bloqueante).
- Config/`.env.example` solo si se añade algún `P1_*` (p. ej. umbral de cobertura).

### Fuera

- Contratos (`contracts/`), RPC, `schema.sql`, orquestador, `main.py`, `/health*`, frontend.
- La captura de F10-01: `_V3_WISH_VERB`/`_V3_HEADER` (`p1_statement.py:43-47`) no se toca.
- P2–P7 y sus prompts (la advertencia viaja por el canal `issues` que P2 ya lee).
- v1/v2 legados (`p1_statement.py:119-124`): existen para reproducir sondeos antiguos.

## 4. Diseño

### 4.1 Banco de evaluación (PASO 1, antes de tocar el parser)

Script nuevo `scripts/eval_p1_cut.py`, mismo estilo de `eval_p1_capture.py`/`eval_p1_fields.py`
(offline puro, reutiliza `NormalizeStage.segment`). Por cada doc de
`datasets/pyunml/calibration_doc_*.txt` y cada regla candidata imprime:

```text
doc=US21 regla=actual cortes_cambiados=0 …
doc=US21 regla=A2 arreglados=4 rotos=0 cortes_cambiados=9 capturadas=115 …
```

Además acepta `--verdicts` para calcular arreglados/rotos automáticamente contra los veredictos humanos (columnas `veredicto_*`): la hoja local `datasets/pyunml/auditoria_f10-02_muestra.tsv` o, si no existe en la copia, el CSV commiteado `docs/calibracion_resultados/auditoria_f10-02_veredictos.csv` (mismos veredictos sin texto de terceros: doc, código, posición, flags, veredicto por campo y nota del revisor; la muestra se regenera determinista con `py scripts/eval_p1_fields.py --sample 30 --seed 20261206`). Y `--detail` para listar las 6 semilla con su corte antes/después. Los `.txt` no se commitean
(licencia): para CI, fixture sintético `tests/fixtures/p1_cortes.txt` con los PATRONES de los
6 defectos parafraseados (no texto de terceros) + casos correctos que no deben cambiar.

### 4.2 Candidatos (familias; se comparan contra el actual, no contra cero)

- **A — Cobertura mínima del objetivo:** no aceptar un marcador si deja un objetivo menor que
  un umbral (palabras o % del bloque); con varios candidatos, saltar al primero que cumpla;
  con uno solo, no cortar (beneficio vacío + `MISSING_BENEFIT`). El umbral se fija con la tabla
  del banco, no de ojo (riesgo §8).
- **B — «Para + infinitivo» de continuación:** el nivel 3 solo corta cuando la cláusula
  posterior parece finalidad y no continuación del objetivo (la variante exacta la define el
  implementador con el banco en mano; reglas gramaticales, no frases del corpus).
- **C — Desempate por posición:** cuando hay candidatos de niveles distintos, no dejar que un
  nivel bajo temprano le gane a un marcador tardío si el temprano deja beneficio que aún
  contiene marcadores (cubre el patrón de la semilla #35).
- **D — «Porque» (nivel 5):** no es una regla de corte nueva: el flag ya existe
  (`enable_porque`, `p1_statement.py:102`); el banco mide su efecto como fila aparte y su
  adopción es la decisión D-3.
- Combinaciones de A–C permitidas; el banco las reporta por separado.

### 4.3 Advertencia generalizada (D-1 de F10-02 — aprobada en forma, falta el disparador)

Un único código no bloqueante (p. ej. `P1_FIELD_SUSPECT`, nombre final a criterio del
implementador) adjuntado en `_structure` junto a donde nace `MISSING_BENEFIT`
(`p1_normalize.py:196-202`); viaja en `UserStory.issues` y la etapa ya lo reporta
(`p1_normalize.py:244-250`). Disparadores candidatos, medibles con el banco contra las 43:

- `other_markers` no vacío tras el corte elegido (el parse ya lo trae, `p1_statement.py:143`);
- objetivo bajo el umbral de cobertura;
- combinación de ambos.

Se adopta el disparador con mejor precisión/sensibilidad sobre las 43 revisadas; sin números
que lo sostengan, no se implementa (la lección de F10-02: los flags que no discriminan solo
hacen ruido). P2 (etapa con LLM) ya lee `issues`: la advertencia es una sola y genérica a
propósito — el detalle lo interpreta el LLM de la etapa siguiente (idea del responsable).

### 4.4 Versionado del comportamiento

Mismo criterio que F10-01 §4.3: la mejora entra como refinamiento de v3 o como v4, nunca
editando v1/v2; el default se mueve solo tras superar los umbrales, con rollback por
`P1_RULES_VERSION` sin revertir commits.

## 5. Archivos que cambian

| Archivo | Qué hacer |
|---|---|
| `scripts/eval_p1_cut.py` | **Crear.** Banco del corte (§4.1) con `--verdicts`. |
| `tests/fixtures/p1_cortes.txt` | **Crear.** Fixture sintético: patrones de las 6 semilla parafraseados + casos correctos. |
| `tests/test_eval_p1_cut.py` | **Crear.** Filas exactas del banco sobre el fixture. |
| `ai_service/pipeline/stages/p1_statement.py` | Regla de corte ganadora (§4.2) — sin tocar `_V3_WISH_VERB`/`_V3_HEADER` ni v1/v2. |
| `ai_service/pipeline/stages/p1_normalize.py` | Solo la advertencia generalizada (§4.3), junto a `MISSING_BENEFIT`. |
| `tests/test_p1_statement.py`, `tests/test_p1_normalize.py` | Solo **añadidos**: una unit por semilla (dispara/no dispara) y por disparador de la advertencia. |
| `ai_service/config.py` + `.env.example` | Solo si se añade `P1_*` (umbral de cobertura, `enable_porque` como setting si D-3 lo adopta). |
| `docs/prompts_fases/Fase 10/fase10.md` | Fila §3 al cerrar. |
| `docs/prompts_fases/Fase 10/evidencias_fase10.md` | Filas de evidencia al cerrar. |

**No tocar:** `contracts/`, `p1_statement.py:43-47` (cabecera de F10-01), `_LEGACY_RULES` y
v1/v2 (`p1_statement.py:119-124`), stages/prompts de P2–P7, `main.py`, `conftest.py`,
`services/*`, `clients/*`, RPC y `schema.sql`.

## 6. Pruebas

- Banco sobre el fixture: filas exactas por regla (CI, sin corpus local).
- Unit por semilla: las 6 con la regla ganadora (disparo correcto) y sus versiones sanas
  (no disparo); la #11 (cola relativa) se trata como el banco diga: arreglada o residual
  documentada.
- Unit de la advertencia: un caso que dispara y uno que no, con el disparador adoptado.
- Regresión: `python -m pytest -q` verde; tests existentes de P1 sin editar.
- No se requiere `pytest -m integration` (nada toca Supabase real).

## 7. Decisiones

| ID | Decisión | Estado / referencia |
|---|---|---|
| D-1 | Regla de corte ganadora | **Decidida (2026-12-07, responsable, tabla §11.1 en mano): B+B2+C+E+D.** Arreglados 6/6, rotos 0/37, captura 219/219 intacta, 12/219 cortes cambiados. Alternativa descartada: B+B2+C+E (5/6, HU-032 residual). |
| D-2 | Default tras adopción | **Decidida (2026-12-07): v4 nueva** (v3 intacta y reproducible), **default `P1_RULES_VERSION=v4`** en `config.py` + `.env.example`; rollback sin revertir commits con `P1_RULES_VERSION=v3` (o `v2`). |
| D-3 | «Porque» (nivel 5) | **Decidida (2026-12-07): activo en v4** (siempre; `enable_porque` sigue siendo opt-in solo para v3). Efecto medido (fila `D`): 3 HU ganan beneficio (US21 HU-031/032/067, las tres antes `MISSING_BENEFIT`), 0 beneficios existentes cambian. |
| D-4 | Disparador de la advertencia generalizada | **Decidida (2026-12-07): cobertura < 20 %** — objetivo con menos del 20 % de las palabras del resto tras el verbo de deseo. Sobre las 43 con el corte v3: precisión 1.00, sensibilidad 0.50 (3/6); con v4 dispara en 2/219 (US21 HU-079, HU-094). Código `P1_FIELD_SUSPECT`, no bloqueante, `field="objective"`. |

## 8. Riesgos

- **Sobreajuste a las 6 semilla:** reglas gramaticales (cobertura, posición), no frases del
  corpus; US28 (held-out de F10-01, 0 errores en la muestra) sirve de control; el reporte de
  `cortes_cambiados` sobre las 219 muestra el radio de explosión antes de adoptar.
- **Romper lo que funciona:** la regresión son las 43 revisadas (37 correctas) y la captura
  189/189 del banco; cualquier candidato que rompa una correcta queda descrito en la tabla.
- **Umbrales mágicos:** el umbral de cobertura se elige con la tabla del banco (A con varios
  valores), no de ojo, y se documenta el elegido.
- **Advertencia ruidosa de nuevo:** no se adopta disparador sin medir precisión/sensibilidad
  contra las 43 (lección de F10-02 §11.4).
- **Duplicado US21 107 = 115:** cuenta como copia en los conteos (censo en `bitacora/p1.md`).

## 9. Criterios de cierre

- [x] Banco corrido sobre los 4 docs + veredictos; tabla pegada en «Estado de implementación».
- [x] D-1 y D-2 decididas por el responsable con la tabla (y D-3/D-4 si aplican).
- [x] Si se adopta: arreglados ≥ 5/6 (o residual documentado), rotos 0/37, captura intacta,
      tests nuevos verdes, versionado según §4.4, defaults/rollback registrados.
- [x] Advertencia generalizada implementada con disparador medido (unit por disparo) — con
      esto F10-02 completa su checklist pendiente y puede cerrar.
- [x] Fila de `fase10.md` §3 y filas de `evidencias_fase10.md` actualizadas (✅ el revisor).

## 10. Referencias

| Recurso | Para qué |
|---|---|
| `ai_service/pipeline/stages/p1_statement.py:127-169` | `_parse_v3`, `find_candidates`, `select_candidate` — el punto exacto del defecto. |
| `ai_service/pipeline/stages/p1_statement.py:61-78,102` | Marcadores de 5 niveles, nivel 5 tras `enable_porque`. |
| `ai_service/pipeline/stages/p1_statement.py:90,136,143` | `other_markers` — insumo del disparador de la advertencia. |
| `ai_service/pipeline/stages/p1_normalize.py:188-250` | `_structure`: donde nacen los issues por HU y las warnings de etapa. |
| `ai_service/pipeline/contracts/p1.py:64,83` | `UserStory` y su canal `issues`. |
| `Fase 10/issue_f10-02_calidad_campos_p1.md` §11.4 | Auditoría humana: los 6 errores, veredictos y notas. |
| `datasets/pyunml/auditoria_f10-02_muestra.tsv` (local) | Veredictos por campo de las 43 — entrada del banco (`--verdicts`). |
| `docs/prompts_fases/Fase 8/issue_v3_p1.md` | Nivel 5 «porque» desactivado (D-3 re-evalúa con evidencia nueva). |
| `scripts/eval_p1_capture.py`, `scripts/eval_p1_fields.py` | Estilo del banco y del volcado. |

## 11. Estado de implementación

Implementado 2026-12-07. Orden seguido: banco (PASO 1) → tabla → decisiones del responsable
(D-1…D-4) → solo entonces el parser.

### 11.1 Tabla del banco (corpus local, 4 docs = 219 HU, veredictos de las 43 revisadas)

`PYTHONIOENCODING=utf-8 py scripts/eval_p1_cut.py --verdicts` (veredictos: la hoja local no
trae columnas `veredicto_*` rellenas, así que el banco cae al CSV commiteado
`docs/calibracion_resultados/auditoria_f10-02_veredictos.csv`; revisadas=43 con_error=6).
`actual` = v3 (default previo); `arreglados` = HU con error cuyo corte nuevo coincide con la
lectura del revisor (`SEED_EXPECTED`: marcador + nº de palabras del objetivo, sin texto de
terceros); `rotos` = HU revisadas sin error cuyo corte cambia.

```text
doc=total regla=actual capturadas=219 con_beneficio=160 cortes_cambiados=0 arreglados=0/6 rotos=0/37
doc=total regla=D capturadas=219 con_beneficio=163 cortes_cambiados=3 arreglados=1/6 rotos=0/37
doc=total regla=A10 capturadas=219 con_beneficio=160 cortes_cambiados=0 arreglados=0/6 rotos=0/37
doc=total regla=A15 capturadas=219 con_beneficio=158 cortes_cambiados=2 arreglados=2/6 rotos=0/37
doc=total regla=A20 capturadas=219 con_beneficio=156 cortes_cambiados=5 arreglados=3/6 rotos=0/37
doc=total regla=B capturadas=219 con_beneficio=157 cortes_cambiados=3 arreglados=2/6 rotos=0/37
doc=total regla=B2 capturadas=219 con_beneficio=159 cortes_cambiados=1 arreglados=1/6 rotos=0/37
doc=total regla=C capturadas=219 con_beneficio=160 cortes_cambiados=4 arreglados=1/6 rotos=0/37
doc=total regla=E capturadas=219 con_beneficio=160 cortes_cambiados=1 arreglados=1/6 rotos=0/37
doc=total regla=A15+B2 capturadas=219 con_beneficio=157 cortes_cambiados=3 arreglados=3/6 rotos=0/37
doc=total regla=B+B2 capturadas=219 con_beneficio=156 cortes_cambiados=4 arreglados=3/6 rotos=0/37
doc=total regla=B+B2+C capturadas=219 con_beneficio=156 cortes_cambiados=8 arreglados=4/6 rotos=0/37
doc=total regla=B+B2+C+E capturadas=219 con_beneficio=156 cortes_cambiados=9 arreglados=5/6 rotos=0/37
doc=total regla=B+B2+C+D capturadas=219 con_beneficio=159 cortes_cambiados=11 arreglados=5/6 rotos=0/37
doc=total regla=B+B2+C+E+D capturadas=219 con_beneficio=159 cortes_cambiados=12 arreglados=6/6 rotos=0/37
doc=total regla=v4 capturadas=219 con_beneficio=159 cortes_cambiados=12 arreglados=6/6 rotos=0/37
```

Por doc con la regla adoptada (`v4` = parser real, idéntico a `B+B2+C+E+D` HU a HU):
U27 cambiados 0, rotos 0/4; US21 cambiados 11, arreglados 5/5, rotos 0/20; US24 cambiados 1,
arreglados 1/1, rotos 0/9; **US28 (held-out de F10-01) cambiados 0, rotos 0/4**. Captura por
doc idéntica a v3 (`eval_p1_capture.py --versions v3 v4`: 34/34, 115/115, 40/40, 30/30);
`missing_benefit` +1 (US21 28→29): B/B2 dejan 4 HU sin corte explícito — las tres semillas cuyo
beneficio «era parte del objetivo» (todo el enunciado es objetivo) más HU-112 del mismo patrón —
y «porque» recupera 3 (HU-031/032/067): neto −1 en `con_benefit` (87→86). Frase corregida en la
revisión (2026-12-08): el texto original afirmaba «igual» con «3 compensan 3».

Reglas candidatas (gramaticales, no frases del corpus; detalle en el docstring del banco):
A<NN> cobertura mínima; **B** complemento nominal («tener/contar con/disponer de» + SN
indefinido corto pegado al «para»); **B2** coordinación «, y que» en el beneficio de un nivel 3;
**C** conector de cláusula (niveles 1, 2, 4) tardío precedido de coma; **E** cola relativa
«, que <≤3 palabras>» al final del objetivo; **D** «porque». La familia A sola se quedó en 2–3/6
y A20 ya roza correctas por debajo (US28 HU-028 está a 0,25): se descartó.

Radio de explosión (`--detail`, los 6 cortes cambiados fuera de las 43 revisadas, revisados a
ojo por el implementador — no es veredicto humano): US21 HU-018/029/110 (C: el «para + inf»
temprano vuelve al objetivo y gana «, de modo que»), HU-031/067 (D: «porque» separa beneficio
que antes era `MISSING_BENEFIT`), HU-112 (B: «tener un mecanismo para transferir…», mismo patrón
que la semilla HU-103). Un falso positivo de una variante previa de B («poder tener una agenda,
para poder ver…», U27 HU-011) se eliminó exigiendo que no haya coma antes del «para».

### 11.2 Advertencia generalizada (D-4)

```text
advertencia regla=actual disparador=otros_marcadores disparos_revisadas=2 aciertos=1 mal_cortadas=6 precision=0.50 sensibilidad=0.17 disparos_corpus=11
advertencia regla=actual disparador=cobertura<20 disparos_revisadas=3 aciertos=3 mal_cortadas=6 precision=1.00 sensibilidad=0.50 disparos_corpus=5
advertencia regla=actual disparador=ambos disparos_revisadas=1 aciertos=1 mal_cortadas=6 precision=1.00 sensibilidad=0.17 disparos_corpus=1
advertencia regla=actual disparador=cualquiera disparos_revisadas=4 aciertos=3 mal_cortadas=6 precision=0.75 sensibilidad=0.50 disparos_corpus=15
advertencia regla=v4 disparador=cobertura<20 disparos_revisadas=0 aciertos=0 mal_cortadas=0 precision=- sensibilidad=- disparos_corpus=2
```

Adoptado `cobertura<20` (D-4): `P1_FIELD_SUSPECT` en `_structure` (`p1_normalize.py`, rama
`elif` de `MISSING_BENEFIT`: sin beneficio no hay corte que sospechar), constante
`FIELD_SUSPECT_MIN_COVERAGE = 0.20` (sin `P1_*` nuevo). El parser expone
`ParsedStatement.objective_coverage` (v3/v4 con corte; `None` en v1/v2 y sin corte), así que la
advertencia también funciona si se hace rollback a v3. Con v4 dispara en US21 HU-079 («crear una
cuenta personal» + «para solicitar…») y HU-094 («administrar cuentas de usuarios» + «con el fin
de…»): candidatos razonables a revisión, no errores confirmados.

### 11.3 Archivos

| Archivo | Cambio |
|---|---|
| `scripts/eval_p1_cut.py` | **Nuevo.** Banco: reglas componibles (`A<NN>`, `B`, `B2`, `C`, `E`, `D`, y `v4` = parser real), `--verdicts [RUTA]` (hoja local → CSV commiteado), `--detail`, medición de disparadores. Reutiliza las funciones de regla del parser (sin duplicarlas). |
| `tests/fixtures/p1_cortes.txt`, `tests/fixtures/p1_cortes_veredictos.csv` | **Nuevos.** Los 6 patrones parafraseados + 7 cortes sanos (incluye las trampas de B: coma antes del «para» y SN indefinido sin verbo de posesión). |
| `tests/test_eval_p1_cut.py` | **Nuevo.** Filas exactas del banco sobre el fixture; `v4 == B+B2+C+E+D` HU a HU; CSV commiteado con las 6 semillas. |
| `ai_service/pipeline/stages/p1_statement.py` | v4: `select_candidate_v4` + `is_noun_complement`/`is_coordinated`/`late_clause_connector`, cola relativa, `objective_coverage`. `_V3_HEADER`/`_V3_WISH_VERB` y v1/v2 sin tocar; la rama v3 se comporta igual (salvo el campo nuevo `objective_coverage`). |
| `ai_service/pipeline/stages/p1_normalize.py` | `P1_FIELD_SUSPECT` junto a `MISSING_BENEFIT`. |
| `ai_service/config.py`, `.env.example` | Default `P1_RULES_VERSION=v4`; rollback `v3`. |
| `tests/test_p1_statement.py`, `tests/test_p1_normalize.py` | Añadidos: una unit por semilla (v4 dispara), versiones sanas (no dispara), v3 intacta en las semillas, advertencia dispara/no dispara, fixture por versión. |
| `tests/test_p1_statement.py:28`, `tests/test_stages_wiring.py:118-131` | **Únicas ediciones de tests existentes** (inevitables con D-2, mismo precedente que F10-01 en `401b67f`): el conjunto de versiones soportadas incluye `v4` y el default esperado pasa a `v4` (con `v3`/`v2` como rollback). |

### 11.4 Regresión

```text
$ venv/Scripts/python -m pytest -q
708 passed, 15 deselected in 54.14s
```

(675 antes de F10-03 + 33 nuevos.) No se requiere `-m integration` (nada toca Supabase real).
Fixture en CI: `py scripts/eval_p1_cut.py tests/fixtures/p1_cortes.txt --verdicts
tests/fixtures/p1_cortes_veredictos.csv --rules actual v4` → `actual` 0/6, `v4` 6/6, rotos 0/7.

### 11.5 Revisión y cierre (responsable, 2026-12-08, sesión nueva)

Verificación en vivo en la máquina del revisor, no solo el «Estado de implementación»:

- Suite: `venv/Scripts/python -m pytest -q` → **708 passed, 15 deselected** (13.59 s) — cuadra
  con §11.4.
- Banco re-corrido con los veredictos humanos directos (la corrida cayó a la hoja local
  `datasets/pyunml/auditoria_f10-02_muestra.tsv`, revisadas=43 con_error=6): la tabla §11.1 es
  idéntica fila por fila — v4 arreglados 6/6, rotos 0/37, 12/219 cortes cambiados; US21 5/5 y
  0/20 rotos, US24 1/1 y 0/9, U27 y US28 (held-out de F10-01) 0 cambios. Paulo la reprodujo con
  el CSV commiteado y el revisor con la hoja local: ambos extremos de la evidencia confirmados.
- Advertencia §11.2 reproducida: cobertura<20 precisión 1.00 / sensibilidad 0.50 sobre las 43
  (corte v3); con v4 dispara 2/219.
- Captura: `eval_p1_capture.py --versions v3 v4` → 219/219 en ambos (34+115+40+30).
- Fixture CI: `actual` 0/6 → `v4` 6/6, rotos 0/7 — igual a §11.4.
- Procedencia: sha256 de los 4 docs del corpus cuadra contra
  `docs/calibracion_resultados/bitacora/p1.md`.
- Diff auditado (`git show --stat d66a5aa`): solo archivos de la tabla §5; «No tocar» intacto
  (cabecera de F10-01, v1/v2, contratos, P2–P7, `main.py`, `conftest.py`, `services/`,
  `clients/`); las únicas ediciones a tests existentes son las dos declaradas en §11.3.
- Corrección de la revisión: la frase de §11.1 que afirmaba «missing_benefit igual» era falsa —
  B/B2 dejan 4 HU sin corte explícito y «porque» recupera 3 (US21 `con_benefit` 87→86, missing
  28→29); corregida con el número real. Ninguna decisión D-1…D-4 dependía de esa frase.
- `.env` del revisor: el pin local `P1_RULES_VERSION=v3` (anulaba el default v4 en runtime) lo
  actualizó a `v4` el propio responsable antes del cierre.

Con esto el checklist §9 queda completo y las filas de `fase10.md` §3 y de
`evidencias_fase10.md` pasan a ✅ con commit `d66a5aa`. En la misma revisión cierra F10-02 (su
último criterio se completaba con la advertencia entregada aquí).
