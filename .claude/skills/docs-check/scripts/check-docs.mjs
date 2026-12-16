// Mechanical checks on the project's docs. Run from the project root; exits 1 if anything is wrong.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const problems = { links: [], paths: [], issues: [], decisions: [], channels: [] };
const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const show = (file) => relative('.', file).replaceAll('\\', '/');

function markdownIn(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return markdownIn(path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

const allDocs = markdownIn('docs');
const files = [
  'CLAUDE.md',
  'electron/CLAUDE.md',
  'angular/CLAUDE.md',
  ...allDocs,
  ...markdownIn('.claude/skills'),
]
  .filter((file) => !show(file).startsWith('docs/temp/'))
  // Append-only: its old entries name files that have since moved or gone.
  .filter((file) => !file.endsWith('change_history.md'));
// Named on purpose though they aren't there: deleted docs kept as a reference, and ideas.
const NAMED_ON_PURPOSE = new Set([
  'SKILL.md',
  'invariants-v1.md',
  'invariants-v2.md',
  'invariants-v3.md',
]);
const docNames = new Set(allDocs.map((file) => show(file).split('/').pop()));

/** The text without fenced blocks, keeping its line numbers. */
const withoutFences = (text) =>
  text.replace(/^ *```[\s\S]*?^ *```/gm, (block) => block.replace(/[^\n]/g, ''));

for (const file of files) {
  withoutFences(read(file))
    .split('\n')
    .forEach((line, index) => {
      const at = `${show(file)}:${index + 1}`;

      // [text](path): relative to the file.
      for (const [, target] of line.replace(/`[^`]*`/g, '').matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^([a-z]+:|#)/i.test(target)) continue;
        const path = decodeURIComponent(target.split('#')[0]);
        if (!existsSync(join(dirname(file), path))) problems.links.push(`${at}  ${target}`);
      }

      // `some/doc.md`: from the root, from docs/, next to the file, or just the name of a doc.
      for (const [, path] of line.matchAll(/`([\w./-]+\.md)`/g)) {
        if (path.startsWith('docs/temp/') || NAMED_ON_PURPOSE.has(path)) continue;
        const found =
          ['.', 'docs', dirname(file)].some((base) => existsSync(join(base, path))) ||
          (!path.includes('/') && docNames.has(path));
        if (!found) problems.paths.push(`${at}  ${path}`);
      }
    });
}

// KI ids: each defined once, as "- `KI-n`"; those mentioned elsewhere exist.
checkIds('KI', 'docs/tracking/known-issues.md', /^- `KI-(\d+)`/gm, problems.issues);
// DEC ids: the same, as "### DEC-1 ·" (main) or a table row "| DEC-1 |" (minor).
checkIds('DEC', 'docs/decisions.md', /^(?:### |\| )DEC-(\d+) /gm, problems.decisions);

function checkIds(prefix, source, definition, found) {
  const defined = [...read(source).matchAll(definition)].map((match) => Number(match[1]));
  for (const id of new Set(defined.filter((id, index) => defined.indexOf(id) !== index))) {
    found.push(`${prefix}-${id} is defined more than once`);
  }
  for (const file of files) {
    const mentioned = read(file).matchAll(new RegExp(`\\b${prefix}-(\\d+)`, 'g'));
    for (const id of new Set([...mentioned].map((match) => Number(match[1])))) {
      if (!defined.includes(id))
        found.push(`${show(file)} mentions ${prefix}-${id}, not in the list`);
    }
  }
}

// Channels: channels.ts, the preload and API_CONTRACT.md have the same ones.
const channels = new Map(
  [...read('electron/ipc/channels.ts').matchAll(/(\w+):\s*'([\w:]+)'/g)].map((m) => [m[1], m[2]]),
);
const preload = read('electron/preload.ts');
const contract = read('docs/functional/backend/API_CONTRACT.md');
for (const [key, name] of channels) {
  if (!new RegExp(`Channels\\.${key}\\b`).test(preload))
    problems.channels.push(`${name}: not in preload.ts`);
  if (!contract.includes(name)) problems.channels.push(`${name}: not in API_CONTRACT.md`);
}
const names = new Set(channels.values());
for (const [, name] of contract.matchAll(/^`([a-zA-Z]+:[a-zA-Z]+)`/gm)) {
  if (!names.has(name)) problems.channels.push(`${name}: in API_CONTRACT.md, not in channels.ts`);
}

const titles = {
  links: 'Broken links',
  paths: 'Docs that are named but not found',
  issues: 'Known issues',
  decisions: 'Decisions',
  channels: 'IPC channels',
};
let total = 0;
for (const [kind, list] of Object.entries(problems)) {
  total += list.length;
  console.log(`${titles[kind]}: ${list.length || 'ok'}`);
  for (const problem of list) console.log(`  ${problem}`);
}
console.log(`\n${files.length} files, ${channels.size} channels checked.`);
process.exitCode = total ? 1 : 0;
