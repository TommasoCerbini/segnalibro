# Segnalibro

App web installabile su iPhone per pianificare lo studio degli esami, pagina dopo pagina. Funziona offline, senza login e senza server: i dati restano in IndexedDB sul telefono e non passano mai da questo repository.

- `js/logic.js`, `js/dates.js`: calcolo del piano, funzioni pure
- `js/views.js`, `js/ui.js`, `js/app.js`, `css/app.css`: interfaccia
- `js/db.js`: archivio locale · `sw.js`: offline e aggiornamenti

```
npm test          # logica, in tre fusi orari
npm run e2e       # app reale a misura iPhone (serve Playwright)
npm start         # http://localhost:8080
npm run release   # da eseguire prima di ogni pubblicazione
```

Nessuna dipendenza e nessuna compilazione: GitHub Pages pubblica il ramo `main` così com'è.
