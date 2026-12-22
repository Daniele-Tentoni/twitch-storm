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

## Sviluppo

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

Per formattare il codice o verificarne la formattazione:

```
npm run format
npm run format:check
```

Il controllo della formattazione, i test e la build vengono eseguiti automaticamente per ogni pull request.
