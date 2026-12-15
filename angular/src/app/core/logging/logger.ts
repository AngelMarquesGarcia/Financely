import { AppError } from '@shared/error-codes';
import type { LoggerApi, LogLevel, LogOptions } from '@shared/logging';

export interface RendererLogOptions extends LogOptions {
  /**
   * Also write it to the main log. Default: true for error and warn, false for info and debug;
   * false whenever the error is an AppError (the backend logged it), unless set to true here.
   */
  send?: boolean;
}

/** Which levels go to the main log when the call doesn't say. */
const DEFAULT_SEND: Record<LogLevel, boolean> = {
  error: true,
  warn: true,
  info: false,
  debug: false,
};

const CONSOLE: Record<LogLevel, (...data: unknown[]) => void> = {
  error: (...data) => console.error(...data),
  warn: (...data) => console.warn(...data),
  info: (...data) => console.info(...data),
  debug: (...data) => console.debug(...data),
};

/**
 * The renderer's logger (docs/functional/shared/logging.md). Each class or module creates its own, once,
 * with its scope: `private readonly log = new Logger('AccountPage')`. Named by hand: class names
 * are minified in production builds. Anyone can use it; any entry is prefixed `(AccountPage)`.
 *
 * Every entry is printed to the DevTools console (its own level filter hides what you don't want),
 * with the Error itself, so DevTools shows its stack mapped to the .ts sources. Entries that are to
 * be sent also go to the main process's log, over `window.__electronLog` (the bridge our preload
 * exposes with `import 'electron-log/preload'`), labelled `[renderer]`. Outside Electron (plain
 * `ng serve`) there's no bridge, so it only prints.
 *
 * Not `electron-log/renderer`: its logger is a Proxy that answers any property with a log function,
 * `then` included, so anything that awaits it (e.g. Vitest loading the module) hangs.
 */
export class Logger implements LoggerApi<RendererLogOptions> {
  constructor(readonly scope: string) {}

  error(error: unknown, options?: RendererLogOptions): void;
  error(message: string, error?: unknown, options?: RendererLogOptions): void;
  error(...args: unknown[]): void {
    this.write('error', args);
  }

  warn(error: unknown, options?: RendererLogOptions): void;
  warn(message: string, error?: unknown, options?: RendererLogOptions): void;
  warn(...args: unknown[]): void {
    this.write('warn', args);
  }

  info(error: unknown, options?: RendererLogOptions): void;
  info(message: string, error?: unknown, options?: RendererLogOptions): void;
  info(...args: unknown[]): void {
    this.write('info', args);
  }

  debug(error: unknown, options?: RendererLogOptions): void;
  debug(message: string, error?: unknown, options?: RendererLogOptions): void;
  debug(...args: unknown[]): void {
    this.write('debug', args);
  }

  log(level: LogLevel, message: string, error?: unknown, options?: RendererLogOptions): void {
    this.write(level, [message, error, options]);
  }

  /** Prints to DevTools, then forwards to the main log if it's to be sent. */
  private write(level: LogLevel, args: unknown[]): void {
    const { message, error, options } = parseArgs(args);
    const hasError = error !== undefined;
    const text = message === undefined ? `(${this.scope})` : `(${this.scope}) ${message}`;
    CONSOLE[level](...(hasError ? [text, error] : [text]));

    const send =
      error instanceof AppError ? options?.send === true : (options?.send ?? DEFAULT_SEND[level]);
    if (!send) return;
    const data: unknown[] = [];
    if (message !== undefined) data.push(message);
    if (hasError) data.push(toLoggable(error));
    // processType: so the main log labels it [renderer] (it'd default to the receiving process).
    window.__electronLog?.sendToMain({
      data,
      level,
      scope: this.scope,
      variables: { processType: 'renderer', detailed: options?.detailed === true },
    });
  }
}

/** A string first: `(message, error?, options?)`; otherwise `(error, options?)`. */
function parseArgs(args: unknown[]): {
  message?: string;
  error?: unknown;
  options?: RendererLogOptions;
} {
  if (typeof args[0] === 'string') {
    return {
      message: args[0],
      error: args[1],
      options: args[2] as RendererLogOptions | undefined,
    };
  }
  return { error: args[0], options: args[1] as RendererLogOptions | undefined };
}

/**
 * IPC can't carry an Error intact: send its stack (which starts with name and message). An AppError
 * is sent as just its code: its stack always points at ElectronService's unwrap, which says nothing.
 */
export function toLoggable(value: unknown): unknown {
  if (value instanceof AppError) return `AppError: ${value.code}`;
  return value instanceof Error ? (value.stack ?? `${value.name}: ${value.message}`) : value;
}
