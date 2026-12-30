import { CapacitorHost, CapacitorWebView } from '@ohos-capacitor/runtime';

@Entry({ useSharedStorage: true })
@Component
struct Index {
  @LocalStorageLink('capacitorHost') host: CapacitorHost | undefined = undefined;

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
  }
}
