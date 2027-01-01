<template>
    <GardenTool>
        <section class="garden-tool keybind-editor-container">
            <header class="garden-bar">
                <div class="garden-label">
                    <img src="/assets/image/quiz-plants/peashooter.png" alt="" />
                    <span>KeyBinds.json <small>{{ t('gameVersion', { version: gameVersion }) }}</small></span>
                </div>
                <div class="file-actions">
                    <a-button @click="uploadKeybinds"><UploadOutlined /> {{ t('uploadKeybinds') }}</a-button>
                    <a-button type="primary" @click="saveKeybinds"><DownloadOutlined /> {{ t('saveConfig') }}</a-button>
                </div>
            </header>
            <div class="toolbar">
                <a-input v-model:value="actionSearch" type="search" :aria-label="t('searchActions')"
                    :placeholder="t('searchActions')" allow-clear>
                    <template #prefix><SearchOutlined /></template>
                </a-input>
                <a-button :disabled="!history.length" @click="undo"><UndoOutlined /> {{ t('revertChanges') }}</a-button>
                <a-button :disabled="!modifiedCount" @click="resetAll">{{ t('newDefaultKeybinds') }}</a-button>
            </div>
            <div aria-live="polite">
                <p v-if="modifiedCount" class="edits">{{ t('modified') }} · {{ modifiedCount }}</p>
                <p v-if="conflictGroups.length" class="conflict-alert">
                    <strong>{{ t('conflictWarning') }}</strong> {{ conflictSummary }}
                </p>
            </div>
            <details v-for="group in visibleActionGroups" :key="group.id" :open="!!actionSearch || !collapsed.has(group.id)"
                @toggle="rememberGroup(group.id, $event)">
                <summary>{{ t('groups.' + group.id) }} <small>{{ group.items.length }}</small></summary>
                <div class="bindings">
                    <div v-for="action in group.items" :key="action" class="binding"
                        :class="{ modified: isKeybindModified(action), conflict: conflictActions.has(action) }">
                        <span :title="action">{{ formatActionName(action) }}</span>
                        <button type="button" class="keycap" :aria-label="formatActionName(action) + ' · ' + getFriendlyKeyCode(keybinds[action])"
                            @click="bindingAction = action">{{ getFriendlyKeyCode(keybinds[action]) }}</button>
                        <button type="button" class="restore" :title="t('restoreDefault')"
                            :aria-label="t('restoreDefault') + ' · ' + formatActionName(action)"
                            :disabled="!isKeybindModified(action)" @click="setBinding(action, defaults[action])">
                            <ReloadOutlined />
                        </button>
                    </div>
                </div>
            </details>
            <p v-if="!visibleActionGroups.length" class="empty">{{ t('noResults') }}</p>
        </section>
        <a-modal wrap-class-name="garden-popup" :open="!!bindingAction" :title="formatActionName(bindingAction)" :footer="null"
            @cancel="bindingAction = null" centered width="340px">
            <select v-if="bindingAction" class="key-choice" :aria-label="formatActionName(bindingAction)" :value="keybinds[bindingAction]"
                @change="setBinding(bindingAction, ($event.target as HTMLSelectElement).value); bindingAction = null">
                <option v-for="code in keyChoices" :key="code" :value="code">{{ getFriendlyKeyCode(code) }}</option>
            </select>
            <div class="binding-prompt">
                <strong>{{ t('pressAnyKey') }}</strong>
                <small>{{ t('pressEscToCancel') }}</small>
            </div>
        </a-modal>
    </GardenTool>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue';
import { message } from 'ant-design-vue';
import { DownloadOutlined, ReloadOutlined, SearchOutlined, UndoOutlined, UploadOutlined } from '@ant-design/icons-vue';
import GardenTool from '../GardenTool.vue';
import { useI18n } from 'vue-i18n';

import { trackEvent } from '../analytics';
import initialKeybindsFromFile from './KeyBinds.json';
import versionJson from '../version.json';

