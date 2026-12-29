# Flujo de trabajo: ramas, PRs y CI

Guía única de cómo se trabaja en GenerateCases; aplica a personas y a agentes que
propongan cambios. El objetivo es que cualquier PR se entienda igual de rápido:
un tema por PR, título y cuerpo previsibles, verificación a la vista y `main` verde.

## Reglas de `main`

- `main` es la única rama permanente. El ruleset `proteger-main` exige PR y los
  checks «Validate frontend» y «Validate backend» en verde; bloquea borrar la rama
  y el force-push.
- Los PR los revisa y mergea el responsable desde la web de GitHub, con
  «Squash and merge» (un commit por PR en `main`, con `(#N)` al final del título).
- No se mergea con checks rojos ni con conflictos sin resolver. Un check rojo es
  un bloqueo hasta arreglarlo o justificar por escrito por qué no aplica.
- Nada de secretos en commits, issues o PRs: ver «Seguridad» del README.

## Ramas

Cada tema en su rama corta, creada desde `origin/main` al día:

| Trabajo | Nombre de rama |
|---|---|
| Issue de frontend | `issue_d-XX` (p. ej. `issue_d-21`) |
| Issue de backend | `issue_fN-XX` (p. ej. `issue_f12-02`) |
| Depende de una rama aún sin mergear | apilada sobre esa rama; al mergear la base se rebasa sobre `main` |
| Documentación, README o guía | `docs/<tema>` |
| CI, dependencias o higiene | `ci/<tema>`, `chore/<tema>` |
| Arreglo o mejora puntual | `fix/<tema>`, `feat/<tema>` |
| Análisis sin código | `analisis/<tema>` |

```bash
git fetch origin
git switch -c <rama> origin/main
git branch --unset-upstream        # evita que un git push vaya a main por error
```

Las ramas se borran al mergear: activar «Automatically delete head branches» en
Settings o borrar la rama desde la web del PR. En `origin` quedan decenas de ramas
viejas ya mergeadas que conviene limpiar.

## Autoría de commits

- Cada commit lo firma quien hace el cambio, con la identidad de su rol y no con la del
  dueño de la rama: la implementación la firma quien implementa y los ajustes pedidos en
  revisión los firma quien revisa, aunque se hagan en la misma rama de la PR.
- Si el trabajo es conjunto, el autor es quien dirigió el cambio y los demás constan en
  el mensaje con trailers `Co-authored-by: Nombre <email>` (GitHub los reconoce y los
  conserva en el squash).
- Las herramientas o asistentes de IA no se firman como autores ni coautores: la autoría
  corresponde a la persona (su rol) que decide y responde por el cambio.
- Se usa la identidad configurada en git para el repo (nombre y correo de la cuenta de
  GitHub de quien firma); no se sobreescribe con `git -c user.name=... -c user.email=...`
  usando la identidad de otra persona ni el Gmail personal (GitHub lo bloquea por
  privacidad).
- En el squash, GitHub firma el commit de `main` con el autor de la PR (quien la abrió) y
  conserva los `Co-authored-by` del mensaje; los commits de revisión dentro de la rama
  conservan su autor en la pestaña «Commits» de la PR.
- Si un commit salió con el autor equivocado:
  - Antes del merge: reescribir el autor solo en la rama de la PR (no en `main`) con
    `git rebase` o `git commit --amend --reset-author` y subir con
    `git push --force-with-lease`, avisando en el PR (los checks se relanzan).
  - Después del merge: no reescribir `main`; anotar la corrección en el PR.

## Título del PR

El título del PR es el mensaje del commit que queda en `main` (merge en squash),
por eso sigue Conventional Commits:

`tipo(ámbito): resumen`

