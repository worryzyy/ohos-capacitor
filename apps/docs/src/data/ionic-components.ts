export type IonicComponentId =
  | 'button'
  | 'card'
  | 'segment'
  | 'tabs'
  | 'action-sheet'
  | 'alert'
  | 'modal'
  | 'toast'
  | 'list'
  | 'accordion'
  | 'chip'
  | 'progress'
  | 'input'
  | 'toggle'
  | 'range'
  | 'searchbar';

export type IonicFramework = 'react' | 'vue' | 'html';

export interface IonicPropItem {
  name: string;
  type: string;
  defaultVal: string;
  description: string;
}

export interface IonicComponentSpec {
  id: IonicComponentId;
  tag: string;
  title: string;
  desc: string;
  ohosNote: string;
  snippets: Record<IonicFramework, string>;
  props: IonicPropItem[];
  events: { name: string; detail: string }[];
}

export interface IonicGroup {
  title: string;
  items: { id: IonicComponentId; label: string; desc: string }[];
}

export const IONIC_GROUPS: IonicGroup[] = [
  {
    title: '基础与导航 (4)',
    items: [
      { id: 'button', label: 'Button', desc: '按钮与填充样式' },
      { id: 'card', label: 'Card', desc: '内容卡片容器' },
      { id: 'segment', label: 'Segment', desc: '分段切换控制器' },
      { id: 'tabs', label: 'Tabs', desc: '底部导航栏（鸿蒙安全区）' },
    ],
  },
  {
    title: '弹出层与反馈 (4)',
    items: [
      { id: 'action-sheet', label: 'Action Sheet', desc: '底部操作菜单' },
      { id: 'alert', label: 'Alert', desc: '确认与输入对话框' },
      { id: 'modal', label: 'Sheet Modal', desc: '可拖拽半屏弹窗' },
      { id: 'toast', label: 'Toast', desc: '轻量浮动提示' },
    ],
  },
  {
    title: '列表与展示 (4)',
    items: [
      { id: 'list', label: 'List & Item', desc: '分组设置列表' },
      { id: 'accordion', label: 'Accordion', desc: '手风琴折叠面板' },
      { id: 'chip', label: 'Chip & Badge', desc: '标签与状态徽标' },
      { id: 'progress', label: 'Progress & Spinner', desc: '进度条与加载态' },
    ],
  },
  {
    title: '表单与输入 (4)',
    items: [
      { id: 'input', label: 'Input', desc: '表单文本输入框' },
      { id: 'toggle', label: 'Toggle & Checkbox', desc: '开关与复选框' },
      { id: 'range', label: 'Range', desc: '滑动数值选择器' },
      { id: 'searchbar', label: 'Searchbar', desc: '实时搜索栏' },
    ],
  },
];

