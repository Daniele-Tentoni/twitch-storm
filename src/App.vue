<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useStorage, useTimeoutFn } from '@vueuse/core';
import { RotateCcw, Settings, Trash2, Undo2 } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from './i18n';
const C = ['W', 'U', 'B', 'R', 'G'] as const;
const MOXFIELD_DECK_URL = 'https://moxfield.com/decks/p36RvXctSEqtQpLgEDwbBQ';
type Color = (typeof C)[number];
type AuraType = 'wild' | 'sprawl' | 'fertile' | 'overgrowth' | 'market';
type Pool = Record<Color, number>;
type Aura = { type: AuraType; colors: Color[] };
type Game = {
  base: Color;
  auras: Aura[];
  pool: Pool;
  history: Pool[];
  landTapped: boolean;
  landHistory: boolean[];
  tab: 'mana' | 'mill' | 'logs' | 'settings';
  cards: number | string;
  finisher: number;
};
type AuraDefinition = { name: string; slots: number; fixed?: Color; locked?: boolean };
const LOG_EVENTS = [
  'started',
  'cards',
  'finisher',
  'addAura',
  'removeAura',
  'base',
  'auraColor',
  'tap',
  'addMana',
  'removeMana',
  'pay',
  'undo',
  'clearPool',
  'newGame',
] as const;
type LogEvent = (typeof LOG_EVENTS)[number];
type LogTranslation = {
  event: LogEvent;
  params: Record<string, string | number>;
  snapshot: { base: string; auras: string; pool: string };
};
type LogEntry = { time: string; message: string; state: string; translation?: LogTranslation };
const { t, locale } = useI18n({ useScope: 'global' });
const SETTINGS_KEY = 'twitch-storm-settings';
const GITHUB_REPOSITORY_URL = 'https://github.com/daniele-tentoni/twitch-storm';
const HELP_URL = `${GITHUB_REPOSITORY_URL}/blob/main/HELP.md`;
const GITHUB_ISSUES_URL = `${GITHUB_REPOSITORY_URL}/issues/new`;
const settingsError = ref<'readError' | 'writeError' | ''>('');
const copyLinkStatus = ref<'copied' | 'copyError' | ''>('');
let settingsReady = false;
let settingsWriteAttempted = false;
// useStorage returns an unbound ref when browser storage is unavailable.
let settingsStorageBound = false;
const settings = useStorage(
  SETTINGS_KEY,
  { locale: isLocale(locale.value) ? locale.value : 'en' },
  undefined,
  {
    writeDefaults: false,
    listenToStorageChanges: false,
    flush: 'sync',
    serializer: {
      read: (raw) => {
        const saved: unknown = JSON.parse(raw);
        if (
          typeof saved !== 'object' ||
          saved === null ||
          !('locale' in saved) ||
          !isLocale(saved.locale)
        )
          throw new Error('Invalid settings');
        return { locale: saved.locale };
      },
      write: (value) => {
        settingsStorageBound = true;
        if (settingsReady) settingsWriteAttempted = true;
        return JSON.stringify(value);
      },
    },
    onError: () => (settingsError.value = settingsReady ? 'writeError' : 'readError'),
  },
);
settingsReady = true;
if (!settingsStorageBound && !settingsError.value) settingsError.value = 'readError';
locale.value = settings.value.locale;
watch(locale, (language) => (document.documentElement.lang = language), { immediate: true });
const setLanguage = (event: Event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement) || !isLocale(target.value)) {
    settingsError.value = 'readError';
    return;
  }
  locale.value = target.value;
  settingsError.value = '';
  settingsWriteAttempted = false;
  settings.value = { locale: target.value };
  if (!settingsWriteAttempted && !settingsError.value) settingsError.value = 'writeError';
};
const copyLink = async () => {
  copyLinkStatus.value = '';
  try {
    if (!navigator.clipboard) throw new Error('Clipboard API unavailable');
    await navigator.clipboard.writeText(window.location.href);
    copyLinkStatus.value = 'copied';
  } catch {
    copyLinkStatus.value = 'copyError';
  }
};
const AURAS: Record<AuraType, AuraDefinition> = {
  wild: { name: 'Wild Growth', slots: 1, fixed: 'G' },
  fertile: { name: 'Fertile Ground', slots: 1 },
  sprawl: { name: 'Utopia Sprawl', slots: 1, locked: true },
  overgrowth: { name: 'Overgrowth', slots: 2, fixed: 'G' },
  market: { name: 'Market Festival', slots: 2 },
};
const AURA_CHOICES = ['wild', 'fertile', 'sprawl', 'overgrowth'] as const;
const UNTAP: [string, number][] = [
  ['Make It So', 3],
  ['Vizier', 1],
  ['Sojourners', 2],
  ['Twitch', 2],
];
const empty = (): Pool => ({ W: 0, U: 0, B: 0, R: 0, G: 0 });
const fresh = (): Game => ({
  base: 'G',
  auras: [],
  pool: empty(),
  history: [],
  landTapped: false,
  landHistory: [],
  tab: 'mana',
  cards: 40,
  finisher: 0,
});
const gameError = ref<'gameRead' | 'gameWrite' | ''>('');
let gameReady = false;
let gameReadable = true;
let gameStorageBound = false;
const game = useStorage<Game>('twitch-storm', fresh(), undefined, {
  writeDefaults: false,
  listenToStorageChanges: false,
  eventFilter: (invoke) => {
    if (gameReadable) invoke();
  },
  serializer: {
    read: (raw) => {
      const saved: unknown = JSON.parse(raw);
      if (saved !== null && (typeof saved !== 'object' || Array.isArray(saved)))
        throw new Error('Invalid game');
      const restored = { ...fresh(), ...saved };
      if (
        !Array.isArray(restored.landHistory) ||
        restored.landHistory.length !== restored.history.length ||
        !restored.landHistory.every((tapped) => typeof tapped === 'boolean')
      )
        restored.landHistory = Array(restored.history.length).fill(false);
      return restored;
    },
    write: (value) => {
      gameStorageBound = true;
      if (gameReady) gameError.value = '';
      return JSON.stringify(value);
    },
  },
  onError: () => {
    if (!gameReady) {
      gameReadable = false;
      gameError.value = 'gameRead';
    } else {
      gameError.value = 'gameWrite';
    }
  },
});
gameReady = true;
if (!gameStorageBound) {
  gameReadable = false;
  gameError.value = 'gameRead';
}
const s = game.value;
const LOG_KEY = 'twitch-storm-log';
const logError = ref<'logRead' | 'logWrite' | 'logDelete' | ''>('');
let logReadable = true;
let logReady = false;
let skipLogWrite = false;
let logStorageBound = false;
const compactLogState = (state: string) => {
  for (const aura of Object.values(AURAS)) {
    if (aura.fixed) {
      const colors = Array(aura.slots).fill(aura.fixed).join(', ');
      state = state.replaceAll(`${aura.name} (${colors})`, aura.name);
    }
  }
  return state
    .replace(/; carte avversario: .*; pescata: .*\.$/, '.')
    .replace(/; riserva: ([^;.]+)/, (_match: string, pool: string) => {
      const colors = pool.split(' ').filter((item) => !/^[WUBRG]:0$/.test(item));
      return `; riserva: ${colors.join(' ') || 'vuota'}`;
    });
};
const isLogEntry = (entry: unknown): entry is LogEntry =>
  typeof entry === 'object' &&
  entry !== null &&
  'time' in entry &&
  typeof entry.time === 'string' &&
  !Number.isNaN(Date.parse(entry.time)) &&
  'message' in entry &&
  typeof entry.message === 'string' &&
  'state' in entry &&
  typeof entry.state === 'string';