- Tipos: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`, `perf`, `build`,
  `style`, `revert`.
- `ámbito` opcional y en minúsculas: `frontend`, `backend`, `deps`, `readme`…
- Resumen en español, en presente y sin punto final; si corresponde, `(#N)` de la
  issue al final (el número de PR lo añade GitHub al mergear).
- Ejemplos del historial: `docs(frontend): d-20, DataTable compartida de columnas y
  acciones configurables`, `ci: dispara las CI en todos los PRs y acota permisos y
  concurrencia`, `chore(deps): migra anthropic a 2.x y adapta el adaptador y sus tests`.

El workflow `PR title` valida el formato; hoy es informativo (no está en el
ruleset) y se puede añadir a los checks obligatorios cuando se decida.

## Cuerpo del PR

Partir de `.github/pull_request_template.md` (lo carga la web al abrir el PR, o
`gh pr create --template .github/pull_request_template.md`):

- **Qué cambia** — resumen breve del cambio y dónde.
- **Por qué** — problema o mejora que lo motiva. Las issues de GitHub son opcionales:
  si existe una y el PR la resuelve, enlázala con `Closes #N` (palabra en inglés;
  `Cierra #N` no la cierra), un `Closes #N` por cada una. Si el trabajo surgió sin
  issue, basta con explicar el motivo aquí y no se escribe ningún `Closes`.
- **Cómo se probó** — comandos y resultado real, no «debería funcionar».
  Backend: `pytest` en `backend/`. Frontend: `npm run lint`, `npm run build`,
  `npm run test`, `npm run test:coverage` y `npm run perf:check` en `frontend/`.
  PRs solo de documentación: indicar qué se revisó (p. ej. `verify_refs.py` de la
  ficha del issue).
- **Notas para la revisión** — decisiones que el revisor debe conocer, archivos
  fuera de lo evidente, deuda declarada y pendientes manuales.

Un PR = un tema. Si abarca dos issues relacionadas, un commit por issue y ambos
`Closes #N`; si los cambios crecen en otra cosa, va en otra rama y otro PR.

Con `gh`:

```bash
gh pr create --base main --head <rama> \
  --title "docs: ..." \
  --template .github/pull_request_template.md
```

## Issues y documentación

- Las fichas de trabajo viven en el repo: frontend en
  `frontend/docs/issues/issue_d-XX_<slug>.md` y backend en
  `backend/docs/prompts_fases/Fase N/issue_fN-XX_<slug>.md`. La cabecera lleva el
  estado (🔲 pendiente, 🟡 implementada sin revisar, ✅ cerrada).
- Las issues de GitHub son opcionales: se abren cuando conviene dejar seguimiento
  (bugs, pedidos), no por cada PR. Si existe una y el PR la resuelve, se cierra con
  `Closes #N` en el cuerpo (o con `gh issue close` si ya se mergeó sin la palabra);
  si no hay issue, no hace falta crearla: el motivo va en «Por qué».
- Un cambio de contrato del backend actualiza `backend/docs/openapi.yaml` en el
  mismo PR: `backend/tests/test_contract.py` valida las respuestas contra ese YAML.
- Etiquetas de PR: `frontend`, `backend`, `documentation`, `github_actions` las
  pone el workflow `PR labels` según las rutas; `dependencies` y las de lenguaje
  (`javascript`, `python`, `github_actions`) las pone Dependabot.

## Automatizaciones

| Workflow / bot | Archivo | Qué hace |
|---|---|---|
| Backend CI/CD | `.github/workflows/backend-ci.yml` | En todo PR a `main`: `pytest` con cobertura y SonarCloud. En push a `main` con cambios en `backend/**`: dispara el deploy de Render. |
| Frontend CI/CD | `.github/workflows/frontend-ci.yml` | En todo PR a `main`: lint, build, presupuesto de rendimiento (`perf:check`), tests con cobertura y SonarCloud. En push a `main` con cambios en `frontend/**`: dispara el deploy de Vercel. |
| PR labels | `.github/workflows/pr-labels.yml` | Aplica `.github/labeler.yml` con `actions/labeler` fijado a un SHA (`v7.0.0`); usa `pull_request_target` para poder etiquetar PRs de Dependabot. En repos públicos ese evento está bloqueado por defecto: lo permite la política de Actions `pr-labels-pull-request-target`, acotada a este archivo y a los actores con escritura y Dependabot. |
| PR title | `.github/workflows/pr-title.yml` | Comprueba `tipo(ámbito): resumen` en el título del PR. |
| Dependabot | `.github/dependabot.yml` | PRs semanales de npm (frontend) y pip (backend) agrupando minor+patch, y mensuales de GitHub Actions. |

Los workflows de CI no llevan `paths:` en `pull_request` a propósito: los checks
obligatorios deben reportarse en todos los PRs; el filtro de rutas está solo en
`push` a `main` para no desplegar de más.

No hay bots externos de revisión (CodeRabbit, Copilot review, etc.) instalados:
los PRs los revisa y mergea el responsable. Instalar uno es una decisión aparte
(es una GitHub App con permisos sobre el repo y puede añadir ruido).

## Dependabot

- Los PRs minor/patch llegan agrupados (`frontend-minor-patch`,
  `backend-minor-patch`) con prefijo `chore(deps)` y etiquetas de Dependabot.
- Las actualizaciones major (p. ej. TypeScript 7, Anthropic 2.x) llegan sueltas y
  suelen necesitar adaptar código: se trabaja en rama propia desde `main`
  citando el PR de Dependabot; si la adaptación es grande se cierra el PR de
  Dependabot y se abre el propio.
- En PRs de Dependabot, Actions no recibe secretos: SonarCloud se omite y los
  checks `Validate frontend` / `Validate backend` sí corren y gatean el merge.

## Merge y ramas apiladas

- Revisar diff y checks verdes; mergear con «Squash and merge» usando el título
  del PR como mensaje; borrar la rama.
- Si la rama queda «behind», actualizarla con `main` (`git merge main` o el botón
  «Update branch» de la web); no hacer force-push.
- Ramas apiladas (p. ej. un issue de frontend sobre uno de backend): primero se
  mergea la base; después se actualiza la rama de arriba contra `main` y se
  revisa que su diff quede solo con lo suyo.

## Pendientes de adopción (decide el responsable)

- Activar «Automatically delete head branches» en Settings → General.
- Opcional: añadir «Validate PR title» a los checks obligatorios del ruleset
  `proteger-main` cuando se compruebe en un par de PRs.
- Opcional: limpiar las ramas remotas viejas ya mergeadas.
