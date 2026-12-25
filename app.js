(function () {
'use strict';
const S = self.Scheda, PI = self.Piano, V = self.Viste, { esc, inl } = V, $ = id => document.getElementById(id);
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
let piano = null, pianoBase = '', pianoSha = null, pianoErr = '', settimana0 = '', giornoSel = '', voceSel = null, contoForm = false;
let scena = null, sceltoP = '', sceltoPasso = -1, piantaSu = false, gruppi = new Set(['voglio']);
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
  if (!r.ok) {
    const msg = await r.json().then(x => x.message || '', () => ''), limite = r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(msg)));
    const fine = +r.headers.get('retry-after') ? Date.now() + r.headers.get('retry-after') * 1000 : r.headers.get('x-ratelimit-reset') * 1000;
    throw Object.assign(new Error(limite ? `GitHub chiede una pausa per troppe richieste: riprova ${fine ? 'dopo le ' + new Date(fine).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : 'tra qualche minuto'}` : { 401: 'token non valido o scaduto', 403: 'il token non può scrivere nella repo supervisione. Su GitHub apri il token, premi Edit e metti Contents: Read and write', 404: 'file non trovato: il token vede la repo supervisione?' }[r.status] || `GitHub ha un problema (errore ${r.status}): riprova tra poco`), { status: r.status });
  }
  return r.json();
}
const file = async p => { const x = await gh(p); return { sha: x.sha, testo: b64dec(x.content) }; };
const manda = (n, md, sha, msg, p = `progetti/${n}.md`) => gh(p, { method: 'PUT', body: JSON.stringify({ message: msg, content: b64enc(md), ...(sha ? { sha } : {}) }) });

