import React, { useState } from "react";
import {
  IonAccordion,
  IonAccordionGroup,
  IonActionSheet,
  IonAlert,
  IonAvatar,
  IonBadge,
  IonBreadcrumb,
  IonBreadcrumbs,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonCheckbox,
  IonChip,
  IonCol,
  IonContent,
  IonDatetime,
  IonDatetimeButton,
  IonFab,
  IonFabButton,
  IonFabList,
  IonGrid,
  IonHeader,
  IonIcon,
  IonInput,
  IonInputOtp,
  IonInputPasswordToggle,
  IonItem,
  IonItemDivider,
  IonItemGroup,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonListHeader,
  IonLoading,
  IonModal,
  IonNote,
  IonPicker,
  IonPickerColumn,
  IonPickerColumnOption,
  IonPopover,
  IonProgressBar,
  IonRadio,
  IonRadioGroup,
  IonRange,
  IonReorder,
  IonReorderGroup,
  IonRippleEffect,
  IonRow,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonSkeletonText,
  IonSpinner,
  IonText,
  IonTextarea,
  IonThumbnail,
  IonTitle,
  IonToggle,
  IonToolbar,
  type ItemReorderEventDetail,
} from "@ionic/react";
import {
  add,
  archiveOutline,
  cameraOutline,
  heartOutline,
  shareOutline,
  starOutline,
  trashOutline,
} from "ionicons/icons";

type CatKey = "all" | "actions" | "overlays" | "forms" | "lists" | "display" | "nav";

interface Props {
  onToast: (msg: string) => void;
}

