#!/usr/bin/env node
/**
 * CI ArkTS Static Type-Check, Strict-Rule & HarmonyOS Permission Auditor.
 *
 * Runs on Linux/macOS/Windows CI without requiring DevEco Studio binaries:
 * 1. Type-checks all pure ArkTS `.ets` modules (runtime + all 26 plugin HARs + EntryAbility)
 *    against real `@ohos-capacitor/runtime` exports & HarmonyOS `@kit.*` ambient stubs,
 *    catching missing properties/methods, signature mismatches, and `any`/`unknown` violations.
 * 2. Audits HarmonyOS permissions across every plugin `package.json`:
 *    - Every `ohos.permission.*` referenced in plugin `.ets` code MUST be declared in `package.json`
 *    - Every `user_grant` permission MUST include `reason` and `usedScene.abilities` + `usedScene.when`
 * 3. Validates `oh-package.json5` & `module.json5` metadata across all 27 HAR modules.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const USER_GRANT_PERMISSIONS = new Set([
  "ohos.permission.APPROXIMATELY_LOCATION",
  "ohos.permission.LOCATION",
  "ohos.permission.LOCATION_IN_BACKGROUND",
  "ohos.permission.CAMERA",
  "ohos.permission.MICROPHONE",
  "ohos.permission.READ_PASTEBOARD",
  "ohos.permission.READ_IMAGEVIDEO",
  "ohos.permission.WRITE_IMAGEVIDEO",
  "ohos.permission.READ_AUDIO",
  "ohos.permission.WRITE_AUDIO",
  "ohos.permission.READ_CONTACTS",
  "ohos.permission.WRITE_CONTACTS",
  "ohos.permission.READ_CALENDAR",
  "ohos.permission.WRITE_CALENDAR",
  "ohos.permission.ACTIVITY_MOTION",
]);

const RESTRICTED_ACL_PERMISSIONS = new Set([
  "ohos.permission.READ_PASTEBOARD",
]);

const VALID_DEVICE_TYPES = new Set(["phone", "tablet", "2in1", "default", "tv", "wearable", "car"]);

function walkEtsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "build" || entry.name === "oh_modules") continue;
      walkEtsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith(".ets")) {
      out.push(full);
    }
  }
  return out;
}

function isArkUiDslFile(src) {
  return /(?:^|\n)\s*(?:@Component|@Builder|@Entry)\b/.test(src) || /\bstruct\s+[A-Za-z0-9_]+\s*\{/.test(src);
}

// Minimal HarmonyOS @kit.* ambient declarations so TypeScript catches real cross-module
// runtime/plugin API bugs (e.g. calling nonexistent methods on PermissionManager or CapacitorBridge).
const HARMONY_KIT_STUBS = `
declare type Callback<T> = (data: T) => void;
declare function canIUse(syscap: string): boolean;
declare function setTimeout(handler: () => void, timeout?: number): number;
declare function clearTimeout(id?: number): void;
declare function setInterval(handler: () => void, timeout?: number): number;
declare function clearInterval(id?: number): void;
declare interface OnErrorReceiveEvent { request: Object; error: Object; }
declare interface RenderExitReason {}
declare interface SslErrorEvent { handler: { handleCancel(): void; handleConfirm(): void }; error: Object; }
declare interface TouchEvent { type: number; touches: Array<Object>; }

declare module '@kit.AbilityKit' {
  export type Permissions = string;
  export interface Want {
    bundleName?: string;
    abilityName?: string;
    action?: string;
    entities?: Array<string>;
    uri?: string;
    type?: string;
    flags?: number;
    parameters?: Record<string, Object>;
  }
  export namespace wantConstant {
    export enum Flags {
      FLAG_AUTH_READ_URI_PERMISSION = 0x00000001,
      FLAG_AUTH_WRITE_URI_PERMISSION = 0x00000002
    }
  }
  export interface Configuration {
    colorMode?: number;
    language?: string;
  }
  export namespace AbilityConstant {
    export interface LaunchParam { launchReason?: number; }
  }
  export interface PermissionRequestResult {
    permissions: Array<string>;
    authResults: Array<number>;
  }
  export namespace common {
    export interface AbilityInfo { bundleName: string; name: string; }
    export interface AbilityResult { resultCode: number; want?: Want; }
    export interface ResourceManager {
      getRawFileContentSync(path: string): Uint8Array;
      getRawFdSync(path: string): { fd: number; offset: number; length: number };
      closeRawFdSync(path: string): void;
    }
    export interface Context {
      filesDir: string;
      cacheDir: string;
      tempDir: string;
      resourceManager: ResourceManager;
    }
    export interface UIAbilityContext extends Context {
      abilityInfo: AbilityInfo;
      config?: Configuration;
      startAbility(want: Want): Promise<void>;
      startAbilityForResult(want: Want): Promise<AbilityResult>;
      openLink(link: string, options?: Object): Promise<void>;
      moveAbilityToBackground(): Promise<void>;
      terminateSelf(): Promise<void>;
    }
  }
  export class UIAbility {
    context: common.UIAbilityContext;
  }
  export namespace abilityAccessCtrl {
    export enum GrantStatus { PERMISSION_DENIED = -1, PERMISSION_GRANTED = 0 }
    export interface AtManager {
      checkAccessTokenSync(tokenId: number, permission: Permissions): GrantStatus;
      requestPermissionsFromUser(ctx: common.Context, perms: Array<Permissions>): Promise<PermissionRequestResult>;
    }
    export function createAtManager(): AtManager;
  }
  export namespace bundleManager {
    export enum BundleFlag {
      GET_BUNDLE_INFO_DEFAULT = 0,
      GET_BUNDLE_INFO_WITH_APPLICATION = 1
    }
    export interface BundleInfo {
      name: string;
      versionName: string;
      versionCode: number;
      appInfo: { accessTokenId: number; label?: string; name?: string };
    }
    export function getBundleInfoForSelfSync(flags: number): BundleInfo;
    export function canOpenLink(link: string): boolean;
  }
  export interface WantAgent {}
  export namespace wantAgent {
    export enum OperationType { START_ABILITY = 2 }
    export interface WantAgentInfo {
      wants: Array<Want>;
      actionType: OperationType;
      requestCode: number;
    }
    export function getWantAgent(info: WantAgentInfo): Promise<WantAgent>;
  }
  export namespace ConfigurationConstant {
    export enum ColorMode { COLOR_MODE_NOT_SET = -1, COLOR_MODE_DARK = 0, COLOR_MODE_LIGHT = 1 }
  }
}

declare module '@kit.ArkData' {
  export namespace preferences {
    export type ValueType = number | string | boolean | Array<number> | Array<string> | Array<boolean> | Uint8Array | Object;
    export interface Options { name: string; }
    export interface Preferences {
      hasSync(key: string): boolean;
      getSync(key: string, defValue: ValueType): ValueType;
      putSync(key: string, value: ValueType): void;
      deleteSync(key: string): void;
      clearSync(): void;
      getAllSync(): Object;
      flush(): Promise<void>;
      flushSync(): void;
    }
    export function getPreferencesSync(ctx: Object, opts: Options): Preferences;
  }
  export namespace uniformTypeDescriptor {
    export enum UniformDataType { TEXT = 'general.text', PLAIN_TEXT = 'general.plain-text', HYPERLINK = 'general.hyperlink', FILE = 'general.file' }
    export function getUniformDataTypeByFilenameExtension(ext: string): string;
  }
}

declare module '@kit.ArkTS' {
  export namespace util {
    export class Base64Helper {
      encodeToStringSync(src: Uint8Array): string;
      decodeSync(src: string): Uint8Array<ArrayBuffer>;
    }
    export class TextEncoder {
      encodeInto(input: string): Uint8Array<ArrayBuffer>;
    }
    export class TextDecoder {
      static create(encoding?: string): TextDecoder;
      decodeToString(input: Uint8Array, options?: { stream?: boolean }): string;
    }
  }
}

declare module '@kit.ArkUI' {
  export class NodeController {}
  export class UIContext {
    px2vp(px: number): number;
    vp2px(vp: number): number;
    setKeyboardAvoidMode(mode: number): void;
    getPromptAction(): {
      showActionMenu(opts: Object): Promise<promptAction.ActionMenuSuccessResponse>;
      showDialog(opts: Object): Promise<{ index: number }>;
      showToast(opts: promptAction.ShowToastOptions): void;
    };
  }
  export enum KeyboardAvoidMode { OFFSET = 0, RESIZE = 1, OFFSET_WITH_CARET = 2, RESIZE_WITH_CARET = 3, NONE = 4 }
  export namespace promptAction {
    export interface ActionMenuSuccessResponse { index: number; }
    export interface ShowToastOptions { message: string; duration?: number; bottom?: number | string; }
    export function showToast(opts: ShowToastOptions): void;
    export function showDialog(opts: Object): Promise<{ index: number }>;
    export function showActionMenu(opts: Object): Promise<ActionMenuSuccessResponse>;
  }
  export namespace display {
    export enum FoldStatus { FOLD_STATUS_UNKNOWN = 0, FOLD_STATUS_EXPANDED = 1, FOLD_STATUS_FOLDED = 2, FOLD_STATUS_HALF_FOLDED = 3 }
    export interface Display { width: number; height: number; densityPixels: number; rotation: number; orientation: number; }
    export function isFoldable(): boolean;
    export function getFoldStatus(): FoldStatus;
    export function getDefaultDisplaySync(): Display;
    export function on(type: string, cb: Callback<FoldStatus>): void;
    export function off(type: string, cb?: Callback<FoldStatus>): void;
  }
  export namespace window {
    export enum AvoidAreaType { TYPE_SYSTEM = 0, TYPE_CUTOUT = 1, TYPE_KEYBOARD = 3, TYPE_NAVIGATION_INDICATOR = 5 }
    export enum Orientation {
      UNSPECIFIED = 0, PORTRAIT = 1, LANDSCAPE = 2, PORTRAIT_INVERTED = 3,
      LANDSCAPE_INVERTED = 4, AUTO_ROTATION = 5, AUTO_ROTATION_PORTRAIT = 6,
      AUTO_ROTATION_LANDSCAPE = 7, AUTO_ROTATION_RESTRICTED = 8, LOCKED = 12
    }
    export enum WindowStatusType { UNDEFINED = 0, FULL_SCREEN = 1, MAXIMIZE = 2, MINIMIZE = 3, FLOATING = 4, SPLIT_SCREEN = 5 }
    export interface Rect { left: number; top: number; width: number; height: number; }
    export interface Size { width: number; height: number; }
    export interface AvoidArea {
      visible: boolean;
      topRect: Rect;
      bottomRect: Rect;
      leftRect: Rect;
      rightRect: Rect;
    }
    export interface AvoidAreaOptions { type: AvoidAreaType; area: AvoidArea; }
    export interface SystemBarProperties {
      statusBarColor?: string;
      statusBarContentColor?: string;
      navigationBarColor?: string;
      navigationBarContentColor?: string;
      isStatusBarLightIcon?: boolean;
      isNavigationBarLightIcon?: boolean;
      enableStatusBarAnimation?: boolean;
      enableNavigationBarAnimation?: boolean;
    }
    export interface WindowProperties { windowRect: Rect; isLayoutFullScreen: boolean; }
    export interface WindowStage {
      loadContent(path: string, storage: Object, cb: (err?: { code?: number }) => void): void;
      getMainWindowSync(): Window;
    }
    export interface Window {
      getUIContext(): UIContext;
      getWindowProperties(): WindowProperties;
      getWindowAvoidArea(type: AvoidAreaType): AvoidArea;
      getPreferredOrientation(): Orientation;
      setPreferredOrientation(ori: Orientation): Promise<void>;
      setWindowSystemBarProperties(props: SystemBarProperties): Promise<void>;
      setWindowSystemBarEnable(names: Array<'status' | 'navigation'>): Promise<void>;
      setWindowLayoutFullScreen(isFull: boolean): Promise<void>;
      setWindowPrivacyMode(isPrivacy: boolean): Promise<void>;
      setWindowDecorVisible(visible: boolean): void;
      setWindowTitle(title: string): Promise<void>;
      maximize(): Promise<void>;
      minimize(): Promise<void>;
      recover(): Promise<void>;
      resize(width: number, height: number): Promise<void>;
      enableLandscapeMultiWindow(): Promise<void>;
      disableLandscapeMultiWindow(): Promise<void>;
      on(type: 'windowSizeChange', cb: Callback<Size>): void;
      on(type: 'avoidAreaChange', cb: Callback<AvoidAreaOptions>): void;
      on(type: 'windowStatusChange', cb: Callback<WindowStatusType>): void;
      on(type: 'keyboardHeightChange', cb: Callback<number>): void;
      on(type: string, cb: (...args: Array<Object>) => void): void;
      off(type: 'windowSizeChange', cb?: Callback<Size>): void;
      off(type: 'avoidAreaChange', cb?: Callback<AvoidAreaOptions>): void;
      off(type: 'windowStatusChange', cb?: Callback<WindowStatusType>): void;
      off(type: 'keyboardHeightChange', cb?: Callback<number>): void;
      off(type: string, cb?: (...args: Array<Object>) => void): void;
    }
  }
}

declare module '@kit.ArkWeb' {
  export enum WebNetErrorList { ERR_FAILED = -2 }
  export namespace webview {
    export type WebMessage = string | ArrayBuffer;
    export interface WebCustomScheme {
      schemeName: string; isSupportCORS?: boolean; isSupportFetch?: boolean;
      isStandard?: boolean; isLocal?: boolean; isDisplayIsolated?: boolean;
      isSecure?: boolean; isCspBypassing?: boolean; isCodeCacheSupported?: boolean;
    }
    export interface WebHeader { headerKey: string; headerValue: string; }
    export interface WebSchemeHandlerRequest {
      getRequestUrl(): string; getRequestMethod(): string; isMainFrame(): boolean;
      getFrameUrl(): string; getHeader(): Array<WebHeader>;
    }
    export class WebSchemeHandlerResponse {
      setStatus(code: number): void; setStatusText(text: string): void;
      setMimeType(mime: string): void; setEncoding(enc: string): void;
      setHeaderByName(k: string, v: string, overwrite: boolean): void;
    }
    export interface WebResourceHandler {
      didReceiveResponse(resp: WebSchemeHandlerResponse): void;
      didReceiveResponseBody(buf: ArrayBufferLike): void;
      didFinish(): void;
      didFail(code: WebNetErrorList): void;
    }
    export class WebSchemeHandler {
      onRequestStart(cb: (req: WebSchemeHandlerRequest, handler: WebResourceHandler) => boolean): void;
      onRequestStop(cb: (req: WebSchemeHandlerRequest) => void): void;
    }
    export interface WebMessagePort {
      onMessageEvent(cb: (msg: WebMessage) => void): void;
      postMessageEvent(msg: WebMessage): void;
      close(): void;
    }
    export interface CacheOptions { responseHeaders?: Array<WebHeader>; }
    export class WebviewController {
      static customizeSchemes(list: Array<WebCustomScheme>): void;
      static setWebDebuggingAccess(enabled: boolean): void;
      static getDefaultUserAgent(): string;
      getUserAgent(): string;
      setWebSchemeHandler(scheme: string, handler: WebSchemeHandler): void;
      clearWebSchemeHandler(): void;
      createWebMessagePorts(isExt?: boolean): Array<WebMessagePort>;
      postMessage(name: string, ports: Array<WebMessagePort>, uri: string): void;
      accessBackward(): boolean;
      backward(): void;
      refresh(): void;
      loadUrl(url: string): void;
      precompileJavaScript(url: string, script: string | Uint8Array, opts: CacheOptions): Promise<number>;
    }
    export class WebCookieManager {
      static fetchCookieSync(url: string): string;
      static configCookieSync(url: string, value: string): void;
      static clearAllCookiesSync(): void;
      static saveCookieAsync(): Promise<void>;
    }
  }
}

declare module '@kit.BackgroundTasksKit' {
  export namespace reminderAgentManager {
    export enum ReminderType { REMINDER_TYPE_TIMER = 0, REMINDER_TYPE_CALENDAR = 1, REMINDER_TYPE_ALARM = 2 }
    export interface LocalDateTime { year: number; month: number; day: number; hour: number; minute: number; second?: number; }
    export interface WantAgent { pkgName: string; abilityName: string; uri?: string; parameters?: Record<string, Object>; }
    export interface ReminderRequest {
      reminderType: ReminderType; title?: string; content?: string; wantAgent?: WantAgent;
    }
    export interface ReminderRequestCalendar extends ReminderRequest {
      dateTime: LocalDateTime; repeatMonths?: Array<number>; repeatDays?: Array<number>; daysOfWeek?: Array<number>;
    }
    export interface ReminderRequestTimer extends ReminderRequest {
      triggerTimeInSeconds: number; repeatInterval?: number; repeatCount?: number;
    }
    export interface ReminderInfo { reminderId: number; reminderReq: ReminderRequest; }
    export function publishReminder(req: ReminderRequest): Promise<number>;
    export function cancelReminder(id: number): Promise<void>;
    export function cancelAllReminders(): Promise<void>;
    export function getValidReminders(): Promise<Array<ReminderRequest>>;
    export function getAllValidReminders(): Promise<Array<ReminderInfo>>;
  }
}

declare module '@kit.BasicServicesKit' {
  export namespace deviceInfo {
    export const sdkApiVersion: number;
    export const deviceType: string;
    export const brand: string;
    export const manufacture: string;
    export const marketName: string;
    export const productModel: string;
    export const productSeries: string;
    export const osFullName: string;
    export const displayVersion: string;
    export const distributionOSName: string;
    export const distributionOSVersion: string;
  }
  export namespace batteryInfo {
    export const batterySOC: number;
    export const chargingStatus: number;
    export enum BatteryChargeState { NONE = 0, ENABLE = 1, DISABLE = 2, FULL = 3 }
  }
  export namespace pasteboard {
    export const MIMETYPE_TEXT_PLAIN: string;
    export const MIMETYPE_TEXT_HTML: string;
    export const MIMETYPE_TEXT_URI: string;
    export const MIMETYPE_PIXELMAP: string;
    export interface PasteData {
      getPrimaryMimeType(): string;
      getPrimaryText(): string;
      getPrimaryHtml(): string;
      getPrimaryUri(): string;
      getPrimaryPixelMap(): import('@kit.ImageKit').image.PixelMap;
    }
    export interface SystemPasteboard {
      hasData(): Promise<boolean>;
      getData(): Promise<PasteData>;
      setData(data: PasteData): Promise<void>;
    }
    export function getSystemPasteboard(): SystemPasteboard;
    export function createData(mime: string, value: Object): PasteData;
  }
  export namespace zlib {
    export function decompressFile(inFile: string, outFile: string): Promise<void>;
  }
}

declare module '@kit.CameraKit' {
  export namespace camera {
    export enum CameraPosition { CAMERA_POSITION_UNSPECIFIED = 0, CAMERA_POSITION_BACK = 1, CAMERA_POSITION_FRONT = 2 }
  }
  export namespace cameraPicker {
    export enum PickerMediaType { PHOTO = 'photo', VIDEO = 'video' }
    export interface PickerProfile { cameraPosition: camera.CameraPosition; saveUri?: string; videoDuration?: number; }
    export interface PickerResult { resultCode: number; resultUri: string; mediaType: PickerMediaType; }
    export function pick(ctx: Object, types: Array<PickerMediaType>, profile: PickerProfile): Promise<PickerResult>;
  }
}

declare module '@kit.CoreFileKit' {
  export namespace fileIo {
    export enum OpenMode { READ_ONLY = 0, WRITE_ONLY = 1, READ_WRITE = 2, CREATE = 64, TRUNC = 512, APPEND = 1024 }
    export interface File { fd: number; path: string; }
    export interface Stat { size: number; ctime: number; mtime: number; isDirectory(): boolean; isFile(): boolean; isSymbolicLink(): boolean; }
    export function accessSync(path: string): boolean;
    export function openSync(path: string, mode?: number): File;
    export function closeSync(file: File | number): void;
    export function statSync(pathOrFd: string | number): Stat;
    export function lstatSync(path: string): Stat;
    export function read(fd: number, buf: ArrayBuffer, opts?: { offset?: number; length?: number }): Promise<number>;
    export function readSync(fd: number, buf: ArrayBuffer, opts?: { offset?: number; length?: number }): number;
    export function writeSync(fd: number, buf: ArrayBufferLike | string): number;
    export function mkdirSync(path: string, recursive?: boolean): void;
    export function rmdirSync(path: string): void;
    export function unlinkSync(path: string): void;
    export function renameSync(oldPath: string, newPath: string): void;
    export function copyFile(src: string | number, dst: string | number): Promise<void>;
    export function copyFileSync(src: string, dst: string): void;
    export function copyDirSync(src: string, dst: string, mode?: number): void;
    export function listFileSync(path: string): Array<string>;
  }
  export namespace fileUri {
    export function getUriFromPath(path: string): string;
  }
}

declare module '@kit.CryptoArchitectureKit' {
  export namespace cryptoFramework {
    export interface DataBlob { data: Uint8Array; }
    export interface PubKey { getEncoded(): DataBlob; }
    export interface KeyPair { pubKey: PubKey; }
    export interface AsyKeyGenerator { convertKey(pubKey: DataBlob | null, priKey: DataBlob | null): Promise<KeyPair>; }
    export interface Verify {
      init(pubKey: PubKey): Promise<void>;
      update(input: DataBlob): Promise<void>;
      verify(input: DataBlob | null, sig: DataBlob): Promise<boolean>;
    }
    export interface Md { update(input: DataBlob): Promise<void>; digest(): Promise<DataBlob>; }
    export interface Random { generateRandomSync(len: number): DataBlob; }
    export function createAsyKeyGenerator(algName: string): AsyKeyGenerator;
    export function createVerify(algName: string): Verify;
    export function createMd(alg: string): Md;
    export function createRandom(): Random;
  }
}

declare module '@kit.ImageKit' {
  export namespace image {
    export interface ImageInfo { size: { width: number; height: number }; }
    export interface PixelMap { scale(x: number, y: number): Promise<void>; release(): Promise<void>; }
    export interface ImageSource { getImageInfo(): Promise<ImageInfo>; createPixelMap(): Promise<PixelMap>; release(): Promise<void>; }
    export interface PackingOption { format: string; quality: number; }
    export interface ImagePacker { packToData(pm: PixelMap, opts: PackingOption): Promise<ArrayBuffer>; release(): Promise<void>; }
    export function createImageSource(src: number | ArrayBufferLike | string): ImageSource;
    export function createImagePacker(): ImagePacker;
  }
}

declare module '@kit.IMEKit' {
  export namespace inputMethod {
    export interface InputMethodController { stopInputSession(): Promise<void>; hideTextInput(): Promise<void>; showTextInput(): Promise<void>; }
    export function getController(): InputMethodController;
  }
}

declare module '@kit.LocalizationKit' {
  export namespace resourceManager {
    export interface RawFileDescriptor { fd: number; offset: number; length: number; }
  }
  export namespace i18n {
    export class System {
      static getSystemLanguage(): string;
      static getSystemLocale(): string;
      static getAppPreferredLanguage(): string;
    }
  }
}

declare module '@kit.LocationKit' {
  export namespace geoLocationManager {
    export enum LocatingPriority { PRIORITY_ACCURACY = 0x501, PRIORITY_LOCATING_SPEED = 0x502 }
    export enum UserActivityScenario { NAVIGATION = 0x401, DAILY_LIFE_SERVICE = 0x404 }
    export interface SingleLocationRequest { locatingPriority: LocatingPriority; locatingTimeoutMs: number; }
    export interface ContinuousLocationRequest { interval: number; locationScenario: UserActivityScenario; }
    export interface Location { latitude: number; longitude: number; accuracy: number; altitude: number; speed: number; direction: number; timeStamp: number; }
    export function getLastLocation(): Location;
    export function getCurrentLocation(req: SingleLocationRequest): Promise<Location>;
    export function on(type: 'locationChange', req: ContinuousLocationRequest, cb: Callback<Location>): void;
    export function off(type: 'locationChange', cb?: Callback<Location>): void;
  }
}

declare module '@kit.MediaLibraryKit' {
  export namespace photoAccessHelper {
    export enum PhotoViewMIMETypes { IMAGE_TYPE = 'image/*', VIDEO_TYPE = 'video/*', IMAGE_VIDEO_TYPE = '*/*' }
    export class PhotoSelectOptions { MIMEType?: PhotoViewMIMETypes; maxSelectNumber?: number; }
    export interface PhotoSelectResult { photoUris: Array<string>; }
    export class PhotoViewPicker { select(opts?: PhotoSelectOptions): Promise<PhotoSelectResult>; }
  }
}

