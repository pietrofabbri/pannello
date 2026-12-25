# pannello

Pagina web del pannello dei progetti: https://pietrofabbri.github.io/pannello/

Questa repo è pubblica e contiene **solo codice, nessun dato**. I dati stanno nella repo privata `pietrofabbri/supervisione`: la pagina li legge e li scrive con un token che chi la usa inserisce nel proprio browser. Uso, formato dei dati e viste speciali: `supervisione/docs/pagina-web.md`.

## Dentro l'app del second brain

La pagina si apre anche dentro [2b-app](https://github.com/pietrofabbri/2b-app) (rotta `#/supervisione`), in un riquadro della stessa origine con `?app=2b`. In quel caso i link esterni si aprono fuori dal riquadro e, con `accesso=app`, si usa il token dell'app (chiave `2b-app:accesso`) senza copiarlo. Se cambia il nome di quella chiave in 2b-app, va cambiato anche qui.

## File

- `index.html`, `stile.css`: struttura e aspetto. Quando cambia un file, si alza il numero `?v=` in `index.html`, altrimenti il browser usa la copia vecchia.
- `scheda.js`: legge, scrive e unisce le schede Markdown. Le stesse regole sono in `supervisione/strumenti/pannello.py`: vanno cambiate insieme.
- `viste.js`: le viste speciali (tappe, griglia, barre, tabella, cifre), generiche per ogni progetto.
- `scena.js`: il disegno 3D (mappa dei progetti, salita di un progetto), senza librerie.
- `piano.js`: il piano dei giorni: turni, previsione, unione, "Fai partire ora". Le stesse regole sono in `supervisione/strumenti/piano.py`: vanno cambiate insieme.
- `app.js`: mappa, piano, elenchi, pagina di progetto, salvataggio.

## Niente si perde

Le modifiche non salvate alle schede e al piano restano nella scheda del browser (`pannello-bozze`, `pannello-piano`) anche se si esce dalla pagina. Se una scheda è cambiata altrove si unisce voce per voce; si chiede solo quando la stessa voce è cambiata da tutte e due le parti.

## Prove

```bash
node --test test/scheda.test.js test/piano.test.js
```

```bash
node test/pagina.test.js
```

Le prove dentro l'app, su telefono simulato, stanno in `2b-app` (`npm run telefono`).

Il secondo comando apre la pagina in un browser (serve Playwright) con GitHub simulato. Con `DATI=../supervisione` provano anche le schede vere. Nelle prove di questa repo si usano solo dati inventati.