export default function IonicCatalogTab({ onToast }: Props): React.ReactElement {
  const [cat, setCat] = useState<CatKey>("all");
  const [query, setQuery] = useState("");

  // Overlay states
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [loadingOpen, setLoadingOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverEvent, setPopoverEvent] = useState<Event | undefined>(undefined);

  // Form states
  const [progress, setProgress] = useState(65);
  const [dualRange, setDualRange] = useState({ lower: 20, upper: 80 });
  const [selectedDevice, setSelectedDevice] = useState("phone");
  const [radioVal, setRadioVal] = useState("arkts");
  const [toggleOn, setToggleOn] = useState(true);
  const [checkedOn, setCheckedOn] = useState(true);
  const [pickerVal, setPickerVal] = useState("API 26");
  const [skeletonMode, setSkeletonMode] = useState(true);
  const [reorderItems, setReorderItems] = useState([
    "1. WebSchemeHandler 托管",
    "2. WebMessagePort 桥接",
    "3. 31 个纯 ArkTS 插件",
  ]);
  const [feedCount, setFeedCount] = useState(3);

  const match = (section: CatKey, keywords: string): boolean => {
    if (cat !== "all" && cat !== section) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return keywords.toLowerCase().includes(q);
  };

  const handleReorder = (ev: CustomEvent<ItemReorderEventDetail>): void => {
    const next = ev.detail.complete([...reorderItems]);
    if (Array.isArray(next)) setReorderItems(next);
    onToast("已重新排序列表");
  };

  return (
    <div style={{ paddingBottom: 88 }}>
      {/* Top Search + Scrollable Category Segment */}
      <div style={{ padding: "10px 14px 4px" }}>
        <IonSearchbar
          value={query}
          placeholder="搜索全部 Ionic 8 组件（35+ 项）..."
          onIonInput={(e) => setQuery(String(e.detail.value ?? ""))}
        />
        <IonSegment
          scrollable
          value={cat}
          onIonChange={(e) => setCat(String(e.detail.value ?? "all") as CatKey)}
          style={{ marginTop: 6 }}
        >
          <IonSegmentButton value="all"><IonLabel>全部</IonLabel></IonSegmentButton>
          <IonSegmentButton value="actions"><IonLabel>按钮/FAB</IonLabel></IonSegmentButton>
          <IonSegmentButton value="overlays"><IonLabel>弹出层</IonLabel></IonSegmentButton>
          <IonSegmentButton value="forms"><IonLabel>表单/日期</IonLabel></IonSegmentButton>
          <IonSegmentButton value="lists"><IonLabel>列表/手势</IonLabel></IonSegmentButton>
          <IonSegmentButton value="display"><IonLabel>卡片/栅格</IonLabel></IonSegmentButton>
          <IonSegmentButton value="nav"><IonLabel>导航</IonLabel></IonSegmentButton>
        </IonSegment>
      </div>

      {/* 1. Actions & Triggers */}
      {match("actions", "button fab ripple 按钮 水波纹 悬浮") && (
        <IonList inset>
          <IonListHeader><IonLabel>按钮与点击反馈 · Button / Ripple / FAB</IonLabel></IonListHeader>
          <div style={{ padding: "8px 14px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
            <IonButton expand="block" onClick={() => onToast("IonButton (solid)")}>Solid 主要按钮</IonButton>
            <div style={{ display: "flex", gap: 8 }}>
              <IonButton style={{ flex: 1 }} fill="outline" onClick={() => onToast("IonButton (outline)")}>Outline</IonButton>
              <IonButton style={{ flex: 1 }} shape="round" color="success" onClick={() => onToast("IonButton (round)")}>Round</IonButton>
              <IonButton style={{ flex: 1 }} fill="clear" color="danger" onClick={() => onToast("IonButton (clear)")}>Clear</IonButton>
            </div>
            <IonButton expand="block" disabled>Disabled 禁用态</IonButton>
            <div
              className="ion-activatable"
              onClick={() => onToast("触发 IonRippleEffect 水波纹")}
              style={{
                position: "relative",
                overflow: "hidden",
                padding: "14px",
                borderRadius: 12,
                textAlign: "center",
                border: "1px solid var(--ion-border-color)",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              点击体验 IonRippleEffect 水波纹效果
              <IonRippleEffect />
            </div>
          </div>
        </IonList>
      )}

      {/* 2. Overlays & Modals */}
      {match("overlays", "action-sheet alert modal popover toast loading picker 弹窗 抽屉 菜单 选择器") && (
        <>
          <IonList inset>
            <IonListHeader><IonLabel>弹出层组件 · Overlays & Modals</IonLabel></IonListHeader>
            <IonItem button detail onClick={() => setActionSheetOpen(true)}>
              <IonLabel><h3>IonActionSheet</h3><p>底部操作菜单</p></IonLabel>
            </IonItem>
            <IonItem button detail onClick={() => setAlertOpen(true)}>
              <IonLabel><h3>IonAlert</h3><p>确认与输入对话框</p></IonLabel>
            </IonItem>
            <IonItem button detail onClick={() => setModalOpen(true)}>
              <IonLabel><h3>IonModal（Sheet Modal）</h3><p>支持手势拖拽半屏弹窗</p></IonLabel>
            </IonItem>
            <IonItem
              button
              detail
              onClick={(e) => {
                setPopoverEvent(e.nativeEvent);
                setPopoverOpen(true);
              }}
            >
              <IonLabel><h3>IonPopover</h3><p>锚点气泡菜单</p></IonLabel>
            </IonItem>
            <IonItem button detail onClick={() => setLoadingOpen(true)}>
              <IonLabel><h3>IonLoading</h3><p>全屏加载遮罩（1.2s 自动消失）</p></IonLabel>
            </IonItem>
            <IonItem button detail onClick={() => onToast("IonToast 顶部轻量提示")}>
              <IonLabel><h3>IonToast</h3><p>轻量提示条</p></IonLabel>
            </IonItem>
          </IonList>

          <IonList inset>
            <IonListHeader>
              <IonLabel>滚轮选择器 · IonPicker（当前：{pickerVal}）</IonLabel>
            </IonListHeader>
            <IonPicker>
              <IonPickerColumn
                value={pickerVal}
                onIonChange={(e) => setPickerVal(String(e.detail.value ?? "API 26"))}
              >
                <IonPickerColumnOption value="API 12">OpenHarmony API 12</IonPickerColumnOption>
                <IonPickerColumnOption value="API 15">HarmonyOS API 15</IonPickerColumnOption>
                <IonPickerColumnOption value="API 20">HarmonyOS API 20</IonPickerColumnOption>
                <IonPickerColumnOption value="API 26">HarmonyOS API 26</IonPickerColumnOption>
              </IonPickerColumn>
            </IonPicker>
          </IonList>
        </>
      )}

      {/* 3. Forms, Inputs & Datetime */}
      {match("forms", "input password otp textarea select checkbox radio toggle range datetime 表单 输入 密码 验证码 日期 滑块 开关") && (
        <>
          <IonList inset>
            <IonListHeader><IonLabel>文本、密码与验证码 · Input / OTP / Textarea</IonLabel></IonListHeader>
            <IonItem>
              <IonInput label="应用名称" labelPlacement="floating" value="ohos-capacitor" clearInput />
            </IonItem>
            <IonItem>
              <IonInput label="访问密钥" type="password" value="arkts-2026" labelPlacement="stacked">
                <IonInputPasswordToggle slot="end" />
              </IonInput>
            </IonItem>
            <IonItem>
              <IonLabel position="stacked" style={{ marginBottom: 8 }}>验证码 · IonInputOtp</IonLabel>
              <IonInputOtp length={6} value="202608" onIonComplete={(e) => onToast(`OTP: ${e.detail.value}`)} />
            </IonItem>
            <IonItem>
              <IonTextarea
                label="多行备注"
                labelPlacement="stacked"
                placeholder="输入多行内容..."
                autoGrow
                counter
                maxlength={120}
              />
            </IonItem>
          </IonList>

          <IonList inset>
            <IonListHeader><IonLabel>选择、开关、滑块与日期 · Select / Radio / Range / Datetime</IonLabel></IonListHeader>
            <IonItem>
              <IonSelect
                label="目标设备"
                value={selectedDevice}
                onIonChange={(e) => setSelectedDevice(String(e.detail.value))}
              >
                <IonSelectOption value="phone">鸿蒙手机 (phone)</IonSelectOption>
                <IonSelectOption value="tablet">平板电脑 (tablet)</IonSelectOption>
                <IonSelectOption value="2in1">鸿蒙电脑 (2in1)</IonSelectOption>
              </IonSelect>
            </IonItem>
            <IonItem>
              <IonLabel>日期时间 · IonDatetimeButton</IonLabel>
              <IonDatetimeButton datetime="ohos-dt" />
            </IonItem>
            <IonItem>
              <IonToggle checked={toggleOn} onIonChange={(e) => setToggleOn(e.detail.checked)}>
                IonToggle 开关
              </IonToggle>
            </IonItem>
            <IonItem>
              <IonCheckbox checked={checkedOn} onIonChange={(e) => setCheckedOn(e.detail.checked)}>
                IonCheckbox 复选框
              </IonCheckbox>
            </IonItem>
            <IonItem>
              <IonRange
                label={`单端滑块 (${progress}%)`}
                min={0}
                max={100}
                step={5}
                pin
                value={progress}
                onIonInput={(e) => setProgress(Number(e.detail.value ?? 65))}
              />
            </IonItem>
            <IonItem>
              <IonRange
                label={`双端范围 (${dualRange.lower}-${dualRange.upper})`}
                dualKnobs
                min={0}
                max={100}
                value={dualRange}
                onIonInput={(e) => setDualRange(e.detail.value as { lower: number; upper: number })}
              />
            </IonItem>
          </IonList>

          <IonList inset>
            <IonListHeader><IonLabel>单选组 · IonRadioGroup（当前：{radioVal}）</IonLabel></IonListHeader>
            <IonRadioGroup value={radioVal} onIonChange={(e) => setRadioVal(String(e.detail.value))}>
              <IonItem><IonRadio value="arkts">纯 ArkTS 运行时</IonRadio></IonItem>
              <IonItem><IonRadio value="ionic">Ionic 8 UI 组件库</IonRadio></IonItem>
              <IonItem><IonRadio value="pc">2in1 多窗模式</IonRadio></IonItem>
            </IonRadioGroup>
          </IonList>
        </>
      )}

      {/* 4. Lists, Sliding, Reorder, Accordion & Load More */}
      {match("lists", "list sliding reorder accordion divider group infinite 列表 左滑 排序 折叠") && (
        <>
          <IonList inset>
            <IonListHeader><IonLabel>左滑菜单 · IonItemSliding（向左滑动条目）</IonLabel></IonListHeader>
            <IonItemSliding>
              <IonItem>
                <IonLabel><h3>向左滑动我试试</h3><p>支持归档、收藏、删除操作</p></IonLabel>
                <IonNote slot="end">← 左滑</IonNote>
              </IonItem>
              <IonItemOptions side="end">
                <IonItemOption color="primary" onClick={() => onToast("点击了归档")}>
                  <IonIcon slot="icon-only" icon={archiveOutline} />
                </IonItemOption>
                <IonItemOption color="danger" onClick={() => onToast("点击了删除")}>
                  <IonIcon slot="icon-only" icon={trashOutline} />
                </IonItemOption>
              </IonItemOptions>
            </IonItemSliding>
          </IonList>

          <IonList inset>
            <IonListHeader><IonLabel>拖拽排序 · IonReorderGroup</IonLabel></IonListHeader>
            <IonReorderGroup disabled={false} onIonItemReorder={handleReorder}>
              {reorderItems.map((it) => (
                <IonItem key={it}>
                  <IonLabel>{it}</IonLabel>
                  <IonReorder slot="end" />
                </IonItem>
              ))}
            </IonReorderGroup>
          </IonList>

          <IonList inset>
            <IonListHeader><IonLabel>分组分割与手风琴 · ItemGroup / Accordion</IonLabel></IonListHeader>
            <IonItemGroup>
              <IonItemDivider><IonLabel>分组 A · 折叠面板</IonLabel></IonItemDivider>
              <IonAccordionGroup value="ac1">
                <IonAccordion value="ac1">
                  <IonItem slot="header"><IonLabel>展开查看 ArkWeb 适配原理</IonLabel></IonItem>
                  <div className="ion-padding" slot="content" style={{ fontSize: 13 }}>
                    Ionic 8 Web Components 运行在鸿蒙 ArkWeb 渲染层，所有硬件和系统接口通过 WebMessagePort 桥接至纯 ArkTS 插件。
                  </div>
                </IonAccordion>
                <IonAccordion value="ac2">
                  <IonItem slot="header"><IonLabel>支持上拉分页加载（已加载 {feedCount} 条）</IonLabel></IonItem>
                  <div className="ion-padding" slot="content">
                    <IonButton size="small" onClick={() => setFeedCount((c) => c + 3)}>模拟加载更多 (+3)</IonButton>
                  </div>
                </IonAccordion>
              </IonAccordionGroup>
            </IonItemGroup>
          </IonList>
        </>
      )}

      {/* 5. Cards, Media, Progress, Skeleton & Grid */}
      {match("display", "card avatar thumbnail chip badge progress spinner skeleton grid 卡片 头像 标签 进度 骨架屏 栅格") && (
        <>
          <IonCard>
            <IonCardHeader>
              <IonCardSubtitle>IONIC 8.8 · HARMONYOS</IonCardSubtitle>
              <IonCardTitle>卡片、进度与媒体展示</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <IonText color="medium">
                <p style={{ marginTop: 0 }}>进度条与上方滑块实时同步：{progress}%</p>
              </IonText>
              <IonProgressBar value={progress / 100} color="primary" />
              <IonProgressBar type="indeterminate" color="secondary" style={{ marginTop: 8 }} />
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
                <IonChip color="primary"><IonLabel>HarmonyOS</IonLabel></IonChip>
                <IonChip outline color="success"><IonLabel>API 26</IonLabel></IonChip>
                <IonBadge color="tertiary">35+ 组件</IonBadge>
                <IonSpinner name="crescent" color="primary" />
                <IonSpinner name="dots" color="secondary" />
                <IonSpinner name="lines" />
              </div>
            </IonCardContent>
          </IonCard>

          <IonList inset>
            <IonListHeader>
              <IonLabel>头像、缩略图与骨架屏 · Avatar / Thumbnail / Skeleton</IonLabel>
              <IonButton size="small" fill="clear" onClick={() => setSkeletonMode((v) => !v)}>
                {skeletonMode ? "显示真实" : "切骨架屏"}
              </IonButton>
            </IonListHeader>
            <IonItem>
              <IonAvatar slot="start" style={{ background: "#0a84ff", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700 }}>
                OH
              </IonAvatar>
              <IonLabel>
                {skeletonMode ? (
                  <>
                    <h3><IonSkeletonText animated style={{ width: "60%" }} /></h3>
                    <p><IonSkeletonText animated style={{ width: "85%" }} /></p>
                  </>
                ) : (
                  <>
                    <h3>IonAvatar 圆形头像</h3>
                    <p>已加载真实内容 · HarmonyOS 7.0.0</p>
                  </>
                )}
              </IonLabel>
              <IonThumbnail slot="end" style={{ background: "linear-gradient(135deg,#06b6d4,#2563eb)", borderRadius: 8 }} />
            </IonItem>
          </IonList>

          <IonCard>
            <IonCardHeader><IonCardTitle style={{ fontSize: 15 }}>12 栏响应式栅格 · IonGrid / Row / Col</IonCardTitle></IonCardHeader>
            <IonCardContent>
              <IonGrid>
                <IonRow>
                  {[1, 2, 3].map((n) => (
                    <IonCol key={n}>
                      <div style={{ background: "rgba(10,132,255,0.16)", borderRadius: 8, padding: "10px 0", textAlign: "center", fontWeight: 700, fontSize: 12 }}>
                        Col {n}
                      </div>
                    </IonCol>
                  ))}
                </IonRow>
              </IonGrid>
            </IonCardContent>
          </IonCard>
        </>
      )}

      {/* 6. Navigation & Breadcrumbs */}
      {match("nav", "breadcrumbs segment toolbar nav 导航 面包屑 分段") && (
        <IonList inset>
          <IonListHeader><IonLabel>面包屑导航 · IonBreadcrumbs</IonLabel></IonListHeader>
          <div style={{ padding: "8px 14px 14px" }}>
            <IonBreadcrumbs>
              <IonBreadcrumb onClick={() => onToast("返回首页")}>首页</IonBreadcrumb>
              <IonBreadcrumb onClick={() => onToast("进入组件库")}>Ionic 8</IonBreadcrumb>
              <IonBreadcrumb active>全量展厅</IonBreadcrumb>
            </IonBreadcrumbs>
          </div>
        </IonList>
      )}

      {/* Floating Action Button (FAB) */}
      <IonFab slot="fixed" vertical="bottom" horizontal="end" style={{ marginBottom: 8 }}>
        <IonFabButton size="small">
          <IonIcon icon={add} />
        </IonFabButton>
        <IonFabList side="top">
          <IonFabButton onClick={() => onToast("FAB：拍照")}><IonIcon icon={cameraOutline} /></IonFabButton>
          <IonFabButton onClick={() => onToast("FAB：收藏")}><IonIcon icon={heartOutline} /></IonFabButton>
          <IonFabButton onClick={() => onToast("FAB：分享")}><IonIcon icon={shareOutline} /></IonFabButton>
        </IonFabList>
      </IonFab>

      {/* Overlays */}
      <IonModal keepContentsMounted>
        <IonDatetime id="ohos-dt" presentation="date-time" />
      </IonModal>

      <IonActionSheet
        isOpen={actionSheetOpen}
        header="Ionic 8 操作菜单"
        buttons={[
          { text: "删除", role: "destructive", handler: () => onToast("ActionSheet: 删除") },
          { text: "分享给好友", handler: () => onToast("ActionSheet: 分享") },
          { text: "取消", role: "cancel" },
        ]}
        onDidDismiss={() => setActionSheetOpen(false)}
      />

      <IonAlert
        isOpen={alertOpen}
        header="Ionic 8 IonAlert"
        message="支持确认按钮与内嵌表单输入。"
        inputs={[{ placeholder: "输入备注..." }]}
        buttons={[
          { text: "取消", role: "cancel" },
          { text: "确认", handler: () => onToast("已确认 IonAlert") },
        ]}
        onDidDismiss={() => setAlertOpen(false)}
      />

      <IonModal
        isOpen={modalOpen}
        initialBreakpoint={0.5}
        breakpoints={[0, 0.5, 0.85]}
        onDidDismiss={() => setModalOpen(false)}
      >
        <IonHeader>
          <IonToolbar>
            <IonTitle>IonModal 半屏抽屉</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => setModalOpen(false)}>关闭</IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <p>按住顶部手柄可上下拖拽吸附在 50% / 85% 高度，或下滑关闭。</p>
          <IonButton expand="block" onClick={() => setModalOpen(false)}>关闭弹窗</IonButton>
        </IonContent>
      </IonModal>

      <IonPopover isOpen={popoverOpen} event={popoverEvent} onDidDismiss={() => setPopoverOpen(false)}>
        <IonList>
          <IonItem button onClick={() => { setPopoverOpen(false); onToast("Popover: 设为星标"); }}>
            <IonIcon icon={starOutline} slot="start" />
            <IonLabel>设为星标</IonLabel>
          </IonItem>
          <IonItem button onClick={() => { setPopoverOpen(false); onToast("Popover: 归档"); }}>
            <IonIcon icon={archiveOutline} slot="start" />
            <IonLabel>归档</IonLabel>
          </IonItem>
        </IonList>
      </IonPopover>

      <IonLoading
        isOpen={loadingOpen}
        message="正在加载鸿蒙原生资源..."
        duration={1200}
        onDidDismiss={() => setLoadingOpen(false)}
      />
    </div>
  );
}
