<script setup lang="ts">
import { reactive, computed, ref, watch } from 'vue';
import { Undo2, Trash2 } from '@lucide/vue';
const C = ['W', 'U', 'B', 'R', 'G'] as const;
type Color = (typeof C)[number];
type AuraType = 'wild' | 'sprawl' | 'fertile' | 'overgrowth' | 'market';
type Pool = Record<Color, number>;
type Aura = { type: AuraType; colors: Color[] };
type Game = {
  base: Color;
  auras: Aura[];
  pool: Pool;
  history: Pool[];
  tab: 'mana' | 'mill' | 'logs';
  cards: number | string;
  finisher: number;
};
type AuraDefinition = { name: string; slots: number; fixed?: Color; locked?: boolean };
type LogEntry = { time: string; message: string; state: string };
const NAME: Record<Color, string> = { W: 'Bianco', U: 'Blu', B: 'Nero', R: 'Rosso', G: 'Verde' };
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
  tab: 'mana',
  cards: 40,
  finisher: 0,
});
let saved: Partial<Game> = {};
try {
  saved = JSON.parse(localStorage.getItem('twitch-storm') || '{}') || {};
} catch {}
const s = reactive<Game>({ ...fresh(), ...saved });
const LOG_KEY = 'twitch-storm-log';
const logs = ref<LogEntry[]>([]);
const logError = ref('');
let logReadable = true;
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
try {
  const stored: unknown = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
  if (!Array.isArray(stored) || !stored.every(isLogEntry)) throw new Error('Log non valido');
  logs.value = stored.map((entry) => ({ ...entry, state: compactLogState(entry.state) }));
} catch {
  logReadable = false;
  logError.value =
    'Impossibile leggere i log salvati: non saranno sovrascritti. Puoi eliminarli dalla sezione Log.';
}
watch(
  s,
  () => {
    try {
      localStorage.setItem('twitch-storm', JSON.stringify(s));
    } catch {}
  },
  { deep: true },
);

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
    .join(' ') || 'vuota';
const logEvent = (message: string) => {
  const auras = s.auras
    .map((a) => {
      const definition = AURAS[a.type];
      return definition.fixed ? definition.name : `${definition.name} (${a.colors.join(', ')})`;
    })
    .join('; ');
  logs.value.push({
    time: new Date().toISOString(),
    message,
    state: `Terra: ${s.base}; incantesimi: ${auras || 'nessuno'}; riserva: ${poolText(s.pool)}.`,
  });
  if (!logReadable) return;
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(logs.value));
    logError.value = '';
  } catch {
    logError.value = 'Impossibile salvare i log: potrebbero andare persi alla chiusura dell’app.';
  }
};
const ensureLogStarted = () => {
  if (!logs.value.length) logEvent('Inizio registrazione.');
};
const clearLogs = () => {
  if (!window.confirm('Vuoi eliminare definitivamente tutti i log?')) return;
  try {
    localStorage.removeItem(LOG_KEY);
    logs.value = [];
    logReadable = true;
    logError.value = '';
  } catch {
    logError.value = 'Impossibile eliminare i log salvati.';
  }
};
const logCards = () => {
  ensureLogStarted();
  logEvent(`Carte nel grimorio avversario: ${s.cards}.`);
};
const logFinisher = () => {
  ensureLogStarted();
  logEvent(`Pescata finale: ${FIN[s.finisher].name}.`);
};
const remember = () => {
  ensureLogStarted();
  s.history.push({ ...s.pool });
  if (s.history.length > 50) s.history.shift();
};
const add = (type: AuraType) => {
  ensureLogStarted();
  const a = AURAS[type];
  s.auras.push({ type, colors: Array(a.slots).fill(a.fixed || 'U') });
  logEvent(`Aggiunto ${a.name} alla terra.`);
};
const removeAura = (index: number) => {
  ensureLogStarted();
  const aura = s.auras[index];
  s.auras.splice(index, 1);
  logEvent(`Rimosso ${AURAS[aura.type].name} #${index + 1} dalla terra.`);
};
const setBase = (color: Color) => {
  if (s.base === color) return;
  ensureLogStarted();
  const previous = s.base;
  s.base = color;
  logEvent(`Colore base della terra: ${previous} → ${color}.`);
};
const setAuraColor = (aura: Aura, index: number, slot: number, color: Color) => {
  const previous = aura.colors[slot];
  if (previous === color) return;
  ensureLogStarted();
  aura.colors[slot] = color;
  logEvent(`${AURAS[aura.type].name} #${index + 1}, colore ${slot + 1}: ${previous} → ${color}.`);
};
const tap = () => {
  remember();
  produced.value.forEach((c) => s.pool[c]++);
  logEvent(`Terra tappata: prodotto ${produced.value.join(' ')}.`);
  navigator.vibrate?.(30);
};
const change = (c: Color, d: number) => {
  if (s.pool[c] + d < 0) return;
  remember();
  s.pool[c] += d;
  logEvent(`${d > 0 ? 'Aggiunto' : 'Rimosso'} 1 mana ${NAME[c]}.`);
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
  logEvent(`Pagato ${name}: ${cost} + U.`);
};
const undo = () => {
  const p = s.history.pop();
  if (p) {
    ensureLogStarted();
    s.pool = p;
    logEvent('Annullata l’ultima modifica alla riserva.');
  }
};
const clear = () => {
  remember();
  s.pool = empty();
  logEvent('Svuotata la riserva di mana.');
};
const newGame = () => {
  ensureLogStarted();
  Object.assign(s, fresh());
  logEvent('Iniziata una nuova partita.');
};
let armed = reactive({ on: false });
const askReset = () => {
  if (armed.on) newGame();
  armed.on = !armed.on;
  setTimeout(() => (armed.on = false), 3000);
};

