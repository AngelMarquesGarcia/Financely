> **Purpose:** a more detailed history than the commits: what was done, when and how it came about,
> the decisions included. In the long run, a diary for writing the report: it gives the timeline.
>
> - **Never delete this file. Append-only:** new entries are added at the end; existing entries are
>   never modified.
> - **In Spanish**, since the report is (this header is in English, like the other docs).
> - **One entry per unit of work or task**, more or less (ideally one per day of work, which isn't
>   viable). Not one per commit. An entry's date covers what was done since the previous entry.
> - **Anything that took back and forth or decisions is recorded:** how it came about and what was
>   decided, citing its id. The full reasons and alternatives are in `decisions.md` (`DEC-n`). Minor
>   work gets a line or nothing ("fixed a few small issues to reduce the backlog before the next
>   step").
> - Next steps and known issues used to live at the end of this file; since 2026-11-15 they are in
>   `next-steps.md` and `known-issues.md`.
>
> Full definitions: `docs-guide.md`.

# Historial de cambios

## 30/04/2026

**Punto de partida:** template funcional pero con estructura desorganizada (outputs mezclados con fuentes, sin separación de responsabilidades, naming inconsistente).

**Restructuración del proyecto:**

- `common/` renombrado a `shared/`
- Servicios de electron renombrados a kebab-case
- Componentes Angular movidos a `features/`, `ElectronService` a `core/services/`
- Toda la salida de compilación consolidada en `dist/` (antes dispersa en `electron/target/`)
- Handlers IPC extraídos de `main.ts` a `electron/ipc/` con constantes de canal en `channels.ts`

**Bundler:**

- Añadido esbuild como bundler para el main process de Electron
- `tsc` conservado únicamente para type-checking (`noEmit: true`)
- tsconfig de electron limpiado (eliminadas opciones de emisión)

**Testing:**

- Vitest (v3) + `@analogjs/vite-plugin-angular` como test runner del frontend, sustituyendo Karma/Jasmine
- Jest + `ts-jest` configurado como test runner del backend (Electron)
- Playwright instalado para tests E2E (scripts en raíz, tests pendientes)
- Tests de Angular ubicados según el patrón de co-localización (`.spec.ts` junto al fuente, convención Angular)
- Fixture compartida de test en `src/testing/mock-electron.service.ts`
- Tests de electron en la carpeta /electron/**tests**, vacía por ahora (tests pendientes).

**Calidad de código:**

- Prettier configurado en raíz (`.prettierrc`, `.prettierignore`), con scripts `format` y `format:check`
- ESLint con flat config (`eslint.config.mjs`): cubre Angular (TS + HTML), Electron y shared con reglas recomendadas de `typescript-eslint` y `angular-eslint`, integrado con Prettier via `eslint-config-prettier`

---

## 01/05/2026

**Calidad de código:**

- Corregidas las violaciones de ESLint existentes; las no corregibles suprimidas puntualmente con `eslint-disable`
- Corregidos naming y tipado en `shared/`: interfaces renombradas a PascalCase (`Api`, `Ops`, `Sents`), parámetro `op` tipado como `Operator` en lugar de `string`
- Corregidas configuraciones de debug de VSCode: rutas a los binarios de Electron actualizadas a `dist/main/main.js` (antes apuntaban a la ruta antigua `electron/target/electron/`)

**Testing:**

- Escritos los primeros tests de Electron con Jest: `electron/__tests__/services/api.service.test.ts` (básico, sin mocks) y `electron/__tests__/services/operations.service.test.ts` (con mock de `DatabaseService` vía `jest.mock()`)
- Escritos tests E2E con Playwright: `e2e/tests/smoke.spec.ts` (verifica título, `app-root`, y navegación principal) y `e2e/tests/basic-interaction.spec.ts` (navega a las features)
- Confirmado el correcto funcionamiento de Jest y Playwright; corregidos errores de configuración detectados durante la puesta en marcha

**CI/CD:**

- Implementados tres workflows de GitHub Actions:
  - `on_commit_lint_test_update_patch.yml` — tests unitarios (Angular + Electron) en cada push a ramas no-main
  - `on_pr_e2e_update_minor.yml` — E2E + ESLint + bump minor en cada PR a main
  - `on_push_main_from_feature_build.yml` — compilación, empaquetado Windows (electron-builder) y publicación de GitHub Release en cada push a main
- Implementado pre-commit hook con Husky: ejecuta tests unitarios y hace bump de patch en cada commit local; el bump queda incluido en el propio commit, sin commits extra de "chore: bump version"

**Documentación:**

- Redactado `README.md` con estructura del proyecto, stack tecnológico, testing, QA, workflows, scripts, debugging e IPC

---

## 02/05/2026

**CI/CD:**

- Verificando el correcto funcionamiento de los workflows se ha encontrado un problema: al hacer `npm ci --prefix angular` los workflows fallan porque se ejecutan en una máquina Linux. El error lo causa Vitest, que tiene dependencias de plataforma distintas en Linux y en Windows (`@rollup/rollup-linux-x64-gnu` y sus transitivas `@emnapi/core`, `@emnapi/runtime`), y no hay manera de incluirlas todas en el lock file generando desde Windows. El error se ha resuelto usando `npm install` en lugar de `npm ci` en ese paso en los tres workflows, aunque esto elimina la verificación estricta de consistencia del lock file que ofrecía `npm ci`.
- Tras la corrección, confirmado el correcto funcionamiento de los tres workflows en el repositorio remoto.

**Base de datos:**

- Añadida lógica de migraciones en `DatabaseService`: `createTables()` renombrado a `migrate()`, que ahora lee la versión actual del schema desde la tabla `meta` y aplica únicamente los bloques de migración pendientes. La estructura queda lista para incorporar migraciones futuras sin tocar el código existente.

---

## 14/05/2026

**Auditoría general:**

- Realizada una auditoría comprensiva del proyecto cubriendo: errores, malas prácticas, código muerto, inconsistencias, redundancia y huecos funcionales respecto al plan de desarrollo del vault. Hallazgos clasificados por severidad (Critical/High/Medium/Low).
- Plan de actuación detallado en [`reflective-dancing-fiddle.md`](C:/Users/burak/.claude/plans/reflective-dancing-fiddle.md). Se ejecutarán primero **Phase 5** (limpieza ligera) y **Phase 1** (correctness crítica: cascadas, defaults, dinero en céntimos, conversión de fechas en el repositorio); a continuación **Phase 2** (UX de confirmación/error/loading, lifecycle de subscripciones, validadores backend).
- Hallazgos diferidos y recomendaciones fuera de alcance se han añadido a la sección "Pasos siguientes" arriba.

**Phase 5 (limpieza ligera) — completada:**

- Eliminado `e2e/tests/basic-interaction.spec.ts` (referenciaba features ya borradas).
- Eliminados tests obsoletos en `electron/__tests__/` (`database.service.test.ts`, `category.repository.test.ts`, `movement.repository.test.ts`, `category.service.test.ts`, `movement.service.test.ts`) que aún hacían referencia al esquema antiguo (`quantity` sin sufijo, `Movement` sin `name`, etc.). Habrá que reescribirlos en una iteración posterior.
- Añadida la flag `passWithNoTests: true` a [`electron/jest.config.js`](electron/jest.config.js) para que la suite Jest no rompa CI hasta que se reescriban los tests.

**Phase 1 (correctness crítica) — completada salvo los lock-in tests:**

- **Schema** ([electron/repository/schema.ts](electron/repository/schema.ts)):
  - Renombrada la columna `quantity` → `quantity_cents` en `movements`.
  - Añadida columna `is_default` a `categories`.
  - Cambiado `envelopes.account_id` a `ON DELETE CASCADE` (antes `SET NULL`).
  - Añadido `ON DELETE CASCADE` a `movements.envelope_id`.
  - El borrado de cuenta arrastra ahora envelopes → movements → movement_tags por cascada FK.
- **Migración** ([electron/repository/database.service.ts](electron/repository/database.service.ts)):
  - Añadidos tres índices únicos parciales que garantizan a nivel de DB la unicidad de `is_default = 1`: `uq_account_default` (global), `uq_envelope_default` (por cuenta), `uq_category_default` (global).
  - Seed: la categoría `Salary` se marca como default en `initDatabase()` para que `reassign-on-delete` funcione out-of-the-box.
  - Valores de seed de movimientos multiplicados por 100 para reflejar céntimos reales (€2200 → 220000).
- **Política de borrado** (implementada en los servicios):
  - `deleteAccount` ([electron/services/account.service.ts](electron/services/account.service.ts)): rechaza si `isDefault`; el resto cascada por FK.
  - `deleteEnvelope` ([electron/services/envelope.service.ts](electron/services/envelope.service.ts)): rechaza si `isDefault`; si no, reasigna sus movimientos al envelope por defecto de la misma cuenta y luego elimina, todo en una transacción.
  - `deleteCategory` ([electron/services/category.service.ts](electron/services/category.service.ts)): rechaza si `isDefault` o si no hay default global definido; si no, reasigna sus movimientos a la categoría por defecto y luego elimina, transaccional.
- **Auto-creación del envelope por defecto al crear cuenta**: `createAccount` ahora envuelve en `db.transaction` la inserción de la cuenta, la creación del envelope homónimo, y la llamada a `setDefaultEnvelope` para marcarlo.
- **`setDefault*` methods**:
  - Añadidos `setDefaultAccount`, `setDefaultEnvelope`, `setDefaultCategory` en sus respectivos repositorios y servicios, todos en transacción para limpiar el default anterior antes de marcar el nuevo (compatibilidad con el índice único parcial).
  - Expuestos vía IPC: nuevos canales `ACCOUNT_SET_DEFAULT`, `ENVELOPE_SET_DEFAULT`, `CATEGORY_SET_DEFAULT` en [electron/ipc/channels.ts](electron/ipc/channels.ts); handlers actualizados; expuestos vía `preload.ts`; añadidos en interfaces compartidas y en `ElectronService`.
  - UI: botón "Set default" + chip badge "default" en las tres listas (accounts, envelopes, categories), wireado a sus contenedores.
- **Money en céntimos**:
  - Movement.quantity → `Movement.quantityCents` en [shared/types.ts](shared/types.ts).
  - Repositorio actualizado para usar `quantity_cents` en todas las queries.
  - Nuevo pipe `MoneyPipe` en [angular/src/app/shared/pipes/money.pipe.ts](angular/src/app/shared/pipes/money.pipe.ts).
  - Nuevas utilidades genéricas en [angular/src/app/shared/utils.ts](angular/src/app/shared/utils.ts): `parseMoney(input)` y `formatCents(cents)`.
  - Formulario de movimiento: el campo amount es ahora un texto decimal (`"22.50"`), se parsea a céntimos al guardar y se formatea al cargar.
  - Lista de movimientos: muestra el importe con el pipe (`22.50 €`). El filtro min/max acepta decimales y los convierte a céntimos.
- **Date en el repositorio**: `Movement.date` permanece `Date` en TypeScript; la conversión Date ↔ ISO `YYYY-MM-DD` se hace en el repositorio (`dateToISO` y `isoToDate`, con manejo timezone-stable usando componentes locales). Eliminado el cast `as any` del formulario.
- **Validadores backend** en [electron/services/movement.service.ts](electron/services/movement.service.ts): rechaza `quantityCents` no-entero o negativo, fechas inválidas, ids no positivos.

**Phase 2 (UX correctness & integrity) — completada:**

- **Notification substrate** ([angular/src/app/core/services/notification.service.ts](angular/src/app/core/services/notification.service.ts) y [shared/components/toast-host/](angular/src/app/shared/components/toast-host/)): servicio basado en signals con cola de toasts, host renderizado una sola vez en `app.component.html`, auto-dismiss tras 5s, variantes `success` / `error` / `info`.
- **Confirm substrate** ([angular/src/app/core/services/confirm.service.ts](angular/src/app/core/services/confirm.service.ts) y [shared/components/confirm-dialog/](angular/src/app/shared/components/confirm-dialog/)): modal con overlay, soporte ESC para cancelar, variantes `danger` para acciones destructivas, API `confirm({ title, message, danger?, confirmLabel? }): Observable<boolean>`.
- **Confirms en todos los borrados**: accounts, envelopes, categories, movements, tags. Mensajes específicos por entidad explicando la consecuencia (cascada, reasignación, etc.). Se sustituye el `confirm()` nativo del navegador en [movement-form.component.ts](angular/src/app/features/movements/movement-form/movement-form.component.ts) (creación de categoría desconocida) por el servicio compartido.
- **Manejo de errores**: cada `.subscribe(...)` en contenedores y formularios añade `error: (e) => notify.error(e.message)`. Los errores del backend (validadores de Phase 1, FK violations, mensajes de "default no se puede borrar") ahora se ven como toasts en lugar de fallar en silencio.
- **Subscription lifecycle**: `inject(DestroyRef)` + `.pipe(takeUntilDestroyed(this.destroyRef))` en todos los contenedores (`accounts.component.ts`, `envelopes.component.ts`, `categories.component.ts`, `movements.component.ts`, `tags.component.ts`, `tags-list.component.ts`) y en `movement-form.component.ts` para evitar fugas de memoria al navegar entre páginas.
- **Loading states**: diferido — la API queda lista (los servicios reportan éxito/error) pero no se ha añadido la señal `loading` ni el bind a `[disabled]`. No es bloqueante para la corrección.

**Lock-in tests — escritos y pasando:**

- [electron/**tests**/services/category.service.test.ts](electron/__tests__/services/category.service.test.ts): valida que `deleteCategory` (a) rechaza si no hay default, (b) rechaza si el target es default, (c) reasigna movimientos al default y elimina; y que `setDefaultCategory` limpia el default previo respetando el índice único parcial.
- [electron/**tests**/services/envelope.service.test.ts](electron/__tests__/services/envelope.service.test.ts): valida que `deleteEnvelope` rechaza el default, reasigna movimientos al default de la cuenta y elimina; que `setDefaultEnvelope` mantiene la unicidad por cuenta; que `createAccount` crea automáticamente el envelope por defecto.
- Ambos tests son **integration tests** (real `better-sqlite3` con `:memory:`-equivalente en tmpdir, `migrate()` entre tests) — `jest.unmock('better-sqlite3')` localmente para evitar el mock global de `jest.setup.ts`.
- Resultado: **8/8 tests pasan**.

**Verificación final:** `npm run compile` (Angular + Electron) limpio. `npm --prefix electron test` ejecuta los 8 lock-in tests en verde. No se ha hecho smoke-test manual de la app por límite de tokens.

---

## 18/05/2026

**Deferred-audit cleanup (Sections 1–4):**

- **Documentación actualizada**: árboles de archivos de `angular/`, `electron/` y `shared/`, flujo IPC y bloque de testing en `CLAUDE.md` y `README.md` corregidos para reflejar la estructura real (eliminadas referencias a `operations/`, `sentences/`, `api.handler`, `api.service`, `ops`, `sents`).
- **Ruta por defecto**: añadidos `{ path: '', redirectTo: 'movements', pathMatch: 'full' }` y `{ path: '**', redirectTo: 'movements' }` en `app.routes.ts`. Navegar a `/` o a una ruta desconocida redirige ahora a Movements.
- **Columna Envelope en movimientos**: añadida columna "Envelope" al listado de movimientos mostrando el nombre del envelope (el `@Input() envelopes` ya llegaba al componente pero no se usaba en la tabla).
- **Página de Settings**: nuevo `SettingsComponent` en `features/settings/` con ruta `/settings` y enlace en la barra de navegación. Contiene los controles de fecha por defecto antes ocultos en el modal "Date Settings" de Movements. El componente `date-settings` y toda la lógica de settings se han eliminado de `MovementsComponent`. `MovementFormComponent` carga ahora sus propios settings en `ngOnInit` y el gear icon navega a `/settings`.

**Deferred-audit cleanup (Sections 5–8):**

- **Códigos de error backend** ([shared/error-codes.ts](shared/error-codes.ts)): `AppErrorCode` const + `AppError extends Error` (message === code para supervivencia en IPC). Todos los `throw new Error('...')` de los seis servicios backend y el repositorio de envelopes reemplazados por `throw new AppError(AppErrorCode.X)`. Wrapper `ipcHandle()` en [electron/ipc/ipc-utils.ts](electron/ipc/ipc-utils.ts) normaliza errores nativos de SQLite a `CONSTRAINT_VIOLATION` y el resto a `UNKNOWN`. Frontend: `ErrorTextService` en [angular/src/app/core/services/error-text.service.ts](angular/src/app/core/services/error-text.service.ts) resuelve cada código a texto en inglés — seam para i18n. Todos los `notify.error(e.message)` reemplazados por `notify.error(this.errorText.resolve(e.message))`.
- **Diseño tokens + SCSS global** ([angular/src/styles.scss](angular/src/styles.scss)): bloque `:root` con variables CSS de color, espaciado, radius, sombras y z-index. Clases globales `.card`, `.form` (con subclases), `.btn` (todas las variantes), `.table-wrapper` (scope de `table/th/td/tr`), `.empty`, `.actions`, `.default-badge`. Bloques duplicados eliminados de los 5 feature SCSS y de `confirm-dialog.component.scss`. `<div class="table-wrapper">` añadido en los templates que tenían `<table>` desnuda.
- **Componentes compartidos** (`angular/src/app/shared/components/`): `EmptyStateComponent` (reemplaza los cinco `<p class="empty">` en listas), `ModalComponent` (overlay + ESC + backdrop, adoptado en el edit-modal de Movements), `ButtonComponent` (wrapper de `.btn` con `variant`/`type`/`disabled`).
- **Cobertura de tests**: backend Jest — 38 tests en 6 suites: `movement.service.test.ts` (validación + CRUD + filtros), `account.service.test.ts` (auto-envelope, ACCOUNT_DELETE_DEFAULT, cascada), `tag.service.test.ts` (CRUD, idempotencia, junction), `settings.service.test.ts` (defaults, merge parcial, sobrescritura) + los 2 lock-in tests previos actualizados a `AppErrorCode`. Frontend Vitest — 46 tests en 9 suites: `money.pipe.spec.ts`, `utils.spec.ts`, `error-text.service.spec.ts`, `empty-state.component.spec.ts`, `button.component.spec.ts`, `modal.component.spec.ts`, `movements-list.component.spec.ts` (columna Envelope, signedCents, contrastColor), `electron.service.spec.ts`, `app.component.spec.ts`. E2E Playwright: `smoke.spec.ts` (título corregido a "Financely"), `smoke-crud.spec.ts` (redirect `/`→`/movements`, Settings en navbar, crear categoría + movimiento + verificar columna Envelope).

