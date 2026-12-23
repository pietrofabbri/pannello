/* Il piano dei giorni: supervisione/piano.json. Solo logica, senza pagina: la usano la pagina e le prove.
   { aggiornato, conti: [{ id, nome, orari: ["10:37"], dal, nota }], progetti: { <progetto>: <conto> }, turni: { "AAAA-MM-GG": { <conto>: n } },
     voci: [{ id, g, c, p, t, s: "da fare" | "fatto" | "a metà" | "bloccato", esito }] }  — l'ordine delle voci è l'ordine di lavoro. */
(function (radice) {
  const J = JSON.stringify, oggetto = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const giornoOk = g => /^\d{4}-\d\d-\d\d$/.test(g || ''), oraOk = o => /^([01]\d|2[0-3]):[0-5]\d$/.test(o || '');
  const piu = (g, n) => { const d = new Date(g + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function leggi(x) {
    x = oggetto(x); const conti = (Array.isArray(x.conti) ? x.conti : []).filter(c => c && c.id).map(c => ({ ...c, nome: String(c.nome || c.id), orari: (c.orari || []).filter(oraOk).sort() }));
    if (!conti.length) conti.push({ id: 'browser', nome: 'Browser', orari: ['10:37', '19:37'] }, { id: 'mac', nome: 'Mac', orari: ['12:17'] });
    const ids = conti.map(c => c.id);
    return { ...x, conti, progetti: oggetto(x.progetti), turni: oggetto(x.turni), voci: (Array.isArray(x.voci) ? x.voci : []).filter(v => v && v.id && giornoOk(v.g)).map(v => ({ ...v, c: ids.includes(v.c) ? v.c : ids[0], p: String(v.p || ''), t: String(v.t || ''), s: v.s || 'da fare' })) };
  }
  const scrivi = (p, ora) => J({ ...p, aggiornato: ora || p.aggiornato, voci: p.voci.map(v => ({ ...v, t: v.t.replace(/\s+/g, ' ').trim() })).filter(v => v.t || v.p) }, null, 1) + '\n';
  const contoDi = (p, n) => p.conti.some(c => c.id === p.progetti[n]) ? p.progetti[n] : p.conti[0].id;
  const scelta = (p, n) => p.progetti[n] === 'auto' ? 'auto' : contoDi(p, n), puo = (p, n, c) => ['auto', c].includes(scelta(p, n));
  const turni = (p, g, c) => { const x = p.conti.find(y => y.id === c); if (!x || (x.dal && g < x.dal)) return 0; const k = p.turni[g]?.[c]; return Number.isInteger(k) ? k : x.orari.length; };
  /* tre versioni: dove ho cambiato io vale la mia, altrove quella su GitHub */
  function unisci(base, mio, loro) {
    const terzo = (b, m, l) => J(m) === J(b) ? l : m, chiavi = (...o) => [...new Set(o.flatMap(x => Object.keys(x)))], mappa = f => (b, m, l) => Object.fromEntries(chiavi(b, m, l).map(k => [k, f(b[k], m[k], l[k])]).filter(([, v]) => v !== undefined));
    const per = l => Object.fromEntries(l.map(v => [v.id, v])), voci = mappa(terzo)(per(base.voci), per(mio.voci), per(loro.voci)), ordineMio = J(base.voci.map(v => v.id)) !== J(mio.voci.map(v => v.id)), ord = (ordineMio ? [...mio.voci, ...loro.voci] : [...loro.voci, ...mio.voci]).map(v => v.id);
    return { ...loro, conti: terzo(base.conti, mio.conti, loro.conti), progetti: mappa(terzo)(base.progetti, mio.progetti, loro.progetti), turni: mappa((b, m, l) => mappa(terzo)(b || {}, m || {}, l || {}))(base.turni, mio.turni, loro.turni), voci: [...new Set(ord)].filter(k => voci[k]).map(k => voci[k]) };
  }
  /* cosa succederà: le voci fissate riempiono i turni in ordine, quelle in più slittano, i turni liberi li riempie la coda di Claude */
  function previsione(p, lavori, adesso, giorni) {
    const [oggi, ora] = adesso.split('T'), out = {}, resto = {}, aperte = v => v.s !== 'fatto' && v.s !== 'bloccato', fissate = new Set(p.voci.filter(aperte).map(v => v.p + '|' + v.t));
    const coda = lavori.filter(([n, t]) => !fissate.has(n + '|' + t)).map(([n, t]) => ({ p: n, t }));
    p.conti.forEach(c => { resto[c.id] = p.voci.filter(v => v.c === c.id && v.g < oggi && aperte(v)).map(v => ({ v, da: v.g })); });
    for (let i = 0; i < giorni; i++) { const g = piu(oggi, i), vuoti = []; out[g] = {}; for (const c of p.conti) {
      const tot = turni(p, g, c.id), passati = i ? 0 : Math.min(tot, c.orari.filter(o => o <= ora).length), n = tot - passati, lista = [...resto[c.id], ...p.voci.filter(v => v.c === c.id && v.g === g && aperte(v)).map(v => ({ v }))];
      const ora_ = k => c.orari[k + passati] || '', dentro = lista.slice(0, n).map((x, k) => ({ ...x, ora: ora_(k) })); resto[c.id] = lista.slice(n).map(x => ({ v: x.v, da: x.da || g }));
      const libere = []; for (let k = dentro.length; k < n; k++) { const x = { ora: ora_(k) }; libere.push(x); vuoti.push([c.id, x]); }
      out[g][c.id] = { turni: tot, dentro, slittano: resto[c.id].filter(x => x.v.g === g).map(x => x.v.id), libere };
    }
      vuoti.sort((a, b) => (a[1].ora || '~').localeCompare(b[1].ora || '~')).forEach(([c, x]) => { const k = coda.findIndex(l => puo(p, l.p, c)); if (k >= 0) Object.assign(x, coda.splice(k, 1)[0]); }); // in ordine di orario: chi è libero prima prende il primo lavoro
    }
    return out;
  }
  /* cosa parte premendo "Fai partire ora": arretrati e lavori di oggi, poi il primo deciso per i prossimi giorni, poi la coda. null = oggi in pausa, {} = niente da fare */
  function subito(p, lavori, conto, oggi) {
    if (p.turni[oggi]?.[conto] === 0) return null;
    const a = p.voci.filter(v => v.c === conto && v.s !== 'fatto' && v.s !== 'bloccato'), i = v => a.indexOf(v), mie = a.filter(v => v.g <= oggi).sort((x, y) => (x.g === oggi) - (y.g === oggi) || i(x) - i(y));
    const v = mie[0] || [...a].sort((x, y) => x.g.localeCompare(y.g) || i(x) - i(y))[0]; if (v) return { p: v.p, t: v.t };
    const l = lavori.find(([n]) => puo(p, n, conto)); return l ? { p: l[0], t: l[1] } : {};
  }
  const api = { scelta, puo, subito, leggi, scrivi, unisci, previsione, turni, contoDi, piu, giornoOk, oraOk };
  if (typeof module !== 'undefined') module.exports = api; else radice.Piano = api;
})(typeof self !== 'undefined' ? self : this);
