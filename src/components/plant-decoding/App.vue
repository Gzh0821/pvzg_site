<template>
    <GardenTool>
        <section class="garden-tool decoding-shell">
            <header class="garden-bar">
                <h1 class="garden-label">
                    <img src="/assets/image/quiz-plants/wallnut.png" alt="" />
                    {{ t('title') }}
                </h1>
                <div class="mode-switch">
                    <button v-for="option in toolModeOptions" :key="option.value" type="button"
                        :aria-pressed="toolMode === option.value" @click="toolMode = option.value">
                        {{ option.label }}
                    </button>
                </div>
            </header>
            <div class="control-band">
                <label class="number-control">
                    <span>{{ t('baseCount') }}</span>
                    <a-input-number :value="baseCount" :min="3" :max="10" :precision="0"
                        @update:value="value => baseCount = normalizeCount(value, 5)" />
                </label>
                <label class="number-control">
                    <span>{{ t('codeCount') }}</span>
                    <a-input-number :value="codeCount" :min="3" :max="10" :precision="0"
                        @update:value="value => codeCount = normalizeCount(value, 4)" />
                </label>
                <div class="control-actions">
                    <a-button v-if="toolMode === 'assistant'" @click="undoAssistant" :disabled="!assistantHistory.length">
                        {{ t('undoRound') }}
                    </a-button>
                    <a-button v-if="toolMode === 'assistant'" @click="resetAssistant">
                        <template #icon><reload-outlined /></template>
                        {{ t('resetAssistant') }}
                    </a-button>
                    <a-button v-if="toolMode === 'practice'" type="primary" @click="startPractice">
                        <template #icon><reload-outlined /></template>
                        {{ t('newRound') }}
                    </a-button>
                    <a-segmented
                        v-if="toolMode === 'rules'"
                        v-model:value="ruleScope"
                        :options="ruleScopeOptions"
                    />
                </div>
            </div>

            <div v-if="toolMode === 'rules'" class="rules-layout">
                <div class="panel-heading stage-heading">
                    <h2>{{ t('rulesReference') }}</h2>
                    <span class="count-badge">{{ visibleRules.length }}</span>
                </div>
                <div class="rules-feedback-strip">
                    <span v-for="state in feedbackStates" :key="state" :class="`state-${state}`">
                        <b>{{ feedbackSymbol(state) }}</b>
                        <span><strong>{{ t(`feedback.${state}`) }}</strong><small>{{ t(`feedbackHelp.${state}`) }}</small></span>
                    </span>
                </div>
                <div class="rules-grid">
                    <article v-for="rule in visibleRules" :key="rule.Target" class="rule-card">
                        <div class="rule-plant">
                            <PlantToken :plant="plantView(rule.PlantA)" compact />
                        </div>
                        <b class="rule-operator">+</b>
                        <div class="rule-plant">
                            <PlantToken :plant="plantView(rule.PlantB)" compact />
                        </div>
                        <b class="rule-operator">=</b>
                        <div class="rule-plant rule-result">
                            <PlantToken :plant="plantView(rule.Target)" compact />
                        </div>
                    </article>
                </div>
            </div>
            <div v-else class="decoder-layout" :class="toolMode">
                <section v-if="toolMode === 'assistant'" class="decode-stage">
                    <div class="deck-label">
                        <h2>{{ t('currentGuess') }}</h2>
                        <button v-if="!assistantRecommendationMatches && !assistantContradiction && !assistantSolved"
                            type="button" class="text-button" @click="applyRecommendation">
                            {{ t('restoreRecommendation') }}
                        </button>
                        <span v-if="assistantHistory.length" class="live-status" :class="assistantStatusClass" role="status">
                            {{ assistantStatusText }}
                        </span>
                    </div>
                    <div ref="slotRow" class="decode-slots" :style="{ '--slot-count': String(actualCodeCount) }">
                        <button
                            v-for="(_, index) in actualCodeCount"
                            :key="index"
                            type="button"
                            class="decode-card"
                            :class="[
                                assistantActiveSlot === index ? 'active' : '',
                                assistantFeedback[index] ? `state-${assistantFeedback[index]}` : '',
                                assistantLocked[index] ? 'locked' : '',
                                assistantGuessRules[index] ? 'has-recipe' : ''
                            ]"
                            :aria-pressed="assistantActiveSlot === index"
                            @click="assistantActiveSlot = index"
                        >
                            <span class="slot-number">{{ index + 1 }}</span>
                            <PlantToken
                                v-if="assistantGuesses[index]"
                                :plant="plantView(assistantGuesses[index])"
                                compact
                            />
                            <span v-else class="slot-placeholder">{{ t('selectMerge') }}</span>
                            <span
                                v-if="assistantGuessRules[index]"
                                class="guess-recipe"
                                :aria-label="`${plantName(assistantGuessRules[index]!.PlantA)} + ${plantName(assistantGuessRules[index]!.PlantB)}`"
                            >
                                <PlantToken :plant="plantView(assistantGuessRules[index]!.PlantA)" image-only compact />
                                <b aria-hidden="true">+</b>
                                <PlantToken :plant="plantView(assistantGuessRules[index]!.PlantB)" image-only compact />
                            </span>
                            <span v-if="assistantFeedback[index]" class="slot-feedback">
                                {{ feedbackSymbol(assistantFeedback[index]!) }} {{ t(`feedback.${assistantFeedback[index]}`) }}
                            </span>
                            <span v-else class="slot-feedback confidence">
                                {{ currentRecommendationProbeSlots[index] ? t('probe') : confidenceLabel(index) }}
                            </span>
                        </button>
                    </div>
                    <div class="feedback-panel">
                        <strong class="active-slot" aria-live="polite">
                            {{ t('feedbackPanel', { slot: assistantActiveSlot + 1 }) }}
                            <span v-if="assistantGuesses[assistantActiveSlot]"> · {{ plantName(assistantGuesses[assistantActiveSlot]) }}</span>
                        </strong>
                        <div class="feedback-buttons">
                            <button
                                v-for="state in feedbackStates"
                                :key="state"
                                type="button"
                                :class="`feedback-button state-${state}`"
                                :disabled="assistantLocked[assistantActiveSlot] || assistantSolved"
                                @click="setAssistantFeedback(state)"
                            >
                                <span>{{ feedbackSymbol(state) }}</span>
                                {{ t(`feedback.${state}`) }}
                            </button>
                        </div>
                        <a-button
                            class="primary-action"
                            type="primary"
                            size="large"
                            :disabled="!assistantCanSubmit || assistantContradiction || assistantSolved"
                            @click="submitAssistantRound"
                        >
                            <template #icon><check-circle-outlined /></template>
                            {{ t('recordFeedback') }}
                        </a-button>
                        <p v-if="assistantContradiction" class="status-hint">{{ t('contradictionHint') }}</p>
                    </div>
                </section>
                <section v-else class="decode-stage">
                    <div class="deck-label">
                        <h2>{{ t('currentGuess') }}</h2>
                        <span class="live-status" role="status">
                            {{ practiceSolved ? t('solved') : t('attemptsLabel') + ' · ' + practiceStep }}
                            <strong v-if="practiceSolved">+{{ practiceReward }}</strong>
                        </span>
                    </div>
                    <div ref="slotRow" class="decode-slots" :style="{ '--slot-count': String(secretRules.length || 1) }">
                        <button
                            v-for="(_, index) in secretRules"
                            :key="index"
                            type="button"
                            class="decode-card"
                            :class="[
                                practiceActiveSlot === index ? 'active' : '',
                                practiceFeedback[index] ? `state-${practiceFeedback[index]}` : '',
                                practiceLocked[index] ? 'locked' : ''
                            ]"
                            :aria-pressed="practiceActiveSlot === index"
                            @click="practiceActiveSlot = index"
                            @contextmenu.prevent="clearPracticeSlot(index)"
                        >
                            <span class="slot-number">{{ index + 1 }}</span>
                            <PlantToken v-if="practiceGuesses[index]" :plant="plantView(practiceGuesses[index]!)" compact />
                            <span v-else class="slot-placeholder">{{ t('emptySlot') }}</span>
                            <span v-if="practiceFeedback[index]" class="slot-feedback">
                                {{ feedbackSymbol(practiceFeedback[index]!) }} {{ t(`feedback.${practiceFeedback[index]}`) }}
                            </span>
                        </button>
                    </div>
                    <section class="practice-controls">
                        <section class="fusion-dock">
                            <div class="deck-label">
                                <span>{{ t('mergeTray') }}</span>
                                <button type="button" class="text-button" @click="clearSelection">{{ t('clear') }}</button>
                            </div>
                            <div class="fusion-equation">
                                <div class="fusion-cell">
                                    <PlantToken v-if="selectedPlants[0]" :plant="plantView(selectedPlants[0])" compact />
                                    <span v-else>{{ t('pickA') }}</span>
                                </div>
                                <b>+</b>
                                <div class="fusion-cell">
                                    <PlantToken v-if="selectedPlants[1]" :plant="plantView(selectedPlants[1])" compact />
                                    <span v-else>{{ t('pickB') }}</span>
                                </div>
                                <b>=</b>
                                <div class="fusion-cell result" :class="{ ready: currentMerge }">
                                    <PlantToken v-if="currentMerge" :plant="plantView(currentMerge.Target)" compact />
                                    <span v-else>{{ t('noMerge') }}</span>
                                </div>
                            </div>
                        </section>
                        <div class="base-list">
                            <button
                                v-for="plant in activeBasePlants"
                                :key="plant"
                                type="button"
                                class="base-card"
                                :class="{ picked: selectedPlants.includes(plant) }"
                                :disabled="practiceSolved || practiceLocked[practiceActiveSlot]"
                                @click="pickBase(plant)"
                            >
                                <PlantToken :plant="plantView(plant)" image-only />
                                <span>{{ plantName(plant) }}</span>
                            </button>
                        </div>
                        <div class="practice-actions">
                            <a-button
                                class="primary-action"
                                type="primary"
                                size="large"
                                :disabled="!practiceCanConfirm"
                                @click="confirmPractice"
                            >
                                <template #icon><check-circle-outlined /></template>
                                {{ t('confirm') }}
                            </a-button>
                            <a-button class="secondary-action" :disabled="practiceLocked[practiceActiveSlot]" @click="clearPracticeSlot(practiceActiveSlot)">
                                {{ t('clearSlot') }}
                            </a-button>
                            <button type="button" class="reveal-button" @click="revealAnswer = !revealAnswer">
                                <eye-outlined /> {{ revealAnswer ? t('hideAnswer') : t('showAnswer') }}
                            </button>
                            <ol v-if="revealAnswer || practiceSolved" class="answer-list">
                                <li v-for="(rule, index) in secretRules" :key="`${rule.Target}-${index}`">
                                    <span>{{ index + 1 }}</span><PlantToken :plant="plantView(rule.Target)" compact />
                                </li>
                            </ol>
                        </div>
                    </section>
                </section>

                <aside v-if="toolMode === 'assistant'" class="status-rail">
                    <h2>{{ t('strategyLabel') }}</h2>
                    <div
                        class="strategy-switch"
                        role="group"
                        :aria-label="t('strategyLabel')"
                    >
                        <button
                            v-for="option in recommendationModeOptions"
                            :key="option.value"
                            type="button"
                            :class="{ selected: recommendationMode === option.value }"
                            :aria-pressed="recommendationMode === option.value"
                            :disabled="assistantHistory.length > 0"
                            @click="recommendationMode = option.value"
                        >
                            {{ option.label }}
                        </button>
                    </div>
                    <details v-if="!assistantContradiction">
                        <summary>{{ assistantSummaryTitle }} · {{ assistantSummaryDetail }}</summary>
                        <div class="solver-summary">
                            <div class="solver-confidence">
                                <span>{{ t('averageConfidence') }}</span>
                                <b>{{ confidencePrefix }}{{ assistantAverageConfidence }}%</b>
                            </div>
                            <div v-if="assistantDisplayedEstimate" class="solver-confidence">
                                <span>{{ t('expectedRounds') }}</span>
                                <b>{{ formatEstimateValue(assistantDisplayedEstimate.expectedTotalRounds, assistantDisplayedEstimate.approximate) }}</b>
                            </div>
                            <div v-if="assistantDisplayedEstimate" class="solver-confidence">
                                <span>{{ t('expectedReward') }}</span>
                                <b>{{ formatEstimateValue(assistantDisplayedEstimate.expectedFirstReward, assistantDisplayedEstimate.approximate) }}</b>
                            </div>
                        </div>
                        <div class="domain-list">
                            <span v-for="(domain, index) in assistantAnalysis.domains" :key="index" :class="{ certain: domain.length === 1 }">
                                <b>{{ index + 1 }}</b>{{ domain.length }}
                            </span>
                        </div>
                    </details>
                    <details>
                        <summary>{{ t('basePool') }} · {{ activeBasePlants.length }}</summary>
                        <div class="base-list">
                            <PlantToken v-for="plant in activeBasePlants" :key="plant" :plant="plantView(plant)" compact />
                        </div>
                    </details>
                </aside>
                <aside v-else class="status-rail">
                    <h2>{{ t('feedbackMeaning') }}</h2>
                    <div class="feedback-legend">
                        <span v-for="state in feedbackStates" :key="state" :class="`state-${state}`">
                            <b>{{ feedbackSymbol(state) }}</b>{{ t('feedback.' + state) }}
                        </span>
                    </div>
                </aside>

                <section v-if="rounds.length" class="history-chamber" :aria-label="t('history')">
                    <h2>{{ t('history') }} · {{ rounds.length }}</h2>
                    <article
                        v-for="round in rounds"
                        :key="round.index"
                        class="attempt-record"
                    >
                        <span class="attempt-number">#{{ round.index }}</span>
                        <div class="record-slots" :class="{ dense: round.guesses.length >= 6 }" :style="{ '--slot-count': String(round.guesses.length) }">
                            <div v-for="(target, index) in round.guesses" :key="`${round.index}-${index}`" class="record-card">
                                <PlantToken :plant="plantView(target)" image-only />
                                <span class="record-copy">
                                    <strong>{{ plantName(target) }}</strong>
                                    <span class="record-feedback" :class="`state-${round.feedback[index]}`" :aria-label="t(`feedback.${round.feedback[index]}`)">
                                        <b aria-hidden="true">{{ feedbackSymbol(round.feedback[index]) }}</b>
                                        <span>{{ t(`feedback.${round.feedback[index]}`) }}</span>
                                    </span>
                                </span>
                            </div>
                        </div>
                    </article>
                </section>
                <section v-if="toolMode === 'assistant'" class="merge-shelf">
                    <div class="deck-label">
                        <span>{{ t('mergeShelf') }} · {{ availableRules.length }}</span>
                    </div>
                    <div class="merge-grid">
                        <button
                            v-for="rule in availableRules"
                            :key="rule.Target"
                            type="button"
                            class="merge-option"
                            :class="{ selected: assistantGuesses[assistantActiveSlot] === rule.Target }"
                            :disabled="assistantLocked[assistantActiveSlot] || assistantSolved"
                            @click="selectAssistantTarget(rule.Target)"
                        >
                            <PlantToken :plant="plantView(rule.Target)" image-only compact />
                            <span>{{ plantName(rule.Target) }}</span>
                            <small>{{ plantName(rule.PlantA) }} + {{ plantName(rule.PlantB) }}</small>
                        </button>
                    </div>
                </section>
            </div>
        </section>
    </GardenTool>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, inject, nextTick, onMounted, ref, watch } from 'vue';