const logs = useStorage<LogEntry[]>(LOG_KEY, [], undefined, {
  writeDefaults: false,
  listenToStorageChanges: false,
  flush: 'sync',
  eventFilter: (invoke) => {
    if (logReadable && !skipLogWrite) invoke();
  },
  serializer: {
    read: (raw) => {
      const stored: unknown = JSON.parse(raw);
      if (!Array.isArray(stored) || !stored.every(isLogEntry)) throw new Error('Invalid log');
      return stored.map((entry) => ({ ...entry, state: compactLogState(entry.state) }));
    },
    write: (value) => {
      logStorageBound = true;
      return JSON.stringify(value);
    },
  },
  onError: () => {
    if (!logReady) {
      logReadable = false;
      logError.value = 'logRead';
    } else {
      logError.value = 'logWrite';
    }
  },
});
logReady = true;
if (!logStorageBound) {
  logReadable = false;
  logError.value = 'logRead';
}
const produced = computed(() => [s.base, ...s.auras.flatMap((a) => a.colors)]);
const total = computed(() => C.reduce((n, c) => n + s.pool[c], 0));
const millable = computed(() =>
  s.pool.U < 1
    ? 0
    : 4 * (1 + Math.min(Math.floor((total.value - 1) / 4), Math.floor((s.pool.U - 1) / 2))),
);
const poolText = (pool: Pool) =>
  C.filter((c) => pool[c] !== 0)
    .map((c) => `${c}:${pool[c]}`)
    .join(' ');
