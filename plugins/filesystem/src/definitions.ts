export enum Directory {
  Documents = "DOCUMENTS",
  Data = "DATA",
  Library = "LIBRARY",
  Cache = "CACHE",
  External = "EXTERNAL",
  ExternalStorage = "EXTERNAL_STORAGE",
}
export enum Encoding {
  UTF8 = "utf8",
  ASCII = "ascii",
  UTF16 = "utf16",
}
export type PermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";
export interface PermissionStatus { publicStorage: PermissionState; }
export interface DownloadFileOptions {
  url: string;
  path: string;
  directory?: Directory;
  headers?: Record<string, string>;
  params?: Record<string, string | string[]>;
  method?: string;
  progress?: boolean;
  recursive?: boolean;
  connectTimeout?: number;
  readTimeout?: number;
}
export interface DownloadFileResult { path?: string; blob?: Blob; }
export interface ReadFileOptions { path: string; directory?: Directory; encoding?: Encoding; }
export interface ReadFileResult { data: string; }
export interface ReadFileInChunksOptions extends ReadFileOptions { chunkSize?: number; }
export type ReadFileInChunksCallback = (chunk: ReadFileResult | null, err?: unknown) => void;
export interface WriteFileOptions { path: string; data: string; directory?: Directory; encoding?: Encoding; recursive?: boolean; }
export interface WriteFileResult { uri: string; }
export interface AppendFileOptions { path: string; data: string; directory?: Directory; encoding?: Encoding; }
export interface DeleteFileOptions { path: string; directory?: Directory; }
export interface MkdirOptions { path: string; directory?: Directory; recursive?: boolean; }
export interface RmdirOptions { path: string; directory?: Directory; recursive?: boolean; }
export interface ReaddirOptions { path: string; directory?: Directory; }
export interface FileInfo { name: string; type: "file" | "directory"; size: number; ctime?: number; mtime?: number; uri: string; }
export interface ReaddirResult { files: FileInfo[]; }
export interface GetUriOptions { path: string; directory?: Directory; }
export interface GetUriResult { uri: string; }
export interface StatOptions { path: string; directory?: Directory; }
export interface StatResult { type: "file" | "directory"; size: number; ctime?: number; mtime?: number; uri: string; }
export interface RenameOptions { from: string; to: string; directory?: Directory; toDirectory?: Directory; }
export interface CopyOptions { from: string; to: string; directory?: Directory; toDirectory?: Directory; }
export interface CopyResult { uri: string; }

export interface FilesystemPlugin {
  readFile(options: ReadFileOptions): Promise<ReadFileResult>;
  readFileInChunks(options: ReadFileInChunksOptions, callback: ReadFileInChunksCallback): Promise<string>;
  writeFile(options: WriteFileOptions): Promise<WriteFileResult>;
  appendFile(options: AppendFileOptions): Promise<void>;
  deleteFile(options: DeleteFileOptions): Promise<void>;
  mkdir(options: MkdirOptions): Promise<void>;
  rmdir(options: RmdirOptions): Promise<void>;
  readdir(options: ReaddirOptions): Promise<ReaddirResult>;
  getUri(options: GetUriOptions): Promise<GetUriResult>;
  stat(options: StatOptions): Promise<StatResult>;
  rename(options: RenameOptions): Promise<void>;
  copy(options: CopyOptions): Promise<CopyResult>;
  downloadFile(options: DownloadFileOptions): Promise<DownloadFileResult>;
  checkPermissions(): Promise<PermissionStatus>;
  requestPermissions(): Promise<PermissionStatus>;
}
