// Prints everything the user wrote in a conversation, from Claude Code's saved transcript, which keeps it whole even
// after the context was summarised. From the project root:
//   node .claude/skills/close/scripts/user-messages.mjs [transcript.jsonl]
// Without a file, the project's most recent one: the conversation running this. Reads only; nothing leaves the computer.
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

function latestTranscript() {
  const folder = join(
    homedir(),
    '.claude',
    'projects',
    process.cwd().replace(/[^a-zA-Z0-9]/g, '-'),
  );
  if (!existsSync(folder)) return null;
  return readdirSync(folder)
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => join(folder, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

/**
 * A message sent while Claude was working isn't saved as a user entry but as a queued one. Notifications and other
 * sessions' messages are queued too: their origin says so.
 */
function isQueuedByUser(entry) {
  const queued = entry.type === 'attachment' ? entry.attachment : null;
  return (
    queued?.type === 'queued_command' &&
    !queued.isMeta &&
    (queued.origin?.kind ?? 'human') === 'human'
  );
}

/** What a user entry says, or '' when it's a tool's result, a notification or a skill's text. */
function textOf(entry) {
  const queued = isQueuedByUser(entry);
  if (!queued && entry.type !== 'user') return '';
  if (entry.isMeta || entry.isSidechain || entry.isCompactSummary) return '';
  const content = queued ? entry.attachment.prompt : entry.message?.content;
  const parts =
    typeof content === 'string'
      ? [content]
      : (content ?? []).filter((p) => p.type === 'text').map((p) => p.text);
  const text = parts
    .join('\n')
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .trim();
  const automatic = [
    '<task-notification',
    '[SYSTEM',
    '[Image',
    '<local-command',
    'Base directory for this skill',
    'This session is being continued',
  ];
  return automatic.some((start) => text.startsWith(start)) ? '' : text;
}

const file = process.argv[2] ?? latestTranscript();
if (!file || !existsSync(file)) {
  console.error('No transcript found. Pass its path: ~/.claude/projects/<project>/<session>.jsonl');
  process.exit(1);
}

// A summarised conversation can repeat messages: each one is printed once.
const seen = new Set();
console.log(file);
for await (const line of createInterface({ input: createReadStream(file, 'utf8') })) {
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    continue;
  }
  const text = textOf(entry);
  const key = `${entry.timestamp}${text}`;
  if (!text || seen.has(key)) continue;
  seen.add(key);
  console.log(`\n=== ${seen.size} · ${(entry.timestamp ?? '').slice(0, 16)}\n${text}`);
}
