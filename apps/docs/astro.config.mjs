import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, passthroughImageService } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

const cnamePath = path.resolve(import.meta.dirname, 'public', 'CNAME');
const customDomain = fs.existsSync(cnamePath)
  ? fs.readFileSync(cnamePath, 'utf8').trim()
  : '';

const SITE_URL =
  process.env.DOCS_SITE ||
  (customDomain ? `https://${customDomain}` : 'https://worryzyy.github.io');
const BASE_PATH =
  process.env.DOCS_BASE ||
  (customDomain ? '/' : process.env.GITHUB_ACTIONS === 'true' ? '/ohos-capacitor' : '/');

function prefixBase(url) {
  const normalizedBase = BASE_PATH.replace(/\/$/, '');
  if (!normalizedBase || !url.startsWith('/') || url.startsWith('//')) return url;
  if (url === normalizedBase || url.startsWith(`${normalizedBase}/`)) return url;
  return `${normalizedBase}${url}`;
}

function rehypePrefixBase() {
  return (tree) => {
    const normalizedBase = BASE_PATH.replace(/\/$/, '');
    if (!normalizedBase) return;
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'element' && node.properties) {
        if (typeof node.properties.href === 'string') {
          node.properties.href = prefixBase(node.properties.href);
        }
        if (typeof node.properties.src === 'string') {
          node.properties.src = prefixBase(node.properties.src);
        }
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) visit(child);
      }
    };
    visit(tree);
  };
}

const SOFTWARE_JSON_LD = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ohos-capacitor',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'OpenHarmony, HarmonyOS (Phone, Foldable, Tablet, 2in1 PC)',
  softwareVersion: '0.1.0',
  license: 'https://opensource.org/licenses/MIT',
  url: 'https://github.com/worryzyy/ohos-capacitor',
  codeRepository: 'https://github.com/worryzyy/ohos-capacitor',
  description:
    '100% Pure ArkTS Capacitor 8 runtime, full hvigorw/ohpm/hdc build & autolinking engine, and 31-plugin ecosystem for OpenHarmony & HarmonyOS without C++ or OpenSSL.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
});

const FAQ_JSON_LD = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'ohos-capacitor 与传统 Cordova/C++ 方案（如 CPF-Ionic）有什么区别？',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'ohos-capacitor 采用 100% 纯 ArkTS 实现 Capacitor 8 运行时，零 C++ 与零 OpenSSL 依赖，直接使用鸿蒙原生 ArkWeb WebSchemeHandler 与 WebMessagePort（配 128-bit cryptoFramework 握手 Nonce），并提供完整 hvigorw/ohpm/hdc 自动构建与 4 层插件自动链接引擎。',
      },
    },
    {
      '@type': 'Question',
      name: '已有 iOS / Android 的 Capacitor 8 项目迁移到鸿蒙需要修改前端代码吗？',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '几乎零改造。ohos-cap sync 内置 4 层插件自动链接与 @capacitor/* 别名映射表，可自动将上游插件包映射为对应的纯 ArkTS HAR 并合并权限，5 条命令即可编出真实 .hap。',
      },
    },
    {
      '@type': 'Question',
      name: 'ohos-capacitor 支持哪些 OpenHarmony / HarmonyOS 版本与设备形态？',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '支持 OpenHarmony / HarmonyOS API 12–26，单一通用 Stage Model 工程覆盖手机（phone）、折叠屏、平板（tablet）与 2in1 电脑（2in1），并已在 HarmonyOS 7.0.0（API 26）模拟器完成 28 模块真实编包与实机验证。',
      },
    },
  ],
});

