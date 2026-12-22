# pannello

Pagina web del pannello dei progetti: https://pietrofabbri.github.io/pannello/

Questa repo è pubblica e contiene **solo codice, nessun dato**. I dati stanno nella repo privata `pietrofabbri/supervisione`: la pagina li legge e li scrive con un token che chi la usa inserisce nel proprio browser. Uso, formato dei dati e viste speciali: `supervisione/docs/pagina-web.md`.

## File

- `index.html`, `stile.css`: struttura e aspetto. Quando cambia un file, si alza il numero `?v=` in `index.html`, altrimenti il browser usa la copia vecchia.
- `scheda.js`: legge, scrive e unisce le schede Markdown. Le stesse regole sono in `supervisione/strumenti/pannello.py`: vanno cambiate insieme.
- `viste.js`: le viste speciali (tappe, griglia, barre, tabella, cifre), generiche per ogni progetto.
- `app.js`: panoramica, pagina di progetto, salvataggio.

## Prove

```bash
node --test test/scheda.test.js
```

```bash
node test/pagina.test.js
```

La seconda apre la pagina in un browser (serve Playwright) con GitHub simulato. Con `DATI=../supervisione` provano anche le schede vere. Nelle prove di questa repo si usano solo dati inventati.
