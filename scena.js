/* Scena 3D minima su canvas, senza librerie: prismi verticali visti in proiezione ortogonale (altezze e distanze restano confrontabili).
   modello = { R, H, giro, settori: [{ a0, a1, r, colore, id }], anelli: [r], pezzi: [{ id, base: [[x, z]…], y0, h, colore, alfa, filo, palla, numero, padre }], nomi: [{ id, x, y, z, t, peso, classe, colore }] } */
(function () {
  const T = Math.PI * 2, sonda = document.createElement('i'); sonda.hidden = true;
  const memo = new Map(); let tema = '';
  function rgb(c) { // risolve var(--x) e light-dark() nel tema corrente
    if (!sonda.isConnected) document.body.append(sonda);
    const t = matchMedia('(prefers-color-scheme: dark)').matches ? 'd' : 'l'; if (t !== tema) { tema = t; memo.clear(); }
    if (!memo.has(c)) { sonda.style.color = ''; sonda.style.color = c; memo.set(c, (getComputedStyle(sonda).color.match(/[\d.]+/g) || [120, 130, 130]).slice(0, 3).map(Number)); }
    return memo.get(c);
  }
  const misto = (a, b, q) => a.map((v, i) => v + (b[i] - v) * q), css = (c, a = 1) => `rgba(${c.map(v => Math.round(Math.max(0, Math.min(255, v)))).join(',')},${a})`;
  const ngono = (x, z, r, n = 6, g = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(g + i / n * T), z + r * Math.sin(g + i / n * T)]);
  const spicchio = (a0, a1, r0, r1) => { const k = Math.max(2, Math.ceil((a1 - a0) / .16)), arco = (r, da, a) => Array.from({ length: k + 1 }, (_, i) => { const t = da + (a - da) * i / k; return [r * Math.cos(t), r * Math.sin(t)]; }); return [...(r0 ? arco(r0, a0, a1) : [[0, 0]]), ...arco(r1, a1, a0)]; };
  const dentro = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const fermo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function crea(box, scegli) {
    const cv = box.querySelector('canvas'), et = box.querySelector('.nomi'), cx = cv.getContext('2d');
    let M = null, giro = 0, alt = .62, zoom = 1, cxz = [0, 0], cresce = 1, sel = null, meta = null, raf = 0, W = 0, H = 0, zone = [], S = 1, OX = 0, OY = 0;
    const P = (x, y, z) => { const a = x - cxz[0], b = z - cxz[1], c = Math.cos(giro), s = Math.sin(giro); return [OX + (a * c - b * s) * S, OY + ((a * s + b * c) * Math.sin(alt) - y * Math.cos(alt)) * S]; };
    const prof = (x, z) => x * Math.sin(giro) + z * Math.cos(giro);
    function traccia(p) { cx.beginPath(); p.forEach(([x, y], i) => i ? cx.lineTo(x, y) : cx.moveTo(x, y)); cx.closePath(); }
    function pezzo(o, fondo, ink) {
      const h = o.h * cresce, y0 = (o.y0 || 0) * cresce, y1 = y0 + h, c = rgb(o.colore), al = o.alfa ?? 1, n = o.base.length, su = o.base.map(([x, z]) => P(x, y1, z)), giu = o.base.map(([x, z]) => P(x, y0, z)), scelto = o.id && o.id === sel;
      let area = 0; for (let i = 0; i < n; i++) { const [a, b] = [o.base[i], o.base[(i + 1) % n]]; area += a[0] * b[1] - b[0] * a[1]; }
      const zona = [];
      if (h * Math.cos(alt) * S > .8) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, [ax, az] = o.base[i], [bx, bz] = o.base[j]; let nx = bz - az, nz = ax - bx; if (area < 0) { nx = -nx; nz = -nz; }
        const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * Math.sin(giro) + nz * Math.cos(giro) <= 0) continue;
        const luce = .5 + .5 * (nx * Math.cos(giro) - nz * Math.sin(giro)), f = [giu[i], giu[j], su[j], su[i]]; traccia(f);
        const col = misto(misto(c, [0, 0, 0], .38 - .26 * luce), fondo, o.sfuma || 0); cx.fillStyle = css(col, al); cx.fill(); cx.strokeStyle = css(o.filo ? c : col, o.filo ? .75 : al); cx.lineWidth = o.filo ? 1 : .6; cx.stroke(); zona.push(f);
      }
      traccia(su); cx.fillStyle = css(misto(misto(c, [255, 255, 255], .14), fondo, o.sfuma || 0), o.filo ? Math.max(.12, al) : al); cx.fill();
      cx.strokeStyle = scelto ? css(ink) : css(o.filo || o.scuro ? c : misto(c, [255, 255, 255], .3), o.filo ? .95 : .6 * al); cx.lineWidth = scelto ? 3 : o.filo ? 1.6 : 1; cx.stroke(); zona.push(su);
      if (o.id) zone.push([o.id, zona]);
      const m = o.base.reduce((a, b) => [a[0] + b[0] / n, a[1] + b[1] / n], [0, 0]);
      if (o.numero) { const [x, y] = P(...(o.pn ? [o.pn[0], y1, o.pn[1]] : [m[0], y1, m[1]])); cx.fillStyle = css(o.filo || o.scuro ? ink : [255, 255, 255]); cx.font = `900 ${Math.max(13, Math.min(22, S * .3))}px Nunito,system-ui,sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(o.numero, x, y); }
      if (o.palla) { const pc = rgb(o.palla), r = Math.max(5, S * (o.rp || .15)), [x, y] = P(m[0], y1, m[1]), yy = y - r * 1.9; cx.strokeStyle = css(pc, .8); cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, yy); cx.stroke(); const g = cx.createRadialGradient(x - r * .35, yy - r * .4, r * .1, x, yy, r); g.addColorStop(0, css(misto(pc, [255, 255, 255], .6))); g.addColorStop(1, css(pc)); cx.fillStyle = g; cx.beginPath(); cx.arc(x, yy, r, 0, T); cx.fill(); cx.strokeStyle = css(fondo); cx.stroke(); if (o.id) zone.push([o.id, [ngono(x, yy, r + 8, 10)]]); }
    }
    function disegna() {
      raf = 0; if (!M || !cv.isConnected) return; W = box.clientWidth; H = box.clientHeight; if (!W || !H) return;
      const d = Math.min(3, devicePixelRatio || 1); if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); } cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, W, H); cx.lineJoin = 'round';
      const lati = M.bordo ?? 14, alto = M.H * Math.cos(alt) * (M.Hc ?? .6), lar = 2 * M.R, tut = 2 * M.R * Math.sin(alt) + alto;
      S = Math.min((W - 2 * lati) / lar, (H - 2 * (M.bordoV ?? 26)) / tut) * zoom; OX = W / 2; OY = H / 2 + alto * S / 2 / (zoom > 1.2 ? 2 : 1);
      const fondo = rgb('var(--bg)'), ink = rgb('var(--ink)'); zone = [];
      for (const s of M.settori || []) { const p = spicchio(s.a0, s.a1, 0, s.r).map(([x, z]) => P(x, 0, z)); traccia(p); cx.fillStyle = css(rgb(s.colore), s.forte ? .2 : .09); cx.fill(); cx.strokeStyle = css(fondo); cx.lineWidth = 3; cx.stroke(); if (s.id) zone.push([s.id, [p]]); }
      for (const r of M.anelli || []) { traccia(ngono(0, 0, r, 72).map(([x, z]) => P(x, 0, z))); cx.strokeStyle = css(ink, .22); cx.lineWidth = 1; cx.setLineDash([3, 5]); cx.stroke(); cx.setLineDash([]); }
      const centro = o => o.c || o.base.reduce((a, b) => [a[0] + b[0] / o.base.length, a[1] + b[1] / o.base.length], [0, 0]), padri = M.pezzi.filter(o => !o.padre).map(o => [prof(...centro(o)), o]).sort((a, b) => a[0] - b[0]);
      for (const [, o] of padri) { pezzo(o, fondo, ink); M.pezzi.filter(f => f.padre && f.padre === o.id).map(f => [prof(...centro(f)), f]).sort((a, b) => a[0] - b[0]).forEach(([, f]) => pezzo(f, fondo, ink)); }
      nomi();
    }
    function nomi() { // si mostrano solo i nomi che ci stanno, dal più importante
      const presi = [], larg = innerWidth < 600 ? 5 : 8;
      for (const n of [...M.nomi].sort((a, b) => (b.id === sel) - (a.id === sel) || b.peso - a.peso)) {
        const e = n.el; let [x, y] = P(n.x, (n.y || 0) * cresce, n.z); const w = e.offsetWidth, h = e.offsetHeight;
        y -= n.sopra ?? 0; const fuori = x < -20 || x > W + 20 || y < 0 || y > H + 30; x = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, x)); y = Math.max(h + 2, Math.min(H - 2, y));
        const r = [x - w / 2 - larg / 2, y - h, x + w / 2 + larg / 2, y], libero = !fuori && !n.nascosto && (n.id === sel || !presi.some(q => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]));
        e.style.transform = `translate(${x - w / 2}px,${y - h}px)`; e.style.visibility = libero ? 'visible' : 'hidden'; if (libero) presi.push(r);
      }
    }
    const chiedi = () => { if (!raf) raf = requestAnimationFrame(disegna); };
    let tr = 0;
    function vaiA(m, ms = 650) { // anima camera e crescita
      meta = m; cancelAnimationFrame(tr); const da = { giro, alt, zoom, x: cxz[0], z: cxz[1], cresce }, a = { ...da, ...m }; if (m.giro !== undefined) { let d = (a.giro - da.giro) % T; if (d > Math.PI) d -= T; if (d < -Math.PI) d += T; a.giro = da.giro + d; }
      const t0 = performance.now(), metti = q => { giro = da.giro + (a.giro - da.giro) * q; alt = da.alt + (a.alt - da.alt) * q; zoom = da.zoom + (a.zoom - da.zoom) * q; cxz = [da.x + (a.x - da.x) * q, da.z + (a.z - da.z) * q]; cresce = da.cresce + (a.cresce - da.cresce) * q; };
      if (fermo() || !ms) { metti(1); return disegna(); }
      const giraT = t => { const q = Math.min(1, Math.max(0, (t - t0) / ms)); metti(1 - (1 - q) ** 3); disegna(); if (q < 1 && cv.isConnected) tr = requestAnimationFrame(giraT); }; tr = requestAnimationFrame(giraT);
    }
    const trova = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; for (let i = zone.length - 1; i >= 0; i--) if (zone[i][1].some(p => dentro(p, x, y))) return zone[i][0]; return null; };
    let giu = null;
    cv.addEventListener('pointerdown', e => { giu = { x: e.clientX, y: e.clientY, g: giro, mosso: false }; cancelAnimationFrame(tr); try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', e => { if (!giu) { cv.style.cursor = trova(e) ? 'pointer' : 'grab'; return; } const dx = e.clientX - giu.x; if (Math.abs(dx) > 6) giu.mosso = true; if (giu.mosso) { giro = giu.g - dx / Math.max(320, W) * 4; chiedi(); } });
    cv.addEventListener('pointerup', e => { const g = giu; giu = null; if (g && !g.mosso && Math.abs(e.clientY - g.y) < 10) { const id = trova(e); scegli(id); } });
    cv.addEventListener('pointercancel', () => giu = null);
    cv.addEventListener('keydown', e => { const k = { ArrowLeft: -.35, ArrowRight: .35 }[e.key]; if (k) { e.preventDefault(); vaiA({ giro: giro + k }, 200); } });
    const ro = new ResizeObserver(chiedi); ro.observe(box); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', chiedi);
    document.fonts?.ready.then(chiedi);
    return {
      mostra(m, opz = {}) { M = m; et.replaceChildren(...m.nomi.map(n => { const b = document.createElement('button'); b.type = 'button'; b.className = 'nome ' + (n.classe || ''); b.textContent = n.t; if (n.colore) b.style.setProperty('--c', n.colore); b.dataset.pezzo = n.id; b.onclick = () => scegli(n.id); n.el = b; return b; })); sel = opz.sel ?? null; et.querySelectorAll('.nome').forEach(b => b.setAttribute('aria-pressed', b.dataset.pezzo === String(sel))); if (opz.nasce && !fermo()) cresce = 0; if (opz.camera) vaiA({ cresce: 1, ...opz.camera }, opz.nasce ? 900 : opz.ms); else { cresce = 1; disegna(); } },
      scegliuto(id) { sel = id; et.querySelectorAll('.nome').forEach(b => b.setAttribute('aria-pressed', b.dataset.pezzo === String(id))); chiedi(); },
      gira: k => vaiA({ giro: (meta?.giro ?? giro) + k }, 350), pianta(si) { vaiA({ alt: si ? Math.PI / 2 - .001 : .62 }); }, camera: vaiA, zone: () => zone.map(z => z[0]), punto(id) { const z = zone.filter(q => q[0] === id).at(-1); if (!z) return null; const p = z[1].at(-1); return [p.reduce((a, b) => a + b[0] / p.length, 0), p.reduce((a, b) => a + b[1] / p.length, 0)]; }, ferma() { ro.disconnect(); cancelAnimationFrame(tr); }
    };
  }
  self.Scena = { crea, ngono, spicchio };
})();
