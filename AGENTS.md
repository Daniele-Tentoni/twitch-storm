# Twitch storm

Applicazione realizzata con Vue.JS.

## Usabilità

Deve essere ottimizzata per l'uso da smartphone. Deve essere ridotta la necessità di scrolling verticale per usare le funzioni base dell'applicazione:
* tappare la terra incantata per generare mana;
* usare le magie e le abilità per stappare la terra incantata.

Le altre funzionalità possono richiedere scrolling verticale, anche se deve comunque essere ridotto al minimo.

Deve essere inoltre ridotto al minimo il consumo di risorse del dispositivo, come CPU e memoria per scaricare il meno possibile la batteria del dispositivo. Usa colori scuri per ridurre il consumo energetico sugli schermi OLED.

## Ottimizza il contesto

Usa Graphify che ho installato sulla mia macchina per mantenere un grafo di conoscenza della struttura dell'applicazione per risparmiare token.

## Librerie

Usa Vue.JS come framework principale, usa Typescript per il codice sorgente. Per i test automatici usa sempre Vitest per la logica di business e Cypress per i test end-to-end.

Usa vue-i18n per la gestione della localizzazione dell'applicazione. La lingua di default deve essere inglese.