import GardenTool from '../GardenTool.vue';
import { CheckCircleOutlined, EyeOutlined, ReloadOutlined } from '@ant-design/icons-vue';
import { onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';

import { trackEvent } from '../analytics';
import decodingData from './decoding-plants.json';
import { analyzePuzzle, gemRewardForRounds, judgeAttempt, makeSuggestionPlan, suggestionConfidence } from './solver.mjs';
import { getPlantMap } from '../plantsAlmanac/formatPlants';

type FeedbackState = 'correct' | 'change' | 'half' | 'fault';
type ToolMode = 'assistant' | 'practice' | 'rules';
type RuleScope = 'current' | 'all';
type RecommendationMode = 'fast' | 'balanced' | 'low-rounds';
type LocaleKey = 'zh' | 'en' | 'es' | 'ru';

interface MergeRule {
    PlantA: string;
    PlantB: string;
    Target: string;
}

interface PlantView {
    codename: string;
    name: string;
    image: string | null;
}

interface RoundRecord {
    index: number;
    guesses: string[];
    feedback: FeedbackState[];
    usedOutcomeProbe?: boolean;
}

interface CompletionEstimate {
    expectedRemainingRounds: number;
    expectedTotalRounds: number;
    expectedFirstReward: number;
    approximate: boolean;
}

const messages = Object.fromEntries(
    Object.entries(import.meta.glob('./locales/*.json', { eager: true }))
        .map(([key, value]) => [key.match(/\/([a-zA-Z-]+)\.json$/)?.[1], (value as { default: any }).default])
        .filter(([locale]) => locale)
) as Record<LocaleKey, Record<string, any>>;

const i18nLanguage = inject('i18nLanguage', 'en') as string;
const localeKey = computed<LocaleKey>(() => (i18nLanguage in messages ? i18nLanguage : 'en') as LocaleKey);
const { t, locale } = useI18n({
    useScope: 'local',
    locale: localeKey.value,
    fallbackLocale: 'en',
    messages
});
locale.value = localeKey.value;

const plantMap = computed<Record<string, any>>(() => getPlantMap(localeKey.value));
const imageAliasMap: Record<string, string> = { cherribomb: 'cherry_bomb' };
const basePool = decodingData.BASES as string[];
const allRules = decodingData.MERGES as MergeRule[];
const feedbackStates: FeedbackState[] = ['change', 'fault', 'half', 'correct'];

const PlantToken = defineComponent({
    name: 'PlantToken',
    props: {
        plant: { type: Object as () => PlantView, required: true },
        compact: { type: Boolean, default: false },
        imageOnly: { type: Boolean, default: false }
    },
    setup(props) {
        return () => h('span', { class: ['plant-token', props.compact && 'compact', props.imageOnly && 'image-only'] }, [
            props.plant.image
                ? h('img', { src: props.plant.image, alt: '', loading: 'lazy', 'aria-hidden': 'true' })
                : h('span', { class: 'plant-fallback', 'aria-hidden': 'true' }, props.plant.codename.slice(0, 2).toUpperCase()),
            !props.imageOnly && h('span', { class: 'plant-token-text' }, [h('strong', props.plant.name)])
        ]);
    }
});

function plantView(codename: string): PlantView {
    const lowerCodename = codename.toLowerCase();
    const displayCodename = imageAliasMap[codename] || imageAliasMap[lowerCodename] || lowerCodename;
    const plant = plantMap.value[codename] || plantMap.value[lowerCodename] || plantMap.value[displayCodename];
    return {
        codename,
        name: plant?.name || plant?.enName || codename,
        image: `/assets/image/plants/plants_${displayCodename}_c.webp`
    };
}

const plantName = (codename: string) => plantView(codename).name;
const feedbackSymbol = (state: FeedbackState) => ({ correct: '✓', change: '↔', half: '◐', fault: '⊘' })[state];

const toolMode = ref<ToolMode>('assistant');
const ruleScope = ref<RuleScope>('current');
const recommendationMode = ref<RecommendationMode>('balanced');
const baseCount = ref(5);
const codeCount = ref(4);

function normalizeCount(value: number | string | null, defaultCount: number) {
    return Math.min(10, Math.max(3, Math.round(Number(value) || defaultCount)));
}

const activeBasePlants = computed(() => basePool.slice(0, baseCount.value));
const availableRules = computed(() => allRules.filter(rule => activeBasePlants.value.includes(rule.PlantA) && activeBasePlants.value.includes(rule.PlantB)));
const actualCodeCount = computed(() => Math.min(codeCount.value, availableRules.value.length));
const visibleRules = computed(() => ruleScope.value === 'current' ? availableRules.value : allRules);
const toolModeOptions = computed<Array<{ label: string; value: ToolMode }>>(() => [
    { label: t('assistantMode'), value: 'assistant' },
    { label: t('practiceMode'), value: 'practice' },
    { label: t('rulesMode'), value: 'rules' }
]);
const ruleScopeOptions = computed(() => [
    { label: t('currentRules'), value: 'current' },
    { label: t('allRules'), value: 'all' }
]);
const recommendationModeOptions = computed<Array<{ label: string; value: RecommendationMode }>>(() => [
    { label: t('strategy.fast'), value: 'fast' },
    { label: t('strategy.balanced'), value: 'balanced' },
    { label: t('strategy.lowRounds'), value: 'low-rounds' }
]);

const assistantHistory = ref<RoundRecord[]>([]);
const assistantGuesses = ref<string[]>([]);
const assistantFeedback = ref<Array<FeedbackState | null>>([]);
const assistantActiveSlot = ref(0);
const rulesByTarget = new Map(allRules.map(rule => [rule.Target, rule]));
const assistantGuessRules = computed(() => assistantGuesses.value.map(target => rulesByTarget.get(target)));
const assistantHistoryNewest = computed(() => assistantHistory.value.slice().reverse());
const assistantAnalysis = computed(() => analyzePuzzle(availableRules.value, actualCodeCount.value, assistantHistory.value));
const assistantContradiction = computed(() => assistantAnalysis.value.contradiction);
const assistantSolved = computed(() => assistantHistory.value.at(-1)?.feedback.every(state => state === 'correct') || false);
const assistantLocked = computed(() => {
    const locked = Array(actualCodeCount.value).fill(false);
    assistantHistory.value.forEach(round => round.feedback.forEach((state, index) => {
        if (state === 'correct') locked[index] = true;
    }));
    return locked;
});
const assistantOutcomeProbeUsed = computed(() => assistantHistory.value.some(round => round.usedOutcomeProbe));
const recommendationPlan = computed(() => makeSuggestionPlan(
    availableRules.value,
    assistantAnalysis.value,
    assistantLocked.value,
    {
        mode: recommendationMode.value,
        round: assistantHistory.value.length + 1,
        probeUsed: assistantOutcomeProbeUsed.value
    }
));
const recommendedGuesses = computed(() => recommendationPlan.value.guesses);
const assistantCompletionEstimate = ref<CompletionEstimate | null>(null);
const assistantConfidence = computed(() => suggestionConfidence(assistantAnalysis.value, assistantGuesses.value));
const assistantAverageConfidence = computed(() => {
    if (!assistantConfidence.value.length) return 0;
    const average = assistantConfidence.value.reduce((sum: number, value: number) => sum + value, 0) / assistantConfidence.value.length;
    return Math.round(average * 100);
});
const confidencePrefix = computed(() => assistantAnalysis.value.truncated ? '≈' : '');
const assistantRecommendationMatches = computed(() => (
    recommendedGuesses.value.length === assistantGuesses.value.length
    && recommendedGuesses.value.every((target: string, index: number) => target === assistantGuesses.value[index])
));
const currentRecommendationIsProbe = computed(() => recommendationPlan.value.probe && assistantRecommendationMatches.value);
const currentRecommendationProbeSlots = computed(() => (
    assistantRecommendationMatches.value ? recommendationPlan.value.probeSlots || [] : []
));
const assistantDisplayedEstimate = computed<CompletionEstimate | null>(() => {
    if (assistantContradiction.value) return null;
    if (assistantSolved.value) {
        const totalRounds = assistantHistory.value.length;
        return {
            expectedRemainingRounds: 0,
            expectedTotalRounds: totalRounds,
            expectedFirstReward: gemRewardForRounds(activeBasePlants.value.length, actualCodeCount.value, totalRounds),
            approximate: false
        };
    }
    return assistantRecommendationMatches.value ? assistantCompletionEstimate.value : null;
});
const assistantCanSubmit = computed(() => (
    assistantGuesses.value.length === actualCodeCount.value
    && assistantGuesses.value.every(Boolean)
    && assistantFeedback.value.length === actualCodeCount.value
    && assistantFeedback.value.every(Boolean)
));
const assistantStatusClass = computed(() => assistantContradiction.value ? 'danger' : assistantSolved.value ? 'success' : '');
const certainSlotCount = computed(() => assistantAnalysis.value.domains.filter((domain: string[]) => domain.length === 1).length);
const assistantStatusText = computed(() => assistantContradiction.value
    ? t('contradiction')
    : assistantSolved.value
        ? t('solvedTitle')
        : t('certainSlots', { count: certainSlotCount.value }));
const assistantSummaryTitle = computed(() => assistantSolved.value ? t('solvedTitle') : t('possibleSolutions'));
const assistantSummaryDetail = computed(() => {
    if (assistantSolved.value) return t('solvedDetail');
    const count = assistantAnalysis.value.sampleCount || 0;
    return assistantAnalysis.value.truncated ? t('sampledSolutions', { count }) : t('exactSolutions', { count });
});

function confidenceLabel(index: number) {
    return t('confidenceValue', {
        prefix: confidencePrefix.value,
        value: Math.round((assistantConfidence.value[index] || 0) * 100)
    });
}

function formatEstimateValue(value: number, approximate: boolean) {
    const formatted = new Intl.NumberFormat(localeKey.value, { maximumFractionDigits: 1 }).format(value);
    return `${approximate ? '≈' : ''}${formatted}`;
}

function applyRecommendation() {
    if (assistantContradiction.value) return;
    assistantGuesses.value = recommendedGuesses.value.slice();
    assistantFeedback.value = Array.from({ length: actualCodeCount.value }, (_, index) => assistantLocked.value[index] ? 'correct' : null);
    assistantActiveSlot.value = assistantLocked.value.findIndex(locked => !locked);
    if (assistantActiveSlot.value < 0) assistantActiveSlot.value = 0;
}

function resetAssistant() {
    assistantHistory.value = [];
    nextTick(applyRecommendation);
}

function undoAssistant() {
    assistantHistory.value.pop();
    nextTick(applyRecommendation);
}

function selectAssistantTarget(target: string) {
    if (assistantLocked.value[assistantActiveSlot.value]) return;
    assistantGuesses.value[assistantActiveSlot.value] = target;
    assistantFeedback.value[assistantActiveSlot.value] = null;
    const next = assistantGuesses.value.findIndex((guess, index) => !guess && !assistantLocked.value[index]);
    if (next >= 0) assistantActiveSlot.value = next;
}

function setAssistantFeedback(state: FeedbackState) {
    const slot = assistantActiveSlot.value;
    if (assistantLocked.value[slot]) return;
    assistantFeedback.value[slot] = state;
    const next = assistantFeedback.value.findIndex((feedback, index) => !feedback && !assistantLocked.value[index]);
    if (next >= 0) assistantActiveSlot.value = next;
}

function submitAssistantRound() {
    if (!assistantCanSubmit.value || assistantContradiction.value) return;
    const solved = assistantFeedback.value.every(state => state === 'correct');
    assistantHistory.value.push({
        index: assistantHistory.value.length + 1,
        guesses: assistantGuesses.value.slice(),
        feedback: assistantFeedback.value.slice() as FeedbackState[],
        usedOutcomeProbe: currentRecommendationIsProbe.value
    });
    if (solved) {
        trackEvent('tool_complete', {
            mode: 'assistant',
            round_count: assistantHistory.value.length,
            tool_name: 'plant_decoding'
        });
    } else {
        nextTick(applyRecommendation);
    }
}

let completionWorker: Worker | null = null;
let completionRequestId = 0;
let completionTimer: number | null = null;

function stopCompletionWorker() {
    completionWorker?.terminate();
    completionWorker = null;
}

function queueAssistantCompletionEstimate() {
    completionRequestId += 1;
    const requestId = completionRequestId;
    if (completionTimer !== null) window.clearTimeout(completionTimer);
    stopCompletionWorker();
    assistantCompletionEstimate.value = null;
    if (assistantContradiction.value || assistantSolved.value) return;

    completionTimer = window.setTimeout(() => {
        completionTimer = null;
        const worker = new Worker(new URL('./completion-estimator.worker.mjs', import.meta.url), { type: 'module' });
        completionWorker = worker;
        worker.addEventListener('message', event => {
            if (event.data.id === completionRequestId && event.data.estimate) {
                assistantCompletionEstimate.value = event.data.estimate;
            }
            worker.terminate();
            if (completionWorker === worker) completionWorker = null;
        });
        worker.addEventListener('error', () => {
            worker.terminate();
            if (completionWorker === worker) completionWorker = null;
        });
        worker.postMessage({
            id: requestId,
            rules: availableRules.value.map(rule => ({ ...rule })),
            slotCount: actualCodeCount.value,
            history: assistantHistory.value.map(round => ({
                guesses: round.guesses.slice(),
                feedback: round.feedback.slice()
            })),
            locked: assistantLocked.value.slice(),
            options: {
                baseCount: activeBasePlants.value.length,
                mode: recommendationMode.value,
                probeUsed: assistantOutcomeProbeUsed.value,
                analysisSampleLimit: 4096,
                maxAdditionalRounds: 10
            }
        });
    }, 50);
}

const secretRules = ref<MergeRule[]>([]);
const practiceGuesses = ref<Array<string | null>>([]);
const practiceFeedback = ref<Array<FeedbackState | null>>([]);
const practiceAttempts = ref<RoundRecord[]>([]);
const practiceLocked = ref<boolean[]>([]);
const selectedPlants = ref<string[]>([]);
const practiceActiveSlot = ref(0);
const practiceStep = ref(0);
const practiceSolved = ref(false);
const practiceReward = ref(0);
const revealAnswer = ref(false);
const currentMerge = computed(() => selectedPlants.value.length === 2 ? findMerge(selectedPlants.value[0], selectedPlants.value[1]) : null);
const practiceCanConfirm = computed(() => practiceGuesses.value.every(Boolean) && practiceGuesses.value.length > 0 && !practiceSolved.value);

const rounds = computed(() => toolMode.value === 'assistant' ? assistantHistoryNewest.value : practiceAttempts.value);
const slotRow = ref<HTMLElement | null>(null);
watch([slotRow, assistantActiveSlot, practiceActiveSlot, actualCodeCount], () => {
    const row = slotRow.value;
    const active = row?.querySelector<HTMLElement>('.decode-card.active');
    if (!row || !active) return;
    // Move just the seed tray. The page and feedback buttons must stay put.
    const bounds = row.getBoundingClientRect();
    const card = active.getBoundingClientRect();
    if (card.left < bounds.left || card.right > bounds.right) {
        row.scrollLeft += (card.left + card.right - bounds.left - bounds.right) / 2;
    }
}, { flush: 'post' });

function shuffleRules(rules: MergeRule[]) {
    return rules.map(rule => ({ rule, weight: Math.random() })).sort((a, b) => a.weight - b.weight).map(item => item.rule);
}

function findMerge(a: string, b: string) {
    return allRules.find(rule => (rule.PlantA === a && rule.PlantB === b) || (rule.PlantA === b && rule.PlantB === a)) || null;
}

function startPractice() {
    secretRules.value = shuffleRules(availableRules.value).slice(0, Math.min(codeCount.value, availableRules.value.length));
    practiceGuesses.value = Array(secretRules.value.length).fill(null);
    practiceFeedback.value = Array(secretRules.value.length).fill(null);
    practiceLocked.value = Array(secretRules.value.length).fill(false);
    practiceAttempts.value = [];
    selectedPlants.value = [];
    practiceActiveSlot.value = 0;
    practiceStep.value = 0;
    practiceSolved.value = false;
    practiceReward.value = 0;
    revealAnswer.value = false;
}

function clearSelection() {
    selectedPlants.value = [];
}

function clearPracticeSlot(index: number) {
    if (practiceSolved.value || practiceLocked.value[index]) return;
    practiceGuesses.value[index] = null;
    practiceFeedback.value[index] = null;
}

function pickBase(codename: string) {
    if (toolMode.value !== 'practice' || practiceSolved.value) return;
    if (selectedPlants.value.length >= 2) selectedPlants.value = [];
    selectedPlants.value.push(codename);
    if (selectedPlants.value.length < 2) return;
    const merge = currentMerge.value;
    if (merge && !practiceLocked.value[practiceActiveSlot.value]) {
        practiceGuesses.value[practiceActiveSlot.value] = merge.Target;
        practiceFeedback.value[practiceActiveSlot.value] = null;
        const next = practiceGuesses.value.findIndex((guess, index) => !guess && !practiceLocked.value[index]);
        if (next >= 0) practiceActiveSlot.value = next;
    }
}

function confirmPractice() {
    if (!practiceCanConfirm.value) return;
    const ruleMap = new Map(allRules.map(rule => [rule.Target, rule]));
    const judged = judgeAttempt(
        secretRules.value.map(rule => rule.Target),
        practiceGuesses.value as string[],
        ruleMap,
        practiceLocked.value
    );
    practiceStep.value += 1;
    practiceFeedback.value = judged.feedback;
    practiceLocked.value = judged.correct;
    practiceAttempts.value.unshift({
        index: practiceStep.value,
        guesses: (practiceGuesses.value as string[]).slice(),
        feedback: judged.feedback.slice()
    });
    practiceSolved.value = judged.feedback.every((state: FeedbackState) => state === 'correct');
    if (practiceSolved.value) {
        practiceReward.value = Math.round(secretRules.value.length * activeBasePlants.value.length * Math.exp(-Math.pow(practiceStep.value / 8, 2)));
        revealAnswer.value = true;
        trackEvent('tool_complete', {
            mode: 'practice',
            round_count: practiceStep.value,
            tool_name: 'plant_decoding'
        });
    } else {
        const next = practiceLocked.value.findIndex(locked => !locked);
        if (next >= 0) practiceActiveSlot.value = next;
    }
}

watch([baseCount, codeCount], () => {
    resetAssistant();
    startPractice();
});

watch(recommendationMode, () => nextTick(applyRecommendation));

watch(
    [availableRules, actualCodeCount, assistantHistory, recommendationMode],
    () => nextTick(queueAssistantCompletionEstimate),
    { deep: true }
);

onMounted(() => {
    resetAssistant();
    startPractice();
    nextTick(queueAssistantCompletionEstimate);
});

onBeforeUnmount(() => {
    if (completionTimer !== null) window.clearTimeout(completionTimer);
    stopCompletionWorker();
});
</script>

<style scoped>
:global(main#main-content:has(.decoding-shell) > .vp-page-title) { display: none; }
.decoding-shell {
    --width: min(1160px, 100vw - 2rem);
    --correct: #2c6c21;
    --change: #006d91;
    --half: #922698;
    --fault: #ae3126;
    width: var(--width);
    margin: 1rem 0 2rem calc((100% - var(--width)) / 2);
    border: 3px solid var(--wood-edge);
    border-radius: 12px;
    background: var(--page);
    box-shadow: 0 4px var(--wood-edge);
    overflow: clip;
}
[data-theme="dark"] .decoding-shell {
    --correct: #a1df7d;
    --change: #83dafd;
    --half: #ecabf1;
    --fault: #ff9c8c;
}
.decoding-shell, .decoding-shell * { box-sizing: border-box; min-width: 0; }
.decoding-shell h1, .decoding-shell h2 { margin: 0; padding: 0; border: 0; }
.decoding-shell h1.garden-label { font-size: clamp(1.5rem, 3vw, 2rem); color: #fff8dc; }
.decoding-shell h2, .merge-shelf .deck-label { font: 1.3rem/1.25 var(--game-font); color: var(--ink); }
button, summary { touch-action: manipulation; cursor: pointer; }
button { font: inherit; border: 0; color: inherit; background: transparent; overflow-wrap: anywhere; }
button:disabled { cursor: default; }
button:not(:disabled):active { box-shadow: inset 0 2px 4px #24150745; }
:is(button, summary):focus-visible { outline: 3px solid var(--leaf); outline-offset: 2px; }
.mode-switch, .strategy-switch { display: flex; gap: 3px; padding: 3px; border-radius: 9px; }
.mode-switch { background: var(--wood-edge); }
.mode-switch button, .strategy-switch button { flex: auto; padding: .5rem .85rem; min-height: 40px; font-size: .94rem; border-radius: 6px; }
.mode-switch button:not(:disabled):hover { background-color: #65432b; }
.mode-switch button[aria-pressed="true"]:not(:disabled), .strategy-switch .selected {
    color: white;
    background: #40783a;
    box-shadow: inset 0 -3px #254a21;
    font-weight: 650;
}
.control-band, .control-actions, .number-control, .deck-label, .panel-heading, .practice-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: .6rem;
}
.control-band { padding: .75rem 1.2rem; gap: .65rem 1.4rem; background: var(--paper); border-bottom: 1px solid var(--rule); }
.number-control { font-weight: 650; font-size: .94rem; }
.number-control :deep(.ant-input-number) { width: 5rem; }
.control-actions { margin-inline-start: auto; }
.control-actions :deep(.ant-btn), .practice-actions :deep(.ant-btn) { white-space: normal; height: auto; min-height: 40px; }
.decoder-layout { display: grid; grid-template-columns: minmax(0, 1fr) 18rem; }
.decode-stage, .status-rail, .merge-shelf, .history-chamber, .rules-layout { padding: 1rem 1.25rem; }
.deck-label, .panel-heading { min-height: 2.25rem; margin-bottom: .5rem; }
.live-status, .count-badge { color: var(--leaf); margin-inline-start: auto; font-size: .9rem; font-weight: 650; }
.danger, .status-hint { color: var(--fault); }
.status-hint { grid-column: 1 / -1; margin: 0; }
.text-button, .reveal-button { min-height: 36px; font-size: .9rem; font-weight: 600; color: var(--leaf); text-decoration: underline; }
.decode-slots, .record-slots {
    display: grid;
    grid-template-columns: repeat(var(--slot-count), minmax(7.5rem, 1fr));
    gap: .65rem;
    overflow-x: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--leaf) transparent;
}
.decode-slots { background: var(--paper); padding: .65rem; border-radius: 8px; border: 1px solid var(--rule); }
.decode-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: .35rem;
    min-height: 8rem;
    border: 2px solid transparent;
    padding: .75rem .35rem .5rem;
    border-radius: 7px;
    line-height: 1.2;
}
.decode-card:hover { background: var(--page); }
.decode-card.active { background: var(--page); border-color: var(--leaf); box-shadow: 0 3px var(--leaf); }
.decode-card.locked { background: var(--picked); }
.slot-number {
    align-self: flex-start;
    font: 700 .8rem system-ui;
    color: var(--muted);
    position: absolute;
    top: .3rem;
    left: .45rem;
}
.active .slot-number { color: var(--leaf); }
.slot-feedback, .slot-placeholder { font-size: .82rem; font-weight: 650; }
.slot-feedback { margin-top: auto; }
.confidence, .slot-placeholder { color: var(--muted); font-weight: 500; }
.guess-recipe, :deep(.plant-token) { display: inline-flex; align-items: center; justify-content: center; gap: .3rem; }
:deep(.plant-token img) { display: block; width: 3rem; height: 2.1rem; object-fit: contain; }
:deep(.plant-token-text) { overflow-wrap: anywhere; color: var(--ink); line-height: 1.2; font-size: .9rem; }
.decode-card :deep(.plant-token:not(.image-only)) { flex-direction: column; width: 100%; }
.decode-card :deep(.plant-token-text strong) { font: 1.06rem/1.2 var(--game-font); }
.decode-card :deep(.plant-token img) { width: min(74%, 6.3rem); height: 4.2rem; }
.guess-recipe :deep(.plant-token img) { width: 2rem; height: 1.5rem; }
.guess-recipe { color: var(--muted); }
.feedback-panel { display: grid; grid-template-columns: 1fr auto; gap: .5rem .9rem; align-items: center; margin-top: 1rem; }
.active-slot { grid-column: 1 / -1; font-size: .94rem; }
.feedback-buttons, .rules-feedback-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .45rem; }
.feedback-button {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: .35rem;
    padding: .5rem;
    border: 1px solid currentColor;
    border-radius: 7px;
    font-weight: 650;
    font-size: .94rem;
    min-height: 46px;
}
.feedback-button span, .feedback-legend b, .rules-feedback-strip b { font-size: 1.2rem; }
.feedback-button:not(:disabled):hover { background: color-mix(in srgb, currentColor 10%, transparent); }
.feedback-button:disabled, .merge-option:disabled, .base-card:disabled, .strategy-switch button:disabled:not(.selected) { opacity: .55; }
.state-correct { color: var(--correct); }
.state-change { color: var(--change); }
.state-half { color: var(--half); }
.state-fault { color: var(--fault); }
.primary-action { min-height: 46px; white-space: normal; height: auto; }
.status-rail { background: color-mix(in srgb, var(--paper) 60%, var(--page)); border-left: 1px solid var(--rule); }
.status-rail h2 { margin: .3rem 0 .75rem; }
.strategy-switch { background: var(--page); margin-bottom: 1rem; }
.strategy-switch button { padding: .4rem; font-size: .88rem; }
.strategy-switch button:not(:disabled):not(.selected):hover { background: var(--picked); }
.status-rail details { padding: 0; margin: 0; background: none; border: 0; border-top: 1px solid var(--rule); border-radius: 0; }
.status-rail summary { padding: .75rem 0; margin: 0; color: var(--ink); font-weight: 650; font-size: .91rem; }
.solver-confidence { display: flex; justify-content: space-between; gap: .75rem; padding: .3rem 0; font-size: .85rem; }
.domain-list { display: grid; grid-template-columns: repeat(5, 1fr); gap: .25rem; padding-block: .75rem; }
.domain-list span { display: grid; text-align: center; font-size: .82rem; }
.domain-list b { background: var(--page); }
.domain-list .certain { color: var(--leaf); font-weight: 700; }
.merge-shelf, .history-chamber { grid-column: 1 / -1; border-top: 1px solid var(--rule); }
.merge-grid, .base-list { display: grid; gap: .25rem .65rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); }
.merge-option, .base-card {
    display: grid;
    align-items: center;
    grid-template-columns: auto minmax(0, 1fr);
    gap: .15rem .6rem;
    text-align: left;
    min-height: 3.8rem;
    padding: .45rem;
    border-radius: 6px;
    font-size: .96rem;
    font-weight: 650;
}
.merge-option :deep(.plant-token) { grid-row: 1 / 3; }
.merge-option small { color: var(--muted); font: 400 .81rem/1.3 system-ui; }
.merge-option:not(:disabled):hover, .base-card:not(:disabled):hover { background: var(--paper); }
.merge-option.selected, .base-card.picked { background: var(--picked); box-shadow: inset 3px 0 var(--leaf); }
.base-list { grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.25rem), 1fr)); padding-block: .5rem; }
.status-rail .base-list :deep(.plant-token) { justify-content: start; }
.fusion-dock .deck-label { justify-content: space-between; margin: .5rem 0; }
.fusion-equation { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: center; gap: .3rem; }
.fusion-cell { display: grid; place-items: center; padding: .5rem; min-height: 4rem; font-size: .9rem; background: var(--paper); border-radius: 6px; text-align: center; }
.fusion-cell.ready { background: var(--picked); }
.answer-list, .feedback-legend { display: grid; gap: .7rem; margin: 0; padding: 0; }
.answer-list { width: 100%; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); }
.answer-list li, .feedback-legend > span { display: flex; align-items: center; gap: .6rem; }
.attempt-record { display: flex; align-items: center; gap: 1rem; margin-top: .65rem; }
.attempt-number { font-weight: 700; color: var(--muted); }
.record-slots { flex: 1; grid-template-columns: repeat(var(--slot-count), minmax(6rem, 1fr)); }
.record-card { display: flex; align-items: center; gap: .35rem; font-size: .85rem; overflow-wrap: anywhere; }
.record-feedback { display: block; }
.record-slots.dense .record-card { flex-direction: column; text-align: center; }
.rules-feedback-strip > span { display: flex; align-items: center; gap: .5rem; }
.rules-feedback-strip small { display: block; font-size: .84rem; color: var(--muted); line-height: 1.4; }
.rules-grid { display: grid; gap: 0 1.4rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr)); margin-top: 1rem; }
.rule-card { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: center; gap: .25rem; padding: .85rem 0; border-top: 1px solid var(--rule); }
.rule-plant { text-align: center; padding: .4rem .1rem; }
.rule-plant :deep(.plant-token) { flex-direction: column; }
.rule-result { background: var(--picked); border-radius: 6px; }
@media (max-width: 1020px) {
    .decoder-layout { grid-template-columns: minmax(0, 1fr); }
    .status-rail { border: 0; border-top: 1px solid var(--rule); }
    .feedback-legend, .rules-feedback-strip { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 760px) {
    .decoding-shell { --width: 100%; }
    .decoding-shell .garden-bar { gap: .45rem; padding: .5rem .65rem; }
    .garden-label img { width: 2.25rem; height: 2.25rem; }
    .mode-switch { width: 100%; }
    .mode-switch button, .strategy-switch button, .control-actions :deep(.ant-btn) { min-height: 44px; }
    .mode-switch button { flex: 1; padding-inline: .2rem; font-size: .88rem; }
    .control-band { display: grid; gap: .5rem; grid-template-columns: 1fr 1fr; padding: .65rem; }
    .number-control { display: grid; gap: .25rem; align-content: end; }
    .number-control :deep(.ant-input-number) { width: 100%; }
    .control-actions { grid-column: 1 / -1; width: 100%; gap: .4rem; }
    .control-actions :deep(.ant-btn) { flex: 1; padding-inline: .25rem; }
    .decode-stage, .status-rail, .merge-shelf, .history-chamber, .rules-layout { padding: .7rem; }
    .decode-slots { gap: .35rem; padding: .45rem; grid-template-columns: repeat(var(--slot-count), minmax(6.5rem, 1fr)); }
    .decode-card { padding: 1.1rem .1rem .4rem; }
    .slot-number { top: .1rem; left: .3rem; }
    .decode-card :deep(.plant-token img) { height: 3.25rem; }
    .guess-recipe :deep(.plant-token img) { height: 1.5rem; }
    .feedback-panel { grid-template-columns: 1fr; margin-top: .6rem; }
    .feedback-buttons { grid-template-columns: repeat(2, 1fr); }
    .feedback-button { padding: .35rem; }
    .merge-grid, .base-list { grid-template-columns: 1fr 1fr; gap: .4rem; }
    .merge-option, .base-card { display: flex; flex-direction: column; justify-content: center; text-align: center; }
    .merge-option small { font-size: .78rem; }
    .fusion-cell :deep(.plant-token), .record-card { flex-direction: column; text-align: center; }
    .practice-actions > * { flex: 1 1 40%; }
    .practice-actions .answer-list { flex-basis: 100%; }
}
</style>
