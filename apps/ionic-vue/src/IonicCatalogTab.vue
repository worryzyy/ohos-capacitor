<template>
  <div style="padding-bottom: 88px;">
    <div style="padding: 10px 14px 4px;">
      <ion-searchbar
        :value="query"
        placeholder="搜索全部 Ionic 8 组件（35+ 项）..."
        @ionInput="query = String($event.detail.value ?? '')"
      />
      <ion-segment
        :scrollable="true"
        :value="cat"
        @ionChange="cat = String($event.detail.value ?? 'all')"
        style="margin-top: 6px;"
      >
        <ion-segment-button value="all"><ion-label>全部</ion-label></ion-segment-button>
        <ion-segment-button value="actions"><ion-label>按钮/FAB</ion-label></ion-segment-button>
        <ion-segment-button value="overlays"><ion-label>弹出层</ion-label></ion-segment-button>
        <ion-segment-button value="forms"><ion-label>表单/日期</ion-label></ion-segment-button>
        <ion-segment-button value="lists"><ion-label>列表/手势</ion-label></ion-segment-button>
        <ion-segment-button value="display"><ion-label>卡片/栅格</ion-label></ion-segment-button>
        <ion-segment-button value="nav"><ion-label>导航</ion-label></ion-segment-button>
      </ion-segment>
    </div>

    <!-- 1. Actions -->
    <ion-list v-if="match('actions', 'button fab ripple 按钮 水波纹 悬浮')" inset>
      <ion-list-header><ion-label>按钮与点击反馈 · Button / Ripple / FAB</ion-label></ion-list-header>
      <div style="padding: 8px 14px 14px; display: flex; flex-direction: column; gap: 8px;">
        <ion-button expand="block" @click="emit('toast', 'IonButton (solid)')">Solid 主要按钮</ion-button>
        <div style="display: flex; gap: 8px;">
          <ion-button style="flex: 1;" fill="outline" @click="emit('toast', 'IonButton (outline)')">Outline</ion-button>
          <ion-button style="flex: 1;" shape="round" color="success" @click="emit('toast', 'IonButton (round)')">Round</ion-button>
          <ion-button style="flex: 1;" fill="clear" color="danger" @click="emit('toast', 'IonButton (clear)')">Clear</ion-button>
        </div>
        <ion-button expand="block" disabled>Disabled 禁用态</ion-button>
        <div
          class="ion-activatable"
          @click="emit('toast', '触发 IonRippleEffect 水波纹')"
          style="position: relative; overflow: hidden; padding: 14px; border-radius: 12px; text-align: center; border: 1px solid var(--ion-border-color); font-size: 13px; font-weight: 600;"
        >
          点击体验 IonRippleEffect 水波纹效果
          <ion-ripple-effect />
        </div>
      </div>
    </ion-list>

    <!-- 2. Overlays -->
    <template v-if="match('overlays', 'action-sheet alert modal popover toast loading picker 弹窗 抽屉 菜单 选择器')">
      <ion-list inset>
        <ion-list-header><ion-label>弹出层组件 · Overlays & Modals</ion-label></ion-list-header>
        <ion-item button detail @click="actionSheetOpen = true"><ion-label><h3>IonActionSheet</h3><p>底部操作菜单</p></ion-label></ion-item>
        <ion-item button detail @click="alertOpen = true"><ion-label><h3>IonAlert</h3><p>确认与输入对话框</p></ion-label></ion-item>
        <ion-item button detail @click="modalOpen = true"><ion-label><h3>IonModal（Sheet Modal）</h3><p>支持手势拖拽半屏弹窗</p></ion-label></ion-item>
        <ion-item button detail @click="openPopover"><ion-label><h3>IonPopover</h3><p>锚点气泡菜单</p></ion-label></ion-item>
        <ion-item button detail @click="loadingOpen = true"><ion-label><h3>IonLoading</h3><p>全屏加载遮罩（1.2s）</p></ion-label></ion-item>
        <ion-item button detail @click="emit('toast', 'IonToast 顶部轻量提示')"><ion-label><h3>IonToast</h3><p>轻量提示条</p></ion-label></ion-item>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>滚轮选择器 · IonPicker（当前：{{ pickerVal }}）</ion-label></ion-list-header>
        <ion-picker>
          <ion-picker-column :value="pickerVal" @ionChange="pickerVal = String($event.detail.value ?? 'API 26')">
            <ion-picker-column-option value="API 12">OpenHarmony API 12</ion-picker-column-option>
            <ion-picker-column-option value="API 15">HarmonyOS API 15</ion-picker-column-option>
            <ion-picker-column-option value="API 20">HarmonyOS API 20</ion-picker-column-option>
            <ion-picker-column-option value="API 26">HarmonyOS API 26</ion-picker-column-option>
          </ion-picker-column>
        </ion-picker>
      </ion-list>
    </template>

    <!-- 3. Forms -->
    <template v-if="match('forms', 'input password otp textarea select checkbox radio toggle range datetime 表单 输入 密码 验证码 日期 滑块 开关')">
      <ion-list inset>
        <ion-list-header><ion-label>文本、密码与验证码 · Input / OTP / Textarea</ion-label></ion-list-header>
        <ion-item><ion-input label="应用名称" label-placement="floating" value="ohos-capacitor" :clear-input="true" /></ion-item>
        <ion-item>
          <ion-input label="访问密钥" type="password" value="arkts-2026" label-placement="stacked">
            <ion-input-password-toggle slot="end" />
          </ion-input>
        </ion-item>
        <ion-item>
          <ion-label position="stacked" style="margin-bottom: 8px;">验证码 · IonInputOtp</ion-label>
          <ion-input-otp :length="6" value="202608" @ionComplete="emit('toast', `OTP: ${$event.detail.value}`)" />
        </ion-item>
        <ion-item>
          <ion-textarea label="多行备注" label-placement="stacked" placeholder="输入多行内容..." :auto-grow="true" :counter="true" :maxlength="120" />
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>选择、开关、滑块与日期 · Select / Radio / Range / Datetime</ion-label></ion-list-header>
        <ion-item>
          <ion-select label="目标设备" :value="selectedDevice" @ionChange="selectedDevice = String($event.detail.value)">
            <ion-select-option value="phone">鸿蒙手机 (phone)</ion-select-option>
            <ion-select-option value="tablet">平板电脑 (tablet)</ion-select-option>
            <ion-select-option value="2in1">鸿蒙电脑 (2in1)</ion-select-option>
          </ion-select>
        </ion-item>
        <ion-item>
          <ion-label>日期时间 · IonDatetimeButton</ion-label>
          <ion-datetime-button datetime="ohos-dt-vue" />
        </ion-item>
        <ion-item><ion-toggle :checked="toggleOn" @ionChange="toggleOn = $event.detail.checked">IonToggle 开关</ion-toggle></ion-item>
        <ion-item><ion-checkbox :checked="checkedOn" @ionChange="checkedOn = $event.detail.checked">IonCheckbox 复选框</ion-checkbox></ion-item>
        <ion-item>
          <ion-range :label="`单端滑块 (${progress}%)`" :min="0" :max="100" :step="5" :pin="true" :value="progress" @ionInput="progress = Number($event.detail.value ?? 65)" />
        </ion-item>
        <ion-item>
          <ion-range :label="`双端范围 (${dualRange.lower}-${dualRange.upper})`" :dual-knobs="true" :min="0" :max="100" :value="dualRange" @ionInput="dualRange = $event.detail.value as { lower: number; upper: number }" />
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>单选组 · IonRadioGroup（当前：{{ radioVal }}）</ion-label></ion-list-header>
        <ion-radio-group :value="radioVal" @ionChange="radioVal = String($event.detail.value)">
          <ion-item><ion-radio value="arkts">纯 ArkTS 运行时</ion-radio></ion-item>
          <ion-item><ion-radio value="ionic">Ionic 8 UI 组件库</ion-radio></ion-item>
          <ion-item><ion-radio value="pc">2in1 多窗模式</ion-radio></ion-item>
        </ion-radio-group>
      </ion-list>
    </template>

    <!-- 4. Lists & Gestures -->
    <template v-if="match('lists', 'list sliding reorder accordion divider group infinite 列表 左滑 排序 折叠')">
      <ion-list inset>
        <ion-list-header><ion-label>左滑菜单 · IonItemSliding</ion-label></ion-list-header>
        <ion-item-sliding>
          <ion-item>
            <ion-label><h3>向左滑动我试试</h3><p>支持归档与删除操作</p></ion-label>
            <ion-note slot="end">← 左滑</ion-note>
          </ion-item>
          <ion-item-options side="end">
            <ion-item-option color="primary" @click="emit('toast', '点击了归档')"><ion-icon slot="icon-only" :icon="archiveOutline" /></ion-item-option>
            <ion-item-option color="danger" @click="emit('toast', '点击了删除')"><ion-icon slot="icon-only" :icon="trashOutline" /></ion-item-option>
          </ion-item-options>
        </ion-item-sliding>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>拖拽排序 · IonReorderGroup</ion-label></ion-list-header>
        <ion-reorder-group :disabled="false" @ionItemReorder="handleReorder">
          <ion-item v-for="it in reorderItems" :key="it">
            <ion-label>{{ it }}</ion-label>
            <ion-reorder slot="end" />
          </ion-item>
        </ion-reorder-group>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>分组分割与手风琴 · ItemGroup / Accordion</ion-label></ion-list-header>
        <ion-item-group>
          <ion-item-divider><ion-label>分组 A · 折叠面板</ion-label></ion-item-divider>
          <ion-accordion-group value="ac1">
            <ion-accordion value="ac1">
              <ion-item slot="header"><ion-label>展开查看 ArkWeb 适配原理</ion-label></ion-item>
              <div class="ion-padding" slot="content" style="font-size: 13px;">Ionic 8 Web Components 运行在鸿蒙 ArkWeb 渲染层，底层硬件能力通过 WebMessagePort 桥接至纯 ArkTS 插件。</div>
            </ion-accordion>
          </ion-accordion-group>
        </ion-item-group>
      </ion-list>
    </template>

    <!-- 5. Display, Skeleton & Grid -->
    <template v-if="match('display', 'card avatar thumbnail chip badge progress spinner skeleton grid 卡片 头像 标签 进度 骨架屏 栅格')">
      <ion-card>
        <ion-card-header>
          <ion-card-subtitle>IONIC 8.8 · VUE 3 ON HARMONYOS</ion-card-subtitle>
          <ion-card-title>卡片、进度与媒体展示</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <ion-text color="medium"><p style="margin-top: 0;">进度条实时同步：{{ progress }}%</p></ion-text>
          <ion-progress-bar :value="progress / 100" color="primary" />
          <ion-progress-bar type="indeterminate" color="secondary" style="margin-top: 8px;" />
          <div style="display: flex; align-items: center; gap: 10px; margin-top: 12px; flex-wrap: wrap;">
            <ion-chip color="primary"><ion-label>HarmonyOS</ion-label></ion-chip>
            <ion-chip :outline="true" color="success"><ion-label>API 26</ion-label></ion-chip>
            <ion-badge color="tertiary">35+ 组件</ion-badge>
            <ion-spinner name="crescent" color="primary" />
            <ion-spinner name="dots" color="secondary" />
          </div>
        </ion-card-content>
      </ion-card>

      <ion-list inset>
        <ion-list-header>
          <ion-label>头像、缩略图与骨架屏 · Avatar / Skeleton</ion-label>
          <ion-button size="small" fill="clear" @click="skeletonMode = !skeletonMode">{{ skeletonMode ? '显示真实' : '切骨架屏' }}</ion-button>
        </ion-list-header>
        <ion-item>
          <ion-avatar slot="start" style="background: #0a84ff; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 700;">OH</ion-avatar>
          <ion-label v-if="skeletonMode">
            <h3><ion-skeleton-text :animated="true" style="width: 60%;" /></h3>
            <p><ion-skeleton-text :animated="true" style="width: 85%;" /></p>
          </ion-label>
          <ion-label v-else>
            <h3>IonAvatar 圆形头像</h3>
            <p>已加载真实内容 · HarmonyOS 7.0.0</p>
          </ion-label>
          <ion-thumbnail slot="end" style="background: linear-gradient(135deg,#06b6d4,#2563eb); border-radius: 8px;" />
        </ion-item>
      </ion-list>

      <ion-card>
        <ion-card-header><ion-card-title style="font-size: 15px;">12 栏响应式栅格 · IonGrid</ion-card-title></ion-card-header>
        <ion-card-content>
          <ion-grid>
            <ion-row>
              <ion-col v-for="n in [1, 2, 3]" :key="n">
                <div style="background: rgba(10,132,255,0.16); border-radius: 8px; padding: 10px 0; text-align: center; font-weight: 700; font-size: 12px;">Col {{ n }}</div>
              </ion-col>
            </ion-row>
          </ion-grid>
        </ion-card-content>
      </ion-card>
    </template>

    <!-- 6. Navigation -->
    <ion-list v-if="match('nav', 'breadcrumbs segment toolbar nav 导航 面包屑 分段')" inset>
      <ion-list-header><ion-label>面包屑导航 · IonBreadcrumbs</ion-label></ion-list-header>
      <div style="padding: 8px 14px 14px;">
        <ion-breadcrumbs>
          <ion-breadcrumb @click="emit('toast', '返回首页')">首页</ion-breadcrumb>
          <ion-breadcrumb @click="emit('toast', '进入组件库')">Ionic 8</ion-breadcrumb>
          <ion-breadcrumb :active="true">全量展厅</ion-breadcrumb>
        </ion-breadcrumbs>
      </div>
    </ion-list>

    <!-- FAB -->
    <ion-fab slot="fixed" vertical="bottom" horizontal="end" style="margin-bottom: 8px;">
      <ion-fab-button size="small"><ion-icon :icon="add" /></ion-fab-button>
      <ion-fab-list side="top">
        <ion-fab-button @click="emit('toast', 'FAB：拍照')"><ion-icon :icon="cameraOutline" /></ion-fab-button>
        <ion-fab-button @click="emit('toast', 'FAB：收藏')"><ion-icon :icon="heartOutline" /></ion-fab-button>
        <ion-fab-button @click="emit('toast', 'FAB：分享')"><ion-icon :icon="shareOutline" /></ion-fab-button>
      </ion-fab-list>
    </ion-fab>

    <!-- Overlays -->
    <ion-modal :keep-contents-mounted="true"><ion-datetime id="ohos-dt-vue" presentation="date-time" /></ion-modal>
    <ion-action-sheet :is-open="actionSheetOpen" header="Ionic 8 操作菜单" :buttons="actionButtons" @didDismiss="actionSheetOpen = false" />
    <ion-alert :is-open="alertOpen" header="Ionic 8 IonAlert" message="支持确认按钮与内嵌输入。" :buttons="['取消', '确认']" @didDismiss="alertOpen = false" />
    <ion-modal :is-open="modalOpen" :initial-breakpoint="0.5" :breakpoints="[0, 0.5, 0.85]" @didDismiss="modalOpen = false">
      <ion-header><ion-toolbar><ion-title>IonModal 半屏抽屉</ion-title><ion-buttons slot="end"><ion-button @click="modalOpen = false">关闭</ion-button></ion-buttons></ion-toolbar></ion-header>
      <ion-content class="ion-padding"><p>按住顶部手柄可上下拖拽调整高度或下滑关闭。</p><ion-button expand="block" @click="modalOpen = false">关闭弹窗</ion-button></ion-content>
    </ion-modal>
    <ion-popover :is-open="popoverOpen" :event="popoverEvent" @didDismiss="popoverOpen = false">
      <ion-list>
        <ion-item button @click="popoverOpen = false; emit('toast', 'Popover: 设为星标')"><ion-icon :icon="starOutline" slot="start" /><ion-label>设为星标</ion-label></ion-item>
        <ion-item button @click="popoverOpen = false; emit('toast', 'Popover: 归档')"><ion-icon :icon="archiveOutline" slot="start" /><ion-label>归档</ion-label></ion-item>
      </ion-list>
    </ion-popover>
    <ion-loading :is-open="loadingOpen" message="正在加载鸿蒙原生资源..." :duration="1200" @didDismiss="loadingOpen = false" />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import {
  IonAccordion, IonAccordionGroup, IonActionSheet, IonAlert, IonAvatar, IonBadge,
  IonBreadcrumb, IonBreadcrumbs, IonButton, IonButtons, IonCard, IonCardContent,
  IonCardHeader, IonCardSubtitle, IonCardTitle, IonCheckbox, IonChip, IonCol,
  IonContent, IonDatetime, IonDatetimeButton, IonFab, IonFabButton, IonFabList,
  IonGrid, IonHeader, IonIcon, IonInput, IonInputOtp, IonInputPasswordToggle,
  IonItem, IonItemDivider, IonItemGroup, IonItemOption, IonItemOptions, IonItemSliding,
  IonLabel, IonList, IonListHeader, IonLoading, IonModal, IonNote, IonPicker,
  IonPickerColumn, IonPickerColumnOption, IonPopover, IonProgressBar, IonRadio,
  IonRadioGroup, IonRange, IonReorder, IonReorderGroup, IonRippleEffect, IonRow,
  IonSearchbar, IonSegment, IonSegmentButton, IonSelect, IonSelectOption,
  IonSkeletonText, IonSpinner, IonText, IonTextarea, IonThumbnail, IonTitle,
  IonToggle, IonToolbar,
} from "@ionic/vue";
import { add, archiveOutline, cameraOutline, heartOutline, shareOutline, starOutline, trashOutline } from "ionicons/icons";

