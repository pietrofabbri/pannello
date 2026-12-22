(function () {
'use strict';
const S = self.Scheda, V = self.Viste, { esc, inl } = V, $ = id => document.getElementById(id);
const REPO = 'pietrofabbri/supervisione', GH = 'https://github.com/', API = `https://api.github.com/repos/${REPO}/contents/`;
const PRI = { alta: ['Alta', 'Claude la prende per prima, fino al tetto di sessioni.'], media: ['Media', 'Si lavora dopo i progetti ad alta priorità.'], bassa: ['Bassa', 'Solo se avanza tempo nella settimana.'], ferma: ['Ferma', 'Nessun lavoro finché non la riattivi.'] };
const DEL = { piena: ['Piena', 'Claude lavora su un branch e chiude da sé solo testi e documenti a rischio nullo.'], 'su-branch': ['Su branch', 'Claude lavora su un branch, unisci tu.'], 'solo-proposte': ['Proposte', 'Claude scrive solo proposte e analisi.'], no: ['No', 'Claude non tocca il progetto.'] };
const DEC = { prima: 'Prima', normale: 'Da decidere', dopo: 'Dopo', no: 'Lascia perdere', fatto: 'Già fatto' };
const CHI = { claude: 'Claude', pietro: 'Io', auto: 'Auto' };
const FONTE = { indicata: 'l’hai chiesta tu', prima: 'l’hai messa prima', seguito: 'passo successivo', obiettivo: 'dai tuoi obiettivi', dopo: 'l’hai messa dopo' };
// Aperta dentro l'app del second brain (stessa origine, ?app=2b): usa il suo accesso, che non viene copiato, e i link esterni si aprono fuori.
const DENTRO = new URLSearchParams(location.search).get('app') === '2b' && self !== parent;
let token = null, schede = {}, bozze = {}, extra = null, storia = {}, vistePrg = {}, nomiViste = [];
let tokenApp = false;   // il token è quello dell'app che ospita la pagina
let filtro = { area: '', testo: '', mostra: '' }, decAperta = null, aperti = new Set(), stVista = { sel: null, filtro: '' }, disegnato = null, salvando = false;

/* ---------- utilità ---------- */
const roma = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Rome' }).replace(' ', 'T').slice(0, 16);
const quando = d => { if (!d) return ''; const [g, o] = d.split('T'), [y, m, x] = g.split('-'); return `${+x}/${+m}${y !== roma().slice(0, 4) ? '/' + y : ''}${o ? ' alle ' + o.slice(0, 5) : ''}`; };
const futura = d => !!d && d > roma().slice(0, d.length);
const nudo = t => t.replace(/\*\*(.+?)\*\*.*/, '$1').replace(/[:,.]$/, '');
const giorni = d => Math.round((new Date(roma().slice(0, 10)) - new Date(d)) / 864e5);
const da = n => n === 0 ? 'oggi' : n === 1 ? 'ieri' : `${n} giorni fa`;
const area = n => extra?.progetti?.[n]?.area || 'Senza area';
const areaVar = n => { const i = (extra?.aree || []).indexOf(area(n)); return `var(--a${i < 0 || i > 5 ? 9 : i})`; };
const slug = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0)));
const b64enc = s => { let t = ''; new TextEncoder().encode(s).forEach(x => t += String.fromCharCode(x)); return btoa(t); };
let tAvviso;
function avvisa(t, azioni = '') { clearTimeout(tAvviso); $('avviso').innerHTML = esc(t) + (azioni ? `<br>${azioni}` : ''); if (!azioni) tAvviso = setTimeout(() => $('avviso').innerHTML = '', 6000); }
const anello = (q, r, testo = '') => { const L = 2 * Math.PI * r, d = 2 * r + 6; return `<svg viewBox="0 0 ${d} ${d}" width="${d}" height="${d}" aria-hidden="true"><circle cx="${d / 2}" cy="${d / 2}" r="${r}" fill="none" stroke="currentColor" opacity=".18" stroke-width="5"/>${q > 0 ? `<circle cx="${d / 2}" cy="${d / 2}" r="${r}" fill="none" stroke="var(--c)" stroke-width="5" stroke-dasharray="${L * q} ${L}" transform="rotate(-90 ${d / 2} ${d / 2})"/>` : ''}</svg>${testo ? `<span>${testo}</span>` : ''}`; };

/* ---------- GitHub ---------- */
async function gh(path, opt = {}) {
  let r;
  try { r = await fetch(API + path, { ...opt, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } }); }
  catch (e) { throw Object.assign(new Error('GitHub non raggiungibile, controlla la connessione'), { status: 0 }); }
  if (!r.ok) throw Object.assign(new Error({ 401: 'token non valido o scaduto', 403: 'il token non ha il permesso, o troppe richieste: riprova tra poco', 404: 'file non trovato: il token vede la repo supervisione?' }[r.status] || 'GitHub risponde errore ' + r.status), { status: r.status });
  return r.json();
}
const file = async p => { const x = await gh(p); return { sha: x.sha, testo: b64dec(x.content) }; };
const manda = (n, md, sha, msg) => gh(`progetti/${n}.md`, { method: 'PUT', body: JSON.stringify({ message: msg, content: b64enc(md), ...(sha ? { sha } : {}) }) });

async function carica() {
  const facoltativo = p => file(p).then(x => JSON.parse(x.testo)).catch(e => { if (e.status === 401) throw e; return null; });
  const [elenco, p, st, vs] = await Promise.all([gh('progetti'), facoltativo('pannello.json'), facoltativo('storia.json'), gh('viste').catch(() => [])]);
  extra = p; storia = st || {}; nomiViste = vs.map(f => f.name.replace(/\.json$/, '')); vistePrg = {};
  const lette = await Promise.all(elenco.filter(f => f.name.endsWith('.md')).map(async f => { const x = await file('progetti/' + f.name); return [f.name.slice(0, -3), { sha: x.sha, md: x.testo, s: S.leggi(x.testo) }]; }));
  schede = Object.fromEntries(lette);
  recupera();
}

/* ---------- bozze: le modifiche non salvate sopravvivono a un ricaricamento ---------- */
function bozza(n) { return bozze[n] || (bozze[n] = { base: schede[n].md, sha: schede[n].sha, s: S.leggi(schede[n].md), undo: [], redo: [], campo: null }); }
const viva = n => bozze[n] ? bozze[n].s : schede[n].s;
const sporca = n => !!bozze[n] && S.scrivi(bozze[n].s) !== bozze[n].base;
function ribasa(b, md, sha) { const x = S.leggi(md); b.base = md; b.sha = sha; b.s.orig = x.orig; b.s.fm0 = x.fm0; b.s.front = x.front; b.s.fm.ordine = x.fm.ordine; b.s.fm.v = { ...x.fm.v, ...Object.fromEntries(S.META.filter(k => b.s.fm.v[k] !== undefined).map(k => [k, b.s.fm.v[k]])) }; b.s.sez = x.sez; b.s.testa = x.testa; b.s.roadmap = x.roadmap; }
function conserva() { try { const o = {}; for (const n in bozze) if (sporca(n)) o[n] = { base: bozze[n].base, md: S.scrivi(bozze[n].s) }; Object.keys(o).length ? sessionStorage.setItem('pannello-bozze', JSON.stringify(o)) : sessionStorage.removeItem('pannello-bozze'); } catch (e) {} }
function recupera() {
  let o = {}; try { o = JSON.parse(sessionStorage.getItem('pannello-bozze') || '{}'); } catch (e) {}
  bozze = {}; const persi = [];
  for (const n in o) { if (!schede[n]) continue; const r = S.unisci(o[n].base, S.leggi(o[n].md), schede[n].md); bozza(n).s = r.scheda; if (r.conflitti.length) persi.push(schede[n].s.titolo); }
  if (persi.length) avvisa(`${persi.join(', ')}: la scheda è cambiata su GitHub mentre la modificavi. Ho tenuto le tue modifiche: controllale prima di salvare.`);
}

