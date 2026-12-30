import { createApp } from "vue";
import { IonicVue } from "@ionic/vue";
import "@ionic/vue/css/core.css";
import "@ionic/vue/css/normalize.css";
import "@ionic/vue/css/structure.css";
import "@ionic/vue/css/typography.css";
import "@ionic/vue/css/padding.css";
import "@ionic/vue/css/palettes/dark.class.css";
import "./theme.css";
import App from "./App.vue";

const app = createApp(App).use(IonicVue, {
  mode: "ios",
  animated: true,
});

app.mount("#app");
