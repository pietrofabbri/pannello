/* Prova della pagina in un browser vero con GitHub simulato: node test/pagina.test.js
   DATI=percorso di supervisione per provarla anche con i dati veri; FOTO=cartella per le schermate. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), FINTA = fs.readFileSync(path.join(__dirname, 'finta.md'), 'utf8'), DATI = process.env.DATI, FOTO = process.env.FOTO;
const S = require('../scheda.js'), b64 = s => Buffer.from(s).toString('base64').replace(/(.{60})/g, '$1\n'), esiti = [];
const ok = (nome, v) => { esiti.push(!!v); if (!v) console.log('✗', nome); };
function finti() {
  const cattivo = FINTA.replace(/Progetto finto/g, 'Titolo <img src=x onerror=window.bucata=1>').replace('Una pagina che funziona.', '<script>window.bucata=1</script>');
  const minimo = '---\ntitolo: Minimo\npriorita: ferma\ndelega: no\nsessioni_settimana: 0\nscadenza: \nstato_aggiornato: \n---\n\n# Minimo\n\n## Obiettivi\n\nNessuno.\n\n## Vincoli\n\n- Nessuno oltre a quelli del progetto.\n';
  const vista = { aggiornato: '2026-12-22', fonte: 'prova', cifre: [['2/3', 'tappe']], link: [['ok', 'https://example.com'], ['male', 'javascript:alert(1)']], viste: [
    { tipo: 'tappe', id: 'tp', nome: 'Tappe', titolo: 'Tappe', legenda: ['fatta', 'da fare'], voci: [1, 2, 3].map(n => ({ n: String(n), t: 'Tappa ' + n, sotto: 's', fatto: n < 3, testo: 't', campi: { A: 'b' }, rif: ['X1'] })) },
    { tipo: 'griglia', id: 'gr', nome: 'Griglia', titolo: 'Griglia', filtro: 'tp', righe: [{ k: 'X', t: 'Riga', colore: '#257de0' }], colonne: ['Uno'], celle: { X1: { r: 'X', c: 0, t: 'Prima', usi: ['1'], collegati: ['X2'], campi: { Nota: 'n' } }, X2: { r: 'X', c: 0, t: 'Seconda', usi: [], collegati: [] } } },
    { tipo: 'barre', id: 'br', titolo: 'Barre', max: 10, soglia: 5, gruppi: [{ t: 'G', voci: [['a', 3.5]] }] }, { tipo: 'tabella', id: 'tb', titolo: 'Tab', colonne: ['a', 'b'], righe: [['x', 1]] }, { tipo: 'cifre', id: 'cf', titolo: 'C', voci: [['1', 'uno']] }, { tipo: 'futuro', id: 'z', titolo: 'Ignota' }] };
  const px = (area, o = {}) => ({ ultimo_commit: '2026-12-01', giorni: 21, branch: [], sessioni7: 1, repo: [], area, ...o });
  return { 'progetti/finto.md': FINTA, 'progetti/cattivo.md': cattivo, 'progetti/minimo.md': minimo, 'viste/finto.json': JSON.stringify(vista),
    'pannello.json': JSON.stringify({ oggi: '2026-12-22', aree: ['Prima area', 'Seconda area'], decisioni: ['Una decisione'], revisioni: [['finto', 'repo-x', 'cantiere/finto']], lavori: [['finto', 'Cosa', 'Dove']], settimana: ['2026-12-20 · finto · fatto'], progetti: { finto: px('Prima area'), cattivo: px('Seconda area', { giorni: 40 }) } }),
    'storia.json': JSON.stringify({ finto: { commit: [[new Date().toISOString().slice(0, 10), 'abc1234', 'docs: prova', 'repo-x'], ['2026-12-01', 'abc1235', 'feat: altra', 'repo-x']], repo: [{ nome: 'repo-x', pubblica: true, ultimo: '2026-12-20', file: 3, riservata: false, cartelle: [['src', 3]], dal: '2026-12-01' }], sessioni: [['2026-12-20', 'studio', 'fatto', 'x']] } }) };
}
function veri() { const o = {}; for (const d of ['progetti', 'viste']) for (const f of fs.readdirSync(path.join(DATI, d))) o[`${d}/${f}`] = fs.readFileSync(path.join(DATI, d, f), 'utf8'); for (const f of ['pannello.json', 'storia.json']) o[f] = fs.readFileSync(path.join(DATI, f), 'utf8'); return o; }
async function apri(b, disco, opz, hash = '') {
  const cx = await b.newContext({ timezoneId: 'Europe/Rome', ...opz }), p = await cx.newPage(), st = { err: [], put: [], scontro: null, giu: false };
  p.on('pageerror', e => st.err.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && st.err.push(m.text()));
  const sha = {}; for (const k in disco) sha[k] = 1;
  await cx.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.host === 'pannello.test') { const f = path.join(R, u.pathname === '/' ? 'index.html' : u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] }) : r.fulfill({ status: 404 }); }
    if (u.host !== 'api.github.com') return r.abort();
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, J = (s, o) => r.fulfill({ status: s, headers: h, json: o }), k = decodeURIComponent(u.pathname.split('/contents/')[1]);
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (st.giu) return r.abort();
    if (r.request().headers().authorization !== 'Bearer buono') return J(401, {});
    if (r.request().method() === 'PUT') {
      const d = r.request().postDataJSON(); if (st.scontro) { disco[k] = st.scontro(disco[k]); sha[k]++; st.scontro = null; }
      if (disco[k] && String(sha[k]) !== d.sha) return J(409, {}); if (!disco[k] && d.sha) return J(422, {});
      disco[k] = Buffer.from(d.content, 'base64').toString('utf8'); sha[k] = (sha[k] || 0) + 1; st.put.push(d.message); return J(200, { content: { sha: String(sha[k]) } });
    }
    if (disco[k] !== undefined) return J(200, { sha: String(sha[k]), content: b64(disco[k]) });
    const l = Object.keys(disco).filter(x => x.startsWith(k + '/')); return l.length ? J(200, l.map(x => ({ name: x.split('/').pop() }))) : J(404, {});
  });
  await p.addInitScript(() => { if (!localStorage.getItem('pannello-token') && !sessionStorage.senza) localStorage.setItem('pannello-token', 'buono'); });
  await p.goto('https://pannello.test/' + hash); return { p, st, cx };
}
const testo = (p, s) => p.$eval(s, e => e.innerText), largo = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
(async () => {
  const b = await chromium.launch();
  let disco = finti(), { p, st, cx } = await apri(b, disco, { viewport: { width: 1280, height: 900 } });
  await p.waitForSelector('.prg');
  ok('panoramica: 3 progetti', (await p.$$('.prg')).length === 3); ok('panoramica: aspetta te conta voci, decisioni, branch', /Aspetta te\s*2/.test(await testo(p, '.tre')) );
  ok('niente codice eseguito dalle schede', !(await p.evaluate(() => window.bucata)) && !(await p.$('.prg img')));
  await p.click('[data-area="Seconda area"]'); ok('filtro area', (await p.$$('.prg')).length === 1); await p.click('[data-area=""]');
  await p.selectOption('#mostra', 'fermi'); ok('filtro fermi', (await p.$$('.prg')).length === 1); await p.selectOption('#mostra', '');
  await p.fill('#q', 'minimo'); ok('cerca', (await p.$$('.prg')).length === 1); await p.fill('#q', '');
  await p.click('.prg[href="#/p/finto"]'); await p.waitForSelector('#v-tp');
  ok('adesso: prima le tue prossime cose', /Cosa indicata da fare/.test(await testo(p, '#p-adesso .box:nth-child(2) .big'))); ok('prossima cosa già fatta barrata', !!(await p.$('#p-adesso .fatta')));
  ok('link pericoloso scartato', !(await p.$('a[href^="javascript"]'))); ok('vista ignota ignorata', !(await p.$('#v-z')));
  // campo e clic subito dopo: nessun clic perso
  await p.fill('#vincoli-0', 'Vincolo riscritto'); await p.click('#v-0-0-ok');
  ok('scrivo e clicco subito: valgono tutti e due', await p.$eval('#vincoli-0', e => e.value) === 'Vincolo riscritto' && await p.$eval('#v-0-0-ok', e => e.checked));
  await p.click('#annulla'); ok('annulla toglie solo l’ultima', !(await p.$eval('#v-0-0-ok', e => e.checked)) && await p.$eval('#vincoli-0', e => e.value) === 'Vincolo riscritto');
  await p.click('#ripeti'); ok('ripeti', await p.$eval('#v-0-0-ok', e => e.checked));
  await p.click('#piu-prossime'); await p.keyboard.type('Nuova A'); await p.keyboard.press('Enter'); await p.keyboard.type('Nuova B');
  ok('Invio aggiunge la riga dopo', (await p.$$('[id^=prossime-]')).length === 4); await p.click('#su-prossime-3'); ok('sposta su', await p.$eval('#prossime-2', e => e.value) === 'Nuova B');
  await p.click('#priorita-alta'); await p.click('#sess-piu'); await p.fill('#avvio', '2099-01-07T09:30'); ok('avvio futuro: Claude aspetta', /Claude parte il 7\/1\/2099 alle 09:30/.test(await testo(p, '#p-adesso'))); await p.fill('#avvio', '');
  await p.click('[data-a="apri-tutto"]'); await p.click('#dec-2'); await p.click('#d-2-no'); await p.fill('#d-2-nota', 'non serve: davvero'); await p.click('#dec-3'); await p.click('#d-3-prima'); await p.fill('#d-3-da', '2099-02-01T08:00');
  ok('decisione: il passo escluso sparisce dal programma', !/Terzo unico/.test(await testo(p, '#p-adesso .box:nth-child(2)'))); ok('decisione con data: in attesa', /Quarto unico \(1\/2\/2099 alle 08:00\)/.test(await p.$eval('#p-adesso', e => e.textContent)));
  await p.click('#porta-1-0'); ok('+ obiettivo', /Secondo A/.test(await p.$$eval('[data-c^="ob."]', l => l.map(e => e.value).join('|'))));
  await p.fill('#ind-output', 'Due righe\n## non è un titolo'); ok('conteggio modifiche', /\d+ modifiche non salvate/.test(await testo(p, '#p-barra')));
  if (FOTO) await p.screenshot({ path: FOTO + '/finto.png', fullPage: true });
  // ricaricamento con bozza
  await p.evaluate(() => { window.onbeforeunload = null; }); p.on('dialog', d => d.accept()); await p.reload(); await p.waitForSelector('#p-comando');
  ok('dopo un ricaricamento la bozza c’è', await p.$eval('#ind-output', e => e.value).then(v => v.startsWith('Due righe')) && /non salvate/.test(await testo(p, '#p-barra')));
  // rete assente, poi conflitto senza sovrapposizioni
  st.giu = true; await p.click('#salva'); await p.waitForFunction(() => /Non salvato/.test(document.getElementById('avviso').textContent)); ok('rete assente: le modifiche restano', await p.$eval('#ind-output', e => e.value).then(v => v.startsWith('Due righe'))); st.giu = false;
  st.scontro = md => md.replace('- **Manca:** la seconda parte.', '- **Manca:** scritto da Claude nel frattempo.');
  await p.click('#salva'); await p.waitForFunction(() => /Salvato su GitHub/.test(document.getElementById('avviso').textContent));
  let s = S.leggi(disco['progetti/finto.md']);
  ok('salvata: dati', s.fm.v.priorita === 'alta' && s.fm.v.sessioni_settimana === '3' && !('avvio' in s.fm.v) && s.vincoli[0] === 'Vincolo riscritto' && s.ind.prossime.join() === 'Cosa indicata da fare,Voce già chiusa,Nuova B,Nuova A' && s.ind.output === 'Due righe\n## non è un titolo');
  ok('salvata: decisioni', S.decisione(s, 'Terzo unico').nota === 'non serve: davvero' && S.decisione(s, 'Quarto unico').da === '2099-02-01T08:00'); ok('salvata: timbro', S.daRecepire(s)); ok('conflitto senza sovrapposizioni: unito', /scritto da Claude nel frattempo/.test(disco['progetti/finto.md']));
  ok('appunti di Claude conservati', /a metà: manca il controllo/.test(disco['progetti/finto.md'])); ok('dopo il salvataggio è tutto salvato', /Tutto salvato/.test(await testo(p, '#p-barra')) && /da recepire/.test(await testo(p, '#p-hero'))); ok('un solo commit', st.put.length === 1);
  // conflitto vero: scelta
  await p.fill('#vincoli-0', 'il mio'); st.scontro = md => md.replace('- Vincolo riscritto', '- quello di altri'); await p.click('#salva'); await p.waitForSelector('[data-a="tieni"]'); ok('conflitto vero: chiede, non sovrascrive', /quello di altri/.test(disco['progetti/finto.md']));
  await p.click('[data-a="tieni"]'); await p.waitForFunction(() => /Salvato su GitHub/.test(document.getElementById('avviso').textContent)); ok('tieni le mie', /- il mio/.test(disco['progetti/finto.md']));
  // viste
  await p.click('#cel-X1'); ok('griglia: dettaglio', /Prima/.test(await testo(p, '#det'))); await p.click('#det [data-cella="X2"]'); ok('griglia: collegata', /Seconda/.test(await testo(p, '#det'))); await p.click('[data-filtro="1"]'); ok('griglia: filtro', (await p.$$('.cel.dim')).length === 1);
  await p.click('a.torna'); await p.waitForSelector('#f-nuovo'); await p.fill('#np-t', 'Però è nuovo!'); await p.fill('#np-o', 'Un output'); await p.click('#f-nuovo .primo'); await p.waitForSelector('#p-comando'); s = S.leggi(disco['progetti/pero-e-nuovo.md'] || ''); ok('nuovo progetto', s.titolo === 'Però è nuovo!' && s.ind.output === 'Un output' && S.daRecepire(s));
  await p.goBack(); await p.waitForSelector('#elenco'); ok('indietro del browser', (await p.$$('.prg')).length === 4); await p.click('.prg[href="#/p/minimo"]'); await p.waitForSelector('#p-comando'); ok('scheda minima si apre', /Claude non ci lavora/.test(await testo(p, '#p-adesso')));
  ok('nessun errore JavaScript', !st.err.length); if (st.err.length) console.log(st.err); await cx.close();
  // token sbagliato
  ({ p, st, cx } = await apri(b, finti(), { viewport: { width: 390, height: 800 } })); await p.evaluate(() => { localStorage.setItem('pannello-token', 'scaduto'); }); await p.reload(); await p.waitForSelector('#login:not([hidden])'); ok('token scaduto: lo richiede', /non funziona più/.test(await testo(p, '#lmsg'))); await p.fill('#tok', 'buono'); await p.click('#f-login .primo'); await p.waitForSelector('.prg'); ok('nuovo token: entra', true); await cx.close();
  if (DATI) await Promise.all([[1280, 'light'], [390, 'dark'], [390, 'light'], [1280, 'dark']].map(async ([w, tema]) => {
    const disco = veri(), { p, st, cx } = await apri(b, disco, { viewport: { width: w, height: 900 }, colorScheme: tema }); await p.waitForSelector('.prg'); const nomi = Object.keys(disco).filter(k => k.startsWith('progetti/')).map(k => k.slice(9, -3)), prima = { ...disco };
    ok(`${w} ${tema}: tutte le schede`, (await p.$$('.prg')).length === nomi.length); ok(`${w}: panoramica nei bordi`, await largo(p)); if (FOTO) await p.screenshot({ path: `${FOTO}/pan-${w}-${tema}.png`, fullPage: true });
    for (const n of nomi) { await p.evaluate(x => { location.hash = '#/p/' + x; }, n); await p.waitForFunction(() => document.getElementById('p-comando')); await p.waitForTimeout(40); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); ok(`${n} ${w}: nei bordi`, await largo(p)); ok(`${n} ${w}: aprirla non la modifica`, /Tutto salvato/.test(await testo(p, '#p-barra')));
      const piccoli = await p.$$eval('button', l => l.filter(e => e.offsetParent && !e.classList.contains('cel') && (e.offsetHeight < 34 || e.offsetWidth < 34)).map(e => e.id || e.textContent)); ok(`${n} ${w}: bottoni toccabili ${piccoli.slice(0, 3)}`, !piccoli.length);
      if (FOTO && (process.env.FOTO_DI || '').split(',').includes(n)) { await p.waitForTimeout(200); await p.screenshot({ path: `${FOTO}/${n}-${w}-${tema}.png`, fullPage: true }); } }
    ok(`${w} ${tema}: nessuna scrittura`, !st.put.length && JSON.stringify(prima) === JSON.stringify(disco)); ok(`${w} ${tema}: nessun errore`, !st.err.length); if (st.err.length) console.log(st.err.slice(0, 3)); await cx.close();
  }));
  await b.close(); console.log(`${esiti.filter(Boolean).length} prove superate su ${esiti.length}`); process.exit(esiti.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