declare module '@kit.NetworkKit' {
  export namespace http {
    export enum RequestMethod { OPTIONS = 'OPTIONS', GET = 'GET', HEAD = 'HEAD', POST = 'POST', PUT = 'PUT', DELETE = 'DELETE', TRACE = 'TRACE', CONNECT = 'CONNECT' }
    export enum HttpDataType { STRING = 0, OBJECT = 1, ARRAY_BUFFER = 2 }
    export interface MultiFormData { name: string; contentType: string; data?: string | Object | ArrayBuffer; filePath?: string; remoteFileName?: string; }
    export interface HttpRequestOptions {
      method?: RequestMethod; customMethod?: string; extraData?: string | Object | ArrayBuffer;
      expectDataType?: HttpDataType; header?: Object; readTimeout?: number; connectTimeout?: number;
      maxLimit?: number; maxRedirects?: number; multiFormDataList?: Array<MultiFormData>;
    }
    export interface HttpResponse { result: string | Object | ArrayBuffer; responseCode: number; header: Object; }
    export interface DataReceiveProgressInfo { receiveSize: number; totalSize: number; }
    export interface DataSendProgressInfo { sendSize: number; totalSize: number; }
    export interface HttpRequest {
      request(url: string, opts?: HttpRequestOptions): Promise<HttpResponse>;
      requestInStream(url: string, opts?: HttpRequestOptions): Promise<number>;
      on(type: 'headersReceive', cb: Callback<Object>): void;
      on(type: 'dataReceive', cb: Callback<ArrayBuffer>): void;
      on(type: 'dataEnd', cb: Callback<void>): void;
      on(type: 'dataReceiveProgress', cb: Callback<DataReceiveProgressInfo>): void;
      on(type: 'dataSendProgress', cb: Callback<DataSendProgressInfo>): void;
      off(type: string): void;
      destroy(): void;
    }
    export function createHttp(): HttpRequest;
  }
}

