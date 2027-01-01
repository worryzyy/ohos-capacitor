import { abilityAccessCtrl, common, PermissionRequestResult, Permissions } from '@kit.AbilityKit';
import { NodeController, promptAction, window } from '@kit.ArkUI';
import { webview } from '@kit.ArkWeb';
import { fileIo as fs, picker } from '@kit.CoreFileKit';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { Logger } from '../core/Logger';
import { CapacitorHost } from './CapacitorHost';
import { NativeEmbedCreateParams, NativeEmbedInstance } from './NativeEmbedRegistry';
import { CapacitorWebViewHooks } from './WebViewHooks';

const FULLSCREEN_ORIENTATION_TOKEN: string = '__ohos_cap_fullscreen__';

interface NativeEmbedSlot {
  embedId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  controller: NodeController;
}

/**
 * Production ArkUI Web container component for Capacitor 8 on OpenHarmony (Phone, Foldable, Tablet & 2in1 PC).
 *
 * Production capabilities:
 * - Supports multiple independent `CapacitorWebView` instances per page via separate `CapacitorHost`s & `initialUrl`
 * - Native `<input type="file">` bridge (`onShowFileSelector` -> PhotoViewPicker / DocumentViewPicker)
 * - Native W3C WebRTC permission bridge (`onPermissionRequest` -> `abilityAccessCtrl`)
 * - Native `window.alert()` / `window.confirm()` ArkUI dialogs (`onAlert` / `onConfirm`)
 * - Secure-by-default TLS error handling (`onSslErrorEvent` cancels invalid certs unless custom hook handles it)
 * - Automatic ArkWeb render-process crash recovery (`onRenderExited`)
 * - Sandboxed file download delegate (`WebDownloadDelegate`)
 * - Accessibility font zoom lock (`textZoomRatio`)
 * - Accurate `px2vp` Same-Layer Native Embed positioning & touch dispatch
 */
@Component
export struct CapacitorWebView {
  @Require host!: CapacitorHost;
  initialUrl?: string;
  textZoomRatio?: number;
  hooks?: CapacitorWebViewHooks;
  onExternalNavigation?: (url: string) => void;

  private readonly controller: webview.WebviewController = new webview.WebviewController();
  private readonly downloadDelegate: webview.WebDownloadDelegate = new webview.WebDownloadDelegate();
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

  private getEffectiveStartUrl(): string {
    if (this.initialUrl !== undefined && this.initialUrl.length > 0) {
      return this.initialUrl;
    }
    return this.host.bridge.config.getStartUrl();
  }

  private getEffectiveTextZoomRatio(): number {
    const raw: number = this.textZoomRatio !== undefined
      ? Math.round(this.textZoomRatio)
      : this.host.bridge.config.textZoomRatio;
    return Math.min(300, Math.max(50, raw));
  }

  private getKeyboardAvoidMode(): WebKeyboardAvoidMode {
    return this.host.bridge.config.keyboardAvoidMode === 'overlays'
      ? WebKeyboardAvoidMode.OVERLAYS_CONTENT
      : WebKeyboardAvoidMode.RESIZE_CONTENT;
  }

  private setupDownloadDelegate(): void {
    try {
      this.downloadDelegate.onBeforeDownload((item: webview.WebDownloadItem) => {
        const url: string = item.getUrl();
        const rawName: string = item.getSuggestedFileName() || `download_${Date.now()}`;
        const safeName: string = rawName.replace(/[^A-Za-z0-9._-]/g, '_');
        const downloadDir: string = `${this.host.bridge.context.cacheDir}/downloads`;
        try {
          if (!fs.accessSync(downloadDir)) {
            fs.mkdirSync(downloadDir, true);
          }
        } catch {
          // Directory may already exist
        }
        const targetPath: string = `${downloadDir}/${safeName}`;
        this.hooks?.onDownloadStarted?.(url, targetPath);
        item.start(targetPath);
      });
      this.downloadDelegate.onDownloadFinish((item: webview.WebDownloadItem) => {
        const url: string = item.getUrl();
        const fullPath: string = item.getFullPath();
        Logger.info('CapacitorWebView', `Download finished: ${fullPath}`);
        this.hooks?.onDownloadCompleted?.(url, fullPath);
      });
      this.downloadDelegate.onDownloadFailed((item: webview.WebDownloadItem) => {
        const url: string = item.getUrl();
        const errCode: number = item.getLastErrorCode();
        Logger.warn('CapacitorWebView', `Download failed (${errCode}): ${url}`);
        this.hooks?.onDownloadFailed?.(url, errCode);
      });
      this.controller.setDownloadDelegate(this.downloadDelegate);
    } catch (err) {
      Logger.warn('CapacitorWebView', `setDownloadDelegate warning: ${String(err)}`);
    }
  }

