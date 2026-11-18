import { describe, it, expect } from '@jest/globals';
import { compactStack, isStack, shortenStack } from '../log-format';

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
