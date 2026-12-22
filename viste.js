/* Viste riusabili, disegnate dai dati di viste/<progetto>.json (formato in supervisione/docs/pagina-web.md). */
(function () {
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const colore = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#5b90ee';
  const url = u => /^https:\/\//.test(u || '') ? u : '';
  const inl = x => esc(x).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(«])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noreferrer">$1</a>').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(^|[\s(])(https:\/\/[^\s<)]*[^\s<).,;:])/g, '$1<a href="$2" rel="noreferrer">$2</a>');

  const campi = o => Object.entries(o || {}).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${inl(v)}</dd></div>`).join('');
  const legenda = v => v.legenda ? `<div class="leg"><span><i></i>${esc(v.legenda[0])}</span><span><i class="v"></i>${esc(v.legenda[1])}</span>${Object.entries(v.segni || {}).map(([k, t]) => `<span><b>${esc(k)}</b> ${esc(t)}</span>`).join('')}</div>` : '';

  const T = {
    cifre: v => `<div class="tiles">${v.voci.map(([b, t]) => `<div><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join('')}</div>`,
    tabella: v => `<div class="scroll"><table><thead><tr>${v.colonne.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${v.righe.map(r => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ''}>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
    barre: v => `<div class="gruppi">${v.gruppi.map(g => `<div>${g.t ? `<h3>${esc(g.t)}</h3>` : ''}${g.voci.map(([t, n]) => `<div class="br"><span>${esc(t)}</span><span class="t"><b style="width:${Math.max(0, Math.min(100, n / v.max * 100))}%"></b>${v.soglia ? `<i style="left:${v.soglia / v.max * 100}%"></i>` : ''}</span><span class="n">${esc(String(n).replace('.', ','))}</span></div>`).join('')}</div>`).join('')}</div>`,
    tappe: (v, st) => `<svg class="onda" data-onda="${esc(v.id)}" role="group" aria-label="${esc(v.titolo)}"></svg><div class="carte">${v.voci.map((l, i) => `<article class="carta ${l.fatto ? 'fatto' : ''}" id="${esc(v.id)}-${i}" tabindex="-1"><small>${esc(l.n)} · ${esc((v.legenda || ['fatto', 'da fare'])[l.fatto ? 0 : 1])}</small><h3>${esc(l.t)}</h3><small>${esc(l.sotto)}</small><p>${inl(l.testo)}</p>
      ${l.campi || (l.rif || []).length ? `<details class="piu"><summary>Altro</summary><dl style="margin:0">${campi(l.campi)}</dl>${(l.rif || []).map(c => `<button type="button" class="chip" data-cella="${esc(c)}">${esc(c)}</button>`).join('')}</details>` : ''}</article>`).join('')}</div>${legenda(v)}`,
    griglia: (v, st, tutte) => {
      const filtro = tutte.find(x => x.id === v.filtro), f = st.filtro || '', per = {};
      for (const [k, c] of Object.entries(v.celle)) (per[c.r + '|' + c.c] = per[c.r + '|' + c.c] || []).push([k, c]);
      const col = Object.fromEntries(v.righe.map(r => [r.k, colore(r.colore)]));
      return `${filtro ? `<div class="filtri"><button type="button" aria-pressed="${!f}" data-filtro="" id="fv-0">Tutti</button>${filtro.voci.map(l => `<button type="button" aria-pressed="${f === l.n}" data-filtro="${esc(l.n)}" id="fv-${esc(l.n)}">${esc(l.n)} · ${esc(l.etichetta || l.t)}</button>`).join('')}</div>` : ''}
      <div class="scroll"><div class="griglia" style="grid-template-columns:9.5em repeat(${v.colonne.length},minmax(0,1fr))"><span></span>${v.colonne.map(c => `<span class="mh">${esc(c)}</span>`).join('')}
      ${v.righe.map(r => `<span class="fil"><i style="background:${col[r.k]}"></i>${esc(r.t)}</span>${v.colonne.map((_, c) => `<div class="sei">${(per[r.k + '|' + c] || []).map(([k, x]) => { const u = x.usi || []; return `<button type="button" class="cel ${u.length ? '' : 'no'} ${f && !u.includes(f) ? 'dim' : ''} ${st.sel === k ? 'sel' : ''}" style="--k:${col[r.k]}" data-cella="${esc(k)}" id="cel-${esc(k)}" aria-label="${esc(k)}: ${esc(x.t)}${u.length ? ', usato da ' + esc(u.join(', ')) : ''}">${u.length ? esc(f && u.includes(f) ? f : u[0]) : ''}${x.segno ? `<sup>${esc(x.segno)}</sup>` : ''}</button>`; }).join('')}</div>`).join('')}`).join('')}</div></div>
      ${legenda(v)}<div class="det" id="det" tabindex="-1">${dettaglio(v, st, filtro)}</div>`;
    }
  };
  function dettaglio(v, st, filtro) {
    const x = v.celle[st.sel];
    if (!x) return '<b>Tocca una casella per leggerla.</b>';
    const nomi = (x.usi || []).map(n => { const l = filtro && filtro.voci.find(y => y.n === n); return l ? `${n} · ${l.t}` : n; });
    return `<h3>${esc(st.sel)} · ${esc(x.t)}</h3><dl><div><dt>Collegata a</dt><dd>${(x.collegati || []).map(c => `<button type="button" class="chip" data-cella="${esc(c)}">${esc(c)}</button>`).join('') || 'nessuna'}</dd></div>${campi(x.campi)}<div><dt>Usata da</dt><dd>${esc(nomi.join('; ') || 'non ancora')}</dd></div></dl>`;
  }
  const nomeVista = v => v.nome || v.titolo;
  function disegna(viste, st) {
    return viste.filter(v => T[v.tipo]).map((v, i) => `<section class="band ${i % 2 ? 'fondo' : ''}" id="v-${esc(v.id)}"><div class="in"><h2>${esc(v.titolo)}</h2>${v.intro ? `<p class="lead">${inl(v.intro)}</p>` : ''}<div data-vista="${esc(v.id)}">${sicura(v, st, viste)}</div>${v.nota ? `<p class="hint">${inl(v.nota)}</p>` : ''}</div></section>`).join('');
  }
  function sicura(v, st, viste) { try { return T[v.tipo](v, st, viste); } catch (e) { return `<p class="hint">Vista non leggibile (${esc(e.message)}).</p>`; } }

  /* l'onda delle tappe: un cerchio per tappa, pieno se fatta */
  function onda(svg, v) {
    const w = svg.clientWidth || 600, h = svg.clientHeight || 230, n = v.voci.length, m = 34;
    const x = i => n < 2 ? w / 2 : m + i * (w - 2 * m) / (n - 1), y = i => h * .5 + Math.sin(i * 1.15) * h * .2, r = Math.max(13, Math.min(24, (w - 2 * m) / n / 3));
    let d = `M ${x(0)} ${y(0)}`;
    for (let i = 1; i < n; i++) { const c = (x(i - 1) + x(i)) / 2; d += ` C ${c} ${y(i - 1)}, ${c} ${y(i)}, ${x(i)} ${y(i)}`; }
    const largo = (w - 2 * m) / Math.max(1, n - 1) > 85;
    svg.innerHTML = `<path d="${d}" fill="none" stroke="var(--mute)" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>` + v.voci.map((l, i) => {
      const su = i % 2 === 0;
      return `<g tabindex="0" role="button" data-carta="${esc(v.id)}-${i}" aria-label="${esc(l.n)}: ${esc(l.t)}" style="cursor:pointer"><circle cx="${x(i)}" cy="${y(i)}" r="${r}" fill="${l.fatto ? 'var(--c)' : 'var(--bg)'}" stroke="var(--c)" stroke-width="3"/>
      <text x="${x(i)}" y="${y(i) + 5}" text-anchor="middle" font-weight="900" font-size="15" fill="${l.fatto ? '#fff' : 'var(--ink)'}">${esc(l.n)}</text>
      ${largo || (su && n < 9 && i % 2 === 0) ? `<text x="${i === 0 ? x(i) - r : i === n - 1 ? x(i) + r : x(i)}" y="${su ? y(i) - r - 9 : y(i) + r + 20}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" font-size="13" font-weight="800" fill="var(--ink)">${esc(l.etichetta || l.t)}</text>` : ''}</g>`;
    }).join('');
  }
  self.Viste = { disegna, onda, esc, inl, url, nomeVista, una: (v, st, viste) => sicura(v, st, viste), tipi: Object.keys(T) };
})();
