# Twitch Storm

Applicazione per semplificare la gestione del mana e delle interazioni con le carte in Twitch Storm.

Nella schermata Mana, «N mill» indica il massimo di carte ottenibile lanciando un singolo
Stream of Thought con le repliche pagabili dalla riserva attuale, senza riservare mana per
la pescata finale. Il numero non è limitato alle carte rimaste nel grimorio avversario.
Le partite salvate con Market Festival restano compatibili, anche se non è più aggiungibile.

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

I test e la build vengono eseguiti già automaticamente per ogni pull request.
