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
  const cx = await b.newContext({ timezoneId: 'Europe/Rome', ...opz }), p = (await cx.newPage()), st = { err: [], put: [], scontro: null, giu: false };
  p.on('pageerror', e => st.err.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && st.err.push(m.text()));
  p.setDefaultTimeout(6000);
  const sha = {}; for (const k in disco) sha[k] = 1;
  await cx.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/ospite') return r.fulfill({ contentType: 'text/html', body: '<p>app</p>' }); if (u.host === 'pannello.test') { const f = path.join(R, u.pathname === '/' ? 'index.html' : u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] }) : r.fulfill({ status: 404 }); }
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
  await p.waitForSelector('#scena canvas'); const va = h => p.evaluate(x => { location.hash = x; }, h);
  ok('mappa: aspetta te conta voci, decisioni, branch', /^2\s/.test(await testo(p, '.oggi'))); ok('mappa: tre aree', (await p.$$('.ramo')).length === 3);
  await p.waitForTimeout(1000); const tocca = async id => { const q = await p.evaluate(i => __scena.punto(i), id), b = await p.locator('#scena canvas').boundingBox(); await p.mouse.click(b.x + q[0], b.y + q[1]); };
  await tocca('finto'); ok('mappa: toccare una torre la sceglie', /Progetto finto/.test(await testo(p, '#scelta'))); await tocca('finto'); await p.waitForSelector('#p-road'); ok('mappa: secondo tocco, si entra', /#\/p\/finto$/.test(p.url())); await p.goBack(); await p.waitForSelector('#albero');
  await p.click('.capo[href="#/a/prima-area"]'); await p.waitForSelector('.ramo li'); ok('area: elenco dei suoi progetti', (await p.$$('.ramo li')).length === 1 && /Prima area/.test(await testo(p, '.bric'))); await p.click('.bric a'); await p.waitForFunction(() => !document.querySelector('.ramo li')); ok('percorso in alto: si torna su', true);
  await p.click('#pianta'); await p.click('[aria-label="Gira a destra"]'); await p.fill('#salto', 'finto'); await p.press('#salto', 'Enter'); await p.waitForSelector('#p-road'); ok('vai a…', /#\/p\/finto$/.test(p.url())); await p.click('.fr >> nth=1'); await p.waitForFunction(() => !/finto$/.test(location.hash)); ok('progetto successivo', /#\/p\//.test(p.url()));
  await va('#/elenco'); await p.waitForSelector('.prg'); ok('elenco: 3 progetti', (await p.$$('.prg')).length === 3);
  ok('niente codice eseguito dalle schede', !(await p.evaluate(() => window.bucata)) && !(await p.$('.prg img')));
  await p.click('[data-area="Seconda area"]'); ok('filtro area', (await p.$$('.prg')).length === 1); await p.click('[data-area=""]');
  await p.selectOption('#mostra', 'fermi'); ok('filtro fermi', (await p.$$('.prg')).length === 1); await p.selectOption('#mostra', '');
  await p.fill('#q', 'minimo'); ok('cerca', (await p.$$('.prg')).length === 1); await p.fill('#q', '');
  await p.click('.prg[href="#/p/finto"]'); await p.waitForSelector('#v-tp', { state: 'attached' }); await p.waitForTimeout(1000);
  ok('una sezione alla volta', (await p.$$eval('[data-sez]', l => l.filter(e => !e.hidden).length)) === 1);
  ok('adesso: prima le tue prossime cose', /Cosa indicata da fare/.test(await testo(p, '#p-adesso .big'))); ok('prossima cosa già fatta barrata', !!(await p.$('#p-adesso .fatta')));
  ok('link pericoloso scartato', !(await p.$('a[href^="javascript"]'))); ok('vista ignota ignorata', !(await p.$('#v-z')));
  await p.click('#p-road details[data-i="0"] summary'); await tocca('g1'); ok('salita: toccare un gradino apre solo quel passo', (await p.$$eval('#p-road details[open][data-i]', l => l.map(e => e.dataset.i).join())) === '1');
  const tuttoAperto = () => p.evaluate(() => document.querySelectorAll('[data-sez=comando] details').forEach(d => d.open = true));
  await p.click('nav [data-luogo=comando]'); await tuttoAperto(); await p.waitForTimeout(60);
  // campo e clic subito dopo: nessun clic perso
  await p.fill('#vincoli-0', 'Vincolo riscritto'); await p.click('#v-0-0-ok');
  ok('scrivo e clicco subito: valgono tutti e due', await p.$eval('#vincoli-0', e => e.value) === 'Vincolo riscritto' && await p.$eval('#v-0-0-ok', e => e.checked));
  await p.click('#annulla'); ok('annulla toglie solo l’ultima', !(await p.$eval('#v-0-0-ok', e => e.checked)) && await p.$eval('#vincoli-0', e => e.value) === 'Vincolo riscritto');
  await p.click('#ripeti'); ok('ripeti', await p.$eval('#v-0-0-ok', e => e.checked));
  await p.click('#piu-prossime'); await p.keyboard.type('Nuova A'); await p.keyboard.press('Enter'); await p.keyboard.type('Nuova B');
  ok('Invio aggiunge la riga dopo', (await p.$$('[id^=prossime-]')).length === 4); await p.click('#su-prossime-3'); ok('sposta su', await p.$eval('#prossime-2', e => e.value) === 'Nuova B');
  await p.click('#priorita-alta'); await p.click('#sess-piu'); await p.fill('#avvio', '2099-01-07T09:30'); ok('avvio futuro: Claude aspetta', /Claude parte il 7\/1\/2099 alle 09:30/.test(await p.$eval('#p-adesso', e => e.textContent))); await p.fill('#avvio', '');
  await va('#/p/finto'); await p.click('#p-road details[data-i="2"] summary'); await p.click('#dec-2'); await p.click('#d-2-no'); await p.fill('#d-2-nota', 'non serve: davvero'); await p.click('#p-road details[data-i="3"] summary'); await p.click('#dec-3'); await p.click('#d-3-prima'); await p.fill('#d-3-da', '2099-02-01T08:00');
  ok('decisione: il passo escluso sparisce dal programma', !/Terzo unico/.test(await p.$eval('#p-adesso', e => e.textContent))); ok('decisione con data: in attesa', /Quarto unico \(1\/2\/2099 alle 08:00\)/.test(await p.$eval('#p-adesso', e => e.textContent)));
  await p.click('#p-road details[data-i="1"] summary'); await p.click('#porta-1-0'); ok('+ obiettivo', /Secondo A/.test(await p.$$eval('[data-c^="ob."]', l => l.map(e => e.value).join('|'))));
  await va('#/p/finto/comando'); await p.fill('#ind-output', 'Due righe\n## non è un titolo'); ok('conteggio modifiche', /\d+ modifiche non salvate/.test(await testo(p, '#p-barra')));
  if (FOTO) await p.screenshot({ path: FOTO + '/finto.png', fullPage: true });
  // ricaricamento con bozza
  await p.evaluate(() => { window.onbeforeunload = null; }); p.on('dialog', d => d.accept()); await p.reload(); await p.waitForSelector('#ind-output');
  ok('dopo un ricaricamento la bozza c’è', await p.$eval('#ind-output', e => e.value).then(v => v.startsWith('Due righe')) && /non salvate/.test(await testo(p, '#p-barra')));
  // rete assente, poi conflitto senza sovrapposizioni
  st.giu = true; await p.click('#salva'); await p.waitForFunction(() => /Non salvato/.test(document.getElementById('avviso').textContent)); ok('rete assente: le modifiche restano', await p.$eval('#ind-output', e => e.value).then(v => v.startsWith('Due righe'))); st.giu = false;
  st.scontro = md => md.replace('- **Manca:** la seconda parte.', '- **Manca:** scritto da Claude nel frattempo.');
  await p.click('#salva'); await p.waitForFunction(() => /Salvato su GitHub/.test(document.getElementById('avviso').textContent));
  let s = S.leggi(disco['progetti/finto.md']);
  ok('salvata: dati', s.fm.v.priorita === 'alta' && s.fm.v.sessioni_settimana === '3' && !('avvio' in s.fm.v) && s.vincoli[0] === 'Vincolo riscritto' && s.ind.prossime.join() === 'Cosa indicata da fare,Voce già chiusa,Nuova B,Nuova A' && s.ind.output === 'Due righe\n## non è un titolo');
  ok('salvata: decisioni', S.decisione(s, 'Terzo unico').nota === 'non serve: davvero' && S.decisione(s, 'Quarto unico').da === '2099-02-01T08:00'); ok('salvata: timbro', S.daRecepire(s)); ok('conflitto senza sovrapposizioni: unito', /scritto da Claude nel frattempo/.test(disco['progetti/finto.md']));
  ok('appunti di Claude conservati', /a metà: manca il controllo/.test(disco['progetti/finto.md'])); ok('dopo il salvataggio è tutto salvato', /Tutto salvato/.test(await p.$eval('#p-barra', e => e.textContent)) || await p.$eval('#p-barra', e => e.hidden)) && /da recepire/.test(await p.$eval('#p-hero', e => e.textContent)); ok('un solo commit', st.put.length === 1);
  // conflitto vero: scelta
  await tuttoAperto();
  await p.fill('#vincoli-0', 'il mio'); st.scontro = md => md.replace('- Vincolo riscritto', '- quello di altri'); await p.click('#salva'); await p.waitForSelector('[data-a="tieni"]'); ok('conflitto vero: chiede, non sovrascrive', /quello di altri/.test(disco['progetti/finto.md']));
  await p.click('[data-a="tieni"]'); await p.waitForFunction(() => /Salvato su GitHub/.test(document.getElementById('avviso').textContent)); ok('tieni le mie', /- il mio/.test(disco['progetti/finto.md']));
  // viste
  await p.click('nav [data-luogo=v-gr]'); await p.waitForFunction(() => !document.getElementById('v-gr').hidden); ok('vista: solo la sua linguetta', await p.$eval('#v-tp', e => e.hidden) && !(await p.$eval('#v-br', e => e.hidden)));
  await p.click('#cel-X1'); ok('griglia: dettaglio', /Prima/.test(await testo(p, '#det'))); await p.click('#det [data-cella="X2"]'); ok('griglia: collegata', /Seconda/.test(await testo(p, '#det'))); await p.click('[data-filtro="1"]'); ok('griglia: filtro', (await p.$$('.cel.dim')).length === 1);
  
  // piano dei giorni
  await va('#/p/finto'); await p.click('#p-road details[data-i="1"] summary'); await p.click('#pian-1-0'); await p.waitForSelector('#modulo'); ok('pianifica dal passo', /Secondo A/.test(await p.$eval('#mv-t', e => e.value)) && await p.$eval('#mv-p', e => e.value) === 'finto');
  const g0 = await p.$eval('#mv-g', e => e.value); await p.click('#vs-copia'); ok('ripeti domani', await p.$eval('#mv-g', e => e.value) > g0); await p.click('#mv-c-mac'); await p.fill('#mv-t', 'Lavoro del Mac'); await p.click('[data-a=chiudivoce]'); ok('piano: due lavori fissati', (await p.$$('.lav.fissa[data-voce]')).length >= 1);
  ok('chiudo subito dopo aver scritto: il clic vale', !(await p.$('#modulo')));
  await p.click('details[data-g=chi] summary'); await p.click('#co-cattivo-auto'); ok('auto: si sceglie', await p.$eval('#co-cattivo-auto', e => e.getAttribute('aria-pressed')) === 'true'); await p.click('#co-cattivo-mac'); ok('carico: due account', (await p.$$('.carico > div')).length === 2); await p.click('details[data-g=orari] summary'); await p.fill('#co-0', '9.05, 21:00'); await p.press('#co-0', 'Tab'); ok('orari', await p.$eval('#co-0', e => e.value) === '09:05, 21:00'); await p.fill('#co-0', 'presto'); await p.press('#co-0', 'Tab'); ok('orario sbagliato rifiutato', await p.$eval('#co-0', e => e.value) === '09:05, 21:00');
  const gm = (await p.$$eval('[id^=tm-]:not([disabled])', l => l.at(-1).id)); await p.click('#' + gm); disco['piano.json'] = JSON.stringify({ voci: [{ id: 'c1', g: g0, c: 'browser', p: 'minimo', t: 'di Claude' }] });
  await p.click('#salvapiano'); await p.waitForFunction(() => /Piano salvato/.test(document.getElementById('avviso').textContent)); let pn = JSON.parse(disco['piano.json']);
  ok('piano salvato e unito con quello di Claude', pn.voci.length === 3 && pn.voci.some(v => v.c === 'mac' && v.t === 'Lavoro del Mac') && pn.voci.some(v => v.id === 'c1') && pn.progetti.cattivo === 'mac' && Object.keys(pn.turni).length === 1 && pn.conti[0].orari[0] === '09:05'); ok('piano: niente codice eseguito', !(await p.evaluate(() => window.bucata)));
  disco['sveglia.json'] = '{"quando":"","prova":true,"pr":1}'; await p.click('#suona'); ok('fai partire: dice cosa parte', (await testo(p, '.suona')).length > 60); await p.click('[data-a=suonano]'); ok('fai partire: si può rinunciare', JSON.parse(disco['sveglia.json']).prova === true); await p.click('#suona'); st.giu = true; await p.click('#suonasi'); await p.waitForFunction(() => /Non partito/.test(document.getElementById('avviso').textContent)); st.giu = false; await p.click('#suona'); await p.click('#suonasi'); await p.waitForFunction(() => /svegliato/.test(document.querySelector('.suona').textContent)); const sv = JSON.parse(disco['sveglia.json']); ok('fai partire: sveglia scritta', sv.prova === false && sv.pr === 1 && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(sv.quando) && st.put.at(-1) === 'pannello: fai partire ora');
  await p.reload(); await p.waitForSelector('#suona'); await p.click('#suona'); await p.click('#su-mac'); ok('mac non collegato: non parte', await p.$eval('#suonasi', e => e.disabled) && /guardiano/.test(await testo(p, '.suona')));
  disco['stato-mac.json'] = JSON.stringify({ visto: new Date().toISOString(), turno: { quando: '2026-12-23T10:00', perche: 'prova', esito: 'riuscito' } }); await p.reload(); await p.waitForSelector('#suona'); ok('mac collegato: si vede', /collegato.*riuscito/s.test(await testo(p, '.conto.k1 .chiC'))); await p.click('#suona'); await p.click('#su-mac'); await p.click('#suonasi'); await p.waitForFunction(() => /inviata al Mac/.test(document.querySelector('.suona').textContent)); ok('mac svegliato con il suo file', /^\d{4}/.test(JSON.parse(disco['sveglia-mac.json']).quando));
  await va('#/nuovo'); await p.waitForSelector('#f-nuovo'); await p.fill('#np-t', 'Però è nuovo!'); await p.fill('#np-o', 'Un output'); await p.click('#f-nuovo .primo'); await p.waitForSelector('#p-comando', { state: 'attached' }); s = S.leggi(disco['progetti/pero-e-nuovo.md'] || ''); ok('nuovo progetto', s.titolo === 'Però è nuovo!' && s.ind.output === 'Un output' && S.daRecepire(s));
  await p.goBack(); await p.waitForSelector('#f-nuovo'); ok('indietro del browser', true); await va('#/elenco'); await p.waitForSelector('.prg'); ok('elenco: ora 4', (await p.$$('.prg')).length === 4); await p.click('.prg[href="#/p/minimo"]'); await p.waitForSelector('#p-adesso'); ok('scheda minima si apre', /Claude non ci lavora/.test(await testo(p, '#p-adesso')));
  ok('nessun errore JavaScript', !st.err.length); if (st.err.length) console.log(st.err); await cx.close();
  // token sbagliato
  // dentro l'app del second brain: stessa origine, token dell'app
  ({ p, st, cx } = await apri(b, finti(), { viewport: { width: 1000, height: 800 } })); await p.waitForSelector('#scena canvas');
  await p.goto('https://pannello.test/ospite'); await p.evaluate(() => { sessionStorage.senza = 1; localStorage.removeItem('pannello-token'); sessionStorage.setItem('2b-app:accesso', '{"token":"buono"}'); document.body.innerHTML = '<iframe style="width:900px;height:700px" src="/?app=2b&accesso=app"></iframe>'; });
  const fr = p.frameLocator('iframe'); await fr.locator('#scena canvas').waitFor(); await fr.locator('nav [data-luogo=nuovo]').click(); await fr.locator('#f-nuovo').waitFor(); ok('nell’app: usa il suo token e non offre di scollegarlo', await fr.locator('[data-a=esci]').count() === 0); await cx.close();
  ({ p, st, cx } = await apri(b, finti(), { viewport: { width: 390, height: 800 } })); await p.evaluate(() => { localStorage.setItem('pannello-token', 'scaduto'); }); await p.reload(); await p.waitForSelector('#login:not([hidden])'); ok('token scaduto: lo richiede', /non funziona più/.test(await testo(p, '#lmsg'))); await p.fill('#tok', 'buono'); await p.click('#f-login .primo'); await p.waitForSelector('#scena canvas'); ok('nuovo token: entra', true); await cx.close();
  if (DATI) await Promise.all([[1280, 'light'], [390, 'dark'], [390, 'light'], [1280, 'dark']].map(async ([w, tema]) => {
    const disco = veri(), { p, st, cx } = await apri(b, disco, { viewport: { width: w, height: 900 }, colorScheme: tema }); await p.waitForSelector('#scena canvas'); for (const h of ['#/', '#/piano', '#/te', '#/claude', '#/nuovo', '#/elenco']) { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(120); ok(`${w} ${h}: nei bordi`, await largo(p)); } await p.waitForSelector('.prg'); const nomi = Object.keys(disco).filter(k => k.startsWith('progetti/')).map(k => k.slice(9, -3)), prima = { ...disco };
    ok(`${w} ${tema}: tutte le schede`, (await p.$$('.prg')).length === nomi.length); ok(`${w}: panoramica nei bordi`, await largo(p)); if (FOTO) await p.screenshot({ path: `${FOTO}/pan-${w}-${tema}.png`, fullPage: true });
    for (const n of nomi) { await p.evaluate(x => { location.hash = '#/p/' + x; }, n); await p.waitForFunction(x => document.getElementById('p-comando') && location.hash.endsWith('/' + x), n); await p.waitForTimeout(40); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); ok(`${n} ${w}: nei bordi`, await largo(p)); ok(`${n} ${w}: aprirla non la modifica`, await p.$eval('#p-barra', e => e.hidden)); const sz = await p.$$eval('nav [data-luogo]', l => l.map(e => e.dataset.luogo)); for (const z of sz.slice(1)) { await p.evaluate(x => { location.hash = x; }, `#/p/${n}/${z}`); await p.waitForTimeout(25); ok(`${n}/${z} ${w}: nei bordi`, await largo(p)); }
      const piccoli = await p.$$eval('button', l => l.filter(e => e.offsetParent && !e.classList.contains('cel') && (e.offsetHeight < 34 || e.offsetWidth < 34)).map(e => e.id || e.textContent)); ok(`${n} ${w}: bottoni toccabili ${piccoli.slice(0, 3)}`, !piccoli.length);
      if (FOTO && (process.env.FOTO_DI || '').split(',').includes(n)) { await p.waitForTimeout(200); await p.screenshot({ path: `${FOTO}/${n}-${w}-${tema}.png`, fullPage: true }); } }
    ok(`${w} ${tema}: nessuna scrittura`, !st.put.length && JSON.stringify(prima) === JSON.stringify(disco)); ok(`${w} ${tema}: nessun errore`, !st.err.length); if (st.err.length) console.log(st.err.slice(0, 3)); await cx.close();
  }));
  await b.close(); console.log(`${esiti.filter(Boolean).length} prove superate su ${esiti.length}`); process.exit(esiti.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
