# Twitch Storm

Applicazione per semplificare la gestione del mana e delle interazioni con le carte in Twitch Storm.

Nella schermata Mana, «N mill» indica il massimo di carte ottenibile lanciando un singolo
Stream of Thought con le repliche pagabili dalla riserva attuale, senza riservare mana per
la pescata finale. Il numero non è limitato alle carte rimaste nel grimorio avversario.
Le partite salvate con Market Festival restano compatibili, anche se non è più aggiungibile.

La sezione **Log** conserva gli avvenimenti con data, ora e stato della partita. I log restano
disponibili anche dopo una nuova partita e si cancellano solo dalla sezione stessa, previa conferma.
Sono salvati nel browser del dispositivo: la cancellazione dei dati del sito li elimina e non
vengono sincronizzati con altri dispositivi.

Nella sezione **Impostazioni** è possibile scegliere tra inglese (predefinito) e italiano.
La scelta è salvata nel browser, separatamente dalla partita, e viene mantenuta anche iniziandone
una nuova. I nuovi log si adattano alla lingua selezionata; gli eventi registrati prima di questa
funzione mantengono il testo originale. La sezione presenta anche il sito e il suo autore, e consente
di copiare il link dell’app per condividerlo. Include inoltre il collegamento al repository GitHub
e alle issue, per chiedere supporto o proporre nuove funzionalità.
Il link **Guida** apre [HELP.md su GitHub](https://github.com/daniele-tentoni/twitch-storm/blob/main/HELP.md), con indice, guida alla sezione Mana e domande frequenti in italiano e inglese.

Anche la partita è salvata nel browser tramite VueUse. Se i dati della partita non sono leggibili,
l'app avvisa e non li sovrascrive fino alla conferma di una nuova partita.

## Sviluppo

È richiesto Node.js 24.15 o superiore nella versione 24, oppure Node.js 26 o superiore.
Node.js 25 non è supportato dalle dipendenze.

Per avviare l'ambiente di sviluppo, eseguire:

```
npm install
npm run dev
```

Per eseguire i test, eseguire:

```
npm test
npm run test:e2e
```

Per eseguire i test end-to-end in locale e visualizzarli nel runner Cypress, usare:

```
npm run test:e2e:open
```

Il comando avvia insieme il server Vite e Cypress. In alternativa, `npm run cypress:open` apre
il runner quando il server è già in esecuzione. Nel runner, scegliere un browser e lo spec
`cypress/e2e/mana-calc.cy.ts` per osservare i test interattivamente.

Per formattare il codice e i file Markdown del progetto o verificarne la formattazione:

```
npm run format
npm run format:check
```

Il controllo della formattazione, i test e la build vengono eseguiti automaticamente per ogni pull request.
I test Cypress vengono eseguiti in parallelo su Chrome, Edge e Firefox. Safari non è supportato
direttamente da Cypress; il supporto WebKit è sperimentale.

## Aggiornamento delle dipendenze

Renovate apre PR per gli aggiornamenti minor npm e per le correzioni di sicurezza, anche
quando queste richiedono un aggiornamento patch o major. Le correzioni di sicurezza e gli
aggiornamenti delle GitHub Actions sono configurati per il merge automatico dopo i test.

Per attivare il servizio, installare Renovate sul repository. Abilitare anche gli avvisi
di vulnerabilità GitHub e consentirne la lettura a Renovate per rilevare le vulnerabilità
delle dipendenze transitive: gli avvisi OSV configurati coprono solo le dipendenze dirette.

Proteggere il branch `main` richiedendo il controllo `test` del workflow: senza questa
protezione non è garantito che il workflow previsto sia stato completato prima del merge.
Con questa protezione, Renovate esegue il merge durante una sua successiva esecuzione:
non è necessariamente immediato. L'automazione nativa di GitHub è disabilitata nella
configurazione per evitare merge anticipati in assenza di controlli obbligatori.
