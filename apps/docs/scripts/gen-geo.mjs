import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(DOCS_DIR, 'src', 'content', 'docs');
const DIST_DIR = path.join(DOCS_DIR, 'dist');
const cnamePath = path.join(DOCS_DIR, 'public', 'CNAME');
const customDomain = fs.existsSync(cnamePath)
  ? fs.readFileSync(cnamePath, 'utf8').trim()
  : '';
const rawSite =
  process.env.DOCS_SITE ||
  (customDomain ? `https://${customDomain}` : 'https://worryzyy.github.io');
const rawBase =
  process.env.DOCS_BASE ||
  (customDomain ? '/' : process.env.GITHUB_ACTIONS === 'true' ? '/ohos-capacitor' : '/');
const SITE_URL = `${rawSite.replace(/\/$/, '')}${rawBase === '/' ? '' : rawBase.replace(/\/$/, '')}`;

if (!fs.existsSync(DIST_DIR)) {
  console.error(`[gen-geo] dist directory not found: ${DIST_DIR}`);
  process.exit(1);
}

function walkDocs(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkDocs(full));
    } else if (entry.name.endsWith('.md') || entry.name.endsWith('.mdx')) {
      files.push(full);
    }
  }
  return files.sort();
}

function parseFrontmatter(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) {
    return { title: 'ohos-capacitor', description: '', body: raw };
  }
  const fm = match[1];
  const body = match[2];
  const titleMatch = /^title:\s*(.+)$/m.exec(fm);
  const descMatch = /^description:\s*(.+)$/m.exec(fm);
  const cleanVal = (v) =>
    v
      ? v
          .trim()
          .replace(/^"(.*)"$/, '$1')
          .replace(/^'(.*)'$/, '$1')
          .replace(/\\"/g, '"')
      : '';
  return {
    title: cleanVal(titleMatch?.[1]) || 'ohos-capacitor',
    description: cleanVal(descMatch?.[1]) || '',
    body,
  };
}

