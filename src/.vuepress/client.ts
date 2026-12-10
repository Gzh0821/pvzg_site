import { defineClientConfig } from "vuepress/client";
import Antd from 'ant-design-vue';
import '@fortawesome/fontawesome-free/css/all.min.css';
import { onMounted, onUnmounted } from 'vue';
import { createI18n } from 'vue-i18n';

import { installBusinessEventTracking } from '../components/analytics.js';

const i18n = createI18n({
  legacy: false,
})

export default defineClientConfig({
  enhance: ({ app, router, siteData }) => {
    app.use(Antd).use(i18n);
  },
  setup: () => {
    let removeBusinessEventTracking = () => {};
    onMounted(() => {
      removeBusinessEventTracking = installBusinessEventTracking();
    });
    onUnmounted(() => removeBusinessEventTracking());
  },
});
