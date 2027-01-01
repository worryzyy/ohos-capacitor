export function renderStudioHtml(csrfToken: string = ""): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ohos-cap Studio — HarmonyOS Capacitor 8 可视化工作台</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --surface-subtle: #f1f5f9;
      --border: #e2e8f0;
      --border-strong: #cbd5e1;
      --text: #0f172a;
      --text-muted: #475569;
      --text-faint: #64748b;
      --accent: #0284c7;
      --accent-hover: #0369a1;
      --accent-soft: #e0f2fe;
      --ok: #15803d;
      --ok-soft: #dcfce7;
      --warn: #b45309;
      --warn-soft: #fef3c7;
      --err: #b91c1c;
      --err-soft: #fee2e2;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: var(--sans);
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    .app-shell {
      display: grid;
      grid-template-columns: 232px minmax(0, 1fr);
      min-height: 100vh;
    }
    .sidebar {
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 20px 14px;
      display: flex;
      flex-direction: column;
      gap: 18px;
      position: sticky;
      top: 0;
      height: 100vh;
    }
    .brand {
      padding: 0 8px;
    }
    .brand-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.02em;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-mark {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      background: var(--text);
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-family: var(--mono);
    }
    .brand-sub {
      font-size: 12px;
      color: var(--text-faint);
      margin-top: 4px;
    }
    .nav {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .nav-btn {
      appearance: none;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-muted);
      font-size: 13.5px;
      font-weight: 500;
      text-align: left;
      padding: 9px 12px;
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      transition: background 120ms ease, color 120ms ease;
    }
    .nav-btn:hover { background: var(--surface-subtle); color: var(--text); }
    .nav-btn.is-active {
      background: var(--accent-soft);
      color: var(--accent-hover);
      font-weight: 600;
    }
    .nav-count {
      font-size: 11px;
      font-family: var(--mono);
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.06);
      color: var(--text-muted);
    }
    .nav-btn.is-active .nav-count {
      background: rgba(2, 132, 199, 0.14);
      color: var(--accent-hover);
    }
    .sidebar-foot {
      margin-top: auto;
      padding: 12px;
      border-radius: 10px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      font-size: 12px;
      color: var(--text-muted);
    }
    .sidebar-foot strong { display: block; color: var(--text); font-size: 12.5px; margin-bottom: 4px; }
    .sidebar-foot code {
      font-family: var(--mono);
      font-size: 11px;
      word-break: break-all;
      color: var(--text-faint);
    }

    .main {
      padding: 24px 32px 40px;
      max-width: 1240px;
      width: 100%;
    }
    .topbar {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 22px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border);
    }
    .topbar h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .topbar-meta {
      margin-top: 4px;
      font-size: 13px;
      color: var(--text-muted);
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .topbar-meta code {
      font-family: var(--mono);
      font-size: 12px;
      background: var(--surface-subtle);
      padding: 1px 6px;
      border-radius: 5px;
      border: 1px solid var(--border);
    }
    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .grid-metrics {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .metric {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
    }
    .metric-label { font-size: 12px; color: var(--text-faint); }
    .metric-value { font-size: 18px; font-weight: 700; margin-top: 4px; letter-spacing: -0.01em; }
    .metric-sub { font-size: 12px; color: var(--text-muted); margin-top: 3px; font-family: var(--mono); }

    .grid-two {
      display: grid;
      grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.85fr);
      gap: 16px;
      align-items: start;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
      margin-bottom: 16px;
    }
    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }
    .card-title { margin: 0; font-size: 14.5px; font-weight: 650; }
    .card-desc { margin: 2px 0 0; font-size: 12.5px; color: var(--text-faint); }

    .btn {
      appearance: none;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
      font-weight: 500;
      padding: 7px 13px;
      border-radius: 8px;
      cursor: pointer;
      transition: all 120ms ease;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    .btn:hover:not(:disabled) { background: var(--surface-subtle); border-color: #94a3b8; }
    .btn:disabled { opacity: 0.52; cursor: not-allowed; }
    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }
    .btn-primary:hover:not(:disabled) { background: var(--accent-hover); border-color: var(--accent-hover); }
    .btn-danger {
      color: var(--err);
      border-color: #fecaca;
      background: #fff5f5;
    }
    .btn-danger:hover:not(:disabled) { background: var(--err-soft); }
    .btn-sm { padding: 5px 10px; font-size: 12px; }

    .actions-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .action-tile {
      border: 1px solid var(--border);
      background: var(--bg);
      border-radius: 10px;
      padding: 12px;
      text-align: left;
      cursor: pointer;
      transition: border-color 120ms ease, background 120ms ease;
    }
    .action-tile:hover:not(:disabled) {
      border-color: var(--accent);
      background: #f0f9ff;
    }
    .action-tile:disabled { opacity: 0.5; cursor: not-allowed; }
    .action-tile strong { display: block; font-size: 13px; color: var(--text); }
    .action-tile span { display: block; font-size: 11.5px; color: var(--text-faint); margin-top: 3px; }

    .row-inline {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .input, .select {
      font-family: var(--sans);
      font-size: 13px;
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--text);
      outline: none;
    }
    .input:focus, .select:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.12); }
    .input-mono { font-family: var(--mono); font-size: 12px; }
    .grow { flex: 1 1 200px; min-width: 180px; }

    .badge {
      display: inline-flex;
      align-items: center;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 999px;
      font-family: var(--mono);
      white-space: nowrap;
    }
    .badge-ok { background: var(--ok-soft); color: var(--ok); }
    .badge-warn { background: var(--warn-soft); color: var(--warn); }
    .badge-err { background: var(--err-soft); color: var(--err); }
    .badge-neutral { background: var(--surface-subtle); color: var(--text-muted); }

    .device-list { display: flex; flex-direction: column; gap: 8px; }
    .device-item {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 11px 12px;
      cursor: pointer;
      transition: border-color 120ms ease, background 120ms ease;
    }
    .device-item.is-selected {
      border-color: var(--accent);
      background: #f0f9ff;
    }
    .device-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .device-name { font-size: 13.5px; font-weight: 600; }
    .device-meta { font-size: 11.5px; color: var(--text-faint); font-family: var(--mono); margin-top: 4px; word-break: break-all; }

    .screen-box {
      border: 1px solid var(--border);
      border-radius: 12px;
      background: #0f172a;
      min-height: 260px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      padding: 10px;
    }
    .screen-box img {
      max-width: 100%;
      max-height: 460px;
      border-radius: 8px;
      display: block;
    }
    .screen-placeholder {
      color: #94a3b8;
      font-size: 12.5px;
      text-align: center;
      padding: 20px;
    }

    .terminal {
      background: #0f172a;
      color: #e2e8f0;
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.55;
      border-radius: 10px;
      padding: 12px 14px;
      height: 260px;
      overflow: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .terminal::-webkit-scrollbar { width: 8px; height: 8px; }
    .terminal::-webkit-scrollbar-thumb { background: #334155; border-radius: 999px; }
    .terminal::-webkit-scrollbar-track { background: transparent; }

    .table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }
    .table th, .table td {
      text-align: left;
      padding: 9px 10px;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    .table th { font-size: 11.5px; color: var(--text-faint); font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; }
    .table code { font-family: var(--mono); font-size: 11.5px; background: var(--surface-subtle); padding: 1px 5px; border-radius: 4px; }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .field label { display: block; font-size: 12px; font-weight: 500; color: var(--text-muted); margin-bottom: 4px; }
    .field input, .field select { width: 100%; }

    .panel { display: none; }
    .panel.is-active { display: block; }
    .toast {
      position: fixed;
      right: 20px;
      bottom: 20px;
      background: #0f172a;
      color: #f8fafc;
      padding: 10px 14px;
      border-radius: 9px;
      font-size: 13px;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.22);
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
      transition: opacity 160ms ease, transform 160ms ease;
    }
    .toast.is-show { opacity: 1; transform: translateY(0); }

    @media (max-width: 980px) {
      .app-shell { grid-template-columns: 1fr; }
      .sidebar { position: static; height: auto; border-right: none; border-bottom: 1px solid var(--border); }
      .grid-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid-two { grid-template-columns: 1fr; }
      .actions-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  </style>
</head>
<body>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-title"><span class="brand-mark">OH</span>ohos-cap Studio</div>
        <div class="brand-sub">Capacitor 8 · 纯 ArkTS 鸿蒙工作台</div>
      </div>

      <nav class="nav" aria-label="主导航">
        <button class="nav-btn is-active" data-panel="overview">工程与设备 <span class="nav-count" id="nav-device-count">0</span></button>
        <button class="nav-btn" data-panel="signing">签名中心 <span class="nav-count" id="nav-sign-badge">--</span></button>
        <button class="nav-btn" data-panel="plugins">插件生态 <span class="nav-count" id="nav-plugin-count">31</span></button>
        <button class="nav-btn" data-panel="logs">原生日志 <span class="nav-count">HiLog</span></button>
      </nav>

      <div class="sidebar-foot">
        <strong>工作目录</strong>
        <code id="sidebar-cwd">加载中...</code>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div>
          <h1 id="project-title">ohos-capacitor 工程</h1>
          <div class="topbar-meta">
            <span>包名 <code id="meta-bundle">--</code></span>
            <span>WebDir <code id="meta-webdir">--</code></span>
            <span>SDK <code id="meta-sdk">--</code></span>
          </div>
        </div>
        <div class="topbar-actions">
          <button class="btn" id="btn-refresh">刷新状态</button>
          <button class="btn btn-primary" id="btn-quick-run">编包并运行</button>
        </div>
      </header>

      <!-- PANEL 1: OVERVIEW -->
      <section class="panel is-active" id="panel-overview">
        <div class="grid-metrics">
          <div class="metric">
            <div class="metric-label">工具链状态</div>
            <div class="metric-value" id="m-toolchain">--</div>
            <div class="metric-sub" id="m-toolchain-sub">DevEco / hvigorw / hdc</div>
          </div>
          <div class="metric">
            <div class="metric-label">已连接设备</div>
            <div class="metric-value" id="m-devices">0</div>
            <div class="metric-sub" id="m-devices-sub">等待 hdc 扫描</div>
          </div>
          <div class="metric">
            <div class="metric-label">已链接纯 ArkTS 插件</div>
            <div class="metric-value" id="m-plugins">--</div>
            <div class="metric-sub" id="m-plugins-sub">含 5 个内置核心插件</div>
          </div>
          <div class="metric">
            <div class="metric-label">真机签名状态</div>
            <div class="metric-value" id="m-signing">--</div>
            <div class="metric-sub" id="m-signing-sub">ohos/build-profile.json5</div>
          </div>
        </div>

        <div class="grid-two">
          <div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h2 class="card-title">一键构建与调试操作台</h2>
                  <p class="card-desc">无需记忆 CLI 参数，所有命令实时流式输出到下方终端</p>
                </div>
                <span class="badge badge-neutral" id="action-state">IDLE</span>
              </div>

              <div class="actions-grid">
                <button class="action-tile" data-action="sync">
                  <strong>全量同步 (sync)</strong>
                  <span>拷贝 dist + 4 层插件链接 + 权限合并</span>
                </button>
                <button class="action-tile" data-action="copy">
                  <strong>拷贝前端产物 (copy)</strong>
                  <span>同步 webDir 与脱敏配置到 rawfile</span>
                </button>
                <button class="action-tile" data-action="build-debug">
                  <strong>编译 Debug HAP</strong>
                  <span>hvigorw assembleHap (debug)</span>
                </button>
                <button class="action-tile" data-action="build-app">
                  <strong>编译上架 APP 包</strong>
                  <span>hvigorw assembleApp (release)</span>
                </button>
                <button class="action-tile" data-action="migrate">
                  <strong>接管 npx cap sync</strong>
                  <span>写入官方 Capacitor CLI 同步钩子</span>
                </button>
                <button class="action-tile" data-action="open">
                  <strong>打开 DevEco Studio</strong>
                  <span>直接加载当前 ohos/ Stage 工程</span>
                </button>
              </div>

              <div style="margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border);">
                <div class="card-desc" style="margin-bottom: 8px;">USB 真机热重载（hdc rport 反向代理，改 Vue/React 代码保存即刷新）</div>
                <div class="row-inline">
                  <input class="input input-mono grow" id="input-live-url" value="http://127.0.0.1:5173" placeholder="http://127.0.0.1:5173" />
                  <button class="btn btn-primary" id="btn-live-reload">启动热重载</button>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <h2 class="card-title">实时执行日志</h2>
                  <p class="card-desc">SSE 实时流 · 仅监听 127.0.0.1 本地回环</p>
                </div>
                <button class="btn btn-sm" id="btn-clear-log">清空</button>
              </div>
              <pre class="terminal" id="console-output">ohos-cap Studio 已就绪，点击上方任意按钮执行构建或调试任务。</pre>
            </div>
          </div>

          <div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h2 class="card-title">目标设备（真机 / 模拟器）</h2>
                  <p class="card-desc">选中后用于安装运行、截屏预览与 HiLog 采集</p>
                </div>
                <button class="btn btn-sm" id="btn-scan-devices">重新扫描</button>
              </div>
              <div class="device-list" id="device-list">
                <div class="card-desc">正在通过 hdc 扫描设备...</div>
              </div>
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <h2 class="card-title">设备实时画面</h2>
                  <p class="card-desc">通过 hdc snapshot_display 抓取当前真机/模拟器画面</p>
                </div>
                <button class="btn btn-sm" id="btn-capture">截取画面</button>
              </div>
              <div class="screen-box" id="screen-box">
                <div class="screen-placeholder">点击「截取画面」预览当前选中的真机或模拟器界面</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- PANEL 2: SIGNING -->
      <section class="panel" id="panel-signing">
        <div class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">快捷签名工具箱</h2>
              <p class="card-desc">支持 OpenHarmony 离线自签、本地证书扫描、已有工程导入及华为 AGC 云端 Provisioning API</p>
            </div>
            <span class="badge badge-neutral" id="sign-status-pill">--</span>
          </div>
          <div class="row-inline">
            <button class="btn" data-action="sign:check">校验当前签名</button>
            <button class="btn" data-action="sign:discover">扫描真机 UDID 与证书</button>
            <button class="btn" data-action="sign:auto-ohos">OpenHarmony 离线自动签名</button>
            <button class="btn" data-action="sign:gen-key">生成 ECC .p12 + .csr</button>
            <button class="btn btn-danger" data-action="sign:clear">清理 signingConfigs</button>
          </div>
        </div>

        <div class="grid-two">
          <div class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">华为 AGC 云端自动签名 (--agc)</h2>
                <p class="card-desc">调用官方 AppGallery Connect Provisioning API，免开 DevEco Studio</p>
              </div>
            </div>
            <div class="form-grid">
              <div class="field" style="grid-column: 1 / -1;">
                <label>Service Account private.json 路径（可选，与 API Client 二选一）</label>
                <input class="input input-mono" id="agc-cred-path" placeholder="C:\\Users\\...\\.ohos\\agc-private.json" />
              </div>
              <div class="field">
                <label>AGC API Client ID</label>
                <input class="input input-mono" id="agc-client-id" placeholder="Client ID" />
              </div>
              <div class="field">
                <label>AGC API Client Secret</label>
                <input class="input input-mono" type="password" id="agc-client-secret" placeholder="Client Secret" />
              </div>
              <div class="field">
                <label>Profile 类型</label>
                <select class="select" id="agc-profile-type">
                  <option value="debug">debug（真机调试）</option>
                  <option value="release">release（正式上架）</option>
                </select>
              </div>
              <div class="field">
                <label>AGC App ID（留空则按包名自动查询）</label>
                <input class="input input-mono" id="agc-app-id" placeholder="可选" />
              </div>
            </div>
            <div style="margin-top: 12px;">
              <button class="btn btn-primary" id="btn-agc-sign">执行 AGC 云端自动签名</button>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">复用已有 DevEco 工程签名</h2>
                <p class="card-desc">从已签名的 build-profile.json5 一键导入 signingConfigs</p>
              </div>
            </div>
            <div class="field">
              <label>源工程 build-profile.json5 路径</label>
              <input class="input input-mono" id="import-profile-path" placeholder="e:\\path\\to\\signed-ohos\\build-profile.json5" />
            </div>
            <div style="margin-top: 12px;">
              <button class="btn" id="btn-import-sign">导入签名配置</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">本机 ~/.ohos/config 证书扫描结果</h2>
              <p class="card-desc">自动核对有效期、包名匹配度以及选中真机的 UDID 授权状态</p>
            </div>
          </div>
          <table class="table">
            <thead>
              <tr>
                <th>包名 (bundleName)</th>
                <th>类型</th>
                <th>有效期</th>
                <th>匹配状态</th>
                <th>Profile 文件</th>
              </tr>
            </thead>
            <tbody id="profiles-tbody">
              <tr><td colspan="5" style="color: var(--text-faint);">点击「扫描真机 UDID 与证书」或刷新状态加载...</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- PANEL 3: PLUGINS -->
      <section class="panel" id="panel-plugins">
        <div class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">31 个纯 ArkTS 插件目录（零 C++ / OpenSSL）</h2>
              <p class="card-desc">实时对照当前工程已自动链接的插件，支持一键复制安装命令</p>
            </div>
            <input class="input" id="plugin-search" placeholder="搜索插件名、上游别名或 HarmonyOS Kit..." style="width: 280px;" />
          </div>
          <table class="table">
            <thead>
              <tr>
                <th>插件</th>
                <th>分类</th>
                <th>上游 @capacitor 别名</th>
                <th>底层 HarmonyOS Kit</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody id="plugins-tbody"></tbody>
          </table>
        </div>
      </section>

      <!-- PANEL 4: HILOG -->
      <section class="panel" id="panel-logs">
        <div class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">设备原生桥日志（HiLog · Tag: OhosCapacitor）</h2>
              <p class="card-desc">直接查看 WebMessagePort 握手、插件调用、NativeEmbed 生命周期与错误追踪</p>
            </div>
            <button class="btn btn-primary btn-sm" id="btn-fetch-hilog">拉取最新 HiLog</button>
          </div>
          <pre class="terminal" id="hilog-output" style="height: 460px;">点击「拉取最新 HiLog」读取当前选中设备的原生桥日志。</pre>
        </div>
      </section>
    </main>
  </div>

  <div class="toast" id="toast"></div>

  <script>
    const state = {
      selectedTarget: "",
      devices: [],
      plugins: [],
      busy: false,
    };

    const $ = (id) => document.getElementById(id);

    function showToast(msg) {
      const el = $("toast");
      el.textContent = msg;
      el.classList.add("is-show");
      clearTimeout(showToast._t);
      showToast._t = setTimeout(() => el.classList.remove("is-show"), 2600);
    }

    function appendConsole(line) {
      const box = $("console-output");
      box.textContent += (box.textContent ? "\\n" : "") + line;
      box.scrollTop = box.scrollHeight;
    }

    function setBusy(flag, label) {
      state.busy = flag;
      const badge = $("action-state");
      badge.textContent = flag ? (label || "RUNNING") : "IDLE";
      badge.className = "badge " + (flag ? "badge-warn" : "badge-neutral");
      document.querySelectorAll(".action-tile, #btn-quick-run, #btn-live-reload").forEach((b) => {
        b.disabled = flag;
      });
    }

    // Navigation tabs
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const panel = btn.dataset.panel;
        document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("is-active", p.id === "panel-" + panel));
      });
    });

    async function loadStatus() {
      const res = await fetch("/api/status");
      const data = await res.json();
      $("sidebar-cwd").textContent = data.projectRoot;
      $("project-title").textContent = data.config.appName || "ohos-capacitor 工程";
      $("meta-bundle").textContent = data.config.bundleName;
      $("meta-webdir").textContent = data.config.webDir;
      $("meta-sdk").textContent = data.toolchain.apiVersion ? "API " + data.toolchain.apiVersion : "未检测到 SDK";

      $("m-toolchain").textContent = data.toolchain.ready ? "就绪" : "待配置";
      $("m-toolchain-sub").textContent = data.toolchain.devecoVersion
        ? "DevEco " + data.toolchain.devecoVersion + " · API " + (data.toolchain.apiVersion || "?")
        : (data.toolchain.issues[0] || "未检测到 DevEco Studio");

      $("m-plugins").textContent = data.autolinkedCount + " / 31";
      $("m-plugins-sub").textContent = "5 内置 + " + Math.max(0, data.autolinkedCount - 5) + " 自动链接";

      const signed = data.signing.valid;
      $("m-signing").textContent = signed ? "已配置" : "未签名";
      $("m-signing-sub").textContent = signed
        ? data.signing.signingConfigCount + " 套有效 signingConfigs"
        : "仅模拟器可用，真机需签名";
      $("nav-sign-badge").textContent = signed ? "OK" : "未签";
      const pill = $("sign-status-pill");
      pill.textContent = signed ? "签名校验通过" : "尚未配置签名";
      pill.className = "badge " + (signed ? "badge-ok" : "badge-warn");
    }

    async function loadDevices() {
      const res = await fetch("/api/devices");
      const data = await res.json();
      state.devices = data.devices || [];
      $("m-devices").textContent = String(state.devices.length);
      $("nav-device-count").textContent = String(state.devices.length);
      $("m-devices-sub").textContent = state.devices.length > 0
        ? state.devices.map((d) => d.kind === "emulator" ? "模拟器" : (d.model || d.serial)).join(" · ")
        : "请插上真机或启动模拟器";

      if (!state.selectedTarget && state.devices.length > 0) {
        const phys = state.devices.find((d) => d.kind === "device");
        state.selectedTarget = (phys || state.devices[0]).serial;
      }
      renderDevices();
      renderProfiles(data.profiles || []);
    }

    function renderDevices() {
      const wrap = $("device-list");
      if (state.devices.length === 0) {
        wrap.innerHTML = '<div class="card-desc">未发现已连接的鸿蒙设备。请开启真机 USB 调试或在 DevEco 中启动模拟器。</div>';
        return;
      }
      wrap.innerHTML = state.devices.map((d) => {
        const sel = d.serial === state.selectedTarget ? " is-selected" : "";
        const kindBadge = d.kind === "emulator"
          ? '<span class="badge badge-neutral">模拟器</span>'
          : '<span class="badge badge-ok">物理真机</span>';
        const apiBadge = d.apiVersion ? '<span class="badge badge-neutral">API ' + d.apiVersion + '</span>' : "";
        return (
          '<div class="device-item' + sel + '" data-serial="' + d.serial + '">' +
            '<div class="device-top">' +
              '<span class="device-name">' + (d.productName || d.model || d.serial) + '</span>' +
              '<span class="row-inline">' + kindBadge + apiBadge + '</span>' +
            '</div>' +
            '<div class="device-meta">Serial: ' + d.serial + (d.osFullName ? ' · ' + d.osFullName : '') + '</div>' +
            (d.udid ? '<div class="device-meta">UDID: ' + d.udid + '</div>' : '') +
          '</div>'
        );
      }).join("");
      wrap.querySelectorAll(".device-item").forEach((el) => {
        el.addEventListener("click", () => {
          state.selectedTarget = el.dataset.serial;
          renderDevices();
          showToast("已切换目标设备: " + state.selectedTarget);
        });
      });
    }

    function renderProfiles(profiles) {
      const tbody = $("profiles-tbody");
      if (!profiles.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="color: var(--text-faint);">未在 ~/.ohos/config 下发现 .p7b 描述文件。</td></tr>';
        return;
      }
      tbody.innerHTML = profiles.map((p) => {
        const badges = [];
        if (p.matchesProjectBundle) badges.push('<span class="badge badge-ok">包名匹配</span>');
        if (p.matchesTargetUdid) badges.push('<span class="badge badge-ok">UDID 已授权</span>');
        if (p.expired) badges.push('<span class="badge badge-err">已过期</span>');
        return (
          '<tr>' +
            '<td><code>' + (p.bundleName || 'unknown') + '</code></td>' +
            '<td>' + (p.profileType || '-') + '</td>' +
            '<td>' + (p.notAfterIso || '-') + '</td>' +
            '<td>' + (badges.join(' ') || '<span class="badge badge-neutral">其他工程</span>') + '</td>' +
            '<td><code>' + p.fileName + '</code></td>' +
          '</tr>'
        );
      }).join("");
    }

    async function loadPlugins() {
      const res = await fetch("/api/plugins");
      const data = await res.json();
      state.plugins = data.plugins || [];
      $("nav-plugin-count").textContent = String(state.plugins.length);
      renderPlugins();
    }

    function renderPlugins() {
      const q = ($("plugin-search").value || "").trim().toLowerCase();
      const rows = state.plugins.filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.packageName.toLowerCase().includes(q) ||
          (p.upstream || "").toLowerCase().includes(q) ||
          p.kit.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      });
      $("plugins-tbody").innerHTML = rows.map((p) => {
        const statusHtml = p.builtIn
          ? '<span class="badge badge-ok">内核内置</span>'
          : (p.linked
              ? '<span class="badge badge-ok">已自动链接</span>'
              : '<span class="badge badge-neutral">未安装</span>');
        const cmd = p.builtIn ? "随 @ohos-capacitor/runtime 自动启用" : "pnpm add " + p.packageName + " && npx ohos-cap sync";
        return (
          '<tr>' +
            '<td><strong>' + p.name + '</strong><div style="font-size:11.5px;color:var(--text-faint);"><code>' + p.packageName + '</code></div></td>' +
            '<td>' + p.category + '</td>' +
            '<td>' + (p.upstream ? '<code>' + p.upstream + '</code>' : '<span style="color:var(--text-faint);">鸿蒙专属</span>') + '</td>' +
            '<td><code>' + p.kit + '</code></td>' +
            '<td>' + statusHtml + '</td>' +
            '<td><button class="btn btn-sm" data-copy="' + cmd.replace(/"/g, '&quot;') + '">复制命令</button></td>' +
          '</tr>'
        );
      }).join("");
      $("plugins-tbody").querySelectorAll("button[data-copy]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(btn.dataset.copy);
            showToast("已复制: " + btn.dataset.copy);
          } catch {
            showToast(btn.dataset.copy);
          }
        });
      });
    }

    async function runAction(action, params = {}) {
      if (state.busy) {
        showToast("当前有任务正在执行，请稍候...");
        return;
      }
      setBusy(true, action.toUpperCase());
      appendConsole("\\n$ ohos-cap " + action + (params.target ? " --target " + params.target : ""));
      try {
        const res = await fetch("/api/action", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Ohos-Studio-Token": ${JSON.stringify(csrfToken)},
          },
          body: JSON.stringify({ action, params }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          appendConsole("[ERROR] " + (data.error || "操作失败"));
          showToast("失败: " + (data.error || action));
        } else {
          if (data.summary) appendConsole("[OK] " + data.summary);
          showToast("完成: " + action);
          await Promise.all([loadStatus(), loadDevices(), loadPlugins()]);
        }
      } catch (err) {
        appendConsole("[ERROR] " + String(err));
        showToast("请求失败");
      } finally {
        setBusy(false);
      }
    }

    // Bind action tiles & buttons
    document.querySelectorAll("[data-action]").forEach((el) => {
      el.addEventListener("click", () => {
        const act = el.dataset.action;
        runAction(act, { target: state.selectedTarget || undefined });
      });
    });

    $("btn-refresh").addEventListener("click", async () => {
      await Promise.all([loadStatus(), loadDevices(), loadPlugins()]);
      showToast("状态已刷新");
    });
    $("btn-scan-devices").addEventListener("click", async () => {
      await loadDevices();
      showToast("已重新扫描设备");
    });
    $("btn-quick-run").addEventListener("click", () => {
      runAction("run", { target: state.selectedTarget || undefined });
    });
    $("btn-live-reload").addEventListener("click", () => {
      const url = $("input-live-url").value.trim();
      if (!url) { showToast("请输入开发服务器 URL"); return; }
      runAction("run", { target: state.selectedTarget || undefined, liveReloadUrl: url });
    });
    $("btn-clear-log").addEventListener("click", () => {
      $("console-output").textContent = "";
    });
    $("btn-capture").addEventListener("click", async () => {
      if (!state.selectedTarget) { showToast("请先选中目标设备"); return; }
      const box = $("screen-box");
      box.innerHTML = '<div class="screen-placeholder">正在从 ' + state.selectedTarget + ' 抓取画面...</div>';
      const url = "/api/screenshot?target=" + encodeURIComponent(state.selectedTarget) + "&t=" + Date.now();
      const resp = await fetch(url);
      if (!resp.ok) {
        box.innerHTML = '<div class="screen-placeholder">截屏失败: ' + (await resp.text()) + '</div>';
        return;
      }
      const blob = await resp.blob();
      const imgUrl = URL.createObjectURL(blob);
      box.innerHTML = '<img src="' + imgUrl + '" alt="HarmonyOS Device Screenshot" />';
    });
    $("btn-fetch-hilog").addEventListener("click", async () => {
      if (!state.selectedTarget) { showToast("请先选中目标设备"); return; }
      const resp = await fetch("/api/hilog?target=" + encodeURIComponent(state.selectedTarget));
      const data = await resp.json();
      $("hilog-output").textContent = data.logs || "暂无 OhosCapacitor 日志";
    });
    $("btn-import-sign").addEventListener("click", () => {
      const importFrom = $("import-profile-path").value.trim();
      if (!importFrom) { showToast("请填写源 build-profile.json5 路径"); return; }
      runAction("sign:import", { importFrom });
    });
    $("btn-agc-sign").addEventListener("click", () => {
      runAction("sign:agc", {
        agcCredentials: $("agc-cred-path").value.trim() || undefined,
        agcClientId: $("agc-client-id").value.trim() || undefined,
        agcClientSecret: $("agc-client-secret").value.trim() || undefined,
        agcProfileType: $("agc-profile-type").value,
        agcAppId: $("agc-app-id").value.trim() || undefined,
        target: state.selectedTarget || undefined,
      });
    });
    $("plugin-search").addEventListener("input", renderPlugins);

    // Live SSE log stream
    const es = new EventSource("/api/events");
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.line) appendConsole(msg.line);
      } catch {
        // ignore heartbeat
      }
    };

    // Initial load
    Promise.all([loadStatus(), loadDevices(), loadPlugins()]).catch((err) => {
      appendConsole("[INIT ERROR] " + String(err));
    });
  </script>
</body>
</html>`;
}
