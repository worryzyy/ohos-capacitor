import type { ClipboardPlugin, ReadResult, WriteOptions } from "./definitions.js";

export class ClipboardWeb implements ClipboardPlugin {
  private lastText = "";
  async write(options: WriteOptions): Promise<void> {
    const val = options.string ?? options.url ?? "";
    this.lastText = val;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(val); } catch {}
    }
  }
  async read(): Promise<ReadResult> {
    if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
      try { return { value: await navigator.clipboard.readText(), type: "text/plain" }; } catch {}
    }
    return { value: this.lastText, type: "text/plain" };
  }
}
