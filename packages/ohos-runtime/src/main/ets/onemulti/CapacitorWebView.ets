import { NodeController, window } from '@kit.ArkUI';
import { webview } from '@kit.ArkWeb';
import { Logger } from '../core/Logger';
import { CapacitorHost } from './CapacitorHost';
import { NativeEmbedCreateParams, NativeEmbedInstance } from './NativeEmbedRegistry';

const FULLSCREEN_ORIENTATION_TOKEN: string = '__ohos_cap_fullscreen__';

interface NativeEmbedSlot {
  embedId: string;
  width: number;
  height: number;
  controller: NodeController;
}

/**
 * Production ArkUI Web container component for Capacitor 8 on OpenHarmony (Phone, Foldable, Tablet & 2in1 PC).
 *
 * Lifecycle ownership:
 * - `CapacitorHost` (bridge + plugins + OneMultiController) is owned by the Ability/WindowStage.
 * - `CapacitorWebView.aboutToDisappear()` only detaches its own WebviewController, releases its
 *   fullscreen orientation lock, and destroys its local embed instances so the host remains safely reusable.
 */
@Component
export struct CapacitorWebView {
  @Require host!: CapacitorHost;
  onExternalNavigation?: (url: string) => void;

  private readonly controller: webview.WebviewController = new webview.WebviewController();
  @State private embedSlots: Array<NativeEmbedSlot> = [];
  @State private splashVisible: boolean = false;
  private fullScreenExitHandler: FullScreenExitHandler | null = null;

  aboutToAppear(): void {
    this.splashVisible = this.host.bridge.isSplashVisible();
    this.host.bridge.setSplashListener((visible: boolean) => {
      this.splashVisible = visible;
    });
  }

  aboutToDisappear(): void {
    this.host.bridge.setSplashListener(null);
    this.fullScreenExitHandler = null;
    this.host.oneMulti.orientationManager.release(FULLSCREEN_ORIENTATION_TOKEN).catch((err: Object) => {
      Logger.warn('CapacitorWebView', `release fullscreen orientation warning: ${String(err)}`);
    });
    this.host.nativeEmbed.destroyAll();
    this.embedSlots = [];
    // Detach only this component's WebviewController; keep shared host.bridge & host.oneMulti intact
    this.host.bridge.detachController();
  }

  private getKeyboardAvoidMode(): WebKeyboardAvoidMode {
    return this.host.bridge.config.keyboardAvoidMode === 'overlays'
      ? WebKeyboardAvoidMode.OVERLAYS_CONTENT
      : WebKeyboardAvoidMode.RESIZE_CONTENT;
  }