const finisherName = (index: number) => (index === 1 ? t('finish.flashback') : FIN[index].name);
const isLogTranslation = (value: unknown): value is LogTranslation => {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('event' in value) ||
    !LOG_EVENTS.some((event) => event === value.event) ||
    !('params' in value) ||
    typeof value.params !== 'object' ||
    value.params === null ||
    !Object.values(value.params).every(
      (param) => typeof param === 'string' || typeof param === 'number',
    ) ||
    !('snapshot' in value) ||
    typeof value.snapshot !== 'object' ||
    value.snapshot === null
  )
    return false;
  const snapshot = value.snapshot;
  return (
    'base' in snapshot &&
    typeof snapshot.base === 'string' &&
    'auras' in snapshot &&
    typeof snapshot.auras === 'string' &&
    'pool' in snapshot &&
    typeof snapshot.pool === 'string' &&
    (value.event !== 'finisher' ||
      ('index' in value.params &&
        typeof value.params.index === 'number' &&
        Number.isInteger(value.params.index) &&
        value.params.index >= 0 &&
        value.params.index < FIN.length))
  );
};
const logMessage = (data: LogTranslation) => {
  const params = { ...data.params };
  if (
    (data.event === 'addMana' || data.event === 'removeMana') &&
    C.some((c) => c === params.color)
  )
    params.color = t(`colors.${params.color}`);
  if (data.event === 'finisher' && typeof params.index === 'number')
    params.name = finisherName(params.index);
  return t(`logs.${data.event}`, params);
};
const logState = (data: LogTranslation) =>
  t('logs.state', {
    base: data.snapshot.base,
    auras: data.snapshot.auras || t('logs.noAuras'),
    pool: data.snapshot.pool || t('logs.emptyPool'),
  });
const logEvent = (event: LogEvent, params: Record<string, string | number> = {}) => {
  const auras = s.auras
    .map((a) => {
      const definition = AURAS[a.type];
      return definition.fixed ? definition.name : `${definition.name} (${a.colors.join(', ')})`;
    })
    .join('; ');
  const translation: LogTranslation = {
    event,
    params,
    snapshot: { base: s.base, auras, pool: poolText(s.pool) },
  };
  if (logReadable) logError.value = '';
  logs.value.push({
    time: new Date().toISOString(),
    message: logMessage(translation),
    state: logState(translation),
    translation,
  });
};
const ensureLogStarted = () => {
  if (!logs.value.length) logEvent('started');
};
const clearLogs = () => {
  if (!window.confirm(t('logs.confirm'))) return;
  try {
    localStorage.removeItem(LOG_KEY);
    // Clear the ref without recreating the deleted storage key.
    skipLogWrite = true;
    logs.value = [];
    skipLogWrite = false;
    logReadable = logStorageBound;
    logError.value = logStorageBound ? '' : 'logWrite';
  } catch {
    logError.value = 'logDelete';
  }
};
const logCards = () => {
  ensureLogStarted();
  logEvent('cards', { cards: s.cards });
};
const logFinisher = () => {
  ensureLogStarted();
  logEvent('finisher', { index: s.finisher });
};
const remember = () => {
  ensureLogStarted();
  s.history.push({ ...s.pool });
  s.landHistory.push(s.landTapped);
  if (s.history.length > 50) {
    s.history.shift();
    s.landHistory.shift();
  }
};
const add = (type: AuraType) => {
  ensureLogStarted();
  const a = AURAS[type];
  s.auras.push({ type, colors: Array(a.slots).fill(a.fixed || 'U') });
  logEvent('addAura', { name: a.name });
};
const removeAura = (index: number) => {
  ensureLogStarted();
  const aura = s.auras[index];
  s.auras.splice(index, 1);
  logEvent('removeAura', { name: AURAS[aura.type].name, index: index + 1 });
};
const setBase = (color: Color) => {
  if (s.base === color) return;
  ensureLogStarted();
  const previous = s.base;
  s.base = color;
  logEvent('base', { previous, color });
};
const setAuraColor = (aura: Aura, index: number, slot: number, color: Color) => {
  const previous = aura.colors[slot];
  if (previous === color) return;
  ensureLogStarted();
  aura.colors[slot] = color;
  logEvent('auraColor', {
    name: AURAS[aura.type].name,
    index: index + 1,
    slot: slot + 1,
    previous,
    color,
  });
};
const tap = () => {
  if (s.landTapped) return;
  remember();
  s.landTapped = true;
  produced.value.forEach((c) => s.pool[c]++);
  logEvent('tap', { produced: produced.value.join(' ') });
  navigator.vibrate?.(30);
};
const change = (c: Color, d: number) => {
  if (s.pool[c] + d < 0) return;
  remember();
  s.pool[c] += d;
  logEvent(d > 0 ? 'addMana' : 'removeMana', { color: c });
};
const canPay = (generic: number) => s.pool.U >= 1 && total.value >= generic + 1;
const pay = (generic: number, name: string) => {
  remember();
  const cost = generic;
  s.pool.U--;
  for (const c of ['G', 'R', 'B', 'W', 'U'] as const) {
    const n = Math.min(generic, s.pool[c]);
    s.pool[c] -= n;
    generic -= n;
  }
  s.landTapped = false;
  logEvent('pay', { name, cost });
};
const undo = () => {
  const p = s.history.pop();
  if (p) {
    ensureLogStarted();
    s.pool = p;
    s.landTapped = s.landHistory.pop() ?? false;
    logEvent('undo');
  }
};
const clear = () => {
  remember();
  s.pool = empty();
  logEvent('clearPool');
};
const newGame = () => {
  ensureLogStarted();
  gameReadable = gameStorageBound;
  gameError.value = gameStorageBound ? '' : 'gameRead';
  Object.assign(s, fresh());
  logEvent('newGame');
};
const armed = ref(false);
const { start: startResetTimeout } = useTimeoutFn(() => (armed.value = false), 3000, {
  immediate: false,
});
const askReset = () => {
  if (armed.value) newGame();
  armed.value = !armed.value;
  startResetTimeout();
};