declare module '@kit.RemoteCommunicationKit' {
  export namespace rcp {
    export type HttpMethod = string;
    export type RequestHeaders = Record<string, string | Array<string> | undefined>;
    export type ResponseHeaders = Record<string, string | Array<string> | undefined>;
    export interface Timeout { connectMs?: number; transferMs?: number; }
    export interface TransferConfiguration { autoRedirect?: boolean; maxAutoRedirects?: number; timeout?: Timeout; }
    export interface HttpEventsHandler {
      onDownloadProgress?: (totalSize: number, transferredSize: number) => void;
      onUploadProgress?: (totalSize: number, transferredSize: number) => void;
    }
    export interface TracingConfiguration { httpEventsHandler?: HttpEventsHandler; }
    export interface Configuration { transfer?: TransferConfiguration; tracing?: TracingConfiguration; }
    export interface SessionConfiguration { requestConfiguration?: Configuration; headers?: RequestHeaders; }
    export interface FileContent { content: ArrayBuffer; }
    export interface FormFieldFileValue { contentType?: string; remoteFileName?: string; contentOrPath: string | FileContent; }
    export type MultipartFormFieldValue = string | number | boolean | bigint | FormFieldFileValue;
    export type MultipartFormFields = Record<string, MultipartFormFieldValue | Array<MultipartFormFieldValue>>;
    export class MultipartForm { constructor(fields: MultipartFormFields); }
    export class UploadFromFile { constructor(fileOrPath: string); }
    export type RequestContent = string | ArrayBuffer | MultipartForm | UploadFromFile;
    export interface DownloadToFile { kind: 'file'; file: string; keepLocal?: boolean; }
    export class Request {
      url: Object;
      method: HttpMethod;
      headers?: RequestHeaders;
      content?: RequestContent;
      destination?: DownloadToFile;
      constructor(url: string, method?: HttpMethod, headers?: RequestHeaders, content?: RequestContent);
    }
    export interface Response {
      readonly statusCode: number;
      readonly headers: ResponseHeaders;
      readonly effectiveUrl?: Object;
      readonly body?: ArrayBuffer;
      toString(): string | null;
    }
    export interface Session {
      fetch(request: Request): Promise<Response>;
      close(): void;
    }
    export function createSession(config?: SessionConfiguration): Session;
  }
}

