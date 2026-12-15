# Communication flow

What happens, step by step, when the renderer asks the backend for something. The layers themselves
(component → `ElectronService` → preload → handler → service → repository) are in the README,
_Electron / IPC architecture_. What happens when something fails, and what gets logged, is in
`error-handling.md`.

## Step by step

Example: a component loads the accounts.

1. **The component calls `ElectronService`**: `this.api.getAccounts()`.
2. **`ElectronService` calls the preload**, `window.accounts.getAll()`, which calls
   `ipcRenderer.invoke('account:getAll', …args)`. `invoke` returns a Promise **straight away**, before
   the backend has done anything; that Promise settles later, when the answer arrives. The request is
   sent now, whether or not anyone ever subscribes.
3. **`ElectronService.call()` prepares the answer and returns at once.** It attaches `unwrap` to the
   Promise (`request.then(unwrap)`: a new Promise that will hold the data, or reject with an error) and
   turns that into an Observable with `from()`. The component gets the Observable and subscribes;
   nothing has been emitted yet.
4. **The arguments cross IPC** by structured clone: plain data only (objects, arrays, `Date`, `Map`…);
   functions and class methods don't survive.
5. **The main process runs the handler.** `handle()`'s wrapper (`electron/ipc/ipc-utils.ts`) receives
   `(event, ...args)` and calls the handler registered for that channel. The handler turns incoming
   wire types into domain classes where needed (`Account.from(arg)`) and calls the service.
6. **The service does the work** (validation, repositories, SQL) and returns a value: an `Account`, an
   array, a number… Or it throws.
7. **The wrapper wraps the outcome** in an envelope, `IpcResult`: `{ ok: true, data }`, or
   `{ ok: false, code, severity, details?, reason? }` if something was thrown (the request ran in one
   transaction, which is rolled back).
8. **The envelope crosses back** by structured clone. A domain object arrives as plain data: an
   `Account` reaches the renderer as an `AccountT`, without its methods.
9. **The Promise from step 2 resolves with the envelope, and `unwrap` runs**: on `ok: true` it returns
   `data`; on `ok: false` it throws an `AppError` with the code, severity and details, so the Promise from step
   3 rejects.
10. **The Observable emits**: the data (and completes), or the `AppError`. The component's `next`
    callback gets the accounts, or its `error` callback gets the error (with no `error` callback, the
    global ErrorHandler does: `error-handling.md`).

So the component never sees the Promise or the envelope: it gets an Observable of the plain data,
created at step 3 and filled at step 10.

## Sequence diagram

```mermaid
sequenceDiagram
    autonumber
    participant C as Component
    participant ES as ElectronService
    participant P as Preload<br/>(window.accounts)
    participant W as handle() wrapper<br/>(main process)
    participant S as Service

    C->>ES: getAccounts()
    ES->>P: window.accounts.getAll()
    P->>W: ipcRenderer.invoke('account:getAll')
    P-->>ES: Promise (pending)
    ES-->>C: Observable (nothing emitted yet)
    C->>C: subscribe()
    W->>S: handler calls accountService.getAll()
    alt success
        S-->>W: Account[]
        W-->>P: { ok: true, data } (structured clone)
        P-->>ES: Promise resolves with the envelope
        ES->>ES: unwrap → data
        ES-->>C: Observable emits AccountT[], completes
    else the service throws
        S--xW: throw AppError(code) / any Error
        W-->>P: { ok: false, code, severity }
        P-->>ES: Promise resolves with the envelope
        ES->>ES: unwrap throws AppError(code, severity)
        ES--xC: Observable errors (see error-handling.md)
    end
```