function cleanMdxToMarkdown(body) {
  return body
    .split(/\r?\n/)
    .filter((line) => !/^\s*import\s+.+\s+from\s+['"].+['"];?\s*$/.test(line))
    .join('\n')
    .replace(
      /<LandingHome[^>]*\/>/g,
      [
        '## 核心亮点',
        '',
        '- **100% 纯 ArkTS 运行时**：零 C++、零 OpenSSL，直接使用 ArkWeb `WebSchemeHandler` + `WebMessagePort`（128-bit `cryptoFramework` Nonce）。',
        '- **31 个纯 ArkTS 插件**：5 个内置核心插件 + 26 个官方插件 HAR，1:1 对齐 Capacitor v8 官方协议。',
        '- **12.4s 真实 API 26 编包**：28 模块真实 `hvigorw` / `ohpm` / `hdc` 实机验证（Ionic 8 React + Vue 3 双框架）。',
        '- **一多全端适配**：单一通用 Stage Model 工程覆盖手机（phone）、折叠屏、平板（tablet）与 2in1 电脑（2in1）。',
        '',
        '### 快速开始命令',
        '',
        '```bash',
        'pnpm add @ohos-capacitor/core',
        'npx ohos-cap add && npx ohos-cap sync && npx ohos-cap run',
        '```',
      ].join('\n'),
    )
    .replace(/<IonicShowcaseIsland[^>]*\/>/g, '> [Ionic 8 组件展厅请访问网页端 `/ionic-ui/` 实时体验 16 类真实 @ionic/core 组件]')
    .replace(/<InlineOhosPreview[^>]*\/>/g, '> [本页内置交互式组件预览，请访问网页端查看实时交互效果]')
    .replace(/<OhosPlaygroundIsland[^>]*\/>/g, '> [交互式组件实验室请访问网页端 `/playground/` 体验]')
    .replace(/<CopyForAiBar[^>]*\/>/g, '')
    .replace(/<CardGrid[^>]*>/g, '')
    .replace(/<\/CardGrid>/g, '')
    .replace(/<Card\s+title="([^"]+)"[^>]*>/g, '### $1\n')
    .replace(/<\/Card>/g, '\n')
    .replace(/<div[^>]*>/g, '')
    .replace(/<\/div>/g, '')
    .replace(/<img[^>]*alt="([^"]+)"[^>]*\/?>/g, '- 实机截图：$1')
    .replace(/<a[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g, '[$2]($1)')
    .replace(/<\/?(strong|span|small|code)[^>]*>/g, (m) => (m.includes('code') ? '`' : ''))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function toSlug(filePath) {
  const rel = path.relative(CONTENT_DIR, filePath).replace(/\\/g, '/');
  return rel.replace(/\.mdx?$/, '');
}

const files = walkDocs(CONTENT_DIR);
const pages = [];

for (const file of files) {
  const slug = toSlug(file);
  const raw = fs.readFileSync(file, 'utf8');
  const { title, description, body } = parseFrontmatter(raw);
  const cleanBody = cleanMdxToMarkdown(body);
  const htmlPath = slug === 'index' ? '/' : `/${slug}/`;
  const mdPath = slug === 'index' ? '/index.md' : `/${slug}.md`;

  const renderedMd = `# ${title}

${description ? `> ${description}\n` : ''}
- Canonical Web URL: ${SITE_URL}${htmlPath}
- Markdown Mirror: ${SITE_URL}${mdPath}
- Repository: https://github.com/worryzyy/ohos-capacitor

---

${cleanBody}
`;

  const targetMdFile = path.join(DIST_DIR, `${slug}.md`);
  fs.mkdirSync(path.dirname(targetMdFile), { recursive: true });
  fs.writeFileSync(targetMdFile, renderedMd, 'utf8');

  pages.push({
    slug,
    title,
    description,
    htmlPath,
    mdPath,
    renderedMd,
  });
}

// Group pages for llms.txt specification
const groupOf = (slug) => {
  if (slug === 'index' || slug === 'playground') return 'Overview & Interactive Playground';
  if (slug.startsWith('getting-started/')) return 'Getting Started';
  if (slug.startsWith('guides/') || slug.startsWith('cli/')) return 'HarmonyOS Deep Guides & CLI';
  if (slug.startsWith('plugins/')) return 'Plugin Matrix';
  if (slug.startsWith('apis/')) return '31 Pure ArkTS Plugin APIs';
  return 'Other';
};

const groupOrder = [
  'Overview & Interactive Playground',
  'Getting Started',
  'HarmonyOS Deep Guides & CLI',
  'Plugin Matrix',
  '31 Pure ArkTS Plugin APIs',
  'Other',
];

const grouped = new Map(groupOrder.map((g) => [g, []]));
for (const p of pages) {
  grouped.get(groupOf(p.slug)).push(p);
}

const llmsTxtLines = [
  '# ohos-capacitor',
  '',
  '> 100% Pure ArkTS Capacitor 8 runtime, full hvigorw/ohpm/hdc build & 4-layer autolinking engine, and 31-plugin ecosystem for OpenHarmony / HarmonyOS (API 12–26; Phone, Foldable, Tablet, 2in1 PC) — zero C++, zero OpenSSL.',
  '',
  `- GitHub Repository: https://github.com/worryzyy/ohos-capacitor`,
  `- GitCode China Mirror: https://gitcode.com/m0_63918125/ohos-capacitor`,
  `- Full Concatenated Knowledge Base: ${SITE_URL}/llms-full.txt`,
  `- Sitemap: ${SITE_URL}/sitemap-index.xml`,
  '',
];

for (const group of groupOrder) {
  const list = grouped.get(group);
  if (!list || list.length === 0) continue;
  llmsTxtLines.push(`## ${group}`, '');
  for (const p of list) {
    const descPart = p.description ? `: ${p.description}` : '';
    llmsTxtLines.push(`- [${p.title}](${SITE_URL}${p.mdPath})${descPart}`);
  }
  llmsTxtLines.push('');
}

fs.writeFileSync(path.join(DIST_DIR, 'llms.txt'), `\uFEFF${llmsTxtLines.join('\n')}`, 'utf8');

const llmsFullContent = [
  '# ohos-capacitor — Full Documentation & 31 Pure ArkTS Plugin API Knowledge Base',
  '',
  `Generated from ${pages.length} documentation pages for AI Coding Agents, RAG pipelines, and Generative Search Engines (GEO).`,
  `Repository: https://github.com/worryzyy/ohos-capacitor`,
  '',
  ...pages.map((p) => `\n${'='.repeat(80)}\n${p.renderedMd}`),
].join('\n');

fs.writeFileSync(path.join(DIST_DIR, 'llms-full.txt'), `\uFEFF${llmsFullContent}`, 'utf8');

console.log(
  `[gen-geo] Emitted ${pages.length} raw .md mirrors + dist/llms.txt + dist/llms-full.txt (${(
    Buffer.byteLength(llmsFullContent, 'utf8') / 1024
  ).toFixed(1)} KB)`,
);