// 动态导入所有语言文件
const messages = Object.fromEntries(
    Object.entries(import.meta.glob('./locales/*.json', { eager: true }))
        .map(([key, value]) => {
            const match = key.match(/\/([a-zA-Z-]+)\.json$/);
            if (!match) return [null, null];
            const locale = match[1];
            return [locale, (value as any).default];
        })
        .filter(([locale]) => locale)
);

const i18nLanguage = inject('i18nLanguage', 'en');
const gameVersion = versionJson.gameVersion;

const { t, locale } = useI18n({
    locale: i18nLanguage,
    fallbackLocale: 'en',
    messages
});
locale.value = i18nLanguage;

const defaults: Record<string, string> = initialKeybindsFromFile;
const actions = Object.keys(defaults).filter(action => action !== '__KeyCodeList__');
const groupOf = (action: string) => action.split('_')[0];
const keybinds = ref({ ...defaults });
const history = ref<Record<string, string>[]>([]);
const actionSearch = ref('');
const bindingAction = ref<string | null>(null);
const collapsed = ref(new Set(['Rhythm', 'AirRaid']));
const keyChoices = computed(() => [...new Set([...Object.keys(messages[locale.value].keybinds),
    ...actions.map(action => keybinds.value[action])])]);

function rememberGroup(group: string, event: Event) {
    if (actionSearch.value) return;
    if ((event.target as HTMLDetailsElement).open) collapsed.value.delete(group);
    else collapsed.value.add(group);
}

const formatActionName = (action: string | null): string => {
    if (!action) return '';
    return t(`actions.${action}`, action.replace(/_/g, ' '));
};

const getFriendlyKeyCode = (keyCode: string): string => {
    if (!keyCode) return '';
    return t(`keybinds.${keyCode}`, keyCode);
};

const getCocosKeyCode = (event: KeyboardEvent): string => {
    if (['Meta', 'Control', 'Shift', 'Alt'].includes(event.key)) {
        return '';
    }
    if (event.code.startsWith('Key')) return `KEY_${event.code.slice(3)}`;
    if (event.code.startsWith('Digit')) return `DIGIT_${event.code.slice(5)}`;
    if (event.code.startsWith('Arrow')) return `ARROW_${event.key.replace('Arrow', '').toUpperCase()}`;
    if (event.code.startsWith('Numpad')) {
        if (event.code === 'NumpadEnter') return 'NUM_ENTER';
        if (event.code === 'NumpadMultiply') return 'NUM_MULTIPLY';
        if (event.code === 'NumpadAdd') return 'NUM_PLUS';
        if (event.code === 'NumpadSubtract') return 'NUM_SUBTRACT';
        if (event.code === 'NumpadDecimal') return 'NUM_DECIMAL';
        if (event.code === 'NumpadDivide') return 'NUM_DIVIDE';
        const numMatch = event.code.match(/Numpad(\d)/);
        if (numMatch && numMatch[1]) {
            return `NUM_${numMatch[1]}`;
        }
    }
    const specialKeys: Record<string, string> = {
        'Space': 'SPACE', 'Enter': 'ENTER', 'Backspace': 'BACKSPACE',
        'Tab': 'TAB', 'Backquote': 'BACK_QUOTE', 'AltLeft': 'ALT_LEFT',
        'AltRight': 'ALT_RIGHT', 'ShiftLeft': 'SHIFT_LEFT', 'ShiftRight': 'SHIFT_RIGHT',
        'ControlLeft': 'CTRL_LEFT', 'ControlRight': 'CTRL_RIGHT', 'Escape': 'ESCAPE',
        'F1': 'F1', 'F2': 'F2', 'F3': 'F3', 'F4': 'F4', 'F5': 'F5', 'F6': 'F6',
        'F7': 'F7', 'F8': 'F8', 'F9': 'F9', 'F10': 'F10', 'F11': 'F11', 'F12': 'F12',
        'Pause': 'PAUSE', 'CapsLock': 'CAPS_LOCK', 'PageUp': 'PAGE_UP', 'PageDown': 'PAGE_DOWN',
        'End': 'END', 'Home': 'HOME', 'Insert': 'INSERT', 'Delete': 'DELETE',
        'NumLock': 'NUM_LOCK', 'ScrollLock': 'SCROLL_LOCK',
        'Semicolon': 'SEMICOLON', 'Equal': 'EQUAL', 'Comma': 'COMMA', 'Minus': 'DASH',
        'Period': 'PERIOD', 'Slash': 'SLASH', 'BracketLeft': 'BRACKET_LEFT',
        'Backslash': 'BACKSLASH', 'BracketRight': 'BRACKET_RIGHT', 'Quote': 'QUOTE'
    };
    return specialKeys[event.code] || event.code.toUpperCase();
}