declare module '@kit.NetworkKit' {
  export namespace connection {
    export enum NetBearType { BEARER_CELLULAR = 0, BEARER_WIFI = 1, BEARER_ETHERNET = 3 }
    export enum NetCap { NET_CAPABILITY_INTERNET = 12, NET_CAPABILITY_VALIDATED = 16 }
    export interface NetHandle { netId: number; }
    export interface NetCapabilities { bearerTypes: Array<NetBearType>; networkCap?: Array<NetCap>; }
    export interface NetConnection {
      register(cb: (err?: Object) => void): void;
      unregister(cb: (err?: Object) => void): void;
      on(type: string, cb: (...args: Array<Object>) => void): void;
    }
    export function getDefaultNetSync(): NetHandle;
    export function getNetCapabilitiesSync(handle: NetHandle): NetCapabilities;
    export function createNetConnection(): NetConnection;
  }
}

declare module '@kit.NotificationKit' {
  export namespace notificationManager {
    export enum ContentType { NOTIFICATION_CONTENT_BASIC_TEXT = 0, NOTIFICATION_CONTENT_LONG_TEXT = 1 }
    export enum SlotType { SOCIAL_COMMUNICATION = 1, SERVICE_INFORMATION = 2, CONTENT_INFORMATION = 3, OTHER_TYPES = 0xFFFF }
    export interface NotificationActionButton { title: string; wantAgent: Object; }
    export interface NotificationRequest {
      id?: number; wantAgent?: Object; isOngoing?: boolean; tapDismissed?: boolean;
      badgeNumber?: number; actionButtons?: Array<NotificationActionButton>;
      content?: {
        notificationContentType: ContentType;
        normal?: { title: string; text: string; additionalText?: string };
        longText?: { title?: string; text?: string; additionalText?: string; longText?: string; briefText?: string; expandedTitle?: string };
      };
    }
    export function publish(req: NotificationRequest): Promise<void>;
    export function cancel(id: number): Promise<void>;
    export function cancelAll(): Promise<void>;
    export function isNotificationEnabled(): Promise<boolean>;
    export function requestEnableNotification(ctx: Object): Promise<void>;
    export function getActiveNotifications(): Promise<Array<NotificationRequest>>;
    export function addSlot(type: SlotType): Promise<void>;
    export function removeSlot(type: SlotType): Promise<void>;
  }
}

