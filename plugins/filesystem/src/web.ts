import type { AppendFileOptions, CopyOptions, CopyResult, DeleteFileOptions, DownloadFileOptions, DownloadFileResult, FilesystemPlugin, GetUriOptions, GetUriResult, MkdirOptions, PermissionStatus, ReaddirOptions, ReaddirResult, ReadFileOptions, ReadFileResult, RenameOptions, RmdirOptions, StatOptions, StatResult, WriteFileOptions, WriteFileResult } from "./definitions.js";

export class FilesystemWeb implements FilesystemPlugin {
  private readonly files = new Map<string, string>();
  private key(p: string, dir?: string): string { return (dir ?? "DATA") + ":" + p; }
  async readFile(options: ReadFileOptions): Promise<ReadFileResult> {
    const val = this.files.get(this.key(options.path, options.directory));
    if (val === undefined) throw new Error("File does not exist");
    return { data: val };
  }
  async readFileInChunks(
    options: { path: string; directory?: string; chunkSize?: number },
    callback: (chunk: ReadFileResult | null, err?: unknown) => void,
  ): Promise<string> {
    const val = this.files.get(this.key(options.path, options.directory));
    if (val === undefined) {
      callback(null, new Error("File does not exist"));
      return "web-chunk";
    }
    const size = Math.max(1, options.chunkSize ?? 65536);
    for (let i = 0; i < val.length; i += size) {
      callback({ data: val.slice(i, i + size) });
    }
    callback({ data: "" });
    return "web-chunk";
  }
  async writeFile(options: WriteFileOptions): Promise<WriteFileResult> {
    const k = this.key(options.path, options.directory);
    this.files.set(k, options.data);
    return { uri: "memory://" + k };
  }
  async appendFile(options: AppendFileOptions): Promise<void> {
    const k = this.key(options.path, options.directory);
    this.files.set(k, (this.files.get(k) ?? "") + options.data);
  }
  async deleteFile(options: DeleteFileOptions): Promise<void> {
    this.files.delete(this.key(options.path, options.directory));
  }
  async mkdir(_options: MkdirOptions): Promise<void> {}
  async rmdir(_options: RmdirOptions): Promise<void> {}
  async readdir(_options: ReaddirOptions): Promise<ReaddirResult> { return { files: [] }; }
  async getUri(options: GetUriOptions): Promise<GetUriResult> {
    return { uri: "memory://" + this.key(options.path, options.directory) };
  }
  async stat(options: StatOptions): Promise<StatResult> {
    const k = this.key(options.path, options.directory);
    const val = this.files.get(k);
    if (val === undefined) throw new Error("File does not exist");
    return { type: "file", size: val.length, uri: "memory://" + k };
  }
  async rename(options: RenameOptions): Promise<void> {
    const fromK = this.key(options.from, options.directory);
    const toK = this.key(options.to, options.toDirectory ?? options.directory);
    const val = this.files.get(fromK);
    if (val === undefined) throw new Error("Source does not exist");
    this.files.set(toK, val);
    this.files.delete(fromK);
  }
  async copy(options: CopyOptions): Promise<CopyResult> {
    const fromK = this.key(options.from, options.directory);
    const toK = this.key(options.to, options.toDirectory ?? options.directory);
    const val = this.files.get(fromK);
    if (val === undefined) throw new Error("Source does not exist");
    this.files.set(toK, val);
    return { uri: "memory://" + toK };
  }
  async downloadFile(options: DownloadFileOptions): Promise<DownloadFileResult> {
    const res = await fetch(options.url, { method: options.method ?? "GET", headers: options.headers });
    const text = await res.text();
    const k = this.key(options.path, options.directory);
    this.files.set(k, text);
    return { path: "memory://" + k };
  }
  async checkPermissions(): Promise<PermissionStatus> {
    return { publicStorage: "granted" };
  }
  async requestPermissions(): Promise<PermissionStatus> {
    return { publicStorage: "granted" };
  }
}
