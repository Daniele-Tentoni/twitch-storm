<script setup lang="ts">
import { reactive, computed, watch } from 'vue';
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
  tab: 'mana' | 'mill';
  cards: number | string;
  finisher: number;
};
type AuraDefinition = { name: string; slots: number; fixed?: Color; locked?: boolean };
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
const remember = () => {
  s.history.push({ ...s.pool });
  if (s.history.length > 50) s.history.shift();
};
const add = (type: AuraType) => {
  const a = AURAS[type];
  s.auras.push({ type, colors: Array(a.slots).fill(a.fixed || 'U') });
};
const tap = () => {
  remember();
  produced.value.forEach((c) => s.pool[c]++);
  navigator.vibrate?.(30);
};
const change = (c: Color, d: number) => {
  if (s.pool[c] + d < 0) return;
  remember();
  s.pool[c] += d;
};
const canPay = (generic: number) => s.pool.U >= 1 && total.value >= generic + 1;
const pay = (generic: number) => {
  remember();
  s.pool.U--;
  for (const c of ['G', 'R', 'B', 'W', 'U'] as const) {
    const n = Math.min(generic, s.pool[c]);
    s.pool[c] -= n;
    generic -= n;
  }
};
const undo = () => {
  const p = s.history.pop();
  if (p) s.pool = p;
};
const clear = () => {
  remember();
  s.pool = empty();
};
const newGame = () => Object.assign(s, fresh());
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
      <div class="row">
        <button :disabled="!s.history.length" @click="undo">Annulla</button>
        <button @click="clear">Svuota riserva</button>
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
          @click="s.base = c"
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
      <button v-for="[n, g] in UNTAP" :key="n" :disabled="!canPay(g)" @click="pay(g)">
        {{ n }}<br /><small>{{ g }} + U</small>
      </button>
    </div>

    <h2>Incantesimi</h2>
    <div class="row wrap">
      <button v-for="k in AURA_CHOICES" :key="k" @click="add(k)">+ {{ AURAS[k].name }}</button>
    </div>
    <div v-for="(a, i) in s.auras" :key="i" class="aura">
      <span>{{ AURAS[a.type].name }}</span>
      <button class="ghost" @click="s.auras.splice(i, 1)">Rimuovi</button>
      <template v-if="!AURAS[a.type].fixed">
        <span v-for="(col, j) in a.colors" :key="j" class="slot">
          <button
            v-for="c in C"
            :key="c"
            :class="['pick', c, { on: col === c }]"
            @click="a.colors[j] = c"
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

  <main v-else>
    <label
      >Carte nel grimorio avversario
      <input v-model="s.cards" type="number" inputmode="numeric" min="0" />
    </label>
    <label
      >Come lo fai pescare
      <select v-model="s.finisher">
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

  <footer>
    <button class="ghost" @click="askReset">{{ armed.on ? 'Confermi?' : 'Nuova partita' }}</button>
  </footer>

  <nav>
    <button :class="{ on: s.tab === 'mana' }" @click="s.tab = 'mana'">Mana</button>
    <button :class="{ on: s.tab === 'mill' }" @click="s.tab = 'mill'">Chiusura</button>
  </nav>
</template>

<style>
:root {
  --bg: #17132b;
  --panel: #251f42;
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
  color: #14101f;
}
.mana b {
  display: block;
  font-size: 2rem;
}
.W {
  --c: #fff3bd;
}
.U {
  --c: #55b8ff;
}
.B {
  --c: #b9a3c9;
}
.R {
  --c: #ff7568;
}
.G {
  --c: #55d88a;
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
  background: var(--ink);
  color: var(--bg);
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
  color: #14101f;
  font: 700 0.85rem system-ui;
}
.aura {
  flex-wrap: wrap;
  padding: 10px 0;
  border-bottom: 1px solid var(--panel);
}
.pick {
  background: var(--c);
  color: #14101f;
  width: 44px;
  margin: 2px;
  opacity: 0.3;
}
.pick.on {
  opacity: 1;
  font-weight: 900;
  box-shadow: inset 0 0 0 3px #14101f;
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
  background: var(--ink);
  color: var(--bg);
  font-weight: 800;
}
</style>
