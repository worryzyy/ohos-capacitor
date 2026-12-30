/**
 * RFC 7233 single-range byte parser:
 * - `'ok'`: valid single range -> respond 206 Partial Content
 * - `'ignore'`: non-bytes unit or multi-range request -> ignore Range and serve 200 OK full resource
 * - `'unsatisfiable'`: malformed or out-of-bounds single bytes range -> respond 416 Range Not Satisfiable
 */
export type RangeParseStatus = 'ok' | 'ignore' | 'unsatisfiable';

export interface ByteRangeResult {
  status: RangeParseStatus;
  valid: boolean;
  start: number;
  end: number;
  totalLength: number;
  contentLength: number;
  contentRangeHeader: string;
}

export class RangeParser {
  static parse(rangeHeader: string, totalLength: number): ByteRangeResult {
    const ignoreResult: ByteRangeResult = {
      status: 'ignore',
      valid: false,
      start: 0,
      end: Math.max(0, totalLength - 1),
      totalLength,
      contentLength: Math.max(0, totalLength),
      contentRangeHeader: `bytes */${totalLength}`
    };

    const unsatisfiable: ByteRangeResult = {
      status: 'unsatisfiable',
      valid: false,
      start: 0,
      end: 0,
      totalLength,
      contentLength: 0,
      contentRangeHeader: `bytes */${totalLength}`
    };

    if (!rangeHeader || totalLength <= 0) {
      return totalLength <= 0 ? unsatisfiable : ignoreResult;
    }

    const trimmed: string = rangeHeader.trim();
    if (!trimmed.toLowerCase().startsWith('bytes=')) {
      // RFC 7233: unknown range units should be ignored (serve 200 OK)
      return ignoreResult;
    }

    const spec: string = trimmed.substring(6).trim();
    if (spec.length === 0) {
      return unsatisfiable;
    }
    if (spec.includes(',')) {
      // Multi-range request: fall back cleanly to 200 OK full resource rather than falsely returning 416
      return ignoreResult;
    }

    const dashIdx: number = spec.indexOf('-');
    if (dashIdx < 0) {
      return unsatisfiable;
    }
    const startStr: string = spec.substring(0, dashIdx).trim();
    const endStr: string = spec.substring(dashIdx + 1).trim();

    let start: number = 0;
    let end: number = totalLength - 1;

    if (startStr.length === 0) {
      if (!/^\d+$/.test(endStr)) {
        return unsatisfiable;
      }
      const suffix: number = Number(endStr);
      if (suffix <= 0) {
        return unsatisfiable;
      }
      start = Math.max(0, totalLength - suffix);
      end = totalLength - 1;
    } else {
      if (!/^\d+$/.test(startStr)) {
        return unsatisfiable;
      }
      start = Number(startStr);
      if (start >= totalLength) {
        return unsatisfiable;
      }
      if (endStr.length > 0) {
        if (!/^\d+$/.test(endStr)) {
          return unsatisfiable;
        }
        end = Math.min(Number(endStr), totalLength - 1);
      }
      if (end < start) {
        return unsatisfiable;
      }
    }

    const contentLength: number = end - start + 1;
    return {
      status: 'ok',
      valid: true,
      start,
      end,
      totalLength,
      contentLength,
      contentRangeHeader: `bytes ${start}-${end}/${totalLength}`
    };
  }
}