const FIN: { name: string; cost: number; note?: string }[] = [
  { name: 'Deep Analysis', cost: 4 },
  { name: 'Deep Analysis in flashback (+3 vite)', cost: 2 },
  {
    name: 'Make It So',
    cost: 4,
    note: 'Serve anche un tuo permanente da stappare come bersaglio (la terra va benissimo).',
  },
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
  <p v-if="logError" class="log-error" role="alert">{{ logError }}</p>
  <main v-if="s.tab === 'mana'">
    <section class="pool">
      <p class="millable" aria-live="polite">{{ millable }} mill</p>
      <div class="colors">
        <div v-for="c in C" :key="c" :class="['mana', c]">
          <button :aria-label="'Aggiungi ' + NAME[c]" @click="change(c, 1)">
            <small>{{ c }}</small><b>{{ s.pool[c] }}</b>
          </button>
          <button :aria-label="'Togli ' + NAME[c]" @click="change(c, -1)">−</button>
        </div>
      </div>
      <div class="row pool-actions">
        <button aria-label="Annulla" title="Annulla" :disabled="!s.history.length" @click="undo">
          <Undo2 :size="20" aria-hidden="true" />
        </button>
        <button aria-label="Svuota riserva" title="Svuota riserva" @click="clear">
          <Trash2 :size="20" aria-hidden="true" />
        </button>
      </div>
    </section>

    <div class="land-base">
      <span>Terra</span>
      <span role="group" aria-label="Colore della terra">
        <button
          v-for="c in C"
          :key="c"
          :class="['pick', c, { on: s.base === c }]"
          :aria-label="'Terra ' + NAME[c]"
          :aria-pressed="s.base === c"
          @click="setBase(c)"
        >
          {{ c }}
        </button>
      </span>
    </div>

    <button class="tap" @click="tap">
      Tappa la terra
      <span
        ><i v-for="(c, i) in produced" :key="i" :class="['pip', c]">{{ c }}</i></span
      >
    </button>

    <h2>Paga e stappa</h2>
    <div class="row untap">
      <button v-for="[n, g] in UNTAP" :key="n" :disabled="!canPay(g)" @click="pay(g, n)">
        {{ n }}<br /><small>{{ g }} + U</small>
      </button>
    </div>

    <h2>Incantesimi</h2>
    <div class="row wrap">
      <button v-for="k in AURA_CHOICES" :key="k" @click="add(k)">+ {{ AURAS[k].name }}</button>
    </div>
    <div v-for="(a, i) in s.auras" :key="i" class="aura">
      <div class="aura-name">
        <button
          class="ghost remove-aura"
          :aria-label="`Rimuovi ${AURAS[a.type].name} #${i + 1}`"
          :title="`Rimuovi ${AURAS[a.type].name}`"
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
        <small v-if="AURAS[a.type].locked"
          >Scegli il colore quando entra. Richiede una Foresta.</small
        >
      </template>
    </div>
  </main>

  <main v-else-if="s.tab === 'mill'">
    <label
      >Carte nel grimorio avversario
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
      >Come lo fai pescare
      <select v-model="s.finisher" @focus="ensureLogStarted" @change="logFinisher">
        <option v-for="(f, i) in FIN" :key="f.name" :value="i">{{ f.name }}</option>
      </select>
    </label>
    <section class="pool result">
      <p class="total">
        <b>{{ calc.need }}</b> mana totali
      </p>
      <p>di cui almeno <i class="pip U">U</i> × {{ calc.blue }}</p>
      <p v-if="calc.copies">
        Stream of Thought: {{ calc.mill }} mana, replicate pagato {{ calc.copies - 1 }} volte.
      </p>
      <p v-else>Non serve millare: basta farlo pescare.</p>
      <p>{{ calc.fin.name }}: {{ calc.fin.cost }} mana, bersaglia l’avversario.</p>
      <p v-if="calc.fin.note">{{ calc.fin.note }}</p>
      <p>Equivale a {{ calc.taps }} tappate della terra attuale (esclusi i costi per stapparla).</p>
      <p class="status">
        {{
          calc.missing || calc.missingU
            ? `Mancano ${calc.missing} mana totali, ${calc.missingU} blu`
            : 'Hai il mana per chiudere'
        }}
      </p>
    </section>
    <small>Gli basta 1 carta rimasta: deve pescarne 2, quindi perde.</small>
  </main>

  <main v-else>
    <h2>Log degli avvenimenti</h2>
    <button @click="clearLogs">Svuota log</button>
    <p v-if="!logs.length" class="log-empty">Nessun avvenimento registrato.</p>
    <ol v-else class="log-list">
      <li v-for="(entry, i) in [...logs].reverse()" :key="logs.length - i">
        <time :datetime="entry.time">{{ new Date(entry.time).toLocaleString('it-IT') }}</time>
        <p>{{ entry.message }}</p>
        <small>{{ entry.state }}</small>
      </li>
    </ol>
  </main>

  <footer>
    <button class="ghost" @click="askReset">{{ armed.on ? 'Confermi?' : 'Nuova partita' }}</button>
  </footer>

  <nav>
    <button :class="{ on: s.tab === 'mana' }" @click="s.tab = 'mana'">Mana</button>
    <button :class="{ on: s.tab === 'mill' }" @click="s.tab = 'mill'">Chiusura</button>
    <button :class="{ on: s.tab === 'logs' }" @click="s.tab = 'logs'">Log</button>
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
h2 {
  font-size: 1rem;
  margin: 20px 0 8px;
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
  text-align: center;
  margin-bottom: 8px;
  font-size: 1.125rem;
  font-weight: 700;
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
  align-items: center;
  justify-content: center;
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
  border-bottom: 1px solid var(--panel);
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
