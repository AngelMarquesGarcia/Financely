import { jest, describe, it, expect } from '@jest/globals';
import type { LogMessage } from 'electron-log';

// logging.ts wraps electron-log; these tests only cover its pure parts.
jest.mock('electron-log/main', () => ({ __esModule: true, default: {} }));

import { formatLine, readLogConfig, toEntry } from '../logging';

const dirs = { userData: 'C:\\data', projectRoot: 'D:\\project' };

describe('readLogConfig', () => {
  it('dev defaults: console at debug, one line; no file', () => {
    expect(readLogConfig([], false, dirs)).toEqual({
      console: { level: 'debug', detailed: false },
      file: null,
      problems: [],
    });
  });

  it('packaged defaults: console at info; the file at info in userData', () => {
    const config = readLogConfig([], true, dirs);
    expect(config.console).toEqual({ level: 'info', detailed: false });
    expect(config.file?.level).toBe('info');
    expect(config.file?.path).toMatch(/^C:\\data[\\/]logs[\\/]main\.log$/);
  });

  it('--log-file writes the file in dev, to the project logs/, at its level if given', () => {
    expect(readLogConfig(['--log-file'], false, dirs).file?.path).toMatch(
      /^D:\\project[\\/]logs[\\/]main\.log$/,
    );
    expect(readLogConfig(['--log-file'], false, dirs).file?.level).toBe('info');
    expect(readLogConfig(['--log-file=debug'], false, dirs).file?.level).toBe('debug');
  });

  it('--log-console and --log-detail', () => {
    expect(readLogConfig(['--log-console=warn', '--log-detail'], false, dirs).console).toEqual({
      level: 'warn',
      detailed: true,
    });
  });

  it('a level that does not exist keeps the default and is reported', () => {
    const config = readLogConfig(['--log-console=verbose'], false, dirs);
    expect(config.console.level).toBe('debug');
    expect(config.problems).toEqual([expect.stringContaining('--log-console=verbose')]);
  });
});

describe('toEntry', () => {
  const e = new Error('x');

  it('a message, with or without an error', () => {
    expect(toEntry(['Started'])).toEqual({ data: ['Started'], options: undefined });
    expect(toEntry(['Failed', e, { detailed: true }])).toEqual({
      data: ['Failed', e],
      options: { detailed: true },
    });
    expect(toEntry(['Started', undefined, { detailed: true }]).data).toEqual(['Started']);
  });

  it('an error alone', () => {
    expect(toEntry([e, { detailed: true }])).toEqual({ data: [e], options: { detailed: true } });
  });
});

describe('formatLine', () => {
  const date = new Date(2026, 10, 18, 8, 19, 23, 55);
  const message = (over: Partial<LogMessage>): LogMessage => ({
    data: ['Financely 0.0.53 starting'],
    date,
    level: 'info',
    variables: { processType: 'main' },
    ...over,
  });

  it('pads the process and the level outside their brackets, then the scope', () => {
    expect(formatLine(message({ scope: 'app' }), false)).toBe(
      '[2026-11-18 08:19:23.055] [main]     [info]  (app) Financely 0.0.53 starting',
    );
    const fromRenderer = message({
      level: 'error',
      variables: { processType: 'renderer' },
      data: ['Could not load the accounts'],
    });
    expect(formatLine(fromRenderer, false)).toBe(
      '[2026-11-18 08:19:23.055] [renderer] [error] Could not load the accounts',
    );
  });

  it('puts an error after ·, one line unless the output or the entry asks for detail', () => {
    const error = new Error('boom');
    error.stack = 'Error: boom\n    at f (x.ts:1:1)\n    at g (y.ts:2:2)';
    const entry = message({ level: 'error', data: ['Failed', error] });
    expect(formatLine(entry, false)).toMatch(/\[error\] Failed · Error: boom at f \(x\.ts:1:1\)$/);
    expect(formatLine(entry, true)).toMatch(
      /Failed · Error: boom\n {4}at f \(x\.ts:1:1\)\n {4}at g/,
    );
    const asked = message({
      level: 'error',
      data: ['Failed', error],
      variables: { processType: 'main', detailed: true },
    });
    expect(formatLine(asked, false)).toContain('\n    at g');
  });
});