/* ---------- modifiche ---------- */
const foto = s => JSON.stringify({ m: Object.fromEntries(S.META.map(k => [k, s.fm.v[k] ?? null])), o: s.obiettivi, v: s.vincoli, i: s.ind });
function metti(s, k, x) { if (x === null || (x === '' && !s.fm.ordine.includes(k))) delete s.fm.v[k]; else s.fm.v[k] = x; }
function rimetti(s, js) { const x = JSON.parse(js); S.META.forEach(k => metti(s, k, x.m[k])); s.obiettivi = x.o; s.vincoli = x.v; s.ind = x.i; }
const P = () => rotta().n;
function cambia(f, fuoco) { const b = bozza(P()); b.undo.push(foto(b.s)); b.redo = []; b.campo = null; f(b.s); disegnaModificabili(); if (fuoco && $(fuoco)) $(fuoco).focus(); }
function ritocca(campo, f) { const b = bozza(P()); if (b.campo !== campo) { b.undo.push(foto(b.s)); b.redo = []; b.campo = campo; } f(b.s); aggiorna(); }   // mentre si scrive: i campi non si ridisegnano
function passo(da_, a) { const b = bozza(P()); if (!b[da_].length) return; b[a].push(foto(b.s)); rimetti(b.s, b[da_].pop()); b.campo = null; disegnaModificabili(); }
function decidi(s, t, campo, val) { let d = s.ind.decisioni.find(x => x.t === t); if (!d) { d = { t, stato: 'normale', nota: '', seguito: false, da: '', ...(S.decisione(s, t) || {}), t }; s.ind.decisioni = s.ind.decisioni.filter(x => x !== S.decisione(s, t)); s.ind.decisioni.push(d); } d[campo] = val; if (campo !== 'nota' && campo !== 'da') s.ind.decisioni = s.ind.decisioni.filter(S.utile); }

function differenze(n) {
  const a = S.leggi(bozze[n].base), s = S.leggi(S.scrivi(bozze[n].s)), out = [], J = JSON.stringify;
  for (const k of S.META) if ((a.fm.v[k] || '') !== (s.fm.v[k] || '')) out.push(`${k.replace('_', ' ')}: ${a.fm.v[k] || 'vuoto'} → ${s.fm.v[k] || 'vuoto'}`);
  const tA = a.obiettivi.map(o => o.titolo), tB = s.obiettivi.map(o => o.titolo);
  tB.filter(t => !tA.includes(t)).forEach(t => out.push(`obiettivo nuovo: ${t}`)); tA.filter(t => !tB.includes(t)).forEach(t => out.push(`obiettivo tolto: ${t}`));
  s.obiettivi.forEach(o => { const p = a.obiettivi.find(x => x.titolo === o.titolo); if (p && p.fq !== o.fq) out.push(`output atteso di «${o.titolo}»`); });
  const vA = a.obiettivi.flatMap(o => o.voci), vB = s.obiettivi.flatMap(o => o.voci);
  vB.filter(v => !vA.some(w => w.t === v.t)).forEach(v => out.push(`voce nuova: ${v.t}`)); vA.filter(v => !vB.some(w => w.t === v.t)).forEach(v => out.push(`voce tolta: ${v.t}`));
  vB.forEach(v => { const w = vA.find(x => x.t === v.t); if (w && w.fatto !== v.fatto) out.push(`${v.fatto ? 'fatta' : 'riaperta'}: ${v.t}`); if (w && w.chi !== v.chi) out.push(`${v.t}: la fa ${CHI[v.chi]}`); });
  if (a.ind.output !== s.ind.output) out.push('output atteso del progetto'); if (a.ind.note !== s.ind.note) out.push('note generali');
  if (J(a.ind.prossime) !== J(s.ind.prossime)) out.push(`prossime cose: ${a.ind.prossime.length} → ${s.ind.prossime.length}`);
  s.ind.decisioni.filter(d => !a.ind.decisioni.some(x => J(x) === J(d))).forEach(d => out.push(`«${d.t.slice(0, 60)}${d.t.length > 60 ? '…' : ''}» → ${DEC[d.stato].toLowerCase()}${d.seguito ? ', poi i successivi' : ''}${d.da ? ', dal ' + quando(d.da) : ''}${d.nota ? ', con nota' : ''}`));
  a.ind.decisioni.filter(d => !s.ind.decisioni.some(x => x.t === d.t)).forEach(d => out.push(`«${d.t.slice(0, 60)}» → di nuovo da decidere`));
  if (J(a.vincoli) !== J(s.vincoli)) out.push(`vincoli: ${a.vincoli.length} → ${s.vincoli.length}`);
  return out.length ? out : ['ordine cambiato'];
}

async function salva(n, tentativo = 0) {
  if (salvando && !tentativo) return; salvando = true; aggiorna();
  const b = bozze[n], timbro = new Date().toISOString().slice(0, 16) + 'Z', md = S.scrivi(b.s, timbro);
  try {
    const r = await manda(n, md, b.sha, `pannello: ${b.s.titolo} aggiornato dalla pagina`);
    schede[n] = { sha: r.content.sha, md, s: S.leggi(md) }; ribasa(b, md, r.content.sha);
    avvisa('Salvato su GitHub. Claude lo recepisce al prossimo turno, prima di ogni altro lavoro.');
  } catch (e) {
    if ((e.status === 409 || e.status === 422) && tentativo < 2) {
      try {
        const x = await file(`progetti/${n}.md`), r = S.unisci(b.base, b.s, x.testo);
        schede[n] = { sha: x.sha, md: x.testo, s: S.leggi(x.testo) }; b.s = r.scheda; b.base = x.testo; b.sha = x.sha; b.undo = []; b.redo = [];
        if (!r.conflitti.length) return await salva(n, tentativo + 1);
        avvisa(`Nel frattempo su GitHub sono cambiati anche: ${r.conflitti.join(', ')}. Quali tieni?`, `<button data-a="tieni" data-n="${esc(n)}">Le mie</button><button data-a="scarta" data-n="${esc(n)}">Quelle su GitHub</button>`);
      } catch (e2) { avvisa('Non salvato: ' + e2.message + '. Le modifiche restano qui.'); }
    } else avvisa('Non salvato: ' + e.message + '. Le modifiche restano qui.');
  } finally { salvando = false; if (P() === n) disegnaProgetto(n, true); }
}

/* ---------- cosa aspetta Pietro ---------- */
// «rivedere e unire» non si conta due volte: se c'è il branch, parla il branch
const attende = (s, n) => s.obiettivi.flatMap(o => o.voci.filter((v, i) => v.chi === 'pietro' && !v.fatto && o.voci.slice(0, i).every(w => w.fatto || w.chi === 'auto')).map(v => ({ t: v.t, o: o.titolo }))).filter(v => !(n && /^rivedere e unire/i.test(v.t) && revisioni(n).length));
const revisioni = n => (extra?.revisioni || []).filter(r => r[0] === n);
const linkRev = ([, repo, b]) => `<a href="${GH}pietrofabbri/${esc(repo)}/compare/${b.split('/').map(encodeURIComponent).join('/')}" rel="noreferrer">${esc(repo)} · ${esc(b)}</a>`;
const lista = (a, vuoto, n = 5, tag = 'ul') => !a.length ? `<p>${vuoto}</p>` : `<${tag}>${a.slice(0, n).map(x => `<li>${x}</li>`).join('')}</${tag}>${a.length > n ? `<details class="piu"><summary>Mostra altri ${a.length - n}</summary><${tag}${tag === 'ol' ? ` start="${n + 1}"` : ''}>${a.slice(n).map(x => `<li>${x}</li>`).join('')}</${tag}></details>` : ''}`;
const linkP = (n, t) => `<a href="#/p/${esc(n)}"><b>${esc(t || (schede[n] ? viva(n).titolo : n))}</b></a>`;

