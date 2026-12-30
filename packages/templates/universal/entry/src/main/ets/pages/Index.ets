import { CapacitorHost, CapacitorWebView } from '@ohos-capacitor/runtime';

@Entry({ useSharedStorage: true })
@Component
struct Index {
  // EntryAbility.onCreate() populates 'capacitorHost' in shared LocalStorage before loadContent().
  @State private host: CapacitorHost | undefined = undefined;

  aboutToAppear(): void {
    const storage: LocalStorage | undefined = this.getUIContext().getSharedLocalStorage();
    if (storage !== undefined) {
      this.host = storage.get<CapacitorHost>('capacitorHost');
    }
  }

  onBackPress(): boolean {
    if (this.host !== undefined) {
      return this.host.onBackPress();
    }
    return false;
  }

  build() {
    Column() {
      if (this.host !== undefined) {
        CapacitorWebView({ host: this.host })
      }
    }
    .width('100%')
    .height('100%')
    .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])
  }
}