const FIN: { name: string; cost: number }[] = [
  { name: 'Deep Analysis', cost: 4 },
  { name: 'Deep Analysis', cost: 2 },
  { name: 'Make It So', cost: 4 },
];
const calc = computed(() => {
  const cards = Math.max(0, Math.floor(Number(s.cards) || 0));
  const copies = Math.ceil(Math.max(0, cards - 1) / 4);
  const fin = FIN[s.finisher];
  const mill = copies ? 1 + 4 * (copies - 1) : 0;
  const blue = (copies ? 1 + 2 * (copies - 1) : 0) + 1;
  const need = mill + fin.cost;
  return {
    copies,
    fin,
    mill,
    blue,
    need,
    taps: Math.ceil(need / produced.value.length),
    missing: Math.max(0, need - total.value),
    missingU: Math.max(0, blue - s.pool.U),
  };
});
</script>

<template>
  <p v-if="gameError" class="log-error" role="alert">{{ t(`errors.${gameError}`) }}</p>
  <p v-if="logError" class="log-error" role="alert">{{ t(`errors.${logError}`) }}</p>
  <p v-if="settingsError" class="log-error" role="alert">{{ t(`settings.${settingsError}`) }}</p>
  <main v-if="s.tab === 'mana'">
    <section class="pool">
      <div class="pool-header">
        <p class="millable" aria-live="polite">{{ millable }} mill</p>
        <div class="pool-actions">
          <button
            :aria-label="t('mana.undo')"
            :title="t('mana.undo')"
            :disabled="!s.history.length"
            @click="undo"
          >
            <Undo2 :size="22" aria-hidden="true" />
          </button>
          <button :aria-label="t('mana.clear')" :title="t('mana.clear')" @click="clear">
            <Trash2 :size="22" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div class="colors">
        <div v-for="c in C" :key="c" :class="['mana', c]">
          <button :aria-label="t('mana.add', { color: t(`colors.${c}`) })" @click="change(c, 1)">
            <small>{{ c }}</small><b>{{ s.pool[c] }}</b>
          </button>
          <button
            :aria-label="t('mana.remove', { color: t(`colors.${c}`) })"
            @click="change(c, -1)"
          >
            −
          </button>
        </div>
      </div>
    </section>

    <div class="land-base">
      <span>{{ t('mana.land') }}</span>
      <span role="group" :aria-label="t('mana.landColor')">
        <button
          v-for="c in C"
          :key="c"
          :class="['pick', c, { on: s.base === c }]"
          :aria-label="t('mana.landChoice', { color: t(`colors.${c}`) })"
          :aria-pressed="s.base === c"
          @click="setBase(c)"
        >
          {{ c }}
        </button>
      </span>
    </div>

    <button
      class="tap"
      :class="{ tapped: s.landTapped }"
      :aria-pressed="s.landTapped"
      :disabled="s.landTapped"
      @click="tap"
    >
      {{ t(s.landTapped ? 'mana.tapped' : 'mana.tap') }}
      <span
        ><i v-for="(c, i) in produced" :key="i" :class="['pip', c]">{{ c }}</i></span
      >
    </button>

    <h2>{{ t('mana.untap') }}</h2>
    <div class="row untap">
      <button v-for="[n, g] in UNTAP" :key="n" :disabled="!canPay(g)" @click="pay(g, n)">
        {{ n }}<br /><small>{{ g }} + U</small>
      </button>
    </div>

    <h2>{{ t('mana.enchantments') }}</h2>
    <div class="row wrap">
      <button v-for="k in AURA_CHOICES" :key="k" @click="add(k)">+ {{ AURAS[k].name }}</button>
    </div>
    <div v-for="(a, i) in s.auras" :key="i" class="aura">
      <div class="aura-name">
        <button
          class="ghost remove-aura"
          :aria-label="t('mana.removeAura', { name: AURAS[a.type].name, index: i + 1 })"
          :title="t('mana.removeAuraTitle', { name: AURAS[a.type].name })"
          @click="removeAura(i)"
        >
          <Trash2 :size="20" aria-hidden="true" />
        </button>
        <span>{{ AURAS[a.type].name }}</span>
      </div>
      <template v-if="!AURAS[a.type].fixed">
        <span v-for="(col, j) in a.colors" :key="j" class="slot">
          <button
            v-for="c in C"
            :key="c"
            :class="['pick', c, { on: col === c }]"
            @click="setAuraColor(a, i, j, c)"
          >
            {{ c }}
          </button>
        </span>
        <small v-if="AURAS[a.type].locked">{{ t('mana.sprawlNote') }}</small>
      </template>
    </div>
  </main>

  <main v-else-if="s.tab === 'mill'">
    <label
      >{{ t('finish.cards') }}
      <input
        v-model="s.cards"
        type="number"
        inputmode="numeric"
        min="0"
        @focus="ensureLogStarted"
        @change="logCards"
      />
    </label>
    <label
      >{{ t('finish.draw') }}
      <select v-model="s.finisher" @focus="ensureLogStarted" @change="logFinisher">
        <option v-for="(f, i) in FIN" :key="i" :value="i">{{ finisherName(i) }}</option>
      </select>
    </label>
    <section class="pool result">
      <p class="total">
        <b>{{ calc.need }}</b> {{ t('finish.total') }}
      </p>
      <p>{{ t('finish.atLeast') }} <i class="pip U">U</i> × {{ calc.blue }}</p>
      <p v-if="calc.copies">
        {{ t('finish.replicate', { mana: calc.mill, copies: calc.copies - 1 }) }}
      </p>
      <p v-else>{{ t('finish.noMill') }}</p>
      <p>{{ t('finish.spell', { name: finisherName(s.finisher), cost: calc.fin.cost }) }}</p>
      <p v-if="s.finisher === 2">{{ t('finish.note') }}</p>
      <p>{{ t('finish.taps', { taps: calc.taps }) }}</p>
      <p class="status">
        {{
          calc.missing || calc.missingU
            ? t('finish.missing', { mana: calc.missing, blue: calc.missingU })
            : t('finish.ready')
        }}
      </p>
    </section>
    <small>{{ t('finish.explanation') }}</small>
    <p class="decklist-link">
      {{ t('finish.decklistNote') }}
      <a :href="MOXFIELD_DECK_URL" target="_blank" rel="noopener noreferrer">
        {{ MOXFIELD_DECK_URL }}
      </a>
    </p>
  </main>

  <main v-else-if="s.tab === 'logs'">
    <div class="log-header">
      <h2>{{ t('logs.title') }}</h2>
      <button class="log-clear" @click="clearLogs">
        <Trash2 :size="20" aria-hidden="true" />
        {{ t('logs.clear') }}
      </button>
    </div>
    <p v-if="!logs.length" class="log-empty">{{ t('logs.empty') }}</p>
    <ol v-else class="log-list">
      <li v-for="(entry, i) in [...logs].reverse()" :key="logs.length - i">
        <time :datetime="entry.time">{{
          new Date(entry.time).toLocaleString(locale === 'it' ? 'it-IT' : 'en-US')
        }}</time>
        <p>
          {{ isLogTranslation(entry.translation) ? logMessage(entry.translation) : entry.message }}
        </p>
        <small>{{
          isLogTranslation(entry.translation) ? logState(entry.translation) : entry.state
        }}</small>
      </li>
    </ol>
  </main>

  <main v-else>
    <h2>{{ t('settings.title') }}</h2>
    <label>
      {{ t('settings.language') }}
      <select :value="locale" @change="setLanguage">
        <option value="en">{{ t('settings.english') }}</option>
        <option value="it">{{ t('settings.italian') }}</option>
      </select>
    </label>
    <a class="help-link" :href="HELP_URL" target="_blank" rel="noopener noreferrer">
      {{ t('settings.help') }}
    </a>
    <div class="settings-info">
      <section>
        <h3>{{ t('settings.aboutSiteTitle') }}</h3>
        <p>{{ t('settings.aboutSite') }}</p>
      </section>
      <section>
        <h3>{{ t('settings.aboutMeTitle') }}</h3>
        <p>{{ t('settings.aboutMe') }}</p>
      </section>
      <section>
        <h3>{{ t('settings.githubTitle') }}</h3>
        <p>
          <a :href="GITHUB_REPOSITORY_URL" target="_blank" rel="noopener noreferrer">
            {{ t('settings.githubRepository') }}
          </a>
        </p>
        <p>
          {{ t('settings.issueSupportIntro') }}
          <a :href="GITHUB_ISSUES_URL" target="_blank" rel="noopener noreferrer">
            {{ t('settings.issueSupportLink') }}</a>.
        </p>
      </section>
      <section>
        <h3>{{ t('settings.supportTitle') }}</h3>
        <p>{{ t('settings.supportMessage') }}</p>
        <button :aria-label="t('settings.copyLink')" @click="copyLink">
          {{ t('settings.copyLink') }}
        </button>
        <p v-if="copyLinkStatus === 'copied'" role="status">
          {{ t(`settings.${copyLinkStatus}`) }}
        </p>
        <p v-else-if="copyLinkStatus" class="log-error" role="alert">
          {{ t(`settings.${copyLinkStatus}`) }}
        </p>
      </section>
    </div>
  </main>

  <footer v-if="s.tab === 'mana'">
    <button class="ghost" @click="askReset">
      <RotateCcw :size="20" aria-hidden="true" />
      {{ armed ? t('confirmGame') : t('newGame') }}
    </button>
  </footer>

  <nav>
    <button :class="{ on: s.tab === 'mana' }" @click="s.tab = 'mana'">Mana</button>
    <button :class="{ on: s.tab === 'mill' }" @click="s.tab = 'mill'">
      {{ t('finish.title') }}
    </button>
    <button :class="{ on: s.tab === 'logs' }" @click="s.tab = 'logs'">{{ t('logs.tab') }}</button>
    <button
      :class="{ on: s.tab === 'settings' }"
      :aria-label="t('settings.title')"
      :title="t('settings.title')"
      @click="s.tab = 'settings'"
    >
      <Settings :size="20" aria-hidden="true" />
    </button>
  </nav>