  build() {
    Stack({ alignContent: Alignment.TopStart }) {
      Web({
        src: this.host.bridge.config.getStartUrl(),
        controller: this.controller
      })
        .width('100%')
        .height('100%')
        .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .databaseAccess(true)
        .fileAccess(false)
        .metaViewport(true)
        .keyboardAvoidMode(this.getKeyboardAvoidMode())
        .enableNativeEmbedMode(true)
        .javaScriptOnDocumentStart([
          {
            script: this.host.bridge.getDocumentStartScript(),
            scriptRules: this.host.bridge.getDocumentStartScriptRules()
          }
        ])
        .onControllerAttached(() => {
          this.host.bridge.attachController(this.controller);
        })
        .onLoadIntercept((event): boolean => {
          const req: WebResourceRequest = event.data;
          const url: string = req.getRequestUrl();
          const isMain: boolean = req.isMainFrame();
          if (this.host.bridge.shouldBlockNavigation(url, isMain)) {
            Logger.info('CapacitorWebView', `External navigation intercepted: ${url}`);
            if (this.onExternalNavigation) {
              this.onExternalNavigation(url);
            }
            return true;
          }
          return false;
        })
        .onPageBegin((event) => {
          if (event && event.url) {
            this.host.bridge.onPageBegin(event.url);
          }
        })
        .onPageEnd((event) => {
          if (event && event.url) {
            this.host.bridge.onPageEnd(event.url);
            this.host.oneMulti.syncStateToWeb();
          }
        })
        .onConsole((event): boolean => {
          if (this.host.bridge.config.webContentsDebuggingEnabled && event && event.message) {
            Logger.info('WebConsole', event.message.getMessage());
          }
          return false;
        })
        .onFullScreenEnter((event) => {
          this.fullScreenExitHandler = event.handler;
          this.host.oneMulti.orientationManager.request(
            FULLSCREEN_ORIENTATION_TOKEN,
            window.Orientation.AUTO_ROTATION_LANDSCAPE,
            true
          ).catch((err: Object) => {
            Logger.warn('CapacitorWebView', `fullscreen orientation request warning: ${String(err)}`);
          });
        })
        .onFullScreenExit(() => {
          this.fullScreenExitHandler = null;
          this.host.oneMulti.orientationManager.release(FULLSCREEN_ORIENTATION_TOKEN).catch((err: Object) => {
            Logger.warn('CapacitorWebView', `fullscreen orientation release warning: ${String(err)}`);
          });
        })
        .onNativeEmbedLifecycleChange((embed) => {
          const embedId: string = embed.embedId ?? '';
          if (embedId.length === 0) {
            return;
          }
          if (embed.status === NativeEmbedStatus.CREATE) {
            const info = embed.info;
            const widthVp: number = info?.width ?? 0;
            const heightVp: number = info?.height ?? 0;
            const createParams: NativeEmbedCreateParams = {
              embedId,
              surfaceId: embed.surfaceId ?? '',
              embedType: info?.type ?? '',
              width: widthVp,
              height: heightVp,
              params: info?.params ?? new Map<string, string>()
            };
            const created: NativeEmbedInstance | null = this.host.nativeEmbed.createInstance(
              this.getUIContext(),
              createParams
            );
            if (created !== null) {
              const filtered: Array<NativeEmbedSlot> = this.embedSlots.filter(
                (s: NativeEmbedSlot) => s.embedId !== embedId
              );
              filtered.push({
                embedId,
                width: widthVp,
                height: heightVp,
                controller: created.controller
              });
              this.embedSlots = filtered;
            }
          } else if (embed.status === NativeEmbedStatus.UPDATE) {
            const info = embed.info;
            const widthVp: number = info?.width ?? 0;
            const heightVp: number = info?.height ?? 0;
            this.host.nativeEmbed.updateInstance(embedId, widthVp, heightVp);
            this.embedSlots = this.embedSlots.map((slot: NativeEmbedSlot): NativeEmbedSlot => {
              if (slot.embedId !== embedId) {
                return slot;
              }
              return {
                embedId: slot.embedId,
                width: widthVp,
                height: heightVp,
                controller: slot.controller
              };
            });
          } else if (embed.status === NativeEmbedStatus.DESTROY) {
            this.host.nativeEmbed.destroyInstance(embedId);
            this.embedSlots = this.embedSlots.filter((s: NativeEmbedSlot) => s.embedId !== embedId);
          }
        })
        .onNativeEmbedGestureEvent((touch) => {
          const embedId: string = touch.embedId ?? '';
          if (embedId.length > 0 && touch.touchEvent) {
            this.host.nativeEmbed.dispatchTouch(embedId, touch.touchEvent);
          }
        })

      // Render ArkWeb Native Embed slots with their reported geometry (zero non-null assertions)
      ForEach(this.embedSlots, (slot: NativeEmbedSlot) => {
        NodeContainer(slot.controller)
          .width(slot.width)
          .height(slot.height)
          .hitTestBehavior(HitTestMode.None)
      }, (slot: NativeEmbedSlot) => slot.embedId)

      // Native ArkUI SplashScreen overlay controlled by `@ohos-capacitor/splash-screen`
      if (this.splashVisible) {
        Column() {
          LoadingProgress()
            .width(48)
            .height(48)
            .color('#0EA5E9')
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)
        .alignItems(HorizontalAlign.Center)
        .backgroundColor('#FFFFFF')
      }
    }
    .width('100%')
    .height('100%')
    .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])
  }
}
