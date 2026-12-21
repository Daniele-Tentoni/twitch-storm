// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import App from './App.vue';

type Wrapper = ReturnType<typeof mount>;
const button = (wrapper: Wrapper, text: string) => {
  const found = wrapper.findAll('button').find((b) => b.text().includes(text));
  if (!found) throw new Error(`Pulsante non trovato: ${text}`);
  return found;
};
const aura = (wrapper: Wrapper, text: string) => {
  const found = wrapper.findAll('.aura').find((a) => a.text().includes(text));
  if (!found) throw new Error(`Incantesimo non trovato: ${text}`);
  return found;
};
const pool = (wrapper: Wrapper, color: string) => wrapper.get(`.mana.${color} b`).text();
const addMana = async (wrapper: Wrapper, color: string, count: number) => {
  for (let i = 0; i < count; i++) {
    await wrapper.get(`.mana.${color} button`).trigger('click');
  }
};

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: vi.fn(() => null), setItem: vi.fn() });
});

describe('riserva di mana', () => {
  it('offre soltanto gli incantesimi richiesti e i quattro effetti di stappo', () => {
    const wrapper = mount(App);
    expect(wrapper.findAll('.wrap button').map((b) => b.text())).toEqual([
      '+ Wild Growth',
      '+ Fertile Ground',
      '+ Utopia Sprawl',
      '+ Overgrowth',
    ]);
    expect(wrapper.findAll('.untap button').map((b) => b.text())).toEqual([
      'Make It So3 + U',
      'Vizier1 + U',
      'Sojourners2 + U',
      'Twitch2 + U',
    ]);
    expect(wrapper.text()).not.toContain('mana disponibili');
  });

  it.each([
    [0, 0, 0],
    [0, 6, 0],
    [1, 0, 4],
    [2, 20, 4],
    [3, 1, 4],
    [3, 2, 8],
    [4, 9, 8],
    [5, 4, 12],
  ])('mostra le carte millabili con %i mana blu e %i verdi', async (blue, green, cards) => {
    const wrapper = mount(App);
    await addMana(wrapper, 'U', blue);
    await addMana(wrapper, 'G', green);
    expect(wrapper.get('.millable').text()).toBe(`${cards} mill`);
  });

  it('somma il mana della terra e degli incantesimi, inclusi i due mana verdi di Overgrowth', async () => {
    const wrapper = mount(App);
    await button(wrapper, '+ Wild Growth').trigger('click');
    await button(wrapper, '+ Utopia Sprawl').trigger('click');
    await button(wrapper, '+ Overgrowth').trigger('click');
    await button(wrapper, 'Tappa la terra').trigger('click');

    expect(pool(wrapper, 'G')).toBe('4');
    expect(pool(wrapper, 'U')).toBe('1');
    expect(wrapper.get('.millable').text()).toBe('4 mill');
    await button(wrapper, 'Annulla').trigger('click');
    expect(pool(wrapper, 'G')).toBe('0');
    expect(pool(wrapper, 'U')).toBe('0');
  });

  it('mantiene funzionanti i Market Festival salvati in partite precedenti', async () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => JSON.stringify({ auras: [{ type: 'market', colors: ['U', 'R'] }] })),
      setItem: vi.fn(),
    });
    const wrapper = mount(App);
    expect(wrapper.text()).toContain('Market Festival');
    expect(wrapper.text()).not.toContain('+ Market Festival');
    await button(wrapper, 'Tappa la terra').trigger('click');
    expect(pool(wrapper, 'G')).toBe('1');
    expect(pool(wrapper, 'U')).toBe('1');
    expect(pool(wrapper, 'R')).toBe('1');
  });

  it.each([
    ['Make It So', 3],
    ['Vizier', 1],
    ['Sojourners', 2],
    ['Twitch', 2],
  ])('paga correttamente %s', async (name, generic) => {
    const wrapper = mount(App);
    await addMana(wrapper, 'G', generic + 1);
    const untap = button(wrapper, name);
    expect(untap.text()).toContain(`${generic} + U`);
    expect(untap.attributes('disabled')).toBeDefined();
    await addMana(wrapper, 'U', 1);
    await untap.trigger('click');
    expect(pool(wrapper, 'G')).toBe('1');
    expect(pool(wrapper, 'U')).toBe('0');
  });

  it('richiede mana blu per stappare e paga prima il mana generico non blu', async () => {
    const wrapper = mount(App);
    await addMana(wrapper, 'G', 2);
    expect(button(wrapper, 'Vizier').attributes('disabled')).toBeDefined();
    await addMana(wrapper, 'U', 2);
    await button(wrapper, 'Twitch').trigger('click');

    expect(pool(wrapper, 'G')).toBe('0');
    expect(pool(wrapper, 'U')).toBe('1');
    await button(wrapper, 'Annulla').trigger('click');
    expect(pool(wrapper, 'G')).toBe('2');
    expect(pool(wrapper, 'U')).toBe('2');
  });

  it('usa i colori selezionati per la terra, Utopia Sprawl e Fertile Ground', async () => {
    const wrapper = mount(App);
    await wrapper.get('[aria-label="Terra Blu"]').trigger('click');
    await button(wrapper, '+ Utopia Sprawl').trigger('click');
    await button(wrapper, '+ Fertile Ground').trigger('click');
    await aura(wrapper, 'Utopia Sprawl').get('button.B').trigger('click');
    await aura(wrapper, 'Fertile Ground').get('button.R').trigger('click');
    await button(wrapper, 'Tappa la terra').trigger('click');
    expect(pool(wrapper, 'U')).toBe('1');
    expect(pool(wrapper, 'B')).toBe('1');
    expect(pool(wrapper, 'R')).toBe('1');
    expect(pool(wrapper, 'G')).toBe('0');
  });

  it('non permette una riserva negativa e ripristina la riserva svuotata', async () => {
    const wrapper = mount(App);
    await wrapper.get('[aria-label="Togli Verde"]').trigger('click');
    expect(pool(wrapper, 'G')).toBe('0');
    expect(button(wrapper, 'Annulla').attributes('disabled')).toBeDefined();
    await addMana(wrapper, 'G', 1);
    await button(wrapper, 'Svuota riserva').trigger('click');
    expect(pool(wrapper, 'G')).toBe('0');
    await button(wrapper, 'Annulla').trigger('click');
    expect(pool(wrapper, 'G')).toBe('1');
  });
});

