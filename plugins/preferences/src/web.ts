import type { ConfigureOptions, GetOptions, GetResult, KeysResult, MigrateResult, PreferencesPlugin, RemoveOptions, SetOptions } from "./definitions.js";

export class PreferencesWeb implements PreferencesPlugin {
  private readonly mem = new Map<string, string>();
  private prefix = "CapacitorStorage.";

  async configure(options: ConfigureOptions): Promise<void> {
    if (options.group) this.prefix = options.group + ".";
  }
  async get(options: GetOptions): Promise<GetResult> {
    const val = this.mem.get(this.prefix + options.key);
    return { value: val ?? null };
  }
  async set(options: SetOptions): Promise<void> {
    this.mem.set(this.prefix + options.key, options.value);
  }
  async remove(options: RemoveOptions): Promise<void> {
    this.mem.delete(this.prefix + options.key);
  }
  async clear(): Promise<void> {
    for (const k of [...this.mem.keys()]) {
      if (k.startsWith(this.prefix)) this.mem.delete(k);
    }
  }
  async keys(): Promise<KeysResult> {
    const out: string[] = [];
    for (const k of this.mem.keys()) {
      if (k.startsWith(this.prefix)) out.push(k.slice(this.prefix.length));
    }
    return { keys: out };
  }
  async migrate(): Promise<MigrateResult> {
    return { migrated: [], existing: [] };
  }
  async removeOld(): Promise<void> {}
}
