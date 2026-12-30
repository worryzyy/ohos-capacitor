import { BuilderNode, FrameNode, NodeController, UIContext } from '@kit.ArkUI';
import { CapacitorHost } from './CapacitorHost';
import { CapacitorWebView } from './CapacitorWebView';
import { CapacitorWebViewHooks } from './WebViewHooks';

export interface PreloadWebParams {
  host: CapacitorHost;
  initialUrl?: string;
  textZoomRatio?: number;
  hooks?: CapacitorWebViewHooks;
}

@Builder
function buildPreloadedCapacitorWebView(params: PreloadWebParams): void {
  Column() {
    CapacitorWebView({
      host: params.host,
      initialUrl: params.initialUrl,
      textZoomRatio: params.textZoomRatio,
      hooks: params.hooks
    })
  }
  .width('100%')
  .height('100%')
}

const PRELOAD_BUILDER = wrapBuilder<[PreloadWebParams]>(buildPreloadedCapacitorWebView);

/**
 * ArkUI `NodeController` that owns an offscreen pre-rendered `CapacitorWebView`
 * (`BuilderNode`) for instant-open cold starts or multi-WebView tab pools.
 */
export class PreloadedWebNodeController extends NodeController {
  private rootNode: BuilderNode<[PreloadWebParams]> | null = null;
  private wrapperFrame: FrameNode | null = null;
  private disposed: boolean = false;

  init(uiContext: UIContext, params: PreloadWebParams): void {
    if (this.disposed || this.rootNode !== null) {
      return;
    }
    this.rootNode = new BuilderNode<[PreloadWebParams]>(uiContext);
    this.rootNode.build(PRELOAD_BUILDER, params);
  }

  makeNode(uiContext: UIContext): FrameNode | null {
    if (this.disposed || this.rootNode === null) {
      return null;
    }
    const contentFrame: FrameNode | null = this.rootNode.getFrameNode();
    if (contentFrame === null) {
      return null;
    }
    const existingParent = contentFrame.getParent();
    if (existingParent !== null && existingParent !== undefined) {
      existingParent.removeChild(contentFrame);
    }
    this.wrapperFrame = new FrameNode(uiContext);
    this.wrapperFrame.appendChild(contentFrame);
    return this.wrapperFrame;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.rootNode !== null) {
      this.rootNode.dispose();
      this.rootNode = null;
    }
    this.wrapperFrame = null;
  }
}

/**
 * Registry of pre-warmed `CapacitorWebView` NodeControllers keyed by `webId` / route key.
 * Usage: call `CapacitorPreloadPool.preload('main', uiContext, { host })` in `onWindowStageCreate`,
 * then render `NodeContainer(CapacitorPreloadPool.get('main'))` in any ArkUI page for instant paint.
 */
export class CapacitorPreloadPool {
  private static readonly pool: Map<string, PreloadedWebNodeController> =
    new Map<string, PreloadedWebNodeController>();

  static preload(key: string, uiContext: UIContext, params: PreloadWebParams): PreloadedWebNodeController {
    const existing: PreloadedWebNodeController | undefined = CapacitorPreloadPool.pool.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const ctrl: PreloadedWebNodeController = new PreloadedWebNodeController();
    ctrl.init(uiContext, params);
    CapacitorPreloadPool.pool.set(key, ctrl);
    return ctrl;
  }

  static get(key: string): PreloadedWebNodeController | undefined {
    return CapacitorPreloadPool.pool.get(key);
  }

  static release(key: string): void {
    const ctrl: PreloadedWebNodeController | undefined = CapacitorPreloadPool.pool.get(key);
    if (ctrl !== undefined) {
      ctrl.dispose();
      CapacitorPreloadPool.pool.delete(key);
    }
  }

  static releaseAll(): void {
    CapacitorPreloadPool.pool.forEach((ctrl: PreloadedWebNodeController) => {
      ctrl.dispose();
    });
    CapacitorPreloadPool.pool.clear();
  }
}
