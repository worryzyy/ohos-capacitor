import React, { useMemo, useState } from 'react';
import { withBase } from '../utils/base';
import {
  IONIC_GROUPS,
  IONIC_SPECS,
  type IonicComponentId,
  type IonicFramework,
} from '../data/ionic-components';

const TOKEN_RE =
  /(\/\/[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|<\/?[a-zA-Z][\w-]*|\b(?:import|from|export|function|const|let|var|async|await|if|else|return|true|false|null|undefined)\b|\b\d+\b|\b[a-zA-Z_]\w*(?=\s*\()|\b[a-zA-Z_]\w*(?=\s*:))/g;

function highlightCode(code: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  TOKEN_RE.lastIndex = 0;
  while ((match = TOKEN_RE.exec(code)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(code.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = '';
    if (token.startsWith('//')) cls = 'tk-cm';
    else if (token.startsWith("'") || token.startsWith('"') || token.startsWith('`')) cls = 'tk-str';
    else if (token.startsWith('<')) cls = 'tk-tag';
    else if (/^\d+$/.test(token) || token === 'true' || token === 'false') cls = 'tk-num';
    else if (/^(import|from|export|function|const|let|var|async|await|if|else|return|null|undefined)$/.test(token)) cls = 'tk-kw';
    else if (code[match.index + token.length] === ':') cls = 'tk-prop';
    else cls = 'tk-fn';

    nodes.push(
      <span key={key++} className={cls}>
        {token}
      </span>,
    );
    lastIndex = match.index + token.length;
  }
  if (lastIndex < code.length) nodes.push(code.slice(lastIndex));
  return nodes;
}

export default function IonicShowcaseIsland() {
  const [selected, setSelected] = useState<IonicComponentId>('action-sheet');
  const [framework, setFramework] = useState<IonicFramework>('react');
  const [mode, setMode] = useState<'ios' | 'md'>('ios');
  const [darkScreen, setDarkScreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const spec = IONIC_SPECS[selected];

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return IONIC_GROUPS;
    return IONIC_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.desc.toLowerCase().includes(q) ||
          it.id.toLowerCase().includes(q),
      ),
    })).filter((g) => g.items.length > 0);
  }, [query]);

  const iframeSrc = withBase(
    `/ionic-frame/?component=${selected}&mode=${mode}&theme=${darkScreen ? 'dark' : 'light'}&r=${reloadKey}`,
  );

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(spec.snippets[framework]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="not-content ip-studio-shell">
      <aside className="ip-studio-sidebar" aria-label="Ionic 8 UI 组件列表">
        <div className="ip-studio-search">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选 Ionic 8 组件..."
            aria-label="筛选 Ionic 组件"
          />
        </div>
        <div className="ip-studio-list" role="tablist">
          {filteredGroups.map((group) => (
            <div key={group.title} className="ip-studio-group">
              <div className="ip-studio-group-title">{group.title}</div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected === item.id}
                  className={`ip-studio-nav-item ${selected === item.id ? 'is-active' : ''}`}
                  onClick={() => setSelected(item.id)}
                >
                  <strong>{item.label}</strong>
                  <span>{item.desc}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </aside>

      <div className="ip-studio-main ip-root">
        <div className="ip-card">
          <div className="ip-toolbar">
            <div className="ip-group" role="tablist" aria-label="框架切换">
              {(['react', 'vue', 'html'] as IonicFramework[]).map((fw) => (
                <button
                  key={fw}
                  type="button"
                  role="tab"
                  aria-selected={framework === fw}
                  className={`ip-pill ${framework === fw ? 'is-active' : ''}`}
                  onClick={() => setFramework(fw)}
                >
                  {fw === 'react' ? 'React' : fw === 'vue' ? 'Vue' : 'HTML'}
                </button>
              ))}
            </div>

            <span className="ip-divider" aria-hidden="true" />

            <div className="ip-group" role="group" aria-label="Ionic 视觉模式">
              <button
                type="button"
                className={`ip-pill ${mode === 'ios' ? 'is-active' : ''}`}
                onClick={() => setMode('ios')}
              >
                iOS 风格
              </button>
              <button
                type="button"
                className={`ip-pill ${mode === 'md' ? 'is-active' : ''}`}
                onClick={() => setMode('md')}
              >
                MD 风格
              </button>
            </div>

            <span className="ip-divider" aria-hidden="true" />

            <div className="ip-group" role="group" aria-label="明暗模式">
              <button
                type="button"
                className={`ip-pill ${!darkScreen ? 'is-active' : ''}`}
                onClick={() => setDarkScreen(false)}
              >
                浅色
              </button>
              <button
                type="button"
                className={`ip-pill ${darkScreen ? 'is-active' : ''}`}
                onClick={() => setDarkScreen(true)}
              >
                深色
              </button>
            </div>

            <div className="ip-utils">
              <button type="button" className="ip-icon-btn" title="复制代码" onClick={copyCode}>
                {copied ? (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                ) : (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
                )}
              </button>
              <button
                type="button"
                className="ip-icon-btn"
                title="重新加载预览"
                onClick={() => setReloadKey((k) => k + 1)}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
              </button>
            </div>
          </div>

          <div className="ip-split-stage">
            <div className="ip-code-pane">
              <pre>
                <code>{highlightCode(spec.snippets[framework])}</code>
              </pre>
            </div>

            <div className="ip-preview-pane">
              <div className={`ip-phone ${darkScreen ? 'is-dark' : ''}`}>
                <div className="ip-phone-status">
                  <span className="ip-st-time">10:50</span>
                  <span className="ip-punch-hole" aria-hidden="true" />
                  <span className="ip-st-icons" aria-hidden="true">
                    <svg width="13" height="10" viewBox="0 0 16 12" fill="currentColor">
                      <rect x="0" y="8" width="2.5" height="4" rx="0.6" />
                      <rect x="4" y="6" width="2.5" height="6" rx="0.6" />
                      <rect x="8" y="3" width="2.5" height="9" rx="0.6" />
                      <rect x="12" y="0" width="2.5" height="12" rx="0.6" />
                    </svg>
                    <span className="ip-battery-pill">100</span>
                  </span>
                </div>
                <iframe
                  key={iframeSrc}
                  src={iframeSrc}
                  title={`${spec.title} 实时预览`}
                  className="ip-ionic-iframe"
                />
                <div className="ip-home-bar" />
              </div>
            </div>
          </div>
        </div>

        {/* Real Ionic Component Props & Events Reference */}
        <div className="ip-api-doc">
          <div className="ip-api-header">
            <div>
              <h2>
                {spec.title} <code>&lt;{spec.tag}&gt;</code>
              </h2>
              <p>{spec.desc}</p>
            </div>
            <div className="ip-install-inline">
              <code>pnpm add @ionic/react @ionic/core</code>
            </div>
          </div>

          <div className="ip-ohos-tip">
            <strong>鸿蒙适配提示：</strong>
            {spec.ohosNote}
          </div>

          {spec.props.length > 0 && (
            <div className="ip-api-block">
              <h3>属性（Props）</h3>
              <div className="ip-table-wrap">
                <table className="ip-table">
                  <thead>
                    <tr>
                      <th>属性名</th>
                      <th>类型</th>
                      <th>默认值</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {spec.props.map((p) => (
                      <tr key={p.name}>
                        <td><code>{p.name}</code></td>
                        <td><code>{p.type}</code></td>
                        <td><code>{p.defaultVal}</code></td>
                        <td>{p.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {spec.events.length > 0 && (
            <div className="ip-api-block">
              <h3>事件（Events）</h3>
              <div className="ip-table-wrap">
                <table className="ip-table">
                  <thead>
                    <tr>
                      <th>事件名</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {spec.events.map((ev) => (
                      <tr key={ev.name}>
                        <td><code>{ev.name}</code></td>
                        <td>{ev.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