</template>

<style>
:root {
  --bg: #000;
  --panel: #181818;
  --ink: #f4f1ff;
  color-scheme: dark;
}
* {
  box-sizing: border-box;
  margin: 0;
}
body {
  background: var(--bg);
  color: var(--ink);
  font:
    16px system-ui,
    sans-serif;
}
#app {
  max-width: 480px;
  margin: auto;
  padding: calc(env(safe-area-inset-top) + 12px) 12px calc(env(safe-area-inset-bottom) + 90px);
}
.row,
.aura {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}
footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
footer button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
h2 {
  font-size: 1rem;
  margin: 20px 0 8px;
}
.settings-info {
  display: grid;
  gap: 16px;
  margin-top: 20px;
}
.settings-info section {
  display: grid;
  gap: 8px;
}
.settings-info h3 {
  font-size: 0.95rem;
}
.settings-info p {
  line-height: 1.45;
}
.help-link {
  display: inline-block;
  margin-top: 12px;
  color: var(--ink);
}
.log-clear {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.log-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 20px 0 8px;
}
.log-header h2 {
  min-width: 0;
  margin: 0;
  font-size: 0.9rem;
  white-space: nowrap;
}
.log-header .log-clear {
  flex: 0 0 auto;
  min-height: 40px;
  padding: 8px;
  gap: 6px;
  font-size: 0.875rem;
  white-space: nowrap;
}
.decklist-link {
  margin: 12px 0;
  overflow-wrap: anywhere;
}
button,
input,
select {
  font: inherit;
  color: inherit;
  background: var(--panel);
  border: 0;
  border-radius: 10px;
  padding: 10px;
  min-height: 44px;
  touch-action: manipulation;
}
button:disabled {
  opacity: 0.35;
}
:focus-visible {
  outline: 3px solid #fff;
}
.ghost {
  background: none;
  text-decoration: underline;
}
.row > * {
  flex: 1;
}
.wrap {
  flex-wrap: wrap;
}
.wrap > * {
  flex-basis: 45%;
}
.total {
  text-align: center;
  margin: 12px 0;
}
.total b {
  font-size: 3rem;
  display: block;
}
.millable {
  min-width: 0;
  font-size: 1.2rem;
  font-weight: 700;
}
.pool-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.pool-header .millable {
  flex: 1;
  text-align: left;
}
.colors {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  margin-bottom: 8px;
}
.mana {
  display: grid;
  gap: 4px;
}
.mana button {
  background: var(--c);
  color: var(--ink);
}
.mana b {
  display: block;
  font-size: 2rem;
}
.pool-actions button {
  display: flex;
  flex: 0 0 50px;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 50px;
  padding: 10px;
  border: 2px solid #8fbb93;
}
.pool-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 8px;
}
.W {
  --c: #514934;
}
.U {
  --c: #17495e;
}
.B {
  --c: #49304c;
}
.R {
  --c: #702e29;
}
.G {
  --c: #1b5131;
}
.land-base {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
}
.tap {
  width: 100%;
  margin-top: 8px;
  padding: 12px;
  font-size: 1.25rem;
  font-weight: 800;
  background: var(--panel);
  color: var(--ink);
  box-shadow: inset 0 0 0 2px var(--ink);
  transition:
    opacity 150ms ease,
    box-shadow 150ms ease;
}
.tap.tapped {
  opacity: 0.6;
  box-shadow: inset 0 0 0 3px #8fbb93;
}
.tap span {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  margin-top: 4px;
}
.untap {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.untap button {
  padding: 8px 2px;
  font-size: 0.8rem;
}
.pip {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--c);
  color: var(--ink);
  font: 700 0.85rem system-ui;
}
.aura {
  flex-wrap: wrap;
  padding: 10px 0;
  border-bottom: 1px solid #303030;
}
.aura-name {
  display: inline-flex;
  align-items: center;
}
.remove-aura {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  min-width: 44px;
}
.pick {
  background: var(--c);
  color: var(--ink);
  width: 44px;
  margin: 2px;
  opacity: 0.7;
}
.pick.on {
  opacity: 1;
  font-weight: 900;
  box-shadow: inset 0 0 0 3px var(--ink);
}
label {
  display: grid;
  gap: 6px;
  margin-top: 16px;
}
input {
  font-size: 2rem;
  width: 100%;
}
.result {
  margin: 16px 0;
}
.result p {
  margin: 8px 0;
  text-align: center;
}
.status {
  font-weight: 800;
}
.log-error {
  color: #fff;
  background: #702e29;
  padding: 10px;
  margin-bottom: 8px;
}
.log-empty {
  margin-top: 16px;
}
.log-list {
  list-style: none;
  padding: 0;
  margin-top: 16px;
}
.log-list li {
  border-bottom: 1px solid var(--panel);
  padding: 10px 0;
}
.log-list time,
.log-list small {
  color: #c8c8c8;
}
nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  gap: 8px;
  padding: 10px 12px calc(env(safe-area-inset-bottom) + 10px);
  background: var(--bg);
}
nav button {
  flex: 1;
}
nav .on {
  background: var(--panel);
  color: var(--ink);
  box-shadow: inset 0 0 0 2px var(--ink);
  font-weight: 800;
}
</style>