const emit = defineEmits<{ (e: "toast", msg: string): void }>();

const cat = ref("all");
const query = ref("");
const actionSheetOpen = ref(false);
const alertOpen = ref(false);
const modalOpen = ref(false);
const loadingOpen = ref(false);
const popoverOpen = ref(false);
const popoverEvent = ref<Event | undefined>(undefined);
const progress = ref(65);
const dualRange = ref({ lower: 20, upper: 80 });
const selectedDevice = ref("phone");
const radioVal = ref("arkts");
const toggleOn = ref(true);
const checkedOn = ref(true);
const pickerVal = ref("API 26");
const skeletonMode = ref(true);
const reorderItems = ref(["1. WebSchemeHandler 托管", "2. WebMessagePort 桥接", "3. 31 个纯 ArkTS 插件"]);

const actionButtons = [
  { text: "删除", role: "destructive" },
  { text: "分享给好友" },
  { text: "取消", role: "cancel" },
];

function match(section: string, keywords: string): boolean {
  if (cat.value !== "all" && cat.value !== section) return false;
  const q = query.value.trim().toLowerCase();
  return !q || keywords.toLowerCase().includes(q);
}

function openPopover(ev: Event): void {
  popoverEvent.value = ev;
  popoverOpen.value = true;
}

function handleReorder(ev: CustomEvent<{ complete: (data?: unknown) => unknown }>): void {
  const next = ev.detail.complete([...reorderItems.value]);
  if (Array.isArray(next)) reorderItems.value = next as string[];
  emit("toast", "已重新排序列表");
}
</script>
