import { BuilderNode, FrameNode, NodeController, NodeRenderType, UIContext } from '@kit.ArkUI';
import { CapacitorBridge } from '../bridge/CapacitorBridge';
import { Logger } from '../core/Logger';
import { NativeEmbedCreateParams, NativeEmbedInstance, NativeEmbedRegistry } from './NativeEmbedRegistry';

export class NativeCardEmbedState {
  embedId: string;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  taps: number;
  width: number;
  height: number;
  onTap: () => void;

  constructor(
    embedId: string,
    title: string,
    subtitle: string,
    badge: string,
    accent: string,
    width: number,
    height: number,
    onTap: () => void
  ) {
    this.embedId = embedId;
    this.title = title;
    this.subtitle = subtitle;
    this.badge = badge;
    this.accent = accent;
    this.taps = 0;
    this.width = width;
    this.height = height;
    this.onTap = onTap;
  }
}

/**
 * Custom `@Component` root required by ArkUI `BuilderNode` when `type === NodeRenderType.RENDER_TYPE_TEXTURE`.
 */
@Component
struct NativeCardEmbedComponent {
  @Prop title: string = '';
  @Prop subtitle: string = '';
  @Prop badge: string = 'SAME-LAYER';
  @Prop accent: string = '#0A84FF';
  @Prop taps: number = 0;
  @Prop surfaceWidth: number = 0;
  @Prop surfaceHeight: number = 0;
  onTap: () => void = () => {};

  build() {
    Column({ space: 8 }) {
      Row({ space: 8 }) {
        Text(this.badge)
          .fontSize(11)
          .fontWeight(FontWeight.Bold)
          .fontColor('#FFFFFF')
          .padding({ left: 8, right: 8, top: 3, bottom: 3 })
          .backgroundColor(this.accent)
          .borderRadius(999)
        Text('ArkUI Texture Surface')
          .fontSize(11)
          .fontColor('#94A3B8')
      }
      .width('100%')
      .justifyContent(FlexAlign.SpaceBetween)

      Text(this.title)
        .fontSize(16)
        .fontWeight(FontWeight.Bold)
        .fontColor('#F8FAFC')
        .width('100%')

      Text(this.subtitle)
        .fontSize(12.5)
        .fontColor('#CBD5E1')
        .width('100%')
        .maxLines(2)

      Row({ space: 10 }) {
        Button(`原生按钮点击 (${this.taps})`)
          .height(34)
          .fontSize(13)
          .fontWeight(FontWeight.Medium)
          .backgroundColor(this.accent)
          .fontColor('#FFFFFF')
          .borderRadius(10)
          .onClick(() => {
            this.onTap();
          })
        Text(`${Math.round(this.surfaceWidth)}×${Math.round(this.surfaceHeight)} vp`)
          .fontSize(11)
          .fontColor('#94A3B8')
      }
      .width('100%')
      .justifyContent(FlexAlign.SpaceBetween)
      .alignItems(VerticalAlign.Center)
    }
    .width('100%')
    .height('100%')
    .padding(14)
    .justifyContent(FlexAlign.SpaceBetween)
    .backgroundColor('#0F172A')
    .borderRadius(14)
    .border({ width: 1, color: '#334155' })
  }
}

@Builder
function buildNativeCardEmbed(state: NativeCardEmbedState): void {
  NativeCardEmbedComponent({
    title: state.title,
    subtitle: state.subtitle,
    badge: state.badge,
    accent: state.accent,
    taps: state.taps,
    surfaceWidth: state.width,
    surfaceHeight: state.height,
    onTap: state.onTap
  })
}

export class NativeVideoEmbedState {
  src: string;
  previewUri: string;
  autoPlay: boolean;
  muted: boolean;
  controls: boolean;
  loop: boolean;
  controller: VideoController;

  constructor(
    src: string,
    previewUri: string,
    autoPlay: boolean,
    muted: boolean,
    controls: boolean,
    loop: boolean
  ) {
    this.src = src;
    this.previewUri = previewUri;
    this.autoPlay = autoPlay;
    this.muted = muted;
    this.controls = controls;
    this.loop = loop;
    this.controller = new VideoController();
  }
}

@Component
struct NativeVideoEmbedComponent {
  @Prop src: string = '';
  @Prop previewUri: string = '';
  @Prop autoPlay: boolean = false;
  @Prop muted: boolean = false;
  @Prop controls: boolean = true;
  @Prop loop: boolean = false;
  controller: VideoController = new VideoController();

