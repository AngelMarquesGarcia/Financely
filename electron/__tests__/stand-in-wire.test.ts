import { describe, expect, it } from '@jest/globals';
import { Movement } from '@shared/domain';
import { decode, encode } from '../stand-in/wire';

/** The stand-in backend must give the page what Electron's structured clone would. */
describe('stand-in wire format', () => {
  const crossed = (value: unknown) => decode(encode(value));

  it.each([
    ['plain values', { a: 1, b: 'x', c: null, d: true, e: [1, [2]] }],
    ['a date', new Date(2026, 11, 23, 10, 30)],
    ['a map with number keys', new Map([[7, 350]])],
    ['a set', new Set([1, 'a'])],
    ['undefined arguments', [1, undefined, 3, undefined]],
    ['numbers JSON lacks', [NaN, Infinity, -Infinity]],
    ['a bigint', BigInt(12)],
    ['nested ones', { list: [{ date: new Date(0), split: new Map([[1, { cents: 5 }]]) }] }],
    ['an object with a $ of its own', { $: 'map', v: [] }],
  ])('keeps %s', (_name, value) => {
    expect(crossed(value)).toStrictEqual(value);
  });

  it('keeps an invalid date', () => {
    const copy = crossed(new Date(NaN)) as Date;
    expect(copy).toBeInstanceOf(Date);
    expect(copy.getTime()).toBeNaN();
  });

  it('keeps a key whose value is undefined', () => {
    expect(Object.keys(crossed({ a: undefined }) as object)).toEqual(['a']);
  });

  it('keeps an error, with its stack', () => {
    const error = new TypeError('bad');
    const copy = crossed(error) as Error;
    expect(copy).toBeInstanceOf(Error);
    expect([copy.name, copy.message, copy.stack]).toEqual(['TypeError', 'bad', error.stack]);
  });

  it('turns a class instance into a plain object, and refuses functions', () => {
    const movement = new Movement(
      1,
      1,
      'Rent',
      null,
      100,
      false,
      new Date(2026, 0, 1),
      1,
      new Map([[1, 100]]),
      null,
      null,
      false,
      false,
    );
    const copy = crossed(movement) as Movement;
    expect(Object.getPrototypeOf(copy)).toBe(Object.prototype);
    expect(copy).toEqual({ ...movement });
    expect(() => encode({ fn: () => 1 })).toThrow('could not be cloned');
  });
});