async function carica() {
  const facoltativo = p => file(p).then(x => JSON.parse(x.testo)).catch(e => { if (e.status === 401) throw e; return null; });
  const vecchio = piano && sporcoPiano() ? { b: PI.leggi(JSON.parse(pianoBase)), m: piano } : pianoConservato();
  const [elenco, p, st, vs, pn, mac] = await Promise.all([gh('progetti'), facoltativo('pannello.json'), facoltativo('storia.json'), gh('viste').catch(() => []), file('piano.json').catch(e => { if (e.status === 404) return null; throw e; }), facoltativo('stato-mac.json')]);
  statoMac = mac; mettiPiano(pn, vecchio);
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

/* ---------- piano dei giorni ---------- */
function conservaPiano() { try { sporcoPiano() ? sessionStorage.setItem('pannello-piano', JSON.stringify({ b: JSON.parse(pianoBase), m: piano })) : sessionStorage.removeItem('pannello-piano'); } catch (e) {} }
function pianoConservato() { try { const x = JSON.parse(sessionStorage.getItem('pannello-piano')); return x ? { b: PI.leggi(x.b), m: PI.leggi(x.m) } : null; } catch (e) { return null; } }
const sporcoPiano = () => !!piano && PI.scrivi(piano) !== PI.scrivi(PI.leggi(JSON.parse(pianoBase)));
function mettiPiano(x, mie) { // mie = { b: da dove sono partito, m: la mia versione }
  pianoErr = ''; let j = {}; try { j = x ? JSON.parse(x.testo) : {}; } catch (e) { pianoErr = 'piano.json non è leggibile: correggilo su GitHub prima di pianificare.'; }
  const l = PI.leggi(j); pianoBase = JSON.stringify(l); pianoSha = x?.sha || null; piano = mie ? PI.unisci(mie.b, mie.m, l) : PI.leggi(JSON.parse(pianoBase));
}
async function salvaPiano(tent = 0) {
  if (salvando && !tent) return; salvando = true; if (!tent) dPiano(); const md = PI.scrivi(piano, new Date().toISOString().slice(0, 16) + 'Z');
  try { const r = await manda('', md, pianoSha, 'pannello: piano aggiornato dalla pagina', 'piano.json'); pianoSha = r.content.sha; piano.aggiornato = JSON.parse(md).aggiornato; pianoBase = md; /* piano resta quello sullo schermo: può essere cambiato durante l'invio */ avvisa('Piano salvato su GitHub. Vale dal prossimo turno.'); }
  catch (e) { if ((e.status === 409 || e.status === 422) && tent < 2) { try { mettiPiano(await file('piano.json'), { b: PI.leggi(JSON.parse(pianoBase)), m: piano }); if (pianoErr) throw new Error(pianoErr); return await salvaPiano(tent + 1); } catch (e2) { avvisa('Non salvato: ' + e2.message); } } else avvisa('Non salvato: ' + e.message + '. Le modifiche restano qui.'); }
  finally { salvando = false; if (rotta().luogo === 'piano') conFuoco(dPiano); conservaPiano(); }
}
let statoMac = null, suonaC = 0, suona = ''; // '' | 'chiede' | 'invio' | 'fatto'
/* Fai partire ora: scrive sveglia.json, un workflow lo trasforma in un commento che sveglia Claude (supervisione/docs/campanello.md) */
async function faiPartire() {
  suona = 'invio'; dPiano();
  try {
    if (sporcoPiano()) { await salvaPiano(); if (sporcoPiano()) throw new Error('il piano non si è salvato'); }
    const c = piano.conti[suonaC], dove = suonaC ? `sveglia-${c.id}.json` : 'sveglia.json', f = await file(dove).catch(e => { if (suonaC && e.status === 404) return null; throw e; }), j = f ? JSON.parse(f.testo) : {}; j.quando = new Date().toISOString().slice(0, 19) + 'Z'; j.prova = false;
    await manda('', JSON.stringify(j) + '\n', f?.sha, 'pannello: fai partire ora', dove); suona = 'fatto'; setTimeout(() => { if (suona === 'fatto') { suona = ''; dPiano(); } }, 60000);
  } catch (e) { suona = ''; avvisa('Non partito: ' + (e.status === 404 ? 'il campanello non è ancora pronto' : e.message) + '.'); }
  if (rotta().luogo === 'piano') dPiano();
}
const vistoMac = () => { const m = statoMac?.visto ? (Date.now() - Date.parse(statoMac.visto)) / 36e5 : Infinity; return { c: statoMac, vivo: m < 8, ore: Math.round(m) }; };
function dMac() { const v = vistoMac(), t = v.c?.turno; return !v.c ? 'non ancora collegato' : `${v.vivo ? 'collegato' : `non risponde da ${v.ore} ore`}${t ? ` · ultimo turno ${quando(t.quando)}: ${t.esito}` : ''}`; }
function dSuona() {
  if (suonaC >= piano.conti.length) suonaC = 0;
  const c = piano.conti[suonaC], x = PI.subito(piano, (extra?.lavori || []).filter(([n]) => !schede[n] || !fermoP(n)), c.id, roma().slice(0, 10)), mac = c.id === 'mac', scollegato = mac && !statoMac, no = !x || scollegato || (suonaC && !mac), inv = suona === 'invio';
  if (suona === 'fatto') return `<div class="suona"><p role="status"><b>${mac ? 'Sveglia inviata al Mac.' : 'Claude è stato svegliato.'}</b> ${mac ? 'Parte entro un paio di minuti, se è acceso.' : ''} Il lavoro fatto comparirà qui quando finisce.</p></div>`;
  if (!suona) return `<div class="suona"><button type="button" class="primo" data-a="suona" id="suona" ${pianoErr ? 'disabled' : ''}>Fai partire ora</button></div>`;
  return `<div class="suona aperto" style="--c:${x?.p && schede[x.p] ? areaVar(x.p) : 'var(--a9)'}">${piano.conti.length > 1 ? `<div class="seg">${piano.conti.map((y, i) => `<button type="button" id="su-${esc(y.id)}" aria-pressed="${i === suonaC}" data-a="suonac" data-k="${i}" ${inv ? 'disabled' : ''}>${esc(y.nome)}</button>`).join('')}</div>` : ''}
   ${mac ? `<p class="hint">Mac: ${esc(dMac())}</p>` : ''}<p>${scollegato ? 'Prima va installato il guardiano sul Mac: <a href="https://github.com/pietrofabbri/supervisione/blob/main/prompt/locale.md" target="_blank" rel="noopener">prompt Mac 0</a>.' : no ? `${esc(c.nome)} ${x ? 'non si può svegliare da qui' : 'oggi è in pausa'}.` : x.p || x.t ? `<b>${esc(titoloP(x.p))}</b><br>${esc((x.t || 'Il prossimo passo autorizzato').replace(/[*`~]/g, ''))}` : mac ? 'Niente di deciso: controlla le registrazioni del diario.' : 'Nessun lavoro in programma: Claude recepirà solo le tue modifiche.'}</p>
   ${no ? '' : `<p class="hint">Un turno in più: consuma il limite di ${esc(c.nome)}.${sporcoPiano() ? ' Il piano viene salvato.' : ''}</p>`}<div class="tasti"><button type="button" class="primo" data-a="suonasi" id="suonasi" ${inv || no ? 'disabled' : ''}>${inv ? 'Invio…' : 'Sì, parti'}</button><button type="button" data-a="suonano" ${inv ? 'disabled' : ''}>No</button></div></div>`;
}
const GG = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'], nomeG = g => GG[new Date(g + 'T12:00:00Z').getUTCDay()], lunedi = g => PI.piu(g, -((new Date(g + 'T12:00:00Z').getUTCDay() + 6) % 7)), diff = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const titoloP = n => schede[n] ? viva(n).titolo.replace(/\s*\(.*\)$/, '') : n || 'Senza progetto';
function fattiIl(g, c) { return Object.entries(storia).flatMap(([n, x]) => (x.sessioni || []).filter(r => r[0] === g && (/^\s*mac\b/i.test(r[1]) ? 'mac' : 'browser') === c).map(r => ({ p: n, t: r[1] }))); }
function cartaPiano(o) { // o: { v | p,t, ora, tipo }
  const n = o.v ? o.v.p : o.p, t = o.v ? o.v.t : o.t, k = o.v ? `data-voce="${esc(o.v.id)}" draggable="true"` : o.tipo === 'prevista' ? `data-prev="${esc(JSON.stringify([n, t, o.g, o.c]))}"` : '';
  return `<${o.tipo === 'fatta' ? 'div' : 'button type="button"'} class="lav ${o.tipo}" id="${o.v ? 'lv-' + esc(o.v.id) : ''}" style="--c:${schede[n] ? areaVar(n) : 'var(--a9)'}" ${k}><small>${o.tipo === 'fatta' ? '✓ ' : ''}${esc(o.ora || (o.ora === '' ? 'turno in più' : ''))}${o.tipo === 'slitta' ? 'slitta: turni pieni' : ''}${o.da ? ` · dal ${esc(quando(o.da))}` : ''}${o.v && !['da fare', 'fatto'].includes(o.v.s) ? ' · ' + esc(o.v.s) : ''}</small><b>${esc(titoloP(n))}</b><span>${esc((t || 'Claude sceglie').replace(/[*`~]/g, ''))}</span></${o.tipo === 'fatta' ? 'div' : 'button'}>`;
}
/* prima di ridisegnare: lo stato dei riquadri si legge dalla pagina; col dito ancora giù si aspetta, o il clic andrebbe perso */
const leggiAperti = box => box.querySelectorAll('details[data-g]').forEach(d => d.open ? gruppi.add(d.dataset.g) : gruppi.delete(d.dataset.g));
let ditoGiu = false, inSospeso = false;
document.addEventListener('pointerdown', () => { ditoGiu = true; }, true);
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { ditoGiu = false; if (inSospeso) setTimeout(() => { if (inSospeso) dPiano(); }); }, true);
function dPiano() {
  if (!$('piano')) return; if (ditoGiu) { inSospeso = true; return; } inSospeso = false; conservaPiano(); leggiAperti($('piano')); const adesso = roma(), oggi = adesso.slice(0, 10); if (!settimana0) settimana0 = lunedi(oggi); const giorni_ = Array.from({ length: 7 }, (_, i) => PI.piu(settimana0, i)); if (!giorni_.includes(giornoSel)) giornoSel = giorni_.includes(oggi) ? oggi : giorni_[0];
  const lav = (extra?.lavori || []).filter(([n]) => !schede[n] || !fermoP(n)), f = PI.previsione(piano, lav, adesso, Math.max(1, Math.min(120, diff(oggi, giorni_[6]) + 1))), mod = sporcoPiano(), foc = document.activeElement?.id;
  const cella = (g, c) => {
    const x = f[g]?.[c.id], fisse = piano.voci.filter(v => v.g === g && v.c === c.id), fatte = fisse.filter(v => v.s === 'fatto' || v.s === 'bloccato' || g < oggi), sess = g <= oggi ? fattiIl(g, c.id) : [], n = PI.turni(piano, g, c.id), prima = c.dal && g < c.dal;
    return `<div class="cella ${g === giornoSel ? 'qui' : ''} ${!n ? 'zero' : ''}" data-drop="${g}|${esc(c.id)}">${g >= oggi ? `<div class="tn"><button type="button" data-a="turni" data-g="${g}" data-n="${esc(c.id)}" data-k="-1" id="tm-${g}-${esc(c.id)}" aria-label="Un turno in meno" ${n && !prima ? '' : 'disabled'}>−</button><span>${prima ? `parte il ${esc(quando(c.dal))}` : n ? `${n} ${n === 1 ? 'turno' : 'turni'}` : 'pausa'}</span><button type="button" data-a="turni" data-g="${g}" data-n="${esc(c.id)}" data-k="1" id="tp-${g}-${esc(c.id)}" aria-label="Un turno in più" ${prima || n >= 6 ? 'disabled' : ''}>+</button></div>` : ''}
     ${sess.map(y => cartaPiano({ ...y, tipo: 'fatta' })).join('')}${fatte.filter(v => !sess.some(y => y.p === v.p)).map(v => cartaPiano({ v, tipo: v.s === 'fatto' ? 'fatta' : 'fissa' })).join('')}
     ${x ? x.dentro.map(y => cartaPiano({ ...y, tipo: 'fissa' })).join('') + x.libere.map(y => y.t ? cartaPiano({ ...y, g, c: c.id, tipo: 'prevista' }) : `<div class="lav vuoto"><small>${esc(y.ora || '')}</small><span>libero</span></div>`).join('') + x.slittano.map(id => cartaPiano({ v: piano.voci.find(v => v.id === id), tipo: 'slitta' })).join('') : ''}
     ${g >= oggi && !prima ? `<button type="button" class="agg" data-a="nuovavoce" data-g="${g}" data-n="${esc(c.id)}" id="ag-${g}-${esc(c.id)}" aria-label="Aggiungi un lavoro il ${esc(quando(g))}, ${esc(c.nome)}">+</button>` : ''}</div>`;
  };
  const v = voceSel && piano.voci.find(x => x.id === voceSel);
  $('piano').innerHTML = `${pianoErr ? `<p class="tag flag">${esc(pianoErr)}</p>` : ''}<div class="pgiu"><button type="button" data-a="sett" data-k="-7" aria-label="Settimana prima">‹</button><h1>${esc(quando(giorni_[0]))} – ${esc(quando(giorni_[6]))}</h1><button type="button" data-a="sett" data-k="7" aria-label="Settimana dopo">›</button><button type="button" data-a="sett" data-k="0">Oggi</button></div>${dSuona()}
   <div class="striscia">${giorni_.map(g => `<button type="button" data-a="giorno" data-g="${g}" aria-pressed="${g === giornoSel}" class="${g === oggi ? 'oggiG' : ''}"><small>${nomeG(g)}</small><b>${+g.slice(8)}</b><span>${piano.conti.map((c, i) => `<i class="k${i}" style="--n:${f[g] ? f[g][c.id].dentro.length + f[g][c.id].libere.length : fattiIl(g, c.id).length}"></i>`).join('')}</span></button>`).join('')}</div>
   <div class="settimana"><div class="testeG"><span></span>${giorni_.map(g => `<b class="${g === oggi ? 'oggiG' : ''}">${nomeG(g)} ${+g.slice(8)}</b>`).join('')}</div>${piano.conti.map((c, i) => `<div class="conto k${i}"><div class="chiC"><b>${esc(c.nome)}</b><small>${esc(c.orari.join(' · ') || 'nessun orario')}</small>${c.id === 'mac' ? `<small class="${vistoMac().vivo ? '' : 'spento'}">${esc(dMac())}</small>` : ''}</div>${giorni_.map(g => cella(g, c)).join('')}</div>`).join('')}</div>
   <p class="legP"><span class="lav fissa">deciso da te</span><span class="lav prevista">previsto: toccalo per fissarlo</span><span class="lav fatta">✓ fatto</span></p>
   ${v ? moduloVoce(v) : ''}
   ${dCarico(giorni_, f, oggi)}
   <details class="gruppo" data-g="chi" ${gruppi.has('chi') ? 'open' : ''}><summary><b>Chi fa cosa</b><span>${[...piano.conti, { id: 'auto', nome: 'Auto' }].map(c => `${esc(c.nome)} ${Object.keys(schede).filter(n => PI.scelta(piano, n) === c.id).length}`).join(' · ')}</span></summary><div class="dentro"><p class="hint">Auto: il lavoro lo prende il primo account con un turno libero.</p><div class="chi2">${areeVive().map(a => { const nn = Object.keys(schede).filter(n => area(n) === a).sort(), sc = nn.map(n => PI.scelta(piano, n)); return `<div style="--c:${coloreArea(a)}"><div class="rigaC tuttaA"><h3><i></i>${esc(a)}</h3>${segConto('ca-' + slug(a), 'contoarea', a, sc.every(x => x === sc[0]) ? sc[0] : '', 'Tutta l’area ' + a)}</div>${nn.map(n => `<div class="rigaC"><span>${esc(titoloP(n))}</span>${segConto('co-' + n, 'conto', n, PI.scelta(piano, n), titoloP(n))}</div>`).join('')}</div>`; }).join('')}</div></div></details>
   <details class="gruppo" data-g="orari" ${gruppi.has('orari') ? 'open' : ''}><summary><b>Account e orari</b><span>${piano.conti.map(c => `${esc(c.nome)} ${esc(c.orari.join(', '))}`).join(' · ')}</span></summary><div class="dentro indg">${piano.conti.map((c, i) => `<div><label class="lbl" for="cn-${i}">Nome</label><input id="cn-${i}" data-pc="${i}.nome" value="${esc(c.nome)}"><label class="lbl" for="co-${i}">Orari dei turni (ora di Roma)</label><input id="co-${i}" data-pc="${i}.orari" value="${esc(c.orari.join(', '))}" placeholder="10:37, 19:37"><label class="lbl" for="cd-${i}">Lavora dal</label><input type="date" id="cd-${i}" data-pc="${i}.dal" value="${esc(c.dal || '')}"><p class="hint">${esc(c.nota || '')}</p></div>`).join('')}</div></details>
   ${mod || salvando ? `<div class="barra"><div class="in"><span style="flex:1">Non salvato</span><button type="button" data-a="scartapiano">Lascia stare</button><button type="button" class="primo" data-a="salvapiano" id="salvapiano" ${salvando || pianoErr ? 'disabled' : ''}>${salvando ? 'Salvo…' : 'Salva'}</button></div></div>` : ''}`;
  if (foc && $(foc) && !$(foc).disabled) $(foc).focus({ preventScroll: true });
}
function idee(n) { const s = schede[n] && viva(n); return s ? [...new Set([...S.programma(s, roma()).map(x => x.t), ...s.roadmap.filter(p => !p.fatto && !scartato(s, p.t)).flatMap(p => p.sub.length ? p.sub.filter(x => !x.fatto && !scartato(s, x.t)).map(x => x.t) : [p.t])].map(S.piano))] : []; }
function moduloVoce(v) {
  const l = piano.voci.filter(x => x.g === v.g && x.c === v.c), i = l.indexOf(v);
  return `<section class="modulo ${diff(settimana0, v.g) > 3 ? 'sx' : ''}" id="modulo" style="--c:${schede[v.p] ? areaVar(v.p) : 'var(--a9)'}" aria-label="Lavoro scelto"><div class="tit"><h2>Lavoro</h2><button type="button" class="x" data-a="chiudivoce" aria-label="Chiudi">×</button></div>
   <div class="spostaG"><button type="button" data-a="vgiorno" data-k="-1" id="vs-ieri" aria-label="Sposta al giorno prima" ${v.g > roma().slice(0, 10) ? '' : 'disabled'}>‹</button><b>${nomeG(v.g)} ${esc(quando(v.g))}</b><button type="button" data-a="vgiorno" data-k="1" id="vs-domani" aria-label="Sposta al giorno dopo">›</button></div>
   <div class="indg"><div><label class="lbl" for="mv-p">Progetto</label><select id="mv-p" data-pv="p"><option value="">Nessuno: lavoro libero</option>${areeVive().map(a => `<optgroup label="${esc(a)}">${Object.keys(schede).filter(n => area(n) === a).sort().map(n => `<option value="${esc(n)}" ${n === v.p ? 'selected' : ''}>${esc(titoloP(n))}</option>`).join('')}</optgroup>`).join('')}</select>
    <label class="lbl" for="mv-t">Cosa fare</label><textarea id="mv-t" data-pv="t" rows="2" placeholder="Vuoto = il prossimo passo di quel progetto">${esc(v.t)}</textarea>${idee(v.p).filter(x => x !== v.t).length ? `<details class="piu"><summary>Scegli tra i passi del progetto</summary><div class="idee">${idee(v.p).filter(x => x !== v.t).slice(0, 12).map(x => `<button type="button" data-a="idea" data-k="${esc(x)}">${inl(x)}</button>`).join('')}</div></details>` : ''}</div>
   <div><span class="lbl">Chi lo fa</span><div class="seg">${piano.conti.map(c => `<button type="button" aria-pressed="${c.id === v.c}" data-a="vconto" data-k="${esc(c.id)}" id="mv-c-${esc(c.id)}">${esc(c.nome)}</button>`).join('')}</div><label class="lbl" for="mv-g">Giorno</label><input type="date" id="mv-g" data-pv="g" value="${v.g}" min="${roma().slice(0, 10)}">
    <div class="tasti"><button type="button" data-a="vsposta" data-k="-1" id="vs-su" ${i > 0 ? '' : 'disabled'}>↑ Prima</button><button type="button" data-a="vsposta" data-k="1" id="vs-giu" ${i < l.length - 1 ? '' : 'disabled'}>↓ Dopo</button><button type="button" data-a="vcopia" id="vs-copia">Ripeti domani</button><button type="button" data-a="vvia">Togli</button></div>${schede[v.p] && v.p ? `<p><a href="#/p/${esc(v.p)}">Apri il progetto</a></p>` : ''}</div></div></section>`;
}
const segConto = (id, az, n, ora, nome) => `<div class="seg" role="group" aria-label="${esc(nome)}">${[...piano.conti, { id: 'auto', nome: 'Auto' }].map(c => `<button type="button" id="${esc(id)}-${esc(c.id)}" aria-pressed="${ora === c.id}" data-a="${az}" data-n="${esc(n)}" data-k="${esc(c.id)}">${esc(c.nome)}</button>`).join('')}</div>`;
/* il carico della settimana mostrata: turni già fatti e turni che restano, per account */
function dCarico(gg, f, oggi) {
  const l = piano.conti.map((c, i) => { const fatti = gg.reduce((a, g) => a + (g <= oggi ? fattiIl(g, c.id).length : 0), 0), previsti = gg.reduce((a, g) => a + (f[g] ? f[g][c.id].dentro.length + f[g][c.id].libere.filter(x => x.t).length : 0), 0), liberi = gg.reduce((a, g) => a + (f[g] ? f[g][c.id].libere.filter(x => !x.t).length : 0), 0); return { c, i, fatti, previsti, liberi }; }), max = Math.max(1, ...l.map(x => x.fatti + x.previsti + x.liberi));
  return `<section class="carico" aria-label="Carico della settimana"><h2>Carico della settimana</h2>${l.map(x => `<div class="k${x.i}"><b>${esc(x.c.nome)}</b><span class="tacche" aria-hidden="true">${[['f', x.fatti], ['p', x.previsti], ['l', x.liberi]].map(([k, n]) => `<i class="${k}" style="width:${n / max * 100}%"></i>`).join('')}</span><small>${x.fatti} fatti · ${x.previsti} in programma · ${x.liberi} liberi</small></div>`).join('')}</section>`;
}
const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function aggVoce(p, t, g, c) { const v = { id: nuovoId(), g, c, p, t, s: 'da fare' }; piano.voci.push(v); voceSel = v.id; giornoSel = g; }
function spostaVoce(id, g, c, prima) { const v = piano.voci.find(x => x.id === id); if (!v || g < roma().slice(0, 10)) return; piano.voci = piano.voci.filter(x => x !== v); Object.assign(v, { g, c }); if (v.s === 'fatto') v.s = 'da fare'; const k = prima && prima !== id ? piano.voci.findIndex(x => x.id === prima) : -1; k < 0 ? piano.voci.push(v) : piano.voci.splice(k, 0, v); giornoSel = g; }
function mostraModulo(fuoco) { dPiano(); if (fuoco) $(fuoco)?.focus({ preventScroll: true }); }
function clicPiano(t) {
  const d = t.dataset, a = d.a, v = voceSel && piano.voci.find(x => x.id === voceSel);
  if (d.voce) { voceSel = voceSel === d.voce ? null : d.voce; return mostraModulo(); }
  if (d.prev) { const [p, tt, g, c] = JSON.parse(d.prev); aggVoce(p, S.piano(tt), g, c); return mostraModulo(); }
  if (a === 'suona') { suona = 'chiede'; dPiano(); return $('suonasi')?.focus({ preventScroll: true }); }
  if (a === 'suonac') { suonaC = +d.k; return dPiano(); }
  if (a === 'suonano') { suona = ''; return dPiano(); }
  if (a === 'suonasi') return suona === 'invio' ? null : faiPartire();
  if (a === 'sett') { settimana0 = +d.k ? PI.piu(settimana0, +d.k) : lunedi(roma().slice(0, 10)); if (!+d.k) giornoSel = roma().slice(0, 10); return dPiano(); }
  if (a === 'giorno') { giornoSel = d.g; return dPiano(); }
  if (a === 'turni') { piano.turni[d.g] = { ...piano.turni[d.g], [d.n]: Math.max(0, Math.min(6, PI.turni(piano, d.g, d.n) + +d.k)) }; const c = piano.conti.find(x => x.id === d.n); if (piano.turni[d.g][d.n] === c.orari.length) { delete piano.turni[d.g][d.n]; if (!Object.keys(piano.turni[d.g]).length) delete piano.turni[d.g]; } return dPiano(); }
  if (a === 'nuovavoce') { aggVoce('', '', d.g, d.n); return mostraModulo('mv-p'); }
  if (a === 'conto') { piano.progetti[d.n] = d.k; return dPiano(); }
  if (a === 'contoarea') { Object.keys(schede).filter(n => area(n) === d.n).forEach(n => { piano.progetti[n] = d.k; }); return dPiano(); }
  if (a === 'salvapiano') return salvaPiano();
  if (a === 'scartapiano') { piano = PI.leggi(JSON.parse(pianoBase)); voceSel = null; return dPiano(); }
  if (a === 'chiudivoce') { if (v && !v.t && !v.p) piano.voci = piano.voci.filter(x => x !== v); voceSel = null; return dPiano(); }
  if (!v) return;
  if (a === 'vgiorno') { const g = PI.piu(v.g, +d.k); if (g < roma().slice(0, 10)) return; v.g = giornoSel = g; settimana0 = lunedi(g); }
  else if (a === 'idea') v.t = d.k; else if (a === 'vconto') v.c = d.k; else if (a === 'vvia') { piano.voci = piano.voci.filter(x => x !== v); voceSel = null; }
  else if (a === 'vcopia') { const g = PI.piu(v.g, 1); aggVoce(v.p, v.t, g, v.c); if (!(g >= settimana0 && g <= PI.piu(settimana0, 6))) settimana0 = lunedi(g); }
  else if (a === 'vsposta') { const l = piano.voci.filter(x => x.g === v.g && x.c === v.c), o = l[l.indexOf(v) + +d.k]; if (!o) return; const i = piano.voci.indexOf(v), j = piano.voci.indexOf(o); [piano.voci[i], piano.voci[j]] = [o, v]; } else return;
  dPiano();
}
function campoPiano(e, fine) {
  const t = e.target, v = piano.voci.find(x => x.id === voceSel);
  if (t.dataset.pv && v) { const k = t.dataset.pv; if (k === 't') { v.t = t.value; if (!fine) return conservaPiano(); } else if (!fine) return; else if (k === 'g') { if (!PI.giornoOk(t.value) || t.value < roma().slice(0, 10)) return dPiano(); v.g = t.value; giornoSel = v.g; settimana0 = lunedi(v.g); } else { v.p = t.value; if (v.p) v.c = PI.contoDi(piano, v.p); } return dPiano(); }
  if (t.dataset.pc && fine) { const [i, k] = t.dataset.pc.split('.'), c = piano.conti[+i]; if (k === 'orari') { const l = t.value.split(/[\s,;]+/).filter(Boolean).map(o => o.replace('.', ':').replace(/^(\d):/, '0$1:')); if (l.some(o => !PI.oraOk(o)) || l.length > 6) { avvisa('Scrivi gli orari così: 10:37, 19:37 (al massimo 6).'); return dPiano(); } c.orari = [...new Set(l)].sort(); } else if (k === 'dal') { if (t.value) c.dal = t.value; else delete c.dal; } else c.nome = t.value.trim() || c.nome; dPiano(); }
}
document.addEventListener('dragstart', e => { const x = e.target.closest?.('[data-voce]'); if (x) { e.dataTransfer.setData('text/plain', x.dataset.voce); e.dataTransfer.effectAllowed = 'move'; } });
document.addEventListener('dragover', e => { const x = e.target.closest?.('[data-drop]'); document.querySelectorAll('.cella.sopra').forEach(y => y !== x && y.classList.remove('sopra')); if (x && x.dataset.drop.slice(0, 10) >= roma().slice(0, 10)) { e.preventDefault(); x.classList.add('sopra'); } });
document.addEventListener('drop', e => { const x = e.target.closest?.('[data-drop]'); if (!x) return; e.preventDefault(); const id = e.dataTransfer.getData('text/plain'), [g, c] = x.dataset.drop.split('|'); if (piano.voci.some(v => v.id === id)) { spostaVoce(id, g, c, e.target.closest('[data-voce]')?.dataset.voce); dPiano(); } });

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
        const x = await file(`progetti/${n}.md`), r = S.unisci(b.base, b.s, x.testo), prima = b.base;
        schede[n] = { sha: x.sha, md: x.testo, s: S.leggi(x.testo) }; b.s = r.scheda; b.base = x.testo; b.sha = x.sha; b.undo = []; b.redo = [];
        if (!r.conflitti.length) return await salva(n, tentativo + 1);
        b.bivio = { prima, nuova: x.testo };
        avvisa(`Nel frattempo su GitHub sono cambiati anche: ${r.conflitti.join(', ')}. Quali tieni?`, `<button data-a="tieni" data-n="${esc(n)}">Le mie</button><button data-a="scarta" data-n="${esc(n)}">Quelle su GitHub</button>`);
      } catch (e2) { avvisa('Non salvato: ' + e2.message + '. Le modifiche restano qui.'); }
    } else avvisa('Non salvato: ' + e.message + '. Le modifiche restano qui.');
  } finally { salvando = false; if (P() === n) conFuoco(() => disegnaProgetto(n, true)); }
}

/* si ridisegna mentre qualcuno scrive: il cursore resta dov'era, e la tastiera del telefono aperta */
function conFuoco(f) {
  const e = document.activeElement, id = e?.id, da = e?.selectionStart, a = e?.selectionEnd; f(); const x = id && $(id); if (!x || x.disabled) return;
  x.focus({ preventScroll: true }); if (typeof da === 'number') try { x.setSelectionRange(da, a); } catch (y) {}
}

/* ---------- cosa aspetta Pietro ---------- */
// «rivedere e unire» non si conta due volte: se c'è il branch, parla il branch
const piuAvanti = t => (t.match(/\(dal (\d{4}-\d\d-\d\d)\)\s*$/)?.[1] || '') > roma().slice(0, 10); // «(dal 2027-01-18)»: fino a quel giorno non aspetta nessuno
const attende = (s, n) => s.obiettivi.flatMap(o => o.voci.filter((v, i) => v.chi === 'pietro' && !v.fatto && !piuAvanti(v.t) && o.voci.slice(0, i).every(w => w.fatto || w.chi === 'auto')).map(v => ({ t: v.t, o: o.titolo }))).filter(v => !(n && /^rivedere e unire/i.test(v.t) && revisioni(n).length));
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
const slugArea = a => slug(a), areeVive = () => [...new Set([...(extra?.aree || []), 'Senza area'])].filter(a => Object.keys(schede).some(n => area(n) === a));
const coloreArea = a => { const i = (extra?.aree || []).indexOf(a); return `var(--a${i < 0 || i > 5 ? 9 : i})`; };
const frase = s => { const d = document.createElement('div'); d.innerHTML = md(testoSez(s, 'descrizione')); const p = (d.querySelector('p')?.textContent || '').replace(/^Cos['’]è[:.]?\s*/, '') || vuotaS, m = p.match(/^.{25,}?[.;](?=\s)/)?.[0] || p; return (m.length > 190 ? m.slice(0, 185).replace(/\s\S*$/, '') + '…' : m.replace(/[:;]$/, '.')).replace(/^[a-zàèéìòù]/, c => c.toUpperCase()); };
const nAtt = n => attende(viva(n), n).length + revisioni(n).length;
const fermoP = n => { const v = viva(n).fm.v; return v.priorita === 'ferma' || v.delega === 'no'; };
const prossimo = n => fermoP(n) ? null : S.programma(viva(n), roma()).find(y => !y.attesa);
const LUOGHI = [['', 'Mappa'], ['piano', 'Piano'], ['te', 'Aspetta te'], ['claude', 'Claude'], ['elenco', 'Elenco'], ['nuovo', 'Nuovo']];
/* la barra in alto è la stessa ovunque: dove sono, dove posso andare */
function testa(briciole, voci, dove, lati = '') {
  return `<header class="testa"><div class="su"><div class="bric" aria-label="Percorso">${briciole.map(([h, t, c], i) => i === briciole.length - 1 ? `<b${c ? ` style="--c:${c}"` : ''}>${c ? '<i></i>' : ''}${esc(t)}</b>` : `<a href="${h}"${c ? ` style="--c:${c}"` : ''}>${c ? '<i></i>' : ''}${esc(t)}</a><span aria-hidden="true">›</span>`).join('')}</div>${lati}<input id="salto" list="tutti" placeholder="Vai a…" aria-label="Vai a un progetto" autocomplete="off"><datalist id="tutti">${Object.keys(schede).map(n => `<option value="${esc(viva(n).titolo)}">`).join('')}</datalist></div>
   <nav aria-label="Sezioni"><div class="in">${voci.map(([h, t, k]) => `<a href="${h}" data-luogo="${esc(k)}"${k === dove ? ' aria-current="page"' : ''}>${t}</a>`).join('')}<span id="nav-viste" hidden></span></div></nav></header>`;
}
function geometria(a) { // distanza = priorità, altezza = lavoro recente, intensità = freschezza, spicchio e colore = area
  const aree = areeVive(), tutti = Object.keys(schede), giri = Object.keys(PRI).filter(k => k !== 'ferma' || tutti.some(n => viva(n).fm.v.priorita === 'ferma')), pos = {}, settori = [], raggi = [], g = .34;
  const pesi = aree.map(x => Math.max(1.6, tutti.filter(n => area(n) === x).length)), tot = pesi.reduce((p, q) => p + q, 0); let ang = 0, r = .45;
  aree.forEach((x, i) => { const w = pesi[i] / tot * Math.PI * 2; settori.push({ a0: ang, a1: ang + w, id: 'area:' + x, area: x, colore: coloreArea(x), forte: a === x }); ang += w; });
  for (const k of giri) {
    const l = tutti.filter(n => (PRI[viva(n).fm.v.priorita] ? viva(n).fm.v.priorita : 'ferma') === k); r += .85;
    settori.forEach(x => { const m = l.filter(n => area(n) === x.area); r = Math.max(r, m.length * .82 / (x.a1 - x.a0)); });
    settori.forEach(x => { const m = l.filter(n => area(n) === x.area).sort(); m.forEach((n, i) => { const t = x.a0 + (x.a1 - x.a0) * (i + .5) / m.length; pos[n] = [r * Math.cos(t), r * Math.sin(t)]; }); });
    raggi.push(r + .42);
  }
  const R = r + .55; settori.forEach(x => x.r = R);
  const pezzi = tutti.map(n => {
    const ris = (storia[n]?.repo || []).length && storia[n].repo.every(x => x.riservata), w = settimane(n).reduce((p, q) => p + q, 0), gg = extra?.progetti?.[n]?.giorni ?? 90, spento = a && area(n) !== a;
    return { id: n, base: Scena.ngono(...pos[n], g, 6, .3), h: spento ? .06 : .14 + .3 * Math.sqrt(Math.min(w, 60)), colore: areaVar(n), sfuma: spento ? .75 : Math.min(.72, Math.max(0, gg - 5) / 50), filo: ris, alfa: ris ? .3 : 1, palla: !spento && nAtt(n) ? 'var(--cor)' : '' };
  });
  const pr = { alta: 6, media: 3, bassa: 1, ferma: 0 };
  const nomiP = tutti.map(n => { const p = pezzi.find(x => x.id === n); return { id: n, x: pos[n][0], y: p.h, z: pos[n][1], t: viva(n).titolo.replace(/\s*\(.*\)$/, ''), sopra: p.palla ? 30 : 6, peso: (a === area(n) ? 20 : 0) + (pr[viva(n).fm.v.priorita] || 0) + (nAtt(n) ? 1 : 0), nascosto: a ? area(n) !== a : !(viva(n).fm.v.priorita === 'alta' || n === sceltoP), colore: areaVar(n), n }; });
  const nomiA = settori.map(x => { const t = (x.a0 + x.a1) / 2; return { id: x.id, x: (R + .1) * Math.cos(t), y: 0, z: (R + .1) * Math.sin(t), t: x.area, peso: 10, sopra: -14, classe: 'zona', colore: x.colore, nascosto: a && a !== x.area }; });
  return { R, H: 2.4, settori, anelli: raggi.slice(0, -1), pezzi, nomi: [...nomiA, ...nomiP], bordoV: 34 };
}
function camera(a, G) { if (!a) return { giro: .35, zoom: 1, x: 0, z: 0 }; const x = G.settori.find(y => y.area === a), t = (x.a0 + x.a1) / 2, r = G.R * .52, amp = Math.max(.5, Math.min(2.2, x.a1 - x.a0)); return { giro: Math.PI / 2 - t, zoom: Math.min(1.9, 2.3 / (.6 + amp * .5)), x: r * Math.cos(t), z: r * Math.sin(t) }; }
const boxScena = aiuto => `<div class="scena" id="scena"><canvas tabindex="0" role="img" aria-label="${aiuto}"></canvas><div class="nomi"></div><div class="mano"><button type="button" data-a="gira" data-k="-0.6" aria-label="Gira a sinistra">↺</button><button type="button" data-a="gira" data-k="0.6" aria-label="Gira a destra">↻</button><button type="button" data-a="pianta" id="pianta" aria-pressed="${piantaSu}">Dall'alto</button></div></div>`;
function monta(scegli) { scena?.ferma(); scena = Scena.crea($('scena'), scegli); self.__scena = scena; return scena; }
function schedina(n) {
  const s = viva(n), a = S.avanzamento(s), pr = prossimo(n), t = nAtt(n), v = s.fm.v;
  return `<div class="scelta" style="--c:${areaVar(n)}"><div class="tit"><span class="anello">${anello(a.tot ? a.fatte / a.tot : 0, 21, `${a.fatte}/${a.tot}`)}</span><h2>${esc(s.titolo)}</h2><button type="button" class="x" data-a="lascia" aria-label="Chiudi la scelta">×</button></div><p>${esc(frase(s))}</p>
   <p class="hint">${v.priorita === 'ferma' || v.delega === 'no' ? 'In pausa.' : pr ? `<b>Poi:</b> ${inl(pr.t)}` : 'Niente di deciso.'}</p><a class="btn primo" href="#/p/${esc(n)}">Entra</a>${t ? ` <span class="conta">${t}</span> <span class="hint">${t === 1 ? 'cosa aspetta te' : 'cose aspettano te'}</span>` : ''}</div>`;
}
function primoLavoro() {
  const f = PI.previsione(piano, (extra?.lavori || []).filter(([n]) => !schede[n] || !fermoP(n)), roma(), 14);
  for (const g in f) { const l = piano.conti.flatMap(c => [...f[g][c.id].dentro.map(x => ({ g, ora: x.ora, p: x.v.p, t: x.v.t })), ...f[g][c.id].libere.filter(x => x.t).map(x => ({ g, ...x }))]).sort((a, b) => (a.ora || '~').localeCompare(b.ora || '~')); if (l.length) return l[0]; }
  return null;
}
function dScelta() {
  const { a } = rotta(), tutto = totale(), lav = primoLavoro();
  $('scelta').innerHTML = sceltoP ? schedina(sceltoP) : a ? '' : `<div class="oggi"><a href="#/te"><b>${tutto}</b><span>${tutto === 1 ? 'cosa aspetta' : 'cose aspettano'} te</span></a>${lav ? `<a href="#/piano"><small>Prossimo turno · ${esc(quando(lav.g))}${lav.ora ? ' alle ' + esc(lav.ora) : ''} · ${esc(titoloP(lav.p))}</small><span>${esc(nudo(lav.t || 'Claude sceglie').replace(/[*`]/g, ''))}</span></a>` : ''}</div>`;
}
const totale = () => Object.keys(schede).reduce((t, n) => t + attende(viva(n), n).length, 0) + (extra?.decisioni || []).length + (extra?.revisioni || []).length;
function dAlbero() {
  const { a } = rotta(), ord = Object.keys(PRI);
  $('albero').innerHTML = areeVive().map(x => { const l = Object.keys(schede).filter(n => area(n) === x).sort((p, q) => ord.indexOf(viva(p).fm.v.priorita) - ord.indexOf(viva(q).fm.v.priorita) || viva(p).titolo.localeCompare(viva(q).titolo, 'it')), t = l.reduce((k, n) => k + (nAtt(n) ? 1 : 0), 0);
    return `<div class="ramo" style="--c:${coloreArea(x)}"><a class="capo" href="${a === x ? '#/' : '#/a/' + slugArea(x)}" aria-expanded="${a === x}"><i></i><span>${esc(x)}</span><small>${l.length}</small><em>${a === x ? '▴' : '▾'}</em></a>${a === x ? `<ul>${l.map(n => { const v = S.avanzamento(viva(n)); return `<li><a href="#/p/${esc(n)}" data-su="${esc(n)}"><span class="q" style="--q:${v.tot ? v.fatte / v.tot : 0}"></span><span>${esc(viva(n).titolo)}</span>${nAtt(n) ? `<span class="palla" title="aspetta te">${nAtt(n)}</span>` : ''}</a></li>`; }).join('')}</ul>` : ''}</div>`; }).join('');
}
function legge(id) { // tocco sulla mappa
  if (!id) { sceltoP = ''; } else if (String(id).startsWith('area:')) { const a = id.slice(5); sceltoP = ''; if (rotta().a !== a) { location.hash = '#/a/' + slugArea(a); return; } location.hash = '#/'; return; } else if (sceltoP === id) { location.hash = '#/p/' + id; return; } else sceltoP = id;
  scena.scegliuto(sceltoP || null); dScelta(); if (sceltoP && innerWidth < 860) $('scelta').scrollIntoView({ block: 'nearest' });
}
function disegnaMappa(nasce) {
  const { a } = rotta(), G = geometria(a); if (sceltoP && a && area(sceltoP) !== a) sceltoP = '';
  document.title = (a ? a + ' · ' : '') + 'Pannello dei progetti';
  $('app').querySelector('.testa')?.remove();
  $('app').insertAdjacentHTML('afterbegin', testa(a ? [['#/', 'Progetti'], ['', a, coloreArea(a)]] : [['', 'Progetti']], LUOGHI.map(([k, t]) => ['#/' + k, t + (k === 'te' && totale() ? ` <span class="conta">${totale()}</span>` : ''), k]), ''));
  if (!$('scena')) { $('app').insertAdjacentHTML('beforeend', `<main class="duo">${boxScena('Mappa dei progetti: la stessa cosa si trova nell’elenco accanto. Frecce per girare.')}<div class="lato"><div id="scelta"></div><div id="albero"></div><details class="piu"><summary>Come si legge la mappa</summary><ul class="chiave"><li><svg viewBox="0 0 40 24" aria-hidden="true"><circle cx="20" cy="12" r="10"/><circle cx="20" cy="12" r="5"/><circle cx="20" cy="12" r="2" class="p"/></svg>Più al centro: priorità più alta</li><li><svg viewBox="0 0 40 24" aria-hidden="true"><path class="p" d="M4 16h8v6H4zM16 10h8v12h-8zM28 2h8v20h-8z"/></svg>Più alto: più commit in 8 settimane</li><li><svg viewBox="0 0 40 24" aria-hidden="true"><path class="p" d="M4 6h10v14H4z"/><path class="p" opacity=".5" d="M16 6h10v14H16z"/><path class="p" opacity=".2" d="M28 6h10v14H28z"/></svg>Più sbiadito: fermo da più tempo</li><li><svg viewBox="0 0 40 24" aria-hidden="true"><circle class="t" cx="20" cy="12" r="7"/></svg>Pallina: qualcosa aspetta te</li><li><svg viewBox="0 0 40 24" aria-hidden="true"><path d="M13 5h14v15H13z"/></svg>Solo contorno: repo riservata, attività non mostrata</li></ul></details></div></main>`); monta(legge); nasce = true; }
  dScelta(); dAlbero(); scena.mostra(G, { sel: sceltoP || null, nasce, camera: { alt: piantaSu ? Math.PI / 2 - .001 : .62, ...camera(a, G) } }); disegnato = '';
}
function disegnaPanoramica() {
  const { luogo } = rotta();
  if (!luogo) { if (!$('scena') || disegnato !== '') { $('app').innerHTML = ''; } return disegnaMappa(false); }
  scena?.ferma(); scena = null;
  const nomi = Object.keys(schede), dec = extra?.decisioni || [], rev = extra?.revisioni || [], tot = totale(), rec = nomi.filter(n => S.daRecepire(schede[n].s));
  const att = nomi.flatMap(n => attende(viva(n), n).map(v => [n, `${inl(v.t)} <span class="hint">${esc(v.o)}</span>`])), perP = {}; att.forEach(([n, h]) => (perP[n] = perP[n] || []).push(h)); rev.forEach(r => (perP[r[0]] = perP[r[0]] || []).push(`Rivedi e unisci ${linkRev(r)}`));
  const ord = Object.keys(perP).filter(n => schede[n]).sort((p, q) => Object.keys(PRI).indexOf(viva(p).fm.v.priorita) - Object.keys(PRI).indexOf(viva(q).fm.v.priorita));
  const sett = (extra?.settimana || []).map(r => { const [d, p, ...e] = r.split(' · '); return `${esc(quando(d))}, ${schede[p] ? linkP(p) + ': ' : ''}${inl(e.join(' · '))}`; });
  const corpo = {
    piano: () => '<div id="piano"></div>',
    te: () => `<h1>${tot} cose aspettano te</h1><p class="lead">Dal progetto con priorità più alta. Apri una riga per vedere cosa serve.</p>${dec.length ? `<details class="fila"><summary><b>Decisioni generali</b><span class="conta">${dec.length}</span></summary>${lista(dec.map(inl), '', 99)}</details>` : ''}${ord.map((n, i) => `<details class="fila" style="--c:${areaVar(n)}" ${i ? '' : 'open'}><summary><i></i><b>${esc(viva(n).titolo)}</b><span class="conta">${perP[n].length}</span></summary><ul>${perP[n].map(h => `<li>${h}</li>`).join('')}</ul><a class="btn" href="#/p/${esc(n)}">Apri il progetto</a></details>`).join('') || (dec.length ? '' : '<p>Niente.</p>')}`,
    claude: () => `<h1>Il lavoro di Claude</h1>${rec.length ? `<p><span class="tag flag">✎ prima di tutto</span> recepisce le tue modifiche a ${rec.map(n => linkP(n)).join(', ')}.</p>` : ''}<div class="due"><div class="box"><h3>Prossimi</h3>${lista((extra?.lavori || []).map(([n, t]) => `${linkP(n)}: ${inl(t)}`), 'Niente in programma.', 4, 'ol')}</div><div class="box"><h3>Fatti in 7 giorni</h3>${lista(sett, 'Nessuna sessione.', 3)}</div></div>`,
    elenco: () => `<h1>Elenco</h1><div class="cerca"><input id="q" type="search" placeholder="Cerca in titoli e schede" aria-label="Cerca" value="${esc(filtro.testo)}"><select id="mostra" aria-label="Mostra">${[['', 'Tutti'], ['te', 'Aspettano te'], ['rec', 'Da recepire'], ['fermi', 'Fermi da oltre 30 giorni']].map(([k, t]) => `<option value="${k}"${filtro.mostra === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
     <div class="filtri"><button data-area="">Tutte le aree</button>${(extra?.aree || []).map((a, i) => `<button data-area="${esc(a)}" style="--c:var(--a${i > 5 ? 9 : i})"><i></i>${esc(a)}</button>`).join('')}</div><div id="elenco"></div>`,
    nuovo: () => `<h1>Nuovo progetto</h1><p class="lead">Bastano un nome e cosa vuoi ottenere: al turno dopo Claude lo studia e scrive descrizione, stato dell'arte e roadmap.</p>
     <form id="f-nuovo" class="stretto"><label class="lbl" for="np-t">Nome</label><input id="np-t" maxlength="80"><label class="lbl" for="np-o">Output atteso: cosa deve esistere alla fine</label><textarea id="np-o"></textarea><p><button class="primo">Crea la scheda</button></p></form>
     <p class="hint">${extra ? `Dati calcolati il ${esc(quando(extra.oggi))}. ` : 'Dati calcolati non disponibili. '}Schede lette ora da GitHub.</p><p><button data-a="ricarica">Ricarica</button>${tokenApp ? '' : ' <button data-a="esci">Scollega questo browser</button>'}</p>` }[luogo]();
  const t = LUOGHI.find(l => l[0] === luogo)[1]; document.title = t + ' · Pannello dei progetti';
  $('app').innerHTML = testa([['#/', 'Progetti'], ['', t]], LUOGHI.map(([k, x]) => ['#/' + k, x + (k === 'te' && tot ? ` <span class="conta">${tot}</span>` : ''), k]), luogo) + `<main class="band"><div class="in">${corpo}</div></main>`;
  if (luogo === 'elenco') disegnaElenco(); if (luogo === 'piano') dPiano(); disegnato = luogo;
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
  const s = bozza(n).s, v = s.fm.v, x = extra?.progetti?.[n] || {};
  $('p-hero').innerHTML = `<h1>${esc(s.titolo)}</h1><p class="lead">${esc(frase(s))}</p>${S.daRecepire(schede[n].s) || x.stato_vecchio || futura(v.avvio) ? `<p class="flags">${S.daRecepire(schede[n].s) ? '<span class="tag flag">✎ da recepire</span>' : ''}${x.stato_vecchio ? ' <span class="tag flag">↻ stato da aggiornare</span>' : ''}${futura(v.avvio) ? ` <span class="tag">parte il ${esc(quando(v.avvio))}</span>` : ''}</p>` : ''}`;
  const a = S.avanzamento(s), vs = vistePrg[n], sett = settimane(n, 4).reduce((p, q) => p + q, 0), ris = (storia[n]?.repo || []).some(r => r.riservata);
  $('p-cifre').innerHTML = [...(vs?.cifre?.slice(0, 4) || []), [`${a.fatte}/${a.tot}`, 'voci degli obiettivi fatte'], [x.ultimo_commit ? da(giorni(x.ultimo_commit)) : '–', 'ultimo commit'], [ris ? '–' : String(sett) + ((storia[n]?.repo || []).some(q => q.dal && giorni(q.dal) < 28) ? '+' : ''), ris ? 'commit: repo riservata' : 'commit in 4 settimane'], [`${x.sessioni7 || 0}/${v.sessioni_settimana || 0}`, 'sessioni di Claude in 7 giorni']].map(([b, t]) => `<div><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join('');
}
function dAdesso(n) {
  const s = bozza(n).s, v = s.fm.v, pr = S.programma(s, roma()), pronte = pr.filter(x => !x.attesa), attesa = pr.filter(x => x.attesa), fatte = new Set(s.obiettivi.flatMap(o => o.voci).filter(y => y.fatto).map(y => S.piano(y.t)));
  const ferma = v.priorita === 'ferma' ? 'La priorità è «ferma»: Claude non ci lavora.' : v.delega === 'no' ? 'La delega è «no»: Claude non ci lavora.' : !+v.sessioni_settimana ? 'Zero sessioni a settimana: Claude non ci lavora.' : futura(v.avvio) ? `Claude parte il ${quando(v.avvio)}.` : '';
  const te = [...attende(s, n).map(y => `${inl(y.t)} <span class="hint">${esc(y.o)}</span>`), ...revisioni(n).map(r => 'Rivedi e unisci ' + linkRev(r))], ap = ['a-poi', 'a-te', 'a-tu'].filter(i => $(i)?.open), D = (id, t, q, c) => `<details id="${id}" class="riga1" ${ap.includes(id) ? 'open' : ''}><summary>${t}${q}</summary>${c}</details>`;
  $('p-adesso').innerHTML = `<div class="ora"><small>${ferma ? 'In pausa' : pronte.length ? 'Claude farà' : 'Claude aspetta una scelta'}</small>${ferma ? `<p class="big">${esc(ferma)}</p>` : pronte.length ? `<p class="big">${inl(pronte[0].t)}</p><p class="hint">${esc(FONTE[pronte[0].fonte])}</p>` : '<p class="big">Scegli «Prima» su un passo qui sotto.</p>'}</div>
   ${(l => l.length ? `<p class="hint">Nel <a href="#/piano">piano</a>: ${l.map(x => `${esc(quando(x.g))}, ${esc(piano.conti.find(c => c.id === x.c).nome)}`).join('; ')}</p>` : '')(piano.voci.filter(x => x.p === n && x.s !== 'fatto').slice(0, 4))}
   ${pronte.length > 1 || attesa.length ? D('a-poi', 'Dopo', `<span class="tag">${pronte.length - (pronte.length ? 1 : 0) + attesa.length}</span>`, `<ol>${pronte.slice(1).map(y => `<li>${inl(y.t)} <span class="hint">${esc(FONTE[y.fonte])}</span></li>`).join('')}</ol>${attesa.length ? `<p class="hint">In attesa di una data: ${attesa.map(y => `${inl(y.t)} (${esc(quando(y.da))})`).join('; ')}</p>` : ''}`) : ''}
   ${te.length ? D('a-te', 'Aspetta te', `<span class="conta">${te.length}</span>`, `<ul>${te.map(t => `<li>${t}</li>`).join('')}</ul>`) : ''}
   ${D('a-tu', 'Dove vuoi arrivare', s.ind.output ? '<span class="tag">✓</span>' : '<span class="tag">da scrivere</span>', `${s.ind.output ? `<p>${inl(s.ind.output)}</p>` : `<p><a href="#/p/${esc(n)}/comando">Scrivi l'output atteso</a>: per Claude è il criterio con cui giudicare ogni lavoro.</p>`}${s.ind.prossime.some(y => y.trim()) ? `<ol>${s.ind.prossime.filter(y => y.trim()).map(y => `<li>${fatte.has(S.piano(y)) ? `<span class="fatta">${inl(y)}</span> ✓` : inl(y)}</li>`).join('')}</ol>` : ''}`)}`;
}
/* la salita: ogni passo è un gradino, in cima c'è l'output atteso */
const gradini = s => s.roadmap.length ? s.roadmap.map(p => ({ t: p.t, fatto: p.fatto, sub: p.sub, no: scartato(s, p.t), d: S.decisione(s, p.t) })) : s.obiettivi.map(o => ({ t: o.titolo, fatto: o.voci.length > 0 && o.voci.every(v => v.fatto), sub: o.voci.map(v => ({ t: v.t, fatto: v.fatto })), no: false }));
function salita(n) {
  const s = bozza(n).s, G = gradini(s), N = Math.max(1, G.length), w = Math.min(1, 4.5 / N), pr = prossimo(n), pezzi = [], nomi = [], inizio = Math.PI * .42, su = Math.min(.5, 2.6 / N);
  const adesso = pr ? G.findIndex(g => g.t === pr.t || g.sub.some(x => S.piano(x.t) === S.piano(pr.t))) : -1;
  G.forEach((g, i) => {
    const a0 = inizio + i * w, a1 = a0 + w - .05, m = (a0 + a1) / 2, h = .3 + su * i, fatto = g.fatto || (g.sub.length && g.sub.every(x => x.fatto)), prima = g.d?.stato === 'prima' || g.sub.some(x => S.decisione(s, x.t)?.stato === 'prima'), id = 'g' + i;
    pezzi.push({ id, base: Scena.spicchio(a0, a1, .5, 2.1), c: [1.4 * Math.cos(m), 1.4 * Math.sin(m)], y0: h - .16, h: .16, colore: g.no ? 'var(--mute)' : 'var(--c)', sfuma: g.no ? .8 : fatto || i === adesso || prima ? 0 : .68, scuro: !fatto && i !== adesso && !prima, numero: String(i + 1), pn: [.92 * Math.cos(m), .92 * Math.sin(m)] });
    if (!g.no) { const k = Math.min(g.sub.length, 10), file = k > 5 ? 2 : 1, per = Math.ceil(k / file); g.sub.slice(0, k).forEach((x, j) => { const f = Math.floor(j / per), q = Math.min(per, k - f * per), t = a0 + (a1 - a0) * ((j % per) + .5) / q, r = file === 1 ? 1.62 : 1.38 + f * .42, qui = i === adesso && S.piano(x.t) === S.piano(pr.t); pezzi.push({ padre: id, base: Scena.ngono(r * Math.cos(t), r * Math.sin(t), Math.min(.13, (a1 - a0) * r / q * .36), 10), y0: h, h: x.fatto ? .2 : .05, colore: x.fatto ? 'var(--c)' : 'var(--bg)', palla: qui ? 'var(--cor)' : '', rp: .13 }); });
      if (i === adesso && !g.sub.some(x => S.piano(x.t) === S.piano(pr.t))) pezzi[pezzi.length - 1 - g.sub.slice(0, k).length].palla = 'var(--cor)'; }
    nomi.push({ id, x: 2.1 * Math.cos(m), y: h, z: 2.1 * Math.sin(m), t: nudo(g.t.replace(/[~`]/g, '')).slice(0, 44), peso: (i === adesso ? 30 : 0) + N - i, sopra: -34, colore: 'var(--c)' });
  });
  const cima = .3 + su * (N - 1) + .7;
  pezzi.push({ id: 'cima', base: Scena.ngono(0, 0, .3, 12), h: cima, colore: 'var(--oro2)', sfuma: s.ind.output ? 0 : .7, palla: 'var(--oro2)', rp: .2 }); nomi.push({ id: 'cima', x: 0, y: cima, z: 0, t: s.ind.output ? 'Output atteso' : 'Output da scrivere', peso: 40, sopra: 50, classe: 'cima', colore: 'var(--oro2)' });
  return { R: 2.35, H: cima + .5, Hc: 1, settori: [{ a0: 0, a1: Math.PI * 2, r: 2.25, colore: 'var(--c)' }], pezzi, nomi, bordoV: 26 };
}
function dSalita(nasce) { const n = P(); if (!scena || !$('p-hero')) return; $('scena').style.setProperty('--c', areaVar(n)); const G = salita(n); G.pezzi.forEach(p => { if (p.colore === 'var(--c)') p.colore = areaVar(n); }); G.settori[0].colore = areaVar(n); G.nomi.forEach(x => { if (x.colore === 'var(--c)') x.colore = areaVar(n); }); scena.mostra(G, { sel: sceltoPasso >= 0 ? 'g' + sceltoPasso : null, nasce, ...(nasce ? { camera: { giro: 0, alt: piantaSu ? Math.PI / 2 - .001 : .62, zoom: 1, x: 0, z: 0 } } : {}) }); }
function scegliPasso(id) {
  const n = P(); if (id === 'cima') { location.hash = `#/p/${n}/comando`; return; } if (!id) { sceltoPasso = -1; return scena.scegliuto(null); }
  sceltoPasso = +id.slice(1); scena.scegliuto(id); if (!bozza(n).s.roadmap.length) { location.hash = `#/p/${n}/comando`; gruppi.add('obiettivi').add('ob' + sceltoPasso); return dComando(n, true); }
  aperti = new Set([sceltoPasso]); decAperta = null; dRoad(n); document.querySelector(`[data-i="${sceltoPasso}"]`)?.scrollIntoView({ block: 'nearest' });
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
  const tasti = (k, id) => `<button type="button" class="mini" data-a="apridec" data-k="${k}" id="dec-${id}" aria-expanded="${decAperta === k}">Decidi</button><button type="button" class="mini" data-a="porta" data-k="${k}" id="porta-${id}">+ obiettivo</button><button type="button" class="mini" data-a="pianifica" data-k="${k}" id="pian-${id}">Pianifica</button>`;
  $('p-road').innerHTML = !s.roadmap.length ? `<p>${vuotaS} La salita mostra gli obiettivi. Intanto puoi scrivere tu le «Prossime cose» in <a href="#/p/${esc(n)}/comando">Comando</a>.</p>` : `<ol class="road">${s.roadmap.map((p, i) => {
    const f = p.sub.filter(x => x.fatto).length;
    return `<li><span class="num">${p.sub.length ? anello(f / p.sub.length, 19) : ''}<span>${i + 1}</span></span><details data-i="${i}" ${aperti.has(i) ? 'open' : ''}><summary><span class="riga ${scartato(s, p.t) || p.fatto ? 'scartato' : ''}"><span><b>${esc(nudo(p.t.replace(/[~`]/g, '')))}</b></span><span class="riga" style="width:auto;flex:none" data-et="${esc(p.t)}">${etichetta(s, p.t)}</span></span><span class="q">${p.sub.length ? `${f}/${p.sub.length} ▾` : '▾'}</span></summary>
     ${nudo(p.t) !== p.t ? `<p class="perche">${inl(p.t.replace(/~~/g, ''))}</p>` : ''}<ul class="sub"><li><i class="vuoto"></i><span class="riga"><span class="hint" style="margin:0">Tutto il passo ${i + 1}</span>${tasti(String(i), i)}</span>${decAperta === String(i) ? pannelloDec(s, p.t, `d-${i}`) : ''}</li>
     ${p.sub.map((x, j) => `<li class="${x.fatto ? 'ok' : ''}"><i class="dot"></i><span class="riga ${scartato(s, x.t) || scartato(s, p.t) ? 'scartato' : ''}"><span>${inl(x.t)}</span><span class="riga" style="width:auto;flex:none" data-et="${esc(x.t)}">${etichetta(s, x.t)}</span>${x.fatto ? '' : tasti(`${i}.${j}`, `${i}-${j}`)}</span>${decAperta === `${i}.${j}` ? pannelloDec(s, x.t, `d-${i}-${j}`) : ''}</li>`).join('')}</ul></details></li>`;
  }).join('')}</ol>${orf.length ? `<details class="piu"><summary>${orf.length} decisioni su passi che non ci sono più</summary><ul>${orf.map(d => `<li>${esc(d.t)}: ${esc(DEC[d.stato].toLowerCase())}${d.nota ? `, ${esc(d.nota)}` : ''} <button type="button" class="mini" data-a="orfana" data-dt="${esc(d.t)}">Togli</button></li>`).join('')}</ul></details>` : ''}`;
}
const az = (k, i, etich) => `<span class="az"><button type="button" data-a="su" data-k="${k}" data-i="${i}" id="su-${k.replace(/\W/g, '-')}-${i}" aria-label="Sposta su: ${etich}">↑</button><button type="button" data-a="via" data-k="${k}" data-i="${i}" aria-label="Togli: ${etich}">×</button></span>`;
const seg = (id, mappa, val) => `<div class="seg">${Object.entries(mappa).map(([k, [t]]) => `<button type="button" id="${id}-${k}" aria-pressed="${val === k}" data-a="meta" data-c="${id}" data-k="${k}">${id === 'priorita' ? `<i style="background:var(--${k})"></i>` : ''}${t}</button>`).join('')}</div><p class="hint">${esc((mappa[val] || [, ''])[1])}</p>`;
function dComando(n, forza) {
  if (!forza) leggiAperti($('p-comando'));
  const s = bozza(n).s, v = s.fm.v, ns = +v.sessioni_settimana || 0, av = S.avanzamento(s);
  const g = (k, t, sotto, c) => `<details class="gruppo" data-g="${k}" ${gruppi.has(k) ? 'open' : ''}><summary><b>${t}</b><span>${sotto}</span></summary><div class="dentro">${c}</div></details>`;
  $('p-comando').innerHTML = g('voglio', 'Cosa voglio', s.ind.output ? esc(s.ind.output.split('\n')[0].slice(0, 80)) : 'output atteso, prossime cose, note', `<div class="indg"><div>
     <label class="lbl" for="ind-output">Output atteso del progetto</label><textarea id="ind-output" data-c="ind.output" rows="4" placeholder="Cosa deve esistere alla fine, e come lo riconosci">${esc(s.ind.output)}</textarea>
     <label class="lbl" for="ind-note">Note generali</label><textarea id="ind-note" data-c="ind.note" rows="3" placeholder="Contesto, preferenze, cose da non fare, persone da sentire">${esc(s.ind.note)}</textarea></div>
    <div><span class="lbl">Prossime cose, in ordine: Claude comincia da qui</span><ol class="lista">${s.ind.prossime.map((x, i) => `<li><textarea rows="1" id="prossime-${i}" data-c="prossime.${i}" aria-label="Prossima cosa ${i + 1}">${esc(x)}</textarea>${az('prossime', i, 'prossima cosa ' + (i + 1))}</li>`).join('')}</ol><button type="button" data-a="piu" data-k="prossime" id="piu-prossime">+ prossima cosa</button><p class="hint" id="dec-sintesi"></p></div></div>`) + g('ritmo', 'Quanto e quando', `${esc((PRI[v.priorita] || ['?'])[0].toLowerCase())} · ${esc((DEL[v.delega] || ['?'])[0].toLowerCase())} · ${ns} a settimana${v.scadenza ? ' · entro il ' + esc(quando(v.scadenza)) : ''}`, `<div class="indg"><div><span class="lbl">Priorità</span>${seg('priorita', PRI, v.priorita)}<span class="lbl">Delega</span>${seg('delega', DEL, v.delega)}</div><div>
     <span class="lbl">Sessioni a settimana</span><div class="stepper"><button type="button" data-a="sess" data-k="-1" id="sess-meno" aria-label="Una sessione in meno">−</button><div class="pips">${Array.from({ length: 7 }, (_, i) => `<i class="${i < ns ? 'on' : ''}"></i>`).join('')}</div><button type="button" data-a="sess" data-k="1" id="sess-piu" aria-label="Una sessione in più">+</button><b id="sess-n">${ns}</b></div>
     <label class="lbl" for="scadenza">Scadenza</label><input type="date" id="scadenza" data-c="meta.scadenza" value="${esc(v.scadenza || '')}">
     <label class="lbl" for="avvio">Avvio del lavoro (facoltativo)</label><input type="datetime-local" id="avvio" data-c="meta.avvio" value="${esc(v.avvio ? (v.avvio.length === 10 ? v.avvio + 'T00:00' : v.avvio) : '')}"><p class="hint">Prima di questo momento Claude non lavora sul progetto. Vuoto = subito.</p></div></div>`) + g('vincoli', 'Vincoli', String(s.vincoli.length), `<ul class="lista">${s.vincoli.map((x, i) => `<li><textarea rows="1" id="vincoli-${i}" data-c="vincoli.${i}" aria-label="Vincolo ${i + 1}">${esc(x)}</textarea>${az('vincoli', i, 'vincolo ' + (i + 1))}</li>`).join('')}</ul><button type="button" data-a="piu" data-k="vincoli" id="piu-vincoli">+ vincolo</button>`) + g('obiettivi', 'Obiettivi', `${av.fatte} voci fatte su ${av.tot}`, `${s.obiettivi.map((o, i) => { const f = o.voci.filter(x => x.fatto).length; return `<details class="obj" data-g="ob${i}" ${gruppi.has('ob' + i) ? 'open' : ''}><summary><span class="anello">${anello(o.voci.length ? f / o.voci.length : 0, 15)}</span><b>${esc(o.titolo || 'Obiettivo nuovo')}</b><span>${f}/${o.voci.length}</span></summary><header><input id="ob-${i}" data-c="ob.${i}.titolo" value="${esc(o.titolo)}" aria-label="Titolo dell'obiettivo" placeholder="Obiettivo">${az('ob', i, 'obiettivo ' + (i + 1))}</header>
     <label class="fq"><span>Output atteso</span><textarea rows="1" id="ob-${i}-fq" data-c="ob.${i}.fq" placeholder="Cosa deve esistere alla fine: un file, una pagina, una prova fatta">${esc(o.fq)}</textarea></label>
     ${o.voci.map((x, j) => `<div class="voce ${x.fatto ? 'fatta' : ''}"><input type="checkbox" id="v-${i}-${j}-ok" data-a="fatta" data-k="${i}.${j}" ${x.fatto ? 'checked' : ''} aria-label="Fatta: ${esc(x.t)}"><button type="button" class="chi ${x.chi}" id="v-${i}-${j}-chi" data-a="chi" data-k="${i}.${j}" aria-label="La fa ${CHI[x.chi]}: tocca per cambiare">${CHI[x.chi]}</button><textarea rows="1" id="v-${i}-${j}" data-c="ob.${i}.v.${j}" aria-label="Voce">${esc(x.t)}</textarea>${az('voci.' + i, j, 'voce ' + (j + 1))}${x.sotto.length ? `<p class="hint">${inl(x.sotto.map(r => r.trim()).join('\n'))}</p>` : ''}</div>`).join('')}
     <button type="button" data-a="piu" data-k="voci.${i}" id="piu-voci-${i}">+ voce</button></details>`; }).join('')}<button type="button" data-a="piu" data-k="ob" id="piu-ob">+ obiettivo</button>`);
}
function dBarra(n) {
  const b = bozza(n), mod = sporca(n), d = mod ? differenze(n) : [], aperto = $('diff')?.open;
  $('p-barra').hidden = !mod && !b.undo.length && !b.redo.length;
  $('p-barra').innerHTML = `<div class="in"><button type="button" data-a="annulla" id="annulla" ${b.undo.length ? '' : 'disabled'}>Annulla</button><button type="button" data-a="ripeti" id="ripeti" ${b.redo.length ? '' : 'disabled'}>Ripeti</button>${mod ? `<details id="diff" ${aperto ? 'open' : ''}><summary>${d.length === 1 ? '1 modifica non salvata' : d.length + ' modifiche non salvate'} ▾</summary><ul>${d.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '<span style="flex:1">Tutto salvato</span>'}<button type="button" class="primo" data-a="salva" id="salva" ${mod && !salvando ? '' : 'disabled'}>${salvando ? 'Salvo…' : 'Salva'}</button></div>`;
}
function aggiorna() {
  const n = P(); if (!n || disegnato !== n) return; const s = bozza(n).s, D = s.ind.decisioni.filter(S.utile);
  dHero(n); dAdesso(n); dSalita(); document.querySelectorAll('[data-et]').forEach(e => e.innerHTML = etichetta(s, e.dataset.et));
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
  $('nav-viste').outerHTML = v.viste.filter(x => x.nome).map(x => `<a href="#/p/${esc(n)}/v-${esc(x.id)}" data-luogo="v-${esc(x.id)}">${esc(x.nome)}</a>`).join('') + '<span id="nav-viste" hidden></span>';
  dHero(n); mostraSez();
}
const onde = () => { const v = vistePrg[P()]; if (v) document.querySelectorAll('[data-onda]').forEach(s => V.onda(s, v.viste.find(x => x.id === s.dataset.onda))); };
function ridisegnaGriglia(fuoco) { const v = vistePrg[P()].viste, g = v.find(x => x.tipo === 'griglia'); if (!g) return; const box = document.querySelector(`[data-vista="${g.id}"]`), sx = box.querySelector('.scroll')?.scrollLeft; box.innerHTML = V.una(g, stVista, v); if (sx) box.querySelector('.scroll').scrollLeft = sx; if (fuoco && $(fuoco)) $(fuoco).focus({ preventScroll: true }); }

const SEZ = [['', 'Percorso'], ['comando', 'Comando'], ['storia', 'Storia'], ['scheda', 'Scheda']];
function vicini(n) { const l = areeVive().flatMap(a => Object.keys(schede).filter(x => area(x) === a).sort((p, q) => viva(p).titolo.localeCompare(viva(q).titolo, 'it'))), i = l.indexOf(n); return [l[(i - 1 + l.length) % l.length], l[(i + 1) % l.length]]; }
function disegnaProgetto(n, tieni) {
  const s = bozza(n).s, y = scrollY, a = area(n), [pri, dop] = vicini(n); document.title = s.titolo + ' · Pannello'; sceltoP = n;
  if (!tieni) { decAperta = null; aperti = new Set(); sceltoPasso = -1; gruppi = new Set(['voglio']); stVista = { sel: null, filtro: '' }; }
  const v = s.fm.v, L = SEZ.map(([k, t]) => [`#/p/${esc(n)}${k ? '/' + k : ''}`, t, k]);
  const freccia = (x, f, t) => `<a class="btn fr" href="#/p/${esc(x)}" aria-label="${t}: ${esc(viva(x).titolo)}" title="${esc(viva(x).titolo)}">${f}</a>`;
  let t = testa([['#/', 'Progetti'], ['#/a/' + slugArea(a), a, areaVar(n)], ['', s.titolo]], L, '', `<span class="frs">${freccia(pri, '‹', 'Progetto precedente')}${freccia(dop, '›', 'Progetto successivo')}</span>`);
  t = t.replace('<span id="nav-viste" hidden></span>', '').replace(/(<a href="[^"]*\/storia")/, '<span id="nav-viste" hidden></span>$1');
  $('app').innerHTML = `<div class="prog" style="--c:${areaVar(n)}">${t}<main>
   <section data-sez="" class="duo">${boxScena('La salita: ogni gradino è un passo, in cima l’output atteso. Gli stessi passi sono nell’elenco accanto.')}<div class="lato"><div id="p-hero"></div><div id="p-adesso"></div><h2 class="h2s">I passi</h2><div id="p-road"></div></div></section>
   <section data-sez="comando" class="band"><div class="in medio"><h2>Comando</h2><p class="lead">Vale più di tutto il resto: Claude lo recepisce all'inizio del turno.</p><div id="p-comando"></div></div></section>
   <div id="p-viste"></div>
   <section data-sez="storia" class="band"><div class="in"><h2>Storia</h2><div id="p-storia"></div></div></section>
   <section data-sez="scheda" class="band"><div class="in"><h2>La scheda</h2><div class="cifre" id="p-cifre"></div><p class="lead">La scrive Claude${v.stato_aggiornato ? `, stato aggiornato il ${esc(quando(v.stato_aggiornato))}` : ''}. <a href="${GH}${REPO}/blob/main/progetti/${esc(n)}.md" rel="noreferrer">Aprila su GitHub</a>.</p><div class="dues"><div class="md"><h3>Descrizione</h3>${md(testoSez(s, 'descrizione')) || `<p>${vuotaS}</p>`}</div><div class="md"><h3>Stato dell'arte</h3>${md(testoSez(s, 'stato')) || `<p>${vuotaS}</p>`}</div></div></div></section>
   </main><div class="barra" id="p-barra"></div></div>`;
  monta(scegliPasso); disegnato = n; disegnaModificabili(); dSalita(!tieni); dStoria(n); mostraSez(); dViste(n);
  if (tieni) scrollTo({ top: y, behavior: 'instant' });
}
/* una sezione alla volta; una vista senza nome sta con quella prima di lei */
function mostraSez() {
  const n = P(), v = vistePrg[n]?.viste || []; let { sez } = rotta(); if (['adesso', 'roadmap'].includes(sez) || (sez.startsWith('v-') && v.length && !$(sez))) sez = '';
  document.querySelectorAll('[data-sez]').forEach(x => x.hidden = x.dataset.sez !== sez); let capo = '';
  v.forEach(x => { if (x.nome) capo = 'v-' + x.id; const e = $('v-' + x.id); if (e) e.hidden = capo !== sez; }); $('p-viste').hidden = !sez.startsWith('v-');
  document.querySelectorAll('nav [data-luogo]').forEach(x => { const qui = x.dataset.luogo === sez; qui ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'); if (qui) x.parentElement.scrollLeft = x.offsetLeft - x.parentElement.clientWidth / 2 + x.offsetWidth / 2; });
  if (sez === 'storia') linea(n); if (sez.startsWith('v-')) onde();
}

/* ---------- navigazione ---------- */
function rotta() {
  let p; try { p = decodeURIComponent(location.hash).split('/'); } catch (e) { p = []; }
  if (p[1] === 'p' && Object.hasOwn(schede, p[2] || '')) return { n: p[2], sez: p[3] || '', a: '', luogo: '' };
  return { n: '', sez: '', a: p[1] === 'a' ? areeVive().find(x => slugArea(x) === p[2]) || '' : '', luogo: LUOGHI.some(l => l[0] && l[0] === p[1]) ? p[1] : '' };
}
const posti = {}; let qui = null;
function vai() {
  const { n } = rotta(), h = location.hash || '#/'; if (qui !== null && qui !== h) posti[qui] = scrollY;
  const stesso = n && disegnato === n, mappa = !n && !rotta().luogo && disegnato === '' && $('scena'); qui = h;
  if (!n) { if (mappa) return disegnaMappa(false); disegnaPanoramica(); return scrollTo({ top: posti[h] || 0, behavior: 'instant' }); }
  if (!stesso) disegnaProgetto(n); else mostraSez();
  scrollTo({ top: 0, behavior: 'instant' });
}
addEventListener('hashchange', () => Object.keys(schede).length && vai());

/* ---------- eventi ---------- */
const elencoDi = (s, k) => k === 'prossime' ? s.ind.prossime : k === 'vincoli' ? s.vincoli : k === 'ob' ? s.obiettivi : s.obiettivi[+k.split('.')[1]].voci;
const nuovo = k => k === 'ob' ? { titolo: '', fq: '', voci: [], sotto: [] } : k.startsWith('voci') ? { t: '', fatto: false, chi: 'claude', sotto: [] } : '';
const idCampo = (k, i) => k.startsWith('voci') ? `v-${k.split('.')[1]}-${i}` : `${k}-${i}`;
function aggiungi(k, dopo) { const L = elencoDi(bozza(P()).s, k), i = dopo === undefined ? L.length : dopo + 1; cambia(s => elencoDi(s, k).splice(i, 0, nuovo(k)), idCampo(k, i)); if (k === 'ob') { const o = document.querySelector(`[data-g="ob${i}"]`); if (o) { o.open = true; $(idCampo(k, i))?.focus(); } } }
document.addEventListener('click', e => {
  if (e.target.closest('#avviso') && !$('avviso').querySelector('button')) { $('avviso').innerHTML = ''; return; } // un avviso senza domande si toglie toccandolo
  const t = e.target.closest('[data-a],[data-voce],[data-prev],[data-area],[data-cella],[data-filtro],[data-carta]'); if (!t) return; const d = t.dataset, a = d.a, n = P();
  if (d.area !== undefined) { filtro.area = d.area; return disegnaElenco(); }
  if (d.cella) { stVista.sel = d.cella; ridisegnaGriglia(t.closest('#det') || t.closest('.carta') ? 'det' : t.id); if (!t.classList.contains('cel')) $('det')?.scrollIntoView({ block: 'center' }); return; }
  if (d.filtro !== undefined) { stVista.filtro = d.filtro; return ridisegnaGriglia(t.id); }
  if (d.carta) { const c = $(d.carta); c.scrollIntoView({ block: 'center' }); return c.focus({ preventScroll: true }); }
  if (a === 'pianifica') { const [i, j] = d.k.split('.').map(Number), p = bozza(n).s.roadmap[i], x = S.piano(j === undefined || isNaN(j) ? p.t : p.sub[j].t), c = PI.contoDi(piano, n), k = piano.conti.find(y => y.id === c), oggi = roma().slice(0, 10); let g = k?.dal > oggi ? k.dal : oggi; for (let q = 0; q < 60 && piano.voci.filter(v => v.g === g && v.c === c && v.s !== 'fatto').length >= PI.turni(piano, g, c); q++) g = PI.piu(g, 1); aggVoce(n, x, g, c); settimana0 = lunedi(g); location.hash = '#/piano'; return; }
  if (t.closest('#piano') && (a || d.voce || d.prev)) return clicPiano(t);
  if (a === 'gira') return scena?.gira(+d.k);
  if (a === 'pianta') { piantaSu = !piantaSu; t.setAttribute('aria-pressed', piantaSu); return scena?.pianta(piantaSu); }
  if (a === 'lascia') return legge(null);
  if (a === 'ricarica') return avvia();
  if (a === 'esci') { if ((Object.keys(bozze).some(sporca) || sporcoPiano()) && !confirm('Ci sono modifiche non salvate: scollegando si perdono. Continuo?')) return; try { localStorage.removeItem('pannello-token'); sessionStorage.removeItem('pannello-bozze'); sessionStorage.removeItem('pannello-piano'); } catch (x) {} token = null; schede = {}; bozze = {}; piano = null; return avvia(); }
  if (a === 'tieni') { $('avviso').innerHTML = ''; return salva(d.n); }
  if (a === 'scarta') { $('avviso').innerHTML = ''; const b = bozze[d.n]; if (!b?.bivio) return; b.s = S.unisci(b.bivio.prima, b.s, b.bivio.nuova, true).scheda; delete b.bivio; if (sporca(d.n)) return salva(d.n); delete bozze[d.n]; conserva(); return vaiFresco(); } // solo dove c'era conflitto: il resto delle mie modifiche si salva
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
  if (t.closest('#piano')) return campoPiano(e, false);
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
document.addEventListener('toggle', e => {
  const { i, g } = e.target.dataset || {}, ap = e.target.open; if (g) ap ? gruppi.add(g) : gruppi.delete(g); if (i === undefined) return;
  if (!ap) { aperti.delete(+i); if (sceltoPasso === +i) { sceltoPasso = -1; scena?.scegliuto(null); } return; }
  aperti = new Set([+i]); document.querySelectorAll('.road details[data-i][open]').forEach(x => { if (x !== e.target) x.open = false; }); sceltoPasso = +i; scena?.scegliuto('g' + i); // un passo aperto alla volta
}, true);
const accendi = e => { const x = e.target.closest?.('[data-su]'); if (scena && !P()) scena.scegliuto(x ? x.dataset.su : sceltoP || null); };
document.addEventListener('pointerover', accendi); document.addEventListener('focusin', accendi);
document.addEventListener('change', e => { if (e.target.closest('#piano')) return campoPiano(e, true); if (e.target.id !== 'salto') return; const q = e.target.value.trim().toLowerCase(), l = Object.keys(schede), n = l.find(x => viva(x).titolo.toLowerCase() === q) || (q && l.find(x => viva(x).titolo.toLowerCase().includes(q))); e.target.value = ''; n ? location.hash = '#/p/' + n : avvisa('Nessun progetto con questo nome.'); });
const tip = $('tip');
function mostraTip(e) { const x = e.target.closest?.('[data-tip]'); if (!x) { tip.style.display = 'none'; return; } tip.textContent = x.dataset.tip; tip.style.display = 'block'; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX - r.width / 2)) + 'px'; tip.style.top = Math.max(8, e.clientY - r.height - 14) + 'px'; }
document.addEventListener('pointermove', mostraTip); document.addEventListener('pointerdown', mostraTip);
let tR; addEventListener('resize', () => { clearTimeout(tR); tR = setTimeout(() => { const n = P(); if (n && disegnato === n) mostraSez(); }, 150); });
addEventListener('beforeunload', e => { if (Object.keys(bozze).some(sporca) || sporcoPiano()) e.preventDefault(); });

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
// il carattere si chiede da qui e non da index.html: lì, con la rete lenta, terrebbe ferma tutta la pagina
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;800;900&display=swap' }));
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