  private handleShowFileSelector(event: OnShowFileSelectorEvent): boolean {
    const param: FileSelectorParam = event.fileSelector;
    const acceptTypes: Array<string> = param.getAcceptType() ?? [];
    const isMultiple: boolean = param.getMode() === FileSelectorMode.FileOpenMultipleMode;
    const maxSelect: number = isMultiple ? 9 : 1;

    let wantsMedia: boolean = acceptTypes.length > 0;
    for (let i = 0; i < acceptTypes.length; i++) {
      const t: string = acceptTypes[i].toLowerCase();
      if (!t.startsWith('image/') && !t.startsWith('video/') && t !== '.jpg' && t !== '.jpeg' && t !== '.png' && t !== '.webp' && t !== '.mp4') {
        wantsMedia = false;
        break;
      }
    }

    if (wantsMedia) {
      const options: photoAccessHelper.PhotoSelectOptions = new photoAccessHelper.PhotoSelectOptions();
      options.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_VIDEO_TYPE;
      options.maxSelectNumber = maxSelect;
      const photoPicker: photoAccessHelper.PhotoViewPicker = new photoAccessHelper.PhotoViewPicker();
      photoPicker.select(options).then((res: photoAccessHelper.PhotoSelectResult) => {
        event.result.handleFileList(res.photoUris ?? []);
      }).catch((err: Object) => {
        Logger.warn('CapacitorWebView', `PhotoViewPicker cancelled/failed: ${String(err)}`);
        event.result.handleFileList([]);
      });
      return true;
    }

    const docOptions: picker.DocumentSelectOptions = new picker.DocumentSelectOptions();
    docOptions.maxSelectNumber = maxSelect;
    const docPicker: picker.DocumentViewPicker = new picker.DocumentViewPicker(this.host.bridge.context);
    docPicker.select(docOptions).then((uris: Array<string>) => {
      event.result.handleFileList(uris ?? []);
    }).catch((err: Object) => {
      Logger.warn('CapacitorWebView', `DocumentViewPicker cancelled/failed: ${String(err)}`);
      event.result.handleFileList([]);
    });
    return true;
  }

  private handlePermissionRequest(event: OnPermissionRequestEvent): void {
    // Only allow the app's own authorized bridge origin to request device permissions
    const reqOrigin: string = event.request.getOrigin();
    if (!reqOrigin || !this.host.bridge.policy.isAuthorizedBridgeOrigin(reqOrigin)) {
      Logger.warn('CapacitorWebView', `Denied WebRTC/media permission request from unauthorized origin: ${reqOrigin}`);
      event.request.deny();
      return;
    }

    const resources: Array<string> = event.request.getAccessibleResource() ?? [];
    const ohosPerms: Array<Permissions> = [];
    const allowedResources: Array<string> = [];
    for (let i = 0; i < resources.length; i++) {
      const r: string = resources[i];
      if (r === ProtectedResourceType.VIDEO_CAPTURE) {
        allowedResources.push(r);
        if (!ohosPerms.includes('ohos.permission.CAMERA')) {
          ohosPerms.push('ohos.permission.CAMERA');
        }
      } else if (r === ProtectedResourceType.AUDIO_CAPTURE) {
        allowedResources.push(r);
        if (!ohosPerms.includes('ohos.permission.MICROPHONE')) {
          ohosPerms.push('ohos.permission.MICROPHONE');
        }
      }
    }

    // Never blindly grant unrecognized/other protected resources (e.g. MIDI_SYSEX, sensor/DRM)
    if (ohosPerms.length === 0 || allowedResources.length === 0) {
      Logger.warn('CapacitorWebView', `Denied unsupported protected resource request: ${resources.join(',')}`);
      event.request.deny();
      return;
    }

    const uiCtx: common.UIAbilityContext | null = this.host.bridge.context as common.UIAbilityContext;
    if (uiCtx === null || uiCtx === undefined) {
      event.request.deny();
      return;
    }

    const atManager: abilityAccessCtrl.AtManager = abilityAccessCtrl.createAtManager();
    atManager.requestPermissionsFromUser(uiCtx, ohosPerms).then((result: PermissionRequestResult) => {
      const granted: boolean = result.authResults.length > 0 &&
        result.authResults.every((code: number) => code === 0);
      if (granted) {
        event.request.grant(allowedResources);
      } else {
        event.request.deny();
      }
    }).catch((err: Object) => {
      Logger.warn('CapacitorWebView', `onPermissionRequest failed: ${String(err)}`);
      event.request.deny();
    });
  }

  private handleAlertDialog(event: OnAlertEvent): boolean {
    try {
      promptAction.showDialog({
        title: this.host.bridge.config.appName,
        message: event.message,
        buttons: [{ text: '确定', color: '#0A84FF' }]
      }).then(() => {
        event.result.handleConfirm();
      }).catch(() => {
        event.result.handleCancel();
      });
      return true;
    } catch {
      event.result.handleCancel();
      return false;
    }
  }

  private handleConfirmDialog(event: OnConfirmEvent): boolean {
    try {
      promptAction.showDialog({
        title: this.host.bridge.config.appName,
        message: event.message,
        buttons: [
          { text: '取消', color: '#64748B' },
          { text: '确定', color: '#0A84FF' }
        ]
      }).then((res) => {
        if (res.index === 1) {
          event.result.handleConfirm();
        } else {
          event.result.handleCancel();
        }
      }).catch(() => {
        event.result.handleCancel();
      });
      return true;
    } catch {
      event.result.handleCancel();
      return false;
    }
  }

