/**
 * What crosses between the browser and the stand-in backend, as JSON. Electron copies values with the
 * structured clone algorithm, which keeps Dates, Maps and `undefined`; JSON doesn't, so those are
 * written as `{ $: kind, v: value }`. As in Electron, class instances arrive as plain objects and
 * functions are refused.
 */
type Tagged = { $: string; v?: unknown };

const tag = ($: string, v?: unknown): Tagged => (v === undefined ? { $ } : { $, v });

export function encode(value: unknown): string {
  return JSON.stringify(pack(value));
}

export function decode(json: string): unknown {
  return unpack(JSON.parse(json));
}

function pack(value: unknown): unknown {
  switch (typeof value) {
    case 'undefined':
      return tag('undefined');
    case 'bigint':
      return tag('bigint', String(value));
    case 'number':
      return Number.isFinite(value) ? value : tag('number', String(value));
    case 'function':
    case 'symbol':
      throw new Error(`An object could not be cloned: ${String(value)}`);
  }
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(pack);
  // An invalid date's time is NaN, which pack() keeps.
  if (value instanceof Date) return tag('date', pack(value.getTime()));
  if (value instanceof Map) return tag('map', [...value].map(pack));
  if (value instanceof Set) return tag('set', [...value].map(pack));
  if (value instanceof Error) {
    return tag('error', { name: value.name, message: value.message, stack: value.stack });
  }
  const entries = Object.entries(value).map(([k, v]) => [k, pack(v)]);
  // An object with a `$` of its own would be read as a tag.
  return '$' in value ? tag('object', entries) : Object.fromEntries(entries);
}

function unpack(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(unpack);
  if (!('$' in value)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unpack(v)]));
  }
  const { $, v } = value as Tagged;
  switch ($) {
    case 'undefined':
      return undefined;
    case 'bigint':
      return BigInt(v as string);
    case 'number':
      return Number(v);
    case 'date':
      return new Date(unpack(v) as number);
    case 'map':
      return new Map(unpack(v) as [unknown, unknown][]);
    case 'set':
      return new Set(unpack(v) as unknown[]);
    case 'object':
      return Object.fromEntries(unpack(v) as [string, unknown][]);
    case 'error': {
      const { name, message, stack } = v as Error;
      return Object.assign(new Error(message), { name, stack });
    }
    default:
      throw new Error(`Unknown kind of value: ${$}`);
  }
}