export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH,
  output: 'static',
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  markdown: {
    rehypePlugins: [rehypePrefixBase],
  },
  image: {
    service: passthroughImageService(),
  },
  integrations: [
    starlight({
      title: 'ohos-capacitor',
      description:
        '100% 纯 ArkTS Capacitor 8 鸿蒙全场景运行时、完整 hvigorw/ohpm/hdc 构建引擎与 31 个纯 ArkTS 插件生态（零 C++ / 零 OpenSSL）。',
      defaultLocale: 'root',
      locales: {
        root: {
          label: '简体中文',
          lang: 'zh-CN',
        },
      },
      logo: {
        src: './src/assets/ohos-cap-logo.svg',
        alt: 'ohos-capacitor logo',
      },
      favicon: '/favicon.svg',
      social: {
        github: 'https://github.com/worryzyy/ohos-capacitor',
      },
      editLink: {
        baseUrl: 'https://github.com/worryzyy/ohos-capacitor/edit/main/apps/docs/',
      },
      components: {
        Header: './src/components/StarlightHeader.astro',
      },
      customCss: ['./src/styles/custom.css'],
      head: [
        {
          tag: 'meta',
          attrs: {
            name: 'keywords',
            content:
              'ohos-capacitor, Capacitor 8, OpenHarmony, HarmonyOS, ArkTS, Ionic 8, 鸿蒙跨平台, 纯ArkTS, hvigor, ohpm, 2in1 PC, OTA LiveUpdate',
          },
        },
        {
          tag: 'meta',
          attrs: { property: 'og:type', content: 'website' },
        },
        {
          tag: 'meta',
          attrs: { property: 'og:site_name', content: 'ohos-capacitor' },
        },
        {
          tag: 'meta',
          attrs: { name: 'twitter:card', content: 'summary_large_image' },
        },
        {
          tag: 'style',
          content:
            "@view-transition{navigation:auto;}::view-transition-old(root),::view-transition-new(root){animation-duration:120ms;}html[data-theme='dark']{background-color:#17181c;color-scheme:dark;}html[data-theme='light']{background-color:#ffffff;color-scheme:light;}",
        },
        {
          tag: 'link',
          attrs: { rel: 'alternate', type: 'text/plain', title: 'LLMs Index', href: prefixBase('/llms.txt') },
        },
        {
          tag: 'script',
          attrs: { type: 'application/ld+json' },
          content: SOFTWARE_JSON_LD,
        },
        {
          tag: 'script',
          attrs: { type: 'application/ld+json' },
          content: FAQ_JSON_LD,
        },
      ],
      sidebar: [
        {
          label: '快速开始 Getting Started',
          items: [
            { label: '项目概览与对比', slug: 'getting-started/overview' },
            { label: '60 秒零改造迁移', slug: 'getting-started/installation' },
            { label: '纯 ArkTS 架构深度解析', slug: 'getting-started/architecture' },
            { label: '交互式组件实验室', slug: 'playground' },
            { label: 'Ionic 8 组件展厅', slug: 'ionic-ui' },
            { label: '常见问题 FAQ', slug: 'getting-started/faq' },
          ],
        },
        {
          label: '鸿蒙深度指南 Guides',
          items: [
            { label: '一多适配与 2in1 电脑', slug: 'guides/one-multi' },
            { label: '生产级 WebView 与预渲染', slug: 'guides/webview-hooks' },
            { label: '纯 ArkTS OTA 热更新', slug: 'guides/live-update' },
            { label: 'CLI 构建引擎参考', slug: 'cli/reference' },
          ],
        },
        {
          label: '31 个纯 ArkTS 插件 APIs',
          items: [
            { label: '插件总览与兼容矩阵 (31)', slug: 'plugins/overview' },
            {
              label: '界面与弹窗交互 (6)',
              collapsed: false,
              items: [
                { label: 'Dialog', slug: 'apis/dialog' },
                { label: 'ActionSheet', slug: 'apis/action-sheet' },
                { label: 'Toast', slug: 'apis/toast' },
                { label: 'Keyboard', slug: 'apis/keyboard' },
                { label: 'SplashScreen', slug: 'apis/splash-screen' },
                { label: 'Share', slug: 'apis/share' },
              ],
            },
            {
              label: '系统栏、方向与窗口 (5)',
              collapsed: false,
              items: [
                { label: 'StatusBar', slug: 'apis/status-bar' },
                { label: 'SystemBars', slug: 'apis/system-bars' },
                { label: 'ScreenOrientation', slug: 'apis/screen-orientation' },
                { label: 'PrivacyScreen', slug: 'apis/privacy-screen' },
                { label: 'OhosWindow (2in1 PC)', slug: 'apis/ohos-window' },
              ],
            },
            {
              label: '消息与通知 (2)',
              collapsed: false,
              items: [
                { label: 'LocalNotifications', slug: 'apis/local-notifications' },
                { label: 'PushNotifications', slug: 'apis/push-notifications' },
              ],
            },
            {
              label: '硬件与传感器 (5)',
              collapsed: false,
              items: [
                { label: 'BarcodeScanner (Scan Kit)', slug: 'apis/barcode-scanner' },
                { label: 'Camera', slug: 'apis/camera' },
                { label: 'Geolocation', slug: 'apis/geolocation' },
                { label: 'Haptics', slug: 'apis/haptics' },
                { label: 'Clipboard', slug: 'apis/clipboard' },
              ],
            },
            {
              label: '数据与文件存储 (3)',
              collapsed: false,
              items: [
                { label: 'Preferences', slug: 'apis/preferences' },
                { label: 'Filesystem', slug: 'apis/filesystem' },
                { label: 'FileTransfer', slug: 'apis/file-transfer' },
              ],
            },
            {
              label: '网络、通信与热更新 (5)',
              collapsed: false,
              items: [
                { label: 'CapacitorHttp', slug: 'apis/http' },
                { label: 'CapacitorCookies', slug: 'apis/cookies' },
                { label: 'Network', slug: 'apis/network' },
                { label: 'LiveUpdate (OTA)', slug: 'apis/live-update' },
                { label: 'WebView', slug: 'apis/webview' },
              ],
            },
            {
              label: '应用、导航与调试 (5)',
              collapsed: false,
              items: [
                { label: 'Browser', slug: 'apis/browser' },
                { label: 'App', slug: 'apis/app' },
                { label: 'Device', slug: 'apis/device' },
                { label: 'AppLauncher', slug: 'apis/app-launcher' },
                { label: 'Console', slug: 'apis/console' },
              ],
            },
          ],
        },
        {
          label: 'AI / GEO 资源',
          items: [
            { label: 'llms.txt 索引', link: prefixBase('/llms.txt') },
            { label: 'llms-full.txt 完整知识包', link: prefixBase('/llms-full.txt') },
            { label: 'GitCode 中文镜像', link: 'https://gitcode.com/m0_63918125/ohos-capacitor' },
          ],
        },
      ],
    }),
    react(),
    sitemap(),
  ],
});
