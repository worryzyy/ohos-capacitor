export interface WriteOptions { string?: string; url?: string; label?: string; }
export interface ReadResult { value: string; type: string; }
export interface ClipboardPlugin {
  write(options: WriteOptions): Promise<void>;
  read(): Promise<ReadResult>;
}
