describe('Twitch Storm', () => {
  beforeEach(() => {
    cy.clearLocalStorage();
    cy.visit('/');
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
      cy.get('.aura').eq(0).contains('button', 'Rimuovi').click();
      cy.get('.aura').should('have.length', 7);
    });
  });

  it('calcola e conserva il mana prodotto dalla terra incantata', () => {
    cy.contains('button', '+ Wild Growth').click();
    cy.contains('button', '+ Overgrowth').click();
    cy.contains('button', '+ Fertile Ground').click();
    cy.contains('.aura', 'Fertile Ground').find('.slot button.R').click();
    cy.contains('button', 'Tappa la terra').click();
    cy.get('.mana.G b').should('have.text', '4');
    cy.get('.mana.U b').should('have.text', '0');
    cy.get('.mana.R b').should('have.text', '1');

    cy.reload();
    cy.get('.mana.G b').should('have.text', '4');
    cy.contains('.aura', 'Overgrowth').should('exist');
    cy.contains('button', 'Annulla').click();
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
        expect(parseFloat(style.fontSize)).to.be.greaterThan(
          parseFloat(view.getComputedStyle(view.document.body).fontSize),
        );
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
    cy.contains('button', 'Tappa la terra').click().click().click();
    cy.get('.millable').should('have.text', '8 mill');
    cy.contains('button', 'Twitch').click();
    cy.get('.millable').should('have.text', '4 mill');
    cy.contains('button', 'Annulla').click();
    cy.get('.millable').should('have.text', '8 mill');
    cy.reload();
    cy.get('.millable').should('have.text', '8 mill');
    cy.contains('button', 'Svuota riserva').click();
    cy.get('.millable').should('have.text', '0 mill');
  });

  it('colloca nuova partita sotto il contenuto e permette di confermare il reset in entrambe le schermate', () => {
    cy.viewport(375, 667);
    cy.contains('button', 'Tappa la terra').click();
    cy.get('main').then(($main) => {
      cy.contains('button', 'Nuova partita').then(($button) => {
        expect(
          $main[0].compareDocumentPosition($button[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).to.not.equal(0);
      });
    });
    cy.contains('button', 'Nuova partita').click();
    cy.get('.mana.G b').should('have.text', '1');
    cy.contains('button', 'Confermi?').click();
    cy.get('.mana.G b').should('have.text', '0');

    cy.contains('button', 'Chiusura').click();
    cy.get('main').then(($main) => {
      cy.contains('button', 'Nuova partita').then(($button) => {
        expect(
          $main[0].compareDocumentPosition($button[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).to.not.equal(0);
      });
    });
    cy.contains('button', 'Nuova partita').click();
    cy.contains('button', 'Confermi?').click();
    cy.contains('button', 'Tappa la terra').should('be.visible');
  });

  it('calcola la chiusura e aggiorna il mana mancante', () => {
    cy.contains('button', '+ Fertile Ground').click();
    cy.contains('button', 'Tappa la terra').click();
    cy.contains('button', 'Chiusura').click();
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
