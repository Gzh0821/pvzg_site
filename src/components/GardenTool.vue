<template>
  <a-config-provider :theme="mounted && $isDarkMode ? dark : light">
    <slot />
  </a-config-provider>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { theme } from 'ant-design-vue';

// Match the pre-rendered Ant classes until Vue has hydrated the controls.
const mounted = ref(false);
onMounted(() => { mounted.value = true; });

const common = { borderRadius: 7, controlHeight: 36, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' };
const light = {
  algorithm: theme.defaultAlgorithm,
  token: {
    ...common, colorPrimary: '#386d33', colorError: '#a43224', colorBorder: '#bba477',
    colorBgContainer: '#fffdf6', colorBgElevated: '#fff9e8', colorText: '#2b241c',
    colorTextPlaceholder: '#776443', colorTextDisabled: '#89795d'
  }
};
const dark = {
  algorithm: theme.darkAlgorithm,
  token: {
    ...common, colorPrimary: '#abdb86', colorError: '#ffa58d', colorBorder: '#75654d',
    colorBgContainer: '#27251e', colorBgElevated: '#322f24', colorText: '#fff4d6',
    colorTextLightSolid: '#172911', colorTextPlaceholder: '#c9b997', colorTextDisabled: '#ad9f82'
  }
};
</script>

<style>
.garden-tool {
  --wood: #4b321f;
  --wood-edge: #2b1c13;
  --paper: #efe2b9;
  --page: #fff9e8;
  --ink: #2b241c;
  --muted: #705638;
  --rule: #d3bd89;
  --leaf: #315a2c;
  --picked: #e2efc6;
  --game-font: 'pvzgeFontEN', 'pvzgFont', 'Noto Sans SC', sans-serif;
  color: var(--ink);
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
}
[data-theme="dark"] .garden-tool {
  --paper: #3b3327;
  --page: #27251e;
  --ink: #fff4d6;
  --muted: #d7c5a3;
  --rule: #67583d;
  --leaf: #bbdf8b;
  --picked: #35462b;
}
.garden-tool .garden-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .65rem 1rem;
  padding: .75rem 1rem;
  color: #fff8dc;
  background: var(--wood);
  box-shadow: inset 0 2px rgb(255 255 255 / 13%);
  border-bottom: 3px solid var(--wood-edge);
}
.garden-tool .garden-label {
  display: flex;
  align-items: center;
  gap: .65rem;
  min-width: 0;
  font: 1.2rem/1.2 var(--game-font);
  text-shadow: 0 2px var(--wood-edge);
  overflow-wrap: anywhere;
}
.garden-tool .garden-label img { width: 3rem; height: 3rem; object-fit: contain; }
.garden-tool .garden-bar .ant-btn:not(.ant-btn-primary) {
  background: #fff5d6;
  color: #4b321f;
  border-color: #2b1c13;
  box-shadow: inset 0 -3px #d3bd89;
}
.garden-tool .garden-bar .ant-btn-dangerous:not(.ant-btn-primary) { color: #9c3025; }
.garden-tool .ant-btn-primary:not(:disabled),
.garden-tool .garden-bar .ant-btn-primary:not(:disabled):hover {
  background: #40783a;
  border-color: #244920;
  color: #fff;
  box-shadow: inset 0 1px #ffffff40, inset 0 -3px #285123;
  font-weight: 650;
}
.garden-tool .ant-btn-primary:not(:disabled):hover,
.garden-tool .garden-bar .ant-btn:not(:disabled):hover { filter: brightness(1.09); }
.garden-tool .garden-bar :focus-visible { outline: 3px solid #ffdb65; outline-offset: 2px; }
@media (prefers-reduced-motion: no-preference) {
  .garden-tool .ant-btn:not(:disabled):active { transform: translateY(1px); transition-duration: 60ms; }
}
</style>
