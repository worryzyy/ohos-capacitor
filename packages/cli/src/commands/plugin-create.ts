import fs from "node:fs";
import path from "node:path";
import { DEFAULT_OHOS_DEVICE_TYPES } from "@ohos-capacitor/types";

export interface PluginCreateOptions {
  packageName: string;
  targetDir: string;
  pluginName?: string;
  className?: string;
  replaces?: string;
}

export interface PluginCreateResult {
  targetDir: string;
  packageName: string;
  pluginName: string;
  className: string;
  filesWritten: string[];
}

function toPascalCase(slug: string): string {
  return slug
    .replace(/^@[^/]+\//, "")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join("");
}

function toModuleSnakeName(slug: string): string {
  return (
    "cap_" +
    slug
      .replace(/^@[^/]+\//, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .toLowerCase()
  );
}

export function cmdPluginCreate(options: PluginCreateOptions): PluginCreateResult {
  const pkgName = options.packageName.trim();
  if (!/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(pkgName) || pkgName.includes("..")) {
    throw new Error(`Invalid packageName "${options.packageName}".`);
  }
  if (options.replaces && (!/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(options.replaces) || options.replaces.includes(".."))) {
    throw new Error(`Invalid replaces packageName "${options.replaces}".`);
  }
  const targetDir = path.resolve(options.targetDir);
  const baseName = toPascalCase(pkgName) || "Custom";
  const pluginName = options.pluginName?.trim() || baseName;
  const className = options.className?.trim() || `${pluginName}Plugin`;
  const moduleName = toModuleSnakeName(pkgName);

  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(pluginName)) {
    throw new Error(`Invalid pluginName "${pluginName}". Expected a valid identifier.`);
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(className)) {
    throw new Error(`Invalid className "${className}". Expected a valid identifier.`);
  }

  const files: Record<string, string> = {
    "package.json": `${JSON.stringify(
      {
        name: options.packageName,
        version: "0.1.0",
        description: `Pure ArkTS OpenHarmony Capacitor 8 plugin: ${pluginName}`,
        license: "MIT",
        type: "module",
        main: "./dist/index.js",
        types: "./dist/index.d.ts",
        files: [
          "dist",
          "ohos/oh-package.json5",
          "ohos/hvigorfile.ts",
          "ohos/build-profile.json5",
          "ohos/Index.ets",
          "ohos/src",
        ],
        capacitor: {
          ohos: {
            src: "ohos",
            packageName: options.packageName,
            plugins: [{ name: pluginName, className }],
            ...(options.replaces ? { replaces: [options.replaces] } : {}),
            permissions: [],
          },
        },
        scripts: {
          build: "tsc -p tsconfig.json",
          typecheck: "tsc -p tsconfig.json --noEmit",
          clean: "node -e \"require('node:fs').rmSync('dist',{recursive:true,force:true})\"",
        },
      },
      null,
      2,
    )}\n`,
    "tsconfig.json": `${JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "NodeNext",
          moduleResolution: "NodeNext",
          strict: true,
          declaration: true,
          rootDir: "src",
          outDir: "dist",
          skipLibCheck: true,
        },
        include: ["src/**/*.ts"],
      },
      null,
      2,
    )}\n`,
    "src/definitions.ts": `export interface ${pluginName}Plugin {\n  echo(options: { value: string }): Promise<{ value: string }>;\n}\n`,
    "src/web.ts": `import type { ${pluginName}Plugin } from "./definitions.js";\n\nexport class ${pluginName}Web implements ${pluginName}Plugin {\n  async echo(options: { value: string }): Promise<{ value: string }> {\n    return { value: options.value };\n  }\n}\n`,
    "src/index.ts": `import { ${pluginName}Web } from "./web.js";\nimport type { ${pluginName}Plugin } from "./definitions.js";\n\nexport * from "./definitions.js";\n\nexport const ${pluginName}: ${pluginName}Plugin = new ${pluginName}Web();\n`,
    "ohos/oh-package.json5": `${JSON.stringify(
      {
        name: options.packageName,
        version: "0.1.0",
        description: `OpenHarmony HAR for ${options.packageName}`,
        main: "Index.ets",
        author: "",
        license: "MIT",
        dependencies: {
          "@ohos-capacitor/runtime": "^0.1.1",
        },
      },
      null,
      2,
    )}\n`,
    "ohos/hvigorfile.ts": `import { harTasks } from '@ohos/hvigor-ohos-plugin';\n\nexport default {\n  system: harTasks,\n  plugins: []\n};\n`,
    "ohos/build-profile.json5": `${JSON.stringify(
      {
        apiType: "stageMode",
        buildOption: {},
        targets: [{ name: "default" }],
      },
      null,
      2,
    )}\n`,
    "ohos/src/main/module.json5": `${JSON.stringify(
      {
        module: {
          name: moduleName,
          type: "har",
          deviceTypes: [...DEFAULT_OHOS_DEVICE_TYPES],
        },
      },
      null,
      2,
    )}\n`,
    "ohos/Index.ets": `export { ${className} } from './src/main/ets/${className}';\n`,
    [`ohos/src/main/ets/${className}.ets`]: `import { CapacitorPlugin, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

export class ${className} extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: '${pluginName}',
      methods: [
        { name: 'echo', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void {
    if (methodName === 'echo') {
      const value: string = call.getString('value', '') ?? '';
      const res: Record<string, Object> = {};
      res['value'] = value;
      call.resolve(res);
      return;
    }
    call.unimplemented(\`${pluginName}.\${methodName} is not implemented on OpenHarmony\`);
  }
}
`,
  };

  const filesWritten: string[] = [];
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(targetDir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
    filesWritten.push(rel);
  }
  filesWritten.sort();

  return {
    targetDir,
    packageName: options.packageName,
    pluginName,
    className,
    filesWritten,
  };
}