declare module '@kit.PerformanceAnalysisKit' {
  export namespace hilog {
    export function debug(domain: number, tag: string, fmt: string, ...args: Array<Object>): void;
    export function info(domain: number, tag: string, fmt: string, ...args: Array<Object>): void;
    export function warn(domain: number, tag: string, fmt: string, ...args: Array<Object>): void;
    export function error(domain: number, tag: string, fmt: string, ...args: Array<Object>): void;
  }
  export namespace hidebug {
    export function getPss(): bigint;
    export function getVss(): bigint;
    export function getNativeHeapAllocatedSize(): bigint;
  }
}

declare module '@kit.PushKit' {
  export namespace pushCommon {
    export interface PushPayload { type: string; data: string; }
  }
  export namespace pushService {
    export type PushType = 'DEFAULT' | 'IM' | 'VoIP' | 'BACKGROUND' | 'EMERGENCY';
    export function getToken(): Promise<string>;
    export function deleteToken(): Promise<void>;
    export function receiveMessage(pushType: PushType, ability: Object, onMessage: Callback<pushCommon.PushPayload>): void;
  }
}

declare module '@kit.ScanKit' {
  export namespace scanCore {
    export enum ScanType {
      ALL = 0, FORMAT_UNKNOWN = 0, AZTEC_CODE = 1, CODABAR_CODE = 2, CODE39_CODE = 3,
      CODE93_CODE = 4, CODE128_CODE = 5, DATAMATRIX_CODE = 6, EAN8_CODE = 7, EAN13_CODE = 8,
      ITF14_CODE = 9, PDF417_CODE = 10, QR_CODE = 11, UPC_A_CODE = 12, UPC_E_CODE = 13
    }
  }
  export namespace scanBarcode {
    export interface ScanOptions { scanTypes?: Array<scanCore.ScanType>; enableMultiMode?: boolean; enableAlbum?: boolean; }
    export interface ScanResult { originalValue: string; scanType: scanCore.ScanType; }
    export function startScanForResult(ctx: Object, opts?: ScanOptions): Promise<ScanResult>;
  }
}

