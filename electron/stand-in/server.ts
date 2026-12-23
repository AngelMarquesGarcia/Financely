// First: importing the repositories opens the database, in the folder this module prepares.
import { handlers, listeners } from './electron-server';
import * as http from 'http';
import { Channels } from '../ipc/channels';
import { registerHandlers } from '../ipc/register-handlers';
import { initLogging, Logger } from '../logging';
import { DatabaseService } from '../repository/database.service';
import { decode, encode } from './wire';

/**
 * The stand-in backend: the real one (handlers, services, database) on plain Node, answering over
 * HTTP, so the pages work in a plain browser. A new database with the example data on every start.
 * DEV ONLY. How to use it: docs/functional/shared/stand-in-backend.md.
 */
const HOST = '127.0.0.1';
const PORT = 4301;

initLogging({ console: { level: 'info', detailed: false }, file: null, problems: [] });
const log = new Logger('stand-in');

/** No window behind a request; electron-log looks at the sender. */
const event = { sender: { id: 0 } };

async function answer(kind: string, body: string): Promise<{ status: number; text: string }> {
  const { channel, args } = decode(body) as { channel: string; args: unknown[] };
  const fn = (kind === 'invoke' ? handlers : listeners).get(channel);
  if (!fn) return { status: 404, text: `No handler registered for '${channel}'` };
  const result = await fn(event, ...args);
  return { status: 200, text: encode(kind === 'invoke' ? result : undefined) };
}

async function readBody(request: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

const server = http.createServer(async (request, response) => {
  const send = (status: number, text: string) =>
    response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
  const kind = /^\/stand-in\/(invoke|send)$/.exec(request.url ?? '')?.[1];
  // Asking for JSON keeps other websites out: a browser won't let them send it here.
  const isJson = request.headers['content-type'] === 'application/json';
  if (!kind || request.method !== 'POST' || !isJson) return send(404, 'Not found');
  try {
    const { status, text } = await answer(kind, await readBody(request));
    send(status, text);
  } catch (e) {
    log.error('Could not answer a request', e);
    send(500, String(e));
  }
});

async function start(): Promise<void> {
  registerHandlers({ dev: true });
  DatabaseService.getInstance().migrate();
  const seeded = (await handlers.get(Channels.DB_SEED_EXAMPLE)!(event)) as { ok: boolean };
  // The wrapper has already logged why.
  if (!seeded.ok) throw new Error('The example data could not be written');
  server.once('error', fail);
  server.listen(PORT, HOST, () => log.info(`Ready on http://${HOST}:${PORT}, with example data`));
}

function fail(error: unknown): void {
  log.error('The stand-in backend could not start', error);
  process.exit(1);
}

start().catch(fail);
