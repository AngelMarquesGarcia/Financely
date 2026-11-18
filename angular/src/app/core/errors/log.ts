import { AppError } from '@shared/error-codes';

/**
 * The renderer's logger: prints to the DevTools console and forwards to the main process, which
 * writes the app's single log (electron/logging.ts). Forwarding uses `window.__electronLog`, the bridge
 * our preload exposes (`import 'electron-log/preload'`). Outside Electron (plain `ng serve` in a
 * browser) there's no bridge, so it only prints.
 *
 * Not `electron-log/renderer`: its logger is a Proxy that answers any property with a log function,
 * `then` included, so anything that awaits it (e.g. Vitest loading the module) hangs.
 */
export const log = {
  error(...data: unknown[]): void {
    console.error(...data);
    // processType: so the main log labels it [renderer] (it'd default to the receiving process).
    window.__electronLog?.sendToMain({
      data: data.map(toLoggable),
      level: 'error',
      variables: { processType: 'renderer' },
    });
  },
};

/**
 * IPC can't carry an Error intact: send its stack (which starts with name and message). An AppError
 * is sent as just its code: its stack always points at ElectronService's unwrap, which says nothing.
 */
function toLoggable(value: unknown): unknown {
  if (value instanceof AppError) return `AppError: ${value.code}`;
  return value instanceof Error ? (value.stack ?? `${value.name}: ${value.message}`) : value;
}
