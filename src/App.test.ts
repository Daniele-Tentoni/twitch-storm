// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount as mountComponent } from '@vue/test-utils';
import App from './App.vue';
import { createAppI18n } from './i18n';

const mount = (component: typeof App) =>
  mountComponent(component, { global: { plugins: [createAppI18n('it')] } });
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
  it('raggruppa le carte millabili e le azioni della riserva nella stessa intestazione', () => {
    const wrapper = mount(App);
    const header = wrapper.get('.pool-header');

    expect(header.get('.millable').text()).toBe('0 mill');
    expect(header.findAll('.pool-actions button')).toHaveLength(2);
  });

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
    await wrapper.get('[aria-label="Annulla"]').trigger('click');
    expect(pool(wrapper, 'G')).toBe('0');
    expect(pool(wrapper, 'U')).toBe('0');
  });

  it('mostra la terra tappata e permette di stappare annullando la pescata di mana', async () => {
    const wrapper = mount(App);
    const land = wrapper.get('.tap');

    expect(land.attributes('aria-pressed')).toBe('false');
    expect(land.classes()).not.toContain('tapped');
    await land.trigger('click');
    expect(land.attributes('aria-pressed')).toBe('true');
    expect(land.attributes('disabled')).toBeDefined();
    expect(land.classes()).toContain('tapped');
    expect(pool(wrapper, 'G')).toBe('1');

    await wrapper.get('[aria-label="Annulla"]').trigger('click');
    expect(land.attributes('aria-pressed')).toBe('false');
    expect(land.attributes('disabled')).toBeUndefined();
    expect(pool(wrapper, 'G')).toBe('0');
  });

  it('conserva lo stato tappato nel salvataggio e ripristina le partite precedenti come stappate', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });

    const wrapper = mount(App);
    await wrapper.get('.tap').trigger('click');
    expect(JSON.parse(data.get('twitch-storm') ?? '{}').landTapped).toBe(true);
    wrapper.unmount();

    const restored = mount(App);
    expect(restored.get('.tap').attributes('aria-pressed')).toBe('true');
    expect(restored.get('.tap').attributes('disabled')).toBeDefined();
    restored.unmount();

    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) =>
        key === 'twitch-storm' ? JSON.stringify({ auras: [] }) : null,
      ),
      setItem: vi.fn(),
    });
    const legacy = mount(App);
    expect(legacy.get('.tap').attributes('aria-pressed')).toBe('false');
    expect(legacy.get('.tap').attributes('disabled')).toBeUndefined();
  });

  it('stappa la terra pagando un effetto e la ritappa quando si annulla il pagamento', async () => {
    const wrapper = mount(App);
    await button(wrapper, 'Tappa la terra').trigger('click');
    await wrapper.get('[aria-label="Aggiungi Blu"]').trigger('click');
    await button(wrapper, 'Vizier').trigger('click');

    const land = wrapper.get('.tap');
    expect(land.attributes('aria-pressed')).toBe('false');
    expect(land.attributes('disabled')).toBeUndefined();

    await wrapper.get('[aria-label="Annulla"]').trigger('click');
    expect(land.attributes('aria-pressed')).toBe('true');
    expect(land.attributes('disabled')).toBeDefined();
    expect(pool(wrapper, 'G')).toBe('1');
    expect(pool(wrapper, 'U')).toBe('1');
  });

  it('mantiene funzionanti i Market Festival salvati in partite precedenti', async () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) =>
        key === 'twitch-storm'
          ? JSON.stringify({ auras: [{ type: 'market', colors: ['U', 'R'] }] })
          : null,
      ),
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
    await wrapper.get('[aria-label="Annulla"]').trigger('click');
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
    expect(wrapper.get('[aria-label="Annulla"] svg').attributes('aria-hidden')).toBe('true');
    expect(wrapper.get('[aria-label="Svuota riserva"] svg').attributes('aria-hidden')).toBe('true');
    await wrapper.get('[aria-label="Togli Verde"]').trigger('click');
    expect(pool(wrapper, 'G')).toBe('0');
    expect(wrapper.get('[aria-label="Annulla"]').attributes('disabled')).toBeDefined();
    await addMana(wrapper, 'G', 1);
    await wrapper.get('[aria-label="Svuota riserva"]').trigger('click');
    expect(pool(wrapper, 'G')).toBe('0');
    await wrapper.get('[aria-label="Annulla"]').trigger('click');
    expect(pool(wrapper, 'G')).toBe('1');
  });

  it('protegge una partita non leggibile fino alla conferma di una nuova partita', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => (key === 'twitch-storm' ? '{invalid' : null)),
      setItem,
    });
    const wrapper = mount(App);
    expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile leggere la partita');
    await button(wrapper, 'Tappa la terra').trigger('click');
    expect(setItem.mock.calls.some(([key]) => key === 'twitch-storm')).toBe(false);
    await button(wrapper, 'Nuova partita').trigger('click');
    await button(wrapper, 'Confermi?').trigger('click');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(setItem.mock.calls.some(([key]) => key === 'twitch-storm')).toBe(true);
  });

  it('segnala gli errori di salvataggio della partita e si riprende dopo un nuovo tentativo', async () => {
    const data = new Map<string, string>();
    let fail = true;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === 'twitch-storm' && fail) throw new Error('Storage unavailable');
        data.set(key, value);
      },
    });
    const wrapper = mount(App);
    await button(wrapper, 'Tappa la terra').trigger('click');
    expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile salvare la partita');
    fail = false;
    await wrapper.get('[aria-label="Aggiungi Verde"]').trigger('click');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(JSON.parse(data.get('twitch-storm') ?? '{}').pool.G).toBe(2);
  });

  it('mantiene aperta la conferma per tre secondi dopo ogni nuova richiesta', async () => {
    vi.useFakeTimers();
    try {
      const wrapper = mount(App);
      await button(wrapper, 'Nuova partita').trigger('click');
      vi.advanceTimersByTime(1000);
      await button(wrapper, 'Confermi?').trigger('click');
      vi.advanceTimersByTime(1500);
      await button(wrapper, 'Nuova partita').trigger('click');
      vi.advanceTimersByTime(1000);
      expect(button(wrapper, 'Confermi?').exists()).toBe(true);
      vi.advanceTimersByTime(2000);
      await wrapper.vm.$nextTick();
      expect(button(wrapper, 'Nuova partita').exists()).toBe(true);
      wrapper.unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('mostra Nuova partita con icona solo nella scheda Mana', async () => {
    const wrapper = mount(App);
    const newGameButton = button(wrapper, 'Nuova partita');
    expect(newGameButton.get('svg').attributes('aria-hidden')).toBe('true');

    await button(wrapper, 'Chiusura').trigger('click');
    expect(wrapper.findAll('button').some((item) => item.text().includes('Nuova partita'))).toBe(
      false,
    );
    await button(wrapper, 'Log').trigger('click');
    expect(wrapper.findAll('button').some((item) => item.text().includes('Nuova partita'))).toBe(
      false,
    );
    await wrapper.get('[aria-label="Impostazioni"]').trigger('click');
    expect(wrapper.findAll('button').some((item) => item.text().includes('Nuova partita'))).toBe(
      false,
    );
    await button(wrapper, 'Mana').trigger('click');
    expect(button(wrapper, 'Nuova partita').exists()).toBe(true);
  });
});

describe('log degli avvenimenti', () => {
  it('registra azioni e stato, conserva i log tra partite e ricaricamenti e chiede conferma per eliminarli', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const wrapper = mount(App);
    await wrapper.get('[aria-label="Terra Blu"]').trigger('click');
    await button(wrapper, '+ Fertile Ground').trigger('click');
    await aura(wrapper, 'Fertile Ground').get('button.R').trigger('click');
    await button(wrapper, 'Tappa la terra').trigger('click');
    await wrapper.get('[aria-label="Svuota riserva"]').trigger('click');
    await wrapper.get('[aria-label="Annulla"]').trigger('click');
    await button(wrapper, 'Vizier').trigger('click');
    await wrapper.get('[aria-label="Aggiungi Verde"]').trigger('click');
    await wrapper.get('[aria-label="Togli Verde"]').trigger('click');
    const remove = aura(wrapper, 'Fertile Ground').get('[aria-label="Rimuovi Fertile Ground #1"]');
    expect(remove.get('svg').attributes('aria-hidden')).toBe('true');
    await remove.trigger('click');
    await button(wrapper, 'Chiusura').trigger('click');
    await wrapper.get('input').setValue(6);
    await wrapper.get('select').setValue('2');
    await button(wrapper, 'Mana').trigger('click');
    await button(wrapper, 'Nuova partita').trigger('click');
    await button(wrapper, 'Confermi?').trigger('click');
    expect(wrapper.findAll('button').some((item) => item.text() === 'Svuota log')).toBe(false);
    await button(wrapper, 'Log').trigger('click');
    expect(wrapper.text()).toContain('Iniziata una nuova partita.');
    expect(wrapper.text()).toContain('Colore base della terra: G → U.');
    expect(wrapper.text()).toContain('Fertile Ground #1, colore 1: U → R.');
    expect(wrapper.text()).toContain('Terra tappata: prodotto U R.');
    expect(wrapper.text()).toContain('riserva: U:1 R:1');
    expect(wrapper.text()).toContain('Pagato Vizier: 1 + U.');
    expect(wrapper.text()).toContain('Aggiunto 1 mana Verde.');
    expect(wrapper.text()).toContain('Rimosso 1 mana Verde.');
    expect(wrapper.text()).toContain('Rimosso Fertile Ground #1 dalla terra.');
    expect(wrapper.text()).toContain('Carte nel grimorio avversario: 6.');
    expect(wrapper.text()).toContain('Pescata finale: Make It So.');
    const entries = wrapper.findAll('.log-list li');
    expect(entries[0].text()).toContain('Iniziata una nuova partita.');
    expect(entries.at(-1)?.text()).toContain('Inizio registrazione.');
    expect(
      entries.every(
        (entry) => !Number.isNaN(Date.parse(entry.get('time').attributes('datetime') ?? '')),
      ),
    ).toBe(true);
    const count = wrapper.findAll('.log-list li').length;
    const clearLogsButton = button(wrapper, 'Svuota log');
    expect(clearLogsButton.get('svg').attributes('aria-hidden')).toBe('true');
    await clearLogsButton.trigger('click');
    expect(confirm).toHaveBeenCalledOnce();
    expect(wrapper.findAll('.log-list li')).toHaveLength(count);
    wrapper.unmount();

    const restored = mount(App);
    await button(restored, 'Log').trigger('click');
    expect(restored.findAll('.log-list li')).toHaveLength(count);
    confirm.mockReturnValue(true);
    await button(restored, 'Svuota log').trigger('click');
    expect(restored.text()).toContain('Nessun avvenimento registrato.');
    expect(data.has('twitch-storm-log')).toBe(false);
    confirm.mockRestore();
  });

  it('compatta gli stati dei nuovi log senza nascondere il verde scelto per altri incantesimi', async () => {
    const wrapper = mount(App);
    await button(wrapper, '+ Wild Growth').trigger('click');
    await button(wrapper, '+ Overgrowth').trigger('click');
    await button(wrapper, '+ Fertile Ground').trigger('click');
    await aura(wrapper, 'Fertile Ground').get('button.G').trigger('click');
    await button(wrapper, 'Tappa la terra').trigger('click');
    await button(wrapper, 'Log').trigger('click');
    const states = wrapper.findAll('.log-list small').map((item) => item.text());
    expect(states[0]).toBe(
      'Terra: G; incantesimi: Wild Growth; Overgrowth; Fertile Ground (G); riserva: G:5.',
    );
    expect(states.at(-1)).toContain('riserva: vuota.');
    expect(states.every((state) => !state.includes(':0'))).toBe(true);
    expect(states.every((state) => !state.includes('carte avversario:'))).toBe(true);
    expect(states.every((state) => !state.includes('pescata:'))).toBe(true);
  });

  it('mostra in formato compatto anche i log salvati con il formato precedente', async () => {
    const oldLog = [
      {
        time: '2026-12-22T10:00:00.000Z',
        message: 'Terra tappata.',
        state:
          'Terra: G; incantesimi: Wild Growth (G); Overgrowth (G, G); Fertile Ground (G); Market Festival (U, R); riserva: W:0 U:10 B:0 R:1 G:0; carte avversario: 40; pescata: Deep Analysis.',
      },
      {
        time: '2026-12-22T10:01:00.000Z',
        message: 'Riserva svuotata.',
        state:
          'Terra: G; incantesimi: nessuno; riserva: W:0 U:0 B:0 R:0 G:0; carte avversario: 6; pescata: Make It So.',
      },
    ];
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => (key === 'twitch-storm-log' ? JSON.stringify(oldLog) : null)),
      setItem: vi.fn(),
    });
    const wrapper = mount(App);
    await button(wrapper, 'Log').trigger('click');
    const states = wrapper.findAll('.log-list small').map((item) => item.text());
    expect(states).toEqual([
      'Terra: G; incantesimi: nessuno; riserva: vuota.',
      'Terra: G; incantesimi: Wild Growth; Overgrowth; Fertile Ground (G); Market Festival (U, R); riserva: U:10 R:1.',
    ]);
    expect(wrapper.text()).toContain('Terra tappata.');
    expect(wrapper.text()).toContain('Riserva svuotata.');
  });

  it('avvisa se i log non possono essere salvati', async () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: vi.fn((key: string) => {
        if (key === 'twitch-storm-log') throw new Error('Storage non disponibile');
      }),
    });
    const wrapper = mount(App);
    await button(wrapper, 'Tappa la terra').trigger('click');
    expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile salvare i log');
    await button(wrapper, 'Log').trigger('click');
    expect(wrapper.text()).toContain('Terra tappata');
  });

  it('non sovrascrive i log salvati se non sono leggibili', async () => {
    const setItem = vi.fn();
    const removeItem = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => (key === 'twitch-storm-log' ? '{invalid' : null)),
      setItem,
      removeItem,
    });
    const wrapper = mount(App);
    expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile leggere i log');
    await button(wrapper, 'Tappa la terra').trigger('click');
    expect(setItem.mock.calls.some(([key]) => key === 'twitch-storm-log')).toBe(false);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await button(wrapper, 'Log').trigger('click');
    await button(wrapper, 'Svuota log').trigger('click');
    expect(removeItem).toHaveBeenCalledWith('twitch-storm-log');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    await button(wrapper, 'Mana').trigger('click');
    await wrapper.get('[aria-label="Annulla"]').trigger('click');
    await button(wrapper, 'Tappa la terra').trigger('click');
    expect(setItem.mock.calls.some(([key]) => key === 'twitch-storm-log')).toBe(true);
    confirm.mockRestore();
  });

  it('mantiene i log se la cancellazione dal browser fallisce', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: () => {
        throw new Error('Storage unavailable');
      },
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const wrapper = mount(App);
    await button(wrapper, 'Tappa la terra').trigger('click');
    await button(wrapper, 'Log').trigger('click');
    const saved = data.get('twitch-storm-log');
    await button(wrapper, 'Svuota log').trigger('click');
    expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile eliminare i log');
    expect(wrapper.text()).toContain('Terra tappata');
    expect(data.get('twitch-storm-log')).toBe(saved);
    confirm.mockRestore();
  });
});