**Verificación:** `npm run compile` limpio. `npm --prefix electron test` → **38/38 verde**. `npm --prefix angular run test:run` → **46/46 verde**.

---

## 18/05/2026 (continuación)

**Auditoría de implementación y correcciones:**

- Detectados y corregidos cuatro gaps respecto al plan: `ModalComponent` sin `@Input() title`, header ni slot `[modalFooter]`; `EmptyStateComponent` sin `@Input() icon?`; `README.md` sin `empty-state/`, `modal/`, `button/` ni `error-codes.ts` en los árboles de archivos; `SettingsComponent` sin spec. Todos corregidos. Tests ampliados: `empty-state.component.spec.ts` → 4 tests (icono); `modal.component.spec.ts` → 10 tests (title, close button, footer slot); `settings.component.spec.ts` añadido (4 tests).

**Gear icon → modal de settings en MovementForm:**

- El icono de engranaje en el formulario de nuevo movimiento antes navegaba a `/settings` via `routerLink`. Ahora abre `SettingsComponent` en un modal sin cambiar la ruta. Al cerrar, el formulario recarga los settings para actualizar la fecha por defecto inmediatamente. El icono se oculta en modo edición (no aplica).

**Infraestructura de modales con Angular CDK (`@angular/cdk` ya presente en el proyecto):**

- **`DialogRef<R>`** ([angular/src/app/core/services/dialog-ref.ts](angular/src/app/core/services/dialog-ref.ts)): wrapper sobre `OverlayRef`; gestiona cierre por ESC y click en backdrop; expone `close(result?)` y `afterClosed(): Observable<R>`.
- **`DIALOG_DATA`** ([angular/src/app/core/services/dialog.tokens.ts](angular/src/app/core/services/dialog.tokens.ts)): `InjectionToken` para pasar datos al componente abierto.
- **`DialogService`** ([angular/src/app/core/services/dialog.service.ts](angular/src/app/core/services/dialog.service.ts)): `open<T, D, R>(component, config)` crea un `OverlayRef` con backdrop (`dialog-backdrop`), `BlockScrollStrategy`, posición centrada, e inyecta `DialogRef` y `DIALOG_DATA` en un injector hijo antes de adjuntar un `ComponentPortal`.
- **`ConfirmService`** migrado ([angular/src/app/core/services/confirm.service.ts](angular/src/app/core/services/confirm.service.ts)): reemplaza el patrón signal+Subject+host estático por `dialog.open(ConfirmDialogComponent, { data: request }).afterClosed()`. El signal `active` y el método `resolve()` eliminados.
- **`ConfirmDialogComponent`** simplificado ([angular/src/app/shared/components/confirm-dialog/](angular/src/app/shared/components/confirm-dialog/)): inyecta `DIALOG_DATA` y `DialogRef`; ya no necesita `ConfirmService` ni `@HostListener`; el template pierde el wrapper `@if` y el div de overlay (CDK los gestiona); el SCSS pierde todo el posicionamiento manual y usa tokens de diseño.
- **`app.component`**: eliminado `<app-confirm-dialog />` (CDK monta el componente dinámicamente en `cdk-overlay-container`).
- **`ModalComponent`** mejorado: añadidos `BlockScrollStrategy` (bloquea scroll de fondo mientras está abierto) y `cdkTrapFocus cdkTrapFocusAutoCapture` en el panel (el foco queda atrapado dentro del modal).
- **Estilos globales** ([angular/src/styles.scss](angular/src/styles.scss)): `.cdk-overlay-container { z-index: var(--z-modal) }` para respetar los tokens de z-index; `.cdk-overlay-backdrop.dialog-backdrop` con animación `overlay-in`.
- **`SettingsComponent`** dialog-aware ([angular/src/app/features/settings/settings.component.ts](angular/src/app/features/settings/settings.component.ts)): inyecta `DialogRef` con `{ optional: true }`; si está en contexto de diálogo, omite el wrapper `.settings-page` y muestra un botón de cierre en el header de la card.

**Verificación:** `npm run compile` limpio. `npm --prefix angular run test:run` → **56/56 verde**.

---

## 19/05/2026

**Componentes compartidos: ChipComponent y PopoverComponent:**

- **`ChipComponent`** ([angular/src/app/shared/components/chip/](angular/src/app/shared/components/chip/)): unifica los patrones `.tag-chip` (tag-picker) y `.cat-chip` (envelope-form). `@Input() variant: 'default'|'removable'|'action'`; `@Input() color?`, `emoji?`, `icon?` (FA `IconDefinition`). La variante `removable` muestra un overlay rojo semitransparente con icono de papelera al hacer hover; la variante `action` usa borde punteado. El host usa `display: inline-flex` para participar correctamente en contenedores flex.
- **`PopoverComponent`** ([angular/src/app/shared/components/popover/](angular/src/app/shared/components/popover/)): unifica el patrón backdrop-fijo + panel-absoluto. `@Input() open`, `align: 'left'|'right'`, `width` (px), `showArrow`. El contenido del trigger se proyecta via `<ng-content select="[popoverTrigger]">`; el cuerpo del panel via `<ng-content>`. El host tiene `position: relative; display: inline-flex` para servir de ancla al posicionamiento absoluto. Reemplaza `.tag-popover*`, `.cat-popover*` y `.filter-backdrop`/`.filter-panel` (posicionamiento) en los tres sitios de uso.
- **Estilos globales**: añadidos `.popover-option`, `.popover-empty` y `.color-dot` en `styles.scss` — aplicables a contenido proyectado dentro del panel (no encapsulado por el componente).
- **Callers refactorizados**: `tag-picker.component.*`, `envelope-form.component.*` y `movements-list.component.*` usan ahora `<app-chip>` y/o `<app-popover>`. SCSS de los tres reducido: eliminados los bloques duplicados de chip/popover/backdrop.

---

## 26/05/2026

Sesión de revisión integral + ejecución de un plan de saneamiento y nuevas extracciones de componentes. El detalle del plan original vive en [`review-the-whole-project-sprightly-map.md`](C:/Users/burak/.claude/plans/review-the-whole-project-sprightly-map.md).

### Cambios confirmados (realizados esta sesión)

**Pass 1 — Higiene:**

- Eliminado el archivo de notas suelto `sortable-lists-info.md` de la raíz.
- Extraídas `DEFAULT_COLOR_ORDER` y `DEFAULT_CATEGORY_ICONS` a [angular/src/app/core/defaults.ts](angular/src/app/core/defaults.ts); `SettingsComponent` y `CategoryFormComponent` consumen ahora la misma fuente.
- `contrastColor()` movido a [angular/src/app/shared/utils.ts](angular/src/app/shared/utils.ts) (junto a `parseMoney` y `formatCents`); las dos copias duplicadas en `category-form` y `movements-list` reemplazadas.
- [angular/src/app/features/movements/movements-list/movements-list.component.scss](angular/src/app/features/movements/movements-list/movements-list.component.scss): todos los hex literales reemplazados por design tokens. Añadidos tokens semánticos en [angular/src/styles.scss](angular/src/styles.scss): `--c-income-bg/-bg-hover/-text`, `--c-expense-bg/-bg-hover/-text`, `--c-primary-bg-soft/-bg-soft-hover/-border-soft`.
- [angular/src/app/shared/components/chip/chip.component.ts](angular/src/app/shared/components/chip/chip.component.ts): inline `host: { style }` movido a `:host { display: inline-flex }` en el SCSS.

**Pass 2 — IPC tipado:**

- Nuevo [angular/src/app/types/global.d.ts](angular/src/app/types/global.d.ts) que aumenta `Window` con las seis interfaces (`Movements`, `Categories`, …) importadas de `@shared/interfaces`.
- Eliminado el bloque `eslint-disable @typescript-eslint/no-explicit-any` y los casts `(window as any)` de [angular/src/app/core/services/electron.service.ts](angular/src/app/core/services/electron.service.ts).

**Pass 3 — Subscriptions y ciclo de vida:**

- [angular/src/app/core/services/dialog-ref.ts](angular/src/app/core/services/dialog-ref.ts): las subscriptions a `backdropClick()` y `keydownEvents()` ahora se pipean con `takeUntil(_afterClosed)` (cerraban implícitamente al `dispose()`, pero ahora se tearen down explícitamente).
- `takeUntilDestroyed(destroyRef)` añadido uniformemente en `account-form`, `envelope-form`, `tag-form` y `category-form` (subscriptions de save y getSettings).

**Pass 4 — Performance y bulk IPCs:**

- Nuevos endpoints IPC (canal + interface + repository + service + handler + preload + ElectronService):
  - `Tags.getForMovements(ids: number[]): Promise<Record<number, Tag[]>>` — fetch de tags en una sola query con `IN (?, ?, …)` y agrupación por movement_id. Elimina el N+1 que tenía `MovementsComponent`.
  - `Movements.deleteMany(ids: number[]): Promise<number>` — borrado bulk en una sola transacción SQLite.
  - `Movements.suggestNames(prefix: string, limit?: number): Promise<string[]>` — sugerencias `DISTINCT … LIKE` para el autocomplete del nombre.
  - `Accounts.getStats(): Promise<AccountStats>` — agregado SUM/COUNT en una sola query.
- Nuevo tipo `AccountStats` en [shared/types.ts](shared/types.ts) (`totalIncomeCents`, `totalExpenseCents`, `balanceCents`, `envelopeCount`).
- Nuevo `AppErrorCode.MOVEMENT_ID_INVALID` en [shared/error-codes.ts](shared/error-codes.ts).
- [angular/src/app/features/movements/movements.component.ts](angular/src/app/features/movements/movements.component.ts): tres `.subscribe()` independientes consolidados en un `forkJoin({categories, envelopes, tags})`; el fetch de tags por movimiento sustituido por el endpoint bulk.

**Pass 5 — Helper de errores:**

- Nuevo [angular/src/app/core/services/error-reporter.service.ts](angular/src/app/core/services/error-reporter.service.ts) con un operador `.toast()` (catch + `ErrorTextService.resolve` + `NotificationService.error` + `EMPTY`). Los cinco containers (`accounts`, `categories`, `envelopes`, `tags`, `movements`) migrados: cada `subscribe({ error: ... })` reemplazado por `.pipe(this.errors.toast())`.

