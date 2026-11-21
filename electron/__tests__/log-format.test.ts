import { describe, it, expect } from '@jest/globals';
import { compactStack, describeError, describeValue, isStack, shortenStack } from '../log-format';

const ROOT = 'D:\\Universidad\\TFG\\Financely\\';
const DEPS =
  'http://localhost:4200/@fs/D:/Universidad/TFG/Financely/angular/.angular/cache/vite/deps';

const rendererStack = [
  'Error: Test: frontend error',
  `    at _ZoneDelegate.invoke (${DEPS}/zone__js.js?v=46a06cdf:305:155)`,
  '    at Object.run (http://localhost:4200/chunk-6MB4YTU5.js:123:19)',
  `    at ZoneImpl.run (${DEPS}/zone__js.js?v=46a06cdf:93:31)`,
].join('\n');

const mainStack = [
  'Error: Test: unexpected backend error',
  '    at registerDevHandlers (D:\\Universidad\\TFG\\Financely\\electron\\ipc\\dev.handler.ts:27:15)',
  '    at node:electron/js2c/browser_init:2:115991',
].join('\n');

describe('log-format', () => {
  it('recognises stacks', () => {
    expect(isStack(rendererStack)).toBe(true);
    expect(isStack('[ipc dev:fail]')).toBe(false);
    expect(isStack(42)).toBe(false);
  });

  it('compacts a renderer stack to its header and first own frame, URLs to file names', () => {
    expect(compactStack(rendererStack, ROOT)).toBe(
      'Error: Test: frontend error at Object.run (chunk-6MB4YTU5.js:123:19)',
    );
  });

  it('compacts a main stack, paths relative to the root', () => {
    expect(compactStack(mainStack, ROOT)).toBe(
      'Error: Test: unexpected backend error at registerDevHandlers (electron\\ipc\\dev.handler.ts:27:15)',
    );
  });

  it('falls back to the first frame when every frame is framework code', () => {
    const stack = `Error: x\n    at a (${DEPS}/zone__js.js?v=1:1:1)`;
    expect(compactStack(stack, ROOT)).toBe('Error: x at a (zone__js.js:1:1)');
  });

  it('keeps every frame in the full stack, shortening paths', () => {
    expect(shortenStack(rendererStack, ROOT)).toBe(
      [
        'Error: Test: frontend error',
        '    at _ZoneDelegate.invoke (zone__js.js:305:155)',
        '    at Object.run (chunk-6MB4YTU5.js:123:19)',
        '    at ZoneImpl.run (zone__js.js:93:31)',
      ].join('\n'),
    );
  });
});

/** An Error with the given stack frames (its header built from name and message). */
function errorWithStack(name: string, message: string, frames: string[], cause?: unknown): Error {
  const error = new Error(message, cause === undefined ? undefined : { cause });
  error.name = name;
  error.stack = [`${name}: ${message}`, ...frames].join('\n');
  return error;
}

const BACKUP_FRAMES = [
  '    at backup (D:\\Universidad\\TFG\\Financely\\electron\\ipc\\database.handler.ts:31:11)',
  '    at node:electron/js2c/browser_init:2:115991',
];
const EACCES_FRAMES = [
  '    at copyFileSync (node:fs:3085:11)',
  '    at DatabaseService.backup (D:\\Universidad\\TFG\\Financely\\electron\\repository\\database.service.ts:240:7)',
];

describe('describeError', () => {
  const cause = errorWithStack('Error', 'EACCES: permission denied', EACCES_FRAMES);
  const error = errorWithStack('AppError', 'BACKUP_FAILED', BACKUP_FRAMES, cause);

  it('one line: name, message, first own frame, then each cause after ←', () => {
    expect(describeError(error, false, ROOT)).toBe(
      'AppError: BACKUP_FAILED at backup (electron\\ipc\\database.handler.ts:31:11)' +
        ' ← Error: EACCES: permission denied at DatabaseService.backup (electron\\repository\\database.service.ts:240:7)',
    );
  });

  it('detailed: every frame, each cause after Caused by:', () => {
    expect(describeError(error, true, ROOT)).toBe(
      [
        'AppError: BACKUP_FAILED',
        '    at backup (electron\\ipc\\database.handler.ts:31:11)',
        '    at node:electron/js2c/browser_init:2:115991',
        'Caused by: Error: EACCES: permission denied',
        '    at copyFileSync (node:fs:3085:11)',
        '    at DatabaseService.backup (electron\\repository\\database.service.ts:240:7)',
      ].join('\n'),
    );
  });

  it('stops after a few causes (a cause can form a cycle)', () => {
    const a = errorWithStack('Error', 'a', []);
    const b = errorWithStack('Error', 'b', [], a);
    Object.assign(a, { cause: b });
    expect(describeError(a, false, ROOT).split(' ← ')).toHaveLength(6);
  });

  it('prints a cause that is not an Error as a value', () => {
    const e = errorWithStack('AppError', 'UNKNOWN', [], 'just a string');
    expect(describeError(e, false, ROOT)).toBe('AppError: UNKNOWN ← just a string');
  });
});

describe('describeValue', () => {
  it('a stack string from the renderer: one line or whole', () => {
    expect(describeValue(rendererStack, false, ROOT)).toBe(compactStack(rendererStack, ROOT));
    expect(describeValue(rendererStack, true, ROOT)).toBe(shortenStack(rendererStack, ROOT));
  });

  it('a plain string as is, anything else inspected on one line', () => {
    expect(describeValue('Could not load', false, ROOT)).toBe('Could not load');
    expect(describeValue({ id: 3, ids: [1, 2] }, false, ROOT)).toBe('{ id: 3, ids: [ 1, 2 ] }');
  });
});
