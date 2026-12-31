# Regole per modificare Segnalibro

- Interfaccia in italiano, uso solo su iPhone. Nessuna dipendenza, nessun server, nessun servizio esterno.
- Dopo ogni modifica: `npm run release` (aggiorna versione e file in `sw.js`), poi `npm test` e `npm run e2e`. Il push su `main` pubblica l'app.
- I dati dell'utente vivono in IndexedDB (`segnalibro`, archivio `kv`, chiave `state`). Non rinominare mai database, archivio o chiave.
- Se cambia la forma dei dati: aumenta `SCHEMA`, aggiungi la migrazione in `parseState` e un test che legge un backup dello schema precedente.
- Tutta la logica sta in `js/logic.js` e `js/dates.js`, pura e coperta da test. Date locali come stringhe `YYYY-MM-DD`, mai `toISOString()`.
- La quota di oggi non cambia mentre si inseriscono pagine; ogni modifica a esame o giorni liberi passa da `replan`.
- Mai aggiungere al repository backup o dati personali: è pubblico.