export const IONIC_SPECS: Record<IonicComponentId, IonicComponentSpec> = {
  button: {
    id: 'button',
    tag: 'ion-button',
    title: 'IonButton',
    desc: '支持 solid / outline / clear 三种填充与圆角形状，在 ArkWeb 中具备原生波纹与按压反馈。',
    ohosNote: '配合 ohos-capacitor 的 Haptics 插件可在 onClick 中叠加鸿蒙震动反馈。',
    snippets: {
      react: `import { IonButton } from '@ionic/react';

export function Demo() {
  return (
    <>
      <IonButton expand="block">主要操作</IonButton>
      <IonButton expand="block" fill="outline">次要轮廓</IonButton>
      <IonButton expand="block" shape="round" color="success">
        胶囊圆角
      </IonButton>
      <IonButton expand="block" fill="clear" color="danger">
        清除缓存
      </IonButton>
    </>
  );
}`,
      vue: `<script setup lang="ts">
import { IonButton } from '@ionic/vue';
</script>

<template>
  <ion-button expand="block">主要操作</ion-button>
  <ion-button expand="block" fill="outline">次要轮廓</ion-button>
  <ion-button expand="block" shape="round" color="success">
    胶囊圆角
  </ion-button>
</template>`,
      html: `<ion-button expand="block">主要操作</ion-button>
<ion-button expand="block" fill="outline">次要轮廓</ion-button>
<ion-button expand="block" shape="round" color="success">
  胶囊圆角
</ion-button>
<ion-button expand="block" fill="clear" color="danger">
  清除缓存
</ion-button>`,
    },
    props: [
      { name: 'color', type: `'primary' | 'secondary' | 'success' | 'warning' | 'danger'`, defaultVal: `'primary'`, description: '主题配色' },
      { name: 'fill', type: `'solid' | 'outline' | 'clear'`, defaultVal: `'solid'`, description: '按钮填充样式' },
      { name: 'expand', type: `'block' | 'full'`, defaultVal: `undefined`, description: '是否通栏铺满宽度' },
      { name: 'shape', type: `'round'`, defaultVal: `undefined`, description: '胶囊圆角外观' },
      { name: 'size', type: `'small' | 'default' | 'large'`, defaultVal: `'default'`, description: '按钮尺寸' },
      { name: 'disabled', type: 'boolean', defaultVal: 'false', description: '禁用状态' },
    ],
    events: [
      { name: 'ionFocus', detail: '按钮获得焦点时触发' },
      { name: 'ionBlur', detail: '按钮失去焦点时触发' },
    ],
  },
  card: {
    id: 'card',
    tag: 'ion-card',
    title: 'IonCard',
    desc: '用于承载设备概览、信息摘要或媒体图文的标准卡片组件。',
    ohosNote: '在鸿蒙折叠屏与 2in1 电脑宽屏下建议结合 CSS Grid 实现多列自适应排列。',
    snippets: {
      react: `import {
  IonCard, IonCardHeader, IonCardTitle,
  IonCardSubtitle, IonCardContent, IonButton,
} from '@ionic/react';

export function Demo() {
  return (
    <IonCard>
      <IonCardHeader>
        <IonCardSubtitle>HARMONYOS · API 26</IonCardSubtitle>
        <IonCardTitle>多端统一卡片</IonCardTitle>
      </IonCardHeader>
      <IonCardContent>
        一套 Ionic 组件可直接运行在鸿蒙手机、平板与 2in1 电脑。
      </IonCardContent>
      <IonButton fill="clear">查看详情</IonButton>
    </IonCard>
  );
}`,
      vue: `<script setup lang="ts">
import {
  IonCard, IonCardHeader, IonCardTitle,
  IonCardSubtitle, IonCardContent, IonButton,
} from '@ionic/vue';
</script>

<template>
  <ion-card>
    <ion-card-header>
      <ion-card-subtitle>HARMONYOS · API 26</ion-card-subtitle>
      <ion-card-title>多端统一卡片</ion-card-title>
    </ion-card-header>
    <ion-card-content>
      一套 Ionic 组件可直接运行在鸿蒙手机、平板与 2in1 电脑。
    </ion-card-content>
    <ion-button fill="clear">查看详情</ion-button>
  </ion-card>
</template>`,
      html: `<ion-card>
  <ion-card-header>
    <ion-card-subtitle>HARMONYOS · API 26</ion-card-subtitle>
    <ion-card-title>多端统一卡片</ion-card-title>
  </ion-card-header>
  <ion-card-content>
    一套 Ionic 组件可直接运行在鸿蒙手机、平板与 2in1 电脑。
  </ion-card-content>
  <ion-button fill="clear">查看详情</ion-button>
</ion-card>`,
    },
    props: [
      { name: 'button', type: 'boolean', defaultVal: 'false', description: '设为 true 时支持整体点击波纹' },
      { name: 'color', type: 'string', defaultVal: `undefined`, description: '卡片背景主题色' },
      { name: 'disabled', type: 'boolean', defaultVal: 'false', description: '禁用交互状态' },
      { name: 'mode', type: `'ios' | 'md'`, defaultVal: `自动检测`, description: '强制指定视觉风格' },
    ],
    events: [],
  },
  segment: {
    id: 'segment',
    tag: 'ion-segment',
    title: 'IonSegment',
    desc: '平滑滑动指示器的分段切换栏，适合同页多视图筛选。',
    ohosNote: '支持触控滑动与 2in1 电脑键盘方向键切换。',
    snippets: {
      react: `import { useState } from 'react';
import { IonSegment, IonSegmentButton, IonLabel } from '@ionic/react';

export function Demo() {
  const [tab, setTab] = useState('all');
  return (
    <IonSegment
      value={tab}
      onIonChange={(e) => setTab(String(e.detail.value))}
    >
      <IonSegmentButton value="all">
        <IonLabel>全部</IonLabel>
      </IonSegmentButton>
      <IonSegmentButton value="phone">
        <IonLabel>手机</IonLabel>
      </IonSegmentButton>
      <IonSegmentButton value="pc">
        <IonLabel>2in1</IonLabel>
      </IonSegmentButton>
    </IonSegment>
  );
}`,
      vue: `<script setup lang="ts">
import { ref } from 'vue';
import { IonSegment, IonSegmentButton, IonLabel } from '@ionic/vue';

const tab = ref('all');
</script>

<template>
  <ion-segment v-model="tab">
    <ion-segment-button value="all"><ion-label>全部</ion-label></ion-segment-button>
    <ion-segment-button value="phone"><ion-label>手机</ion-label></ion-segment-button>
    <ion-segment-button value="pc"><ion-label>2in1</ion-label></ion-segment-button>
  </ion-segment>
</template>`,
      html: `<ion-segment value="all">
  <ion-segment-button value="all">
    <ion-label>全部</ion-label>
  </ion-segment-button>
  <ion-segment-button value="phone">
    <ion-label>手机</ion-label>
  </ion-segment-button>
  <ion-segment-button value="pc">
    <ion-label>2in1</ion-label>
  </ion-segment-button>
</ion-segment>`,
    },
    props: [
      { name: 'value', type: 'string | number', defaultVal: `undefined`, description: '当前选中的分段值' },
      { name: 'scrollable', type: 'boolean', defaultVal: 'false', description: '选项过多时开启横向滚动' },
      { name: 'swipeGesture', type: 'boolean', defaultVal: 'true', description: '允许手指拖动指示块切换' },
      { name: 'color', type: 'string', defaultVal: `undefined`, description: '选中态主题色' },
    ],
    events: [{ name: 'ionChange', detail: '选中项变更时触发，detail.value 为最新值' }],
  },
  tabs: {
    id: 'tabs',
    tag: 'ion-tab-bar',
    title: '底部导航栏（适配鸿蒙安全区）',
    desc: '经典移动端底部 Tab 栏，配合 ohos-capacitor 的 --native-safe-bottom 消除底部指示条白边。',
    ohosNote: '在鸿蒙 ArkWeb 中建议直接用前端状态驱动 Tab 切换，避免触发整页重载；底部内边距绑定 var(--native-safe-bottom, 0px)。',
    snippets: {
      react: `import { useState } from 'react';
import { IonTabBar, IonTabButton, IonLabel } from '@ionic/react';

export function Demo() {
  const [active, setActive] = useState('home');
  return (
    <IonTabBar
      style={{ paddingBottom: 'var(--native-safe-bottom, 0px)' }}
    >
      <IonTabButton selected={active === 'home'} onClick={() => setActive('home')}>
        <IonLabel>首页</IonLabel>
      </IonTabButton>
      <IonTabButton selected={active === 'plugins'} onClick={() => setActive('plugins')}>
        <IonLabel>插件</IonLabel>
      </IonTabButton>
      <IonTabButton selected={active === 'me'} onClick={() => setActive('me')}>
        <IonLabel>我的</IonLabel>
      </IonTabButton>
    </IonTabBar>
  );
}`,
      vue: `<script setup lang="ts">
import { ref } from 'vue';
import { IonTabBar, IonTabButton, IonLabel } from '@ionic/vue';

const active = ref('home');
</script>

<template>
  <ion-tab-bar style="padding-bottom: var(--native-safe-bottom, 0px)">
    <ion-tab-button :selected="active === 'home'" @click="active = 'home'">
      <ion-label>首页</ion-label>
    </ion-tab-button>
    <ion-tab-button :selected="active === 'plugins'" @click="active = 'plugins'">
      <ion-label>插件</ion-label>
    </ion-tab-button>
  </ion-tab-bar>
</template>`,
      html: `<ion-tab-bar style="padding-bottom: var(--native-safe-bottom, 0px)">
  <ion-tab-button tab="home" selected>
    <ion-label>首页</ion-label>
  </ion-tab-button>
  <ion-tab-button tab="plugins">
    <ion-label>插件</ion-label>
  </ion-tab-button>
  <ion-tab-button tab="me">
    <ion-label>我的</ion-label>
  </ion-tab-button>
</ion-tab-bar>`,
    },
    props: [
      { name: 'selected', type: 'boolean', defaultVal: 'false', description: '当前 TabButton 是否选中' },
      { name: 'slot', type: `'bottom' | 'top'`, defaultVal: `'bottom'`, description: '导航栏停靠位置' },
      { name: 'translucent', type: 'boolean', defaultVal: 'false', description: '是否启用半透明毛玻璃背景' },
    ],
    events: [{ name: 'ionTabsDidChange', detail: '切换 Tab 后触发' }],
  },
  'action-sheet': {
    id: 'action-sheet',
    tag: 'ion-action-sheet',
    title: 'IonActionSheet',
    desc: 'Ionic 8 内置 Web 底部操作菜单，支持 iOS / MD 双风格自动适配与键盘无障碍焦点管理。',
    ohosNote: '若希望调用鸿蒙系统原生 ArkUI 面板，请使用 @capacitor/action-sheet；若希望 Web 端高度自定义样式，直接用 IonActionSheet。',
    snippets: {
      react: `import { useState } from 'react';
import { IonButton, IonActionSheet } from '@ionic/react';

export function Demo() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <IonButton onClick={() => setIsOpen(true)}>打开操作表</IonButton>
      <IonActionSheet
        isOpen={isOpen}
        header="操作选项"
        buttons={[
          { text: '删除', role: 'destructive' },
          { text: '分享' },
          { text: '取消', role: 'cancel' },
        ]}
        onDidDismiss={() => setIsOpen(false)}
      />
    </>
  );
}`,
      vue: `<script setup lang="ts">
import { ref } from 'vue';
import { IonButton, IonActionSheet } from '@ionic/vue';

const isOpen = ref(false);
const buttons = [
  { text: '删除', role: 'destructive' },
  { text: '分享' },
  { text: '取消', role: 'cancel' },
];
</script>

<template>
  <ion-button @click="isOpen = true">打开操作表</ion-button>
  <ion-action-sheet :is-open="isOpen" header="操作选项" :buttons="buttons" @didDismiss="isOpen = false" />
</template>`,
      html: `<ion-button id="open-sheet">打开操作表</ion-button>
<ion-action-sheet trigger="open-sheet" header="操作选项"></ion-action-sheet>`,
    },
    props: [
      { name: 'isOpen', type: 'boolean', defaultVal: 'false', description: '控制操作表显示或隐藏' },
      { name: 'header', type: 'string', defaultVal: `undefined`, description: '主标题' },
      { name: 'subHeader', type: 'string', defaultVal: `undefined`, description: '副标题说明' },
      { name: 'buttons', type: 'ActionSheetButton[]', defaultVal: '[]', description: '按钮配置数组（支持 role: destructive / cancel）' },
      { name: 'backdropDismiss', type: 'boolean', defaultVal: 'true', description: '点击蒙层是否关闭' },
    ],
    events: [{ name: 'didDismiss', detail: '面板关闭后触发，返回点击按钮的 role 与 data' }],
  },
  alert: {
    id: 'alert',
    tag: 'ion-alert',
    title: 'IonAlert',
    desc: '支持纯提示、双按钮确认以及内嵌多表单输入框的模态对话框。',
    ohosNote: '支持自动避让鸿蒙软键盘高度变化。',
    snippets: {
      react: `import { useState } from 'react';
import { IonButton, IonAlert } from '@ionic/react';

export function Demo() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <IonButton onClick={() => setIsOpen(true)}>弹出确认框</IonButton>
      <IonAlert
        isOpen={isOpen}
        header="确认同步配置"
        message="将覆盖当前工作区的本地缓存配置。"
        buttons={['取消', '确认']}
        onDidDismiss={() => setIsOpen(false)}
      />
    </>
  );
}`,
      vue: `<script setup lang="ts">
import { ref } from 'vue';
import { IonButton, IonAlert } from '@ionic/vue';

const isOpen = ref(false);
</script>

<template>
  <ion-button @click="isOpen = true">弹出确认框</ion-button>
  <ion-alert
    :is-open="isOpen"
    header="确认同步配置"
    message="将覆盖当前工作区的本地缓存配置。"
    :buttons="['取消', '确认']"
    @didDismiss="isOpen = false"
  />
</template>`,
      html: `<ion-button id="open-alert">弹出确认框</ion-button>
<ion-alert
  trigger="open-alert"
  header="确认同步配置"
  message="将覆盖当前工作区的本地缓存配置。"
></ion-alert>`,
    },
    props: [
      { name: 'isOpen', type: 'boolean', defaultVal: 'false', description: '控制对话框显隐' },
      { name: 'header', type: 'string', defaultVal: `undefined`, description: '弹窗标题' },
      { name: 'message', type: 'string', defaultVal: `undefined`, description: '弹窗正文内容' },
      { name: 'buttons', type: '(string | AlertButton)[]', defaultVal: '[]', description: '操作按钮列表' },
      { name: 'inputs', type: 'AlertInput[]', defaultVal: '[]', description: '可选的内嵌输入控件数组' },
    ],
    events: [{ name: 'didDismiss', detail: '关闭时返回所选按钮 role 与输入值' }],
  },
  modal: {
    id: 'modal',
    tag: 'ion-modal',
    title: 'IonModal（半屏 Sheet）',
    desc: '支持 breakpoints 阶梯高度与手势下拉关闭的原生手感半屏抽屉弹窗。',
    ohosNote: '我们的 apps/ionic-react 与 apps/ionic-vue 原生桥日志抽屉即使用此模式。',
    snippets: {
      react: `import { useState } from 'react';
import { IonButton, IonModal, IonContent } from '@ionic/react';

export function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IonButton onClick={() => setOpen(true)}>打开半屏抽屉</IonButton>
      <IonModal
        isOpen={open}
        initialBreakpoint={0.5}
        breakpoints={[0, 0.5, 0.85]}
        onDidDismiss={() => setOpen(false)}
      >
        <IonContent className="ion-padding">
          <h3>半屏抽屉内容</h3>
          <p>支持拖拽手柄在 50% 与 85% 高度之间平滑切换。</p>
        </IonContent>
      </IonModal>
    </>
  );
}`,
      vue: `<script setup lang="ts">
import { ref } from 'vue';
import { IonButton, IonModal, IonContent } from '@ionic/vue';

const open = ref(false);
</script>

<template>
  <ion-button @click="open = true">打开半屏抽屉</ion-button>
  <ion-modal :is-open="open" :initial-breakpoint="0.5" :breakpoints="[0, 0.5, 0.85]" @didDismiss="open = false">
    <ion-content class="ion-padding">半屏抽屉内容</ion-content>
  </ion-modal>
</template>`,
      html: `<ion-button id="open-modal">打开半屏抽屉</ion-button>
<ion-modal trigger="open-modal" initial-breakpoint="0.5">
  <ion-content class="ion-padding">半屏抽屉内容</ion-content>
</ion-modal>`,
    },
    props: [
      { name: 'isOpen', type: 'boolean', defaultVal: 'false', description: '控制模态窗显示' },
      { name: 'initialBreakpoint', type: 'number', defaultVal: `undefined`, description: '初始展开高度比例（0–1）' },
      { name: 'breakpoints', type: 'number[]', defaultVal: `undefined`, description: '允许吸附的高度档位数组' },
      { name: 'handle', type: 'boolean', defaultVal: 'true', description: '半屏模式是否显示顶部拖拽条' },
    ],
    events: [
      { name: 'didDismiss', detail: '模态窗完全关闭后触发' },
      { name: 'ionBreakpointDidChange', detail: '拖拽吸附到新高度档位时触发' },
    ],
  },
  toast: {
    id: 'toast',
    tag: 'ion-toast',
    title: 'IonToast',
    desc: '可配置位置、持续时长与交互按钮（如撤销）的轻量提示条。',
    ohosNote: '支持手势滑动关闭（swipeGesture="vertical"）。',
    snippets: {
      react: `import { useState } from 'react';
import { IonButton, IonToast } from '@ionic/react';

export function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IonButton onClick={() => setOpen(true)}>显示提示条</IonButton>
      <IonToast
        isOpen={open}
        message="已同步至鸿蒙设备"
        duration={2000}
        position="bottom"
        onDidDismiss={() => setOpen(false)}
      />
    </>
  );
}`,
      vue: `<script setup lang="ts">
import { ref } from 'vue';
import { IonButton, IonToast } from '@ionic/vue';

const open = ref(false);
</script>

<template>
  <ion-button @click="open = true">显示提示条</ion-button>
  <ion-toast :is-open="open" message="已同步至鸿蒙设备" :duration="2000" @didDismiss="open = false" />
</template>`,
      html: `<ion-button id="open-toast">显示提示条</ion-button>
<ion-toast trigger="open-toast" message="已同步至鸿蒙设备" duration="2000"></ion-toast>`,
    },
    props: [
      { name: 'message', type: 'string', defaultVal: `undefined`, description: '提示文案' },
      { name: 'duration', type: 'number', defaultVal: '0', description: '自动关闭毫秒数（0 表示常驻）' },
      { name: 'position', type: `'top' | 'middle' | 'bottom'`, defaultVal: `'bottom'`, description: '弹出位置' },
      { name: 'buttons', type: 'ToastButton[]', defaultVal: `undefined`, description: '附带操作按钮（如撤销/关闭）' },
    ],
    events: [{ name: 'didDismiss', detail: '提示条消失时触发' }],
  },
  list: {
    id: 'list',
    tag: 'ion-list',
    title: 'IonList & IonItem',
    desc: '支持 inset 圆角分组风格与右箭头的标准移动端设置列表。',
    ohosNote: '使用 inset={true} 可获得接近 HarmonyOS 系统设置页的圆角卡片分组观感。',
    snippets: {
      react: `import { IonList, IonItem, IonLabel, IonNote } from '@ionic/react';

export function Demo() {
  return (
    <IonList inset={true}>
      <IonItem button detail>
        <IonLabel>通用与网络</IonLabel>
        <IonNote slot="end">Wi-Fi</IonNote>
      </IonItem>
      <IonItem button detail>
        <IonLabel>隐私与防截屏</IonLabel>
        <IonNote slot="end">已开启</IonNote>
      </IonItem>
      <IonItem button detail>
        <IonLabel>关于本机</IonLabel>
        <IonNote slot="end">API 26</IonNote>
      </IonItem>
    </IonList>
  );
}`,
      vue: `<script setup lang="ts">
import { IonList, IonItem, IonLabel, IonNote } from '@ionic/vue';
</script>

<template>
  <ion-list :inset="true">
    <ion-item button detail>
      <ion-label>通用与网络</ion-label>
      <ion-note slot="end">Wi-Fi</ion-note>
    </ion-item>
    <ion-item button detail>
      <ion-label>隐私与防截屏</ion-label>
      <ion-note slot="end">已开启</ion-note>
    </ion-item>
  </ion-list>
</template>`,
      html: `<ion-list inset="true">
  <ion-item button detail="true">
    <ion-label>通用与网络</ion-label>
    <ion-note slot="end">Wi-Fi</ion-note>
  </ion-item>
  <ion-item button detail="true">
    <ion-label>隐私与防截屏</ion-label>
    <ion-note slot="end">已开启</ion-note>
  </ion-item>
</ion-list>`,
    },
    props: [
      { name: 'inset', type: 'boolean', defaultVal: 'false', description: '圆角卡片式分组外观' },
      { name: 'lines', type: `'full' | 'inset' | 'none'`, defaultVal: `undefined`, description: '列表分割线样式' },
      { name: 'button (IonItem)', type: 'boolean', defaultVal: 'false', description: '是否启用点击高亮反馈' },
      { name: 'detail (IonItem)', type: 'boolean', defaultVal: 'false', description: '右侧显示导航箭头' },
    ],
    events: [],
  },
  accordion: {
    id: 'accordion',
    tag: 'ion-accordion-group',
    title: 'IonAccordionGroup',
    desc: '平滑动画展开与收起的折叠面板组，支持单选或多选同时展开。',
    ohosNote: '适合在手机小屏下收纳 FAQ 或多组插件参数。',
    snippets: {
      react: `import { IonAccordionGroup, IonAccordion, IonItem, IonLabel } from '@ionic/react';

export function Demo() {
  return (
    <IonAccordionGroup value="first">
      <IonAccordion value="first">
        <IonItem slot="header" color="light">
          <IonLabel>纯 ArkTS 运行时</IonLabel>
        </IonItem>
        <div className="ion-padding" slot="content">
          使用 WebSchemeHandler 与 WebMessagePort 与前端双向通信。
        </div>
      </IonAccordion>
      <IonAccordion value="second">
        <IonItem slot="header" color="light">
          <IonLabel>一多全端部署</IonLabel>
        </IonItem>
        <div className="ion-padding" slot="content">
          单一工程同时输出 phone、tablet 与 2in1 电脑适配包。
        </div>
      </IonAccordion>
    </IonAccordionGroup>
  );
}`,
      vue: `<script setup lang="ts">
import { IonAccordionGroup, IonAccordion, IonItem, IonLabel } from '@ionic/vue';
</script>

<template>
  <ion-accordion-group value="first">
    <ion-accordion value="first">
      <ion-item slot="header" color="light"><ion-label>纯 ArkTS 运行时</ion-label></ion-item>
      <div class="ion-padding" slot="content">使用 WebSchemeHandler 与 WebMessagePort 通信。</div>
    </ion-accordion>
  </ion-accordion-group>
</template>`,
      html: `<ion-accordion-group value="first">
  <ion-accordion value="first">
    <ion-item slot="header" color="light">
      <ion-label>纯 ArkTS 运行时</ion-label>
    </ion-item>
    <div class="ion-padding" slot="content">
      使用 WebSchemeHandler 与 WebMessagePort 双向通信。
    </div>
  </ion-accordion>
</ion-accordion-group>`,
    },
    props: [
      { name: 'value', type: 'string | string[]', defaultVal: `undefined`, description: '当前展开面板的 value' },
      { name: 'multiple', type: 'boolean', defaultVal: 'false', description: '是否允许同时展开多个面板' },
      { name: 'expand', type: `'compact' | 'inset'`, defaultVal: `'compact'`, description: '面板间距外观' },
    ],
    events: [{ name: 'ionChange', detail: '展开项变化时触发' }],
  },
  chip: {
    id: 'chip',
    tag: 'ion-chip',
    title: 'IonChip & IonBadge',
    desc: '紧凑的状态标签、筛选条件与数字角标组件。',
    ohosNote: '适合展示设备形态、API 级别与插件分类标签。',
    snippets: {
      react: `import { IonChip, IonLabel, IonBadge } from '@ionic/react';

export function Demo() {
  return (
    <>
      <IonChip color="primary"><IonLabel>HarmonyOS</IonLabel></IonChip>
      <IonChip outline color="success"><IonLabel>API 26</IonLabel></IonChip>
      <IonBadge color="primary">31 插件</IonBadge>
      <IonBadge color="danger">NEW</IonBadge>
    </>
  );
}`,
      vue: `<script setup lang="ts">
import { IonChip, IonLabel, IonBadge } from '@ionic/vue';
</script>

<template>
  <ion-chip color="primary"><ion-label>HarmonyOS</ion-label></ion-chip>
  <ion-chip :outline="true" color="success"><ion-label>API 26</ion-label></ion-chip>
  <ion-badge color="primary">31 插件</ion-badge>
</template>`,
      html: `<ion-chip color="primary"><ion-label>HarmonyOS</ion-label></ion-chip>
<ion-chip outline="true" color="success"><ion-label>API 26</ion-label></ion-chip>
<ion-badge color="primary">31 插件</ion-badge>`,
    },
    props: [
      { name: 'color', type: 'string', defaultVal: `undefined`, description: '标签或角标颜色' },
      { name: 'outline', type: 'boolean', defaultVal: 'false', description: 'Chip 是否采用描边风格' },
      { name: 'disabled', type: 'boolean', defaultVal: 'false', description: '禁用状态' },
    ],
    events: [],
  },
  progress: {
    id: 'progress',
    tag: 'ion-progress-bar',
    title: 'IonProgressBar & IonSpinner',
    desc: '确定进度条、不定加载条与多样式 Spinner，适合配合 FileTransfer 与 LiveUpdate 展示进度。',
    ohosNote: '可直接绑定 FileTransfer 的 100ms 节流 progress 事件实时更新 value（0–1）。',
    snippets: {
      react: `import { IonProgressBar, IonSpinner } from '@ionic/react';

export function Demo() {
  return (
    <>
      <IonProgressBar value={0.68} />
      <IonProgressBar type="indeterminate" color="secondary" />
      <IonSpinner name="crescent" color="primary" />
    </>
  );
}`,
      vue: `<script setup lang="ts">
import { IonProgressBar, IonSpinner } from '@ionic/vue';
</script>

<template>
  <ion-progress-bar :value="0.68" />
  <ion-progress-bar type="indeterminate" />
  <ion-spinner name="crescent" />
</template>`,
      html: `<ion-progress-bar value="0.68"></ion-progress-bar>
<ion-progress-bar type="indeterminate"></ion-progress-bar>
<ion-spinner name="crescent"></ion-spinner>`,
    },
    props: [
      { name: 'value', type: 'number', defaultVal: '0', description: '当前进度值（0 到 1）' },
      { name: 'buffer', type: 'number', defaultVal: '1', description: '缓冲条进度值（0 到 1）' },
      { name: 'type', type: `'determinate' | 'indeterminate'`, defaultVal: `'determinate'`, description: '确定或循环加载模式' },
      { name: 'name (IonSpinner)', type: `'crescent' | 'dots' | 'lines' | 'circular'`, defaultVal: `平台默认`, description: 'Spinner 动画类型' },
    ],
    events: [],
  },
  input: {
    id: 'input',
    tag: 'ion-input',
    title: 'IonInput',
    desc: '内置浮动标签、轮廓样式、清除按钮与字数统计的现代输入框。',
    ohosNote: '在鸿蒙 ArkWeb 中聚焦会自动拉起系统软键盘并触发 Keyboard 插件高度事件。',
    snippets: {
      react: `import { IonInput } from '@ionic/react';

export function Demo() {
  return (
    <>
      <IonInput
        label="应用名称"
        labelPlacement="floating"
        fill="outline"
        placeholder="输入鸿蒙应用名称"
        clearInput
      />
      <IonInput
        label="包名"
        labelPlacement="stacked"
        value="com.example.ohosapp"
        helperText="反向域名格式，与 AppScope 一致"
      />
    </>
  );
}`,
      vue: `<script setup lang="ts">
import { IonInput } from '@ionic/vue';
</script>

<template>
  <ion-input label="应用名称" label-placement="floating" fill="outline" placeholder="输入鸿蒙应用名称" clear-input />
</template>`,
      html: `<ion-input
  label="应用名称"
  label-placement="floating"
  fill="outline"
  placeholder="输入鸿蒙应用名称"
  clear-input="true"
></ion-input>`,
    },
    props: [
      { name: 'label', type: 'string', defaultVal: `undefined`, description: '表单字段标签' },
      { name: 'labelPlacement', type: `'start' | 'end' | 'floating' | 'stacked'`, defaultVal: `'start'`, description: '标签布局位置' },
      { name: 'fill', type: `'solid' | 'outline'`, defaultVal: `undefined`, description: '输入框边框风格' },
      { name: 'clearInput', type: 'boolean', defaultVal: 'false', description: '右侧显示一键清空按钮' },
      { name: 'helperText', type: 'string', defaultVal: `undefined`, description: '底部辅助说明文案' },
    ],
    events: [
      { name: 'ionInput', detail: '每次按键输入实时触发' },
      { name: 'ionChange', detail: '失焦或提交变更时触发' },
    ],
  },
  toggle: {
    id: 'toggle',
    tag: 'ion-toggle',
    title: 'IonToggle & IonCheckbox',
    desc: '移动端开关与复选框，适合设置页权限或偏好切换。',
    ohosNote: '可将变更结果直接持久化至 @capacitor/preferences。',
    snippets: {
      react: `import { IonList, IonItem, IonToggle, IonCheckbox } from '@ionic/react';

export function Demo() {
  return (
    <IonList inset>
      <IonItem>
        <IonToggle checked>开启防截屏保护</IonToggle>
      </IonItem>
      <IonItem>
        <IonToggle>仅 Wi-Fi 下载 OTA</IonToggle>
      </IonItem>
      <IonItem>
        <IonCheckbox checked>记住本次设备授权</IonCheckbox>
      </IonItem>
    </IonList>
  );
}`,
      vue: `<script setup lang="ts">
import { IonList, IonItem, IonToggle, IonCheckbox } from '@ionic/vue';
</script>

<template>
  <ion-list inset>
    <ion-item><ion-toggle :checked="true">开启防截屏保护</ion-toggle></ion-item>
    <ion-item><ion-checkbox :checked="true">记住本次设备授权</ion-checkbox></ion-item>
  </ion-list>
</template>`,
      html: `<ion-list inset="true">
  <ion-item><ion-toggle checked="true">开启防截屏保护</ion-toggle></ion-item>
  <ion-item><ion-toggle>仅 Wi-Fi 下载 OTA</ion-toggle></ion-item>
  <ion-item><ion-checkbox checked="true">记住本次设备授权</ion-checkbox></ion-item>
</ion-list>`,
    },
    props: [
      { name: 'checked', type: 'boolean', defaultVal: 'false', description: '是否开启或选中' },
      { name: 'justify', type: `'start' | 'end' | 'space-between'`, defaultVal: `'space-between'`, description: '标签与控件对齐方式' },
      { name: 'color', type: 'string', defaultVal: `'primary'`, description: '开启态主题色' },
    ],
    events: [{ name: 'ionChange', detail: '开关状态变化时返回 detail.checked' }],
  },
  range: {
    id: 'range',
    tag: 'ion-range',
    title: 'IonRange',
    desc: '支持实时气泡提示（pin）与刻度吸附的滑块控件，适合字体缩放、亮度调节。',
    ohosNote: '可绑定至 CapacitorWebView 的 textZoomRatio（50%–300%）字体缩放配置。',
    snippets: {
      react: `import { IonRange } from '@ionic/react';

export function Demo() {
  return (
    <IonRange
      label="字体缩放"
      min={50}
      max={200}
      step={10}
      value={100}
      pin={true}
      ticks={true}
      snaps={true}
    />
  );
}`,
      vue: `<script setup lang="ts">
import { IonRange } from '@ionic/vue';
</script>

<template>
  <ion-range label="字体缩放" :min="50" :max="200" :step="10" :value="100" :pin="true" :snaps="true" />
</template>`,
      html: `<ion-range
  label="字体缩放"
  min="50"
  max="200"
  step="10"
  value="100"
  pin="true"
  ticks="true"
  snaps="true"
></ion-range>`,
    },
    props: [
      { name: 'min / max', type: 'number', defaultVal: '0 / 100', description: '最小值与最大值范围' },
      { name: 'step', type: 'number', defaultVal: '1', description: '步进刻度值' },
      { name: 'pin', type: 'boolean', defaultVal: 'false', description: '拖动时在上方显示数值气泡' },
      { name: 'snaps / ticks', type: 'boolean', defaultVal: 'false', description: '显示刻度并自动吸附' },
    ],
    events: [
      { name: 'ionInput', detail: '拖动过程中实时返回当前数值' },
      { name: 'ionChange', detail: '松手后返回最终数值' },
    ],
  },
  searchbar: {
    id: 'searchbar',
    tag: 'ion-searchbar',
    title: 'IonSearchbar',
    desc: '内置防抖、清空按钮与取消动作的移动端搜索框。',
    ohosNote: '适合结合列表检索，配合 debounce 属性降低渲染开销。',
    snippets: {
      react: `import { IonSearchbar } from '@ionic/react';

export function Demo() {
  return (
    <IonSearchbar
      placeholder="搜索插件或文档..."
      debounce={250}
      animated={true}
      showClearButton="focus"
    />
  );
}`,
      vue: `<script setup lang="ts">
import { IonSearchbar } from '@ionic/vue';
</script>

<template>
  <ion-searchbar placeholder="搜索插件或文档..." :debounce="250" :animated="true" />
</template>`,
      html: `<ion-searchbar
  placeholder="搜索插件或文档..."
  debounce="250"
  animated="true"
  show-clear-button="focus"
></ion-searchbar>`,
    },
    props: [
      { name: 'placeholder', type: 'string', defaultVal: `'Search'`, description: '占位提示文案' },
      { name: 'debounce', type: 'number', defaultVal: '250', description: '输入防抖延迟（毫秒）' },
      { name: 'animated', type: 'boolean', defaultVal: 'false', description: '聚焦平滑动画' },
      { name: 'showCancelButton', type: `'never' | 'focus' | 'always'`, defaultVal: `'never'`, description: '取消按钮展示时机' },
    ],
    events: [
      { name: 'ionInput', detail: '防抖后触发搜索查询' },
      { name: 'ionClear', detail: '点击清空按钮时触发' },
    ],
  },
};