describe('impostazioni della lingua', () => {
  it('presenta il progetto e permette di copiare il link in entrambe le lingue', async () => {
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    try {
      const wrapper = mountComponent(App, { global: { plugins: [createAppI18n()] } });
      await wrapper.get('[aria-label="Settings"]').trigger('click');

      const helpLink = wrapper.get('.help-link');
      expect(helpLink.text()).toBe('Help guide');
      expect(helpLink.attributes('href')).toBe(
        'https://github.com/daniele-tentoni/twitch-storm/blob/main/HELP.md',
      );
      expect(wrapper.text()).toContain('About the site');
      expect(wrapper.text()).toContain('About me');
      expect(wrapper.text()).toContain('four prompts');
      expect(wrapper.get('a[href="https://github.com/daniele-tentoni/twitch-storm"]').text()).toBe(
        'GitHub repository',
      );
      expect(
        wrapper.get('a[href="https://github.com/daniele-tentoni/twitch-storm/issues/new"]').text(),
      ).toBe('open a GitHub issue');
      expect(wrapper.text()).toContain('For support or feature requests');
      await wrapper.get('[aria-label="Copy app link"]').trigger('click');
      await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(window.location.href));
      expect(wrapper.get('[role="status"]').text()).toContain('Link copied');

      writeText.mockRejectedValueOnce(new Error('Clipboard permission denied'));
      await wrapper.get('[aria-label="Copy app link"]').trigger('click');
      await vi.waitFor(() =>
        expect(wrapper.get('[role="alert"]').text()).toContain('Could not copy'),
      );

      await wrapper.get('select').setValue('it');
      expect(helpLink.text()).toBe('Guida');
      expect(wrapper.text()).toContain('Informazioni sul sito');
      expect(wrapper.text()).toContain('Chi sono');
      expect(wrapper.text()).toContain('quattro prompt');
      expect(wrapper.get('a[href="https://github.com/daniele-tentoni/twitch-storm"]').text()).toBe(
        'Repository GitHub',
      );
      expect(
        wrapper.get('a[href="https://github.com/daniele-tentoni/twitch-storm/issues/new"]').text(),
      ).toBe('aprire una issue su GitHub');
      expect(wrapper.text()).toContain('ricevere supporto o proporre nuove funzionalità');
      expect(wrapper.text()).toContain('Copia il link');
      expect(wrapper.get('[role="alert"]').text()).toContain('Non è stato possibile copiare');
    } finally {
      if (clipboardDescriptor) {
        Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
      } else {
        Reflect.deleteProperty(navigator, 'clipboard');
      }
    }
  });

  it('usa inglese per default e conserva la lingua scelta anche dopo una nuova partita', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
    const mountEnglish = () => mountComponent(App, { global: { plugins: [createAppI18n()] } });
    const wrapper = mountEnglish();
    expect(document.documentElement.lang).toBe('en');
    await button(wrapper, 'Tap the land').trigger('click');
    await wrapper.get('[aria-label="Add Blue"]').trigger('click');
    await button(wrapper, 'Finish').trigger('click');
    await wrapper.get('select').setValue('1');
    await wrapper.get('[aria-label="Settings"]').trigger('click');
    await wrapper.get('select').setValue('it');
    expect(document.documentElement.lang).toBe('it');
    expect(JSON.parse(data.get('twitch-storm-settings') ?? '{}')).toEqual({ locale: 'it' });
    await button(wrapper, 'Log').trigger('click');
    expect(wrapper.text()).toContain('Terra tappata: prodotto G.');
    expect(wrapper.text()).toContain('Terra: G; incantesimi: nessuno; riserva: G:1.');
    expect(wrapper.text()).toContain('Aggiunto 1 mana Blu.');
    expect(wrapper.text()).toContain('Pescata finale: Deep Analysis in flashback (+3 vite).');
    await button(wrapper, 'Mana').trigger('click');
    await button(wrapper, 'Nuova partita').trigger('click');
    await button(wrapper, 'Confermi?').trigger('click');
    wrapper.unmount();

    const restored = mountEnglish();
    expect(document.documentElement.lang).toBe('it');
    expect(button(restored, 'Tappa la terra').exists()).toBe(true);
    await restored.get('[aria-label="Impostazioni"]').trigger('click');
    await restored.get('select').setValue('en');
    await button(restored, 'Logs').trigger('click');
    expect(restored.text()).toContain('Land tapped: produced G.');
    expect(restored.text()).toContain('Land: G; enchantments: none; pool: G:1.');
    expect(restored.text()).toContain('Added 1 Blue mana.');
    expect(restored.text()).toContain('Final draw: Deep Analysis in flashback (+3 life).');
    expect(restored.text()).toContain('Started a new game.');
    restored.unmount();
    const englishAgain = mountEnglish();
    expect(document.documentElement.lang).toBe('en');
    await button(englishAgain, 'Mana').trigger('click');
    expect(button(englishAgain, 'Tap the land').exists()).toBe(true);
  });

  it('segnala impostazioni non leggibili e permette di sostituirle', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => (key === 'twitch-storm-settings' ? '{"locale":"fr"}' : null)),
      setItem,
    });
    const wrapper = mountComponent(App, { global: { plugins: [createAppI18n()] } });
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not read saved settings');
    expect(setItem.mock.calls.some(([key]) => key === 'twitch-storm-settings')).toBe(false);
    await wrapper.get('[aria-label="Settings"]').trigger('click');
    await wrapper.get('select').setValue('it');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(setItem).toHaveBeenCalledWith('twitch-storm-settings', '{"locale":"it"}');
  });

  it('avvisa se non riesce a salvare la lingua', async () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: vi.fn((key: string) => {
        if (key === 'twitch-storm-settings') throw new Error('Storage unavailable');
      }),
    });
    const wrapper = mountComponent(App, { global: { plugins: [createAppI18n()] } });
    await wrapper.get('[aria-label="Settings"]').trigger('click');
    await wrapper.get('select').setValue('it');
    expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile salvare le impostazioni');
    expect(document.documentElement.lang).toBe('it');
  });

  it('segnala quando lo storage non è disponibile e non finge di aver salvato', async () => {
    vi.stubGlobal('localStorage', undefined);
    const wrapper = mountComponent(App, { global: { plugins: [createAppI18n()] } });
    const alerts = () => wrapper.findAll('[role="alert"]').map((alert) => alert.text());
    expect(alerts().some((text) => text.includes('Could not read the saved game'))).toBe(true);
    expect(alerts().some((text) => text.includes('Could not read saved logs'))).toBe(true);
    expect(alerts().some((text) => text.includes('Could not read saved settings'))).toBe(true);
    await wrapper.get('[aria-label="Settings"]').trigger('click');
    await wrapper.get('select').setValue('it');
    expect(alerts().some((text) => text.includes('Impossibile salvare le impostazioni'))).toBe(
      true,
    );
  });
});

describe('calcolo della chiusura', () => {
  it('mostra il link alla lista Moxfield nella sezione Finish', async () => {
    const wrapper = mount(App);
    await button(wrapper, 'Chiusura').trigger('click');

    const decklist = wrapper.get('.decklist-link a');
    expect(decklist.text()).toBe('https://moxfield.com/decks/p36RvXctSEqtQpLgEDwbBQ');
    expect(decklist.attributes('href')).toBe('https://moxfield.com/decks/p36RvXctSEqtQpLgEDwbBQ');
    expect(wrapper.get('.decklist-link').text()).toContain(
      'la lista di riferimento per la quale sto ottimizzando questa applicazione',
    );
    expect(
      wrapper
        .get('main > small')
        .element.compareDocumentPosition(wrapper.get('.decklist-link').element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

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
