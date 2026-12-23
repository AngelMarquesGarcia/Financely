import path from 'node:path';
import log from 'electron-log/main';
import type { LogMessage } from 'electron-log';
import {
  isLogLevel,
  LOG_LEVELS,
  passesThreshold,
  type LoggerApi,
  type LogLevel,
  type LogOptions,
} from '@shared/logging';
import { describeValue, isStack } from './log-format';

/**
 * The main process's logging, a thin layer over electron-log (docs/functional/shared/logging.md). Only this
 * file imports electron-log: everything else uses `Logger`.
 *
 * - Outputs: the terminal console and, when the app is packaged or launched with `--log-file`, a
 *   file (rotated past 1 MB to `main.old.log`). Thresholds from the flags (`readLogConfig`).
 * - Entries from the renderer arrive over electron-log's own IPC channel (our preload imports
 *   `electron-log/preload`) and are written like the main process's own.
 * - Also logged: errors thrown outside a request (`startCatching`, no dialog) and Electron's own
 *   events (`eventLogger`: a crashed renderer, an unresponsive window…).
 *
 * Lines read `[time] [process] [level] (scope) text`, every column padded to its widest value.
 */

/** The project root (the app.asar when packaged): stripped from paths in logged stacks. */
export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const ROOT_PREFIX = PROJECT_ROOT + path.sep;

export interface LogConfig {
  console: { level: LogLevel; detailed: boolean };
  /** null: no file. The file is always detailed. */
  file: { level: LogLevel; path: string } | null;
  /** Flags that couldn't be read; warned about once logging is set up. */
  problems: string[];
}

/**
 * From the flags and whether the app is packaged; the defaults are logging.md's thresholds table.
 * - `--log-console=<level>`: the console's threshold (dev `debug`, packaged `info`).
 * - `--log-file[=<level>]`: write the file in dev too (packaged always does), at `info` by default.
 *   In dev it goes to the project's `logs/` (gitignored); packaged, to `<userData>/logs/`.
 * - `--log-detail`: the console prints whole stacks, as the file does.
 */
export function readLogConfig(
  argv: string[],
  isPackaged: boolean,
  dirs: { userData: string; projectRoot: string },
): LogConfig {
  const problems: string[] = [];
  /** undefined: absent; '': present without a value. */
  const flag = (name: string): string | undefined => {
    const arg = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
    if (arg === undefined) return undefined;
    const eq = arg.indexOf('=');
    return eq < 0 ? '' : arg.slice(eq + 1);
  };
  const levelOf = (name: string, fallback: LogLevel): LogLevel => {
    const value = flag(name);
    if (!value) return fallback;
    if (isLogLevel(value)) return value;
    problems.push(`--${name}=${value} isn't a level (${LOG_LEVELS.join(', ')}): using ${fallback}`);
    return fallback;
  };

  const logFile = isPackaged || flag('log-file') !== undefined;
  return {
    console: {
      level: levelOf('log-console', isPackaged ? 'info' : 'debug'),
      detailed: flag('log-detail') !== undefined,
    },
    file: logFile
      ? {
          level: levelOf('log-file', 'info'),
          path: path.join(isPackaged ? dirs.userData : dirs.projectRoot, 'logs', 'main.log'),
        }
      : null,
    problems,
  };
}

let current: LogConfig | null = null;

/** Once, at startup: outputs, format, rotation, startCatching(), eventLogger, renderer entries. */
export function initLogging(config: LogConfig): void {
  current = config;
  log.initialize({ preload: false }); // our preload imports electron-log/preload itself

  log.transports.console.level = config.console.level;
  log.transports.console.transforms = [toLine(config.console.detailed)];
  const file = config.file;
  if (file) {
    log.transports.file.level = file.level;
    log.transports.file.resolvePathFn = () => file.path;
    log.transports.file.transforms = [toLine(true)];
  } else {
    log.transports.file.level = false;
  }
  // Sends main entries to the renderer, for electron-log/renderer's console; we don't use it.
  // Absent outside Electron (the stand-in backend).
  if (log.transports.ipc) log.transports.ipc.level = false;

  log.errorHandler.startCatching({ showDialog: false });
  log.eventLogger.startLogging({ scope: 'electron' });

  const self = new Logger('logging');
  for (const problem of config.problems) self.warn(problem);
}