/* ---------- panoramica ---------- */
function settimane(n, k = 8) {
  const c = storia[n]?.commit || [], out = Array(k).fill(0), oggi = roma().slice(0, 10);
  c.forEach(x => { const s = Math.floor((new Date(oggi) - new Date(x[0])) / 6048e5); if (s >= 0 && s < k) out[k - 1 - s]++; });
  return out;
}
function scintilla(n) {
  const r = storia[n]?.repo || []; if (r.length && r.every(x => x.riservata)) return 'repo riservata: attività non mostrata';
  const w = settimane(n), M = Math.max(...w, 1), tot = w.reduce((a, b) => a + b, 0);
  const tronca = r.some(x => x.dal && giorni(x.dal) < 56);
  return `<svg width="104" height="28" role="img" aria-label="Commit nelle ultime 8 settimane: ${w.join(', ')}">${w.map((v, i) => { const h = v ? Math.max(3, v / M * 27) : 2; return `<rect x="${i * 13}" y="${28 - h}" width="11" height="${h}" rx="2" fill="${v ? 'var(--c)' : 'currentColor'}" opacity="${v ? 1 : .25}"/>`; }).join('')}</svg><span>${tronca ? 'almeno ' : ''}${tot} commit in 8 settimane</span>`;
}
function carta(n) {
  const s = viva(n), v = s.fm.v, x = extra?.progetti?.[n] || {}, a = S.avanzamento(s), pr = S.programma(s, roma()).find(y => !y.attesa), att = attende(s, n).length + revisioni(n).length;
  return `<a class="prg ${v.priorita === 'ferma' ? 'ferma' : ''}" href="#/p/${esc(n)}" style="--c:${areaVar(n)}">
    <span class="anello" title="${a.fatte} voci fatte su ${a.tot}">${anello(a.tot ? a.fatte / a.tot : 0, 21, `${a.fatte}/${a.tot}`)}</span>
    <span><b>${esc(s.titolo)}</b><span class="met"><span><i style="background:var(--${PRI[v.priorita] ? v.priorita : 'ferma'})"></i>${esc((PRI[v.priorita] || ['?'])[0].toLowerCase())}</span>${x.ultimo_commit ? `<span>${da(giorni(x.ultimo_commit))}</span>` : ''}${v.scadenza ? `<span>entro il ${esc(quando(v.scadenza))}</span>` : ''}</span>
    <span class="met">${sporca(n) ? '<span class="tag flag">non salvata</span>' : ''}${S.daRecepire(schede[n].s) ? '<span class="tag flag">✎ da recepire</span>' : ''}${x.stato_vecchio ? '<span class="tag">↻ da aggiornare</span>' : ''}${futura(v.avvio) ? `<span class="tag">parte il ${esc(quando(v.avvio))}</span>` : ''}${att ? `<span class="tag">aspetta te: ${att}</span>` : ''}</span></span>
    <p>${v.priorita === 'ferma' || v.delega === 'no' ? 'In pausa: Claude non ci lavora.' : pr ? `<b>Poi:</b> ${inl(pr.t)}` : 'Niente di deciso: apri e scegli dalla roadmap.'}</p><span class="sp">${scintilla(n)}</span></a>`;
}
function visibili() {
  const q = filtro.testo.toLowerCase();
  return Object.keys(schede).filter(n => (!filtro.area || area(n) === filtro.area) && (!q || (viva(n).titolo + ' ' + schede[n].md).toLowerCase().includes(q)) &&
    ({ te: () => attende(viva(n), n).length + revisioni(n).length > 0, rec: () => S.daRecepire(schede[n].s), fermi: () => (extra?.progetti?.[n]?.giorni ?? 0) > 30 }[filtro.mostra] || (() => true))())
    .sort((a, b) => Object.keys(PRI).indexOf(viva(a).fm.v.priorita) - Object.keys(PRI).indexOf(viva(b).fm.v.priorita) || viva(a).titolo.localeCompare(viva(b).titolo, 'it'));
}
function disegnaElenco() {
  const v = visibili(), aree = [...new Set([...(extra?.aree || []), 'Senza area'])];
  $('elenco').innerHTML = aree.map(a => { const l = v.filter(n => area(n) === a); return l.length ? `<div class="area" style="--c:${areaVar(l[0])}"><h3><i></i>${esc(a)} <small>${l.length} progetti</small></h3><div class="prgs">${l.map(carta).join('')}</div></div>` : ''; }).join('') || '<p>Nessun progetto corrisponde. Togli un filtro.</p>';
  document.querySelectorAll('[data-area]').forEach(b => b.setAttribute('aria-pressed', b.dataset.area === filtro.area));
}
function disegnaPanoramica() {
  const nomi = Object.keys(schede), dec = extra?.decisioni || [], rev = extra?.revisioni || [];
  const att = nomi.flatMap(n => attende(viva(n), n).map(v => `${linkP(n)}: ${inl(v.t)} <span class="hint">(${esc(v.o)})</span>`)), rec = nomi.filter(n => S.daRecepire(schede[n].s)), tot = att.length + dec.length + rev.length;
  const sett = (extra?.settimana || []).map(r => { const [d, p, ...e] = r.split(' · '); return `${esc(quando(d))}, ${schede[p] ? linkP(p) + ': ' : ''}${inl(e.join(' · '))}`; });
  const attivi = nomi.filter(n => (extra?.progetti?.[n]?.giorni ?? 999) <= 14).length, voci = nomi.map(n => S.avanzamento(viva(n)));
  document.title = 'Pannello dei progetti';
  $('app').innerHTML = `<header class="hero band"><div class="in hgrid"><div><h1>I tuoi progetti</h1><p class="lead">Cosa sono, a che punto sono, cosa viene dopo. Apri un progetto per decidere cosa fa Claude.</p></div>
    <div class="cifre"><div><b>${nomi.length}</b><span>progetti</span></div><div><b>${attivi}</b><span>con lavoro negli ultimi 14 giorni</span></div><div><b>${tot}</b><span>cose aspettano te</span></div><div><b>${voci.reduce((a, x) => a + x.fatte, 0)}/${voci.reduce((a, x) => a + x.tot, 0)}</b><span>voci degli obiettivi fatte</span></div></div></div></header>
  <main><section class="band"><div class="in"><div class="tre">
    <div class="box"><h3>Aspetta te <span class="conta">${tot}</span></h3>${lista([...att, ...dec.map(inl)], 'Niente da decidere.', 4)}${rev.length ? `<details class="piu"><summary>${rev.length} lavori di Claude da rivedere</summary><ul>${rev.map(r => `<li>${linkP(r[0])}: ${linkRev(r)}</li>`).join('')}</ul></details>` : ''}</div>
    <div class="box"><h3>Prossimi lavori di Claude</h3>${rec.length ? `<p><span class="tag flag">✎ prima di tutto</span> recepisce le tue modifiche a ${rec.map(n => linkP(n)).join(', ')}.</p>` : ''}${lista((extra?.lavori || []).map(([n, t, d]) => `${linkP(n)}: ${inl(t)}`), 'Niente in programma.', 4, 'ol')}</div>
    <div class="box"><h3>Fatto da Claude in 7 giorni</h3>${lista(sett, 'Nessuna sessione.', 4)}</div></div></div></section>
  <section class="band fondo" id="progetti"><div class="in"><h2>Progetti</h2>
    <div class="cerca"><input id="q" type="search" placeholder="Cerca in titoli e schede" aria-label="Cerca" value="${esc(filtro.testo)}"><select id="mostra" aria-label="Mostra">${[['', 'Tutti'], ['te', 'Aspettano te'], ['rec', 'Da recepire'], ['fermi', 'Fermi da oltre 30 giorni']].map(([k, t]) => `<option value="${k}"${filtro.mostra === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="filtri"><button data-area="">Tutte le aree</button>${(extra?.aree || []).map((a, i) => `<button data-area="${esc(a)}" style="--c:var(--a${i > 5 ? 9 : i})"><i></i>${esc(a)}</button>`).join('')}</div><div id="elenco"></div></div></section>
  <section class="band"><div class="in"><h2>Nuovo progetto</h2><p class="lead">Bastano un nome e cosa vuoi ottenere: al turno dopo Claude lo studia e scrive descrizione, stato dell'arte e roadmap.</p>
    <form id="f-nuovo" class="stretto"><label class="lbl" for="np-t">Nome</label><input id="np-t" maxlength="80"><label class="lbl" for="np-o">Output atteso: cosa deve esistere alla fine</label><textarea id="np-o"></textarea><p><button class="primo">Crea la scheda</button></p></form>
    <p class="hint">${extra ? `Dati calcolati il ${esc(quando(extra.oggi))}. ` : 'Dati calcolati non disponibili. '}Schede lette ora da GitHub.</p><p><button data-a="ricarica">Ricarica</button>${tokenApp ? '' : ' <button data-a="esci">Scollega questo browser</button>'}</p></div></section></main>`;
  disegnaElenco(); disegnato = '';
}

/* ---------- progetto ---------- */
const testoSez = (s, k) => (s.sez.find(z => z.k === k)?.raw || '').split('\n').slice(1).join('\n');
function md(t) {
  let h = '', ap = '', par = [];
  const chiudi = () => { if (par.length) { h += `<p>${inl(par.join(' '))}</p>`; par = []; } }, fine = () => { if (ap) { h += `</${ap}>`; ap = ''; } };
  for (const r of t.split('\n')) {
    if (/^\s*<!--/.test(r)) continue;
    const m = r.match(/^\s*(?:([-*])|\d+\.)\s+(.*)/), tit = r.match(/^#{3,}\s+(.*)/);
    if (m) { chiudi(); const x = m[1] ? 'ul' : 'ol'; if (ap !== x) { fine(); h += `<${x}>`; ap = x; } h += `<li>${inl(m[2])}</li>`; } else if (tit) { chiudi(); fine(); h += `<h3>${inl(tit[1])}</h3>`; } else if (!r.trim()) chiudi(); else { fine(); par.push(r.trim()); }
  }
  chiudi(); fine(); return h;
}
const vuotaS = 'Ancora da scrivere: lo fa Claude quando studia il progetto.';
function dHero(n) {
  const s = bozza(n).s, v = s.fm.v, x = extra?.progetti?.[n] || {}, a = S.avanzamento(s), nat = attende(s, n).length + revisioni(n).length, vs = vistePrg[n], sett = settimane(n, 4).reduce((p, q) => p + q, 0), ris = (storia[n]?.repo || []).some(r => r.riservata);
  const cifre = vs?.cifre?.slice(0, 4) || [[`${a.fatte}/${a.tot}`, 'voci degli obiettivi fatte'], [x.ultimo_commit ? da(giorni(x.ultimo_commit)) : '–', 'ultimo commit'], [ris ? '–' : String(sett) + ((storia[n]?.repo || []).some(q => q.dal && giorni(q.dal) < 28) ? '+' : ''), ris ? 'commit: repo riservata' : 'commit in 4 settimane'], [String(nat), 'cose aspettano te']];
  const frase = md(testoSez(s, 'descrizione')).match(/<p>(.*?)<\/p>/)?.[1].replace(/<b>Cos(?:'|&#39;|’)è:<\/b>\s*/, '') || vuotaS, frase1 = frase.replace(/^[a-zàèéìòù]/, c => c.toUpperCase());
  $('p-hero').innerHTML = `<div class="in"><a class="torna" href="#/">← Tutti i progetti</a><div class="hgrid"><div><h1>${esc(s.titolo)}</h1><p class="lead">${frase1}</p>
    <div class="pills"><span class="pill">${esc(area(n))}</span><span class="pill"><i style="background:var(--${PRI[v.priorita] ? v.priorita : 'ferma'})"></i>priorità ${esc((PRI[v.priorita] || ['?'])[0].toLowerCase())}</span><span class="pill">delega: ${esc((DEL[v.delega] || ['?'])[0].toLowerCase())}</span><span class="pill">sessioni ${x.sessioni7 || 0} su ${esc(v.sessioni_settimana || 0)} in 7 giorni</span>
    ${v.scadenza ? `<span class="pill">scadenza ${esc(quando(v.scadenza))}</span>` : ''}${futura(v.avvio) ? `<span class="pill">parte il ${esc(quando(v.avvio))}</span>` : ''}${S.daRecepire(schede[n].s) ? '<span class="pill flag">✎ da recepire</span>' : ''}${x.stato_vecchio ? '<span class="pill flag">↻ stato da aggiornare</span>' : ''}</div></div>
    <div class="cifre">${cifre.map(([b, t]) => `<div><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join('')}</div></div></div>`;
}
function dAdesso(n) {
  const s = bozza(n).s, v = s.fm.v, pr = S.programma(s, roma()), pronte = pr.filter(x => !x.attesa), attesa = pr.filter(x => x.attesa), fatte = new Set(s.obiettivi.flatMap(o => o.voci).filter(y => y.fatto).map(y => S.piano(y.t)));
  const ferma = v.priorita === 'ferma' ? 'La priorità è «ferma»: Claude non ci lavora.' : v.delega === 'no' ? 'La delega è «no»: Claude non ci lavora.' : !+v.sessioni_settimana ? 'Zero sessioni a settimana: Claude non ci lavora.' : futura(v.avvio) ? `Claude parte il ${quando(v.avvio)}.` : '';
  const proposta = s.roadmap.filter(p => !p.fatto && !['no', 'fatto'].includes((S.decisione(s, p.t) || {}).stato)).flatMap(p => p.sub.length ? p.sub.filter(y => !y.fatto && !['no', 'fatto'].includes((S.decisione(s, y.t) || {}).stato)).map(y => y.t) : [p.t]);
  const te = [...attende(s, n).map(y => `${inl(y.t)} <span class="hint">(${esc(y.o)})</span>`), ...revisioni(n).map(r => 'Da rivedere: ' + linkRev(r))];
  $('p-adesso').innerHTML = `<div class="tre"><div class="box"><h3>Cosa vuoi tu</h3>${s.ind.output ? `<p class="big">${inl(s.ind.output.split('\n')[0])}</p>` : '<p>Output atteso non ancora scritto: <a href="#/p/' + esc(n) + '/comando">scrivilo in Comando</a>.</p>'}${lista(s.ind.prossime.filter(y => y.trim()).map(y => fatte.has(S.piano(y)) ? `<span class="fatta">${inl(y)}</span> ✓` : inl(y)), '', 5, 'ol').replace('<p></p>', '')}</div>
   <div class="box"><h3>Cosa fa Claude</h3>${ferma ? `<p><b>${esc(ferma)}</b></p>` : ''}${pronte.length ? `<p class="big">${inl(pronte[0].t)}</p><p class="hint">${esc(FONTE[pronte[0].fonte])} · ${esc(pronte[0].dove)}</p>${pronte.length > 1 ? `<details class="piu"><summary>Poi altre ${pronte.length - 1}</summary><ol start="2">${pronte.slice(1).map(y => `<li>${inl(y.t)} <span class="hint">(${esc(FONTE[y.fonte])})</span></li>`).join('')}</ol></details>` : ''}` : `<p>Niente di deciso.${proposta.length ? ` Claude propone: <b>${inl(proposta[0])}</b> Nella <a href="#/p/${esc(n)}/roadmap">roadmap</a> scegli «Prima» se sei d'accordo.` : ''}</p>`}${attesa.length ? `<p class="hint">In attesa di una data: ${attesa.map(y => `${inl(y.t)} (${esc(quando(y.da))})`).join('; ')}</p>` : ''}</div>
   <div class="box"><h3>Aspetta te ${te.length ? `<span class="conta">${te.length}</span>` : ''}</h3>${lista(te, 'Niente.')}</div></div>`;
}
const etichetta = (s, t) => { const d = S.decisione(s, t); if (!d || !S.utile(d)) return ''; return `${d.stato !== 'normale' || d.nota ? `<span class="dec ${esc(d.stato)}">${d.stato === 'normale' ? 'nota' : DEC[d.stato]}${d.nota && d.stato !== 'normale' ? ' ✎' : ''}</span>` : ''}${d.seguito ? '<span class="dec seg2">e poi i successivi</span>' : ''}${d.da ? `<span class="dec">dal ${esc(quando(d.da))}</span>` : ''}`; };
const scartato = (s, t) => ['no', 'fatto'].includes((S.decisione(s, t) || {}).stato);
function pannelloDec(s, t, id) {
  const d = S.decisione(s, t) || { stato: 'normale', nota: '', seguito: false, da: '' };
  return `<div class="decidi" data-dt="${esc(S.piano(t))}"><div class="seg">${Object.entries(DEC).map(([k, x]) => `<button type="button" id="${id}-${k}" aria-pressed="${d.stato === k}" data-a="stato" data-k="${k}">${x}</button>`).join('')}</div>
    <input id="${id}-nota" data-c="nota" value="${esc(d.nota)}" placeholder="Nota per Claude: perché, come, con cosa" aria-label="Nota per Claude">
    <div class="opz"><label><input type="checkbox" id="${id}-seg" data-a="seguito" ${d.seguito ? 'checked' : ''}> poi prosegui con i passi successivi</label><label>non prima del <input type="datetime-local" id="${id}-da" data-c="da" value="${esc(d.da && d.da.length === 10 ? d.da + 'T00:00' : d.da)}"></label></div></div>`;
}
function dRoad(n) {
  const s = bozza(n).s, orf = S.orfane(s);
  const tasti = (k, id) => `<button type="button" class="mini" data-a="apridec" data-k="${k}" id="dec-${id}" aria-expanded="${decAperta === k}">Decidi</button><button type="button" class="mini" data-a="porta" data-k="${k}" id="porta-${id}">+ obiettivo</button>`;
  $('p-road').innerHTML = !s.roadmap.length ? `<p>${vuotaS} Intanto puoi scrivere tu le «Prossime cose» in <a href="#/p/${esc(n)}/comando">Comando</a>.</p>` : `<p><button type="button" data-a="apri-tutto">Apri tutto</button> <button type="button" data-a="chiudi-tutto">Chiudi tutto</button></p><ol class="road">${s.roadmap.map((p, i) => {
    const f = p.sub.filter(x => x.fatto).length;
    return `<li><span class="num">${p.sub.length ? anello(f / p.sub.length, 19) : ''}<span>${i + 1}</span></span><details data-i="${i}" ${aperti.has(i) ? 'open' : ''}><summary><span class="riga ${scartato(s, p.t) || p.fatto ? 'scartato' : ''}"><span>${inl(p.t.replace(/~~/g, ''))}</span><span class="riga" style="width:auto;flex:none" data-et="${esc(p.t)}">${etichetta(s, p.t)}</span></span><span class="q">${p.sub.length ? `${f}/${p.sub.length} ▾` : '▾'}</span></summary>
     <ul class="sub"><li><i class="vuoto"></i><span class="riga"><span class="hint" style="margin:0">Tutto il passo ${i + 1}</span>${tasti(String(i), i)}</span>${decAperta === String(i) ? pannelloDec(s, p.t, `d-${i}`) : ''}</li>
     ${p.sub.map((x, j) => `<li class="${x.fatto ? 'ok' : ''}"><i class="dot"></i><span class="riga ${scartato(s, x.t) || scartato(s, p.t) ? 'scartato' : ''}"><span>${inl(x.t)}</span><span class="riga" style="width:auto;flex:none" data-et="${esc(x.t)}">${etichetta(s, x.t)}</span>${x.fatto ? '' : tasti(`${i}.${j}`, `${i}-${j}`)}</span>${decAperta === `${i}.${j}` ? pannelloDec(s, x.t, `d-${i}-${j}`) : ''}</li>`).join('')}</ul></details></li>`;
  }).join('')}</ol>${orf.length ? `<details class="piu"><summary>${orf.length} decisioni su passi che non ci sono più</summary><ul>${orf.map(d => `<li>${esc(d.t)}: ${esc(DEC[d.stato].toLowerCase())}${d.nota ? `, ${esc(d.nota)}` : ''} <button type="button" class="mini" data-a="orfana" data-dt="${esc(d.t)}">Togli</button></li>`).join('')}</ul></details>` : ''}`;
}
const az = (k, i, etich) => `<span class="az"><button type="button" data-a="su" data-k="${k}" data-i="${i}" id="su-${k.replace(/\W/g, '-')}-${i}" aria-label="Sposta su: ${etich}">↑</button><button type="button" data-a="via" data-k="${k}" data-i="${i}" aria-label="Togli: ${etich}">×</button></span>`;
const seg = (id, mappa, val) => `<div class="seg">${Object.entries(mappa).map(([k, [t]]) => `<button type="button" id="${id}-${k}" aria-pressed="${val === k}" data-a="meta" data-c="${id}" data-k="${k}">${id === 'priorita' ? `<i style="background:var(--${k})"></i>` : ''}${t}</button>`).join('')}</div><p class="hint">${esc((mappa[val] || [, ''])[1])}</p>`;
function dComando(n) {
  const s = bozza(n).s, v = s.fm.v, ns = +v.sessioni_settimana || 0;
  $('p-comando').innerHTML = `<div class="pane"><h3>Indicazioni</h3><div class="indg"><div>
     <label class="lbl" for="ind-output">Output atteso del progetto</label><textarea id="ind-output" data-c="ind.output" rows="4" placeholder="Cosa deve esistere alla fine, e come lo riconosci">${esc(s.ind.output)}</textarea>
     <label class="lbl" for="ind-note">Note generali</label><textarea id="ind-note" data-c="ind.note" rows="3" placeholder="Contesto, preferenze, cose da non fare, persone da sentire">${esc(s.ind.note)}</textarea></div>
    <div><span class="lbl">Prossime cose, in ordine: Claude comincia da qui</span><ol class="lista">${s.ind.prossime.map((x, i) => `<li><textarea rows="1" id="prossime-${i}" data-c="prossime.${i}" aria-label="Prossima cosa ${i + 1}">${esc(x)}</textarea>${az('prossime', i, 'prossima cosa ' + (i + 1))}</li>`).join('')}</ol><button type="button" data-a="piu" data-k="prossime" id="piu-prossime">+ prossima cosa</button><p class="hint" id="dec-sintesi"></p></div></div></div>
   <div class="cgrid"><div><div class="pane"><span class="lbl">Priorità</span>${seg('priorita', PRI, v.priorita)}<span class="lbl">Delega</span>${seg('delega', DEL, v.delega)}
     <span class="lbl">Sessioni a settimana</span><div class="stepper"><button type="button" data-a="sess" data-k="-1" id="sess-meno" aria-label="Una sessione in meno">−</button><div class="pips">${Array.from({ length: 7 }, (_, i) => `<i class="${i < ns ? 'on' : ''}"></i>`).join('')}</div><button type="button" data-a="sess" data-k="1" id="sess-piu" aria-label="Una sessione in più">+</button><b id="sess-n">${ns}</b></div>
     <label class="lbl" for="scadenza">Scadenza</label><input type="date" id="scadenza" data-c="meta.scadenza" value="${esc(v.scadenza || '')}">
     <label class="lbl" for="avvio">Avvio del lavoro (facoltativo)</label><input type="datetime-local" id="avvio" data-c="meta.avvio" value="${esc(v.avvio ? (v.avvio.length === 10 ? v.avvio + 'T00:00' : v.avvio) : '')}"><p class="hint">Prima di questo momento Claude non lavora sul progetto. Vuoto = subito.</p></div>
    <div class="pane"><h3>Vincoli</h3><ul class="lista">${s.vincoli.map((x, i) => `<li><textarea rows="1" id="vincoli-${i}" data-c="vincoli.${i}" aria-label="Vincolo ${i + 1}">${esc(x)}</textarea>${az('vincoli', i, 'vincolo ' + (i + 1))}</li>`).join('')}</ul><button type="button" data-a="piu" data-k="vincoli" id="piu-vincoli">+ vincolo</button></div></div>
   <div>${s.obiettivi.map((o, i) => { const f = o.voci.filter(x => x.fatto).length; return `<div class="obj"><header><span class="anello">${anello(o.voci.length ? f / o.voci.length : 0, 15)}</span><input id="ob-${i}" data-c="ob.${i}.titolo" value="${esc(o.titolo)}" aria-label="Titolo dell'obiettivo" placeholder="Obiettivo">${az('ob', i, 'obiettivo ' + (i + 1))}</header>
     <label class="fq"><span>Output atteso</span><textarea rows="1" id="ob-${i}-fq" data-c="ob.${i}.fq" placeholder="Cosa deve esistere alla fine: un file, una pagina, una prova fatta">${esc(o.fq)}</textarea></label>
     ${o.voci.map((x, j) => `<div class="voce ${x.fatto ? 'fatta' : ''}"><input type="checkbox" id="v-${i}-${j}-ok" data-a="fatta" data-k="${i}.${j}" ${x.fatto ? 'checked' : ''} aria-label="Fatta: ${esc(x.t)}"><button type="button" class="chi ${x.chi}" id="v-${i}-${j}-chi" data-a="chi" data-k="${i}.${j}" aria-label="La fa ${CHI[x.chi]}: tocca per cambiare">${CHI[x.chi]}</button><textarea rows="1" id="v-${i}-${j}" data-c="ob.${i}.v.${j}" aria-label="Voce">${esc(x.t)}</textarea>${az('voci.' + i, j, 'voce ' + (j + 1))}${x.sotto.length ? `<p class="hint">${inl(x.sotto.map(r => r.trim()).join('\n'))}</p>` : ''}</div>`).join('')}
     <button type="button" data-a="piu" data-k="voci.${i}" id="piu-voci-${i}">+ voce</button></div>`; }).join('')}<button type="button" data-a="piu" data-k="ob" id="piu-ob">+ obiettivo</button></div></div>`;
}
function dBarra(n) {
  const b = bozza(n), mod = sporca(n), d = mod ? differenze(n) : [], aperto = $('diff')?.open;
  $('p-barra').hidden = !mod && !b.undo.length && !b.redo.length;
  $('p-barra').innerHTML = `<div class="in"><button type="button" data-a="annulla" id="annulla" ${b.undo.length ? '' : 'disabled'}>Annulla</button><button type="button" data-a="ripeti" id="ripeti" ${b.redo.length ? '' : 'disabled'}>Ripeti</button>${mod ? `<details id="diff" ${aperto ? 'open' : ''}><summary>${d.length === 1 ? '1 modifica' : d.length + ' modifiche'} non salvate ▾</summary><ul>${d.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '<span style="flex:1">Tutto salvato</span>'}<button type="button" class="primo" data-a="salva" id="salva" ${mod && !salvando ? '' : 'disabled'}>${salvando ? 'Salvo…' : 'Salva'}</button></div>`;
}
function aggiorna() {
  const n = P(); if (!n || disegnato !== n) return; const s = bozza(n).s, D = s.ind.decisioni.filter(S.utile);
  dHero(n); dAdesso(n); document.querySelectorAll('[data-et]').forEach(e => e.innerHTML = etichetta(s, e.dataset.et));
  $('dec-sintesi').textContent = D.length ? `Hai deciso su ${D.length === 1 ? 'un passo' : D.length + ' passi'} della roadmap.` : 'Sui passi della roadmap decidi lì, con «Decidi».';
  const foc = document.activeElement?.id, inBarra = document.activeElement?.closest?.('#p-barra'); dBarra(n); if (inBarra && $(foc)) $(foc).focus(); conserva();
}
function disegnaModificabili() {
  const n = P(), foc = document.activeElement?.id; dRoad(n); dComando(n); aggiorna();
  if (foc && $(foc) && !$(foc).disabled) $(foc).focus({ preventScroll: true });
}
function dStoria(n) {
  const x = storia[n] || { commit: [], repo: [], sessioni: [] };
  $('p-storia').innerHTML = `${x.commit.length || x.sessioni.length ? `<svg class="tl" id="tl" role="img" aria-label="${x.commit.length} commit e ${x.sessioni.length} sessioni di Claude nel tempo"></svg><div class="leg"><span><i style="border-radius:50%"></i>commit</span><span><i style="background:var(--cor)"></i>sessione di Claude</span></div>` : '<p>Nessuna storia da mostrare.</p>'}
   ${x.repo.some(r => r.dal) ? `<p class="hint">Storia completa solo ${x.repo.filter(r => r.dal).map(r => `dal ${esc(quando(r.dal))} per ${esc(r.nome)}`).join(', ')}.</p>` : ''}
   ${x.sessioni.length ? `<details class="piu"><summary>Sessioni di Claude (${x.sessioni.length})</summary><div class="scroll"><table><thead><tr><th>Data</th><th>Lavoro</th><th>Esito</th></tr></thead><tbody>${[...x.sessioni].reverse().map(r => `<tr><td class="n">${esc(quando(r[0]))}</td><td>${inl(r[1])}</td><td>${inl(r[2])}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
   ${x.commit.length ? `<details class="piu"><summary>Commit (${x.commit.length})</summary><div class="scroll"><table><tbody>${x.commit.map(c => `<tr><td class="n">${esc(quando(c[0]))}</td><td>${esc(c[2])}</td><td><a href="${GH}pietrofabbri/${esc(c[3])}/commit/${esc(c[1])}" rel="noreferrer">${esc(c[3])}</a></td></tr>`).join('')}</tbody></table></div></details>` : ''}
   <h3 style="margin:18px 0 8px">Repo</h3><div class="carte">${x.repo.map(r => `<div class="carta"><h3><a href="${GH}pietrofabbri/${esc(r.nome)}" rel="noreferrer">${esc(r.nome)}</a></h3><p>${r.file} file, ${r.pubblica ? 'pubblica' : 'privata'}${r.riservata ? ', riservata' : ''}${r.ultimo ? `, ultimo commit ${esc(quando(r.ultimo))}` : ', vuota'}</p>${(r.cartelle || []).length ? `<details class="piu"><summary>Cartelle</summary><p>${r.cartelle.map(([c, k]) => `${esc(c)} (${k})`).join(', ')}</p></details>` : ''}</div>`).join('') || '<p>Nessuna repo collegata.</p>'}</div>`;
  linea(n);
}
function linea(n) {
  const svg = $('tl'); if (!svg) return; const x = storia[n], w = svg.clientWidth || 700, h = 230, m = 16, giu = h - 50, tutte = [...x.commit.map(c => c[0]), ...x.sessioni.map(c => c[0])].sort(), t0 = new Date(tutte[0]), t1 = new Date(roma().slice(0, 10)), span = (t1 - t0) || 864e5;
  const X = d => m + (new Date(d) - t0) / span * (w - 2 * m), per = {}; x.commit.forEach(c => (per[c[0]] = per[c[0]] || []).push(c));
  const passo_ = Math.min(10, (giu - 20) / Math.max(1, ...Object.values(per).map(l => l.length))), r = Math.max(2, Math.min(4.5, passo_ / 2 - .5));
  svg.innerHTML = `<line x1="${m}" x2="${w - m}" y1="${giu}" y2="${giu}" stroke="currentColor" opacity=".25"/>` + Object.entries(per).map(([d, l]) => l.map((c, i) => `<circle cx="${X(d)}" cy="${giu - 8 - i * passo_}" r="${r}" fill="var(--c)"/>`).join('') + `<rect x="${X(d) - 8}" y="10" width="16" height="${giu - 10}" fill="transparent" data-tip="${esc(`${quando(d)}: ${l.length} commit. ${l.slice(0, 4).map(c => c[2]).join(' · ')}${l.length > 4 ? ' …' : ''}`)}"/>`).join('')
    + x.sessioni.map(c => `<rect x="${X(c[0]) - 5}" y="${giu + 7}" width="10" height="10" rx="2" fill="var(--cor)" data-tip="${esc(`${quando(c[0])}, Claude: ${c[1]}`)}"/>`).join('')
    + `<text x="${m}" y="${h - 8}" font-size="13" fill="var(--mute)">${esc(quando(tutte[0]))}</text><text x="${w - m}" y="${h - 8}" font-size="13" fill="var(--mute)" text-anchor="end">oggi</text>`;
}
async function dViste(n) {
  if (!nomiViste.includes(n)) return;
  if (!vistePrg[n]) { try { vistePrg[n] = JSON.parse((await file(`viste/${n}.json`)).testo); } catch (e) { if (P() === n) $('p-viste').innerHTML = `<div class="band"><p class="hint">Vista del progetto non leggibile: ${esc(e.message)}</p></div>`; return; } }
  if (P() !== n || disegnato !== n) return;
  const v = vistePrg[n]; $('p-viste').innerHTML = V.disegna(v.viste, stVista) + `<div class="band"><p class="in hint">Dati del ${esc(quando(v.aggiornato))}, ${esc(v.fonte)}. ${(v.link || []).filter(l => V.url(l[1])).map(([t, u]) => `<a href="${esc(u)}" rel="noreferrer">${esc(t)}</a>`).join(' · ')}</p></div>`;
  $('nav-viste').outerHTML = v.viste.filter(x => x.nome).map(x => `<a href="#/p/${esc(n)}/v-${esc(x.id)}">${esc(x.nome)}</a>`).join('') + '<span id="nav-viste" hidden></span>';
  onde(); dHero(n); const z = rotta().sez; if (z.startsWith('v-')) $(z)?.scrollIntoView();
}
const onde = () => { const v = vistePrg[P()]; if (v) document.querySelectorAll('[data-onda]').forEach(s => V.onda(s, v.viste.find(x => x.id === s.dataset.onda))); };
function ridisegnaGriglia(fuoco) { const v = vistePrg[P()].viste, g = v.find(x => x.tipo === 'griglia'); if (!g) return; const box = document.querySelector(`[data-vista="${g.id}"]`), sx = box.querySelector('.scroll')?.scrollLeft; box.innerHTML = V.una(g, stVista, v); if (sx) box.querySelector('.scroll').scrollLeft = sx; if (fuoco && $(fuoco)) $(fuoco).focus({ preventScroll: true }); }

function disegnaProgetto(n, tieni) {
  const s = bozza(n).s, y = scrollY; document.title = s.titolo + ' · Pannello';
  if (!tieni) { decAperta = null; aperti = new Set([Math.max(0, s.roadmap.findIndex(p => !p.fatto && !scartato(s, p.t)))]); stVista = { sel: null, filtro: '' }; }
  const v = s.fm.v, L = (z, t) => `<a href="#/p/${esc(n)}/${z}">${t}</a>`;
  $('app').innerHTML = `<div style="--c:${areaVar(n)}"><header class="hero band" id="p-hero"></header><nav aria-label="Sezioni"><div class="in">${L('adesso', 'Adesso')}${L('roadmap', 'Roadmap')}${L('comando', 'Comando')}<span id="nav-viste" hidden></span>${L('storia', 'Storia')}${L('scheda', 'Scheda')}</div></nav><main>
   <section class="band" id="adesso"><div class="in"><h2>Adesso</h2><div id="p-adesso"></div></div></section>
   <section class="band" id="roadmap" style="padding-top:0"><div class="in"><h2>Roadmap</h2><p class="lead">La propone Claude, decidi tu. Claude fa i passi che metti «Prima» e, se lo spunti, quelli successivi. Gli altri restano proposte.</p><div id="p-road"></div></div></section>
   <section class="band fondo" id="comando"><div class="in"><h2>Comando</h2><p class="lead">Quello che scrivi qui vale più di tutto il resto. Claude lo recepisce all'inizio del turno, prima di ogni altro lavoro.</p><div id="p-comando"></div></div></section>
   <div id="p-viste"></div>
   <section class="band fondo" id="storia"><div class="in"><h2>Storia</h2><div id="p-storia"></div></div></section>
   <section class="band" id="scheda"><div class="in"><h2>La scheda</h2><p class="lead">La scrive Claude${v.stato_aggiornato ? `, stato aggiornato il ${esc(quando(v.stato_aggiornato))}` : ''}. <a href="${GH}${REPO}/blob/main/progetti/${esc(n)}.md" rel="noreferrer">Aprila su GitHub</a>.</p><div class="dues"><div class="md"><h3>Descrizione</h3>${md(testoSez(s, 'descrizione')) || `<p>${vuotaS}</p>`}</div><div class="md"><h3>Stato dell'arte</h3>${md(testoSez(s, 'stato')) || `<p>${vuotaS}</p>`}</div></div></div></section>
   </main><div class="barra" id="p-barra"></div></div>`;
  disegnato = n; disegnaModificabili(); dStoria(n); dViste(n);
  if (tieni) scrollTo({ top: y, behavior: 'instant' });
}

/* ---------- navigazione ---------- */
function rotta() { let p; try { p = decodeURIComponent(location.hash).split('/'); } catch (e) { p = []; } return p[1] === 'p' && Object.hasOwn(schede, p[2] || '') ? { n: p[2], sez: p[3] || '' } : { n: '', sez: '' }; }
let posto = 0;
function vai() {
  const { n, sez } = rotta();
  if (!n) { const torno = disegnato; disegnaPanoramica(); if (torno) scrollTo({ top: posto, behavior: 'instant' }); return; }
  if (disegnato !== n) { if (disegnato === '') posto = scrollY; disegnaProgetto(n); scrollTo({ top: 0, behavior: 'instant' }); }
  if (sez) $(sez)?.scrollIntoView();
}
addEventListener('hashchange', () => Object.keys(schede).length && vai());

/* ---------- eventi ---------- */
const elencoDi = (s, k) => k === 'prossime' ? s.ind.prossime : k === 'vincoli' ? s.vincoli : k === 'ob' ? s.obiettivi : s.obiettivi[+k.split('.')[1]].voci;
const nuovo = k => k === 'ob' ? { titolo: '', fq: '', voci: [], sotto: [] } : k.startsWith('voci') ? { t: '', fatto: false, chi: 'claude', sotto: [] } : '';
const idCampo = (k, i) => k.startsWith('voci') ? `v-${k.split('.')[1]}-${i}` : `${k}-${i}`;
function aggiungi(k, dopo) { const L = elencoDi(bozza(P()).s, k), i = dopo === undefined ? L.length : dopo + 1; cambia(s => elencoDi(s, k).splice(i, 0, nuovo(k)), idCampo(k, i)); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-a],[data-area],[data-cella],[data-filtro],[data-carta]'); if (!t) return; const d = t.dataset, a = d.a, n = P();
  if (d.area !== undefined) { filtro.area = d.area; return disegnaElenco(); }
  if (d.cella) { stVista.sel = d.cella; ridisegnaGriglia(t.closest('#det') || t.closest('.carta') ? 'det' : t.id); if (!t.classList.contains('cel')) $('det')?.scrollIntoView({ block: 'center' }); return; }
  if (d.filtro !== undefined) { stVista.filtro = d.filtro; return ridisegnaGriglia(t.id); }
  if (d.carta) { const c = $(d.carta); c.scrollIntoView({ block: 'center' }); return c.focus({ preventScroll: true }); }
  if (a === 'ricarica') return avvia();
  if (a === 'esci') { if (Object.keys(bozze).some(sporca) && !confirm('Ci sono modifiche non salvate: scollegando si perdono. Continuo?')) return; try { localStorage.removeItem('pannello-token'); sessionStorage.removeItem('pannello-bozze'); } catch (x) {} token = null; schede = {}; bozze = {}; return avvia(); }
  if (a === 'tieni') { $('avviso').innerHTML = ''; return salva(d.n); }
  if (a === 'scarta') { $('avviso').innerHTML = ''; delete bozze[d.n]; conserva(); return vaiFresco(); }
  if (!n) return;
  if (a === 'salva') return salva(n);
  if (a === 'annulla') return passo('undo', 'redo');
  if (a === 'ripeti') return passo('redo', 'undo');
  if (a === 'meta') return cambia(s => metti(s, d.c, d.k));
  if (a === 'sess') return cambia(s => metti(s, 'sessioni_settimana', String(Math.max(0, Math.min(7, (+s.fm.v.sessioni_settimana || 0) + +d.k)))));
  if (a === 'piu') return aggiungi(d.k);
  if (a === 'su') { const i = +d.i; if (i) cambia(s => { const L = elencoDi(s, d.k);[L[i - 1], L[i]] = [L[i], L[i - 1]]; }, `su-${d.k.replace(/\W/g, '-')}-${i - 1}`); return; }
  if (a === 'via') return cambia(s => elencoDi(s, d.k).splice(+d.i, 1), 'annulla');
  if (a === 'fatta' || a === 'chi') { const [i, j] = d.k.split('.').map(Number); return cambia(s => { const v = s.obiettivi[i].voci[j]; if (a === 'fatta') v.fatto = t.checked; else { const g = Object.keys(CHI); v.chi = g[(g.indexOf(v.chi) + 1) % 3]; } }); }
  if (a === 'apridec') { decAperta = decAperta === d.k ? null : d.k; dRoad(n); return $(t.id)?.focus({ preventScroll: true }); }
  const dt = t.closest('.decidi')?.dataset.dt;
  if (a === 'stato') return cambia(s => decidi(s, dt, 'stato', d.k));
  if (a === 'seguito') return cambia(s => decidi(s, dt, 'seguito', t.checked));
  if (a === 'orfana') return cambia(s => { s.ind.decisioni = s.ind.decisioni.filter(x => x.t !== d.dt); });
  if (a === 'apri-tutto' || a === 'chiudi-tutto') { aperti = new Set(a === 'apri-tutto' ? bozza(n).s.roadmap.keys() : []); return dRoad(n); }
  if (a === 'porta') {
    const [i, j] = d.k.split('.').map(Number), p = bozza(n).s.roadmap[i], testo = S.piano(j === undefined || isNaN(j) ? p.t : p.sub[j].t), tit = S.piano(nudo(p.t));
    if (bozza(n).s.obiettivi.some(o => o.voci.some(v => v.t === testo))) return avvisa('È già tra gli obiettivi.');
    cambia(s => { let o = s.obiettivi.find(x => x.titolo === tit); if (!o) { o = nuovo('ob'); o.titolo = tit; s.obiettivi.push(o); } o.voci.push({ t: testo, fatto: false, chi: 'claude', sotto: [] }); });
    return avvisa(`Aggiunto all'obiettivo «${tit}».`);
  }
});
const vaiFresco = () => { const n = P(); n ? disegnaProgetto(n, true) : disegnaPanoramica(); };
document.addEventListener('input', e => {
  const t = e.target, c = t.dataset?.c;
  if (t.id === 'q') { filtro.testo = t.value.trim(); return disegnaElenco(); }
  if (t.id === 'mostra') { filtro.mostra = t.value; return disegnaElenco(); }
  if (!c || t.tagName === 'BUTTON' || !P()) return;
  const x = t.value, p = c.split('.'), data = x.replace(/T00:00$/, ''), dt = t.closest('.decidi')?.dataset.dt;
  ritocca(c + (dt || ''), s => {
    if (c === 'nota') decidi(s, dt, 'nota', x.replace(/\s+/g, ' ')); else if (c === 'da') decidi(s, dt, 'da', data);
    else if (p[0] === 'ind') s.ind[p[1]] = x; else if (p[0] === 'meta') metti(s, p[1], data);
    else if (p[0] === 'prossime') s.ind.prossime[+p[1]] = x; else if (p[0] === 'vincoli') s.vincoli[+p[1]] = x;
    else if (p[2] === 'v') s.obiettivi[+p[1]].voci[+p[3]].t = x; else s.obiettivi[+p[1]][p[2]] = x;
  });
});
document.addEventListener('keydown', e => {
  const t = e.target, c = t.dataset?.c || '';
  if (e.key === 'Enter' && !e.shiftKey && t.tagName === 'TEXTAREA' && /^(prossime|vincoli|ob\.\d+\.v)\./.test(c)) { e.preventDefault(); const p = c.split('.'); p[0] === 'ob' ? aggiungi('voci.' + p[1], +p[3]) : aggiungi(p[0], +p[1]); }
  if ((e.key === 'Enter' || e.key === ' ') && t.dataset?.carta) { e.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  if ((e.ctrlKey || e.metaKey) && e.key === 's' && P()) { e.preventDefault(); if (sporca(P())) salva(P()); }
});
document.addEventListener('toggle', e => { const i = e.target.dataset?.i; if (i !== undefined) e.target.open ? aperti.add(+i) : aperti.delete(+i); }, true);
const tip = $('tip');
function mostraTip(e) { const x = e.target.closest?.('[data-tip]'); if (!x) { tip.style.display = 'none'; return; } tip.textContent = x.dataset.tip; tip.style.display = 'block'; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX - r.width / 2)) + 'px'; tip.style.top = Math.max(8, e.clientY - r.height - 14) + 'px'; }
document.addEventListener('pointermove', mostraTip); document.addEventListener('pointerdown', mostraTip);
let tR; addEventListener('resize', () => { clearTimeout(tR); tR = setTimeout(() => { const n = P(); if (n && disegnato === n) { linea(n); onde(); } }, 150); });
addEventListener('beforeunload', e => { if (Object.keys(bozze).some(sporca)) e.preventDefault(); });

document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'f-login') { const t = $('tok').value.trim(); if (!t) return; token = t; try { localStorage.setItem('pannello-token', t); } catch (x) {} $('tok').value = ''; return avvia(); }
  if (e.target.id !== 'f-nuovo') return;
  const t = $('np-t').value.replace(/\s+/g, ' ').trim(), n = slug(t); if (!n) return avvisa('Scrivi un nome.');
  if (schede[n]) return avvisa('Esiste già un progetto con questo nome.');
  const s = S.leggi(`---\ntitolo: ${t}\npriorita: media\ndelega: solo-proposte\nsessioni_settimana: 1\nscadenza: \nstato_aggiornato: \n---\n\n# ${t}\n\n## Descrizione\n\n## Stato dell'arte\n\n## Roadmap\n\n## Obiettivi\n\n### Avvio del progetto\n\n- [ ] Studiare il progetto: descrizione, stato dell'arte, roadmap e cartella di contesto in \`progetti\` (con la voce in \`mappa.json\`)\n\n## Vincoli\n\n- Nessuno oltre a quelli del progetto.\n`);
  s.ind.output = $('np-o').value; const b = e.target.querySelector('button'); b.disabled = true;
  try { const testo = S.scrivi(s, new Date().toISOString().slice(0, 16) + 'Z'), r = await manda(n, testo, null, `pannello: nuovo progetto ${t}`); schede[n] = { sha: r.content.sha, md: testo, s: S.leggi(testo) }; location.hash = '#/p/' + n; avvisa('Scheda creata su GitHub.'); } catch (x) { b.disabled = false; avvisa('Non creato: ' + x.message); }
});