**Pass 6 — Extracción de `MovementsFilterComponent` + bulk delete (§3 #3 del plan):**

- Nuevo [angular/src/app/features/movements/movements-filter/movements-filter.component.{ts,html,scss}](angular/src/app/features/movements/movements-filter/movements-filter.component.ts): dueño de todo el estado de filtro y de la SCSS del panel (que vivía dentro de `movements-list`). Output `(filterChanged)`.
- Selector de categoría en el filtro migrado de match-por-nombre (`<input list>`) a select por id (`<select [ngValue]>`).
- [angular/src/app/features/movements/movements-list/movements-list.component.ts](angular/src/app/features/movements/movements-list/movements-list.component.ts): columna `ID` reemplazada por columna de **checkbox**. Checkbox de header con estado indeterminate. Botón "Delete selected (N)" en el header cuando hay selección. Output `(bulkDeleteRequested)` cableado al servicio bulk en el container.

**Pass 7 — Documentación de los dos abstractions de modal:**

- Comentarios de cabecera añadidos a [angular/src/app/shared/components/modal/modal.component.ts](angular/src/app/shared/components/modal/modal.component.ts) (declarativo, para componentes "ventana") y [angular/src/app/core/services/dialog.service.ts](angular/src/app/core/services/dialog.service.ts) (imperativo, para confirms/alerts/dialogs cortos) explicando cuándo usar cada uno. Decisión de consolidar diferida hasta tener más datos de uso.

**Pass 8 — Nuevos componentes compartidos:**

- [angular/src/app/shared/components/amount-input/](angular/src/app/shared/components/amount-input/) — input de dinero. Texto decimal ↔ céntimos enteros, reformatea en blur. Adoptado en `MovementFormComponent` (campo amount) y en `MovementsFilterComponent` (min/max).
- [angular/src/app/shared/components/entity-select/](angular/src/app/shared/components/entity-select/) — picker multi-select genérico con chips + popover. Inputs: `items`, `selectedIds`, `labelFn`, `colorFn?`, `emojiFn?`, `availableFilter?`. Adoptado en `EnvelopeFormComponent` (picker de categorías); `TagPickerComponent` refactorizado para envolverlo y mantener el flujo de "crear nuevo tag".
- [angular/src/app/shared/components/stat-card/](angular/src/app/shared/components/stat-card/) — tile pequeño: title + valor grande + sublabel/icon opcionales. Tonos `neutral` / `positive` / `negative`. Aplicado en la página de Accounts como tira de cuatro tarjetas (total income, total expense, current balance, envelope count). Clase global `.stats-strip` añadida en `styles.scss` para el layout horizontal.
- [angular/src/app/shared/components/form-field/](angular/src/app/shared/components/form-field/) — wrapper de campo de formulario: label + slot proyectado + mensaje de error opcional. Inputs: `label`, `forId?`, `error?`, `optional?`, `full?`. Adoptado en `AccountFormComponent` como demostración; el resto de formularios puede adoptarlo incrementalmente.
- [angular/src/app/shared/components/autocomplete-input/](angular/src/app/shared/components/autocomplete-input/) — input con dropdown asíncrono de sugerencias. Inputs: `value`, `suggestFn`, `minLength`, `maxSuggestions`, `debounceMs`. Navegación con ↑/↓, Enter para aceptar, Esc para cerrar, dismiss en click fuera. Adoptado en el campo "Name" del `MovementFormComponent` (suggestions vía `suggestMovementNames`).
- [angular/src/app/shared/components/quick-create-movement-button/](angular/src/app/shared/components/quick-create-movement-button/) — botón que abre `MovementFormComponent` en un diálogo (vía `DialogService`). Configurable con `label`, `buttonClass`, `icon`. Emite `(created)` al cerrar. `MovementFormComponent` se hizo dialog-aware (inyecta `DialogRef` opcional y se cierra solo en save/cancel cuando opera dentro de un dialog).
- Botón quick-create añadido a [angular/src/app/shared/components/navbar/](angular/src/app/shared/components/navbar/) y al empty-state de `MovementsListComponent`.
- **Diferidos** (sin sitio claro de adopción hoy): `PageHeaderComponent` (las páginas no tienen `h1`), `DataTableComponent` (los listados pueden cambiar todavía), `FilterPanelComponent` (un único consumidor).

**§3 #4 — Empty-state CTAs:**

- [angular/src/app/shared/components/empty-state/](angular/src/app/shared/components/empty-state/) ahora proyecta `<ng-content>` para CTAs.
- Los cinco listados de entidades (`accounts-list`, `categories-list`, `envelopes-list`, `tags-list`, `movements-list`) reciben un icono emoji y un mensaje más útil. El empty state de `movements-list` incluye el botón quick-create.

**Pass 9 — Tests estructurales:**

- Nuevos specs: [dialog-ref.spec.ts](angular/src/app/core/services/dialog-ref.spec.ts), [error-reporter.service.spec.ts](angular/src/app/core/services/error-reporter.service.spec.ts), [amount-input.component.spec.ts](angular/src/app/shared/components/amount-input/amount-input.component.spec.ts), [stat-card.component.spec.ts](angular/src/app/shared/components/stat-card/stat-card.component.spec.ts), [form-field.component.spec.ts](angular/src/app/shared/components/form-field/form-field.component.spec.ts).
- Backend extendido: `getAccountStats`, `deleteManyMovements`, `suggestMovementNames`, `getTagsForMovements`.

**Verificación:** `npm run compile` (Angular + Electron) limpio. Vitest **72/72** verde. Jest **46/46** verde. `npm run lint` reporta errores **preexistentes** en `confirm-dialog`, `modal` y `mock-electron` que no se tocaron en esta sesión. No se hizo smoke-test manual de la app por límite de tokens; queda pendiente del usuario.

### Otros cambios realizados desde la última entrada

- [angular/src/app/shared/components/color-swatches/](angular/src/app/shared/components/color-swatches/) — picker de paleta de colores con reorder/add/delete. Usado por `SettingsComponent` y `CategoryFormComponent`.
- [angular/src/app/shared/components/icon-picker/](angular/src/app/shared/components/icon-picker/) — picker de emoji con reorder/add/delete. Usado por `SettingsComponent` y `CategoryFormComponent`.
- [angular/src/app/shared/directives/sortable.directive.ts](angular/src/app/shared/directives/sortable.directive.ts) — wrapper Angular sobre SortableJS para drag-and-drop. El antiguo `sortable-lists-info.md` (eliminado en esta sesión) era el spec para esta migración. Usado por los dos pickers de arriba.
- [angular/src/app/features/movements/movement-list-compact/](angular/src/app/features/movements/movement-list-compact/) — variante compacta del listado de movimientos, renderizada en `MovementsComponent` bajo "Compact view".
- [angular/src/app/features/movements/movement-detail-dialog/](angular/src/app/features/movements/movement-detail-dialog/) — diálogo de detalle de movimiento. No verificado de dónde se abre.
- Dependencia `sortablejs` (+ `@types/sortablejs`) añadida al `package.json` de angular (consecuencia de `SortableDirective`).
- Iconos FontAwesome (`@fortawesome/angular-fontawesome`, `@fortawesome/free-solid-svg-icons`) — usados ampliamente; añadidos en algún punto previo a esta sesión.

---

## En progreso (junio 2026)

### PeriodSummary — implementación inicial

Primer paso del dashboard de resumen mensual. Los tipos están definidos; la lógica del servicio está siendo escrita manualmente por el usuario.

**Archivos nuevos:**

- [electron/constants.ts](electron/constants.ts): centraliza los nombres de tabla en un objeto `tables` (antes estaban inline en cada repositorio).
- [shared/types.ts](shared/types.ts): añadidos `Period` (accountId + envelopeId + year + month), `BasicSummary` (cash flow, totales, medias, count de movimientos), y `PeriodSummary` (snapshot mensual completo: campos de BasicSummary + endingBalanceCents, availableBudgetCents, notes, isDirty).
- [electron/repository/period-summary-repository.service.ts](electron/repository/period-summary-repository.service.ts): CRUD + `getByPeriod`.
- [electron/services/period-summary.service.ts](electron/services/period-summary.service.ts): creación, recalculación y propagación del flag `isDirty` a lo largo de la cadena de periodos.
- [electron/ipc/period-summaries.handler.ts](electron/ipc/period-summaries.handler.ts): handlers IPC (pendiente de registrar en `main.ts` y exponer en `preload.ts`).
- `angular/src/app/features/month-overview/`: componente de vista mensual.
- `angular/src/app/shared/components/period-summary-card/`: tarjeta de visualización de un PeriodSummary.
- `angular/src/testing/sample-summaries.ts`: fixtures de test.

**Diseño del ending balance:** los PeriodSummaries forman una cadena mensual por (account, envelope). `ending_balance(P) = ending_balance(P-1) + cashFlow(P)`. El primer periodo se ancla en `startingBalance` de la cuenta o del envelope. Ediciones en periodos pasados marcan `isDirty = true` en ese periodo y en todos los posteriores; el getter recalcula lazily desde el periodo dirtied más antiguo hacia adelante.

### Cambios próximos planificados (implementados)

- (implementado) **Eliminar `id` de `PeriodSummary`**: usar los cuatro campos de `Period` (accountId, envelopeId, year, month) como clave primaria compuesta en lugar de un `id` autoincremental. Requiere:
  - Cambiar el `UPDATE` y `DELETE` del repositorio para usar `Period` en lugar de `id`.
  - Añadir dos índices `UNIQUE` parciales en el schema: uno para filas con `envelope_id IS NOT NULL` y otro `WHERE envelope_id IS NULL` para filas de nivel de cuenta (SQLite trata los `NULL` como distintos en constraints `UNIQUE` normales, por lo que se necesita el mismo patrón de índice parcial que ya usan los defaults de `is_default`).
  - Eliminar el campo `id` de la interfaz `PeriodSummary` en `shared/types.ts` y actualizar todos los callers.

- (implementado) **Cambio de `type` a `class`**: reemplazar los tipos planos de `shared/types.ts` por clases TypeScript con métodos de dominio (e.g. `Period.previous()`, `Period.next()`). TypeScript no impone un archivo por clase — múltiples clases pueden exportarse desde un mismo `.ts`. La transición requerirá actualizar las deserializaciones en los repositorios (ya que `better-sqlite3` devuelve plain objects que habrá que mapear a instancias de clase).

---

## junio 2026 (continuación)

### Completado de la capa PeriodSummary; incorporación de `startingBalance` y `accountId`

**Capa IPC de PeriodSummary — completada y corregida:**

- `isDirty: boolean` reemplazado por `dirtyState: DirtyState` (`'CLEAN' | 'MODIFIED' | 'DIRTY'`) en `shared/types.ts`, schema, repositorio y servicio. La distinción permite separar "recalcular agregados desde movimientos" (MODIFIED) de "solo actualizar endingBalance en la cadena" (DIRTY), lo que hace posible la evaluación lazy correcta cuando varios periodos están sucios.
- Convención de mes: `month` se almacena como `0–11` (igual que `Date.getMonth()`), no `1–12`. Constraint de schema actualizado a `CHECK(month >= 0 AND month <= 11)`. En frontend, el +1 solo se aplica al renderizar.
- `getMovementsByPeriod` completado en el repositorio: usa `CAST(strftime('%m', date) AS INTEGER) - 1` para comparar meses 0-indexados contra fechas ISO almacenadas como texto.
- Corregido el método `delete` del repositorio: nombres de columna erróneos (`accountId`/`envelopeId` → `account_id`/`envelope_id`) y paso incorrecto del objeto `Period` a parámetros posicionales `?`.
- Añadido `updatePeriodSummary` al servicio y su handler `PERIOD_SUMMARY_UPDATE`; el canal existía en `channels.ts` pero no tenía handler ni función de servicio.
- Eliminado `getPeriodSummaryById` del handler, import y `channels.ts` — innecesario antes de eliminar el `id` de `PeriodSummary`, y coherente con el plan de usar `Period` como clave compuesta.
- `delete` en preload e interface migrado de `(id: number)` a los cuatro campos de `Period`.
- Handlers registrados en `main.ts`; superficie expuesta en `preload.ts`; `global.d.ts` tipado con la nueva interface `PeriodSummaries` de `shared/interfaces.ts`.

**`accountId` añadido a `Movement`:**

- Columna `account_id INTEGER NOT NULL REFERENCES accounts(id)` ya existía en el schema; ahora se persiste y se lee correctamente en todas las queries del repositorio (SELECT cols, INSERT, UPDATE).
- `createMovement` obtiene el `accountId` del account por defecto via `accountRepository.getDefaultId()`.
- `MovementFormComponent`: el objeto `Movement` en el path de edición incluye `accountId: this.editingMovement!.accountId`.
- `movement.service.test.ts`: objeto `Movement` de la prueba de validación de nombre corregido con `accountId: 1`.

**`startingBalance` añadido a `Account` y `Envelope`:**

- Schema: `starting_balance INTEGER NOT NULL DEFAULT 0` en ambas tablas.
- Repositorios: `selectCols`, INSERT y UPDATE actualizados; `RawAccount`/`RawEnvelope` y sus mappers incluyen el campo.
- Servicios: `createAccount` y `createEnvelope` aceptan `startingBalance = 0` como tercer parámetro con default. En `createAccount`, el envelope por defecto creado automáticamente recibe `startingBalance: 0`.
- Cadena IPC completa: handlers, interfaces (`Accounts.create`, `Envelopes.create`), preload y `ElectronService` actualizados.
- Formularios: `AccountFormComponent` y `EnvelopeFormComponent` añaden campo `<app-amount-input>` para `startingBalance`; `ngOnChanges` restaura el valor al editar; ambos paths (create y update) lo envían.

**Tests E2E:**

- `smoke.spec.ts`: `getByText('Movements')` reemplazado por `getByRole('link', { name: 'Movements' })` — el texto coincidía también con el `<h2>` de la página y Playwright lanzaba strict mode violation.
- `smoke-crud.spec.ts`: test de creación de categoría + movimiento marcado como `test.fixme` con comentario explicativo — requiere la capa IPC de Electron; en el contexto `ng serve` de Playwright, `window.categories` es `undefined`.

---

## Junio 2026 (continuación 2 - 24/06)

### Refactor de arquitectura: se pasa de usar tipos a usar clases, siguiendo más de cerca el diseño POO de Spring (con tipos wire T-suffix, clases de dominio, handlers como frontera de adaptación)

**Motivación:** Los tipos de entidad en `shared/types.ts` compartían nombre con las clases de dominio que se querían introducir (e.g., `Period` como tipo plano y como clase con métodos). Los servicios interrumpían la lógica de negocio para llamar `Period.from(period)` en medio de un método. `DEFAULT_CATEGORY_ICONS` y `DEFAULT_COLOR_ORDER` estaban duplicados entre `electron/services/settings.service.ts` y `angular/src/app/core/defaults.ts`.

**Cambios realizados:**

- **`shared/types.ts`** — todos los tipos de entidad renombrados con sufijo T: `Movement` → `MovementT`, `Category` → `CategoryT`, `Account` → `AccountT`, `Envelope` → `EnvelopeT`, `Tag` → `TagT`, `Period` → `PeriodT`, `PeriodSummary` → `PeriodSummaryT`. Son los tipos wire (DTOs planos, serializables por structured clone). Los tipos sin clase de dominio (`AccountStats`, `BasicSummary`, `AppSettings`, `MovementFilter`, `DirtyState`) conservan sus nombres.

- **`shared/domain.ts`** (nuevo) — clases de dominio con métodos e instancia, cada una con `static from(d: XyzT): Xyz`:
  - `Period`: `getPrevious()`, `getNext()`, `fromMovement(m)`, `fromPeriodSummary(ps)`
  - `Movement`: `getPeriod()`
  - `PeriodSummary`: `getPeriod()`
  - `Account`, `Category`, `Envelope`, `Tag`: solo factory `from()`, sin métodos de instancia adicionales

- **`shared/defaults.ts`** (nuevo) — fuente única de `DEFAULT_COLOR_ORDER` y `DEFAULT_CATEGORY_ICONS`. Elimina la duplicación entre el servicio de settings del backend y el frontend.

- **`angular/src/app/core/defaults.ts`** (eliminado) — era un re-export shim de `@shared/defaults`. Sus dos importadores (`settings.component.ts`, `category-form.component.ts`) apuntan ahora directamente a `@shared/defaults`.

- **Patrón handler-as-boundary** — los handlers IPC son el único punto de conversión T-type ↔ clase de dominio:
  - Reciben T-types de IPC (e.g., `movement: MovementT`)
  - Convierten antes de llamar al servicio: `movementService.update(Movement.from(movement))`
  - El retorno de structured clone serializa automáticamente las clases a plain objects
  - Los servicios nunca ven wire types en sus parámetros de entidad

- **Servicios** (`electron/services/`) — firmas de los métodos que reciben entidades actualizadas a clases de dominio:
  - `MovementService`: `update(movement: Movement)`, `getByPeriod(period: Period)`
  - `AccountService`: `update(account: Account)`
  - `CategoryService`: `update(category: Category)`
  - `EnvelopeService`: `update(envelope: Envelope)`
  - `TagService`: `update(tag: Tag)`
  - `PeriodSummaryService`: todos los métodos que antes aceptaban `PeriodT` ahora aceptan `Period`; `update()` pasa de `PeriodSummaryT` a `PeriodSummary`; eliminadas las conversiones `Period.from(period)` mid-logic en `create()`, `recalculateForPeriod()` y `markDirty()`

- **Handlers** (`electron/ipc/`) — añadidas conversiones at the boundary:
  - `movements.handler.ts`: `Movement.from(movement)` en `MOVEMENT_UPDATE`
  - `accounts.handler.ts`: `Account.from(account)` en `ACCOUNT_UPDATE`
  - `categories.handler.ts`: `Category.from(category)` en `CATEGORY_UPDATE`
  - `envelopes.handler.ts`: `Envelope.from(envelope)` en `ENVELOPE_UPDATE`
  - `tags.handler.ts`: `Tag.from(tag)` en `TAG_UPDATE`
  - `period-summaries.handler.ts`: `Period.from()` en CREATE/GET_BY_PERIOD/DELETE; `PeriodSummary.from()` en UPDATE

- **Frontend Angular** — todos los usos de los tipos de entidad como tipos TypeScript actualizados al sufijo T en `electron.service.ts`, `preload.ts`, todos los componentes relevantes (`movement-form`, `movements-list`, `movements-filter`, `movement-list-compact`, `movement-detail-dialog`), fixtures de test (`mock-electron.service.ts`, `sample-summaries.ts`, `movements-list.component.spec.ts`, `settings.component.spec.ts`).

**Verificación:** `npm run type-check` (electron) limpio. 46/46 tests Jest verdes. Tests Vitest sin cambios de comportamiento.

---

## Junio 2026 (continuación 3 - 27/06)

### Presupuestos de envelope, tope de ahorro y transferencias internas

Tres fases incrementales sobre el modelo de envelopes. El plan detallado vive en [`i-intended-you-to-dynamic-shore.md`](C:/Users/burak/.claude/plans/i-intended-you-to-dynamic-shore.md).

**Fase 1 — Presupuesto (`budgetCents`):**

- Nuevo campo nullable `budgetCents` en `EnvelopeT`/`Envelope`/schema. Se snapshotea en cada `PeriodSummary` (columna `budget_cents`, ya existente, resignificada del "available budget" roto a "snapshot de presupuesto"). El available budget pasa a ser **derivado** (`budget − gastos`), no almacenado.
- Eliminado el bug por el que `availableBudgetCents` se calculaba como `NaN` (leía `envelope.fixedBudget`, campo inexistente) y se guardaba como `NULL`.
- Edición del presupuesto: re-snapshot **solo del mes en curso** (`stampEnvelopeSnapshot`, exacto `(year, month)`); meses pasados congelados; meses futuros toman el valor actual del envelope al crearse.

**Fase 2 — Tope de ahorro (`maxSavingsCents`):**

- Espejo de `budgetCents`: campo nullable en envelope + snapshot en `PeriodSummary`, almacenado como céntimos absolutos. Form con selector None / 1× / 2× / 3× / Custom.
- La card muestra "Savings cap" + "Overflow" (en su momento display-only; ahora el getter `savingsOverflowCents` usa el umbral real de redirección `cap + budget`).

**Fase 3 — Transferencias internas + redirección de excedente:**

- Nueva entidad `Transfer` (tabla `transfers`): mueve céntimos entre dos envelopes de la **misma cuenta**, con flag `isAuto`, fecha y notas. No es un movimiento: no afecta a income/expense/cashflow, solo al balance acumulado. Sin edición (solo create/delete).
- `PeriodSummary` gana `netTransfersCents` (entradas − salidas), plegado en la cadena de ending balance (`ending = prev + cashFlow + netTransfers`). El recálculo DIRTY (solo re-encadenar) reutiliza el valor almacenado; el MODIFIED lo recalcula desde `transfers`.
- `calculatePeriodSummary` pasa a ser **movement-OR-transfer-driven**: un summary existe si el periodo tiene al menos un movimiento _o_ una transferencia (antes exigía ≥1 movimiento). `calculatePeriodSummaryFromMovements` refactorizado a `buildSummary(period, movements)` (deriva la identidad del `Period`, tolera lista vacía); `getBasicSummary` devuelve ceros en vez de lanzar.
- Crear/borrar una transferencia marca dirty los periodos de **ambos** envelopes (`periodTouched`, antes `movementCreatedInPeriod`, ahora invocado también desde el flujo de transferencias).
- `Envelope` gana `overflowsTo` (FK nullable a otro envelope). Redirección: al **crear o editar** un movimiento de ingreso, si `balance > maxSavings + budget`, el excedente se transfiere (auto) a `overflowsTo` o, si es null, al envelope por defecto de la cuenta (resuelto lazy). El `+ budget` deja disponible la asignación del mes. Solo los ingresos disparan la comprobación (las transferencias no), de modo que no hay cascada. La "fuga" cuando el dinero se gasta antes de recibirse es comportamiento intencionado.
- Capa IPC completa para transferencias manuales (channels, `transfers.handler`, preload, `interfaces.ts`, `global.d.ts`, `ElectronService`). UI de transferencias (lista, formulario, selector de `overflowsTo`) **diferida**.
- Helpers `dateToISO`/`isoToDate` extraídos a [electron/repository/date-utils.ts](electron/repository/date-utils.ts), reutilizados por movement- y transfer-repository.

**Nuevos `AppErrorCode`:** `ENVELOPE_BUDGET_NEGATIVE`, `ENVELOPE_MAXSAVINGS_NEGATIVE`, `ENVELOPE_OVERFLOWS_TO_SELF`, `TRANSFER_SAME_ENVELOPE`, `TRANSFER_AMOUNT_INVALID`, `TRANSFER_CROSS_ACCOUNT`, `TRANSFER_DATE_INVALID`, `TRANSFER_NOT_FOUND` (+ textos en `ErrorTextService`).

**Nota de schema:** la versión permanece en **1** (CLAUDE.md); `migrate()` sigue haciendo drop+recreate de todas las tablas, así que añadir `transfers` fue solo una línea de CREATE/DROP.

**Tests:** nueva suite [electron/**tests**/services/transfer.service.test.ts](electron/__tests__/services/transfer.service.test.ts) (creación/validación, `getForEnvelope`, delete, integración en la cadena de balance, redirección en create y update, target `overflowsTo`). Suites de envelope y period-summary ampliadas con budget/maxSavings/netTransfers.

**Verificación:** electron `type-check` limpio; **105/105** Jest verdes; **72/72** Vitest verdes; `build:dev` y `npm run lint` limpios. Sin smoke-test manual de la app.

---

## Junio–Julio 2026 (registro retroactivo — 28/06 a 03/07)

> **Nota:** las cuatro funcionalidades siguientes se implementaron entre el 28/06 y el 03/07 pero no se registraron en su momento; se documentan ahora de forma retroactiva, en su lugar cronológico. Ninguna incrementa la versión de schema (sigue en **1**; `migrate()` hace drop+recreate).

### Transferencias — capa de UI (28/06)

La capa IPC de transferencias manuales se completó el 27/06 (entrada anterior) pero su interfaz quedó diferida. Ahora implementada:

- Nueva feature [angular/src/app/features/transfers/](angular/src/app/features/transfers/): página contenedora, `transfers-list` (listado con origen/destino, importe, fecha, flag `isAuto`) y `transfer-form` (crear transferencia entre dos envelopes de la misma cuenta).
- Selector de `overflowsTo` en `envelope-form` (envelope destino del excedente de ahorro por encima del tope).
- Métodos correspondientes cableados en `ElectronService` y enlace en la navbar.

### Fix: importes con `.00` automático (28/06)

- Corregido un bug en [AmountInputComponent](angular/src/app/shared/components/amount-input/amount-input.component.ts) por el que al teclear un importe se le añadía `.00` de forma prematura, interfiriendo con la edición. El reformateo a céntimos pasa a aplicarse solo en `blur`. Test añadido.

### Movimientos periódicos (02/07)

Plantillas de movimientos recurrentes que **materializan** movimientos reales a medida que pasa el tiempo (decisión "plantilla vs instancia" del spec: el periódico NO es un flag sobre el movimiento, sino una entidad aparte).

- Nueva entidad `PeriodicMovementT` ([shared/types.ts](shared/types.ts)) + clase de dominio `PeriodicMovement` + tabla `periodic_movements`: `dayOfMonth` (1–31, se recorta a la longitud del mes al instanciar), `active` (pausa la generación conservando el histórico), `startYear`/`startMonth`, y el cursor `lastCreatedYear`/`lastCreatedMonth` (último periodo generado). Cada plantilla lleva su asignación a envelope y sus tags (la asignación se migra después a la tabla puente `periodic_movement_envelope` con la división de movimientos).
- Los movimientos generados nacen **tentativos** (`is_tentative` en `movements`, columna `template_id` → plantilla origen). El estado tentativo/confirmado se estrena aquí.
- Capa completa: [periodic-movement.service.ts](electron/services/periodic-movement.service.ts), [periodic-movement-repository.service.ts](electron/repository/periodic-movement-repository.service.ts), [periodic-movements.handler.ts](electron/ipc/periodic-movements.handler.ts), IPC/preload/interfaces, y feature Angular [features/periodic-movements/](angular/src/app/features/periodic-movements/) (lista + formulario).
- **Invariante** (con hueco conocido, ver "Known Issues"): no se puede confirmar un movimiento en un mes si el mes anterior tiene tentativos.

### División de movimientos entre envelopes / splits (03/07)

Un movimiento puede repartirse entre varios envelopes de su misma cuenta.

- La asignación movimiento→envelope pasa de una FK simple (`movements.envelope_id`) a la tabla puente **`movement_envelope`** (`movement_id`, `envelope_id`, `amount_cents > 0`, PK compuesta). Un movimiento normal tiene 1 fila; un split, varias. Invariante: `sum(amount_cents) == quantity_cents` (validado en servicio, no en schema).
- `MovementT.envelopeId` reemplazado por `envelopeIdMap: Map<envelopeId, amountCents>` ([shared/types.ts](shared/types.ts)); repositorio, servicio, cálculo de PeriodSummary (cada envelope cuenta su parte) y todos los callers actualizados. La plantilla periódica gana el equivalente `periodic_movement_envelope`.
- Nuevo componente [envelope-split-editor](angular/src/app/shared/components/envelope-split-editor/) adoptado en `movement-form` y `periodic-movement-form`. `movements-list` y `movement-detail-dialog` muestran el desglose.
- Nuevo [data-refresh.service.ts](angular/src/app/core/services/data-refresh.service.ts) para refrescar vistas dependientes tras cambios.
- Nuevos `AppErrorCode` de split (suma ≠ total, envelope duplicado, importe no positivo).

---

## Julio 2026 (04/07)

### Movimientos anómalos

Marca un movimiento como **anómalo** (`isAnomalous`) para excluirlo de las estadísticas de "lo que pasa
normalmente" (medias y agregados de income/expense/cashflow), sin sacarlo nunca del balance real. Prepara el
terreno para `CompoundMovement`, cuyos casos de uso marcan sus movimientos hijos como anómalos.

**Invariante de diseño:** el flag nunca mueve dinero real; solo particiona las estadísticas. Como
`endingBalanceCents = anchor + cashFlowCents + netTransfers` y `cashFlowCents` sigue siendo all-inclusive,
marcar/desmarcar anómalo no altera ningún balance, la cadena de ending-balance, `netTransfers` ni la
redirección de excedente de ahorro.

**Modelo de datos:**

- `MovementT.isAnomalous: boolean` (user-owned). Columna `is_anomalous` en `movements`. A diferencia de
  `is_tentative` (system-owned, preservado), `updateMovement` **sí** persiste `is_anomalous`.
- `PeriodSummaryT.summaryWithoutAnomalies: BasicSummary | null` — los mismos agregados recomputados sin los
  anómalos, o `null` cuando el periodo no tiene ninguno (la vista sin-anómalos coincide entonces con los
  campos top-level, que siguen siendo all-inclusive). Almacenado como 7 columnas planas `without_anom_*`
  (todas NULL juntas ⟺ `null`), mapeadas a/desde el objeto anidado en el repositorio.
- `AccountStats` gana `totalIncomeWithoutAnomaliesCents` / `totalExpenseWithoutAnomaliesCents` (SUM con
  `is_anomalous = 0` en `getStats`); `balanceCents` sigue siendo all-inclusive.

**Cálculo:** `buildSummary` computa el mirror en el mismo pase `MODIFIED` (filtra los anómalos y reutiliza
`getBasicSummary`) — no hay ruta de cálculo en tiempo real separada.

**Optimización de `markLaterDirty`:** `movement.update` diffea contra el movimiento almacenado
(`balanceInputsChanged`: cantidad, signo, mes, split). Si solo cambian campos no-balance (incl. `isAnomalous`,
nombre, notas, categoría), el periodo se marca `MODIFIED` (para recomputar el mirror) pero **no** se
re-encadenan los meses posteriores. `markDirty` / `periodTouched` ganan un parámetro `rechain`.

**`month-overview` con datos reales:** el seed inserta movimientos con SQL crudo, saltándose el hook
`periodTouched`, así que `period_summaries` quedaba vacía y el overview mostraba `SAMPLE_SUMMARIES`. Nuevo
`periodSummaryService.backfillPeriodSummaries()`, llamado desde `main.ts` tras `migrate()`, construye los
summaries de todos los movimientos existentes. `month-overview` ahora hace fetch real vía
`getAllPeriodSummaries()`, agrupa por mes (navegación prev/next) y ofrece un toggle "Include anomalous
movements" (por defecto excluye) que se propaga a cada `period-summary-card`.

**Fix de `getAll` (cleaning):** `periodSummaryService.getAll()` limpia cada summary sucio y **omite** (en vez
de lanzar) los que se auto-eliminan al limpiarse (huérfanos de un periodo cuyo último movimiento se borró).

**Frontend:** checkbox "Mark as anomalous" en `movement-form`; badge `✷ anomalous` + acento violeta en
`movements-list`; fila en `movement-detail-dialog`; `period-summary-card` con `@Input() showAnomalies` + getter
`effective` (un único `??` que cae al summary cuando no hay mirror) que conmuta income/expense/medias y
**availableBudget** (el gasto anómalo sale del ahorro, no del presupuesto mensual); tira de stats de Accounts
con el mismo toggle.

**Tests:** +7 (movement: persistencia del flag en create/update; period-summary: mirror correcto, `null` sin
anómalos, exclusión del mirror pero inclusión en balance, no-rechain en edición balance-neutral vs rechain en
edición de importe, `getAll` omite huérfanos; account: `getStats` sin-anómalos). Fixtures actualizados
(`sample-summaries.ts`, specs; call-sites de `create` por el nuevo parámetro posicional). **154/154 Jest,
79/79 Vitest verdes.**

---

## Julio 2026 (06/07)

### Generalización de PeriodSummary: mantenimiento de summaries a nivel de cuenta + `FilterSummary` al vuelo

Reencuadre del Known Issue "equivalente a PeriodSummary para tags/categorías". Un `PeriodSummary` es _"recontar las stats de los movimientos que casan un filtro en un periodo"_. En vez de ensanchar `PeriodSummary`, se parte por la frontera de almacenamiento:

- **`PeriodSummary` (almacenado, mantenido true): solo cuenta + envelope.** Clave intacta `(accountId, envelopeId|null, year, month)`, `envelopeId=null` = nivel de cuenta. Sin renombrado de clave (`target_type` descartado: `envelopeId` ya distingue cuenta vs envelope).
- **`FilterSummary` (al vuelo, no almacenado): tags, categorías, cuenta-como-filtro, filtros arbitrarios.** `BasicSummary` calculado en vivo, nunca persistido. Es además el prerrequisito de `CompoundMovement` (que necesita un home de neto a nivel de cuenta).

**Mantenimiento de summaries de cuenta (el Known Issue resuelto):** antes `Movement.getPeriods()` solo emitía periodos de envelope, así que las filas de cuenta nunca se creaban/actualizaban.

- [shared/domain.ts](shared/domain.ts): `Movement.getPeriods()` emite también el periodo de cuenta; `Period.fromMovement` acepta `envelopeId: number | null`. Con esto todos los hooks existentes (`periodTouched`/`markDirty`/`recalculate`/`backfill`) mantienen la fila de cuenta gratis; las filas de cuenta forman su propia cadena (`getLatestBefore`/`markLaterDirty` ya usan `envelope_id IS ?`).
- [movement-repository.service.ts](electron/repository/movement-repository.service.ts): nuevo `getMovementsByAccountMonth` (todos los movimientos de cuenta+mes, sin el scoping `EXISTS` por envelope); `hasTentativeInPeriod` ramifica a `hasTentativeInAccountMonth` para el periodo de cuenta. [movement.service.ts](electron/services/movement.service.ts): `getByPeriod` ramifica según `envelopeId == null`.
- Semántica de cuenta: cada movimiento cuenta **una vez** a su importe completo (los splits no se desglosan); `netTransfers ≡ 0` (las transferencias internas se netean dentro de la cuenta); balance anclado en `account.startingBalance`.

**Fix de schema (descubierto en implementación):** `period_summaries.envelope_id` era `ON DELETE SET NULL`. Con las filas de cuenta ya reales, borrar un envelope convertía sus summaries en filas `envelope_id=NULL` que colisionaban con la fila de cuenta (y con el nuevo índice único). Cambiado a **`ON DELETE CASCADE`** (los summaries de envelope derivados mueren con su envelope). [schema.ts](electron/repository/schema.ts).

**Índice único que faltaba:** [database.service.ts](electron/repository/database.service.ts) añade `uq_period_summary_key ON period_summaries(account_id, COALESCE(envelope_id, -1), year, month)` — el `COALESCE` es necesario porque SQLite trata los `NULL` como distintos en un `UNIQUE` normal (dejaría pasar filas de cuenta duplicadas).

**`FilterSummary` al vuelo:**

- Núcleo de agregación extraído a [basic-summary.ts](electron/services/basic-summary.ts) (`computeBasicSummary(movements, envelopeId?)`), reutilizado por `PeriodSummaryService` y el nuevo servicio.
- Nuevo [filter-summary.service.ts](electron/services/filter-summary.service.ts): `generateFilterSummary(filter)`. Deriva el intervalo de `filter.date` a nivel de **mes** (snapeado a meses enteros; los días arbitrarios se ignoran), hace un único fetch del intervalo, agrupa por mes, y devuelve un `FilterSummaryT` = `{ filters, aggregate, children[] }` (una entrada por mes). Cada entrada trae el `BasicSummary` all-inclusive **y** su espejo sin-anómalos (`null` si el slice no tiene anómalos) + flag `tentative`. Los importes siguen al filtro: **parciales** si apunta a un único envelope, **completos** en otro caso. Las medias del `aggregate` se calculan sobre los totales del intervalo (no promediando medias mensuales).
- `MovementFilter` gana `accountId` (acota slices de tag/categoría a una cuenta) e `includeAnomalies` (system-owned, backend-set-only: etiqueta qué variante refleja cada `BasicSummary.filters`; el usuario nunca lo fija, ninguna query lo lee). [types.ts](shared/types.ts): nuevos `FilterSummaryT`/`FilterSummaryEntry`.
- Capa IPC: canal `MOVEMENT_GET_FILTER_SUMMARY`, handler en [movements.handler.ts](electron/ipc/movements.handler.ts), `Movements.getFilterSummary` en interfaces/preload/`ElectronService`.

**Frontend:**

- `month-overview` deja de descartar las filas de cuenta: nueva sección "Account total" con una tarjeta de cuenta por mes (reusa `PeriodSummaryCardComponent`, cuyo `label` ya cae a `accountName`). [month-overview.component.ts](angular/src/app/features/month-overview/month-overview.component.ts).
- Nuevo [filter-summary.component](angular/src/app/shared/components/filter-summary/filter-summary.component.ts): muestra el `aggregate` + desglose mensual expandible, con toggle de anómalos (mismo patrón `effective` que `period-summary-card`). Cableado en [movements.component.ts](angular/src/app/features/movements/movements.component.ts) bajo la lista, refrescándose con el filtro activo.

**Tests:** [domain.test.ts](electron/__tests__/shared/domain.test.ts) (getPeriods con periodo de cuenta); [period-summary.service.test.ts](electron/__tests__/services/period-summary.service.test.ts) (mantenimiento de cuenta: totales, split contado una vez, `netTransfers=0`, cadena de balance, borrado de huérfano; el test que asumía que crear un summary de cuenta lanzaba ahora verifica que agrega correctamente); nueva suite [filter-summary.service.test.ts](electron/__tests__/services/filter-summary.service.test.ts) (intervalo multi-mes con medias correctas + snapping, espejo sin-anómalos, parcial vs completo, default a mes actual).

**Verificación:** electron `type-check` limpio; **163/163** Jest verdes; `npm run lint` limpio; `build:dev` limpio; **79/79** Vitest verdes. Smoke-test manual por el usuario: todo OK.

**Diferido conscientemente:** vista anual/intervalo para pools (cuenta/envelope); multi-select vía arrays en el filtro; rework del starting balance de envelopes (ver Pasos siguientes).

---

## Julio 2026 (07/07)

### Movimientos compuestos (CU1 agrupación + CU2 cancelables)

Un **movimiento compuesto** agrupa movimientos reales que existen por separado bajo un `parentId` común, para verlos y calcularlos como un conjunto. Dos formas: una **agrupación** (un viaje — los hijos siguen siendo canónicos) y un conjunto **cancelable** (una cena de 120 € devuelta por varios Bizums — el neto es lo canónico). Nunca mueve dinero: el `ownerMonth` solo re-atribuye las _estadísticas_ del conjunto a un mes, mientras la cadena de ending-balance permanece fiel al banco. Cierra los casos de uso CU1/CU2 del spec ([docs/CompoundMovement-spec.md](docs/CompoundMovement-spec.md)); CU3 (split) ya estaba. El registro completo de decisiones y su porqué vive en la memoria `compound-movements-decisions` (D1–D16).

**Invariante rector (D1):** la re-atribución de compuestos solo toca agregados de estadística; jamás la cadena de balance, `netTransfers` ni la redirección de excedente. El balance de la app siempre cuadra con el banco (verificación); las stats son "hábitos" y se pueden remodelar.

#### Backend

**Modelo** ([shared/types.ts](shared/types.ts), [shared/domain.ts](shared/domain.ts), [schema.ts](electron/repository/schema.ts)):

- `MovementT.parentId: number | null` — el compuesto al que pertenece (≤1). Columna `parent_id` en `movements` (`ON DELETE SET NULL`). `updateMovement` lo **preserva** (como `is_tentative`); solo cambia vía `setParent`.
- Nueva entidad ligera `CompoundMovementT` + tabla `compound_movements`: `accountId`, `name`, `isCancelable`, `ownerYear`/`ownerMonth` (null-juntos ⇒ "anual/sin dueño"), `isAnomalous`, `notes`.

**Servicio** ([electron/services/compound-movement.service.ts](electron/services/compound-movement.service.ts)): create (desde movimientos existentes y/o nuevos, ≥2), addMember/createMember/removeMember, update, delete(deleteChildren). Reglas:

- **D12/D13 membresía:** misma cuenta (`COMPOUND_CROSS_ACCOUNT`), ≤1 padre, sin hijos split/periódicos/tentativos.
- **D6 cancelable:** todos los hijos comparten un envelope (`COMPOUND_CANCELABLE_MULTI_ENVELOPE`).
- **D11 owner month:** por defecto el mes más temprano de los hijos, sobre-escribible; el backend valida que ∈ meses de los hijos.
- **D2 herencia de anomalía:** padre anómalo ⇒ fuerza todos los hijos anómalos; un hijo no puede desmarcarse mientras el padre lo esté (guard `COMPOUND_ANOMALY_CHILD_CONFLICT` en `movement.update`).
- **D16 ciclo de vida:** bajar de 2 miembros disuelve el compuesto (el superviviente queda huérfano, conservando su `isAnomalous`); `movement.delete`/`deleteMany` auto-disuelven al borrar un hijo directamente.

**Estadística re-atribuida** ([electron/services/compound-summary.ts](electron/services/compound-summary.ts)): `computeCompoundAdjusted(period, rawMovements)` produce los agregados "compound-adjusted" (con y sin anómalos) de un periodo, o `null` si ningún compuesto lo afecta. En meses no-dueño los hijos se sacan del cálculo; en el owner month se inyecta la figura colapsada (cancelable → **un** movimiento neto; agrupación → sus hijos individuales, D14). Reglas de nivel (D4/D6): a nivel **cuenta** re-atribuyen agrupaciones y cancelables; a nivel **envelope** solo cancelables (los hijos de una agrupación siguen contando en su envelope real).

**Decisión revisada (vs. plan):** el plan fijaba _diffs_ almacenados (D7); durante la implementación se optó por **mirrors completos** almacenados (`summaryCompoundAdjusted` / `summaryCompoundAdjustedWithoutAnomalies` en `PeriodSummaryT`; 14 columnas `compound_adj_*` / `compound_adj_wo_anom_*`). Motivo: los diffs eran mucho más complejos en lógica (composición asimétrica anomalía×compuesto entre periodos) y, con a lo sumo unos miles de summaries, el coste de memoria es asumible; reajustable a futuro. (Aprendizaje: este cambio debió plantearse en la fase de spec, no durante la implementación.)

**Propagación cross-period (la parte difícil):** el `compoundInjection` del owner month depende de hijos de _otros_ meses. `movement.update`/`delete`/`deleteMany` invocan `touchCompoundOwner(parentId)`, que dispara `periodSummaryService.touchCompoundOwnerPeriods(compound)` — remarca el/los periodo(s) dueño (cuenta siempre; envelope si cancelable), stats-only, sin re-encadenar el balance (D1). No-op para compuestos sin dueño.

**IPC:** superficie completa `compoundMovements` (channels, handler [compound-movements.handler.ts](electron/ipc/compound-movements.handler.ts), preload, `CompoundMovements` en interfaces, `ElectronService.*CompoundMovement*`). Nuevos códigos `COMPOUND_*` en [error-codes.ts](shared/error-codes.ts).

#### Frontend

- **Página dedicada `/compounds`** ([angular/src/app/features/compounds/](angular/src/app/features/compounds/)): contenedor + `compounds-list` (nombre, badge de tipo, owner month/"Yearly", nº de miembros, badge anómalo) + `compound-form` dialog-aware (picker de miembros con `EntitySelect` filtrado por elegibilidad, `<select>` de owner month, botón **"+ New movement"** que reusa `MovementForm` en diálogo y auto-selecciona el movimiento nuevo — creación de hijos en el sitio) + `compound-delete-dialog` (checkbox "borrar también los movimientos", D16). Ruta + link en navbar.
- **Visualización D15 en `movements-list`:** los miembros del owner month **colapsan en una pseudo-fila expandible** (revela solo los de ese mes); los de meses no-dueño se muestran **grises "no contados aquí"** con tooltip. `movements.component` carga los compuestos y abre el detalle desde una fila.
- **Stats:** `period-summary-card` muestra por defecto el mirror compound-adjusted (getter `effective`, componiendo con el toggle de anómalos) + badge `⛓ compound`.
- **Errores:** textos `COMPOUND_*` en [error-text.service.ts](angular/src/app/core/services/error-text.service.ts).

**Tests:** backend — nueva suite [compound-movement.service.test.ts](electron/__tests__/services/compound-movement.service.test.ts) (creación, membresía, owner month, herencia de anomalía, add/remove/disolución, update/delete) + [period-summary.service.test.ts](electron/__tests__/services/period-summary.service.test.ts) ampliada (re-atribución mono/multi-mes, cancelable neto, composición anomalía×compuesto, propagación al owner, balance intacto). Frontend — `compounds-list`, `period-summary-card` (selección del mirror), `movements-list` (colapso + filas grises).

**Verificación:** **195/195** Jest verdes; **93/93** Vitest verdes; `type-check`, `build:dev` y `npm run lint` limpios. Smoke-test manual entregado al usuario.

**Diferido:** create-new-children-on-the-spot resuelto reusando `MovementForm` (no un sub-form propio).

**Correcciones de UI (mismo día):**

- El formulario de compuesto se abría vía `<app-modal>`, que no aporta superficie de card (la aporta el contenido proyectado) y cuyo panel queda por encima del `cdk-overlay-container`; el diálogo "New movement" anidado quedaba **detrás e ininteractuable**. La página `/compounds` pasa a abrir el formulario con `DialogService` (igual que el "Detail" desde la lista de movimientos), y `compound-form` + `compound-delete-dialog` llevan su propia card. [compounds.component.ts](angular/src/app/features/compounds/compounds.component.ts).
- Los movimientos creados con "+ New movement" se persisten de inmediato (reusan `MovementForm`), así que ahora son **provisionales**: `compound-form` los rastrea y, si el diálogo se cierra sin crear/guardar (cancelar, backdrop, ESC), `ngOnDestroy` los borra (rollback) y refresca las vistas. Si se completa la creación/edición, se conservan (los seleccionados quedan como miembros). [compound-form.component.ts](angular/src/app/features/compounds/compound-form/compound-form.component.ts).

---

## 09/07/2026

### Importación / exportación CSV y copia de seguridad de la base de datos

Funcionalidad completa para **importar movimientos en masa** desde CSV, **exportarlos** (todo o filtrado), y hacer **copias de seguridad completas** de la BD. Metodología spec→plan→implement; decisiones cerradas en la fase de spec. Biblioteca: **PapaParse** (parse + unparse) en el main process. Formato "ligero" plano; el "pesado" multi-archivo/XLSX queda diferido.

**Formato CSV ligero:** columnas `name, concept, quantity, date, account, category, envelope, tags, notes, anomalous, template, group`. `quantity` decimal con signo (signo→`isPositive`, magnitud→cents); `date` `YYYY-MM-DD` o `YYYY-MM` (día 01); `envelope` nombre único o mini-sintaxis de split `Food:12.50|Fun:3.00`; `tags` lista `type/name` separada por `|` (escape con `\`); `account` se escribe al exportar pero se **ignora** al importar (los movimientos entran en la cuenta elegida).

**Refactor del ciclo de vida de la BD** ([electron/repository/database.service.ts](electron/repository/database.service.ts)): `migrate()` pasa a ser **no destructivo** (solo `ensureSchema()`: crea tablas/índices si faltan + defaults mínimos). El drop + seed de demo se extrae a métodos explícitos `dropAllTables()` y `createExampleData()` (solo testing/dev). La categoría por defecto pasa de `Salary` a **`Uncategorized`** (neutral; destino de reasignación al borrar y bucket de importación, reusando la guarda de default indeleteable). El arnés de tests de integración migra a un helper `resetTestDb()` (`dropAllTables() + createExampleData()`) en las 10 suites.

**Import (create-only)** ([electron/services/import-export.service.ts](electron/services/import-export.service.ts)): `previewImport(csv, accountId)` es **puro y no persiste** — parsea (delimitador autodetectado, decimales con coma tolerados: es-ES), resuelve referencias por nombre único (categoría/envelope no encontrados → buckets `Uncategorized`/`Unassigned`, marcados como issue), tags desconocidos marcados para crear; devuelve `{ drafts, issues }` (`MovementDraftT[]` + `ImportIssueT[]`; las filas con error de bloqueo se excluyen de `drafts`). `commitImport(drafts, accountId)` persiste en **una transacción** (reusa `movementService.create` → validación + hooks de period summary + overflow; transacciones anidadas vía savepoints), auto-crea tags y re-vincula template/group por nombre.

**Export** (mismo servicio): `exportMovements(filter?)` reusa `movementRepository.getAllMovements(filter)` (undefined = todo, rango de meses, o cualquier filtro). **Rechaza** la exportación si la selección contiene movimientos tentativos (`EXPORT_CONTAINS_TENTATIVE`). Resuelve ids→nombres, formatea el importe con signo, escribe con BOM UTF-8.

**Backup / restore** (`database.service.ts`): `backup(dest)` usa la API de backup online de better-sqlite3. `restore(src)` valida el archivo (segunda conexión de solo lectura), luego copia **in-place** vía `ATTACH` en una transacción (todo-o-nada) — **no** reabre la conexión, porque los repositorios cachean el handle al cargar el módulo (desviación respecto al plan, que fijaba file-swap + reopen; el ATTACH+copy evita el handle obsoleto). Restaurar reemplaza **toda** la BD (no es merge).

**IPC:** dos APIs nuevas — `importExport` (previewImport/commitImport/exportMovements) y `database` (backup/restore + dropAllTables/seedExampleData, estos dos marcados testing-only). Channels, handlers ([import-export.handler.ts](electron/ipc/import-export.handler.ts) y [database.handler.ts](electron/ipc/database.handler.ts) — dueños del `dialog` nativo y `fs`; los servicios quedan libres de Electron), preload, interfaces `ImportExport`/`Database`. Nuevos códigos `EXPORT_CONTAINS_TENTATIVE`, `IMPORT_MISSING_COLUMNS`, `BACKUP_FAILED`, `RESTORE_INVALID_FILE`. Nuevo [shared/money.ts](shared/money.ts) (`parseSignedMoney`/`formatSignedMoney`, sign-aware).

#### Frontend

- **Wiring** ([types/global.d.ts](angular/src/app/types/global.d.ts), [electron.service.ts](angular/src/app/core/services/electron.service.ts)): tipado de `window.importExport`/`window.database` + wrappers RxJS.
- **Diálogo de previsualización** ([features/import-export/import-preview-dialog/](angular/src/app/features/import-export/)): tabla de **solo lectura** de los drafts + resumen de issues agrupado por código (informativos vs. filas descartadas), botones Create / Cancel (sin edición inline — decisión cerrada en spec).
- **Sección "Data" en Settings** ([settings.component.ts](angular/src/app/features/settings/settings.component.ts)): selector de cuenta + "Import from CSV…" (→ previewImport → diálogo → commitImport), "Export all movements…", "Back up database…", "Restore from backup…" (confirmación danger + recarga), y subsección "Developer / testing" (Delete all data / Seed example data). Las operaciones de BD completa hacen `window.location.reload()`.
- **Export filtrado** ([movements.component.ts](angular/src/app/features/movements/movements.component.ts)): botón "Export current view…" que pasa el `MovementFilter` activo (exporta el mes/filtro visible).
- **Errores:** textos nuevos en [error-text.service.ts](angular/src/app/core/services/error-text.service.ts).

**Tests:** backend — [import-export.service.test.ts](electron/__tests__/services/import-export.service.test.ts) (formato export + guarda de tentativos + filtro; parse: buckets, tags, fechas `YYYY-MM`/`YYYY-MM-DD`, splits, decimal coma, delimitador `;`, columnas faltantes; commit transaccional + rollback; round-trip) y [database.service.test.ts](electron/__tests__/services/database.service.test.ts) (ensureSchema idempotente, drop/seed, `Uncategorized` default, backup+restore, archivo inválido). Frontend — `import-preview-dialog` (render, resumen de issues, close true/false) y `settings` ampliado (export/backup/import/restore/seed).

**Verificación:** **213/213** Jest verdes; **107/107** Vitest verdes; `type-check`, `build:dev` y `npm run lint` limpios. Smoke-test manual entregado al usuario.

**Diferido:** export "pesado" multi-archivo/XLSX; mapeo de columnas para CSVs ajenos (banco); creación on-the-spot de template/group inexistentes al importar; tests E2E.

---

## 10/07/2026

### Correcciones pre-release, documentación y decisión de pivote a frontend

Sesión de cierre de la fase backend antes de una primera **pre-release** (alpha) y del giro a la fase de frontend. Tras revisar el estado frente a la spec del vault se decide que el backend queda **funcionalmente completo** salvo el motor de reglas (v0.4, diferido) y las extensiones de import de CSV bancario (mapeo de columnas / detección de duplicados / reconciliación, diferidas); el resto del plan (v0.5+) es esencialmente frontend.

**Correcciones:**

- **`CompoundMovement.delete`** ([electron/services/compound-movement.service.ts](electron/services/compound-movement.service.ts)): al borrar un compuesto ahora refresca el espejo compound-adjusted del mes owner (`touchCompoundOwnerPeriods`) y, si los hijos sobreviven (`deleteChildren=false`), también sus propios periodos — antes el espejo del owner quedaba obsoleto hasta el siguiente toque de ese periodo. Único camino de mutación que no lo hacía.
- **electron-builder** ([electron-builder.yml](electron-builder.yml)): `appId`/`productName` del template (`com.example.fromscratch` / `from-scratch-electron-angular`) actualizados a `com.financely.app` / `Financely`. Fijar el `appId` antes de la primera release evita fragmentar identidad/userData/updates después.
- **Pantalla en blanco tras operaciones de BD completa en el build empaquetado** ([settings.component.ts](angular/src/app/features/settings/settings.component.ts)): wipe/seed/restore hacían `window.location.reload()`. En el build la app se sirve desde `file://…/browser/index.html` con `<base href="./">` (reescrito por el builder); al recargar, la URL de la ruta actual resuelve contra el directorio y pierde `index.html` → `ERR_FILE_NOT_FOUND` / pantalla en blanco. Sustituido por navegación **client-side** (`router.navigateByUrl('/movements')`, cierra el diálogo si está abierto), que re-crea la vista y re-lee la BD sin cargar ningún fichero. Supersede la nota de "hacen `window.location.reload()`" de la entrada 09/07. Test de settings actualizado (mock `Router`). Se revirtió un intento previo con `withHashLocation()` — no resolvía el problema por el mismo `base href`.

**Documentación nueva:** [docs/functional-overview.md](docs/functional-overview.md) (mapa de alto nivel: funcionalidades, reglas, automático vs. manual, known issues, diferidos) y [docs/technical-reference.md](docs/technical-reference.md) (arquitectura, schema, y los algoritmos no obvios: máquina dirty de PeriodSummary, re-atribución de compuestos, redirección de overflow, generación de periódicos, formato CSV). La _Especificación unificada_ del vault quedó desactualizada (~2 meses, última sync 26/05); estos dos ficheros pasan a ser la referencia de estado del backend.

**Verificación:** Jest 214/214, Vitest 107/107, `build:dev` limpio. Sin smoke-test del build empaquetado en esta sesión (pendiente del usuario antes de la pre-release).

---

## 10/07/2026 – 21/07/2026 (registro retroactivo)

### Cierre de la fase backend

- **Prettier** sobre todo el proyecto (solo formato: saltos de línea; sin cambios de comportamiento).
- **Fix del workflow de PR:** no instalaba las dependencias de `electron/`.
- **Contrato de la API (21/07):** [API_CONTRACT.md](../functional/API_CONTRACT.md) documenta cada método expuesto por el `contextBridge` (`window.movements`, `window.envelopes`…): parámetros, comportamiento, errores (`AppErrorCode`) y cuándo usarlo. Objetivo: que el frontend tenga una interfaz clara contra la que trabajar sin leer el backend.
- **Frontend a `angular_old/` (21/07):** el frontend existente se mueve a `angular_old/` y `angular/` queda vacío, para diseñar un frontend nuevo desde cero sin perder acceso al anterior como referencia. En el mismo commit entra `claude_design/`: un prototipo de librería de componentes y páginas hecho con Claude Design (ficheros `.dc.html` + un handoff para recrearlos en Angular).

---

## Pausa (finales de julio – finales de septiembre 2026)

Sin desarrollo. Al volver, el backend se da por terminado (salvo lo diferido) y el trabajo pasa a ser el frontend nuevo.

---

## 30/09/2026 – 07/10/2026

### Metodología del frontend nuevo

Acordada el 30/09 (detalle en [methodology.md](../methodology.md)): se elige una pantalla (la primera, el dashboard principal); el usuario la boceta a mano junto con cada componente, para que el diseño sea suyo y no de la IA; cada componente se construye aislado (standalone) en `angular/`; después se ensambla la pantalla. Lo reutilizable de `claude_design/` y `angular_old/` se porta pieza a pieza y solo cuando se pide, nunca en bloque.

### Actualización de Angular 19 → 22 (06–07/10)

Paso a paso con `ng update`, un commit por versión y otro para las migraciones automáticas: alinear el CLI con Angular 19, después 20 (+ migraciones), 21 y 22 (+ migraciones). Con ello, Vitest 4 y TypeScript 6 en el frontend.

---

## 11/11/2026

### Tailwind 4 y spartan/ui

Se elige **spartan/ui** como librería de componentes (estilo shadcn para Angular: la parte "brain" es un paquete npm sin estilos; la parte "helm" se copia al proyecto, en `angular/src/app/shared/ui/`, y es código propio que se puede modificar). Descartadas Bootstrap, Angular Material y PrimeNG. Se instala Tailwind 4 (`ng add`) con el tema neutral de spartan, y los componentes helm necesarios para los overlays (dialog, alert-dialog, sonner, tooltip, hover-card, popover, button, input, spinner). Se eliminan Font Awesome (los iconos pasan a Lucide vía spartan) y la fuente Nunito. Regla desde entonces: antes de construir un componente a mano, comprobar si spartan ofrece uno.

### Backend: saltar el mes de un periódico; presupuesto del envelope por defecto

Cambios pedidos por el dashboard:

- `periodicMovements.skipCurrentMonth(id)`: marca la instancia de este mes como "no ocurre"; avanza el cursor de generación sin crear movimiento, así que la generación sigue el mes siguiente. Falla si la instancia de este mes ya existe (saltar una instancia tentativa ya generada es borrarla).
- El envelope por defecto ya admite editar `budgetCents` y `maxSavingsCents`. Siguen bloqueados su nombre, cuenta, `startingBalance` y `overflowsTo` (refleja a su cuenta), y `isDefault` solo cambia con `setDefault`.
- Scripts `start:old` para arrancar la app con `angular_old/`.

### Dashboard

Primera página del frontend nuevo, construida con la metodología acordada: componentes standalone (stat cards, tarjeta de resumen del periodo, gráfico de tarta, lista de tentativos y próximos, lista de movimientos con columnas seleccionables, gráfico de barras). La página carga los datos con `ElectronService` y los pasa hacia abajo; las cifras derivadas viven en `dashboard-data.ts` y `chart-data.ts`. Los periódicos se generan una vez al arrancar. Los estilos son provisionales (SCSS propio con valores hex), a falta de la guía de estilo.

### Documentación: guía de estilo, glosario y siguientes pasos

- `style-guide.md`: plantilla de decisiones de estilo con valores por defecto, junto al export de la guía de estilo hecha con Claude Design.
- `glossary.md`: se crea un glosario como **punto único que define la terminología** a usar para los overlays (alert, confirm, prompt, toast, popup, modal, popover, tooltip…), con la idea de ampliarlo a otras áreas después. Los términos usados en código, documentación y conversación significan exactamente lo que dice el glosario.
- `next-steps.md`: decisiones y trabajo pendientes.
- Nota en `CLAUDE.md`: el árbol de `angular/` descrito allí es la estructura objetivo, no la actual.

---

## 12/11/2026

### Guía de estilo aplicada como tokens

- `tailwind.css`: paleta, roles tipográficos, radios y tiempos de animación como variables `@theme`; los roles semánticos de spartan (`--background`, `--primary`…) apuntan a la paleta; una utilidad `type-*` por rol tipográfico; estilo base de enlaces. Regla: los componentes usan roles, nunca hex.
- IBM Plex Sans/Mono empaquetadas con `@fontsource` (sin Google Fonts: la app debe funcionar offline).
- `styles.scss`: los tokens antiguos del dashboard pasan a ser alias de la paleta.
- El HTML de diseño usa los mismos nombres de token y calcula en vivo las etiquetas hex y los ratios de contraste.
- Decisión: el contraste del texto de color sobre papel claro (4.3:1, por debajo de 4.5:1) se deja como está y se registra como problema conocido, con colores alternativos.

---

## 13/11/2026

### NotificationService

Servicio para los overlays predefinidos (layout fijo, solo texto configurable), sobre spartan:

- **Presets bloqueantes** (Alert, Confirm, Prompt) sobre el dialog de spartan: equivalentes a `window.alert/confirm/prompt`. Solo se abren como respuesta directa a una acción del usuario, y como mucho uno a la vez (abrir otro lanza un error). Devuelven un observable con el resultado, sin callbacks. Flag `destructive` (botón rojo, foco inicial en Cancelar). El Prompt tiene un builder (`createPrompt`) con resultados tipados y validadores.
- **Toasts y popups** sobre Sonner: un popup es un toast sin timeout y con ×. Son solo informativos (sin callbacks ni botones de acción). Cuenta atrás propia, contador ×N para repetidos, esquina única para toda la app (enum, guardada en ajustes), como mucho 15 visibles.
- Página de pruebas solo en desarrollo, `/test/notifications`, para lanzarlo todo y ajustar la pila.
- Diseños de notificaciones en la guía de estilo; `notification-service.md` con la API.
- Decisiones registradas en el glosario: el antiguo "input confirm" pasa a llamarse Prompt; Alert vs Popup (el alert bloquea y solo sigue a una acción del usuario; el popup no bloquea y puede aparecer solo); las notificaciones de error las detecta otra pieza (pendiente: gestión de errores).

---

## 14/11/2026 – 15/11/2026

### Marco de modal, temas Café y Neon, página `/test/overlays`

- **No hay `ModalService`.** El servicio planeado para modales, popovers y tooltips no se construye: los componentes abren los modales con `BrnDialogService` de spartan directamente, envueltos en un **marco** propio, `<app-modal>`, que lleva el aspecto y el comportamiento como inputs: estilos de cabecera y pie, borde superior, color (con `colorScope`), tamaños, × opcional, `dismissible`, confirmación "¿Descartar cambios?" con `dirty`, un solo modal a la vez. Los clics en toasts nunca cierran un diálogo. Convención: un modal que pertenece a un componente es un `<ng-template>` al final de su HTML, abierto desde código.
- **Temas Café (claro) y Neon (oscuro)**, definidos en el HTML de diseño y llevados a `tailwind.css`. El tema se fija siempre explícitamente con `<html data-theme>`. El color principal de cada tema se llama `--brand` (spartan ya usa `--accent` para los fondos hover). `paper` (el aspecto anterior) sigue por defecto hasta migrar el dashboard.
- `/test/overlays` sustituye a `/test/notifications`: todos los overlays, aspectos y comportamientos, con selector de tema.
- Documentación: `modals.md`; glosario, guía de estilo y siguientes pasos actualizados.

### Tooltips, popovers y hover cards

- `HlmPopover` extiende el popover de spartan con un input `side` (arriba, derecha, abajo, izquierda; cambia al lado opuesto si no hay sitio) y una separación de 6px. El de spartan solo abre abajo o arriba; se extiende sobrescribiendo `getAttachPositions()` en lugar de envolverlo, y un test comprueba que ese método sigue existiendo tras actualizar spartan.
- Tooltips, popovers y hover cards con los roles de cada tema; los tooltips se abren a los 300ms. Se adopta el **hover card** (un tooltip en el que se puede entrar con el puntero, para enlaces o botones).
- Reglas: popover sin flecha, 288px por defecto, lo escrito se pierde al cerrarlo; tooltip estrictamente informativo y nunca la única vía para llegar a la información.
- Los enlaces y los roles de la barra lateral siguen el tema (salvia en Café).
- Documentación: `tooltips-popovers.md`; sección 07 del HTML de diseño.
- Con esto los overlays quedan completos: un servicio (`NotificationService`) y tres conjuntos de reglas (notificaciones; modales; tooltips, popovers y hover cards).

### Reorganización de la documentación

- **Del glosario a `overlays.md`.** El glosario empezó como el punto único de terminología de los overlays, pensado para ampliarse a otras áreas. Al crecer pasó a recoger también reglas y decisiones (no hay `ModalService`, se usa spartan, la esquina de notificaciones es global…), así que se renombra a `overlays.md` y se reorganiza en componentes, terminología general, reglas y decisiones: el documento de referencia de todo lo relativo a los overlays.
- `docs/` se divide en `functional/` (qué es y cómo se usa cada cosa) y `tracking/` (qué se ha hecho y qué falta); `README.md`, `CLAUDE.md` y el nuevo `methodology.md` quedan en la raíz de `docs/`. Los ficheros se mueven en un commit propio, sin cambios de contenido, para que git siga su historial.
- Los problemas conocidos, repartidos entre este historial, `functional-overview.md`, `style-guide.md`, `notification-service.md` y el README, se reúnen en [known-issues.md](known-issues.md), con una sección de problemas cerrados que explican una decisión (p. ej. `npm install` en lugar de `npm ci` en CI).
- Los "Pasos siguientes" de este historial pasan a [next-steps.md](next-steps.md).
- `style-guide.md` se reescribe para los temas Café y Neon: cada rol de color con su variable CSS, su uso y su valor en cada tema.
- Se crea `methodology.md` con la metodología seguida en el backend y la del frontend.
- Se borra `prompt-builder.md` (el encargo original del builder del Prompt, sustituido por `notification-service.md`).
- `functional-overview.md` y `technical-reference.md` recogen los cambios de backend del 11/11.
- Primera revisión de problemas conocidos y pasos siguientes: se eliminan los ya resueltos o construidos; los problemas del frontend antiguo se marcan como obsoletos (_Deprecated (angular_old)_), a borrar junto con `angular_old/`, y se revisan antes de copiar nada de allí.
- `README.md` se actualiza al estado actual (Angular 22, Tailwind, spartan, árbol del nuevo `angular/`) y aclara que `SCHEMA_VERSION` se queda en 1 hasta que la app guarde datos reales. `CLAUDE.md` se reduce al contexto del proyecto, sus reglas y las peticiones del usuario, y remite al README para la estructura.
- `methodology.md` añade cómo se construyen los servicios del frontend: como en el backend, se discuten las necesidades, se acuerda una interfaz refinada en varias rondas y solo se implementa cuando no quedan huecos.

### Unificación de la app con el diseño

- El HTML de diseño es la fuente de verdad: `tailwind.css` adopta sus nombres de roles (`--dlg-bg`/`--dlg-fg`, `--toast-bg`/`--toast-fg`, `--raised*` para tooltips, `--overlay-muted`, `--dlg-focus-border`, `--dlg-cancel-bg`/`-fg`, `--dlg-field-fg`) y los roles que solo existían en el diseño (`--hover`, `--primary-hover`, `--secondary-border`/`-hover`, `--label-foreground`, `--highlight-*`, `--brand-2`, `--brand-softer`, `--brand-on`, `--on-semantic`, `--destructive-foreground`, `--dlg-caret`).
- Neon define su propia paleta de sobres: el décimo color pasa de tinta (invisible sobre las tarjetas de Neon) a papel, como en el diseño. `--brand-soft` de Neon y su fondo atenuado (45%) también se igualan al diseño.

---

## 16/11/2026 – 18/11/2026

### Gestión de errores

- Se diseña e implementa la gestión de errores de punta a punta; queda descrita en [error-handling.md](../functional/error-handling.md). Se toma como referencia ATRA (el proyecto Spring + Angular anterior, hecho sin IA), cuyo `@RestControllerAdvice` hacía en el backend lo que aquí hace el envoltorio de los handlers; su interceptor del frontend mostraba todos los errores y provocaba notificaciones duplicadas, lo que se evita aquí.
- **Backend.** Los servicios siguen lanzando `AppError(code)`, que ahora lleva también una gravedad (`warning` si el usuario puede corregirlo cambiando lo que hizo, `error` si falla el backend), con un valor por defecto por código en la tabla `ERROR_SEVERITY` de `shared/error-codes.ts`. `handle(channel, fn)` en `electron/ipc/ipc-utils.ts` sustituye a `ipcHandle()` y es la única forma de registrar un handler: cubre handlers síncronos y asíncronos y devuelve siempre un sobre `IpcResult` (`{ ok: true, data }` o `{ ok: false, code, severity }`, en `shared/ipc-result.ts`). Los errores de restricción de SQLite pasan a `CONSTRAINT_VIOLATION` (detectados por su `code`, no por el texto); cualquier otro se registra en el log con el error original y llega al renderer como `UNKNOWN`, sin detalles internos.
- `shared/interfaces.ts` declara ahora el sobre en los 77 métodos, para que lo que se lee sea lo que llega al renderer.
- **Frontend.** `ElectronService` desenvuelve el sobre en la propia promesa (`call()` + `unwrap()`): devuelve los datos o lanza el `AppError` con el código y la gravedad del backend, también si nadie se suscribe. `ErrorTextService` pasa a `text(code)` y `describe(error)`, sin la expresión regular que sacaba el código del mensaje de Electron; su tabla cubre todos los códigos (se añaden los cuatro que faltaban). `NotificationService.notifyError()` muestra un error capturado igual que el manejador global (toast o popup; tipo y título sobrescribibles).
- **Manejador global.** `AppErrorHandler` sustituye al `ErrorHandler` de Angular (con `provideBrowserGlobalErrorListeners()`): registra todo error no gestionado, muestra siempre los `AppError` y, de los errores propios del frontend, solo los de una lista de reglas (vacía por ahora); en desarrollo los muestra todos con el prefijo `Dev:`.
- **Logs.** Se adopta `electron-log` (`electron/logging.ts`): consola siempre y fichero en `<userData>/logs/main.log` si la app está empaquetada o se lanza con `--log-file`. El renderer reenvía sus errores al proceso principal por el puente del preload (`electron-log/preload`); no se usa `electron-log/renderer`, cuyo Proxy hace que cualquier `await` sobre él se quede colgado. Un fallo al arrancar se registra y se muestra en un cuadro de error nativo antes de cerrar la app.
- `UNKNOWN` y `BACKUP_FAILED` (`LOGGED_BY_BACKEND`) los registra ya el backend con su causa, así que el manejador global solo los muestra en la consola de DevTools, sin reenviarlos. Se recomienda (no es regla) que el código que gestiona un error lo escriba antes en consola.
- En el log, la consola muestra una línea por error (mensaje y primer frame de código propio) y el fichero la pila completa; en ambos se acortan las rutas (`electron/log-format.ts`). Los errores del renderer se etiquetan `[renderer]` y un `AppError` se envía solo como su código.
- Página de desarrollo `/test/errors`: un botón por cada camino que puede seguir un error, con lo que debería pasar y dónde mirarlo. Los casos del backend usan `dev:fail`, un canal que solo se registra si la app no está empaquetada.
- Nuevo [communication-flow.md](../functional/communication-flow.md): el flujo de una petición paso a paso, con diagrama de secuencia.
- Tests nuevos del envoltorio, del desenvolvido, del manejador global, de `notifyError`, de `dev:fail` y del formato de pilas.
- `angular_old/` deja de funcionar con el backend (espera valores sin sobre); queda anotado en la lista de obsoletos.
- `CLAUDE.md` añade ATRA como referencia y la regla de revisar `next-steps.md` antes de cada commit.

---

## 18/11/2026 – 19/11/2026

### Logs

- Se diseña e implementa el sistema de logs; queda descrito en [logging.md](../functional/logging.md). Sustituye al de los días anteriores, que solo registraba errores.
- **Un log, escrito por el proceso principal** con `electron-log`, envuelto en `electron/logging.ts` (el único fichero que lo importa). Cuatro niveles (`error`, `warn`, `info`, `debug`) y una guía de qué va en cada uno. Formato `[hora] [proceso] [nivel] (ámbito) texto`, con las columnas alineadas.
- **Umbrales y flags:** en desarrollo la consola escribe desde `debug`; empaquetada, desde `info`, más el fichero. `--log-console=<nivel>`, `--log-file[=<nivel>]` y `--log-detail` los cambian. En desarrollo el fichero va a `logs/` en la raíz del proyecto (ignorado por git). `readLogConfig` es una función pura, con tests.
- **Una clase `Logger` por proceso**, con un ámbito por clase o módulo (`new Logger('ipc')`), como los prefijos de ATRA o el `LoggerFactory` de Spring. Contrato común en `shared/logging.ts`. El del renderer (`core/logging/logger.ts`) escribe siempre en DevTools y envía al log principal los `error` y `warn` por defecto, nunca un `AppError` (ya lo registró el backend).
- **El envoltorio `handle()` registra todos los fallos**, con el canal, el tiempo y el error con su pila y su causa, al nivel de su gravedad; las llamadas correctas, en `debug`. También en `debug`: cada sentencia SQL (opción `verbose` de better-sqlite3) y cada navegación.
- **`AppError` acepta opciones:** `{ severity, cause, message }`. `cause` es un error capturado (la copia de seguridad ya no registra la causa por su cuenta); `message` dice qué encontró una comprobación. Ninguno sale del proceso principal. El log imprime la cadena de causas (`describeError`).
- **Gravedad según de quién es el error:** se clasifica cada código por tipo (`content`: lo hizo el usuario; `shape`: el frontend envió algo que no debía; `failure`: falló el backend) y por su equivalente HTTP. `ERROR_SEVERITY` se mantiene: `content` es `warning`; `shape` y `failure`, `error`. Criterio nuevo: cada código representa una regla del dominio; los genéricos llevan un mensaje que diga cuál.
- **No encontrado:** un id que no existe significa siempre datos desactualizados. Si el id venía del llamante, `*_NOT_FOUND`; si el backend lo leyó de sus propios datos, `INTEGRITY_CHECK_FAILED`. Los getters devuelven `null`; los handlers de `getById` lo convierten en `*_NOT_FOUND` (nuevos `CATEGORY_NOT_FOUND` y `TAG_NOT_FOUND`).
- **Códigos:** `INCORRECT_PARAMETERS` se divide en `PERIODSUMMARY_ALREADY_EXISTS`, `PERIODSUMMARY_PERIOD_EMPTY` e `INTEGRITY_CHECK_FAILED`. `envelopes.account_id` pasa a `NOT NULL` y desaparecen `ENVELOPE_NO_ACCOUNT` y `ENVELOPE_ORPHAN_DEFAULT`. `periodSummary:getByPeriod` devuelve `null` en vez de lanzar. Se quita `LOGGED_BY_BACKEND`; `RELEVANT_FRONTEND_ERRORS` pasa a `NOTIFIABLE_FRONTEND_ERRORS`, y se añade `IGNORED_FRONTEND_ERRORS`.
- La página `/test/errors` pasa a `/test/logging-and-errors`, con casos nuevos de errores (mensaje, causa, tipos) y del logger.
- Tests nuevos: flags, formato de línea, impresión de errores con causa, el `Logger` del renderer, `checkPeriod`.

---

## 22/11/2026 – 06/12/2026

### Reglas: inventario y decisiones

Trabajo de documentación previo a la implementación: qué reglas debe cumplir la base de datos y cómo se comprueban.

- [invariants-v1.md](../functional/invariants-v1.md) (22/11): cada regla con su código, las escrituras que pueden romperla y dónde se comprueba hoy, sacado del código y de los documentos.
- [invariants-v2.md](../functional/invariants-v2.md) (24/11): las mismas reglas por entidad y campo, como la definición de una tabla, incluidas las que no se comprueban en ningún sitio.
- Las dos se sustituyen (03/12) por [rules.md](../functional/rules.md) (qué reglas hay: por entidad y un inventario con cada código una vez) y [rules-enforcement.md](../functional/rules-enforcement.md) (cómo se comprueba cada una: servicio, base de datos o ambos). Criterio: las reglas protegen la integridad de los datos, no su sentido.
- Decisiones de dominio recogidas en [functional-overview.md](../functional/functional-overview.md): nombre de sobre único por cuenta, saldos iniciales fijos (la cuenta se crea con sus sobres y los saldos deben sumar el de la cuenta), borrar un sobre solo si nada lo usa y si no fusionarlo (`ENVELOPE_IN_USE`), la fusión de sobres (en [technical-reference.md](../functional/technical-reference.md), paso a paso), las categorías dejan de enlazar a un sobre.
- Códigos genéricos (`FIELD_REQUIRED`, `FIELD_FINAL`, `DUPLICATE`…) con detalles de entidad, campo y valor, en lugar de un código por campo.
- [logging.md](../functional/logging.md): los "tipos de error" pasan a ser de quién es el fallo (`user`, `frontend`, `backend`), ahora como columna del inventario de reglas; los detalles se registran tal cual.
- [implementation-plan.md](implementation-plan.md): fase 1, comprobar las reglas sobre los datos de hoy (transacciones, detalles de error, una regla de punta a punta, valores por defecto y entidad por entidad); fase 2, cambios en los datos (fechas de creación, saldos iniciales en sobres, fusión).

### Resúmenes de periodo

- Nuevo [period-summaries.md](../functional/period-summaries.md): cómo funciona hoy el motor de resúmenes (estados `dirtyState`, limpieza perezosa, cadena de saldos), con diagramas de secuencia.
- Se reproducen tres errores de saldo y borrado (capturas que borran ante cualquier error, anclas sobre resúmenes desactualizados, cadena rota al borrar un mes). Se corrige un cuarto: `periodSummary:create` no comprobaba su periodo.
- Se recogen las ideas de la reforma: quitar la limpieza perezosa, una fila por mes sin huecos hasta el mes actual, resúmenes creados al arrancar y al crear cuentas y sobres, y una fecha de creación para cuentas y sobres. Es el siguiente paso.

### Reglas: transacciones, detalles de error y primera regla en la base de datos

Primeros pasos del plan de [implementation-plan.md](implementation-plan.md) (1.1–1.3).

- **Una transacción por petición:** `DatabaseService.transaction` y el envoltorio `handle()` ejecuta cada handler dentro de una. Si la petición falla, no queda nada escrito; las transacciones propias de servicios y repositorios pasan a ser puntos de guardado dentro de ella. Quedan fuera `db:backup` y `dev:fail` (asíncronos) y `db:restore` (`ATTACH` no puede ir en una transacción).
- **Detalles de error:** `AppError` lleva `details` (lista de entidad, campo y valor) y `reason`. Cruzan el IPC en `IpcFailure` y van en el mensaje del error tras el código, así que el log los tiene (`FIELD_FINAL Movement.accountId=2`). El frontend construye el texto con una plantilla por código (`ErrorTextService`); sin detalles suficientes, usa el texto fijo del código.
- **Errores de SQLite traducidos a códigos** (`sqlite-errors.ts`): el texto de un trigger o el nombre de un `CHECK` (`CODIGO:Entidad.campo`) da su código; `NOT NULL` → `FIELD_REQUIRED`; `UNIQUE` → `DUPLICATE`; clave foránea → `REFERENCE_INVALID`; el resto, `CONSTRAINT_VIOLATION`, que pasa a gravedad `error`.
- **Códigos genéricos nuevos** (`FIELD_REQUIRED`, `FIELD_INVALID`, `FIELD_FINAL`, `DUPLICATE`, `ID_INVALID`…). `MOVEMENT_ID_INVALID` se sustituye por `ID_INVALID`, que ahora comprueban todos los handlers en cada id que reciben (`validId`).
- **Primera regla de punta a punta:** el campo `accountId` de un movimiento no puede cambiar. El servicio lo comprueba antes de escribir y un trigger de SQLite lo impide si algo se lo salta; las dos vías llegan al usuario con el mismo código y el mismo texto. Nuevo caso en `/test/logging-and-errors`.
- Tests nuevos: transacciones contra una base de datos real, la traducción de errores de SQLite, los ids, las plantillas del frontend.

---

## 07/12/2026

### Reglas: implementación del plan

Las dos fases de `implementation-plan.md`, una entidad cada vez. Qué reglas hay está en [rules.md](../functional/backend/rules.md); cómo se comprueba cada una, en [rules-enforcement.md](../functional/backend/rules-enforcement.md).

- **Patrón común:** cada regla se comprueba en el servicio antes de escribir (comprobaciones comunes en `checks.ts`) y en la base de datos (`CHECK`s con nombre `CODIGO:Entidad.campo` y triggers); las dos vías llegan al usuario con el mismo código. Los códigos por entidad y campo (`ACCOUNT_NAME_REQUIRED`, `TAG_NOT_FOUND`, la mayoría de `MOVEMENT_*`, `PERIODIC_*` y `COMPOUND_*`…) se sustituyen por los genéricos (`FIELD_REQUIRED`, `NOT_FOUND`, `DUPLICATE`, `FIELD_FINAL`, `REFERENCE_INVALID`, `REFERENCE_CROSS_ACCOUNT`…) con sus detalles; los que quedan tienen plantilla de mensaje en el frontend. Índices nuevos donde una comprobación o un borrado los necesitaba.
- **Valores por defecto:** la cuenta y la categoría por defecto pasan a una tabla `defaults` de una fila (en lugar de columnas `is_default`); el sobre por defecto de cada cuenta queda garantizado con una columna calculada única y una clave foránea diferida. Una base de datos con otro esquema no arranca y pide borrarla (sin migraciones mientras la versión sea 1).
- **Decisiones por entidad:**
  - Sobres: nombre único por cuenta (antes, en toda la app); el sobre por defecto no se desborda; nada se desborda hacia sí mismo ni hacia otra cuenta.
  - Transferencias: nunca se editan.
  - Movimientos: la cuenta la da la petición (decisión 2; antes, la cuenta por defecto). Los provisionales, siempre al final (`MOVEMENT_TENTATIVE_NOT_LAST`; el caso contrario queda como problema conocido). Reglas de conjunto: el servicio comprueba la entrada y el repositorio vuelve a sumar lo que escribe (decisión 7).
  - Compuestos y periódicos: la cuenta es final; una plantilla con instancias no se puede borrar; `PERIODIC_DATE_FUTURE` admite cualquier día del mes actual (decisión 5).
- **Fechas de creación** en cuentas y sobres, con `DATE_BEFORE_START`: nada se fecha antes de la creación de lo que lo contiene. La importación la adelanta si hace falta.
- **Saldos iniciales fijos:** la cuenta se crea con sus sobres, cuyos saldos iniciales deben sumar el de la cuenta (sin lista, recibe un sobre `Unassigned` con todo); un sobre creado después empieza en 0; ningún saldo inicial cambia después.
- **Fusión de sobres** (`envelope:merge`): A se fusiona en B, de la misma cuenta, que recibe sus saldos, asignaciones, transferencias y desbordamientos; una marca en `write_flags` permite a los triggers hacer las excepciones. Borrar un sobre ya no reasigna nada: se rechaza si algo lo usa (`ENVELOPE_IN_USE`). Cierra el problema de que borrar un sobre borraba sus transferencias.
- **Categorías sin sobre** (decidido el 25/11): desaparece `Category.envelopeId`.
- **Tipo `YearMonth`** (decidido el 28/11): un mes como un solo campo en compuestos y periódicos. Se descarta que las entidades nuevas lleven `id: null` (pensado el 24/11 para un único `save` por repositorio, idea abandonada).
- **Cierre:** probado en la app real con una carpeta de datos aparte. Se borran `implementation-plan.md` y los pasos previos de `rules.md`, `invariants-v1.md` e `invariants-v2.md` (en git, `b7e2adc`): primero una lista de reglas, luego por entidad y campo, y ahora separando qué reglas hay de cómo se comprueban. Los problemas conocidos reciben identificador (`KI-n`). Lo que queda pasa a los siguientes pasos: los códigos y la superficie IPC de los resúmenes con su reforma, y la interfaz de cuentas y sobres.

---

## 08/12/2026

### Reducir pendientes antes del siguiente paso

Arreglos pequeños para cerrar problemas conocidos y pendientes antes de redefinir la documentación y el flujo de trabajo:

- **Reactivar un periódico ya no se salta el mes actual** (`KI-13`): el cursor sube hasta el mes anterior y la generación normal se ocupa del actual. Se prefiere a generar el mes a mano porque reutiliza la generación existente.
- **`ElectronService` reconstruye las clases de dominio**: el frontend recibe objetos con sus métodos. Queda la mitad del backend (que los repositorios devuelvan las clases).
- **Abrir otra página cierra los diálogos**; si un modal tiene cambios sin guardar, pregunta antes.
- Otros: la importación comprueba los provisionales antes de abrir el selector (`KI-15`), `getAvailableBudget` devuelve `null` sin presupuesto (`KI-9`), los campos usan el fondo del tema, y `npm run start:sandbox` arranca la app con una base de datos aparte.

---

## 08/12/2026 – 16/12/2026

### Redefinir la documentación, las skills y el flujo de trabajo

La documentación había crecido sin un criterio claro: la misma información estaba en varios sitios y no siempre se sabía dónde apuntar algo nuevo. Antes de seguir con la app se define para qué sirve cada documento, cómo se trabaja y qué skills ayudan en cada paso. Solo cambia documentación y configuración; en el código de la app, solo las rutas a los documentos que menciona. Rama `feature/restructure-docs`.

- **Documentos:** cada uno tiene un propósito, escrito al principio del propio documento y en [docs-guide.md](../docs-guide.md), que también dice dónde va cada cosa. La distinción que más costó fue la de `current-work.md` (la tarea en curso) y `next-steps.md` (lo que viene después): lo ligado a la tarea actual va al primero, y lo independiente, al segundo. `functional/` se divide en `backend/`, `frontend/` y `shared/`, según dónde esté la lógica.
- **Sesiones** (`DEC-25`): hasta ahora, una misma conversación hacía de todo. Ahora una sesión orquestadora elige y revisa las tareas, y una sesión de trabajo distinta hace cada una. Se pasan el trabajo con archivos en `docs/temp/`.
- **Flujo de trabajo** ([methodology.md](../methodology.md)): un procedimiento para cada tipo de tarea (pantalla nueva, funcionalidad nueva, reforma de algo existente, pendientes), con los puntos en los que el usuario tiene que dar el visto bueno. El método de las fases anteriores se conserva al final, como registro.
- **Ramas** (`DEC-42`): cada tarea puede tener la suya, con commits pequeños, que se juntan en uno solo en `develop`. La versión ya solo sube en `develop`; si no, cada commit pequeño contaría como una versión.
- **`CLAUDE.md`:** pasa a la raíz del proyecto, para que se cargue al abrir cada sesión, y se recorta a lo que hace falta siempre. Las reglas de cada lado pasan a `electron/CLAUDE.md` y `angular/CLAUDE.md`. Se añaden cómo escribe el usuario y cómo responderle, que la documentación tiene que estar al día con el código en el mismo commit, y que nunca se hace push sin confirmarlo antes.
- **Memorias de Claude:** lo que seguía siendo válido se pasa a la documentación, porque ahí se puede revisar y queda en git. Entre otras cosas, las decisiones D1–D16 de los movimientos compuestos, que no estaban en ningún documento.
- **Skills** ([skills.md](../skills.md)): 17, en `.claude/skills/`. Primero se acordó la lista y después se escribieron. Cubren abrir y cerrar una sesión, especificaciones, planes, pantallas, cambios en el backend, comprobaciones, notas y commits. `/docs-check` incluye un script que comprueba enlaces, identificadores y canales IPC; al probarlo encontró un canal mal escrito en `API_CONTRACT.md`. Falta probarlas en una sesión real: será con la reforma de los resúmenes de periodo.
- **Decisiones** (`DEC-43`): se reúnen en [decisions.md](../decisions.md), con un identificador que citan los demás documentos. Hasta ahora los motivos se repetían en varios sitios o solo estaban en las conversaciones. Se revisan todas las anteriores: 25 se explican con sus alternativas, 18 quedan en una tabla de decisiones menores y las evidentes se dejan fuera. Este historial deja de repetir los motivos y cita el identificador.
- **La cuenta es un reflejo de la del banco:** al revisar las decisiones queda por escrito una regla que se daba por supuesta. Cada cuenta de la app representa una real, y su saldo al final de cada mes tiene que coincidir con el del banco. La app no puede comprobarlo, pero explica varias decisiones (`DEC-4`, `DEC-5`, `DEC-23`).

---

## 16/12/2026 – 23/12/2026

### Nuevo aspecto del dashboard (primera parte) y detalle de movimiento

El dashboard pasa al nuevo estilo (Café y Neon, spartan y los overlays compartidos) componente a componente, revisando cada uno con el usuario para ver si muestra algo útil. Solo frontend: lo que expone el backend se consulta en `API_CONTRACT.md`. Rama `feature/update-dashboard-style`.

- **Café pasa a ser el tema por defecto.** El dashboard tiene un selector temporal Café/Neon hasta que exista un ajuste de tema.
- **Tarjetas de cifras:** cinco tarjetas separadas con el aspecto de la guía de estilo, con el saldo destacado. Se probaron varias disposiciones y estilos de modal en una página de prueba con mandos, y se eligió: título arriba, cifra de 32px, y el desglose en un modal con banda arriba y abajo, con el total al final y la explicación en el pie. Las opciones descartadas se borraron con sus mandos: era cuestión de gusto, sin un motivo que valga la pena registrar.
- **Resumen de sobres:** la tarjeta de resumen del periodo pasa a ser una tabla de sobres con el flujo del mes, el saldo y el presupuesto restante, sobre la tabla de spartan. Un aviso marca lo que cambia si hay movimientos provisionales pendientes.
- **Provisionales y próximos:** mismo contenido con el nuevo estilo, botones de icono por defecto y `NotificationService` en vez de `window.confirm`.
- **Listas de movimientos:** a partir de un boceto del usuario, una tabla con columnas a elegir (la del dashboard) y una lista estrecha para otros sitios. Los provisionales tienen la fila teñida del color de aviso (se probó la intensidad con un control deslizante: 25% en Café, 20% en Neon); los anómalos, un punto; los de un grupo que cuenta en otro mes, en gris. Cada marca se explica en el tooltip del nombre, que también muestra el nombre entero si no cabe.
- **Detalle de movimiento:** a partir de otro boceto, un modal con todo lo que tiene un movimiento: concepto, importe, categoría, fecha, sobres (con el reparto si está dividido), etiquetas, el periódico o el grupo al que pertenece, si es anómalo y las notas (plegadas). Arriba, un aviso a todo lo ancho: los provisionales se confirman desde ahí, y los próximos (que aún no existen) se construyen en el frontend a partir de su periódico, porque la llamada que los crea solo admite cambiar fecha, importe y sobres. Se abre al pulsar una fila de la tabla o el botón «View» de provisionales y próximos. Editar y los enlaces aún no están hechos y lo dicen con un aviso.
- **Componentes de spartan nuevos:** tarjeta, tabla, desplegable (`collapsible`) y selector (`select`, que sustituye al hecho a mano), adaptados a los temas. El tooltip compartido ya no se vuelve a abrir al cerrar el diálogo que abrió su botón.
- **Gráficos** (`DEC-44`): se compararon las opciones (el de spartan sobre TanStack Charts, ApexCharts, ECharts, Chart.js o hacerlos propios) pensando también en los que se quieren más adelante (sankey, treemap, velas, cascada). Se elige TanStack Charts, usado directamente: el de spartan solo añade unas variables de tema, que se ponen en la hoja de estilos. Cada gráfico es un componente propio que recibe los datos de Financely, tiene sus selectores y construye el gráfico. Una página de prueba (`/test/charts`) muestra el donut y las barras apiladas nuevos junto a los hechos a mano, para compararlos antes de llevarlos al dashboard. Las opciones de aspecto (grosor, líneas de separación, totales, leyenda y su posición…) se probaron con mandos en esa página y, como gustaron, pasan a ser ajustes de cada gráfico, en un botón de engranaje de su cabecera, y se recuerdan. Los números sobre un color van en claro u oscuro, según cuál contraste más; lo decide el navegador en CSS, así que sigue al tema. Aprobado el aspecto, los nuevos sustituyen a los hechos a mano en el dashboard, y estos se borran con lo que solo usaban ellos.
- **Fuera el aspecto antiguo:** se borran el tema `paper` y los tokens antiguos (`styles.scss` entero), que ya no usaba nadie. Neon heredaba muchos valores de `paper`, así que ahora cada tema da valor a todos sus roles en su propio bloque. Comprobado comparando antes y después el valor de cada variable y una captura de cada página en los dos temas: sin cambios.
- **Cierre:** los botones de texto de provisionales y próximos quedan como opción del componente (`compact`), sin la casilla que servía para compararlos. Las tarjetas de cifras, la tabla de sobres y esa lista tienen documento de uso (`dashboard-cards.md`) y página de prueba común (`/test/dashboard-cards`, antes `/test/stat-card`). Al probar con pocos datos en la aplicación, el eje de las barras contaba medios movimientos: ahora los pasos son de al menos un movimiento o un euro. Un movimiento dividido cuenta en cada uno de sus sobres, también en el total de la barra (`DEC-45`). Confirmar, cancelar, recibir y omitir avisan con un toast al guardarse, y la tabla de sobres cede algo de ancho a esa lista.
- **Encontrado por el camino:** pulsar Intro sobre una fila provisional abría el detalle y, con la misma tecla, lo confirmaba, porque el foco pasa al botón de confirmar. Corregido. Editar un provisional debería confirmarlo, y los próximos no muestran las etiquetas que heredarían: anotados para revisar.
- **`/close` relee la conversación:** al llenarse el contexto de una sesión larga, la conversación se resume y lo que solo se dijo en el chat puede perderse. La conversación guardada sigue entera, así que `/close` relee ahora todos los mensajes del usuario (con un script) y comprueba que cada petición está hecha o anotada. Al probarlo en esta sesión salieron seis puntos sin anotar para el orquestador.
- **Revisión (23/12/2026):** la hace la sesión orquestadora, con el dashboard en un navegador y datos inventados. Corregido: los grupos ocultados con la leyenda pulsable seguían sin contar en los totales al cambiar de leyenda; en las barras, ocultar un grupo dejaba el resto flotando sobre el eje; pulsar Intro dos veces, o mantenerlo, sobre una fila provisional la confirmaba sin leerla (el detalle se abre ahora con el foco en el propio modal); y el script de `/close` no leía los mensajes escritos mientras Claude trabajaba. Queda pendiente que las cifras del mes cuenten los movimientos que la tabla muestra en gris (`KI-25`).

---

## 23/12/2026

### Datos de ejemplo y un backend para probar en el navegador

Antes de la biblioteca de componentes, que habrá que probar con datos, se renuevan los datos de ejemplo y se añade una forma de abrir la app con ellos en un navegador normal. Hasta ahora, sin Electron no se veía ningún dato, y tanto la sesión del dashboard como su revisión tuvieron que escribir un backend falso de usar y tirar.

- **Datos de ejemplo:** eran diez movimientos de abril y mayo de 2026, con un sobre de cada cosa y ninguna transferencia ni grupo. Ahora son catorce meses hasta el día de hoy (uno vacío), con dos cuentas, siete sobres (uno se pasa del presupuesto y otro llega a su tope y desborda), transferencias, periódicos y movimientos de todos los tipos, incluidos grupos que cuentan en este mes, en otro o en ninguno. Siempre son los mismos, y ninguno queda en el futuro: lo que este mes aún no ha llegado se fecha hoy, para que se vea todo incluso el día 1.
- **A través de los servicios:** antes se insertaban con SQL directo; ahora se crean como lo haría el usuario, así que pasan por todas las reglas y los desbordes ocurren de verdad. Para no toparse con el error conocido de los saldos (`KI-1`), los resúmenes se recalculan antes de empezar cada mes. Un test los genera en ocho fechas (día 1, 31, 29 de febrero, principios de enero…) y comprueba que cada saldo cuadra con sus movimientos. Generarlos dos veces ahora se rechaza; antes duplicaba los movimientos.
- **Los tests conservan los datos antiguos** como propios, porque quince archivos dependían de ellos. Al medir por qué tardaban tanto, resultó que cada escritura esperaba al disco: sin esa espera, que en una base de datos temporal no aporta nada, los tests del backend pasan de 136 a 25 segundos.
- **Backend en el navegador** (`npm run start:browser`, puerto 4300): se descarta mantener una copia escrita a mano, que tendría que repetir las reglas y los cálculos y seguir cada cambio. En su lugar se ejecuta el backend real sobre Node, sustituyendo solo lo que aporta Electron, y el `preload.ts` real en la página. La base de datos es temporal y nueva en cada arranque, así que no puede tocar la del usuario. Cómo funciona y en qué se diferencia de la app: [stand-in-backend.md](../functional/shared/stand-in-backend.md).
- **Encontrado por el camino:** el error de prueba «Database rule» dependía de que solo hubiera una cuenta; corregido. `start:sandbox` ya crea su carpeta si no existe (`KI-29`).
- **Revisión:** la hace la sesión orquestadora, en el navegador con el backend nuevo. Corregido: generar los datos de ejemplo sobre una base de datos con otros datos los mezclaba y cambiaba el presupuesto del sobre por defecto; ahora se rechaza. La decisión de usar el backend real queda en `DEC-46`. En el flujo de trabajo, `/close` espera a que no quede nada abierto, y el informe es definitivo.

---

## 28/12/2026

### Biblioteca de componentes, parte 1: selectores y filtros

Primera de las cinco partes de la biblioteca de componentes, que se construye a partir de los dibujos del usuario antes de hacer páginas nuevas. Cada pieza se revisa con él, se prueba en varias versiones en `/test/selectors` y se queda la que elige. Rama `feature/component-library`.

- **Selector de mes:** «August 2026», con flechas opcionales, sobre el de spartan. Se descarta la forma corta («August '26»). El de spartan se abría en los años y se vaciaba al pulsar el mes elegido: ahora se abre en los meses y lo conserva.
- **Selector en el que se escribe:** filtra las opciones mientras se escribe en el propio campo, y muestra seis además de las fijas. El número es una constante, porque puede acabar siendo una preferencia. Se descarta escribir en un cuadro dentro de la lista.
- **Selector múltiple** (sobres, categorías o etiquetas): lo elegido se ve debajo, en fichas que se tachan al pasar el ratón y se quitan al pulsarlas. Se compararon con las de spartan, que van dentro del campo, y con otras dos formas de avisar de que se quitan (una × y el color rojo). «All» significa no filtrar. La ficha es la de las etiquetas, que ahora admite cualquier nombre y color.
- **Panel de filtros:** dos disposiciones, una ancha en tres filas y otra en una columna con desplazamiento, que era la idea original del usuario. Se descarta una intermedia de dos columnas. La columna tiene secciones que se pliegan, con el desplegable de spartan que ya se usaba en el detalle de movimiento; una sección plegada dice cuántos filtros tiene, para que nada filtre sin que se vea. El panel no sabe si está en un modal o en un popover: avisa al aplicar y al cancelar, y lo cierra quien lo abrió. Se añade un rango de importe, que no estaba en el dibujo.
- **Fechas por meses:** el filtro va de mes a mes, no de día a día, porque los días de los movimientos no siempre son fiables y los meses sí.
- **Backend:** `MovementFilter` admite varios sobres y varias categorías. En el resumen, un movimiento dividido cuenta la suma de lo que va a los sobres filtrados, y una sola vez. El texto se compara sin distinguir mayúsculas ni tildes, también en «exacto», que hasta ahora las distinguía. `getAll` devuelve los movimientos en un orden fijo: antes dependía del índice que usara SQLite, y el filtro nuevo lo cambiaba.
- **Encontrado por el camino:** en el combobox de spartan, Intro podía elegir una opción que ya no estaba a la vista, un segundo Intro quitaba lo recién añadido, y Escape con la lista cerrada vaciaba el campo. Corregido en los componentes propios y explicado en [selectors.md](../functional/frontend/selectors.md). Quedan anotados que un popover no se encoge si no cabe en la ventana y que el resumen de un filtro redondea a meses completos.

---

## 29/12/2026

### Biblioteca de componentes, parte 2: movimientos

Las listas y el detalle ya estaban hechos y se dejan como están. Lo nuevo es el formulario para crear y editar movimientos, y lo que le faltaba al backend para guardarlo de una vez. Nada está conectado aún a una página: se prueba en `/test/movement` y `/test/movement-form`.

- **Tarjeta de movimiento:** la fila de la lista estrecha pasa a ser un componente propio, y la lista se compone de ellas. Las filas de las dos listas y la tarjeta abren su movimiento.
- **Movimientos divididos:** siguen siendo una sola fila. Si la lista es solo de algunos sobres, se ve únicamente la parte que va a ellos, con «+2» para indicar que está en otros dos. Se descartan un icono y mostrar también el importe completo.
- **Formulario:** se comparó con las etiquetas encima de los campos y al lado, ancho y estrecho. La idea original del usuario era que los textos del detalle se convirtieran en campos, lo que encajaba mejor con las etiquetas al lado; al ver el detalle transformarse en cada versión, eligió ponerlas encima, porque es más estrecho y se parece a los demás formularios. El tipo (gasto o ingreso) y el signo del importe van siempre juntos: cambiar uno cambia el otro. Un reparto que no cuadra dice cuánto falta o sobra. Crear un grupo desde aquí se deja para la parte de los grupos.
- **Del detalle al formulario:** un modal no puede abrir otro, así que uno sustituye al otro en la misma ventana. Cancelar, la × y Escape vuelven al detalle; pulsar fuera lo cierra todo. Si hay cambios, se pregunta antes.
- **Provisionales:** guardar los cambios de uno también lo confirma, y el formulario lo avisa. Eran dos llamadas que podían quedarse a medias; ahora es una (`KI-27`), que por dentro llama a la de confirmar para que siga siendo la única forma de hacerlo.
- **Próximos:** al principio, los cambios volvían al detalle y se recibía desde ahí. No quedaba claro si editarlo ya lo creaba, así que ahora guardarlo lo crea, tras confirmar el importe, la fecha y los sobres. Si aún no ha llegado su día, la fecha empieza en hoy.
- **Backend:** las etiquetas se guardan con el movimiento, en la misma llamada. Los nombres sugeridos son solo los de la cuenta, sin distinguir mayúsculas ni tildes, con los más usados primero: así los gastos que se repiten sin ser periódicos, como la compra, acaban con el mismo nombre. Se cuentan en cada búsqueda, sin guardar nada: unos 2 ms con 2.000 movimientos y 90 ms con 100.000.
- **Encontrado por el camino:** las filas de la tabla no mostraban dónde estaba el foco del teclado, la flecha de los selectores era una parada más del tabulador y escribir en el campo de fecha añadía texto en vez de sustituirlo. Corregido.

### Biblioteca de componentes, parte 3: movimientos periódicos

El detalle con un calendario del año, el formulario para crear y editar, y lo que necesitaban del backend. Como en las partes anteriores, nada está conectado aún a una página: se prueba en `/test/periodic-movement`.

- **Calendario del año:** cada mes dice si el movimiento llegó, si está por confirmar, si no lo hubo o si aún no toca, y al pulsarlo se abre. Se eligió ponerlo al lado de los datos, en cajas y sin leyenda, frente a debajo o con el fondo teñido. Para los meses con varios se probaron el morado, el verde con el número y el doble tick: se queda el doble tick verde con el número.
- **Mes de un movimiento:** el calendario se guía por la fecha. Si se pasa el de junio al 1 de julio, junio aparece sin movimiento y julio con dos. Se acepta por ahora; queda anotado si debería impedirse.
- **Detalle:** se puede pausar, reactivar, editar y borrar. Borrar está siempre a la vista, desactivado mientras tenga movimientos y con un tooltip que dice por qué. Al cerrar un movimiento abierto desde el calendario se vuelve al periódico, en la misma ventana, igual que el formulario vuelve al detalle.
- **Empezar en el pasado:** se puede elegir un mes de inicio anterior, y los movimientos hasta hoy se crean ya confirmados; el formulario avisa antes de cuántos y entre qué fechas. Si un movimiento provisional anterior de la cuenta lo impide, se pregunta si crearlos todos como provisionales o no crear nada. El mes de inicio no puede ser futuro ni cambiarse después: al editar solo se muestra.
- **Backend:** los movimientos se pueden filtrar por periódico y por grupo. El inicio en el pasado usa el mismo código que pone la app al día al arrancar, que ahora lee los resúmenes antes de cada mes, así que ya no provoca uno de los errores conocidos de los saldos (`KI-1`). El arreglo se hizo porque era sencillo: los resúmenes se van a rehacer.
- **Campos compartidos:** el importe y el reparto entre sobres salen del formulario de movimientos a componentes propios, que usan los dos formularios.
- **Fuera de esta parte:** la lista completa de periódicos se hará con la página que la contenga, y el formulario no avisa de un nombre repetido hasta que el backend lo rechaza al guardar (queda como error conocido).

### Modales unos sobre otros y selector de movimientos

En una sesión aparte, en paralelo a la parte 4 (grupos), que necesita las dos cosas: el formulario de un grupo tiene que abrir otra ventana para elegir sus movimientos.

- **Modales apilados:** hasta ahora solo podía haber uno abierto, y abrir otro daba un error. Era una regla propia, para no tener que llevar la cuenta de varios, pero spartan ya los apila. Ahora uno se abre sobre otro y solo se puede cerrar el de arriba; intentar cerrar uno tapado desde el código da un error. Al cambiar de página se cierran todos, preguntando una sola vez si alguno tiene cambios. La decisión queda en `DEC-47`. Los detalles que se convierten en su formulario siguen haciéndolo en la misma ventana.
- **Selector de movimientos:** los filtros a la izquierda y los movimientos que los cumplen a la derecha. Para elegir uno, al pulsarlo se cierra; para elegir varios, cada pulsación lo selecciona o lo quita, y lo seleccionado se ve en su propia lista aunque el filtro ya no lo incluya. Muestra los 30 más recientes, en vez de una lista sin fin: para el resto están los filtros.
- **Dónde va lo seleccionado:** se probaron cuatro sitios, dentro de la columna de la lista o en una fila propia, y encima o debajo. El usuario eligió la columna, debajo.
- **Qué se puede elegir** lo decide quien lo abre: el selector muestra lo que recibe y devuelve lo seleccionado.
- **Ver el detalle desde el selector:** no se puede por ahora, porque pulsar ya selecciona. Se descartó el doble clic: habría que retrasar cada pulsación para distinguirlos, y no tiene equivalente con el teclado.
- **Color de lo seleccionado:** el de información, suave y con una barra a la izquierda. Más fuerte, los importes se leían mal.

### Biblioteca de componentes, parte 4: grupos

El detalle de un grupo (movimiento compuesto), el formulario para crearlo y editarlo, y el selector para añadir un movimiento a uno que ya existe. Nada está conectado aún a una página: se prueba en `/test/group`. En pantalla se llama «grupo», que se entiende mejor; en el código y la documentación sigue siendo «compound».

- **Detalle:** se comparó la tabla de movimientos con la lista estrecha al lado de los datos, y los sobres en fichas o como texto. Se quedan la tabla y las fichas. Un movimiento se abre en la misma ventana y al cerrarlo se vuelve al grupo. Borrar pregunta si se borran también los movimientos, sin marcar; la especificación decía marcado.
- **Formulario:** añade al dibujo las notas y «cancelable». Los movimientos se eligen con el selector de la sesión anterior o se crean con su propio formulario, que se abren encima. Los creados ahí no existen hasta que se guarda el grupo, y el formulario lo avisa: al salir se puede perderlos, guardarlos sueltos o volver.
- **Mes en que cuenta:** el formulario solo ofrece los meses de sus movimientos, o ninguno. El backend sigue aceptando cualquiera. Si al quitar un movimiento el mes elegido se queda sin ninguno, pasa al más temprano y se avisa.
- **Guardar una edición:** los datos del grupo y sus movimientos iban en llamadas distintas, y si fallaba una quedaba a medias. Ahora es una sola (`compound:saveEdit`), todo o nada. `compound:update` sigue siendo solo para los datos propios del grupo, y hay llamadas para añadir, crear o quitar varios movimientos a la vez. Los creados en un grupo ya pueden llevar etiquetas.
- **Desde un movimiento:** su detalle tiene dos enlaces, «Create group» y «Add to existing group». Al usuario no le convencen del todo; se dejan para probarlos.
- **Selector de grupos:** una lista con búsqueda por nombre, sin más filtros por ahora. Para ver qué hay en cada grupo se probaron tres formas: al lado de la lista, al pasar el ratón y en una confirmación. El usuario eligió la primera, que mantiene las dos columnas del selector de movimientos.
- **Anual y cada mes:** al hacer el formulario se vio que «sin mes» no hacía lo que se pretendía. La idea era que un grupo sin mes, como unas vacaciones, perteneciera al año: que no contara en ningún resumen mensual y se viera en gris. Lo que hacía era contar cada movimiento en su mes, que también es válido. Ahora son dos opciones distintas, «Yearly» y «Each month» (el nombre «No month» confundía), y el formulario explica debajo la que está elegida. Se guarda en una columna nueva (`is_yearly`). Los resúmenes anuales, donde contarían los primeros, quedan entre los próximos pasos.
- **Encontrado por el camino:** al deshacerse un grupo cancelable por quitarle un movimiento, no se actualizaba el resumen de su sobre. Corregido. Al borrar un movimiento pasa algo parecido, pero se deja para cuando se rehagan los resúmenes.

## 30/12/2026

### Biblioteca de componentes, parte 5: resúmenes

Las tarjetas de cifras que faltaban, el resumen de un mes y el de unos movimientos cualesquiera. Con esto termina la biblioteca. Nada está conectado aún a una página: se prueba en `/test/summaries` y `/test/dashboard-cards`.

- **Tarjetas de cifras:** a la grande del panel se añaden una sencilla (en una o dos líneas, lisa o con fondo) y una que se despliega. Se quedan todas las variantes como opciones, para elegir al diseñar las páginas; las que no se usen se borrarán entonces. La franja de color es recta y su color lo decide quien la usa.
- **Tabla de sobres:** puede llevar una fila con el total, siempre visible abajo. Es la vista de varios sobres que estaba dibujada, así que no se ha hecho otra.
- **Resumen básico:** entradas, salidas y total, con sus medias. El título sale de los filtros: el único que haya («Groceries, May – Dec 2026») o «search results» si hay varios, y al pulsarlo se ven todos.
- **Resumen del mes:** se compararon cinco versiones y se quedan dos. En la lista, el flujo de caja, el presupuesto y las transferencias se abren por separado; al abrirse, el resultado pasa a la lista y se ve cuántos movimientos hay de cada tipo. En columnas se ve todo a la vez, y la cabecera tiene el saldo inicial, el cambio y el final. Se descartaron la primera versión dibujada, que era la lista abierta, y las hechas con tablas, que repetían las columnas en más espacio.
- **Presupuesto:** lo que queda va en verde si no se ha superado y en rojo si sí; lo gastado, en el color del texto, porque en verde repetía el importe que ya sale en rojo en el flujo de caja. El saldo restante, que estaba en el dibujo, se quitó por estar ya en la cabecera.
- **Decimales:** cada resumen los puede mostrar o no; sin ellos, el importe completo se ve al pasar el ratón.
- **Backend:** de las transferencias solo se guardaba el neto, sin que constara el motivo. Ahora el resumen guarda las mismas cifras que de los movimientos, y también cuántos de unos y otras son entradas. Las tablas cambian, así que hay que volver a crear la base de datos.
- **Encontrado por el camino:** el resumen de una búsqueda sin fechas solo cubre el mes actual, mientras que la lista muestra todo. Queda anotado para resolverlo antes de conectarlo.

## 31/12/2026

### Los movimientos anómalos y el presupuesto

Al cerrar la parte 5 se vio que el presupuesto contaba los gastos anómalos, tanto en el resumen nuevo como en el panel, en contra de `DEC-29`.

- **Lo que se pensó:** el usuario propuso primero que contaran, y que al marcar un movimiento como anómalo se ofreciera una transferencia desde el sobre por defecto para compensarlo. Sin un campo que los uniera, había que buscarla al desmarcarlo, y también al borrar o editar el movimiento. La alternativa, que los asumiera el sobre por defecto, cambiaba su saldo por movimientos que no son suyos. Se descarta esta última, y la transferencia queda como idea para más adelante.
- **La conclusión:** `DEC-29` tenía razón. Una compra grande sale de los ahorros y no dice nada de cómo va el mes, así que por defecto no gasta presupuesto; pero ha ocurrido, así que el usuario puede incluirla. Al saldo de su sobre le afecta siempre, y si se queda corto, el usuario hace la transferencia que quiera.
- **Lo que cambia:** en el resumen del mes, la casilla afecta también al presupuesto, está marcada al principio y dice cuántos hay («Exclude 1 anomalous movement»). El presupuesto del panel tampoco los cuenta.

### Revisión de la biblioteca de componentes

La sesión orquestadora revisa las cinco partes y el selector de movimientos juntas, en vez de una a una.

- **Corregido:** al crear un periódico que empieza en el pasado, si un movimiento provisional anterior impedía crear los suyos confirmados, la app ofrecía crearlos todos como provisionales. Los de meses anteriores quedaban antes de otros ya confirmados, y desde entonces no se podía añadir ninguno confirmado en esos meses. Ahora solo son provisionales los que van desde el mes de ese primer provisional; los anteriores se crean confirmados.
- **Comprobar los saldos con cambios al azar:** un test nuevo hace cambios al azar y, tras cada uno, compara cada resumen con la suma de sus movimientos. Encontró que mover un movimiento a un mes sin resumen, o un ingreso a cualquier otro mes, también provoca uno de los errores conocidos (`KI-1`). Nació como prueba de usar y tirar durante la revisión, y el usuario pidió dejarlo con los demás. Lo que hoy falla queda fuera de la prueba normal, en otra que espera ese fallo y avisará cuando se arregle al rehacer los resúmenes.
- **Decisiones:** quedan recogidas de `DEC-48` a `DEC-54`, y se amplía `DEC-29`. Los grupos anuales, la más importante, en `DEC-48`.
- **Orden:** los resúmenes por periodo pasan a ser lo siguiente, porque el usuario ya está pensando en cómo deberían funcionar. Después, una necesidad nueva: grupos de un solo movimiento para el dinero que le deben, como una compra hecha para un familiar que aún no la ha pagado.
- **Forma de trabajar:** lo que el usuario pide apuntar en una sesión de trabajo va a su `current-work.md`, y cada tarea tiene un solo informe aunque se haga por partes. También se añaden a los skills varios pasos que faltaban, como buscar en las decisiones antes de programar un cálculo, que habría evitado el error del presupuesto.
