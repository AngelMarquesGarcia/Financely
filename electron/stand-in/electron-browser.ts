import { decode, encode } from './wire';

/**
 * What `electron` is in the browser's half (build.mjs swaps the import): the real preload.ts runs on
 * it, so `window.movements` and the rest are the same as in the app, and each call goes to the
 * stand-in backend over HTTP (the dev server passes `/stand-in` on to it).
 */
async function post(kind: 'invoke' | 'send', channel: string, args: unknown[]): Promise<unknown> {
  const response = await fetch(`/stand-in/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: encode({ channel, args }),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`The stand-in backend failed on ${channel} (${response.status}): ${text}`);
  }
  return decode(text);
}

export const ipcRenderer = {
  invoke: (channel: string, ...args: unknown[]) => post('invoke', channel, args),
  send: (channel: string, ...args: unknown[]) => {
    post('send', channel, args).catch((e: unknown) => console.error(e));
  },
  /** Nothing is ever sent from the backend to the page. */
  on: () => ipcRenderer,
};

export const contextBridge = {
  exposeInMainWorld: (name: string, api: unknown) => {
    Object.assign(globalThis, { [name]: api });
  },
};

// electron-log reads the module as a whole.
export default { ipcRenderer, contextBridge };