const isKeybindModified = (action: string) => defaults[action] !== keybinds.value[action];
const modifiedCount = computed(() => actions.filter(isKeybindModified).length);
const conflictGroups = computed(() => {
    const groups = new Map<string, { key: string, actions: string[] }>();
    for (const action of actions) {
        const key = keybinds.value[action];
        const id = groupOf(action) + ':' + key;
        if (!groups.has(id)) groups.set(id, { key, actions: [] });
        groups.get(id)!.actions.push(action);
    }
    // Card slots and conveyor slots intentionally share some default keys.
    return [...groups.values()].filter(group => group.actions.length > 1 && group.actions.some(isKeybindModified));
});
const conflictActions = computed(() => new Set(conflictGroups.value.flatMap(group => group.actions)));
const conflictSummary = computed(() => {
    const shown = conflictGroups.value.slice(0, 4)
        .map(group => getFriendlyKeyCode(group.key) + ' · ' + group.actions.map(formatActionName).join(', ')).join(' | ');
    const hidden = conflictGroups.value.length - 4;
    return hidden > 0 ? shown + ' ' + t('moreConflicts', { count: hidden }) : shown;
});

const visibleActionGroups = computed(() => {
    const query = actionSearch.value.trim().toLowerCase();
    const groups = new Map<string, string[]>();
    for (const action of actions) {
        const terms = [action, formatActionName(action), getFriendlyKeyCode(keybinds.value[action])];
        if (query && !terms.some(term => term.toLowerCase().includes(query))) continue;
        const id = groupOf(action);
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id)!.push(action);
    }
    return [...groups].map(([id, items]) => ({ id, items }));
});

function applyBindings(next: Record<string, string>) {
    history.value.push(keybinds.value);
    if (history.value.length > 50) history.value.shift();
    keybinds.value = next;
}

function setBinding(action: string, code: string) {
    if (code !== keybinds.value[action]) applyBindings({ ...keybinds.value, [action]: code });
}

function undo() {
    const previous = history.value.pop();
    if (previous) keybinds.value = previous;
}

function resetAll() {
    const next = { ...keybinds.value };
    for (const action of actions) next[action] = defaults[action];
    applyBindings(next);
}

function handleKeyDown(event: KeyboardEvent) {
    if (!bindingAction.value) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (event.key !== 'Escape') {
        const code = getCocosKeyCode(event);
        if (!code) {
            message.warning(t('cannotBindModifier'));
            return;
        }
        setBinding(bindingAction.value, code);
    }
    bindingAction.value = null;
}

function saveKeybinds() {
    const link = document.createElement('a');
    link.href = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(keybinds.value, null, '\t'));
    link.download = 'KeyBinds.json';
    link.click();
    trackEvent('tool_complete', {
        modified_count: modifiedCount.value,
        tool_action: 'export',
        tool_name: 'keybind_editor'
    });
    message.success(t('configSavedSuccess'));
}

function uploadKeybinds() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
            const data = JSON.parse(await file.text());
            if (!data || typeof data !== 'object' || Array.isArray(data)) {
                message.error(t('invalidFileFormat'));
                return;
            }
            // Earlier exports used Game_ for the five plant actions.
            for (const action of actions) {
                if (!action.startsWith('Plant_')) continue;
                const legacy = action.replace(/^Plant_/, 'Game_');
                if (!(legacy in data)) continue;
                if (!(action in data)) data[action] = data[legacy];
                delete data[legacy];
            }
            if (!actions.some(action => action in data)
                || actions.some(action => action in data && typeof data[action] !== 'string')) {
                message.error(t('invalidFileFormat'));
                return;
            }
            const next = { ...defaults, ...data };
            for (const action of actions) next[action] ||= defaults[action];
            applyBindings(next);
            message.success(t('uploadSuccess'));
        } catch {
            message.error(t('errorReadingFile'));
        }
    };
    input.click();
}

