import { inspect } from 'node:util';

/**
 * How stack traces are written to the log (used by logging.ts). The file keeps the full stack with
 * shortened paths; the console gets one line: the error and its first frame from our own code.
 * Renderer stacks point at the bundled chunks (not the .ts sources): DevTools shows them mapped.
 */

const FRAME = /^\s+at /;
/** Frames from Node, Electron, libraries, zone.js and Angular's prebundled deps (vite/deps). */
const FRAMEWORK_FRAME = /node:|node_modules|[\\/]vite[\\/]deps[\\/]|<anonymous>|\(native\)/;
/** A URL up to its last `/`, plus a `?v=…` cache-buster: `http://localhost:4200/@fs/…/x.js?v=1`. */
const URL_PATH = /\b(?:https?|file):\/\/[^\s()]*\/([^\s()/?]+)(?:\?[^\s():]*)?/g;

/** True for a string that looks like a stack trace (a header line, then `at …` frames). */
export function isStack(value: unknown): value is string {
  return typeof value === 'string' && value.split('\n').some((line) => FRAME.test(line));
}

/** Full stack, paths shortened: URLs to their file name, local paths relative to `root`. */
export function shortenStack(stack: string, root: string): string {
  return stack
    .split('\n')
    .map((line) => (FRAME.test(line) ? shortenPaths(line, root) : line))
    .join('\n');
}

/** One line: the stack's header (name and message) and its first frame from our own code. */
export function compactStack(stack: string, root: string): string {
  const lines = stack.split('\n');
  const firstFrame = lines.findIndex((line) => FRAME.test(line));
  const header = lines.slice(0, firstFrame).join(' ');
  const frames = lines.slice(firstFrame);
  const own = frames.find((line) => !FRAMEWORK_FRAME.test(line)) ?? frames[0];
  return `${header} ${shortenPaths(own, root).trim()}`;
}

function shortenPaths(line: string, root: string): string {
  return line.replace(URL_PATH, '$1').split(root).join('');
}

/** How many causes deep an error is printed (`cause` can form a cycle). */
const MAX_CAUSES = 5;

/**
 * One logged value as text. An Error: its `name: message`, where it was thrown and its causes
 * (`describeError`). A stack string (an error from the renderer arrives as its stack text): one
 * line or whole. Anything else: as is, or inspected.
 */
export function describeValue(value: unknown, detailed: boolean, root: string): string {
  if (value instanceof Error) return describeError(value, detailed, root);
  if (isStack(value)) return detailed ? shortenStack(value, root) : compactStack(value, root);
  if (typeof value === 'string') return value;
  return inspect(value, { depth: 4, breakLength: Infinity });
}

/**
 * An error and its causes. One line: `Name: message` and the first frame from our own code, each
 * cause after ` ← `. Detailed: every frame, each cause after `Caused by:`.
 */
export function describeError(error: Error, detailed: boolean, root: string, depth = 0): string {
  const frames = (error.stack ?? '').split('\n').filter((line) => FRAME.test(line));
  let where = '';
  if (detailed) {
    where = frames.map((frame) => '\n' + shortenPaths(frame, root)).join('');
  } else {
    const own = frames.find((frame) => !FRAMEWORK_FRAME.test(frame)) ?? frames[0];
    if (own) where = ' ' + shortenPaths(own, root).trim();
  }
  let cause = '';
  if (error.cause !== undefined && depth < MAX_CAUSES) {
    const causeText =
      error.cause instanceof Error
        ? describeError(error.cause, detailed, root, depth + 1)
        : describeValue(error.cause, detailed, root);
    cause = (detailed ? '\nCaused by: ' : ' ← ') + causeText;
  }
  return `${error.name}: ${error.message}${where}${cause}`;
}
