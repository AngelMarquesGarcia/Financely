/** What `electron-store` is in the stand-in backend: the settings last until it's stopped. */
export default class MemoryStore<T extends object> {
  private readonly values: T;

  constructor({ defaults }: { defaults: T }) {
    this.values = { ...defaults };
  }

  get<K extends keyof T>(key: K): T[K] {
    return this.values[key];
  }

  set<K extends keyof T>(key: K, value: T[K]): void {
    this.values[key] = value;
  }
}