  build() {
    Stack({ alignContent: Alignment.Center }) {
      if (this.src.length > 0) {
        Video({
          src: this.src,
          previewUri: this.previewUri.length > 0 ? this.previewUri : undefined,
          controller: this.controller
        })
          .width('100%')
          .height('100%')
          .autoPlay(this.autoPlay)
          .muted(this.muted)
          .controls(this.controls)
          .loop(this.loop)
          .objectFit(ImageFit.Contain)
      } else {
        Column({ space: 6 }) {
          Text('ArkUI Native Video')
            .fontSize(15)
            .fontWeight(FontWeight.Bold)
            .fontColor('#F8FAFC')
          Text('Set <embed type="native/video" src="...">')
            .fontSize(12)
            .fontColor('#94A3B8')
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)
        .alignItems(HorizontalAlign.Center)
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#020617')
    .borderRadius(12)
    .clip(true)
  }
}

@Builder
function buildNativeVideoEmbed(state: NativeVideoEmbedState): void {
  NativeVideoEmbedComponent({
    src: state.src,
    previewUri: state.previewUri,
    autoPlay: state.autoPlay,
    muted: state.muted,
    controls: state.controls,
    loop: state.loop,
    controller: state.controller
  })
}

class TextureBuilderNodeController<T extends Object> extends NodeController {
  private builderNode: BuilderNode<[T]> | null = null;
  private readonly uiContext: UIContext;
  private readonly surfaceId: string;
  private readonly builder: WrappedBuilder<[T]>;
  private readonly state: T;
  private width: number;
  private height: number;

  constructor(
    uiContext: UIContext,
    surfaceId: string,
    width: number,
    height: number,
    builder: WrappedBuilder<[T]>,
    state: T
  ) {
    super();
    this.uiContext = uiContext;
    this.surfaceId = surfaceId;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.builder = builder;
    this.state = state;
  }

  makeNode(uiContext: UIContext): FrameNode | null {
    if (this.builderNode === null) {
      const ctx: UIContext = uiContext ?? this.uiContext;
      this.builderNode = new BuilderNode<[T]>(ctx, {
        selfIdealSize: { width: this.width, height: this.height },
        type: NodeRenderType.RENDER_TYPE_TEXTURE,
        surfaceId: this.surfaceId
      });
      this.builderNode.build(this.builder, this.state);
    }
    return this.builderNode.getFrameNode();
  }

  updateState(nextWidth?: number, nextHeight?: number): void {
    const sizeChanged: boolean =
      (nextWidth !== undefined && nextWidth > 0 && Math.abs(nextWidth - this.width) > 1) ||
      (nextHeight !== undefined && nextHeight > 0 && Math.abs(nextHeight - this.height) > 1);
    if (nextWidth !== undefined && nextWidth > 0) {
      this.width = nextWidth;
    }
    if (nextHeight !== undefined && nextHeight > 0) {
      this.height = nextHeight;
    }
    if (sizeChanged && this.builderNode !== null) {
      this.dispose();
      this.rebuild();
      return;
    }
    if (this.builderNode !== null && !this.builderNode.isDisposed()) {
      this.builderNode.update(this.state);
    }
  }

  dispatchTouch(event: TouchEvent): void {
    if (this.builderNode !== null && !this.builderNode.isDisposed()) {
      this.builderNode.postTouchEvent(event);
    }
  }

  dispose(): void {
    if (this.builderNode !== null && !this.builderNode.isDisposed()) {
      this.builderNode.dispose();
    }
    this.builderNode = null;
  }
}

function readParam(params: Object | undefined, key: string, fallback: string): string {
  if (params === undefined || params === null) {
    return fallback;
  }
  if (params instanceof Map) {
    const val: Object | undefined = (params as Map<string, Object>).get(key);
    return typeof val === 'string' && val.length > 0 ? val : fallback;
  }
  const rec: Record<string, Object> = params as Record<string, Object>;
  const raw: Object | undefined = rec[key];
  return typeof raw === 'string' && raw.length > 0 ? raw : fallback;
}

class BuiltinNativeEmbedHandle implements NativeEmbedInstance {
  readonly embedId: string;
  readonly controller: NodeController;
  private readonly updateCb: (width: number, height: number) => void;
  private readonly touchCb: (touchEvent: TouchEvent) => void;
  private readonly destroyCb: () => void;

  constructor(
    embedId: string,
    controller: NodeController,
    updateCb: (width: number, height: number) => void,
    touchCb: (touchEvent: TouchEvent) => void,
    destroyCb: () => void
  ) {
    this.embedId = embedId;
    this.controller = controller;
    this.updateCb = updateCb;
    this.touchCb = touchCb;
    this.destroyCb = destroyCb;
  }

  onUpdate(width: number, height: number): void {
    this.updateCb(width, height);
  }

  onTouchEvent(touchEvent: TouchEvent): void {
    this.touchCb(touchEvent);
  }

  onDestroy(): void {
    this.destroyCb();
  }
}

/**
 * Registers out-of-the-box pure ArkTS ArkWeb Same-Layer Rendering (`<embed type="native/...">`) factories:
 * - `native/card`: Interactive hardware-accelerated ArkUI surface card with bidirectional Web CustomEvent bridge
 * - `native/video`: Hardware-decoded native ArkUI `Video` player composited inline inside Web DOM
 */
export function registerBuiltinNativeEmbeds(registry: NativeEmbedRegistry, bridge: CapacitorBridge): void {
  registry.registerFactory('native/card', (uiContext: UIContext, params: NativeEmbedCreateParams): NativeEmbedInstance => {
    let ctrl: TextureBuilderNodeController<NativeCardEmbedState> | null = null;
    const state: NativeCardEmbedState = new NativeCardEmbedState(
      params.embedId,
      readParam(params.params, 'title', 'ArkWeb 原生同层组件'),
      readParam(params.params, 'subtitle', '纯 ArkTS BuilderNode 纹理直出，跟随 HTML DOM 流畅滚动'),
      readParam(params.params, 'badge', 'SAME-LAYER'),
      readParam(params.params, 'accent', '#0A84FF'),
      params.width,
      params.height,
      () => {
        state.taps += 1;
        ctrl?.updateState();
        const detail: Record<string, Object | null> = {};
        detail['embedId'] = state.embedId;
        detail['embedType'] = 'native/card';
        detail['taps'] = state.taps;
        bridge.triggerWindowJSEvent('ohosNativeEmbedEvent', detail);
      }
    );
    ctrl = new TextureBuilderNodeController<NativeCardEmbedState>(
      uiContext,
      params.surfaceId,
      params.width,
      params.height,
      wrapBuilder<[NativeCardEmbedState]>(buildNativeCardEmbed),
      state
    );
    Logger.info('BuiltinNativeEmbeds', `Created native/card embed (${params.embedId}, ${Math.round(params.width)}x${Math.round(params.height)} vp)`);
    return new BuiltinNativeEmbedHandle(
      params.embedId,
      ctrl,
      (w: number, h: number) => {
        state.width = w;
        state.height = h;
        ctrl?.updateState(w, h);
      },
      (ev: TouchEvent) => {
        ctrl?.dispatchTouch(ev);
      },
      () => {
        ctrl?.dispose();
      }
    );
  });

  registry.registerFactory('native/video', (uiContext: UIContext, params: NativeEmbedCreateParams): NativeEmbedInstance => {
    const src: string = readParam(params.params, 'src', '');
    const poster: string = readParam(params.params, 'poster', '');
    const autoPlay: boolean = readParam(params.params, 'autoplay', 'false').toLowerCase() === 'true';
    const muted: boolean = readParam(params.params, 'muted', 'false').toLowerCase() === 'true';
    const controls: boolean = readParam(params.params, 'controls', 'true').toLowerCase() !== 'false';
    const loop: boolean = readParam(params.params, 'loop', 'false').toLowerCase() === 'true';
    const state: NativeVideoEmbedState = new NativeVideoEmbedState(src, poster, autoPlay, muted, controls, loop);
    const ctrl: TextureBuilderNodeController<NativeVideoEmbedState> =
      new TextureBuilderNodeController<NativeVideoEmbedState>(
        uiContext,
        params.surfaceId,
        params.width,
        params.height,
        wrapBuilder<[NativeVideoEmbedState]>(buildNativeVideoEmbed),
        state
      );
    Logger.info('BuiltinNativeEmbeds', `Created native/video embed (${params.embedId})`);
    return new BuiltinNativeEmbedHandle(
      params.embedId,
      ctrl,
      (w: number, h: number) => {
        ctrl.updateState(w, h);
      },
      (ev: TouchEvent) => {
        ctrl.dispatchTouch(ev);
      },
      () => {
        try {
          state.controller.stop();
        } catch {
          // ignore
        }
        ctrl.dispose();
      }
    );
  });
}
