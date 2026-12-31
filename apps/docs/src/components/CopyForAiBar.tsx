import React, { useState } from 'react';
import { withBase } from '../utils/base';

interface Props {
  slug: string;
  title?: string;
}

export default function CopyForAiBar({ slug, title }: Props) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle');
  const mdPath = withBase(`/${slug.replace(/^\/+|\/+$/g, '')}.md`);

  const handleCopyMarkdown = async () => {
    try {
      setStatus('copying');
      const res = await fetch(mdPath);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setStatus('copied');
      window.setTimeout(() => setStatus('idle'), 2400);
    } catch {
      setStatus('error');
      window.setTimeout(() => setStatus('idle'), 2400);
    }
  };

  return (
    <div className="geo-bar" role="region" aria-label="Markdown 与 AI 索引工具栏">
      <span>
        <strong>Markdown 镜像</strong>：{title ? `可将「${title}」` : '可将当前页面'}以纯 Markdown 格式提供给 Cursor、Claude Code 或 DeepSeek。
      </span>
      <div className="geo-bar-links">
        <button type="button" className="geo-chip" onClick={handleCopyMarkdown}>
          {status === 'copied'
            ? '已复制 Markdown'
            : status === 'copying'
              ? '正在读取...'
              : status === 'error'
                ? '复制失败'
                : '复制本页 Markdown'}
        </button>
        <a className="geo-chip" href={mdPath} target="_blank" rel="noreferrer">
          查看 .md 源文件
        </a>
        <a className="geo-chip" href={withBase('/llms-full.txt')} target="_blank" rel="noreferrer">
          llms-full.txt
        </a>
      </div>
    </div>
  );
}
