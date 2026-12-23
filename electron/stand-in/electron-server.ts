import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/**
 * What `electron` is in the stand-in backend's server (build.mjs swaps the import): the few pieces
 * the backend uses, without Electron.
 *
 * The data folder is always a throwaway one, emptied on every start: never the user's.
 */
const dataFolder = path.join(os.tmpdir(), 'financely-stand-in');
try {
  fs.rmSync(dataFolder, { recursive: true, force: true });
} catch (e) {
  // Windows won't delete a database that's open.
  console.error(`Is the stand-in backend already running? Its data folder is in use: ${String(e)}`);
  process.exit(1);
}
fs.mkdirSync(dataFolder, { recursive: true });

type Listener = (event: unknown, ...args: unknown[]) => unknown;

/** The handlers registered by channel: what the server calls. */
export const handlers = new Map<string, Listener>();
/** The listeners of one-way messages (electron-log's entries from the renderer). */
export const listeners = new Map<string, Listener>();

export const ipcMain = {
  handle: (channel: string, fn: Listener) => void handlers.set(channel, fn),
  on: (channel: string, fn: Listener) => void listeners.set(channel, fn),
};

export const app = {
  isPackaged: false,
  getPath: () => dataFolder,
  getAppPath: () => dataFolder,
  getName: () => 'Financely stand-in',
  getVersion: () => 'stand-in',
  isReady: () => true,
  whenReady: () => Promise.resolve(),
  on: () => app,
  off: () => app,
  once: () => app,
};

/** No windows: the dialogs get none to attach to. */
export const BrowserWindow = {
  fromWebContents: () => null,
  getAllWindows: () => [],
  getFocusedWindow: () => null,
};

/** There are no native dialogs in a browser: each answers as if it were cancelled. */
export const dialog = {
  showOpenDialogSync: () => undefined,
  showSaveDialogSync: () => undefined,
  showErrorBox: () => undefined,
};

// electron-log reads the module as a whole.
export default { ipcMain, app, BrowserWindow, dialog };
