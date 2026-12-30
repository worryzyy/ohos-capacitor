export interface MimeResolution {
  mimeType: string;
  encoding: string;
}

/**
 * Prototype-safe Map lookup (immune to `constructor`, `toString`, `__proto__` extensions).
 */
const MIME_MAP: Map<string, string> = new Map<string, string>([
  ['html', 'text/html'],
  ['htm', 'text/html'],
  ['xhtml', 'application/xhtml+xml'],
  ['js', 'application/javascript'],
  ['mjs', 'application/javascript'],
  ['cjs', 'application/javascript'],
  ['css', 'text/css'],
  ['json', 'application/json'],
  ['map', 'application/json'],
  ['webmanifest', 'application/manifest+json'],
  ['xml', 'application/xml'],
  ['txt', 'text/plain'],
  ['md', 'text/markdown'],
  ['csv', 'text/csv'],
  ['svg', 'image/svg+xml'],
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['gif', 'image/gif'],
  ['webp', 'image/webp'],
  ['avif', 'image/avif'],
  ['ico', 'image/x-icon'],
  ['bmp', 'image/bmp'],
  ['woff', 'font/woff'],
  ['woff2', 'font/woff2'],
  ['ttf', 'font/ttf'],
  ['otf', 'font/otf'],
  ['eot', 'application/vnd.ms-fontobject'],
  ['wasm', 'application/wasm'],
  ['mp4', 'video/mp4'],
  ['m4v', 'video/mp4'],
  ['webm', 'video/webm'],
  ['ogv', 'video/ogg'],
  ['mp3', 'audio/mpeg'],
  ['wav', 'audio/wav'],
  ['ogg', 'audio/ogg'],
  ['m4a', 'audio/mp4'],
  ['flac', 'audio/flac'],
  ['aac', 'audio/aac'],
  ['pdf', 'application/pdf'],
  ['zip', 'application/zip'],
  ['gz', 'application/gzip']
]);

export class MimeTypes {
  static resolve(filePath: string): MimeResolution {
    const cleanPath: string = filePath.split('?')[0].split('#')[0];
    const dotIdx: number = cleanPath.lastIndexOf('.');
    const slashIdx: number = cleanPath.lastIndexOf('/');
    if (dotIdx <= slashIdx || dotIdx < 0 || dotIdx === cleanPath.length - 1) {
      return { mimeType: 'application/octet-stream', encoding: '' };
    }
    const ext: string = cleanPath.substring(dotIdx + 1).toLowerCase();
    const mime: string | undefined = MIME_MAP.get(ext);
    if (mime === undefined) {
      return { mimeType: 'application/octet-stream', encoding: '' };
    }
    const isText: boolean = mime.startsWith('text/') ||
      mime === 'application/javascript' ||
      mime === 'application/json' ||
      mime === 'application/xml' ||
      mime === 'application/manifest+json' ||
      mime === 'image/svg+xml';
    return {
      mimeType: mime,
      encoding: isText ? 'utf-8' : ''
    };
  }
}