describe('calcolo della chiusura', () => {
  it.each([
    [0, 0, 4, 1],
    [1, 0, 4, 1],
    [2, 1, 5, 2],
    [5, 1, 5, 2],
    [6, 2, 9, 4],
    [40, 10, 41, 20],
  ])('calcola costi e copie per %i carte', async (cards, copies, mana, blue) => {
    const wrapper = mount(App);
    await button(wrapper, 'Chiusura').trigger('click');
    await wrapper.get('input').setValue(cards);
    const result = wrapper.get('.result').text();
    expect(result).toContain(`${mana} mana totali`);
    expect(result).toContain(`× ${blue}`);
    if (copies) {
      expect(result).toContain(`Stream of Thought: ${1 + 4 * (copies - 1)} mana`);
      expect(result).toContain(`replicate pagato ${copies - 1} volte`);
    } else {
      expect(result).toContain('Non serve millare');
    }
  });

  it('considera il costo del finisher, la produzione della terra e il mana blu mancante', async () => {
    const wrapper = mount(App);
    await button(wrapper, '+ Fertile Ground').trigger('click');
    await addMana(wrapper, 'G', 9);
    await button(wrapper, 'Chiusura').trigger('click');
    await wrapper.get('input').setValue(6);
    expect(wrapper.get('.result').text()).toContain('Equivale a 5 tappate');
    expect(wrapper.get('.status').text()).toContain('Mancano 0 mana totali, 4 blu');
    await wrapper.get('select').setValue('1');
    expect(wrapper.get('.result').text()).toContain('7 mana totali');
    expect(wrapper.get('.result').text()).toContain('Equivale a 4 tappate');
    expect(wrapper.get('.result').text()).toContain('Deep Analysis in flashback (+3 vite): 2 mana');
    await wrapper.get('select').setValue('2');
    expect(wrapper.get('.result').text()).toContain('Serve anche un tuo permanente');
    await button(wrapper, 'Mana').trigger('click');
    await addMana(wrapper, 'U', 4);
    await button(wrapper, 'Chiusura').trigger('click');
    expect(wrapper.get('.status').text()).toBe('Hai il mana per chiudere');
  });
});