/** True if some output writes `level` (e.g. to skip building debug text nobody sees). */
export function logsAt(level: LogLevel): boolean {
  if (!current) return false;
  return (
    passesThreshold(level, current.console.level) ||
    (current.file !== null && passesThreshold(level, current.file.level))
  );
}

/**
 * A scoped logger. Each class or module creates its own, once (`new Logger('ipc')`); every entry is
 * prefixed `(ipc)`. Can be created at module load, before initLogging(): outputs are global.
 */
export class Logger implements LoggerApi {
  constructor(readonly scope: string) {}

  error(error: unknown, options?: LogOptions): void;
  error(message: string, error?: unknown, options?: LogOptions): void;
  error(...args: unknown[]): void {
    this.write('error', args);
  }

  warn(error: unknown, options?: LogOptions): void;
  warn(message: string, error?: unknown, options?: LogOptions): void;
  warn(...args: unknown[]): void {
    this.write('warn', args);
  }

  info(error: unknown, options?: LogOptions): void;
  info(message: string, error?: unknown, options?: LogOptions): void;
  info(...args: unknown[]): void {
    this.write('info', args);
  }

  debug(error: unknown, options?: LogOptions): void;
  debug(message: string, error?: unknown, options?: LogOptions): void;
  debug(...args: unknown[]): void {
    this.write('debug', args);
  }

  log(level: LogLevel, message: string, error?: unknown, options?: LogOptions): void {
    this.write(level, [message, error, options]);
  }

  private write(level: LogLevel, args: unknown[]): void {
    const { data, options } = toEntry(args);
    log.processMessage({
      data,
      date: new Date(),
      level,
      scope: this.scope,
      variables: { processType: 'main', detailed: options?.detailed === true },
    });
  }
}

/** The arguments of a log call as electron-log data: `[message]`, `[error]` or `[message, error]`. */
export function toEntry(args: unknown[]): { data: unknown[]; options?: LogOptions } {
  if (typeof args[0] === 'string') {
    const [message, error, options] = args as [string, unknown, LogOptions | undefined];
    return { data: error === undefined ? [message] : [message, error], options };
  }
  const [error, options] = args as [unknown, LogOptions | undefined];
  return { data: [error], options };
}

const PROCESS_WIDTH = '[renderer]'.length;
const LEVEL_WIDTH = '[error]'.length;

/** A transform replacing electron-log's own: the whole entry as one string. */
function toLine(detailedOutput: boolean) {
  return ({ message }: { message: LogMessage }) => [formatLine(message, detailedOutput)];
}

/** `[time] [process] [level] (scope) text`. Exported for tests. */
export function formatLine(message: LogMessage, detailedOutput: boolean): string {
  const detailed = detailedOutput || message.variables?.['detailed'] === true;
  const processType = `[${message.variables?.processType ?? 'main'}]`.padEnd(PROCESS_WIDTH);
  const level = `[${message.level}]`.padEnd(LEVEL_WIDTH);
  const scope = message.scope ? `(${message.scope}) ` : '';
  return `[${timestamp(message.date)}] ${processType} ${level} ${scope}${formatData(message.data, detailed)}`;
}

/** The entry's values, an error after ` · ` (`Could not load · Error: …`). */
function formatData(data: unknown[], detailed: boolean): string {
  return data
    .map((value, i) => {
      const text = describeValue(value, detailed, ROOT_PREFIX);
      if (i === 0) return text;
      return (value instanceof Error || isStack(value) ? ' · ' : ' ') + text;
    })
    .join('');
}

function timestamp(date: Date): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.` +
    pad(date.getMilliseconds(), 3)
  );
}
