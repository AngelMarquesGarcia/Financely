import { type ChartLook, readLook, saveLook } from './chart-look';

interface TestLook extends ChartLook {
  rounded: boolean;
}
const DEFAULTS: TestLook = {
  rounded: true,
  thickness: 'medium',
  legend: 'ours',
  legendPosition: 'side',
};
const KEY = 'test.look';

describe('readLook', () => {
  beforeEach(() => localStorage.removeItem(KEY));

  it('gives the defaults when nothing is saved', () => {
    expect(readLook(KEY, DEFAULTS)).toEqual(DEFAULTS);
  });

  it('gives back what was saved', () => {
    const look: TestLook = { ...DEFAULTS, rounded: false, legend: 'interactive' };
    saveLook(KEY, look);
    expect(readLook(KEY, DEFAULTS)).toEqual(look);
  });

  it('ignores options and values that no longer exist, and keeps the rest', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ rounded: 'yes', legend: 'gone', thin: true, thickness: 'thin' }),
    );
    expect(readLook(KEY, DEFAULTS)).toEqual({ ...DEFAULTS, thickness: 'thin' });
  });

  it('gives the defaults when what is saved cannot be read', () => {
    localStorage.setItem(KEY, '{nope');
    expect(readLook(KEY, DEFAULTS)).toEqual(DEFAULTS);
    localStorage.setItem(KEY, 'null');
    expect(readLook(KEY, DEFAULTS)).toEqual(DEFAULTS);
  });
});
