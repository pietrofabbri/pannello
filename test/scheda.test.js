/* node --test test/scheda.test.js   (SCHEDE=cartella con schede vere, facoltativa) */
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path');
const S = require('../scheda.js');
const FINTA = fs.readFileSync(path.join(__dirname, 'finta.md'), 'utf8'), ORA = '2027-01-10T12:00';
const dir = process.env.SCHEDE || path.join(__dirname, '../../supervisione/progetti');
const vere = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]) : [];

for (const [f, md] of [['finta.md', FINTA], ...vere]) {
  test(`${f}: letta e riscritta resta identica`, () => A.equal(S.scrivi(S.leggi(md)), md));
  test(`${f}: modificare tutto non tocca le parti di Claude e si rilegge uguale`, () => {
    const s = S.leggi(md);
    s.fm.v.priorita = 'alta'; s.fm.v.avvio = '2027-02-01T09:00'; s.vincoli.push('prova');
    s.obiettivi.push({ titolo: 'Nuovo', fq: 'esiste', voci: [{ t: 'uno', fatto: false, chi: 'pietro', sotto: [] }], sotto: [] });
    s.ind.output = 'Riga\n## non una sezione\n- punto'; s.ind.note = '--- e <!-- x -->'; s.ind.prossime = ['a', 'b'];
    const out = S.scrivi(s, '2027-01-10T11:00Z'), r = S.leggi(out);
    A.deepEqual([r.obiettivi, r.vincoli, r.ind, r.fm.v], [s.obiettivi, s.vincoli, s.ind, { ...s.fm.v, modificato_pannello: '2027-01-10T11:00Z' }]);
    for (const k of ['descrizione', 'stato', 'roadmap']) A.equal(r.sez.find(z => z.k === k)?.raw.trim(), s.sez.find(z => z.k === k)?.raw.trim());
    A.equal(S.scrivi(r), out, 'seconda scrittura identica');
  });
}
test('gli appunti sotto una voce non si perdono', () => { const s = S.leggi(FINTA); s.obiettivi[0].voci[0].fatto = true; A.match(S.scrivi(s), /- \[x\] Prima voce\n  - a metà: manca il controllo/); });
test('testi con a capo o vuoti non rompono gli elenchi', () => {
  const s = S.leggi(FINTA); s.vincoli = ['uno\ndue', '  ']; s.obiettivi[0].voci[0].t = 'riga\n## altra'; s.obiettivi[0].voci.push({ t: '', fatto: false, chi: 'claude', sotto: [] });
  const r = S.leggi(S.scrivi(s)); A.deepEqual(r.vincoli, ['uno due']); A.equal(r.obiettivi[0].voci[0].t, 'riga ## altra'); A.equal(r.sez.length, s.sez.length);
});
test('due passi con lo stesso inizio hanno decisioni separate', () => {
  const s = S.leggi('# X\n\n## Roadmap\n\n1. Scrivere la pagina del prodotto numero uno\n2. Scrivere la pagina del prodotto numero due\n\n## Obiettivi\n');
  s.ind.decisioni.push({ t: S.piano(s.roadmap[0].t), stato: 'no', nota: '', seguito: false, da: '' });
  A.equal(S.decisione(s, s.roadmap[0].t).stato, 'no'); A.equal(S.decisione(s, s.roadmap[1].t), undefined);
});
test('la decisione resiste a un ritocco del testo; se il passo sparisce resta orfana', () => {
  const s = S.leggi(FINTA.replace('Secondo passo con un testo abbastanza lungo', 'Secondo passo con un testo abbastanza lungo e ritoccato'));
  A.equal(S.decisione(s, s.roadmap[1].t).stato, 'prima'); A.deepEqual(S.orfane(s).map(d => d.t), ['Passo che non esiste più nella roadmap']);
});
test('programma: ordine, date, esclusioni, seguito', () => {
  const p = S.programma(S.leggi(FINTA), ORA);
  A.deepEqual(p.map(x => [x.fonte, x.t, x.attesa]), [
    ['indicata', 'Cosa indicata da fare', false], ['prima', 'Secondo A', false], ['prima', 'Secondo B', true],
    ['seguito', 'Terzo unico', false], ['obiettivo', 'Prima voce', false], ['dopo', 'Quarto unico', false]]);
});
test('programma: i passi mai decisi restano proposte', () => A.deepEqual(S.programma(S.leggi('## Roadmap\n\n1. Uno\n2. Due\n'), ORA), []));
test('unione: parti diverse si sommano, la stessa parte dà conflitto', () => {
  const mia = S.leggi(FINTA); mia.vincoli.push('mio');
  const altra = S.leggi(FINTA); altra.obiettivi[0].voci[0].fatto = true;
  let r = S.unisci(FINTA, mia, S.scrivi(altra)); A.deepEqual(r.conflitti, []); A.ok(r.scheda.obiettivi[0].voci[0].fatto && r.scheda.vincoli.includes('mio'));
  altra.vincoli.push('suo'); r = S.unisci(FINTA, mia, S.scrivi(altra)); A.deepEqual(r.conflitti, ['vincoli']);
});