async function avvia() {
  $('login').hidden = !!token; $('app').hidden = !token; disegnato = null; if (!token) return;
  $('app').innerHTML = '<p class="band">Leggo le schede da GitHub…</p>';
  try { if (Object.keys(bozze).length) conserva(); await carica(); vai(); } catch (e) {
    if (e.status === 401 && tokenApp) { $('app').innerHTML = '<div class="band"><h2>Il token dell’app non funziona più</h2><p>Premi Esci nell’app e rientra con un token nuovo.</p></div>'; return; }
    if (e.status === 401) { try { localStorage.removeItem('pannello-token'); } catch (x) {} token = null; $('login').hidden = false; $('app').hidden = true; $('lmsg').textContent = 'Il token non funziona più: inseriscine uno nuovo.'; return; }
    $('app').innerHTML = `<div class="band"><h2>Non riesco a leggere le schede</h2><p>${esc(e.message)}.</p><button data-a="ricarica">Riprova</button>${tokenApp ? '' : ' <button data-a="esci">Cambia token</button>'}</div>`;
  }
}
try { token = localStorage.getItem('pannello-token'); } catch (e) {}
if (DENTRO) {
  // l'app dice quale token vede la repo supervisione: il suo (accesso=app) o quello già salvato qui
  if (new URLSearchParams(location.search).get('accesso') === 'app') for (const a of [sessionStorage, localStorage]) {
    try { const v = JSON.parse(a.getItem('2b-app:accesso') || 'null'); if (v?.token) { token = v.token; tokenApp = true; break; } } catch (e) {}
  }
  document.addEventListener('click', e => { const a = e.target.closest?.('a[href^="http"]'); if (a) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } }, true);
}
avvia();
})();
