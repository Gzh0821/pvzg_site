<template>
  <a-config-provider :wave="{ disabled: true }" :theme="mounted && $isDarkMode ? dark : light">
    <slot />
  </a-config-provider>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { theme } from 'ant-design-vue';
import './garden-controls.css';

// Match the pre-rendered Ant classes until Vue has hydrated the controls.
const mounted = ref(false);
onMounted(() => { mounted.value = true; });

const common = {
  borderRadius: 7, controlHeight: 40, controlHeightLG: 40, controlHeightSM: 40,
  motionDurationFast: '0.08s', motionDurationMid: '0.14s', motionDurationSlow: '0.14s',
  fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif'
};
const light = {
  algorithm: theme.defaultAlgorithm,
  token: {
    ...common, colorPrimary: '#386d33', colorError: '#a43224', colorBorder: '#bca578',
    colorBgContainer: '#fffdf6', colorBgElevated: '#fff9e8', colorText: '#2b241c',
    colorTextPlaceholder: '#776443', colorTextDisabled: '#89795d'
  }
};
const dark = {
  algorithm: theme.darkAlgorithm,
  token: {
    ...common, colorPrimary: '#abdb86', colorError: '#ffa58d', colorBorder: '#837154',
    colorBgContainer: '#27251e', colorBgElevated: '#322f24', colorText: '#fff4d6',
    colorTextLightSolid: '#172911', colorTextPlaceholder: '#c9b997', colorTextDisabled: '#ad9f82'
  }
};
</script>

<style>
.garden-tool, .garden-popup {
  --wood: #4b321f;
  --wood-edge: #2b1c13;
  --paper: #efe2b9;
  --page: #fff9e8;
  --ink: #2b241c;
  --muted: #705638;
  --rule: #d3bd89;
  --field: #fffdf6;
  --field-line: #bca578;
  --danger: #a43224;
  --leaf: #315a2c;
  --picked: #e2efc6;
  --game-font: 'pvzgeFontEN', 'pvzgFont', 'Noto Sans SC', sans-serif;
  color: var(--ink);
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
}
[data-theme="dark"] :is(.garden-tool, .garden-popup) {
  --paper: #3b3327;
  --page: #27251e;
  --ink: #fff4d6;
  --muted: #d7c5a3;
  --rule: #67583d;
  --field: #27251e;
  --field-line: #837154;
  --danger: #ffa58d;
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
</style>
