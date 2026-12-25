/* Schede di progetto (Markdown) <-> oggetto. Nessuna dipendenza; browser e Node.
   Le sezioni scritte da Claude (Descrizione, Stato dell'arte, Roadmap) escono identiche a come sono entrate;
   Indicazioni, Obiettivi e Vincoli si riscrivono solo se sono cambiati. */
(function (radice) {
  const STATI = ['prima', 'normale', 'dopo', 'no', 'fatto'];
  const META = ['priorita', 'delega', 'sessioni_settimana', 'scadenza', 'avvio'];
  const una = t => String(t ?? '').replace(/\s+/g, ' ').trim();
  const piano = t => una(String(t ?? '').replace(/\*\*|`|~~/g, ''));
  // testo libero: un titolo "#" o un commento aprirebbe una sezione nuova della scheda
  const libero = t => String(t ?? '').replace(/\r/g, '').split('\n').map(r => r.replace(/^(\s*)(#{1,6}\s|<!--|---\s*$)/, '$1\\$2').trimEnd()).join('\n').trim();
  const leggiLibero = t => t.replace(/^(\s*)\\(#{1,6}\s|<!--|---)/gm, '$1$2').trim();
  const chiave = h => { h = h.toLowerCase(); return h.startsWith('stato') ? 'stato' : h.split(/[\s(]/)[0]; };
  const utile = d => !!(d.stato !== 'normale' || d.nota || d.seguito || d.da);
  const firma = s => JSON.stringify([s.obiettivi, s.vincoli, s.ind]);

  function leggi(md) {
    md = md.replace(/\r\n/g, '\n');
    const fm = { ordine: [], v: {} };
    let corpo = md;
    const m = md.match(/^---\n([\s\S]*?)\n---\n?/);
    if (m) {
      for (const r of m[1].split('\n')) {
        const i = r.indexOf(':'); if (i < 0) continue;
        const k = r.slice(0, i).trim(); fm.ordine.push(k); fm.v[k] = r.slice(i + 1).trim();
      }
      corpo = md.slice(m[0].length);
    }
    const parti = corpo.split(/^(?=## )/m);
    const testa = parti[0].startsWith('## ') ? '' : parti.shift();
    const sez = parti.map(p => { const h = p.split('\n', 1)[0].slice(3).trim(); return { h, k: chiave(h), raw: p }; });
    const s = { fm, fm0: JSON.stringify(fm), front: m ? m[0] : '', testa, sez };
    s.obiettivi = obiettivi(testo(s, 'obiettivi'));
    const vin = testo(s, 'vincoli');
    s.vincoli = vin.split('\n').filter(r => r.startsWith('- ')).map(r => r.slice(2).trim()).filter(v => !/^\(?nessuno/i.test(v));
    s.ind = indicazioni(testo(s, 'indicazioni'));
    s.roadmap = roadmap(testo(s, 'roadmap'));
    s.titolo = fm.v.titolo || (testa.match(/^# (.*)/m) || [, ''])[1];
    s.orig = firma(s);
    return s;
  }

  function testo(s, k) { const x = s.sez.find(z => z.k === k); return x ? x.raw.split('\n').slice(1).join('\n') : ''; }

  function obiettivi(t) {
    const out = []; let c = null, ultimo = null;
    for (const r of t.split('\n')) {
      let m;
      if ((m = r.match(/^###\s+(.*)/))) { c = { titolo: m[1].trim(), fq: '', voci: [], sotto: [] }; out.push(c); ultimo = c; continue; }
      if (!c || !r.trim()) continue;
      if ((m = r.match(/^\*(?:Fatto quando|Output atteso):\*\s*(.*?)\.?\s*$/))) { c.fq = m[1]; continue; }
      if ((m = r.match(/^-\s+\[( |x|X)\]\s+(.*)/))) {
        let x = m[2].trim(), chi = 'claude';
        if (/^Pietro:/.test(x)) { chi = 'pietro'; x = x.slice(7).trim(); } else if (/^Auto:/.test(x)) { chi = 'auto'; x = x.slice(5).trim(); }
        ultimo = { t: x, fatto: m[1] !== ' ', chi, sotto: [] }; c.voci.push(ultimo); continue;
      }
      ultimo.sotto.push(r);   // appunti di Claude sotto una voce: si conservano
    }
    return out;
  }

  function indicazioni(t) {
    const out = { output: '', prossime: [], note: '', decisioni: [] }, buf = { output: [], note: [] };
    let k = null;
    for (const r of t.split('\n')) {
      let m;
      if ((m = r.match(/^###\s+(.*)/))) { const h = m[1].toLowerCase(); k = h.startsWith('output') ? 'output' : h.startsWith('prossim') ? 'prossime' : h.startsWith('note') ? 'note' : h.startsWith('sulla') ? 'decisioni' : null; continue; }
      if (!k || /^\s*<!--/.test(r)) continue;
      if (buf[k]) buf[k].push(r);
      else if (k === 'prossime' && (m = r.match(/^\s*(?:-|\d+\.)\s+(.*)/))) out.prossime.push(m[1].trim());
      else if (k === 'decisioni' && (m = r.match(/^-\s+«(.+?)»\s*→\s*(\w+)(\s+\+seguito)?(?:\s+@(\d{4}-\d\d-\d\d(?:T\d\d:\d\d)?))?(?::\s*(.*))?$/)))
        out.decisioni.push({ t: m[1], stato: STATI.includes(m[2]) ? m[2] : 'normale', nota: (m[5] || '').trim(), seguito: !!m[3], da: m[4] || '' });
    }
    out.output = leggiLibero(buf.output.join('\n')); out.note = leggiLibero(buf.note.join('\n'));
    return out;
  }

  function roadmap(t) {
    const out = [];
    for (const r of t.split('\n')) {
      let m;
      if ((m = r.match(/^\d+\.\s+(.*)/))) out.push({ t: m[1].trim(), fatto: /^~~/.test(m[1].trim()), sub: [] });
      else if ((m = r.match(/^\s{2,}[-*]\s+(.*)/)) && out.length) out[out.length - 1].sub.push({ t: m[1].trim().replace(/~~/g, ''), fatto: /^~~/.test(m[1].trim()) });
    }
    return out;
  }

  /* La decisione riconosce il passo dal testo: prima uguale, poi dai primi 30 caratteri ma solo se non è ambiguo. */
  function decisione(s, t) {
    const p = piano(t), esatta = s.ind.decisioni.find(d => d.t === p);
    if (esatta || p.length < 30) return esatta;
    const tutti = s.roadmap.flatMap(x => [x.t, ...x.sub.map(y => y.t)]).map(piano), inizio = p.slice(0, 30);
    if (tutti.filter(x => x.startsWith(inizio)).length > 1) return undefined;
    return s.ind.decisioni.find(d => d.t.startsWith(inizio) && !tutti.includes(d.t));
  }
  function orfane(s) {
    const usate = new Set(s.roadmap.flatMap(x => [x.t, ...x.sub.map(y => y.t)]).map(t => decisione(s, t)));
    return s.ind.decisioni.filter(d => !usate.has(d));
  }

  /* Cosa è autorizzato e in che ordine. Stesse regole di strumenti/pannello.py (prossimi_della_scheda):
     prossime cose di Pietro > passi "prima" > passi "e poi i successivi" > obiettivi > passi "dopo" già autorizzati. */
  function programma(s, adesso) {
    const futura = d => !!d && d > adesso.slice(0, d.length), out = [], visti = new Set();
    const fatte = new Set(s.obiettivi.flatMap(o => o.voci).filter(v => v.fatto).map(v => piano(v.t)));
    const add = (fonte, t, dove, da) => { const p = piano(t); if (!p || visti.has(p) || fatte.has(p)) return; visti.add(p); out.push({ fonte, t: p, dove, da: da || '', attesa: futura(da) }); };
    s.ind.prossime.forEach(t => add('indicata', t, 'Prossime cose'));
    const prima = [], seguito = [], dopo = []; let aut = null;
    s.roadmap.forEach((p, i) => {
      const dp = decisione(s, p.t) || { stato: 'normale', da: '' };
      const foglie = p.sub.length ? p.sub : [p];
      if (dp.seguito) aut = { da: dp.da };
      foglie.forEach(f => {
        const df = f === p ? dp : decisione(s, f.t) || { stato: 'normale', da: '' };
        if (df.seguito) aut = { da: [df.da, dp.da].sort().pop() };
        if (p.fatto || f.fatto || ['no', 'fatto'].includes(dp.stato) || ['no', 'fatto'].includes(df.stato)) return;
        const stato = df.stato !== 'normale' ? df.stato : dp.stato, da = [df.da, dp.da, aut ? aut.da : ''].sort().pop();
        const voce = [f.t, `Roadmap, passo ${i + 1}`, da];
        if (stato === 'prima') prima.push(voce); else if (aut) (stato === 'dopo' ? dopo : seguito).push(voce);
      });
    });
    prima.forEach(v => add('prima', ...v)); seguito.forEach(v => add('seguito', ...v));
    s.obiettivi.forEach(o => o.voci.forEach(v => { if (!v.fatto && v.chi === 'claude') add('obiettivo', v.t, o.titolo); }));
    dopo.forEach(v => add('dopo', ...v));
    return out;
  }

  function scriviObiettivi(l) {
    l = l.filter(o => una(o.titolo) || o.voci.some(v => una(v.t)));
    if (!l.length) return '\nNessuno.\n\n';
    return '\n' + l.map(o => {
      let b = `### ${una(o.titolo) || 'Senza titolo'}\n\n`;
      if (una(o.fq)) b += `*Output atteso:* ${una(o.fq).replace(/\.$/, '')}.\n\n`;
      if (o.sotto.length) b += o.sotto.join('\n') + '\n\n';
      const v = o.voci.filter(x => una(x.t)).map(x => [`- [${x.fatto ? 'x' : ' '}] ${{ pietro: 'Pietro: ', auto: 'Auto: ' }[x.chi] || ''}${una(x.t)}`, ...x.sotto].join('\n'));
      return b + (v.length ? v.join('\n') + '\n' : '') + '\n';
    }).join('').replace(/\n{3,}/g, '\n\n');
  }
  function scriviInd(i) {
    let b = '\n<!-- Le scrive Pietro dalla pagina: Claude le segue e non le modifica. -->\n\n';
    const pr = i.prossime.map(una).filter(Boolean), d = i.decisioni.filter(utile);
    if (libero(i.output)) b += `### Output atteso\n\n${libero(i.output)}\n\n`;
    if (pr.length) b += `### Prossime cose\n\n${pr.map((x, n) => `${n + 1}. ${x}`).join('\n')}\n\n`;
    if (libero(i.note)) b += `### Note\n\n${libero(i.note)}\n\n`;
    if (d.length) b += `### Sulla roadmap\n\n${d.map(x => `- «${x.t}» → ${x.stato}${x.seguito ? ' +seguito' : ''}${x.da ? ' @' + x.da : ''}${una(x.nota) ? ': ' + una(x.nota) : ''}`).join('\n')}\n\n`;
    return b;
  }
  const indVuote = i => !libero(i.output) && !libero(i.note) && !i.prossime.some(una) && !i.decisioni.some(utile);

  function scrivi(s, timbro) {
    let v = s.fm.v, ordine = s.fm.ordine.slice();
    if (timbro) v = { ...v, modificato_pannello: timbro };
    for (const k of Object.keys(v)) if (!ordine.includes(k)) ordine.push(k);
    const metaUguale = !timbro && JSON.stringify(s.fm) === s.fm0;
    const testata = metaUguale ? s.front : '---\n' + ordine.filter(k => v[k] !== undefined).map(k => `${k}: ${una(v[k])}`).join('\n') + '\n---\n';
    if (firma(s) === s.orig) return testata + s.testa + s.sez.map(z => z.raw).join('');
    const pezzi = s.sez.map(z => ({ ...z }));
    const metti = (k, h, corpo, prima) => {
      const i = pezzi.findIndex(z => z.k === k);
      if (corpo === null) { if (i >= 0) pezzi.splice(i, 1); return; }
      const raw = `## ${i >= 0 ? pezzi[i].h : h}\n${corpo}`;
      if (i >= 0) { pezzi[i].raw = raw; return; }
      const j = prima ? pezzi.findIndex(z => z.k === prima) : -1;
      if (j >= 0) pezzi.splice(j, 0, { k, h, raw }); else pezzi.push({ k, h, raw });
    };
    const [o0, v0, i0] = JSON.parse(s.orig);
    if (JSON.stringify(o0) !== JSON.stringify(s.obiettivi)) metti('obiettivi', 'Obiettivi', scriviObiettivi(s.obiettivi), 'vincoli');
    if (JSON.stringify(v0) !== JSON.stringify(s.vincoli)) { const l = s.vincoli.map(una).filter(Boolean); metti('vincoli', 'Vincoli', '\n' + (l.length ? l.map(x => '- ' + x).join('\n') : '- Nessuno oltre a quelli del progetto.') + '\n\n'); }
    if (JSON.stringify(i0) !== JSON.stringify(s.ind)) metti('indicazioni', 'Indicazioni', indVuote(s.ind) ? null : scriviInd(s.ind), 'obiettivi');
    // fra una sezione e l'altra sempre una riga vuota; a fine file un solo a capo
    return (testata + s.testa + pezzi.map((z, i) => i < pezzi.length - 1 ? z.raw.replace(/\n*$/, '\n\n') : z.raw.replace(/\n*$/, '\n')).join(''));
  }

  /* Tre versioni di un elenco (di partenza, mia, l'altra), voce per voce: aggiunte e tolte si sommano.
     null = la stessa voce è cambiata da tutte e due le parti, e deve scegliere Pietro. */
  const J = JSON.stringify, terzo = (b, m, l) => J(m) === J(l) || J(l) === J(b) ? m : J(m) === J(b) ? l : null;
  function unisciElenco(b, m, l, chiaveDi, fondi) {
    const [B, M, L] = [b, m, l].map(x => new Map(x.map(v => [chiaveDi(v), v])));
    if (B.size < b.length || M.size < m.length || L.size < l.length) return terzo(b, m, l); // voci doppie: non si distinguono
    const nuove = (X, Y) => [...X.keys()].filter(k => !B.has(k) && !Y.has(k)), uniti = new Map();
    if ([...B.keys()].some(k => !M.has(k) && !L.has(k)) && nuove(M, L).length && nuove(L, M).length) return null; // riscritta da tutti e due
    for (const k of new Set([...M.keys(), ...L.keys()])) {
      if (B.has(k) && !M.has(k)) { if (J(L.get(k)) !== J(B.get(k))) return null; continue; }
      if (B.has(k) && !L.has(k)) { if (J(M.get(k)) !== J(B.get(k))) return null; continue; }
      const x = !L.has(k) ? M.get(k) : !M.has(k) ? L.get(k) : terzo(B.get(k), M.get(k), L.get(k)) ?? (fondi ? fondi(B.get(k), M.get(k), L.get(k)) : null);
      if (x === null || x === undefined) return null; uniti.set(k, x);
    }
    const mioOrdine = J([...M.keys()].filter(k => B.has(k))) !== J([...B.keys()].filter(k => M.has(k))), [S1, S2] = (mioOrdine ? [M, L] : [L, M]).map(X => [...X.keys()].filter(k => uniti.has(k))), ord = S1.slice();
    S2.forEach((k, i) => { if (ord.includes(k)) return; const prima = ord.indexOf(S2[i - 1]), dopo = ord.indexOf(S2[i + 1]); prima >= 0 ? ord.splice(prima + 1, 0, k) : dopo >= 0 ? ord.splice(dopo, 0, k) : ord.push(k); });
    return ord.map(k => uniti.get(k));
  }
  const campi = (b, m, l, f) => { const o = {}; for (const k of Object.keys(m)) { const x = terzo(b?.[k], m[k], l[k]) ?? f?.[k]?.(b?.[k] ?? [], m[k], l[k]) ?? null; if (x === null) return null; o[k] = x; } return o; };
  const unisciObiettivi = (b, m, l) => unisciElenco(b, m, l, o => una(o.titolo), (x, y, z) => campi(x, y, z, { voci: (p, q, r) => unisciElenco(p, q, r, v => una(v.t), campi) }));

  /* Qualcuno ha cambiato la scheda mentre Pietro la modificava: si uniscono le due versioni, voce per voce. */
  function unisci(base, mia, nuova, cedi = false) { // cedi: dove c'è conflitto vale la versione nuova
    const b = leggi(base), n = leggi(nuova), conflitti = [], piene = l => l.map(una).filter(Boolean), se = v => v;
    const obMiei = mia.obiettivi.filter(o => una(o.titolo) || o.voci.some(v => una(v.t))).map(o => ({ ...o, voci: o.voci.filter(v => una(v.t)) }));
    const parti = [
      ['obiettivi', n, 'obiettivi', () => unisciObiettivi(b.obiettivi, obMiei, n.obiettivi), b.obiettivi, mia.obiettivi],
      ['vincoli', n, 'vincoli', () => unisciElenco(b.vincoli, piene(mia.vincoli), n.vincoli, se), b.vincoli, mia.vincoli],
      ['output', n.ind, 'output atteso', () => terzo(b.ind.output, mia.ind.output, n.ind.output), b.ind.output, mia.ind.output],
      ['note', n.ind, 'note', () => terzo(b.ind.note, mia.ind.note, n.ind.note), b.ind.note, mia.ind.note],
      ['prossime', n.ind, 'prossime cose', () => unisciElenco(b.ind.prossime, piene(mia.ind.prossime), n.ind.prossime, se), b.ind.prossime, mia.ind.prossime],
      ['decisioni', n.ind, 'decisioni sulla roadmap', () => unisciElenco(b.ind.decisioni, mia.ind.decisioni.filter(utile), n.ind.decisioni, d => d.t), b.ind.decisioni, mia.ind.decisioni]];
    for (const [k, dove, nome, f, prima, mio] of parti) { if (J(mio) === J(prima)) continue; const x = J(dove[k]) === J(prima) ? mio : f(); if (x === null) { conflitti.push(nome); if (cedi) continue; } dove[k] = JSON.parse(J(x ?? mio)); }
    for (const k of META) { const x = mia.fm.v[k] || '', y = b.fm.v[k] || '', z = n.fm.v[k] || ''; if (x === y) continue; if (z !== y && z !== x) { conflitti.push(k.replace('_', ' ')); if (cedi) continue; } n.fm.v[k] = x; }
    return { scheda: n, conflitti };
  }

  function avanzamento(s) { const v = s.obiettivi.flatMap(o => o.voci).filter(x => x.chi !== 'auto'); return { tot: v.length, fatte: v.filter(x => x.fatto).length }; }
  const daRecepire = s => !!s.fm.v.modificato_pannello && s.fm.v.modificato_pannello > (s.fm.v.recepito || '');

  const api = { leggi, scrivi, unisci, programma, avanzamento, decisione, orfane, daRecepire, piano, utile, STATI, META };
  if (typeof module === 'object' && module.exports) module.exports = api; else radice.Scheda = api;
})(typeof self !== 'undefined' ? self : this);
