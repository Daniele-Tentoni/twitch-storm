describe('Twitch Storm', () => {
  beforeEach(() => {
    cy.clearLocalStorage();
    cy.visit('/', {
      onBeforeLoad: (window) => {
        window.localStorage.setItem('twitch-storm-settings', JSON.stringify({ locale: 'it' }));
      },
    });
  });

  it('usa superfici scure e mantiene leggibile il mana', () => {
    const luminance = (color: string, opacity = 1) => {
      const channels = color.match(/\d+/g);
      if (!channels || channels.length < 3) throw new Error(`Colore non valido: ${color}`);
      const linear = channels.slice(0, 3).map((value) => {
        const channel = (Number(value) * opacity) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };

    cy.get('body').should('have.css', 'background-color', 'rgb(0, 0, 0)');
    cy.get('meta[name="theme-color"]').should('have.attr', 'content', '#000000');
    cy.get('.mana button, .pick, .pip, .tap, nav .on').each(($element) => {
      const view = $element[0].ownerDocument.defaultView;
      if (!view) throw new Error('Finestra dell’applicazione non disponibile');
      const style = view.getComputedStyle($element[0]);
      const opacity = Number(style.opacity);
      const background = luminance(style.backgroundColor, opacity);
      const foreground = luminance(style.color, opacity);
      expect(background).to.be.at.most(0.1);
      expect((foreground + 0.05) / (background + 0.05)).to.be.at.least(4.5);
    });
  });

  it('mantiene i controlli di aggiunta sopra una lista crescente di incantesimi', () => {
    cy.viewport(375, 667);
    cy.get('h1').should('not.exist');
    cy.contains('button', 'Nuova partita').should('be.visible');
    cy.contains('button', '+ Wild Growth').then(($button) => {
      const view = $button[0].ownerDocument.defaultView;
      if (!view) throw new Error('Finestra dell’applicazione non disponibile');
      const top = $button[0].getBoundingClientRect().top + view.scrollY;
      for (let i = 0; i < 8; i++) cy.contains('button', '+ Wild Growth').click();
      cy.get('.aura').should('have.length', 8);
      cy.contains('button', '+ Wild Growth').then(($current) => {
        expect($current[0].getBoundingClientRect().top + view.scrollY).to.equal(top);
        cy.get('.aura')
          .eq(0)
          .then(($aura) => {
            expect(
              $current[0].compareDocumentPosition($aura[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
            ).to.not.equal(0);
          });
      });
      cy.get('.aura').eq(0).find('[aria-label^="Rimuovi "]').click();
      cy.get('.aura').should('have.length', 7);
    });
  });

  it('mostra l’icona di rimozione accanto al nome degli incantesimi', () => {
    cy.contains('button', '+ Wild Growth').click();
    cy.contains('button', '+ Fertile Ground').click();
    cy.get('.aura')
      .first()
      .should('have.css', 'border-bottom-width', '1px')
      .and('have.css', 'border-bottom-style', 'solid')
      .and('have.css', 'border-bottom-color', 'rgb(48, 48, 48)');
    [320, 375, 480].forEach((width) => {
      cy.viewport(width, 667);
      cy.get('.aura').each(($aura) => {
        const name = $aura.find('.aura-name > span')[0].getBoundingClientRect();
        const button = $aura.find('.remove-aura')[0].getBoundingClientRect();
        const icon = $aura.find('.remove-aura svg')[0].getBoundingClientRect();
        expect(name.left - icon.right).to.be.within(0, 16);
        expect(Math.abs(icon.top + icon.height / 2 - (name.top + name.height / 2))).to.be.at.most(
          1,
        );
        expect(button.width).to.be.at.least(44);
        expect(button.height).to.be.at.least(44);
      });
    });
  });

  it('calcola e conserva il mana prodotto dalla terra incantata', () => {
    cy.contains('button', '+ Wild Growth').click();
    cy.contains('button', '+ Overgrowth').click();
    cy.contains('button', '+ Fertile Ground').click();
    cy.contains('.aura', 'Fertile Ground').find('.slot button.R').click();
    cy.contains('button', 'Tappa la terra').click();
    cy.get('.tap')
      .should('have.attr', 'aria-pressed', 'true')
      .and('be.disabled')
      .and('have.class', 'tapped')
      .and('contain', 'Terra tappata')
      .and('have.css', 'transform', 'none');
    cy.get('.mana.G b').should('have.text', '4');
    cy.get('.mana.U b').should('have.text', '0');
    cy.get('.mana.R b').should('have.text', '1');

    cy.reload();
    cy.get('.tap').should('have.attr', 'aria-pressed', 'true').and('be.disabled');
    cy.get('.mana.G b').should('have.text', '4');
    cy.contains('.aura', 'Overgrowth').should('exist');
    cy.get('button[aria-label="Annulla"]').click();
    cy.get('.tap').should('have.attr', 'aria-pressed', 'false').and('be.enabled');
    cy.get('.mana.G b').should('have.text', '0');
    cy.get('.mana.R b').should('have.text', '0');
  });

  it('aggiorna le carte millabili quando la riserva cambia', () => {
    cy.viewport(320, 568);
    cy.get('.millable')
      .should('have.text', '0 mill')
      .then(($indicator) => {
        const view = $indicator[0].ownerDocument.defaultView;
        if (!view) throw new Error('Finestra dell’applicazione non disponibile');
        const style = view.getComputedStyle($indicator[0]);
        expect(Number(style.fontWeight)).to.be.at.least(700);
        expect(parseFloat(style.fontSize)).to.be.at.least(19);
      });
    cy.get('.pool-header').then(($header) => {
      const header = $header[0].getBoundingClientRect();
      const millable = $header.find('.millable')[0].getBoundingClientRect();
      const actions = $header.find('.pool-actions')[0].getBoundingClientRect();
      expect(millable.left).to.be.closeTo(header.left, 1);
      expect(actions.right).to.be.closeTo(header.right, 1);
      expect(millable.right).to.be.lessThan(actions.left);
      expect(
        Math.abs(millable.top + millable.height / 2 - (actions.top + actions.height / 2)),
      ).to.be.at.most(1);
    });
    cy.get('.pool-actions button').each(($button) => {
      const bounds = $button[0].getBoundingClientRect();
      const view = $button[0].ownerDocument.defaultView;
      if (!view) throw new Error('Finestra dell’applicazione non disponibile');
      const style = view.getComputedStyle($button[0]);
      expect(bounds.width).to.be.at.least(48);
      expect(bounds.height).to.be.at.least(48);
      expect(style.borderStyle).to.equal('solid');
      expect(parseFloat(style.borderTopWidth)).to.be.at.least(2);
      expect(style.borderTopColor).not.to.equal('rgba(0, 0, 0, 0)');
    });
    cy.get('nav').then(($nav) => {
      const navTop = $nav[0].getBoundingClientRect().top;
      cy.get('.land-base button, .tap, .untap button').each(($button) => {
        const bounds = $button[0].getBoundingClientRect();
        expect(bounds.top).to.be.at.least(0);
        expect(bounds.bottom).to.be.at.most(navTop);
      });
    });
    cy.window().its('scrollY').should('eq', 0);
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth);
    });
    cy.get('[aria-label="Terra Blu"]')
      .click({ scrollBehavior: false })
      .should('have.attr', 'aria-pressed', 'true');
    cy.window().its('scrollY').should('eq', 0);
    cy.get('.tap .pip').first().should('have.text', 'U');
    cy.contains('button', '+ Fertile Ground').click();
    cy.contains('button', 'Tappa la terra').click();
    cy.get('.tap').should('have.class', 'tapped').and('be.disabled');
    cy.get('.mana.U button').first().click().click().click().click();
    cy.get('.millable').should('have.text', '8 mill');
    cy.contains('button', 'Twitch').click();
    cy.get('.tap').should('have.attr', 'aria-pressed', 'false').and('be.enabled');
    cy.get('.millable').should('have.text', '4 mill');
    cy.get('button[aria-label="Annulla"]').click();
    cy.get('.tap').should('have.attr', 'aria-pressed', 'true').and('be.disabled');
    cy.get('.millable').should('have.text', '8 mill');
    cy.reload();
    cy.get('.millable').should('have.text', '8 mill');
    cy.get('button[aria-label="Svuota riserva"]').click();
    cy.get('.millable').should('have.text', '0 mill');
  });

  it('mantiene le funzioni principali accessibili sul viewport OnePlus Nord 2T', () => {
    cy.viewport(412, 915);
    cy.window().its('innerWidth').should('eq', 412);
    cy.window().its('innerHeight').should('eq', 915);
    cy.get('.pool-header, .land-base, .tap, .untap, .wrap').each(($element) => {
      const bounds = $element[0].getBoundingClientRect();
      const navTop = $element[0].ownerDocument.querySelector('nav')?.getBoundingClientRect().top;
      if (navTop === undefined) throw new Error('Barra di navigazione non disponibile');
      expect(bounds.top).to.be.at.least(0);
      expect(bounds.bottom).to.be.at.most(navTop);
    });
    cy.get('.pool-actions button')
      .should('have.length', 2)
      .each(($button) => {
        cy.wrap($button).should('be.visible');
      });
    cy.get('.tap').should('be.visible').and('be.enabled');
    cy.contains('button', '+ Fertile Ground').should('be.visible').click();
    cy.contains('button', 'Tappa la terra').click();
    cy.get('.tap').should('have.attr', 'aria-pressed', 'true');
    cy.contains('button', 'Vizier').should('be.enabled').click();
    cy.get('.tap').should('have.attr', 'aria-pressed', 'false');
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth);
    });
    cy.window().its('scrollY').should('eq', 0);
  });

  it('mostra nuova partita con un’icona solo nella schermata Mana', () => {
    cy.viewport(375, 667);
    cy.contains('button', 'Tappa la terra').click();
    cy.get('main').then(($main) => {
      cy.contains('button', 'Nuova partita').then(($button) => {
        expect(
          $main[0].compareDocumentPosition($button[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).to.not.equal(0);
      });
    });
    cy.contains('button', 'Nuova partita').find('svg').should('have.attr', 'aria-hidden', 'true');
    cy.contains('button', 'Nuova partita').click();
    cy.get('.mana.G b').should('have.text', '1');
    cy.contains('button', 'Confermi?').click();
    cy.get('.mana.G b').should('have.text', '0');

    cy.contains('button', 'Chiusura').click();
    cy.contains('button', 'Nuova partita').should('not.exist');
    cy.contains('button', 'Log').click();
    cy.contains('button', 'Nuova partita').should('not.exist');
    cy.get('[aria-label="Impostazioni"]').click();
    cy.contains('button', 'Nuova partita').should('not.exist');
    cy.contains('button', 'Mana').click();
    cy.contains('button', 'Nuova partita').should('exist');
  });

  it('conserva i log dopo una nuova partita e li cancella solo su conferma', () => {
    cy.get('[aria-label="Terra Blu"]').click();
    cy.contains('button', '+ Wild Growth').click();
    cy.contains('button', 'Tappa la terra').click();
    cy.contains('button', 'Nuova partita').click();
    cy.contains('button', 'Confermi?').click();
    cy.contains('button', 'Svuota log').should('not.exist');
    cy.contains('button', 'Log').click();
    cy.get('.log-list').should('contain', 'Terra tappata: prodotto U G.');
    cy.get('.log-list').should('contain', 'Iniziata una nuova partita.');
    cy.reload();
    cy.get('.log-list').should('contain', 'Terra tappata: prodotto U G.');
    let accept = false;
    cy.on('window:confirm', () => accept);
    cy.contains('button', 'Svuota log').click();
    cy.get('.log-list').should('contain', 'Iniziata una nuova partita.');
    cy.then(() => {
      accept = true;
    });
    cy.contains('button', 'Svuota log').click();
    cy.contains('Nessun avvenimento registrato.').should('be.visible');
    cy.reload();
    cy.contains('Nessun avvenimento registrato.').should('be.visible');
  });

  it('allinea titolo e pulsante svuota-log su una riga anche su mobile', () => {
    cy.viewport(320, 568);
    cy.contains('button', 'Log').click();
    cy.get('.log-header').then(($header) => {
      const heading = $header.find('h2')[0];
      const clearButton = $header.find('button')[0];
      expect(heading).to.exist;
      expect(clearButton).to.exist;
      if (!heading || !clearButton) throw new Error('Intestazione dei log incompleta');

      const headingRect = heading.getBoundingClientRect();
      const buttonRect = clearButton.getBoundingClientRect();
      expect(
        Math.abs(headingRect.top + headingRect.height / 2 - buttonRect.top - buttonRect.height / 2),
      ).to.be.lessThan(2);
      expect(buttonRect.left).to.be.greaterThan(headingRect.right);
      expect(buttonRect.right).to.be.at.most(heading.ownerDocument.documentElement.clientWidth);
    });
  });

  it('mostra nei log solo il mana rilevante', () => {
    cy.contains('button', '+ Wild Growth').click();
    cy.contains('button', '+ Overgrowth').click();
    cy.contains('button', '+ Fertile Ground').click();
    cy.contains('.aura', 'Fertile Ground').find('.slot button.G').click();
    cy.contains('button', 'Tappa la terra').click();
    cy.contains('button', 'Log').click();
    const snapshot =
      'Terra: G; incantesimi: Wild Growth; Overgrowth; Fertile Ground (G); riserva: G:5.';
    cy.get('.log-list li').first().find('small').should('have.text', snapshot);
    cy.reload();
    cy.get('.log-list li').first().find('small').should('have.text', snapshot);
  });

  it('usa inglese per default e mantiene la lingua scelta tra ricaricamenti e nuove partite', () => {
    cy.clearLocalStorage();
    cy.visit('/');
    cy.viewport(320, 568);
    cy.get('html').should('have.attr', 'lang', 'en');
    cy.contains('button', 'Tap the land').click();
    cy.get('[aria-label="Settings"]').click();
    cy.contains('label', 'Language').find('select').select('it');
    cy.get('html').should('have.attr', 'lang', 'it');
    cy.contains('button', 'Log').click();
    cy.get('.log-list').should('contain', 'Terra tappata: prodotto G.');
    cy.get('.log-list').should('contain', 'Terra: G; incantesimi: nessuno; riserva: G:1.');
    cy.reload();
    cy.get('html').should('have.attr', 'lang', 'it');
    cy.get('.log-list').should('contain', 'Terra tappata: prodotto G.');
    cy.contains('button', 'Mana').click();
    cy.contains('button', 'Nuova partita').click();
    cy.contains('button', 'Confermi?').click();
    cy.contains('button', 'Tappa la terra').should('exist');
    cy.get('[aria-label="Impostazioni"]').click();
    cy.contains('label', 'Lingua').find('select').select('en');
    cy.contains('button', 'Logs').click();
    cy.get('.log-list').should('contain', 'Land tapped: produced G.');
    cy.get('.log-list').should('contain', 'Started a new game.');
    cy.reload();
    cy.get('html').should('have.attr', 'lang', 'en');
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth);
    });
  });

  it('presenta il progetto e copia il link per condividerlo', () => {
    cy.get('[aria-label="Impostazioni"]').click();
    cy.contains('Chiunque potrebbe creare un’app simile con quattro prompt').should('be.visible');
    cy.get('.help-link')
      .should('have.text', 'Guida')
      .and('have.attr', 'href', 'https://github.com/daniele-tentoni/twitch-storm/blob/main/HELP.md')
      .and('have.attr', 'target', '_blank');
    cy.readFile('HELP.md')
      .should('contain', '## Indice')
      .and('contain', '## Sezione Mana')
      .and('contain', '## Domande frequenti');
    cy.window().then((win) => {
      const writeText = cy.stub().resolves();
      Object.defineProperty(win.navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
      });
      cy.wrap(writeText).as('writeText');
    });
    cy.get('[aria-label="Copia il link"]').click();
    cy.location('href').then((url) => {
      cy.get('@writeText').should('have.been.calledWith', url);
    });
    cy.contains('[role="status"]', 'Link copiato').should('be.visible');
  });

  it('calcola la chiusura e aggiorna il mana mancante', () => {
    cy.contains('button', '+ Fertile Ground').click();
    cy.contains('button', 'Tappa la terra').click();
    cy.contains('button', 'Chiusura').click();
    cy.get('.decklist-link a')
      .should('have.attr', 'href', 'https://moxfield.com/decks/p36RvXctSEqtQpLgEDwbBQ')
      .and('have.text', 'https://moxfield.com/decks/p36RvXctSEqtQpLgEDwbBQ');
    cy.get('input[type=number]').clear().type('6');
    cy.get('.result')
      .should('contain', '9 mana totali')
      .and('contain', 'replicate pagato 1 volte')
      .and('contain', 'Equivale a 5 tappate');
    cy.get('.status').should('contain', 'Mancano 7 mana totali, 3 blu');
    cy.get('select').select('Deep Analysis in flashback (+3 vite)');
    cy.get('.result').should('contain', '7 mana totali');
    cy.get('.status').should('contain', 'Mancano 5 mana totali, 3 blu');
  });
});
