import type { ErrorSeverity } from './error-codes';

/**
 * The logging contract shared by both processes (docs/functional/shared/logging.md). Each process has a
 * `Logger` class implementing LoggerApi: electron/logging.ts (main) and
 * angular/src/app/core/logging/logger.ts (renderer).
 */

/** Most to least severe. No `verbose` or `silly`: more detail goes in the same entry (`detailed`). */
export const LOG_LEVELS = ['error', 'warn', 'info', 'debug'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface LogOptions {
  /** Print the error's whole stack (and causes), not one line, whatever the output's setting. */
  detailed?: boolean;
}

/**
 * Every level takes the same arguments: an error alone, or a message with the error behind it (if
 * any). The first argument decides which: a string is the message. A message with options and no
 * error: `log.info('Started', undefined, { detailed: true })`.
 */
export interface LoggerApi<O extends LogOptions = LogOptions> {
  error(error: unknown, options?: O): void;
  error(message: string, error?: unknown, options?: O): void;
  warn(error: unknown, options?: O): void;
  warn(message: string, error?: unknown, options?: O): void;
  info(error: unknown, options?: O): void;
  info(message: string, error?: unknown, options?: O): void;
  debug(error: unknown, options?: O): void;
  debug(message: string, error?: unknown, options?: O): void;
  /** The same, at a level picked at run time (e.g. from an error's severity). */
  log(level: LogLevel, message: string, error?: unknown, options?: O): void;
}

/** The level an AppError is logged at, from its severity: a `warning` is the user's doing. */
export const SEVERITY_LOG_LEVEL: Record<ErrorSeverity, LogLevel> = {
  warning: 'info',
  error: 'error',
};

/** True if `level` is at least as severe as `threshold` (an output at `threshold` writes it). */
export function passesThreshold(level: LogLevel, threshold: LogLevel): boolean {
  return LOG_LEVELS.indexOf(level) <= LOG_LEVELS.indexOf(threshold);
}

export function isLogLevel(value: unknown): value is LogLevel {
  return (LOG_LEVELS as readonly unknown[]).includes(value);
}
