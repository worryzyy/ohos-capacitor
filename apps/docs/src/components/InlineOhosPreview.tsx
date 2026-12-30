import React, { useState } from 'react';
import pluginApisData from '../data/plugin-apis.json';
import {
  SNIPPETS,
  VISUAL_PREVIEW_PLUGINS,
  type Framework,
  type PreviewPluginId,
} from '../data/playground-snippets';

export type { PreviewPluginId };

interface ApiMethod {
  name: string;
  signature: string;
  description: string;
}
interface ApiField {
  name: string;
  required: boolean;
  type: string;
  description: string;
}
interface ApiInterface {
  name: string;
  fields: ApiField[];
}
interface ApiEnum {
  name: string;
  members: { key: string; value: string }[];
}
interface PluginApiEntry {
  name: string;
  packageName: string;
  upstream: string;
  kit: string;
  permissions: string[];
  methods: ApiMethod[];
  interfaces: ApiInterface[];
  enums: ApiEnum[];
}

interface Props {
  plugin: PreviewPluginId;
  showApi?: boolean;
}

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
    if (token.startsWith('//')) {
      cls = 'tk-cm';
    } else if (token.startsWith("'") || token.startsWith('"') || token.startsWith('`')) {
      cls = 'tk-str';
    } else if (token.startsWith('<')) {
      cls = 'tk-tag';
    } else if (/^\d+$/.test(token) || token === 'true' || token === 'false') {
      cls = 'tk-num';
    } else if (
      /^(import|from|export|function|const|let|var|async|await|if|else|return|null|undefined)$/.test(
        token,
      )
    ) {
      cls = 'tk-kw';
    } else if (code[match.index + token.length] === ':') {
      cls = 'tk-prop';
    } else {
      cls = 'tk-fn';
    }
    nodes.push(
      <span key={key++} className={cls}>
        {token}
      </span>,
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < code.length) {
    nodes.push(code.slice(lastIndex));
  }
  return nodes;
}