onMounted(() => window.addEventListener('keydown', handleKeyDown, true));
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeyDown, true));
</script>

<style scoped>
.keybind-editor-container {
    container-type: inline-size;
    margin: 1.5rem auto;
    border: 3px solid var(--wood-edge);
    border-radius: 12px;
    background: var(--page);
    box-shadow: 0 4px var(--wood-edge);
    overflow: clip;
}
.garden-label small { display: block; margin-top: .2rem; font: 400 .8rem system-ui; color: #f0dbab; }
.file-actions, .toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; }
.toolbar { padding: .9rem 1rem; }
.toolbar :deep(.ant-input-affix-wrapper) { flex: 1 1 12rem; }
.edits, .conflict-alert, .empty { margin: 0; padding: 0 1rem .8rem; color: var(--leaf); font-size: .9rem; }
.conflict-alert { color: #ad3820; overflow-wrap: anywhere; }
[data-theme="dark"] .conflict-alert { color: #ffb597; }
summary {
    cursor: pointer;
    color: var(--ink);
    background: var(--paper);
    padding: .65rem 1rem;
    border-block: 1px solid var(--rule);
    font: 1.15rem/1.25 var(--game-font);
}
summary small { margin-inline-start: .3rem; color: var(--muted); font: 600 .8rem system-ui; }
.bindings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 1.4rem; padding-inline: 1rem; }
.binding {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(3.6rem, auto) 40px;
    align-items: center;
    gap: .3rem;
    padding-block: .35rem;
    border-bottom: 1px solid var(--rule);
    font-size: .92rem;
    overflow-wrap: anywhere;
}
.binding > span { min-width: 0; }
.binding button, .key-choice { cursor: pointer; touch-action: manipulation; font: inherit; color: inherit; }
.binding .keycap {
    padding: .35rem .6rem;
    max-width: 9rem;
    min-height: var(--control-size);
    color: var(--ink);
    background: var(--page);
    border: 1px solid var(--muted);
    border-radius: 7px;
    box-shadow: inset 0 -2px var(--rule);
    font-weight: 650;
}
.binding.modified .keycap { background: var(--picked); color: var(--leaf); border-color: currentColor; }
.binding.conflict .keycap { border: 2px solid #d15832; }
.binding .keycap:hover, .binding .keycap:active { background: var(--picked); }
.binding .restore { min-height: var(--control-size); border: 0; background: none; color: var(--leaf); }
.restore:disabled { visibility: hidden; }
.key-choice { display: none; width: 100%; padding: .7rem; border-radius: 6px; background: transparent; border: 1px solid currentColor; }
.keybind-editor-container :is(button, select, summary):focus-visible { outline: 3px solid var(--leaf); outline-offset: 1px; }
.binding-prompt { display: grid; justify-items: center; gap: .6rem; padding: 1rem; }
.binding-prompt strong { font-size: 1.3rem; }
@media (pointer: coarse) {
    .binding-prompt { display: none; }
    .binding { grid-template-columns: minmax(0, 1fr) minmax(3.6rem, auto) 44px; }
    .binding .keycap, .binding .restore, .keybind-editor-container :deep(.ant-btn) { min-height: 44px; }
    .key-choice { display: block; font-size: 1rem; }
}
@container (max-width: 640px) {
    .bindings { grid-template-columns: minmax(0, 1fr); padding-inline: .7rem; }
    .toolbar :deep(.ant-input-affix-wrapper) { flex-basis: 100%; }
    .toolbar :deep(.ant-btn), .file-actions :deep(.ant-btn) { flex: 1; padding-inline: .5rem; }
    .file-actions { width: 100%; }
}
</style>
