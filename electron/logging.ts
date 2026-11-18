import path from 'node:path';
import { app } from 'electron';
import log from 'electron-log/main';
import { compactStack, isStack, shortenStack } from './log-format';

/** The project root (the app.asar when packaged): stripped from paths in logged stacks. */
const ROOT = path.resolve(__dirname, '..', '..') + path.sep;

/**
 * Sets up electron-log, the app's single log (docs/functional/error-handling.md, Logging):
 * - Console: always. File: when the app is packaged (an installed app has no terminal, so console
 *   output is lost) or launched with `--log-file`. Written to `<userData>/logs/main.log` (rotated past
 *   1 MB), so a test run with `--user-data-dir` keeps its log out of the real app's folder.
 * - Renderer messages arrive over electron-log's own IPC channel. Our preload imports
 *   `electron-log/preload` itself, so `initialize` doesn't inject a second preload.
 * - Errors thrown outside a request (outside `handle()`) are logged, without electron-log's dialog.
 * - Stacks: the file gets them whole, the console one line each (log-format.ts).
 * Lines read `[time] [main|renderer] [level] text`.
 */
export function setupLogging(): void {
  log.initialize({ preload: false });

  const format = '[{y}-{m}-{d} {h}:{i}:{s}.{ms}] [{processType}] [{level}] {text}';
  log.transports.console.format = format;
  log.transports.file.format = format;
  log.transports.file.level =
    app.isPackaged || process.argv.includes('--log-file') ? 'info' : false;
  log.transports.file.resolvePathFn = () => path.join(app.getPath('userData'), 'logs', 'main.log');
  log.transports.console.transforms.unshift(stacksAs((stack) => compactStack(stack, ROOT)));
  log.transports.file.transforms.unshift(stacksAs((stack) => shortenStack(stack, ROOT)));

  log.errorHandler.startCatching({ showDialog: false });
}

/** A transform (run first, on the raw data) that rewrites every Error and stack string with `fn`. */
function stacksAs(fn: (stack: string) => string) {
  return ({ data }: { data: unknown[] }) =>
    data.map((item) => {
      const value = item instanceof Error ? (item.stack ?? `${item.name}: ${item.message}`) : item;
      return isStack(value) ? fn(value) : value;
    });
}