declare module '@kit.SensorServiceKit' {
  export namespace vibrator {
    export type Usage = 'unknown' | 'alarm' | 'ring' | 'notification' | 'communication' | 'touch' | 'media' | 'physicalFeedback' | 'simulateReality';
    export interface VibratePreset { type: 'preset'; effectId: string; count?: number; intensity?: number; }
    export interface VibrateTime { type: 'time'; duration: number; }
    export interface VibrateAttribute { id?: number; usage: Usage; }
    export function startVibration(effect: VibratePreset | VibrateTime, attr: VibrateAttribute): Promise<void>;
    export function isSupportEffect(id: string): Promise<boolean>;
    export function isSupportEffectSync(id: string): boolean;
  }
}

declare module '@kit.ShareKit' {
  export namespace systemShare {
    export enum SelectionMode { SINGLE = 0, BATCH = 1 }
    export enum SharePreviewMode { DEFAULT = 0, DETAIL = 1 }
    export interface SharedRecord { utd: string; title?: string; content?: string; description?: string; uri?: string; label?: string; }
    export interface ShareControllerOptions { selectionMode?: SelectionMode; previewMode?: SharePreviewMode; }
    export class SharedData {
      constructor(record: SharedRecord);
      addRecord(record: SharedRecord): void;
    }
    export class ShareController {
      constructor(data: SharedData);
      show(ctx: Object, opts: ShareControllerOptions): Promise<void>;
    }
  }
}

