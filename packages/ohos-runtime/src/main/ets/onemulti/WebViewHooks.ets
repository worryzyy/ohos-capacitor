import { webview } from '@kit.ArkWeb';

/**
 * Host lifecycle & security extension hooks for `CapacitorWebView`.
 *
 * Security guarantee:
 * - If `onSslErrorEvent` is not provided (or returns `false`), `CapacitorWebView`
 *   strictly cancels the invalid certificate (`event.handler.handleCancel()`),
 *   never auto-confirming untrusted TLS certificates.
 */
export interface CapacitorWebViewHooks {
  onControllerAttached?: (controller: webview.WebviewController) => void;
  onPageBegin?: (url: string) => void;
  onProgressChange?: (progress: number) => void;
  onPageEnd?: (url: string, controller: webview.WebviewController) => void;
  onPageVisible?: (url: string) => void;
  onErrorReceive?: (event: OnErrorReceiveEvent) => void;
  /**
   * Invoked when the ArkWeb render process exits abnormally.
   * Return `true` if handled manually; return `false` to allow automatic reload when enabled.
   */
  onRenderExited?: (reason: RenderExitReason, controller: webview.WebviewController) => boolean;
  /**
   * Invoked on TLS/SSL validation errors.
   * Return `true` if handled; otherwise `CapacitorWebView` cancels the request by default.
   */
  onSslErrorEvent?: (event: SslErrorEvent) => boolean;
  onExternalNavigation?: (url: string) => void;
  onDownloadStarted?: (url: string, targetPath: string) => void;
  onDownloadCompleted?: (url: string, fullPath: string) => void;
  onDownloadFailed?: (url: string, errorCode: number) => void;
}
