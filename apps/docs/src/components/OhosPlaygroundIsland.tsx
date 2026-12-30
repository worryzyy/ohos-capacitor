import React, { useMemo, useState } from 'react';
import InlineOhosPreview from './InlineOhosPreview.tsx';
import { PLAYGROUND_GROUPS, type PreviewPluginId } from '../data/playground-snippets';

export default function OhosPlaygroundIsland() {
  const [selected, setSelected] = useState<PreviewPluginId>('dialog');
  const [query, setQuery] = useState('');

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PLAYGROUND_GROUPS;
    return PLAYGROUND_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.desc.toLowerCase().includes(q) ||
          it.id.toLowerCase().includes(q),
      ),
    })).filter((g) => g.items.length > 0);
  }, [query]);

  return (
    <div className="not-content ip-studio-shell">
      <aside className="ip-studio-sidebar" aria-label="全部 31 个纯 ArkTS 插件">
        <div className="ip-studio-search">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选 31 个插件..."
            aria-label="筛选插件"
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

      <div className="ip-studio-main">
        <InlineOhosPreview key={selected} plugin={selected} showApi />
      </div>
    </div>
  );
}
