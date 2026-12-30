export type HttpHeaders = Record<string, string>;
export type HttpParams = Record<string, string | string[]>;

export interface DownloadFileOptions {
  url: string;
  path: string;
  progress?: boolean;
  method?: string;
  params?: HttpParams;
  headers?: HttpHeaders;
  readTimeout?: number;
  connectTimeout?: number;
  disableRedirects?: boolean;
  shouldEncodeUrlParams?: boolean;
}

export interface DownloadFileResult {
  path: string;
  blob?: Blob;
}

export interface UploadFileOptions {
  url: string;
  path: string;
  blob?: Blob;
  chunkedMode?: boolean;
  mimeType?: string;
  fileKey?: string;
  progress?: boolean;
  method?: string;
  params?: HttpParams;
  headers?: HttpHeaders;
  readTimeout?: number;
  connectTimeout?: number;
  disableRedirects?: boolean;
  shouldEncodeUrlParams?: boolean;
}

export interface UploadFileResult {
  bytesSent: number;
  responseCode: string;
  response?: string;
  headers?: Record<string, string>;
}

export interface ProgressStatus {
  type: "download" | "upload";
  url: string;
  bytes: number;
  contentLength: number;
  lengthComputable: boolean;
}

export interface FileTransferError {
  code: string;
  message: string;
  source: string;
  target: string;
  httpStatus?: number;
  headers?: Record<string, string>;
  body?: string;
  exception?: string;
}

export interface PluginListenerHandle {
  remove(): Promise<void>;
}

export interface FileTransferPlugin {
  downloadFile(options: DownloadFileOptions): Promise<DownloadFileResult>;
  uploadFile(options: UploadFileOptions): Promise<UploadFileResult>;
  addListener(eventName: "progress", listenerFunc: (status: ProgressStatus) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

class FileTransferWeb implements FileTransferPlugin {
  async downloadFile(_options: DownloadFileOptions): Promise<DownloadFileResult> {
    throw new Error("FileTransfer.downloadFile requires native sandbox filesystem");
  }
  async uploadFile(_options: UploadFileOptions): Promise<UploadFileResult> {
    throw new Error("FileTransfer.uploadFile requires native sandbox filesystem");
  }
  async addListener(_eventName: "progress", _listenerFunc: (s: ProgressStatus) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}

function createProxy(): FileTransferPlugin {
  const web = new FileTransferWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["FileTransfer"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const FileTransfer: FileTransferPlugin = createProxy();
