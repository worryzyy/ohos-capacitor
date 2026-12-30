import fs from "node:fs";

/**
 * Safe, eval-free JSON5-subset parser suitable for OpenHarmony `module.json5`,
 * `oh-package.json5`, `build-profile.json5`, and `app.json5`.
 *
 * Supports:
 * - Single-line `//` and block `/* ... *\/` comments outside strings
 * - Single-quoted strings converted to valid JSON double-quoted strings
 * - Unquoted object keys (identifiers)
 * - Trailing commas before `}` or `]`
 */
export function parseJson5<T = Record<string, unknown>>(source: string, filePath?: string): T {
  // Strip UTF-8 BOM if present
  const input = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  // Pass 1: strip comments and normalize single-quoted strings while respecting escapes
  let out = "";
  let i = 0;
  const len = input.length;
  while (i < len) {
    const ch = input[i]!;
    const next = i + 1 < len ? input[i + 1] : "";

    // Double-quoted string: copy verbatim
    if (ch === '"') {
      out += ch;
      i += 1;
      while (i < len) {
        const c = input[i]!;
        out += c;
        i += 1;
        if (c === "\\" && i < len) {
          out += input[i]!;
          i += 1;
        } else if (c === '"') {
          break;
        }
      }
      continue;
    }

    // Single-quoted string: convert to double-quoted JSON string
    if (ch === "'") {
      out += '"';
      i += 1;
      while (i < len) {
        const c = input[i]!;
        i += 1;
        if (c === "\\" && i < len) {
          const esc = input[i]!;
          i += 1;
          if (esc === "'") {
            out += "'";
          } else {
            out += "\\" + esc;
          }
        } else if (c === '"') {
          out += '\\"';
        } else if (c === "'") {
          break;
        } else {
          out += c;
        }
      }
      out += '"';
      continue;
    }

    // Line comment
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < len && input[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    // Block comment (reject unterminated block comments)
    if (ch === "/" && next === "*") {
      i += 2;
      let closed = false;
      while (i + 1 < len) {
        if (input[i] === "*" && input[i + 1] === "/") {
          i += 2;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) {
        const label = filePath ? ` (${filePath})` : "";
        throw new Error(`Failed to parse JSON5${label}: unterminated block comment`);
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  // Pass 2: quote unquoted object property keys outside strings
  let quoted = "";
  let j = 0;
  let inString = false;
  while (j < out.length) {
    const c = out[j]!;
    if (inString) {
      quoted += c;
      j += 1;
      if (c === "\\" && j < out.length) {
        quoted += out[j]!;
        j += 1;
      } else if (c === '"') {
        inString = false;
      }
      continue;
    }
    if (c === '"') {
      inString = true;
      quoted += c;
      j += 1;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let end = j + 1;
      while (end < out.length && /[A-Za-z0-9_$-]/.test(out[end]!)) {
        end += 1;
      }
      const token = out.slice(j, end);
      let look = end;
      while (look < out.length && /\s/.test(out[look]!)) {
        look += 1;
      }
      if (out[look] === ":") {
        quoted += `"${token}"`;
      } else {
        quoted += token;
      }
      j = end;
      continue;
    }
    quoted += c;
    j += 1;
  }

  // Pass 3: remove trailing commas before `}` or `]` outside strings
  let cleaned = "";
  inString = false;
  for (let k = 0; k < quoted.length; k++) {
    const c = quoted[k]!;
    if (inString) {
      cleaned += c;
      if (c === "\\" && k + 1 < quoted.length) {
        cleaned += quoted[k + 1]!;
        k += 1;
      } else if (c === '"') {
        inString = false;
      }
      continue;
    }
    if (c === '"') {
      inString = true;
      cleaned += c;
      continue;
    }
    if (c === ",") {
      let look = k + 1;
      while (look < quoted.length && /\s/.test(quoted[look]!)) {
        look += 1;
      }
      if (quoted[look] === "}" || quoted[look] === "]") {
        continue;
      }
    }
    cleaned += c;
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    const label = filePath ? ` (${filePath})` : "";
    throw new Error(`Failed to parse JSON5${label}: ${(err as Error).message}`);
  }
}

export function readJson5File<T = Record<string, unknown>>(filePath: string): T {
  const raw = fs.readFileSync(filePath, "utf8");
  return parseJson5<T>(raw, filePath);
}

export function writeJson5File(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}
