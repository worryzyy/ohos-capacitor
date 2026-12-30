export interface WriteOptions {
  /** Plain text string to write to clipboard */
  string?: string;
  /** Image data URL or base64 string to write to clipboard as PixelMap */
  image?: string;
  /** URL string to write to clipboard */
  url?: string;
  /** Optional label for the clipboard entry */
  label?: string;
}

export interface ReadResult {
  /** Content value read from the system pasteboard */
  value: string;
  /** MIME type of the clipboard content (e.g. text/plain, text/uri, image/png) */
  type: string;
}

export interface ClipboardPlugin {
  /** Write a string, URL, or base64 image to the system clipboard. */
  write(options: WriteOptions): Promise<void>;
  /** Read data from the system clipboard. */
  read(): Promise<ReadResult>;
}