export default function InlineOhosPreview({ plugin, showApi = false }: Props) {
  const [framework, setFramework] = useState<Framework>('react');
  const [darkScreen, setDarkScreen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Interactive states across all 31 plugins
  const [sheetOpen, setSheetOpen] = useState(plugin === 'action-sheet');
  const [dialogOpen, setDialogOpen] = useState(plugin === 'dialog');
  const [dialogVal, setDialogVal] = useState('Mate 70 Pro');
  const [toastText, setToastText] = useState<string | null>(
    plugin === 'toast' ? '已保存到本地相册' : null,
  );
  const [toastPos, setToastPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [statusHidden, setStatusHidden] = useState(false);
  const [statusBlue, setStatusBlue] = useState(false);
  const [privacyEnabled, setPrivacyEnabled] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [otaStep, setOtaStep] = useState<'idle' | 'downloading' | 'ready' | 'rolledback'>('idle');
  const [pcMax, setPcMax] = useState(false);
  const [pcDecor, setPcDecor] = useState(true);
  const [pcTop, setPcTop] = useState(false);

  // States for the newly added 23 plugins
  const [banner, setBanner] = useState<{ title: string; body: string } | null>(
    plugin === 'local-notifications'
      ? { title: '日程提醒', body: '15:00 产品评审会议即将开始' }
      : null,
  );
  const [kbOpen, setKbOpen] = useState(plugin === 'keyboard');
  const [splashVisible, setSplashVisible] = useState(plugin === 'splash-screen');
  const [shareOpen, setShareOpen] = useState(plugin === 'share');
  const [browserOpen, setBrowserOpen] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const [netMode, setNetMode] = useState<'wifi' | 'cellular' | 'none'>('wifi');
  const [transferPct, setTransferPct] = useState(0);
  const [hapticPulse, setHapticPulse] = useState(false);
  const [inputA, setInputA] = useState('theme');
  const [inputB, setInputB] = useState('light');
  const [resultText, setResultText] = useState<string | null>(null);

  const apiInfo = (pluginApisData as Record<string, PluginApiEntry>)[plugin];
  const hasVisualPreview = VISUAL_PREVIEW_PLUGINS.has(plugin);

  const reset = () => {
    setSheetOpen(plugin === 'action-sheet');
    setDialogOpen(plugin === 'dialog');
    setDialogVal('Mate 70 Pro');
    setToastText(plugin === 'toast' ? '已保存到本地相册' : null);
    setToastPos('bottom');
    setStatusHidden(false);
    setStatusBlue(false);
    setPrivacyEnabled(false);
    setScanning(false);
    setOtaStep('idle');
    setPcMax(false);
    setPcDecor(true);
    setPcTop(false);
    setBanner(
      plugin === 'local-notifications'
        ? { title: '日程提醒', body: '15:00 产品评审会议即将开始' }
        : null,
    );
    setKbOpen(plugin === 'keyboard');
    setSplashVisible(plugin === 'splash-screen');
    setShareOpen(plugin === 'share');
    setBrowserOpen(false);
    setLandscape(false);
    setNetMode('wifi');
    setTransferPct(0);
    setHapticPulse(false);
    setResultText(null);
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(SNIPPETS[plugin][framework]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const triggerHaptic = (label: string) => {
    setHapticPulse(true);
    setResultText(label);
    window.setTimeout(() => setHapticPulse(false), 320);
  };

  const runDownload = () => {
    setTransferPct(38);
    setResultText('http.requestInStream 流式写盘中...');
    window.setTimeout(() => {
      setTransferPct(100);
      setResultText('下载完成：downloads/report.pdf (2.4 MB)');
    }, 420);
  };

  const renderPhoneContent = () => {
    switch (plugin) {
      case 'action-sheet':
        return (
          <>
            <div className="ip-center-stage ip-stage-top">
              <button type="button" className="ip-hms-btn" onClick={() => setSheetOpen(true)}>
                打开操作面板
              </button>
              {resultText && <span className="ip-result-pill">{resultText}</span>}
            </div>
            {sheetOpen && (
              <div
                className="ip-backdrop ip-backdrop-bottom"
                onClick={() => {
                  setSheetOpen(false);
                  setResultText('index: -1, canceled: true');
                }}
              >
                <div className="ip-sheet-wrap" onClick={(e) => e.stopPropagation()}>
                  <div className="ip-sheet-card">
                    <div className="ip-sheet-title">
                      <span>操作选项</span>
                      <small>选择要执行的操作</small>
                    </div>
                    <button
                      type="button"
                      className="ip-sheet-btn is-danger"
                      onClick={() => {
                        setSheetOpen(false);
                        setResultText('已选择：删除 (index: 0)');
                      }}
                    >
                      删除
                    </button>
                    <button
                      type="button"
                      className="ip-sheet-btn"
                      onClick={() => {
                        setSheetOpen(false);
                        setResultText('已选择：分享给好友 (index: 1)');
                      }}
                    >
                      分享给好友
                    </button>
                  </div>
                  <button
                    type="button"
                    className="ip-sheet-cancel"
                    onClick={() => {
                      setSheetOpen(false);
                      setResultText('已取消 (index: 2)');
                    }}
                  >
                    取消
                  </button>
                </div>
              </div>
            )}
          </>
        );

      case 'dialog':
        return (
          <>
            <div className="ip-center-stage">
              <button type="button" className="ip-hms-btn" onClick={() => setDialogOpen(true)}>
                弹出输入框
              </button>
              {resultText && <span className="ip-result-pill">{resultText}</span>}
            </div>
            {dialogOpen && (
              <div className="ip-backdrop">
                <div className="ip-dialog-card">
                  <h4>重命名设备</h4>
                  <p>请输入新的设备显示名称</p>
                  <input
                    className="ip-dialog-input"
                    value={dialogVal}
                    onChange={(e) => setDialogVal(e.target.value)}
                    aria-label="设备名称"
                  />
                  <div className="ip-dialog-actions">
                    <button
                      type="button"
                      className="ip-dlg-cancel"
                      onClick={() => {
                        setDialogOpen(false);
                        setResultText('cancelled: true');
                      }}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      className="ip-dlg-ok"
                      onClick={() => {
                        setDialogOpen(false);
                        setResultText(`value: "${dialogVal}"`);
                      }}
                    >
                      确定
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        );

      case 'toast':
        return (
          <>
            <div className="ip-center-stage">
              <button
                type="button"
                className="ip-hms-btn"
                onClick={() => {
                  setToastPos('bottom');
                  setToastText('已保存到本地相册');
                }}
              >
                底部提示
              </button>
              <button
                type="button"
                className="ip-hms-btn-soft"
                onClick={() => {
                  setToastPos('center');
                  setToastText('同步已完成');
                }}
              >
                居中提示
              </button>
              <button
                type="button"
                className="ip-hms-btn-soft"
                onClick={() => {
                  setToastPos('top');
                  setToastText('网络已重新连接');
                }}
              >
                顶部提示
              </button>
            </div>
            {toastText && <div className={`ip-toast pos-${toastPos}`}>{toastText}</div>}
          </>
        );

      case 'status-bar':
      case 'system-bars':
        return (
          <div className="ip-center-stage">
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setStatusBlue((v) => !v)}
            >
              {statusBlue ? '恢复默认状态栏' : '切换状态栏背景色'}
            </button>
            <button
              type="button"
              className="ip-hms-btn-soft"
              onClick={() => setStatusHidden((v) => !v)}
            >
              {statusHidden ? '显示系统栏' : '隐藏系统栏（全屏）'}
            </button>
          </div>
        );

      case 'privacy-screen':
        return (
          <>
            <div className="ip-center-stage">
              <div className="ip-mock-balance">
                <span>账户余额</span>
                <strong>¥ 128,450.00</strong>
              </div>
              <button type="button" className="ip-hms-btn" onClick={() => setPrivacyEnabled(true)}>
                开启防截屏保护
              </button>
            </div>
            {privacyEnabled && (
              <div className="ip-privacy-mask">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <strong>已启用窗口隐私保护</strong>
                <small>系统已禁止截屏、录屏及多任务预览</small>
                <button
                  type="button"
                  className="ip-hms-btn-soft"
                  onClick={() => setPrivacyEnabled(false)}
                >
                  关闭保护
                </button>
              </div>
            )}
          </>
        );

      case 'barcode-scanner':
        return (
          <div className="ip-center-stage">
            {scanning ? (
              <div className="ip-scan-box">
                <div className="ip-scan-frame">
                  <span className="ip-c tl" />
                  <span className="ip-c tr" />
                  <span className="ip-c bl" />
                  <span className="ip-c br" />
                  <span className="ip-scan-line" />
                </div>
                <button
                  type="button"
                  className="ip-hms-btn"
                  onClick={() => {
                    setScanning(false);
                    setResultText('https://ohos-capacitor.dev/device/8848');
                  }}
                >
                  模拟识别二维码
                </button>
              </div>
            ) : (
              <>
                <button type="button" className="ip-hms-btn" onClick={() => setScanning(true)}>
                  打开 Scan Kit 扫码
                </button>
                {resultText && <span className="ip-result-pill">{resultText}</span>}
              </>
            )}
          </div>
        );

      case 'live-update':
        return (
          <div className="ip-center-stage">
            <div className="ip-mock-balance">
              <span>当前资源版本</span>
              <strong>
                {otaStep === 'ready'
                  ? 'v2.4.0（已确认）'
                  : otaStep === 'rolledback'
                    ? 'v1.0.0（自动回滚）'
                    : otaStep === 'downloading'
                      ? '正在下载 v2.4.0...'
                      : 'v1.0.0（内置）'}
              </strong>
            </div>
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => {
                setOtaStep('downloading');
                window.setTimeout(() => setOtaStep('ready'), 420);
              }}
            >
              下载并切换 v2.4.0
            </button>
            <button
              type="button"
              className="ip-hms-btn-soft"
              onClick={() => setOtaStep('rolledback')}
            >
              模拟异常回滚
            </button>
          </div>
        );

      case 'local-notifications':
      case 'push-notifications':
        return (
          <>
            {banner && (
              <div className="ip-notif-banner" onClick={() => setBanner(null)}>
                <strong>{banner.title}</strong>
                <span>{banner.body}</span>
              </div>
            )}
            <div className="ip-center-stage">
              <button
                type="button"
                className="ip-hms-btn"
                onClick={() => {
                  const next =
                    plugin === 'push-notifications'
                      ? { title: 'Push Kit 推送消息', body: '您的订单 #8848 已发出' }
                      : { title: '日程提醒', body: '15:00 产品评审会议即将开始' };
                  setBanner(next);
                  setResultText(
                    plugin === 'push-notifications'
                      ? 'token: IQAAAACy0b8...ohos_push'
                      : 'scheduled id: 1001',
                  );
                }}
              >
                {plugin === 'push-notifications' ? '注册并模拟推送' : '发送本地通知'}
              </button>
              {resultText && <span className="ip-result-pill">{resultText}</span>}
            </div>
          </>
        );

      case 'keyboard':
        return (
          <>
            <div className="ip-center-stage ip-stage-top">
              <input
                className="ip-dialog-input"
                placeholder="点击唤起软键盘"
                onFocus={() => setKbOpen(true)}
                aria-label="测试输入框"
              />
              <button
                type="button"
                className="ip-hms-btn-soft"
                onClick={() => setKbOpen((v) => !v)}
              >
                {kbOpen ? 'Keyboard.hide()' : '展开软键盘'}
              </button>
            </div>
            {kbOpen && (
              <div className="ip-kb-panel">
                <div className="ip-kb-bar">
                  <span>keyboardHeight: 286 vp</span>
                  <button type="button" onClick={() => setKbOpen(false)}>
                    完成
                  </button>
                </div>
                <div className="ip-kb-keys">
                  {'Q W E R T Y U I O P'.split(' ').map((k) => (
                    <span key={k}>{k}</span>
                  ))}
                </div>
              </div>
            )}
          </>
        );

      case 'splash-screen':
        return (
          <>
            <div className="ip-center-stage">
              <button type="button" className="ip-hms-btn" onClick={() => setSplashVisible(true)}>
                预览启动闪屏
              </button>
            </div>
            {splashVisible && (
              <div className="ip-splash-mask" onClick={() => setSplashVisible(false)}>
                <div className="ip-splash-mark">OHOS</div>
                <strong>ohos-capacitor</strong>
                <small>点击模拟 SplashScreen.hide()</small>
              </div>
            )}
          </>
        );

      case 'share':
        return (
          <>
            <div className="ip-center-stage ip-stage-top">
              <button type="button" className="ip-hms-btn" onClick={() => setShareOpen(true)}>
                打开华为系统分享
              </button>
              {resultText && <span className="ip-result-pill">{resultText}</span>}
            </div>
            {shareOpen && (
              <div className="ip-backdrop ip-backdrop-bottom" onClick={() => setShareOpen(false)}>
                <div className="ip-sheet-card" style={{ width: '100%' }} onClick={(e) => e.stopPropagation()}>
                  <div className="ip-sheet-title">
                    <span>华为分享 · Share Kit</span>
                    <small>ohos-capacitor 跨端鸿蒙运行时</small>
                  </div>
                  <div className="ip-share-grid">
                    {['华为分享', '备忘录', '复制链接', '更多'].map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        className="ip-share-item"
                        onClick={() => {
                          setShareOpen(false);
                          setResultText(`activityType: "${ch}"`);
                        }}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        );

      case 'browser':
        return (
          <>
            <div className="ip-center-stage">
              <button type="button" className="ip-hms-btn" onClick={() => setBrowserOpen(true)}>
                Browser.open()
              </button>
            </div>
            {browserOpen && (
              <div className="ip-browser-sheet">
                <div className="ip-browser-head">
                  <span>developer.huawei.com</span>
                  <button type="button" onClick={() => setBrowserOpen(false)}>
                    关闭
                  </button>
                </div>
                <div className="ip-browser-body">
                  <strong>HarmonyOS 开发者官网</strong>
                  <p>已通过系统浏览器安全上下文打开外部链接。</p>
                </div>
              </div>
            )}
          </>
        );

      case 'screen-orientation':
        return (
          <div className="ip-center-stage">
            <div className={`ip-orient-box ${landscape ? 'is-land' : ''}`}>
              <span>{landscape ? '横屏已锁定 (landscape)' : '竖屏默认 (portrait)'}</span>
            </div>
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setLandscape((v) => !v)}
            >
              {landscape ? '恢复竖屏 (unlock)' : '锁定横屏 (lock)'}
            </button>
          </div>
        );

      case 'camera':
        return (
          <div className="ip-center-stage">
            <div className="ip-mock-balance">
              <span>系统选择器（零相机权限）</span>
              <strong>{resultText ? '已获取 1 张照片' : '等待选择'}</strong>
            </div>
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('webPath: "file:///cache/IMG_2026.jpg"')}
            >
              调用 cameraPicker 拍照
            </button>
            <button
              type="button"
              className="ip-hms-btn-soft"
              onClick={() => setResultText('PhotoViewPicker: 已选 1 张图库照片')}
            >
              从系统图库选图
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'geolocation':
        return (
          <div className="ip-center-stage">
            <div className="ip-mock-balance">
              <span>@kit.LocationKit</span>
              <strong>{resultText || '尚未定位'}</strong>
            </div>
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('31.2304° N, 121.4737° E (±8m)')}
            >
              获取当前坐标
            </button>
          </div>
        );

      case 'haptics':
        return (
          <div className={`ip-center-stage ${hapticPulse ? 'ip-shake' : ''}`}>
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => triggerHaptic('ImpactStyle.Light (15ms)')}
            >
              轻触反馈 (Light)
            </button>
            <button
              type="button"
              className="ip-hms-btn-soft"
              onClick={() => triggerHaptic('ImpactStyle.Heavy (50ms)')}
            >
              重击反馈 (Heavy)
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'clipboard':
        return (
          <div className="ip-center-stage">
            <input
              className="ip-dialog-input"
              value={inputB}
              onChange={(e) => setInputB(e.target.value)}
              aria-label="剪贴板内容"
            />
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText(`pasteboard 已写入: "${inputB}"`)}
            >
              写入并读取剪贴板
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'app-launcher':
        return (
          <div className="ip-center-stage">
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('canOpenUrl("weixin://"): { value: true }')}
            >
              检测 weixin:// 协议
            </button>
            <button
              type="button"
              className="ip-hms-btn-soft"
              onClick={() => setResultText('openUrl: { completed: true }')}
            >
              拉起外部应用
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'app':
        return (
          <div className="ip-center-stage">
            <div className="ip-mock-balance">
              <span>com.example.ohosapp</span>
              <strong>v1.0.0 · 前台运行中</strong>
            </div>
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('backButton: { canGoBack: true }')}
            >
              模拟物理返回键
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'device':
        return (
          <div className="ip-center-stage">
            <div className="ip-mock-balance">
              <span>HUAWEI Mate 70 Pro</span>
              <strong>HarmonyOS 7.0.0 · API 26</strong>
            </div>
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('batteryLevel: 1.0, isCharging: true, lang: zh-CN')}
            >
              查询设备与电量
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'preferences':
        return (
          <div className="ip-center-stage">
            <input
              className="ip-dialog-input"
              value={inputA}
              onChange={(e) => setInputA(e.target.value)}
              placeholder="Key"
              aria-label="Key"
            />
            <input
              className="ip-dialog-input"
              value={inputB}
              onChange={(e) => setInputB(e.target.value)}
              placeholder="Value"
              aria-label="Value"
            />
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText(`ArkData 已存储: ${inputA} = "${inputB}"`)}
            >
              Preferences.set()
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'filesystem':
        return (
          <div className="ip-center-stage">
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('写入成功: filesDir/notes/demo.txt')}
            >
              写入沙箱文件
            </button>
            <button
              type="button"
              className="ip-hms-btn-soft"
              onClick={() => setResultText('已拦截路径穿越: ../../etc/passwd')}
            >
              测试 ../ 越权防护
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'network':
        return (
          <div className="ip-center-stage">
            <div className="ip-mock-balance">
              <span>当前连接状态</span>
              <strong>
                {netMode === 'wifi'
                  ? 'Wi-Fi 已连接'
                  : netMode === 'cellular'
                    ? '5G 蜂窝网络'
                    : '离线 (none)'}
              </strong>
            </div>
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() =>
                setNetMode((m) => (m === 'wifi' ? 'cellular' : m === 'cellular' ? 'none' : 'wifi'))
              }
            >
              切换网络状态模拟
            </button>
          </div>
        );

      case 'file-transfer':
        return (
          <div className="ip-center-stage">
            <div className="ip-mock-balance">
              <span>流式传输进度</span>
              <strong>{transferPct}%</strong>
            </div>
            <button type="button" className="ip-hms-btn" onClick={runDownload}>
              开始流式下载
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'http':
        return (
          <div className="ip-center-stage">
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('200 OK · {"status":"healthy","kit":"NetworkKit"}')}
            >
              CapacitorHttp.get()
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'cookies':
        return (
          <div className="ip-center-stage">
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('WebCookieManager: sid=ohos_session_01')}
            >
              写入并同步 Cookie
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'webview':
        return (
          <div className="ip-center-stage">
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('basePath: /files/ota/2.4.0')}
            >
              切换托管根目录
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      case 'console':
        return (
          <div className="ip-center-stage">
            <button
              type="button"
              className="ip-hms-btn"
              onClick={() => setResultText('hilog [INFO] WebMessagePort ready')}
            >
              发送 hilog 日志
            </button>
            {resultText && <span className="ip-result-pill">{resultText}</span>}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="not-content ip-root">
      <div className="ip-card">
        {/* Top Toolbar */}
        <div className="ip-toolbar">
          <div className="ip-group" role="tablist" aria-label="代码框架切换">
            {(['react', 'vue', 'ts'] as Framework[]).map((fw) => (
              <button
                key={fw}
                type="button"
                role="tab"
                aria-selected={framework === fw}
                className={`ip-pill ${framework === fw ? 'is-active' : ''}`}
                onClick={() => setFramework(fw)}
              >
                {fw === 'react' ? 'React' : fw === 'vue' ? 'Vue' : 'TypeScript'}
              </button>
            ))}
          </div>

          {hasVisualPreview && (
            <>
              <span className="ip-divider" aria-hidden="true" />
              <div className="ip-group" role="group" aria-label="预览外观">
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
            </>
          )}

          <div className="ip-utils">
            <button type="button" className="ip-icon-btn" title="复制代码" onClick={copyCode}>
              {copied ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
              )}
            </button>
            {hasVisualPreview && (
              <button type="button" className="ip-icon-btn" title="重置预览" onClick={reset}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
              </button>
            )}
          </div>
        </div>

        {/* Visual UI plugins: Side-by-Side Code + HarmonyOS Preview. Hardware/Headless plugins: Clean Full-Width Code + Native Kit Spec */}
        {hasVisualPreview ? (
          <div className="ip-split-stage">
            <div className="ip-code-pane">
              <pre>
                <code>{highlightCode(SNIPPETS[plugin][framework])}</code>
              </pre>
            </div>

            <div className="ip-preview-pane">
              {plugin === 'ohos-window' ? (
                <div className={`ip-pc-frame ${darkScreen ? 'is-dark' : ''} ${pcMax ? 'is-max' : ''}`}>
                  {pcDecor && (
                    <div className="ip-pc-bar">
                      <span>2in1 桌面窗口</span>
                      <div className="ip-pc-acts">
                        <span>{pcTop ? '置顶' : ''}</span>
                        <span>—</span>
                        <span>{pcMax ? '❐' : '□'}</span>
                        <span>×</span>
                      </div>
                    </div>
                  )}
                  <div className="ip-pc-body">
                    <div className="ip-pc-meta">
                      <span>断点：{pcMax ? 'XL (1680 vp)' : 'LG (1280 vp)'}</span>
                      <span>标题栏：{pcDecor ? '显示' : '隐藏'}</span>
                    </div>
                    <div className="ip-pc-btns">
                      <button type="button" className="ip-hms-btn" onClick={() => setPcMax((v) => !v)}>
                        {pcMax ? '还原窗口' : '最大化'}
                      </button>
                      <button type="button" className="ip-hms-btn-soft" onClick={() => setPcDecor((v) => !v)}>
                        {pcDecor ? '隐藏标题栏' : '显示标题栏'}
                      </button>
                      <button type="button" className="ip-hms-btn-soft" onClick={() => setPcTop((v) => !v)}>
                        {pcTop ? '取消置顶' : '窗口置顶'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className={`ip-phone ${darkScreen ? 'is-dark' : ''}`}>
                  {!statusHidden && (
                    <div className={`ip-phone-status ${statusBlue ? 'is-blue' : ''}`}>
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
                  )}
                  <div className="ip-phone-body">{renderPhoneContent()}</div>
                  <div className="ip-home-bar" />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="ip-code-only">
            <div className="ip-code-pane">
              <pre>
                <code>{highlightCode(SNIPPETS[plugin][framework])}</code>
              </pre>
            </div>
            {apiInfo && (
              <div className="ip-native-note">
                <span>
                  该能力依赖鸿蒙系统底层硬件或原生接口（<code>{apiInfo.kit}</code>），需在 HarmonyOS 真机或模拟器中运行验证。
                </span>
                <span>
                  权限：{apiInfo.permissions.length > 0 ? apiInfo.permissions.join('、') : '无需额外权限'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Real API Reference (Methods + Options/Props + Enums) shown in Playground */}
      {showApi && apiInfo && (
        <div className="ip-api-doc">
          <div className="ip-api-header">
            <div>
              <h2>{apiInfo.name} API 参考</h2>
              <p>
                包名 <code>{apiInfo.packageName}</code> · 上游别名 <code>{apiInfo.upstream}</code> · 底层{' '}
                <code>{apiInfo.kit}</code>
              </p>
            </div>
            {apiInfo.packageName !== '@ohos-capacitor/runtime' && (
              <div className="ip-install-inline">
                <code>pnpm add {apiInfo.packageName} &amp;&amp; npx ohos-cap sync</code>
              </div>
            )}
          </div>

          {apiInfo.methods.length > 0 && (
            <div className="ip-api-block">
              <h3>方法（Methods）</h3>
              <div className="ip-table-wrap">
                <table className="ip-table">
                  <thead>
                    <tr>
                      <th>方法</th>
                      <th>签名</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apiInfo.methods.map((m) => (
                      <tr key={m.name}>
                        <td><code>{m.name}</code></td>
                        <td><code>{m.signature}</code></td>
                        <td>{m.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {apiInfo.interfaces.length > 0 && (
            <div className="ip-api-block">
              <h3>参数与类型（Options / Props / Results）</h3>
              {apiInfo.interfaces.map((iface) => (
                <div key={iface.name} className="ip-iface-section">
                  <h4><code>{iface.name}</code></h4>
                  <div className="ip-table-wrap">
                    <table className="ip-table">
                      <thead>
                        <tr>
                          <th>属性名</th>
                          <th>类型</th>
                          <th>必填</th>
                          <th>说明</th>
                        </tr>
                      </thead>
                      <tbody>
                        {iface.fields.map((f) => (
                          <tr key={f.name}>
                            <td><code>{f.name}</code></td>
                            <td><code>{f.type}</code></td>
                            <td>{f.required ? '是' : '否'}</td>
                            <td>{f.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {apiInfo.enums.length > 0 && (
            <div className="ip-api-block">
              <h3>枚举常量（Enums）</h3>
              {apiInfo.enums.map((en) => (
                <div key={en.name} className="ip-iface-section">
                  <h4><code>{en.name}</code></h4>
                  <div className="ip-table-wrap">
                    <table className="ip-table">
                      <thead>
                        <tr>
                          <th>枚举项</th>
                          <th>值</th>
                        </tr>
                      </thead>
                      <tbody>
                        {en.members.map((em) => (
                          <tr key={em.key}>
                            <td><code>{em.key}</code></td>
                            <td><code>{em.value}</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
