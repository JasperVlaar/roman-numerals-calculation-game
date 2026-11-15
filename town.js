/* ---------- De stad: straat met winkels, de arena in de verte ----------
   Schets in SVG. Je kijkt de straat in, iets van rechts (verdwijnpunt links van het midden), en niets is kaarsrecht. Links en rechts staan de winkels, aan het eind ligt de arena.
   Klik op een winkel om naar binnen te gaan, of op de arena voor je volgende gevecht.
   Winkels en waren staan in fight.js (SHOPS, WEAPONS); dit bestand tekent en regelt de klikken. */

const TOWN = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const VB = { w: 960, h: 540 };
  // Beeldvullend zoals de arena: bijsnijden (slice). Op een smal scherm zou je dan de winkels zelf kwijtraken,
  // dus daar past de hele straat erin (meet), onderaan, en loopt de nachtlucht erboven door.
  const fitMode = () => innerWidth / innerHeight < 1.45 ? 'xMidYMax meet' : 'xMidYMid slice';
  addEventListener('resize', () => document.querySelectorAll('.town-svg').forEach(s => s.setAttribute('preserveAspectRatio', fitMode())));
  // Verdwijnpunt links van het midden: de linkerkant zie je schuin weg lopen, de rechterkant breed. Zo zijn de twee
  // kanten niet elkaars spiegelbeeld. DEPTH = zo ver (in muur-eenheden) ligt het verdwijnpunt.
  const VP = { x: 410, y: 250 }, DEPTH = 480;
  const END = 400;                        // tot hier lopen de huizen; daarachter het plein en de arena
  // Plaats van de winkels op de muur (x = diepte langs de muur). Links en rechts verschillend.
  const SPOTS = {
    smith:   { side: -1, x0: 22,  x1: 228 },
    armorer: { side: -1, x0: 258, x1: 372 },
    bowyer:  { side: 1,  x0: 24,  x1: 214 },
    stable:  { side: 1,  x0: 262, x1: 384 }
  };
  // Huizen: elk een eigen hoogte (top), kleur en ramen; rechts een steegje ertussen.
  const HOUSES = [
    { side: -1, a: 0,   b: 236, top: 1,    col: '#94704c', wins: [[40, 85], [140, 180]], balc: [100, 210] },
    { side: -1, a: 236, b: END, top: .87,  col: '#a98a62', wins: [[270, 296], [334, 356]] },
    { side: 1,  a: 0,   b: 224, top: .9,   col: '#8a6a4c', wins: [[34, 74], [128, 170]] },
    { side: 1,  a: 224, b: 252, top: .62,  col: '#6e5440', alley: true },
    { side: 1,  a: 252, b: END, top: .8,   col: '#7a5636', barn: true }   // de stal: een lage houten schuur met een rieten dak
  ];

  // Perspectief: een punt op de muur. x = diepte langs de muur (0..END), h = 0 (straat) .. 1 (dakrand).
  const floorY = x => VB.h - (VB.h - VP.y) * x / DEPTH;
  const roofY = x => -80 + (VP.y + 80) * x / DEPTH;
  const scaleAt = x => (floorY(x) - roofY(x)) / (VB.h + 80);
  const wallX = (side, x) => side < 0 ? VP.x * x / DEPTH : VB.w - (VB.w - VP.x) * x / DEPTH;
  const pt = (side, x, h) => [wallX(side, x), floorY(x) + (roofY(x) - floorY(x)) * h];
  // Iets dat recht uit de muur steekt (luifel, uithangbord): horizontaal de straat in. d < 0: het huis in.
  const out = (side, x, h, d) => { const [px, py] = pt(side, x, h); return [px - side * d * scaleAt(x), py]; };
  const poly = pts => pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
  const lerp = (a, b, t) => a + (b - a) * t;

  // Met de hand gemaakt: geen kaarsrechte lijnen. Elke rand van een vlak en elke lijn krijgt een lichte bolling (vast per
  // rand, dus twee vlakken die een rand delen blijven aansluiten); lange randen golven een beetje.
  const hash = (a, b, c, d) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + d * 4.581) * 43758.5453; return v - Math.floor(v); };
  function bow(p, q) {
    const flip = p[0] > q[0] || (p[0] === q[0] && p[1] > q[1]), [a, b] = flip ? [q, p] : [p, q];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 9) return `L${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
    const amp = Math.min(2.6, .5 + len * .014), nx = -dy / len, ny = dx / len, n = len > 140 ? 2 : 1, parts = [];
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, o = (hash(a[0], a[1], b[0], b[1] + k) - .5) * 2 * amp;
      const m = [lerp(a[0], b[0], (t0 + t1) / 2) + nx * o, lerp(a[1], b[1], (t0 + t1) / 2) + ny * o], e = [lerp(a[0], b[0], t1), lerp(a[1], b[1], t1)];
      parts.push([m, e, [lerp(a[0], b[0], t0), lerp(a[1], b[1], t0)]]);
    }
    if (flip) return parts.reverse().map(([m, , st]) => `Q${m[0].toFixed(1)} ${m[1].toFixed(1)} ${st[0].toFixed(1)} ${st[1].toFixed(1)}`).join('');
    return parts.map(([m, e]) => `Q${m[0].toFixed(1)} ${m[1].toFixed(1)} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`).join('');
  }
  const roughD = pts => `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}` + pts.map((q, i) => bow(q, pts[(i + 1) % pts.length])).join('') + 'Z';

  function el(tag, attrs = {}, parent) {
    if (tag === 'polygon' && attrs.points) {   // vlak → pad met licht gebogen randen
      const pts = attrs.points.trim().split(/\s+/).map(q => q.split(',').map(Number));
      attrs = { ...attrs, d: roughD(pts) }; delete attrs.points; tag = 'path';
    } else if (tag === 'line') {   // lijn → licht gebogen
      const a = [+attrs.x1, +attrs.y1], b = [+attrs.x2, +attrs.y2];
      attrs = { ...attrs, d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)}` + bow(a, b), fill: 'none' };
      for (const k of ['x1', 'y1', 'x2', 'y2']) delete attrs[k]; tag = 'path';
    }
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- Tekenen ---------- */
  function defs(svg) {
    const d = el('defs', {}, svg);
    d.innerHTML = `
      <linearGradient id="tSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#191117"/><stop offset=".55" stop-color="#4a1d3c"/><stop offset="1" stop-color="#8a3f52"/></linearGradient>
      <radialGradient id="tSun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#f0a060" stop-opacity=".55"/><stop offset="1" stop-color="#f0a060" stop-opacity="0"/></radialGradient>
      <linearGradient id="tWallL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a3f2c"/><stop offset=".6" stop-color="#9a7550"/><stop offset="1" stop-color="#8a6a4a"/></linearGradient>
      <linearGradient id="tWallR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#523a2a"/><stop offset=".6" stop-color="#8e6c4a"/><stop offset="1" stop-color="#806246"/></linearGradient>
      <linearGradient id="tShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0f14" stop-opacity=".55"/><stop offset=".35" stop-color="#1a0f14" stop-opacity="0"/><stop offset=".8" stop-color="#1a0f14" stop-opacity="0"/><stop offset="1" stop-color="#1a0f14" stop-opacity=".35"/></linearGradient>
      <radialGradient id="tHaze" cx=".5" cy=".46" r=".5"><stop offset="0" stop-color="#f0a060" stop-opacity=".28"/><stop offset=".5" stop-color="#c06a4a" stop-opacity=".08"/><stop offset="1" stop-color="#c06a4a" stop-opacity="0"/></radialGradient>
      <linearGradient id="tAwnShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140a08" stop-opacity=".55"/><stop offset="1" stop-color="#140a08" stop-opacity="0"/></linearGradient>
      <linearGradient id="tAwnL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a0f0a" stop-opacity=".35"/><stop offset=".7" stop-color="#fff2d0" stop-opacity="0"/><stop offset="1" stop-color="#fff2d0" stop-opacity=".18"/></linearGradient>
      <linearGradient id="tAwnR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#1a0f0a" stop-opacity=".35"/><stop offset=".7" stop-color="#fff2d0" stop-opacity="0"/><stop offset="1" stop-color="#fff2d0" stop-opacity=".18"/></linearGradient>
      <radialGradient id="tLit"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#e08a3a"/></radialGradient>
      <linearGradient id="tStreet" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#8a7050"/><stop offset="1" stop-color="#c4a576"/></linearGradient>
      <linearGradient id="tArena" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6f5c46"/><stop offset=".5" stop-color="#d6c8aa"/><stop offset="1" stop-color="#6f5c46"/></linearGradient>
      <radialGradient id="tGlow"><stop offset="0" stop-color="#ffb060" stop-opacity=".7"/><stop offset=".4" stop-color="#ff8a3a" stop-opacity=".25"/><stop offset="1" stop-color="#ff7a30" stop-opacity="0"/></radialGradient>
      <radialGradient id="tForge"><stop offset="0" stop-color="#ffe0a0"/><stop offset=".35" stop-color="#f08a3a"/><stop offset="1" stop-color="#7e1f1b" stop-opacity="0"/></radialGradient>
      <radialGradient id="tVignette" cx=".5" cy=".45" r=".75"><stop offset=".6" stop-color="#0e090d" stop-opacity="0"/><stop offset="1" stop-color="#0e090d" stop-opacity=".7"/></radialGradient>`;
  }

  function sky(svg) {
    el('rect', { width: VB.w, height: VB.h, fill: 'url(#tSky)' }, svg);
    el('ellipse', { cx: VP.x, cy: VP.y + 10, rx: 320, ry: 150, fill: 'url(#tSun)' }, svg);
    for (let i = 0; i < 24; i++) {   // een paar sterren
      const x = (i * 397) % VB.w, y = (i * 131) % 150;
      el('circle', { cx: x, cy: y, r: i % 5 ? .8 : 1.3, fill: '#f5ead6', opacity: .25 + (i % 3) * .15 }, svg);
    }
  }

  // velum = het zonnedoek is uitgerold: er is een toernooi (zelfde velarium als in de arena).
  function arena(g, velum = false) {
    const x0 = 318, x1 = 642, top = 150, base = 302;
    el('path', { d: `M${x0} ${base} L${x0} ${top + 14} Q480 ${top - 10} ${x1} ${top + 14} L${x1} ${base} Z`, fill: 'url(#tArena)', stroke: '#3b2a22', 'stroke-width': 1.5 }, g);
    const tiers = [[top + 16, 206], [210, 252], [256, base - 2]];
    tiers.forEach(([y0, y1], t) => {
      el('line', { x1: x0, y1: y0 - 3, x2: x1, y2: y0 - 3, stroke: '#9c8a6c', 'stroke-width': 2 }, g);
      const n = 12, w = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        const ax = x0 + i * w + w * .22, aw = w * .56, ah = (y1 - y0) * .78, ay = y1 - ah;
        const lit = t === 2 && i % 3 === 1;
        el('path', { d: `M${ax} ${y1} V${ay + aw / 2} A${aw / 2} ${aw / 2} 0 0 1 ${ax + aw} ${ay + aw / 2} V${y1} Z`,
                     fill: lit ? '#c0603a' : '#3a1a2c', opacity: .9 }, g);
      }
    });
    const masts = [];
    for (let i = 0; i < 9; i++) {   // masten voor het zonnedoek
      const x = lerp(x0 + 12, x1 - 12, i / 8), y = top - 12 - Math.sin(i / 8 * Math.PI) * 10;
      masts.push([x, y]);
      el('line', { x1: x, y1: top + 6 - Math.sin(i / 8 * Math.PI) * 10, x2: x, y2: y, stroke: '#3b2a22', 'stroke-width': 2 }, g);
    }
    if (velum) {   // het velarium boven de rand: banen crème en rood, schuin naar achteren gespannen, niet overal even ver
      const open = [.9, .55, .8, .35, .7, .95, .5, .75];
      for (let i = 0; i < 8; i++) {
        const [ax, ay] = masts[i], [bx, by] = masts[i + 1], k = open[i], h = 16 + 12 * k;
        const ix = x => 480 + (x - 480) * (1 - .18 * k);   // naar het midden (achteren) toe
        const col = i % 2 ? '#ece3cf' : '#c98a78';
        el('path', { d: `M${ax} ${ay} L${bx} ${by} L${ix(bx)} ${by - h} Q${(ix(ax) + ix(bx)) / 2} ${Math.min(ay, by) - h + 5} ${ix(ax)} ${ay - h} Z`,
                     fill: col, stroke: '#3b2a22', 'stroke-width': 1, 'stroke-linejoin': 'round', opacity: .95 }, g);
        el('path', { d: `M${ax} ${ay} Q${(ax + bx) / 2} ${(ay + by) / 2 + 4} ${bx} ${by}`, fill: 'none', stroke: 'rgba(59,42,34,.6)', 'stroke-width': 1.2 }, g);   // doorhangende zoom
      }
      for (const [x, y] of masts) el('circle', { cx: x, cy: y, r: 1.6, fill: '#d49a48' }, g);   // mastknoppen
    }
    el('ellipse', { cx: 480, cy: base - 20, rx: 120, ry: 40, fill: 'url(#tGlow)' }, g);
  }

  // Vaste 'willekeur', zodat de straat er elke keer hetzelfde uitziet.
  let seed = 7; const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const yAt = t => VP.y + (VB.h - VP.y) * t;                     // t = 1 vooraan, kleiner naar achteren
  const edgeX = (side, y) => wallX(side, DEPTH * (VB.h - y) / (VB.h - VP.y));   // rand van de straat op hoogte y
  function street(svg) {
    seed = 7;
    el('polygon', { points: poly([pt(-1, 0, 0), pt(-1, END, 0), pt(1, END, 0), pt(1, 0, 0)]), fill: '#7d6448' }, svg);
    // keien: rijen ronde stenen, kleiner naar achteren, elk een beetje scheef
    const g = el('g', {}, svg), stop = floorY(END);
    for (let t = 1; ; ) {
      const y = yAt(t); if (y < stop) break;
      const rowH = (VB.h - VP.y) * t * .055, w = rowH * 1.5, xr = edgeX(1, y);
      for (let x = edgeX(-1, y) - (rand() * w); x < xr; x += w * (.85 + rand() * .4)) {
        const c = 150 + Math.floor(rand() * 45), cx = x + w / 2, cy = y - rowH / 2 + (rand() - .5) * rowH * .2;
        el('ellipse', { cx, cy, rx: w * (.4 + rand() * .1), ry: rowH * (.36 + rand() * .1), transform: `rotate(${((rand() - .5) * 16).toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})`,
                        fill: `rgb(${c},${Math.floor(c * .8)},${Math.floor(c * .58)})`, stroke: 'rgba(50,30,18,.55)', 'stroke-width': Math.max(.4, rowH * .06) }, g);
      }
      t -= .055 * t;
    }
    // uitgesleten spoor van de wagens
    for (const X0 of [VB.w * .36, VB.w * .62]) el('path', { d: `M${X0} ${VB.h} Q${lerp(X0, VP.x, .45) + 8} ${lerp(VB.h, VP.y, .45)} ${lerp(X0, VP.x, END / DEPTH)} ${stop}`, stroke: 'rgba(40,24,14,.35)', 'stroke-width': 7, fill: 'none' }, svg);
    // stoepen langs de huizen, met een stoeprand
    for (const side of [-1, 1]) {
      const d = 46, pts = [pt(side, 0, 0), pt(side, END, 0), out(side, END, 0, d), out(side, 0, 0, d)];
      el('polygon', { points: poly(pts), fill: '#a0835e' }, svg);
      const [a, b] = [out(side, 0, 0, d), out(side, END, 0, d)];
      el('polygon', { points: poly([a, b, [b[0], b[1] + 2], [a[0], a[1] + 14]]), fill: '#5e4836' }, svg);   // stoeprand
      for (let x = 0; x < END; x += 22 + rand() * 12) { const p1 = pt(side, x, 0), p2 = out(side, x + (rand() - .5) * 8, 0, d); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: 'rgba(60,40,25,.3)', 'stroke-width': 1 }, svg); }
    }
    // stapstenen van stoep naar stoep, zoals in Pompeii
    for (const [t, n] of [[.8, 3]]) {
      const y = yAt(t), xl = edgeX(-1, y), xr = edgeX(1, y), mid = (xl + xr) / 2, hw = (xr - xl) / 4, rw = hw / n * .38;
      for (let k = 0; k < n; k++) {
        const x = mid - hw + (k + .5) * (2 * hw / n);
        el('ellipse', { cx: x, cy: y + rw * .25, rx: rw, ry: rw * .38, fill: '#4a3626' }, svg);
        el('ellipse', { cx: x, cy: y, rx: rw * (.94 + .1 * (k % 2)), ry: rw * .38, fill: '#b8a07a', stroke: '#5e4836', 'stroke-width': 1 }, svg);
      }
    }
  }

  function walls(svg) {
    seed = 21;
    const wood = '#6e4a2c', woodLine = '#3e2818';
    for (const H of [...HOUSES].sort((p, q) => q.a - p.a)) {   // achterste eerst
      const { side, a, b, top: T } = H;
      const quad = (x0, x1, h0, h1) => poly([pt(side, x0, h0), pt(side, x1, h0), pt(side, x1, h1), pt(side, x0, h1)]);
      el('polygon', { points: quad(a, b, 0, T), fill: H.col, stroke: 'rgba(40,24,14,.5)', 'stroke-width': 1 }, svg);
      if (H.alley) {   // steegje: een donkere boog met licht in de verte
        const m = (a + b) / 2, [gx, gy] = pt(side, m, .16);
        el('path', { d: `M${pt(side, a + 4, 0)} L${pt(side, a + 4, .34)} Q${pt(side, m, .5)} ${pt(side, b - 4, .34)} L${pt(side, b - 4, 0)} Z`, fill: '#1a1016', stroke: '#3a2a20', 'stroke-width': 1.2 }, svg);
        el('ellipse', { cx: gx, cy: gy, rx: 7, ry: 12, fill: 'url(#tGlow)', opacity: .8 }, svg);
        el('polygon', { points: poly([pt(side, a, T - .03), pt(side, b, T - .03), out(side, b, T, 8), out(side, a, T, 8)]), fill: '#a4523c', stroke: '#5a2418', 'stroke-width': 1 }, svg);
        continue;
      }
      if (H.barn) {   // houten schuur: planken wand, kopgevel, schuin rieten dak dat van de straat af omhoog loopt, hooiluik met takel
        const RD = 96, RH = .24, back = (x, h, d) => out(side, x, h, -d);
        el('polygon', { points: poly([pt(side, a, 0), back(a, 0, RD * 2), back(a, T, RD * 2), back(a, T + RH, RD), pt(side, a, T)]), fill: '#5e4028', stroke: '#2e1f19', 'stroke-width': 1 }, svg);   // kopgevel (staat naar je toe)
        for (let k = 1; k < 9; k++) { const p1 = back(a, .4, k * RD / 4.5), p2 = back(a, T + RH * (1 - Math.abs(k * RD / 4.5 - RD) / RD), k * RD / 4.5); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: 'rgba(30,15,8,.4)', 'stroke-width': .9 }, svg); }
        el('polygon', { points: quad(a, b, 0, T), fill: H.col, stroke: 'rgba(40,24,14,.6)', 'stroke-width': 1 }, svg);
        for (let x = a + 5; x < b; x += 7 + rand() * 4) { const p1 = pt(side, x, 0), p2 = pt(side, x, T); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: 'rgba(30,15,8,.38)', 'stroke-width': 1.6 * scaleAt(x) + .3 }, svg); }   // planken
        for (const h of [.04, .66]) el('polygon', { points: quad(a, b, h, h + .03), fill: '#4e3420', stroke: '#2e1f19', 'stroke-width': .8 }, svg);   // liggers
        // hooiluik boven de deur, met hooi dat eruit puilt, en een takelbalk met touw en haak
        const l0 = 306, l1 = 344, [hx, hy] = pt(side, (l0 + l1) / 2, .705), hs = scaleAt(325);
        el('polygon', { points: quad(l0 - 3, l1 + 3, .695, .785), fill: '#4e3420', stroke: '#2e1f19', 'stroke-width': 1 }, svg);
        el('polygon', { points: quad(l0, l1, .705, .775), fill: '#1e1210' }, svg);
        el('path', { d: `M${hx - 22 * hs} ${hy + 3 * hs} q${4 * hs} ${-16 * hs} ${14 * hs} ${-13 * hs} q${8 * hs} ${-9 * hs} ${16 * hs} ${-1 * hs} q${10 * hs} ${-1 * hs} ${12 * hs} ${14 * hs} q${-20 * hs} ${6 * hs} ${-42 * hs} 0 Z`, fill: '#d9b860', stroke: '#8a6a2e', 'stroke-width': 1 }, svg);
        { const p0 = pt(side, 325, .795), p1 = out(side, 325, .795, 30), p2 = [p1[0], p1[1] + 34 * hs]; el('line', { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: '#3e2818', 'stroke-width': 4 * hs + 1 }, svg); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: '#cdb98f', 'stroke-width': 1 }, svg); el('path', { d: `M${p2[0]} ${p2[1]} q${4 * hs} ${6 * hs} ${-3 * hs} ${8 * hs}`, fill: 'none', stroke: '#3b3034', 'stroke-width': 1.6 * hs + .4 }, svg); }
        // rieten dak: van de dakrand (iets over de straat) schuin omhoog naar de nok
        const e0 = out(side, a - 4, T - .03, 16), e1 = out(side, b + 4, T - .03, 16), r0 = back(a - 4, T + RH, RD), r1 = back(b + 4, T + RH, RD);
        el('path', { d: `M${e0} L${e1} L${r1} Q${(r0[0] + r1[0]) / 2} ${(r0[1] + r1[1]) / 2 + 5} ${r0} Z`, fill: '#c2a55c', stroke: '#6e5628', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, svg);
        for (let k = 0; k < 26; k++) { const t = (k + rand()) / 26, t2 = t + (rand() - .5) * .03, u0 = .05 + rand() * .5, u1 = u0 + .2 + rand() * .25;
          const P = (tt, uu) => [lerp(lerp(e0[0], e1[0], tt), lerp(r0[0], r1[0], tt), uu), lerp(lerp(e0[1], e1[1], tt), lerp(r0[1], r1[1], tt), uu)], p1 = P(t, u0), p2 = P(t2, Math.min(1, u1));
          el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: k % 3 ? 'rgba(110,86,40,.55)' : 'rgba(255,240,190,.35)', 'stroke-width': 1 }, svg); }
        for (let k = 0; k <= 14; k++) { const t = k / 14, x = lerp(e0[0], e1[0], t), y = lerp(e0[1], e1[1], t), sc = scaleAt(lerp(a, b, t)); el('path', { d: `M${x} ${y} l${-2 * sc} ${7 * sc} l${5 * sc} ${-1 * sc} Z`, fill: '#a88a48' }, svg); }   // rafelige dakrand
        el('path', { d: `M${r0} Q${(r0[0] + r1[0]) / 2} ${(r0[1] + r1[1]) / 2 + 5} ${r1}`, fill: 'none', stroke: '#8a6a2e', 'stroke-width': 3 }, svg);   // nok
        el('polygon', { points: quad(a, b, 0, T), fill: 'url(#tShade)', 'pointer-events': 'none' }, svg);
        { const [ex] = pt(side, END, 0); el('polygon', { points: poly([pt(side, END, 0), [ex - side * 10, floorY(END)], [ex - side * 10, pt(side, END, T)[1] + 6], pt(side, END, T)]), fill: '#4e3420' }, svg); }
        continue;
      }
      // waar de pleister eraf is: rode baksteen
      for (let k = 0; k < 3; k++) {
        const x0 = a + rand() * (b - a - 50), x1 = x0 + 18 + rand() * 30, h0 = .705 + (T - .705) * (.05 + rand() * .6), h1 = h0 + .035 + rand() * .04;
        el('polygon', { points: quad(x0, x1, h0, h1), fill: '#8e4a32', opacity: .55 }, svg);
        for (let r = 0; r < 3; r++) { const hh = lerp(h0, h1, (r + 1) / 4); const p1 = pt(side, x0, hh), p2 = pt(side, x1, hh); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: '#5a2a1c', 'stroke-width': .8, opacity: .6 }, svg); }
      }
      // vlekken en verkleuring
      for (let k = 0; k < 5; k++) { const dx = a + rand() * (b - a), [x, y] = pt(side, dx, .1 + rand() * (T - .15)), sc = scaleAt(dx); el('ellipse', { cx: x, cy: y, rx: 18 * sc + 4, ry: 10 * sc + 3, fill: rand() < .5 ? '#3a2618' : '#d8b88a', opacity: .1 }, svg); }
      // lijst tussen de verdiepingen
      el('polygon', { points: quad(a, b, .685, .705), fill: '#5e4430' }, svg);
      // ramen boven: kleine raamgaten zonder glas, met houten luiken (dicht of opengeklapt), soms een rooster, soms licht van binnen
      const planks = (x0, x1, h0, h1) => { for (let k = 1; k < 3; k++) { const x = lerp(x0, x1, k / 3), p1 = pt(side, x, h0), p2 = pt(side, x, h1); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: woodLine, 'stroke-width': .9, opacity: .8 }, svg); } };
      const h0 = .705 + (T - .705) * .22, h1 = .705 + (T - .705) * .62;
      (H.wins || []).forEach(([x0, x1], n) => {
        const r = hash(x0, x1, side, T), lit = r < .34, shut = !lit && r > .78, grille = !lit && !shut && r > .55;
        el('polygon', { points: quad(x0 - 3, x1 + 3, h0 - .01, h1 + .01), fill: '#b8a07a' }, svg);   // stenen omlijsting
        el('polygon', { points: quad(x0, x1, h0, h1), fill: lit ? 'url(#tLit)' : '#1e1216' }, svg);
        if (lit) el('polygon', { points: quad(x0, x1, h0, h1), fill: '#ffb050', opacity: .25, filter: 'blur(1px)' }, svg);
        if (grille) for (let k = 1; k < 4; k++) { const x = lerp(x0, x1, k / 4), p1 = pt(side, x, h0), p2 = pt(side, x, h1); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: '#3a2a1e', 'stroke-width': 1.6 * scaleAt(x) + .4 }, svg); }
        const w = (x1 - x0) / 2;
        if (shut) { el('polygon', { points: quad(x0, x1, h0, h1), fill: wood, stroke: woodLine, 'stroke-width': .8 }, svg); planks(x0, x1, h0, h1); }
        else for (const [p, q] of [[x0 - w, x0 - 2], [x1 + 2, x1 + w]]) { el('polygon', { points: quad(p, q, h0, h1), fill: wood, stroke: woodLine, 'stroke-width': .8 }, svg); planks(p, q, h0, h1); }
        el('polygon', { points: poly([pt(side, x0 - 4, h0 - .01), pt(side, x1 + 4, h0 - .01), out(side, x1 + 4, h0 - .01, 7), out(side, x0 - 4, h0 - .01, 7)]), fill: '#9a8262' }, svg);   // stenen vensterbank
        if ((n + (side > 0)) % 2 === 0) { const [px, py] = out(side, (x0 + x1) / 2, h0 - .01, 4), sc = scaleAt((x0 + x1) / 2) * 1.6; el('rect', { x: px - 5 * sc, y: py - 7 * sc, width: 10 * sc, height: 7 * sc, rx: 1.5 * sc, fill: '#a8542e' }, svg); for (let f = 0; f < 4; f++) el('circle', { cx: px + (f - 1.5) * 3 * sc, cy: py - (8 + (f % 2) * 2) * sc, r: 2 * sc, fill: f % 2 ? '#c03a3a' : '#5f8a3a' }, svg); }
      });
      if (H.balc) {   // houten balkon (maenianum)
        const [b0, b1] = H.balc;
        el('polygon', { points: poly([pt(side, b0, .69), pt(side, b1, .69), out(side, b1, .69, 34), out(side, b0, .69, 34)]), fill: '#5a3a26', stroke: '#2e1f19', 'stroke-width': 1 }, svg);
        for (let x = b0; x <= b1; x += 10) { const p1 = out(side, x, .69, 34), p2 = out(side, x, .745, 34); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: '#3b2a1e', 'stroke-width': 1.4 * scaleAt(x) + .4 }, svg); }
        { const p1 = out(side, b0, .745, 34), p2 = out(side, b1, .745, 34); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: '#3b2a1e', 'stroke-width': 2.5 }, svg); }
      }
      // dakrand met pannen (imbrices)
      el('polygon', { points: poly([pt(side, a, T - .035), pt(side, b, T - .035), out(side, b, T, 16), out(side, a, T, 16)]), fill: '#a4523c', stroke: '#5a2418', 'stroke-width': 1 }, svg);
      for (let x = a + 4; x < b; x += 11) { const p1 = pt(side, x, T - .035), p2 = out(side, x, T, 16); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: '#6e2e1e', 'stroke-width': 1.6 * scaleAt(x) + .3 }, svg); }
      // schaduw boven en onder op de muur
      el('polygon', { points: quad(a, b, 0, T), fill: 'url(#tShade)', 'pointer-events': 'none' }, svg);
      // de kopse kant aan het eind van de straat
      if (b === END) { const [ex] = pt(side, END, 0); el('polygon', { points: poly([pt(side, END, 0), [ex - side * 10, floorY(END)], [ex - side * 10, pt(side, END, T)[1] + 6], pt(side, END, T)]), fill: '#5a4232' }, svg); }
    }
    torch(svg, -1, 243); torch(svg, 1, 238);
    fountain(svg);
  }
  // Straatfontein met leeuwenkop, op de stoep tussen de wapensmid en de harnasmaker.
  function fountain(svg) {
    const x = 240, [px, py] = out(-1, x, 0, 22), s = scaleAt(x) * 3.4;
    el('rect', { x: px - 16 * s, y: py - 14 * s, width: 32 * s, height: 14 * s, rx: 2 * s, fill: '#a99474', stroke: '#4a3a2c', 'stroke-width': 1 }, svg);
    el('rect', { x: px - 14 * s, y: py - 13 * s, width: 28 * s, height: 3 * s, fill: '#5a8a9a' }, svg);
    el('rect', { x: px - 5 * s, y: py - 34 * s, width: 10 * s, height: 22 * s, fill: '#b8a07a', stroke: '#4a3a2c', 'stroke-width': 1 }, svg);
    el('circle', { cx: px, cy: py - 26 * s, r: 3.5 * s, fill: '#c9934a', stroke: '#4a3a2c', 'stroke-width': .8 }, svg);
    el('path', { d: `M${px + 2 * s} ${py - 24 * s} q${6 * s} ${2 * s} ${5 * s} ${11 * s}`, fill: 'none', stroke: '#9ad0e0', 'stroke-width': 1.6 * s, class: 'water' }, svg);
  }
  // Waslijn en vlaggetjes over de straat.
  function overhead(svg) {
    const line = (x, h, sag, items) => {
      const a = pt(-1, x, h), b = pt(1, x, h), mx = (a[0] + b[0]) / 2, my = a[1] + sag;
      el('path', { d: `M${a[0]} ${a[1]} Q${mx} ${my * 2 - a[1] - (a[1] - my) * 0} ${b[0]} ${b[1]}`, fill: 'none', stroke: '#3b2a1e', 'stroke-width': 1 }, svg);
      items.forEach(([t, w, hgt, c]) => {
        const x0 = lerp(a[0], b[0], t), y0 = lerp(a[1], b[1], t) + sag * 2 * 4 * t * (1 - t) / 2 * 1;
        el('path', { d: `M${x0} ${y0} h${w} l${-w * .1} ${hgt} h${-w * .8} Z`, fill: c, opacity: .92, class: 'cloth' }, svg);
      });
    };
    const sc = scaleAt(150);
    line(150, .9, 30 * sc, [[.22, 18 * sc * 2, 22 * sc * 2, '#ece3cf'], [.36, 14 * sc * 2, 16 * sc * 2, '#74305a'], [.6, 20 * sc * 2, 26 * sc * 2, '#d9cbb0'], [.75, 12 * sc * 2, 14 * sc * 2, '#5f6d45']]);
    const f = 330, a = pt(-1, f, .95), b = pt(1, f, .95), n = 16;   // vlaggetjes vlak voor de arena
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, sag = 14 * Math.sin(Math.PI * (t0 + .5 / n));
      const x0 = lerp(a[0], b[0], t0), x1 = lerp(a[0], b[0], t1), y = lerp(a[1], b[1], t0) + sag;
      el('path', { d: `M${x0} ${y} L${x1} ${y} L${(x0 + x1) / 2} ${y + 9}`, fill: ['#b8352c', '#d49a48', '#74305a'][k % 3] }, svg);
    }
  }

  function torch(svg, side, x) {
    const [fx, fy] = out(side, x, .55, 18), s = scaleAt(x);
    el('ellipse', { cx: fx, cy: fy, rx: 70 * s, ry: 90 * s, fill: 'url(#tGlow)' }, svg);
    const [lx, ly] = out(side, x, 0, 60);
    el('ellipse', { cx: lx, cy: ly, rx: 120 * s, ry: 30 * s, fill: 'url(#tGlow)', opacity: .7 }, svg);
    const [bx, by] = pt(side, x, .5);
    el('line', { x1: bx, y1: by, x2: fx, y2: fy + 6 * s, stroke: '#3b3034', 'stroke-width': 3 * s }, svg);
    el('path', { d: `M${fx} ${fy - 16 * s} C${fx + 7 * s} ${fy - 6 * s} ${fx + 6 * s} ${fy + 2 * s} ${fx} ${fy + 4 * s} C${fx - 6 * s} ${fy + 2 * s} ${fx - 7 * s} ${fy - 6 * s} ${fx} ${fy - 16 * s} Z`, fill: '#f08a3a', class: 'flame' }, svg);
  }

  // Spullen op straat voor de winkels: amforen, tonnen, hooi, een schietschijf. far = achter de voorste winkels.
  function props(svg, layer) {
    const g = el('g', { 'pointer-events': 'none' }, svg);
    const at = (side, x, d) => { const [px, py] = out(side, x, 0, d); return [px, py, scaleAt(x) * 2.2]; };
    const amphora = (side, x, d, c = '#b0643a') => { const [px, py, s] = at(side, x, d);
      el('path', { d: `M${px - 5 * s} ${py - 26 * s} h${10 * s} l${-1 * s} ${4 * s} q${9 * s} ${6 * s} ${4 * s} ${18 * s} l${-3 * s} ${4 * s} l${-3 * s} 0 l${-3 * s} ${-4 * s} q${-5 * s} ${-12 * s} ${4 * s} ${-18 * s} Z`, fill: c, stroke: '#2e1f19', 'stroke-width': 1 }, g); };
    const barrel = (side, x, d) => { const [px, py, s] = at(side, x, d), w = 16 * s, h = 22 * s;
      el('rect', { x: px - w / 2, y: py - h, width: w, height: h, rx: 4 * s, fill: '#7a5230', stroke: '#2e1f19', 'stroke-width': 1 }, g);
      for (const k of [.25, .75]) el('line', { x1: px - w / 2, y1: py - h * k, x2: px + w / 2, y2: py - h * k, stroke: '#3b3034', 'stroke-width': 1.6 * s }, g); };
    const hay = (side, x, d) => { const [px, py, s] = at(side, x, d);
      el('path', { d: `M${px - 20 * s} ${py} q${4 * s} ${-18 * s} ${20 * s} ${-18 * s} q${16 * s} 0 ${20 * s} ${18 * s} Z`, fill: '#d9b860', stroke: '#8a6a2e', 'stroke-width': 1 }, g); };
    const target = (side, x, d) => { const [px, py, s] = at(side, x, d), r = 11 * s;
      el('line', { x1: px, y1: py, x2: px, y2: py - 30 * s, stroke: '#5a3a26', 'stroke-width': 2 * s }, g);
      for (const [k, c] of [[1, '#ece3cf'], [.66, '#8e1f1a'], [.33, '#ece3cf']]) el('circle', { cx: px, cy: py - 30 * s, r: r * k, fill: c, stroke: '#2e1f19', 'stroke-width': .8 }, g); };
    if (layer === 'far') {
      barrel(-1, 380, 18); barrel(-1, 392, 30);          // harnasmaker
      hay(1, 385, 24);                                   // stallen
    } else {
      barrel(-1, 215, 26); amphora(-1, 232, 34); amphora(-1, 244, 40, '#9a4a3a');   // wapensmid
      target(1, 60, 40); barrel(1, 215, 24);                                      // boogmaker
    }
  }
  // Een winkel: een echte ruimte achter de opening (vloer, achterwand, zijwand, plafond), met wat erin staat als blokken
  // met een voorkant, bovenkant en zijkant. R(u, v, d): u = plek langs de opening, v = hoogte (0 straat .. 1 luifel),
  // d = hoe diep het huis in.
  const ROOM = 96, ROOMS = { smith: 140, stable: 130 };   // diepte van de ruimte; de smidse is groter
  function shop(svg, id) {
    const def = SHOPS[id], sp = SPOTS[id], side = sp.side, open = shopOpen(id), barn = id === 'stable';
    const g = el('g', { class: 'hot' + (open ? '' : ' closed'), 'data-id': id }, svg);
    const xa = sp.x0 + 8, xb = sp.x1 - 8;
    const R = (u, v, d = 0) => out(side, lerp(xa, xb, u), v * .5, -d);
    const Q = (u, v) => R(u, v, 0);   // punt in de winkelopening
    // gevel om de opening
    el('polygon', { points: poly([pt(side, sp.x0, 0), pt(side, sp.x1, 0), pt(side, sp.x1, .66), pt(side, sp.x0, .66)]), fill: barn ? '#4e3420' : '#5a463a', stroke: '#2e1f19', 'stroke-width': 1.2 }, g);
    el('polygon', { points: poly([Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1)]), fill: '#22141a' }, g);
    if (open) {
      el('polygon', { points: poly([Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1)]) }, el('clipPath', { id: 'clip-' + id }, g));
      const c = el('g', { 'clip-path': `url(#clip-${id})` }, g), D = ROOMS[id] || ROOM;
      const face = (pts, fill, extra = {}) => el('polygon', { points: poly(pts), fill, stroke: 'rgba(20,10,8,.55)', 'stroke-width': .9, ...extra }, c);
      const RC = barn ? ['#2a1c12', '#b89a52', '#5e4228', '#4a3420'] : ['#2a1a16', '#6e5840', '#5a4234', '#463226'];
      face([R(0, 1, 0), R(1, 1, 0), R(1, 1, D), R(0, 1, D)], RC[0]);                         // plafond
      face([R(0, 0, 0), R(1, 0, 0), R(1, 0, D), R(0, 0, D)], RC[1]);                         // vloer (stal: stro)
      face([R(0, 0, D), R(1, 0, D), R(1, 1, D), R(0, 1, D)], RC[2]);                         // achterwand
      face([R(1, 0, 0), R(1, 0, D), R(1, 1, D), R(1, 1, 0)], RC[3]);                         // zijwand (de verre)
      for (const v of [.3, .6]) { const a = R(0, v, D), b = R(1, v, D), e = R(1, v, 0); el('path', { d: `M${a} L${b} L${e}`, fill: 'none', stroke: 'rgba(20,10,8,.22)', 'stroke-width': .8 }, c); }   // voegen
      // blok: voorkant (op diepte d0), bovenkant en de kant die naar je toe staat
      const box = (u0, u1, v0, v1, d0, d1, [front, top, end]) => {
        face([R(u0, v1, d0), R(u1, v1, d0), R(u1, v1, d1), R(u0, v1, d1)], top);
        face([R(u0, v0, d0), R(u0, v0, d1), R(u0, v1, d1), R(u0, v1, d0)], end);
        face([R(u0, v0, d0), R(u1, v0, d0), R(u1, v1, d0), R(u0, v1, d0)], front);
      };
      const s = scaleAt((xa + xb) / 2), hgt = Q(.5, 0)[1] - Q(.5, 1)[1];
      contents[id]({ g, c, R, Q, box, face, side, s, D, hgt, keeper: (u, d, o = {}) => person(o.outside ? g : c, R(u, 0, d), hgt * .68 * (1 - .12 * d / D), id, side) });
    }
    else shutters(g, Q);
    if (barn) {   // geen luifel maar een houten afdak met riet, op twee palen; en een openstaande staldeur
      const s2 = scaleAt((sp.x0 + sp.x1) / 2), F = x => out(side, x, .56, 64), B = x => pt(side, x, .64);
      { const top = Q(1, 1), bot = Q(1, 0), w = 46 * scaleAt(xb), x2 = top[0] - side * w;   // deur aan de verre kant, haaks de straat in
        el('polygon', { points: poly([bot, [x2, bot[1] + 1], [x2, top[1] + 2], top]), fill: '#7a5636', stroke: '#2e1f19', 'stroke-width': 1.2 }, g);
        for (let k = 1; k < 4; k++) { const x = lerp(top[0], x2, k / 4); el('line', { x1: x, y1: bot[1], x2: x, y2: top[1], stroke: 'rgba(30,15,8,.45)', 'stroke-width': .9 }, g); }
        el('line', { x1: top[0], y1: lerp(top[1], bot[1], .2), x2: x2, y2: lerp(top[1], bot[1], .8), stroke: '#4e3420', 'stroke-width': 3 * scaleAt(xb) + .6 }, g); }
      for (const x of [sp.x0 + 4, sp.x1 - 4]) { const p0 = out(side, x, 0, 60), p1 = out(side, x, .56, 60); el('line', { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: '#2e1f19', 'stroke-width': 6 * s2 + 1.6 }, g); el('line', { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: '#6b4526', 'stroke-width': 4 * s2 + .8 }, g); }
      el('polygon', { points: poly([B(sp.x0 - 4), B(sp.x1 + 4), F(sp.x1 + 4), F(sp.x0 - 4)]), fill: '#c2a55c', stroke: '#6e5628', 'stroke-width': 1.2 }, g);
      for (let k = 1; k < 16; k++) { const x = lerp(sp.x0 - 4, sp.x1 + 4, k / 16), p1 = B(x), p2 = F(x + (k % 3 - 1) * 3); el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: 'rgba(110,86,40,.5)', 'stroke-width': 1 }, g); }
      for (let k = 0; k <= 12; k++) { const x = lerp(sp.x0 - 4, sp.x1 + 4, k / 12), [fx, fy] = F(x), sc = scaleAt(x); el('path', { d: `M${fx} ${fy} l${-2 * sc} ${8 * sc} l${5 * sc} ${-1 * sc} Z`, fill: '#a88a48' }, g); }
      { const a = F(sp.x0 - 4), b = F(sp.x1 + 4); el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#4e3420', 'stroke-width': 3 * s2 + 1 }, g); }
    } else awning(g, id, sp, side);
    g.querySelectorAll(':scope > .street-keeper').forEach(e => g.appendChild(e));   // wie buiten op de stoep staat, staat vóór de palen
    // Geen bordje: je herkent de winkel aan wie er staat en wat er ligt. Klikvlak = gevel en luifel samen.
    const hit = el('polygon', { class: 'hl', points: poly([pt(side, sp.x0, 0), pt(side, sp.x1, 0), out(side, sp.x1, .54, 70), out(side, sp.x0, .54, 70), pt(side, sp.x0, .66)]) }, g);
    g.insertBefore(hit, g.firstChild);
    el('title', {}, g).textContent = open ? `${def.nl} (${def.la})` : `${def.nl}: closed until after tournament ${toRoman(def.after || 1)}`;
    if (open) { g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', `Enter the ${def.nl.toLowerCase()}`); }
    return g;
  }

  // Luifel (velum) van gestreept zeildoek: hangt iets door, met een geschulpte zoom,
  // een houten lat aan de voorkant, touwen naar de muur en schaduw op de gevel eronder.
  function awning(g, id, sp, side) {
    const [c1, c2] = { smith: ['#9a4a3a', '#e6d7b8'], armorer: ['#5f6d45', '#e6d7b8'], bowyer: ['#74305a', '#e6d7b8'], stable: ['#c08a3e', '#6a4630'] }[id];
    const n = 7, s = scaleAt((sp.x0 + sp.x1) / 2), D = 70, hb = .62, hf = .54, sag = 5 * s, flap = 11 * s;
    el('polygon', { points: poly([pt(side, sp.x0, hb), pt(side, sp.x1, hb), pt(side, sp.x1, hb - .14), pt(side, sp.x0, hb - .14)]), fill: 'url(#tAwnShade)' }, g);   // schaduw op de gevel
    // de voorrand: één doorlopende, licht doorhangende lijn over alle banen
    const F = t => { const [ax, ay] = out(side, lerp(sp.x0, sp.x1, t), hf, D); return [ax, ay + sag * Math.sin(Math.PI * ((t * n) % 1)) + sag * .6 * Math.sin(Math.PI * t)]; };
    const B = t => pt(side, lerp(sp.x0, sp.x1, t), hb);
    const edge = (t0, t1, k = 6) => Array.from({ length: k + 1 }, (_, m) => F(lerp(t0, t1, m / k)).map(v => v.toFixed(1)).join(',')).join(' L');
    const all = el('g', {}, g);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, col = i % 2 ? c2 : c1, [b0, b1] = [B(t0), B(t1)];
      el('path', { d: `M${b0} L${b1} L${edge(t1, t0)} Z`, fill: col, stroke: 'rgba(30,15,8,.35)', 'stroke-width': .6 }, all);
      // naad in het midden van de baan en een plooi
      const m = (t0 + t1) / 2, bm = B(m), fm = F(m);
      el('line', { x1: bm[0], y1: bm[1], x2: fm[0], y2: fm[1], stroke: 'rgba(30,15,8,.18)', 'stroke-width': .8 }, all);
      // geschulpte zoom die naar beneden hangt
      const [e0, e1] = [F(t0), F(t1)], mid = F(m);
      el('path', { d: `M${edge(t0, t1, 4)} L${e1[0]} ${e1[1] + flap * .55} Q${mid[0]} ${mid[1] + flap * 1.4} ${e0[0]} ${e0[1] + flap * .55} Z`, fill: col, stroke: 'rgba(30,15,8,.5)', 'stroke-width': .7 }, all);
      el('path', { d: `M${e1[0]} ${e1[1] + flap * .55} Q${mid[0]} ${mid[1] + flap * 1.4} ${e0[0]} ${e0[1] + flap * .55}`, fill: 'none', stroke: i % 2 ? c1 : c2, 'stroke-width': 1.6 * s + .3, opacity: .9 }, all);   // biesje
      el('circle', { cx: e0[0], cy: e0[1] + flap * .62, r: 1.6 * s + .4, fill: '#d49a48' }, all);   // kwastje op elke punt
    }
    el('polygon', { points: poly([B(0), B(1), F(1), F(0)]), fill: side < 0 ? 'url(#tAwnL)' : 'url(#tAwnR)', 'pointer-events': 'none' }, all);   // licht van voren
    el('path', { d: `M${B(0)} L${B(1)}`, stroke: '#3e2818', 'stroke-width': 3 * s + 1 }, all);   // houten lat tegen de muur
    el('path', { d: `M${edge(0, 1, 28)}`, fill: 'none', stroke: '#4a3020', 'stroke-width': 1.6 * s + .6, 'stroke-linejoin': 'round' }, all);   // voorkant
    for (const t of [0, 1]) { const w = pt(side, lerp(sp.x0, sp.x1, t), .7), f = F(t); el('line', { x1: w[0], y1: w[1], x2: f[0], y2: f[1], stroke: '#2e1f15', 'stroke-width': 1.1 }, all); el('circle', { cx: w[0], cy: w[1], r: 1.6 * s + .5, fill: '#3b3034' }, all); }   // touwen naar ijzeren ogen in de muur
  }

  function shutters(g, Q) {
    el('polygon', { points: poly([Q(0, 0), Q(1, 0), Q(1, .95), Q(0, .95)]), fill: '#5a3a26' }, g);
    for (let i = 1; i < 8; i++) el('line', { x1: Q(i / 8, 0)[0], y1: Q(i / 8, 0)[1], x2: Q(i / 8, .95)[0], y2: Q(i / 8, .95)[1], stroke: '#3a2416', 'stroke-width': 1.2 }, g);
    const a = Q(0, .45), b = Q(1, .45);
    el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#3b3034', 'stroke-width': 2.5 }, g);   // dwarsbalk
    // dicht: zware balk schuin over de luiken, met een ijzeren hangslot
    const c = Q(.08, .3), d = Q(.92, .62), m = Q(.5, .46), r = Math.abs(Q(.5, .1)[1] - Q(.5, 0)[1]) * .9;
    el('line', { x1: c[0], y1: c[1], x2: d[0], y2: d[1], stroke: '#3a2416', 'stroke-width': r * .9, 'stroke-linecap': 'round' }, g);
    el('line', { x1: c[0], y1: c[1], x2: d[0], y2: d[1], stroke: '#6b4526', 'stroke-width': r * .6, 'stroke-linecap': 'round' }, g);
    el('path', { d: `M${m[0] - r * .35} ${m[1]} v${-r * .45} a${r * .35} ${r * .35} 0 0 1 ${r * .7} 0 v${r * .45}`, fill: 'none', stroke: '#2a2226', 'stroke-width': r * .16 }, g);
    el('rect', { x: m[0] - r * .55, y: m[1], width: r * 1.1, height: r * .9, rx: r * .15, fill: '#4a4044', stroke: '#1a1416', 'stroke-width': 1 }, g);
    el('circle', { cx: m[0], cy: m[1] + r * .4, r: r * .12, fill: '#1a1416' }, g);
  }

  // Zelfgemaakt vuur (assets/zelfgemaakt/vuur.js). De onderkant loopt van punt a naar punt b (volgt dus het schuine
  // bovenvlak van de haard in perspectief); de vlammen staan recht omhoog, tall × zo hoog als de breedte zou geven.
  // Elke vlam beweegt los: ze rekken en buigen om hun voet heen, elk in een eigen tempo (zie .tongue in style.css).
  function fire(parent, a, b, tall = 1) {
    const A = window.ART && ART.vuur; if (!A) return;
    const [, , vw, vh] = A.viewBox.split(' ').map(Number), dx = b[0] - a[0], dy = b[1] - a[1], k = Math.hypot(dx, dy) / vw * tall;
    const g = el('g', { class: 'fire', transform: `matrix(${dx / vw} ${dy / vw} 0 ${k} ${a[0]} ${a[1] - vh * .97 * k})` }, parent);
    g.innerHTML = A.markup;
    g.querySelectorAll('path').forEach((p, i) => {
      p.setAttribute('vector-effect', 'non-scaling-stroke'); p.style.strokeWidth = '1px';   // lijn blijft even dik, hoe klein het vuur ook is
      if (A.bed.includes(i + 1)) { p.classList.add('fire-bed'); return; }
      p.classList.add('tongue');
      p.style.setProperty('--d', (.5 + (i * 37 % 10) / 22).toFixed(2) + 's');     // tempo per vlam
      p.style.setProperty('--dl', (-(i * 53 % 10) / 10).toFixed(2) + 's');        // en niet allemaal tegelijk
    });
  }

  // De winkelier in de straat: van opzij-voren getekend (driekwart), met gebogen lijnen, kijkend naar de straat.
  // Voeten op (x, y), h = lengte in beeld. arm-r beweegt (hameren, poetsen, ...: zie .street-keeper in style.css).
  const LOOKS = {
    smith:   { tunic: '#5c4030', apron: '#33241a', hair: '#2a1a12', beard: '#2a1a12', skin: '#c9905e', bald: false,
      // voor hem: een aambeeld op een houtblok (bovenkant op heuphoogte), en in zijn linkerhand het zwaard waar hij op slaat
      // rechterarm met hamer, getekend op het moment van de klap (hamerkop op het zwaard); hij zwaait om de schouder (.swing in style.css)
      armR: ({ limb, hand, L }) => `<g transform="translate(21 -131)"><g class="swing">
        <path d="M22 26 L46 33" stroke="#1e140f" stroke-width="6" stroke-linecap="round"/><path d="M22 26 L46 33" stroke="#7a5230" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M41 25 L52 27 L50 41 L39 39 Z" fill="#4a4248" ${L}/>
        ${limb('M0 0 Q14 6 19 18', '#5c4030', 11)}${limb('M19 18 Q23 25 28 27', '#c9905e', 7)}${hand(29, 28)}</g></g>`,
      front: ({ limb, hand, L }) => `
        <ellipse cx="66" cy="1" rx="24" ry="5" fill="rgba(20,10,8,.35)"/>
        <path d="M48 0 Q46 -24 49 -46 Q64 -51 80 -46 Q83 -24 81 0 Q64 4 48 0 Z" fill="#6b4526" ${L}/>
        <ellipse cx="64.5" cy="-46" rx="15.5" ry="4.5" fill="#8a5a34" ${L}/><ellipse cx="64.5" cy="-46" rx="8" ry="2.2" fill="none" stroke="rgba(30,15,8,.4)" stroke-width="1"/>
        <path d="M53 -22 Q55 -12 53 -3 M70 -40 Q72 -26 70 -12" fill="none" stroke="rgba(30,15,8,.35)" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M50 -47 Q50 -54 55 -55 Q59 -62 57 -70 Q47 -71 43 -76 L42 -90 Q64 -94 84 -90 Q96 -90 104 -85 Q94 -80 84 -77 Q74 -71 72 -70 Q70 -62 74 -55 Q79 -54 79 -47 Q64 -43 50 -47 Z" fill="#4a444e" ${L}/>
        <path d="M42 -90 Q64 -94 84 -90 Q96 -90 104 -85 Q96 -86 84 -85 Q64 -88 43 -85 Z" fill="#7a747e" ${L}/>
        <path d="M50 -80 Q64 -82 80 -80" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M30 -92 L78 -89" stroke="#1e140f" stroke-width="6.4" stroke-linecap="round"/><path d="M30 -92 L62 -90" stroke="#cfcac0" stroke-width="3.8" stroke-linecap="round"/>
        <path d="M58 -90.3 L78 -89" stroke="#f08a3a" stroke-width="3.8" stroke-linecap="round"/><path d="M68 -89.7 L78 -89" stroke="#ffd27a" stroke-width="3" stroke-linecap="round"/>
        <circle cx="72" cy="-89" r="13" fill="url(#tGlow)" class="forge"/>
        <path d="M31 -98 L30 -86" stroke="#1e140f" stroke-width="5" stroke-linecap="round"/><path d="M31 -98 L30 -86" stroke="#d49a48" stroke-width="2.6" stroke-linecap="round"/>
        ${limb('M-17 -130 Q-10 -112 4 -102', '#5c4030', 11)}${limb('M4 -102 Q14 -95 24 -93', '#c9905e', 7)}${hand(25, -93)}`,
      tool: `<path d="M41 -119 L52 -150" stroke="#1e140f" stroke-width="6" stroke-linecap="round"/><path d="M41 -119 L52 -150" stroke="#7a5230" stroke-width="3.4" stroke-linecap="round"/><path d="M44 -156 L60 -150 L57 -141 L41 -147 Z" fill="#4a4248" stroke="#1e140f" stroke-width="1.4" stroke-linejoin="round"/>` },
    armorer: { tunic: '#4f5a3a', apron: '#7a5230', hair: '#5c4030', beard: '', skin: '#d8a47a',
      tool: `<path d="M32 -124 Q33 -142 45 -142 Q57 -142 57 -124 L60 -121 L30 -121 Z" fill="#c9934a" stroke="#1e140f" stroke-width="1.4" stroke-linejoin="round"/><path d="M45 -142 Q47 -150 54 -150" fill="none" stroke="#8e1f1a" stroke-width="3" stroke-linecap="round"/>` },
    bowyer:  { tunic: '#74305a', apron: '#9a7a52', hair: '#9a8f80', beard: '#9a8f80', skin: '#d8a47a', bald: true,
      tool: `<path d="M44 -84 Q64 -124 44 -166" fill="none" stroke="#1e140f" stroke-width="5" stroke-linecap="round"/><path d="M44 -84 Q64 -124 44 -166" fill="none" stroke="#8a5a32" stroke-width="2.8" stroke-linecap="round"/><path d="M44 -84 L44 -166" stroke="#ece3cf" stroke-width=".9"/>` },
    stable:  { tunic: '#5f6d45', apron: '', hair: '#3a271c', beard: '', skin: '#c9905e',
      tool: `<path d="M43 -4 L42 -168" stroke="#1e140f" stroke-width="5" stroke-linecap="round"/><path d="M43 -4 L42 -168" stroke="#7a5230" stroke-width="2.8" stroke-linecap="round"/><path d="M34 -182 Q35 -168 42 -168 Q49 -168 50 -182 M42 -168 L42 -184" fill="none" stroke="#5c5a62" stroke-width="2.2" stroke-linecap="round"/>` }
  };
  function person(parent, [x, y], h, id, side) {
    const o = LOOKS[id], k = h / 176, f = side < 0 ? 1 : -1;   // links kijkt hij naar rechts (de straat in), rechts andersom
    const L = 'stroke="#1e140f" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
    const limb = (d, col, w) => `<path d="${d}" fill="none" stroke="#1e140f" stroke-width="${w + 2.6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
    const hand = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="4.6" fill="${o.skin}" ${L}/>`;
    const p = el('g', { class: 'street-keeper k-' + id, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(k * f).toFixed(3)} ${k.toFixed(3)})` }, parent);
    p.innerHTML = `
      <ellipse cx="3" cy="1" rx="27" ry="5" fill="rgba(20,10,8,.35)"/>
      <path d="M-11 -62 Q-15 -36 -10 -8 L-3 -8 Q-1 -36 -3 -62 Z M4 -62 Q6 -38 6 -8 L13 -8 Q16 -34 12 -62 Z" fill="${o.skin}" ${L}/>
      <path d="M-13 -9 Q-16 0 -8 1 L1 1 Q2 -6 -3 -9 Z M5 -9 Q3 0 10 1 L20 1 Q20 -6 13 -9 Z" fill="#6b4526" ${L}/>
      ${o.front ? '' : `<g class="arm-l">${limb('M-20 -131 Q-32 -120 -29 -106', o.tunic, 11)}${limb('M-29 -106 Q-27 -96 -18 -93', o.skin, 7)}${hand(-17, -93)}</g>`}
      <path d="M-23 -134 Q-29 -112 -20 -97 Q-28 -78 -25 -60 Q-17 -54 -9 -59 Q-1 -53 7 -59 Q16 -53 25 -60 Q28 -80 20 -97 Q28 -112 23 -134 Q12 -146 0 -143 Q-12 -146 -23 -134 Z" fill="${o.tunic}" ${L}/>
      <path d="M5 -143 Q15 -145 23 -134 Q28 -112 20 -97 Q28 -80 25 -60 Q16 -53 9 -58 Q15 -100 5 -143 Z" fill="rgba(20,10,8,.24)"/>
      <path d="M-12 -90 Q-15 -76 -12 -63 M1 -90 Q3 -76 0 -61" fill="none" stroke="rgba(20,10,8,.3)" stroke-width="1.4" stroke-linecap="round"/>
      ${o.apron ? `<path d="M-12 -129 Q0 -124 13 -129 L17 -97 Q20 -80 16 -66 Q0 -61 -16 -66 Q-20 -80 -17 -97 Z" fill="${o.apron}" ${L}/>` : ''}
      <path d="M-20 -100 Q0 -93 20 -100 L20 -94 Q0 -87 -20 -94 Z" fill="#3b2a1e"/>
      <path d="M-6 -147 L-5 -137 Q1 -132 8 -137 L8 -147 Z" fill="${o.skin}" ${L}/>
      <path d="M-11 -160 Q-13 -175 2 -175 Q16 -175 16 -160 Q17 -150 10 -145 Q2 -140 -5 -145 Q-11 -150 -11 -160 Z" fill="${o.skin}" ${L}/>
      ${o.beard ? `<path d="M-7 -153 Q-7 -139 4 -138 Q14 -139 16 -154 Q11 -147 5 -148 Q-2 -148 -7 -153 Z" fill="${o.beard}"/>` : ''}
      <path d="${o.bald ? 'M-12 -156 Q-15 -168 -8 -172 Q-6 -164 -8 -157 Q-9 -153 -11 -152 Z' : 'M-12 -157 Q-16 -179 3 -178 Q18 -178 17 -162 Q10 -170 2 -169 Q-6 -168 -8 -158 Q-9 -153 -11 -152 Z'}" fill="${o.hair}" ${L}/>
      <ellipse cx="-8" cy="-158" rx="2.2" ry="3.4" fill="${o.skin}" stroke="#1e140f" stroke-width="1"/>
      <circle cx="4" cy="-160" r="1.5" fill="#2a1810"/><circle cx="11.5" cy="-160" r="1.5" fill="#2a1810"/>
      <path d="M1 -165 Q4 -167 7 -165 M9 -165 Q12 -167 15 -164" fill="none" stroke="${o.hair}" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M8 -159 Q12 -155 8 -153" fill="none" stroke="#7a4426" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M4 -149 Q8 -147 11 -149" fill="none" stroke="#7a4426" stroke-width="1.3" stroke-linecap="round"/>
      ${o.front ? o.front({ limb, hand, L }) : ''}
      ${o.armR ? o.armR({ limb, hand, L }) : `<g class="arm-r">${o.tool}${limb('M21 -131 Q33 -122 32 -109', o.tunic, 11)}${limb('M32 -109 Q38 -111 42 -121', o.skin, 7)}${hand(42, -122)}</g>`}`;
    return p;
  }

  // Wat je in een open winkel ziet. Alles staat in de ruimte: c = binnen (afgesneden op de opening), g = ervoor.
  const STONE = ['#8f7a5e', '#b39c78', '#6e5c46'], WOOD = ['#6b4526', '#8a5a34', '#4e321c'], IRON = ['#3e3840', '#5a525c', '#2a2630'];
  const contents = {
    bowyer({ c, R, box, s, D, keeper, side }) {
      // bogen aan de achterwand en de zijwand, pijlkokers op de toonbank
      for (let i = 0; i < 3; i++) {
        const [x, y] = R(.14 + i * .2, .62, D), r = 17 * s;
        el('path', { d: `M${x} ${y - r} Q${x + r * .7 * side} ${y} ${x} ${y + r}`, fill: 'none', stroke: i % 2 ? '#2a1a12' : '#8a5a32', 'stroke-width': 2.4 * s }, c);
        el('path', { d: `M${x} ${y - r} L${x} ${y + r}`, stroke: '#ece3cf', 'stroke-width': .8 }, c);
      }
      for (let i = 0; i < 3; i++) { const a = R(1, .3, D * (.2 + i * .28)), b = R(1, .86, D * (.2 + i * .28)); el('path', { d: `M${a} Q${a[0] + 9 * s * side} ${(a[1] + b[1]) / 2} ${b}`, fill: 'none', stroke: i % 2 ? '#8a5a32' : '#2a1a12', 'stroke-width': 2.2 * s }, c); }
      keeper(.5, 46);
      box(.04, .8, 0, .22, 6, 34, WOOD);
      for (let i = 0; i < 2; i++) {   // pijlkokers op de toonbank
        const [x, y] = R(.2 + i * .22, .22, 20), w = 7 * s, h = 20 * s;
        el('rect', { x: x - w / 2, y: y - h, width: w, height: h, rx: w * .3, fill: '#5a3a26', stroke: '#2e1f19', 'stroke-width': 1 }, c);
        for (let k = -1; k <= 1; k++) el('line', { x1: x + k * w * .25, y1: y - h, x2: x + k * w * .4, y2: y - h - 7 * s, stroke: '#8e1f1a', 'stroke-width': 1.4 * s }, c);
      }
    },
    stable({ g, c, R, box, face, s, D, keeper, side, hgt }) {
      // Twee boxen met een schot ertussen; over de lage hekken kijken twee paarden de straat in. Hooi achterin, een emmer voorin.
      const d = -side, k = hgt * .0030 * .97;   // d: de straat op; k: schaal. Een man is hgt × .68 hoog; een paardenhoofd (±80 eenheden) ongeveer een derde daarvan
      // Paardenhoofd met hals van opzij (kop naar de straat): lange kop die smaller wordt naar de neus, ronde kaak, twee
      // oren, manen langs de hals en een lok tussen de oren, halster met een bronzen ring. Het hek ervoor dekt de hals af.
      const horse = (u, dep, col, mane, o = {}) => {
        const [x, y] = R(u, .46, dep), h = el('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(k * d).toFixed(4)} ${k.toFixed(4)}) translate(0 -40)` }, c);
        const L = 'stroke="#1e140f" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"', strap = o.strap || '#8e1f1a';
        const band = p => `<path d="${p}" fill="none" stroke="#1e140f" stroke-width="4.6" stroke-linecap="round"/><path d="${p}" fill="none" stroke="${strap}" stroke-width="2.6" stroke-linecap="round"/>`;
        h.innerHTML = `
          <path d="M-12 -26 L-10 -50 Q-3 -42 -1 -31 Z" fill="${col}" ${L}/>
          <path d="M-42 170 L-42 76 Q-36 14 -14 -20 Q-6 -34 4 -34 Q14 -34 22 -24 L52 2 Q60 9 60 16 Q60 26 52 26 Q47 26 45 22 Q38 19 30 20 Q16 22 6 16 Q-4 10 -3 0 Q0 34 16 68 L20 170 Z" fill="${col}" ${L}/>
          <path d="M30 20 Q16 22 6 16 Q-4 10 -3 0 Q0 34 16 68 L20 170 L0 170 L-2 62 Q-8 30 -5 12 Q4 24 30 20 Z" fill="rgba(20,10,8,.24)"/>
          <path d="M-1 -2 Q5 -13 16 -9 Q23 -3 20 10" fill="none" stroke="rgba(20,10,8,.32)" stroke-width="1.6" stroke-linecap="round"/>
          ${o.blaze ? `<path d="M10 -31 Q19 -28 26 -20 L53 5 Q57 10 57 15 Q53 15 50 10 L24 -14 Q18 -21 12 -26 Z" fill="#efe6d4"/>` : ''}
          <path d="M-2 -31 L2 -55 Q10 -45 8 -32 Z" fill="${col}" ${L}/>
          <path d="M3 -50 Q6 -43 5 -35" fill="none" stroke="rgba(20,10,8,.4)" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M-16 -18 Q-31 8 -43 74 L-43 170 L-36 170 L-30 44 Q-23 46 -21 30 Q-17 34 -17 18 Q-13 20 -12 4 Q-8 4 -8 -10 Q-4 -16 -1 -28 Q-9 -27 -16 -18 Z" fill="${mane}" ${L}/>
          <path d="M2 -33 Q13 -31 15 -21 Q9 -26 5 -24 Q4 -29 2 -33 Z" fill="${mane}" ${L}/>
          <path d="M12 -19 Q16 -23 21 -19 Q16 -16 12 -19 Z" fill="#140c08" stroke="#140c08" stroke-width="1"/>
          <circle cx="18" cy="-19.6" r=".9" fill="#f5ead6"/>
          <path d="M53 10 Q57 8 57 13" fill="none" stroke="#140c08" stroke-width="2" stroke-linecap="round"/>
          <path d="M47 23 Q52 22 56 23" fill="none" stroke="#140c08" stroke-width="1.4" stroke-linecap="round"/>
          ${band('M4 -32 Q8 -12 24 5')}${band('M39 -10 Q42 5 37 20')}${band('M24 5 Q31 3 40 5')}<circle cx="24" cy="5" r="2.4" fill="#d49a48" stroke="#1e140f" stroke-width="1"/>`;
      };
      { const [x, y] = R(.2, 0, D - 12), w = hgt * .2; el('path', { d: `M${x - w} ${y} q${w * .2} ${-w * .9} ${w} ${-w * .9} q${w * .8} 0 ${w} ${w * .9} Z`, fill: '#d9b860', stroke: '#8a6a2e', 'stroke-width': 1 }, c); }   // hooiberg achterin
      box(.52, .56, 0, .62, 16, D, ['#5e4028', '#7a5636', '#6b4a2c']);   // schot tussen de boxen
      horse(.8, 30, '#a8a196', '#4a4440', { strap: '#d49a48' });
      box(.56, 1, 0, .34, 16, 21, WOOD);   // hek van de verre box
      horse(.38, 30, '#8a5a3a', '#3a271c', { blaze: true });
      box(0, .52, 0, .34, 16, 21, WOOD);   // hek van de voorste box
      for (const [u0, u1] of [[0, .52], [.56, 1]]) for (let i = 1; i < 5; i++) { const u = lerp(u0, u1, i / 5), a = R(u, 0, 16), b = R(u, .34, 16); el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#3a2416', 'stroke-width': 1 }, c); }
      { const [x, y] = R(.1, 0, 6), w = hgt * .05; el('path', { d: `M${x - w} ${y - w * 1.5} L${x - w * .8} ${y} L${x + w * .8} ${y} L${x + w} ${y - w * 1.5} Z`, fill: '#7a5230', stroke: '#2e1f19', 'stroke-width': 1 }, c); el('path', { d: `M${x - w} ${y - w * 1.5} Q${x} ${y - w * 3} ${x + w} ${y - w * 1.5}`, fill: 'none', stroke: '#3b3034', 'stroke-width': 1.2 }, c); }   // emmer
      keeper(.06, -30, { outside: true });
    },
    armorer({ c, R, box, s, D, keeper }) {
      // schilden aan de achterwand, een harnas op een standaard, helmen op de toonbank
      for (let i = 0; i < 2; i++) {
        const [x, y] = R(.16 + i * .26, .66, D), r = 15 * s;
        el('ellipse', { cx: x, cy: y, rx: r * .72, ry: r, fill: i ? '#8e1f1a' : '#9a7a3a', stroke: '#2e1f19', 'stroke-width': 1, transform: `rotate(${i ? 5 : -4} ${x} ${y})` }, c);
        el('circle', { cx: x, cy: y, r: r * .22, fill: '#d49a48' }, c);
      }
      for (let i = 0; i < 2; i++) { const [x, y] = R(1, .64, D * (.3 + i * .38)), r = 13 * s; el('ellipse', { cx: x, cy: y, rx: r * .4, ry: r, fill: i ? '#9a7a3a' : '#5f6d45', stroke: '#2e1f19', 'stroke-width': 1 }, c); }
      { const [x, y] = R(.8, .34, 62), w = 17 * s, h = 24 * s, [, fy] = R(.8, 0, 62);   // harnas op een standaard
        el('line', { x1: x, y1: y, x2: x + 1, y2: fy, stroke: '#3b2a1e', 'stroke-width': 2.4 * s }, c);
        el('path', { d: `M${x - w / 2} ${y - h / 2} Q${x} ${y - h * .72} ${x + w / 2} ${y - h / 2} Q${x + w * .56} ${y} ${x + w * .4} ${y + h / 2} Q${x} ${y + h * .58} ${x - w * .4} ${y + h / 2} Q${x - w * .56} ${y} ${x - w / 2} ${y - h / 2} Z`, fill: '#8f8a80', stroke: '#2e1f19', 'stroke-width': 1 }, c);
        for (let k = 1; k < 4; k++) el('path', { d: `M${x - w * .47} ${y - h / 2 + k * h / 4} q${w * .47} ${3 * s} ${w * .94} 0`, fill: 'none', stroke: '#5c5a62', 'stroke-width': 1.2 }, c); }
      keeper(.42, 46);
      box(.03, .7, 0, .22, 6, 34, STONE);
      for (let i = 0; i < 2; i++) { const [x, y] = R(.14 + i * .2, .22, 20), r = 8 * s; el('path', { d: `M${x - r} ${y} Q${x - r} ${y - r * 1.5} ${x} ${y - r * 1.5} Q${x + r} ${y - r * 1.5} ${x + r} ${y} Z`, fill: i ? '#8f8a80' : '#c9934a', stroke: '#2e1f19', 'stroke-width': 1 }, c); }
    },
    smith({ c, R, box, face, s, D, hgt, keeper, side }) {
      const SW = 310;   // zoveel muur-eenheden diep is even lang als de hele opening hoog (de zijwand staat recht voor je)
      // Wapens aan de zijwand: dezelfde pictogrammen als in de winkel (SHOPART.ICONS), rechtop aan een rek.
      const hang = (key, w, vTop, dv, rot) => {
        const dw = dv * SW, O = R(1, vTop, w - dw / 2), X = R(1, vTop, w + dw / 2), Y = R(1, vTop - dv, w - dw / 2);
        const m = el('g', { transform: `matrix(${(X[0] - O[0]) / 40} ${(X[1] - O[1]) / 40} ${(Y[0] - O[0]) / 40} ${(Y[1] - O[1]) / 40} ${O[0]} ${O[1]})` }, c);
        m.innerHTML = `<g transform="rotate(${rot} 20 20)">${(typeof SHOPART !== 'undefined' && SHOPART.ICONS[key]) || ''}</g>`;
      };
      { const a = R(1, .9, 4), b = R(1, .9, 60); el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#1e140f', 'stroke-width': 4.4 * s }, c); el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#6b4526', 'stroke-width': 2.6 * s }, c); }   // rek
      [['gladius', 135], ['falx', 150], ['spatha', 180]].forEach(([k, rot], i) => hang(k, 19 + i * 19, .9, .3, rot));
      // oven achterin tegen de zijwand: gemetseld, met een kap tot het plafond. De mond zit in de kant die naar je toe staat.
      const U = .9, F = (d, v) => R(U, v, d), d0 = 64, d1 = D - 3, TOPV = .7;
      box(U, 1, TOPV, 1, d0 + 8, d1 - 8, ['#33271f', '#33271f', '#54443a']);   // kap
      box(U, 1, 0, TOPV, d0, d1, [STONE[2], STONE[1], '#9a8466']);
      for (const v of [.14, .28, .42, .56]) { const a = F(d0, v), b = F(d1, v); el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: 'rgba(30,15,8,.3)', 'stroke-width': .9 }, c); }
      for (const [v, k] of [[.07, .3], [.07, .7], [.21, .5], [.21, .9], [.35, .7], [.49, .85], [.63, .3], [.63, .7]]) { const a = F(lerp(d0, d1, k), v - .07), b = F(lerp(d0, d1, k), v + .07); el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: 'rgba(30,15,8,.25)', 'stroke-width': .9 }, c); }
      const m0 = lerp(d0, d1, .1), m1 = lerp(d0, d1, .62), mm = (m0 + m1) / 2, B = .27, [mx, my] = F(mm, B + .14);   // de mond: op heuphoogte, aan de kant van de straat
      el('ellipse', { cx: mx, cy: my, rx: hgt * .34, ry: hgt * .3, fill: 'url(#tForge)', class: 'forge', opacity: .8 }, c);
      el('path', { d: `M${F(m0 - 3, B)} L${F(m0 - 3, B + .2)} Q${F(mm, B + .38)} ${F(m1 + 3, B + .2)} L${F(m1 + 3, B)} Z`, fill: '#2a100a', stroke: '#1e140f', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, c);
      el('path', { d: `M${F(m0, B)} L${F(m0, B + .18)} Q${F(mm, B + .33)} ${F(m1, B + .18)} L${F(m1, B)} Z`, fill: 'url(#tLit)' }, c);
      for (const [k, hk] of [[.25, .8], [.5, 1.2], [.75, .9]]) {   // eigen vlammetjes in de ovenmond
        const [x, y] = F(lerp(m0, m1, k), B), w = hgt * .022, h = hgt * .085 * hk;
        el('path', { d: `M${x - w} ${y} Q${x - w * 1.5} ${y - h * .5} ${x} ${y - h} Q${x + w * 1.5} ${y - h * .5} ${x + w} ${y} Z`, fill: hk > 1 ? '#ffe0a0' : '#f08a3a', class: 'flame' }, c);
      }
      { const a = R(.3, 0, 34), b = R(U, 0, d0), e = R(U, 0, d1), f = R(.3, 0, d1); el('path', { d: `M${a} L${b} L${e} L${f} Z`, fill: '#f08a3a', opacity: .16 }, c); }   // gloed op de vloer
      // een zwaard dat in het vuur ligt op te warmen: de kling in de mond, het gevest steekt naar je toe
      { const a = F(mm, B + .03), b = R(U - .15, B, mm - 4), h = R(U - .21, B - .01, mm - 6);
        el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#1e140f', 'stroke-width': 4.6 * s }, c); el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#e08a4a', 'stroke-width': 2.6 * s }, c);
        el('line', { x1: b[0], y1: b[1], x2: h[0], y2: h[1], stroke: '#1e140f', 'stroke-width': 5.4 * s, 'stroke-linecap': 'round' }, c); el('line', { x1: b[0], y1: b[1], x2: h[0], y2: h[1], stroke: '#6b4526', 'stroke-width': 3.2 * s, 'stroke-linecap': 'round' }, c); }
      // werkbank langs de zijwand onder het wapenrek, met gereedschap
      box(.87, 1, 0, .24, 4, 58, WOOD);
      { const [x, y] = R(.93, .24, 22); el('path', { d: `M${x - 9 * s} ${y - 1} l${16 * s} ${-3 * s}`, stroke: '#6b4526', 'stroke-width': 2.4 * s, 'stroke-linecap': 'round' }, c); el('rect', { x: x + 5 * s, y: y - 8 * s, width: 5 * s, height: 9 * s, rx: s, fill: '#4a444e', stroke: '#1e140f', 'stroke-width': .8 }, c); }
      { const [x, y] = R(.93, .24, 42); el('path', { d: `M${x - 12 * s} ${y - 1} L${x + 12 * s} ${y - 2}`, stroke: '#cfcac0', 'stroke-width': 2.6 * s, 'stroke-linecap': 'round' }, c); }
      keeper(.36, 30);   // de smid, met zijn aambeeld voor zich
    }
  };

  // De arena aan het eind van de straat: daar ga je heen voor het volgende gevecht.
  function arenaSpot(svg) {
    const g = el('g', { class: 'hot arena-hot', tabindex: 0, role: 'button', 'data-id': 'arena' }, svg);
    const mid = (pt(-1, END, 0)[0] + pt(1, END, 0)[0]) / 2, a = el('g', { transform: `translate(${(mid - 480).toFixed(1)} ${VP.y - 255})` }, g);   // de arena staat in het gat aan het eind van de straat
    el('rect', { class: 'hl', x: 312, y: 88, width: 336, height: 220, rx: 10 }, a);
    const due = !fightOpen();   // 5 gevechten gehad: nu moet het toernooi
    arena(a, due && !S.finished);   // toernooi: het velarium is uitgerold
    g.classList.toggle('due', due);   // toernooi: de arena gloeit rood (zie style.css)
    const sub = due ? `Tournament ${toRoman(S.stage + 1)}` : fightLabel();
    g.setAttribute('aria-label', `To the arena: ${sub}`);
    el('title', {}, g).textContent = sub;
  }
  // Het eerstvolgende gewone gevecht (of de herkansing).
  function fightLabel() {
    const retry = S.over === 'lost' && S.mode === 'fight';
    return `Fight ${toRoman(fightNumber())}${retry ? ' (retry)' : S.finished ? ' (rematch)' : ''}`;
  }
  // Voortgang in dit blok: één bolletje per gewonnen gevecht.
  function pips() {
    const n = stageOf().fights.length;
    return `<span class="pips">${Array.from({ length: n }, (_, i) => `<i class="${S.finished || i < S.inStage ? 'on' : ''}"></i>`).join('')}</span>`;
  }

  /* ---------- De keuze in de arena ---------- */
  function openPick() {
    const box = $('choices'); box.innerHTML = '';
    const st = stageOf(), n = st.fights.length;
    // Gewoon gevecht
    if (fightOpen()) {
      const f = st.fights[fightIdx()], fine = Math.round(f.reward * MONEY.lossShare);
      box.appendChild(card({
        title: fightLabel(),
        mode: goalInfo(roundCfg(f, 0)),
        lines: [listSummary(f.foes) + (f.hatches ? ' · animals from the hatches' : ''), `${f.reward} denarii ${pips()}`],
        cls: f.kind === 'boss' ? 'boss' : '', go: () => go('fight')
      }));
    } else {
      box.appendChild(card({
        title: `Fight ${toRoman(fightNumber() + 1)}`,
        lines: [pips()],
        locked: true
      }));
    }
    // Toernooi
    if (S.finished) {
      box.appendChild(card({ title: 'Tournament', lines: [], locked: true }));
    } else {
      const t = st.tourney, boss = roundsOf(t).at(-1);
      const retry = S.over === 'lost' && S.mode === 'tournament', early = S.inStage < n, left = n - S.inStage;
      box.appendChild(card({   // op slot tot je alle gevechten van dit blok gewonnen hebt
        title: `Tournament ${toRoman(S.stage + 1)}${retry ? ' (retry)' : ''}`,
        mode: { title: `${toRoman(t.rounds.length)} rounds to the death`, sub: t.rounds.map((r, i) => `${toRoman(i + 1)}: ${goalInfo(roundCfg(t, i)).title}`).join(' · ') },
        lines: early ? [`Opens after ${left} more ${left === 1 ? 'fight' : 'fights'} ${pips()}`] : [`Final: ${listSummary(boss)}`, `${t.reward} denarii`],
        cls: 'deadly', locked: early, go: early ? null : () => go('tournament')
      }));
    }
    $('pick').hidden = false; arenaView(true);   // de keuze hangt boven de lege arena, niet boven de straat
    const first = box.querySelector('button:not(:disabled)'); if (first) first.focus();
  }
  // mode = { title, sub }: wat voor gevecht het is (goud), met één zin hoe je wint.
  function card({ title, lines, cls = '', locked = false, go, mode = null }) {
    const b = document.createElement('button');
    b.className = `choice ${cls}${locked ? ' locked' : ''}`; b.disabled = locked;
    b.innerHTML = `<b>${title}</b>${mode ? `<em class="mode">${mode.title}</em>${mode.sub ? `<span class="mode-sub">${mode.sub}</span>` : ''}` : ''}${lines.map(l => `<span>${l}</span>`).join('')}`;
    if (go) b.onclick = go;
    return b;
  }
  $('pickBack').onclick = () => { $('pick').hidden = true; arenaView(false); };
  function go(mode) {
    $('pick').hidden = true; $('town').hidden = true; $('shop').hidden = true; arenaView(false);
    SFX.mood('calm'); SFX.town(null); cat.reset(); chooseArena(mode);
  }

  /* ---------- De kat ----------
     Zit op straat. Klik: hij rolt op zijn rug en spint. Een tijdje na de laatste aai komt hij weer overeind (en miauwt soms). */
  const cat = (() => {
    const CAT = { x: 610, y: 470, s: 1.15, purr: 6 };   // plek (rechts op straat) en hoe lang hij blijft liggen na een aai
    let g = null, back = false, timer = 0;
    function draw(svg) {
      g = el('g', { class: 'cat', tabindex: 0, role: 'button', 'aria-label': 'Pet the cat' }, svg);
      el('title', {}, g).textContent = 'Pet the cat';
      pose(); g.addEventListener('click', pet);
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pet(); } });
    }
    // Rode cyperse kat, getekend rond zijn voeten (0,0) en dan verplaatst en geschaald naar zijn plek.
    function pose() {
      [...g.querySelectorAll(':scope > :not(title)')].forEach(n => n.remove());
      const fur = '#c4733a', dark = '#7e3f1c', light = '#f2dfc2', pink = '#e39a92', eye = '#cfd650',
            line = { stroke: '#3a1f12', 'stroke-width': 1.1, 'stroke-linejoin': 'round' },
            c = el('g', { transform: `translate(${CAT.x} ${CAT.y}) scale(${CAT.s})` }, g),
            stripe = (d, w = 1.8) => el('path', { d, fill: 'none', stroke: dark, 'stroke-width': w, 'stroke-linecap': 'round' }, c),
            whiskers = (x, y, dir) => { for (const dy of [-2, 0, 2.2]) el('path', { d: `M${x} ${y} q${dir * 6} ${dy - 1} ${dir * 12} ${dy * 1.6}`, fill: 'none', stroke: '#fff6e6', 'stroke-width': .55, opacity: .85 }, c); };
      el('ellipse', { cx: 3, cy: 1.5, rx: back ? 34 : 26, ry: 5.5, fill: 'rgba(30,15,8,.32)' }, c);   // schaduw
      if (!back) {   // zittend, driekwart naar links
        // staart om de pootjes heen, het puntje zwiept
        el('path', { d: 'M15 -3 C30 -2 30 6 14 5 C4 4.5 -6 4 -12 2', fill: 'none', stroke: fur, 'stroke-width': 5.5, 'stroke-linecap': 'round' }, c);
        stripe('M22 3 l1 -4 M17 5 l0 -4.5 M10 4.6 l0 -4', 1.5);
        el('path', { d: 'M-12 2 q-5 -1 -7 -5', fill: 'none', stroke: dark, 'stroke-width': 5, 'stroke-linecap': 'round', class: 'cat-tail' }, c);
        // lijf: peervorm, achterpoot als bolling
        el('path', { d: 'M-8 -1 C-13 -14 -10 -29 1 -32 C13 -35 23 -22 21 -6 C20 0 12 2 3 1.5 C-2 1.3 -6 .5 -8 -1 Z', fill: fur, ...line }, c);
        el('path', { d: 'M6 -1 C4 -10 9 -16 15 -15 C21 -13 22 -5 18 0', fill: 'none', stroke: dark, 'stroke-width': 1, opacity: .6 }, c);
        stripe('M8 -29 q5 3 5 9 M14 -27 q4 4 4 10 M18 -19 q2 3 1 7');
        el('ellipse', { cx: -5, cy: -15, rx: 6.5, ry: 10, fill: light }, c);   // witte bef
        // voorpootjes met witte sokjes
        for (const x of [-9, -2]) { el('path', { d: `M${x} -15 L${x - .5} -1`, stroke: fur, 'stroke-width': 5, 'stroke-linecap': 'round' }, c); el('ellipse', { cx: x - .5, cy: -.6, rx: 3.4, ry: 2, fill: light, ...line, 'stroke-width': .7 }, c); }
        // kop
        el('path', { d: 'M-17 -44 L-15.5 -56 L-8 -48 Z M-4 -48.5 L2 -57 L4 -45 Z', fill: fur, ...line }, c);
        el('path', { d: 'M-15.3 -46 L-14.6 -53 L-10 -48.5 Z M-2.6 -48 L1.4 -53.5 L2.6 -46.5 Z', fill: pink }, c);
        el('path', { d: 'M-18 -40 C-18 -49 -11 -51 -6.5 -51 C-1 -51 5 -48 5 -40 C5 -34 0 -30.5 -6.5 -30.5 C-13 -30.5 -18 -34 -18 -40 Z', fill: fur, ...line }, c);
        stripe('M-9.5 -50 l.8 4 M-6.5 -50.5 l0 4.5 M-3.5 -50 l-.8 4', 1.3);
        stripe('M-18 -39 l3 .6 M4.8 -39 l-3 .6', 1.2);
        el('ellipse', { cx: -6.5, cy: -34.8, rx: 6, ry: 4, fill: light }, c);   // snoet
        const eyes = el('g', { class: 'cat-eyes' }, c);
        for (const x of [-11, -2]) { el('ellipse', { cx: x, cy: -41.5, rx: 2.5, ry: 2.8, fill: eye, stroke: '#3a1f12', 'stroke-width': .6 }, eyes); el('ellipse', { cx: x, cy: -41.5, rx: .75, ry: 2.2, fill: '#1a0f0a' }, eyes); el('circle', { cx: x + .8, cy: -42.6, r: .55, fill: '#fff' }, eyes); }
        el('path', { d: 'M-8 -37.6 h3 l-1.5 1.9 Z', fill: pink, stroke: '#7a3a30', 'stroke-width': .4 }, c);
        el('path', { d: 'M-6.5 -35.7 v1.2 q-1.2 1.2 -2.4 .3 M-6.5 -34.5 q1.2 1.2 2.4 .3', fill: 'none', stroke: '#5a2e1c', 'stroke-width': .6 }, c);
        whiskers(-10, -35, -1); whiskers(-3, -35, 1);
      } else {   // op zijn rug, pootjes in de lucht, buikje bloot
        el('path', { d: 'M20 -6 C32 -4 36 4 28 7 C24 8 21 6 22 3', fill: 'none', stroke: fur, 'stroke-width': 5, 'stroke-linecap': 'round', class: 'cat-tail' }, c);
        el('path', { d: 'M24 5.6 C21 6 21 4.5 22 3', fill: 'none', stroke: dark, 'stroke-width': 5, 'stroke-linecap': 'round' }, c);
        // pootjes omhoog, met roze kussentjes
        for (const [x, dx, h] of [[-12, -3, 14], [-5, -1, 16], [8, 2, 15], [15, 4, 12]]) {
          el('path', { d: `M${x} -12 q${dx} ${-h / 2} ${dx * 1.6} ${-h}`, fill: 'none', stroke: fur, 'stroke-width': 5, 'stroke-linecap': 'round' }, c);
          el('circle', { cx: x + dx * 1.6, cy: -12 - h, r: 2.9, fill: light, ...line, 'stroke-width': .6 }, c);
          el('circle', { cx: x + dx * 1.6, cy: -12 - h - .8, r: 1, fill: pink }, c);
        }
        el('ellipse', { cx: 0, cy: -8, rx: 22, ry: 10, fill: fur, ...line }, c);
        stripe('M-12 -1 q2 -3 0 -5 M-4 1 q2 -3 0 -5 M5 1 q2 -3 0 -5 M13 -1 q2 -3 0 -5');
        el('ellipse', { cx: 1, cy: -12, rx: 15, ry: 5.8, fill: light }, c);   // buik
        // kop, ondersteboven naar links
        el('path', { d: 'M-30 -2 L-40 0 L-34 -7 Z M-31 -13 L-40 -17 L-33 -19.5 Z', fill: fur, ...line }, c);
        el('path', { d: 'M-31.5 -3 L-37.5 -1.3 L-34 -5.6 Z M-32 -13.5 L-37.6 -16.3 L-33.5 -17.8 Z', fill: pink }, c);
        el('circle', { cx: -25, cy: -9, r: 9.5, fill: fur, ...line }, c);
        stripe('M-32 -11 l3 0 M-32 -8 l3.2 0 M-32 -5 l3 0', 1.2);
        el('ellipse', { cx: -20, cy: -9, rx: 4, ry: 5.5, fill: light }, c);
        el('path', { d: 'M-26 -13.5 q-1.5 1.8 0 3.6 M-26 -7.5 q-1.5 1.8 0 3.6', fill: 'none', stroke: '#3a1f12', 'stroke-width': .9, 'stroke-linecap': 'round' }, c);   // oogjes dicht
        el('path', { d: 'M-17.6 -10.4 v3 l1.8 -1.5 Z', fill: pink }, c);
        whiskers(-19, -12, 1); whiskers(-19, -6, 1);
      }
    }
    function pet() {
      if (!back) { back = true; pose(); SFX.purr(true); }
      g.classList.remove('petted'); void g.getBBox(); g.classList.add('petted');
      clearTimeout(timer);
      timer = setTimeout(() => { back = false; if (g && g.isConnected) pose(); SFX.purr(false); if (Math.random() < .5) SFX.meow(); }, CAT.purr * 1000);
    }
    // Op straat miauwt hij af en toe: de eerste keer na een paar seconden, daarna elke 15–35 s.
    let meowT = 0;
    function listen() {
      clearTimeout(meowT);
      const next = (wait) => { meowT = setTimeout(() => { if ($('town').hidden) return; if (!back) SFX.meow(); next(15 + Math.random() * 20); }, wait * 1000); };
      next(2 + Math.random() * 3);
    }
    function reset() { clearTimeout(timer); clearTimeout(meowT); if (back) SFX.purr(false); back = false; }
    return { draw, reset, listen };
  })();

  function render() {
    const host = $('townArt'); host.innerHTML = '';
    const svg = el('svg', { viewBox: `0 0 ${VB.w} ${VB.h}`, preserveAspectRatio: fitMode(), class: 'town-svg', role: 'group', 'aria-label': 'The street to the arena' }, host);
    defs(svg); sky(svg);
    arenaSpot(svg);
    street(svg); walls(svg);
    props(svg, 'far');
    for (const id of ['armorer', 'stable', 'smith', 'bowyer']) shop(svg, id);   // achterste eerst
    props(svg, 'near');
    overhead(svg);
    el('rect', { width: VB.w, height: VB.h, fill: 'url(#tHaze)', 'pointer-events': 'none' }, svg);
    cat.draw(svg);
    el('rect', { width: VB.w, height: VB.h, fill: 'url(#tVignette)', 'pointer-events': 'none' }, svg);
    svg.querySelectorAll('.hot:not(.closed)').forEach(g => {
      const go = () => g.dataset.id === 'arena' ? openPick() : openShop(g.dataset.id);
      g.addEventListener('click', go);
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
    });
    purse();
  }
  function purse() {
    $('townMoney').textContent = S.money;
    // XP-balk boven de beurs: niveau, en hoe ver je bent naar het volgende
    const lv = levelOf(S.xp), lo = LEVELS[lv - 2] || 0, hi = LEVELS[lv - 1];
    $('townLvl').textContent = toRoman(lv); $('townXp').title = `Level ${toRoman(lv)}`;
    $('townXpText').textContent = hi ? `${S.xp} / ${hi}` : `${S.xp}`;
    $('townXpFill').style.transform = `scaleX(${hi ? (S.xp - lo) / (hi - lo) : 1})`;
  }

  /* ---------- Winkel: de toonbank ---------- */
  let current = null;
  function openShop(id) {
    current = id; $('shopScene').innerHTML = SHOPART.scene(id); renderShop(); $('shop').hidden = false; $('shopBack').focus();
    SFX.town(id);
  }
  function renderShop() {
    const def = SHOPS[current];
    $('shopEyebrow').textContent = def.nl;
    $('shopMoney').textContent = `${S.money} denarii`;
    const list = $('wares'); list.innerHTML = '';
    for (const key of def.wares) {
      if (key === 'arrows') { list.appendChild(arrowRow()); continue; }
      const isGear = !!GEAR[key], it = isGear ? GEAR[key] : WEAPONS[key], owned = S.owned.includes(key);
      const worn = isGear ? S.gear[it.slot] === key : S.melee === key || S.ranged === key, rich = S.money >= it.price;
      let info, cmp;
      if (isGear) {
        const cur = S.gear[it.slot];
        info = it.short; cmp = '';
      } else if (it.throw) {   // werpsperen: verbruik, zie JAV
        info = `${fmt(it.dmg)} damage · range ${it.range} · ${owned ? `${S.pila || 0}/${JAV.max}` : `${JAV.pack}`} javelins`; cmp = '';
      } else if (it.kind === 'bow') {
        const cd = it.cooldown * Math.max(STAT_RULES.shootMin, 1 - STAT_RULES.shoot * S.stats.agility) * me.haste;
        info = `${fmt(it.dmg)} damage · range ${it.range} · ${fmt(Math.round(cd * 100) / 100)} s`; cmp = '';
      } else {
        const now = WEAPONS[S.melee], diff = it.dmg - now.dmg;
        info = `${fmt(it.dmg)} damage · reach ${it.reach}`; cmp = diff && !worn ? `${diff > 0 ? '+' : ''}${fmt(diff)}` : '';
      }
      // kan het samen met wat je nu hebt?
      const clash = isGear && it.needsBow && !S.ranged ? 'buy a bow first' : '';
      const locked = !owned && !itemOpen(key);   // pas te koop na een later toernooi
      const li = document.createElement('li');
      li.innerHTML = `${SHOPART.icon(key)}<div><b>${it.name}</b><span>${info}${cmp ? ` <i class="eff">${cmp}</i>` : ''}</span></div>`;
      if (worn) li.classList.add('worn');
      const b = document.createElement('button'); b.className = 'btn';
      if (worn && key === 'quiver') { b.textContent = '✓'; b.disabled = true; }   // afdoen zou pijlen kosten
      else if (worn && isGear) { b.textContent = 'Take off'; b.onclick = () => { S.gear[it.slot] = null; changed(); }; }
      else if (worn) { b.textContent = '✓'; b.disabled = true; }
      else if (owned && clash) { b.textContent = 'Wear'; b.disabled = true; b.title = clash; }
      else if (owned) { b.textContent = isGear ? 'Wear' : 'Take'; b.onclick = () => equip(key); }
      else if (locked) { b.textContent = `after ${toRoman(it.after)}`; b.disabled = true; b.title = `for sale after tournament ${toRoman(it.after)}`; li.classList.add('locked'); }
      else { b.textContent = `${it.price} d`; b.disabled = !rich || !!clash; if (clash) b.title = clash; b.setAttribute('aria-label', `Buy ${it.name} for ${it.price} denarii`); b.onclick = () => buy(key); }
      li.appendChild(b);
      if (it.throw && owned) {   // aanvullen: wat je gooit is op
        const room = JAV.max - (S.pila || 0), n = Math.min(room, Math.floor(S.money / JAV.price)), r = document.createElement('button'); r.className = 'btn';
        if (!room) { r.textContent = 'Full'; r.disabled = true; }
        else { r.textContent = n ? `+${n} · ${n * JAV.price} d` : `${JAV.price} d`; r.disabled = !n; r.setAttribute('aria-label', `Buy ${n} javelins for ${n * JAV.price} denarii`); r.onclick = () => { S.money -= n * JAV.price; S.pila = (S.pila || 0) + n; SFX.hit(); changed(); }; }
        li.appendChild(r);
      }
      list.appendChild(li);
    }
    const priceOf = k => (GEAR[k] || WEAPONS[k]).price;
    const cheapest = def.wares.filter(k => k !== 'arrows' && !S.owned.includes(k)).map(priceOf).sort((a, b) => a - b)[0];
    void cheapest;
  }
  function buy(key) {
    const it = GEAR[key] || WEAPONS[key]; if (S.money < it.price || S.owned.includes(key)) return;
    S.money -= it.price; S.owned.push(key);
    if (it.throw) S.pila = Math.min(JAV.max, (S.pila || 0) + JAV.pack);   // werpsperen: een bundel
    equip(key);
    SFX.hit();   // tik op het aambeeld (voorlopig het klapgeluid)
  }
  function equip(key) {
    const before = { ...S.gear }, msg = wear(key);
    changed();
    const off = Object.keys(before).filter(k => before[k] && !S.gear[k]).map(k => GEAR[before[k]].name.toLowerCase());
    void msg; void off;
  }
  function changed() { S.ammo = Math.min(S.ammo, me.ammoMax); updateUI(); purse(); renderShop(); }
  // Pijlen: aanvullen tot je koker vol is (of zoveel als je kunt betalen).
  function arrowRow() {
    const li = document.createElement('li'), room = me.ammoMax - S.ammo, n = Math.min(room, Math.floor(S.money / AMMO.price));
    li.innerHTML = `${SHOPART.icon('arrows')}<div><b>Arrows</b><span>${S.ammo}/${me.ammoMax}</span></div>`;
    const b = document.createElement('button'); b.className = 'btn';
    if (!room) { b.textContent = 'Full'; b.disabled = true; }
    else { b.textContent = n ? `+${n} · ${n * AMMO.price} d` : `${AMMO.price} d`; b.disabled = !n; b.onclick = () => { S.money -= n * AMMO.price; S.ammo += n; SFX.hit(); changed(); }; }
    li.appendChild(b); return li;
  }
  $('shopBack').onclick = () => { $('shop').hidden = true; current = null; purse(); SFX.town('street'); };

  /* ---------- In en uit ---------- */
  function open() {
    SFX.mood('town'); settle();
    render(); $('town').hidden = false; S.townSeen = true;
    SFX.town('street', Object.keys(SHOPS).filter(shopOpen));
    cat.listen();
  }
  return { open, render, purse };
})();
function openTown() { TOWN.open(); }