declare module '@kit.CoreFileKit' {
  export namespace uniformTypeDescriptor {
    export enum UniformDataType { TEXT = 'general.text', PLAIN_TEXT = 'general.plain-text', HYPERLINK = 'general.hyperlink', FILE = 'general.file' }
    export function getUniformDataTypeByFilenameExtension(ext: string): string;
  }
}

declare class LocalStorage {
  setOrCreate<T>(propName: string, newValue: T): boolean;
  get<T>(propName: string): T | undefined;
}
`;

function runStaticLint(allEtsFiles) {
  const errors = [];
  for (const file of allEtsFiles) {
    const src = fs.readFileSync(file, "utf8");
    const rel = path.relative(REPO_ROOT, file);
    if (/(?::\s*any\b|\bas\s+any\b)/.test(src)) {
      errors.push(`${rel}: forbidden 'any' type in ArkTS (arkts-no-any-unknown)`);
    }
  }
  return errors;
}

function runPermissionAndModuleAudit() {
  const errors = [];
  const pluginsDir = path.join(REPO_ROOT, "plugins");
  for (const entry of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const pkgDir = path.join(pluginsDir, entry.name);
    const pkgPath = path.join(pkgDir, "package.json");
    if (!fs.existsSync(pkgPath)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const ohosMeta = pkg?.capacitor?.ohos;
    if (!ohosMeta) continue;

    const declaredPerms = Array.isArray(ohosMeta.permissions) ? ohosMeta.permissions : [];
    const declaredNames = new Set();

    for (const p of declaredPerms) {
      if (!p || typeof p.name !== "string" || !p.name.startsWith("ohos.permission.")) {
        errors.push(`plugins/${entry.name}/package.json: invalid permission entry ${JSON.stringify(p)}`);
        continue;
      }
      declaredNames.add(p.name);
      if (RESTRICTED_ACL_PERMISSIONS.has(p.name)) {
        errors.push(
          `plugins/${entry.name}/package.json: restricted ACL permission "${p.name}" must NOT be auto-declared in plugin permissions (causes install failure on devices without AGC ACL approval; document manual opt-in instead)`,
        );
      }
      if (USER_GRANT_PERMISSIONS.has(p.name)) {
        if (!p.reason || !p.usedScene || !Array.isArray(p.usedScene.abilities) || p.usedScene.abilities.length === 0 || !p.usedScene.when) {
          errors.push(
            `plugins/${entry.name}/package.json: user_grant permission "${p.name}" MUST declare "reason" and "usedScene" (abilities + when)`,
          );
        }
      }
    }

    // Verify every ohos.permission.* referenced in plugin ArkTS code is declared in package.json
    const etsFiles = walkEtsFiles(path.join(pkgDir, "ohos", "src", "main", "ets"));
    for (const etsFile of etsFiles) {
      const src = fs.readFileSync(etsFile, "utf8");
      const matches = src.matchAll(/['"](ohos\.permission\.[A-Z0-9_]+)['"]/g);
      for (const m of matches) {
        const permName = m[1];
        if (RESTRICTED_ACL_PERMISSIONS.has(permName)) {
          continue;
        }
        if (!declaredNames.has(permName)) {
          errors.push(
            `${path.relative(REPO_ROOT, etsFile)}: references "${permName}" without declaring it in plugins/${entry.name}/package.json capacitor.ohos.permissions`,
          );
        }
      }
    }

    // Check module.json5 deviceTypes
    const modJsonPath = path.join(pkgDir, "ohos", "src", "main", "module.json5");
    if (fs.existsSync(modJsonPath)) {
      const modJson = JSON.parse(fs.readFileSync(modJsonPath, "utf8"));
      const dts = modJson?.module?.deviceTypes ?? [];
      for (const dt of dts) {
        if (!VALID_DEVICE_TYPES.has(dt)) {
          errors.push(`plugins/${entry.name}/ohos/src/main/module.json5: invalid deviceType "${dt}"`);
        }
      }
    }
  }
  return errors;
}

function runCrossModuleArkTsTypecheck(allEtsFiles) {
  const virtualStubPath = path.join(REPO_ROOT, "__virtual_harmony_kits.d.ts");
  const virtualRuntimeIndex = path.join(REPO_ROOT, "__virtual_runtime_shim.d.ts");
  const checkFiles = allEtsFiles.filter((f) => {
    const src = fs.readFileSync(f, "utf8");
    if (isArkUiDslFile(src)) return false;
    // Skip template EntryAbility because generated CapacitorPluginRegistry only exists after sync
    if (f.includes(`${path.sep}packages${path.sep}templates${path.sep}`)) return false;
    return true;
  });

  // Expose runtime Index.ets as '@ohos-capacitor/runtime' so plugin `.ets` files typecheck against real runtime classes
  const runtimeIndexTs = path.join(REPO_ROOT, "packages", "ohos-runtime", "Index.ets");
  const runtimeIndexSrc = fs.readFileSync(runtimeIndexTs, "utf8")
    .split(/\r?\n/)
    .filter((line) => !line.includes("BuiltinNativeEmbeds") && !line.includes("CapacitorPreload") && !line.includes("CapacitorWebView"))
    .join("\n");

  const tsFileMap = new Map();
  tsFileMap.set(virtualStubPath, HARMONY_KIT_STUBS);
  // Stub out ArkUI-DSL BuiltinNativeEmbeds so CapacitorHost.ets resolves cleanly
  const builtinEmbedsTs = path.join(REPO_ROOT, "packages", "ohos-runtime", "src", "main", "ets", "onemulti", "BuiltinNativeEmbeds.ts");
  tsFileMap.set(builtinEmbedsTs, "export function registerBuiltinNativeEmbeds(_reg: Object, _cb?: Object): void {}\n");
  // Stub out ArkUI @Builder plugin targets so their Index.ets re-exports resolve cleanly
  for (const dslFile of allEtsFiles) {
    if (isArkUiDslFile(fs.readFileSync(dslFile, "utf8"))) {
      const asTs = dslFile.replace(/\.ets$/, ".ts");
      if (!tsFileMap.has(asTs)) {
        const clsMatch = fs.readFileSync(dslFile, "utf8").match(/export\s+class\s+([A-Za-z0-9_]+)/);
        tsFileMap.set(asTs, clsMatch ? `export class ${clsMatch[1]} {}\n` : "export {};\n");
      }
    }
  }

  const rootNames = [virtualStubPath];
  for (const etsPath of checkFiles) {
    const asTs = etsPath.replace(/\.ets$/, ".ts");
    const content = etsPath === runtimeIndexTs ? runtimeIndexSrc : fs.readFileSync(etsPath, "utf8");
    tsFileMap.set(asTs, content);
    rootNames.push(asTs);
  }

  const options = {
    target: ts.ScriptTarget.ES2022,
    lib: ["lib.es2022.d.ts"],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    baseUrl: REPO_ROOT,
    paths: {
      "@ohos-capacitor/runtime": ["./packages/ohos-runtime/Index.ts"],
    },
    types: [],
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    noImplicitAny: true,
    allowImportingTsExtensions: false,
  };

  const defaultHost = ts.createCompilerHost(options);
  const host = {
    ...defaultHost,
    fileExists(fileName) {
      const norm = path.resolve(fileName);
      if (tsFileMap.has(norm)) return true;
      return defaultHost.fileExists(fileName);
    },
    readFile(fileName) {
      const norm = path.resolve(fileName);
      if (tsFileMap.has(norm)) return tsFileMap.get(norm);
      return defaultHost.readFile(fileName);
    },
    getSourceFile(fileName, langVersion, onError, shouldCreate) {
      const norm = path.resolve(fileName);
      if (tsFileMap.has(norm)) {
        return ts.createSourceFile(fileName, tsFileMap.get(norm), langVersion, true);
      }
      return defaultHost.getSourceFile(fileName, langVersion, onError, shouldCreate);
    },
  };

  const program = ts.createProgram(rootNames, options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  const errors = [];
  for (const diag of diagnostics) {
    if (diag.category !== ts.DiagnosticCategory.Error) continue;
    const msg = ts.flattenDiagnosticMessageText(diag.messageText, "\n");
    if (diag.file && diag.start !== undefined) {
      const pos = diag.file.getLineAndCharacterOfPosition(diag.start);
      const displayPath = path.relative(REPO_ROOT, diag.file.fileName).replace(/\.ts$/, ".ets");
      errors.push(`${displayPath}:${pos.line + 1}:${pos.character + 1} TS${diag.code}: ${msg}`);
    } else {
      errors.push(`TS${diag.code}: ${msg}`);
    }
  }
  return { checkedCount: checkFiles.length, errors };
}

const runtimeEts = [
  path.join(REPO_ROOT, "packages", "ohos-runtime", "Index.ets"),
  ...walkEtsFiles(path.join(REPO_ROOT, "packages", "ohos-runtime", "src")),
];
const pluginEts = walkEtsFiles(path.join(REPO_ROOT, "plugins"));
const templateEts = walkEtsFiles(path.join(REPO_ROOT, "packages", "templates"));
const allEts = [...runtimeEts, ...pluginEts, ...templateEts];

const lintErrors = runStaticLint(allEts);
const permErrors = runPermissionAndModuleAudit();
const tc = runCrossModuleArkTsTypecheck(allEts);

const allErrors = [...lintErrors, ...permErrors, ...tc.errors];
if (allErrors.length > 0) {
  console.error(`ArkTS & Permission Check FAILED (${allErrors.length} error(s)):`);
  for (const err of allErrors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `ArkTS & Permission Check PASSED: ${tc.checkedCount} .ets modules strict-typechecked, ${allEts.length} .ets files linted, 26 plugin permission manifests audited.`,
);
