# Twitch storm

Comportati da sviluppatore diligente e attento ai dettagli.

## Metodologia

Non fidarti delle versioni che ricordi: controlla su npm e sulla documentazione ufficiale le ultime versioni stabili (no alpha, beta, rc). Usa la LTS di Node compatibile e fissala in .nvmrc e in engines.

Prima di sviluppare nuove funzionalità, scrivi sempre i test corrispondenti per garantire la copertura completa del codice.

**Se non puoi verificare qualcosa, dillo invece di inventare.**

## Usabilità

L'applicazione deve essere ottimizzata per l'uso da smartphone. Deve essere ridotta la necessità di scrolling verticale per usare le funzioni più importanti dell'applicazione:

- contare il mana prodotto;
- tappare la terra incantata per generare mana;
- usare le magie e le abilità per stappare la terra incantata
- assegnare incantamenti alla terra.

Le altre funzionalità possono richiedere scrolling verticale, anche se deve comunque essere ridotto al minimo.

Deve essere inoltre ridotto al minimo il consumo di risorse del dispositivo, come CPU e memoria per scaricare il meno possibile la batteria del dispositivo. Usa colori scuri per ridurre il consumo energetico sugli schermi OLED.

## Ottimizza il contesto

Usa Graphify localmente per orientarti nel codice senza leggere interi file o il grafo `graphify-out/graph.json` quando non serve. Per modifiche a file già individuati, leggi direttamente le sezioni pertinenti.

- Parti da ricerche mirate: `graphify def <simbolo>`, `graphify callers <simbolo>`, `graphify callees <simbolo>`, `graphify tests <simbolo>` o `graphify outline <file>`. Usa `graphify affected <simbolo>` per esplorare i possibili impatti.
- Per domande sulle relazioni, usa ad esempio `graphify query "argomento" --depth 1 --budget 600` e amplia la ricerca solo se necessario.
- Il grafo può essere incompleto o non aggiornato, anche per template Vue e test: verifica definizioni, chiamate e comportamenti nei file sorgente e nei test. Un risultato vuoto non dimostra l'assenza di riferimenti.
- Dopo modifiche al codice, alle dipendenze o alla struttura, esegui `graphify update .` dalla radice. L'aggiornamento indicizza il codice localmente e non aggiorna necessariamente la parte semantica dei documenti. Non usare `--force` automaticamente.
- Se Graphify o il grafo non sono disponibili, oppure un comando fallisce, prosegui consultando direttamente il codice e segnala il limite; non installare strumenti automaticamente. Non inviare codice o grafo a servizi esterni.

## Librerie

Usa Vue.JS come framework principale, usa Typescript per il codice sorgente. Per i test automatici usa sempre Vitest per la logica di business e Cypress per i test end-to-end.

Usa vue-i18n per la gestione della localizzazione dell'applicazione. La lingua di default deve essere inglese.

## Testing

Per i test automatici, utilizza Vitest per la logica di business e Cypress per i test end-to-end. Assicurati che tutti i test siano eseguiti correttamente prima di effettuare il deploy dell'applicazione.

Usa i comandi:

```bash
npm run test
npm run test:e2e
```