  private toVp(val: Length | undefined): number {
    if (val === undefined) {
      return 0;
    }
    if (typeof val === 'number') {
      if (isNaN(val)) {
        return 0;
      }
      try {
        return this.getUIContext().px2vp(val);
      } catch {
        return val;
      }
    }
    if (typeof val === 'string') {
      const parsed: number = parseFloat(val);
      if (isNaN(parsed)) {
        return 0;
      }
      try {
        return this.getUIContext().px2vp(parsed);
      } catch {
        return parsed;
      }
    }
    return 0;
  }

  build() {
    Stack({ alignContent: Alignment.TopStart }) {
      // Mount ArkWeb Same-Layer Native Embed NodeContainers behind Web (texture exported into Web surface)
      ForEach(this.embedSlots, (slot: NativeEmbedSlot) => {
        NodeContainer(slot.controller)
          .width(slot.width)
          .height(slot.height)
      }, (slot: NativeEmbedSlot) => slot.embedId)

      Web({
        src: this.getEffectiveStartUrl(),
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
        .textZoomRatio(this.getEffectiveTextZoomRatio())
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
          this.setupDownloadDelegate();
          this.hooks?.onControllerAttached?.(this.controller);
        })
        .onLoadIntercept((event): boolean => {
          const req: WebResourceRequest = event.data;
          const url: string = req.getRequestUrl();
          const isMain: boolean = req.isMainFrame();
          if (this.host.bridge.shouldBlockNavigation(url, isMain)) {
            Logger.info('CapacitorWebView', `External navigation intercepted: ${url}`);
            this.hooks?.onExternalNavigation?.(url);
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
            this.hooks?.onPageBegin?.(event.url);
          }
        })
        .onProgressChange((event) => {
          if (event) {
            this.hooks?.onProgressChange?.(event.newProgress);
          }
        })
        .onPageEnd((event) => {
          if (event && event.url) {
            this.host.bridge.onPageEnd(event.url);
            this.host.oneMulti.syncStateToWeb();
            this.hooks?.onPageEnd?.(event.url, this.controller);
          }
        })
        .onPageVisible((event) => {
          if (event && event.url) {
            this.hooks?.onPageVisible?.(event.url);
          }
        })
        .onErrorReceive((event) => {
          if (event) {
            Logger.warn('CapacitorWebView', `Web error: ${event.error.getErrorCode()} ${event.error.getErrorInfo()}`);
            this.hooks?.onErrorReceive?.(event);
          }
        })
        .onRenderExited((event) => {
          const reason: RenderExitReason = event.renderExitReason;
          Logger.error('CapacitorWebView', `Render process exited (reason=${reason})`);
          const handled: boolean = this.hooks?.onRenderExited?.(reason, this.controller) ?? false;
          if (!handled && this.host.bridge.config.autoReloadOnRenderExit) {
            Logger.info('CapacitorWebView', 'Auto-reloading WebView after abnormal render exit');
            this.host.bridge.reload();
          }
        })
        .onSslErrorEvent((event: SslErrorEvent) => {
          const handled: boolean = this.hooks?.onSslErrorEvent?.(event) ?? false;
          if (!handled) {
            Logger.warn('CapacitorWebView', `Blocked untrusted SSL certificate (error=${event.error})`);
            event.handler.handleCancel();
          }
        })
        .onShowFileSelector((event): boolean => {
          if (!event) {
            return false;
          }
          return this.handleShowFileSelector(event);
        })
        .onPermissionRequest((event) => {
          if (event) {
            this.handlePermissionRequest(event);
          }
        })
        .onAlert((event): boolean => {
          if (!event) {
            return false;
          }
          return this.handleAlertDialog(event);
        })
        .onConfirm((event): boolean => {
          if (!event) {
            return false;
          }
          return this.handleConfirmDialog(event);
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
          const info = embed.info;
          const xVp: number = this.toVp(info?.position?.x);
          const yVp: number = this.toVp(info?.position?.y);
          const widthVp: number = this.toVp(info?.width);
          const heightVp: number = this.toVp(info?.height);

          if (embed.status === NativeEmbedStatus.CREATE) {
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
                x: xVp,
                y: yVp,
                width: widthVp,
                height: heightVp,
                controller: created.controller
              });
              this.embedSlots = filtered;
            }
          } else if (embed.status === NativeEmbedStatus.UPDATE) {
            this.host.nativeEmbed.updateInstance(embedId, widthVp, heightVp);
            this.embedSlots = this.embedSlots.map((slot: NativeEmbedSlot): NativeEmbedSlot => {
              if (slot.embedId !== embedId) {
                return slot;
              }
              return {
                embedId: slot.embedId,
                x: xVp,
                y: yVp,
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
            const handled: boolean = this.host.nativeEmbed.dispatchTouch(embedId, touch.touchEvent);
            touch.result?.setGestureEventResult(handled);
          }
        })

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
