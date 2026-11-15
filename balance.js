/* ---------- Balanstest met een speler-bot ----------
   In de console: BALANCE.run()  (opties: { from, to, runs, cap, skill }). Nummers zoals in de reeks; toernooi n telt als n + ½
   na het laatste gevecht van zijn blok (T1 = 5.5, T2 = 10.5 ...). BALANCE.play(label) speelt één gevecht ('IV', 'T2').
   De bot speelt als een gemiddelde speler, met wat je op dat moment redelijkerwijs hebt:
   - alle XP van de gevechten ervoor opgeraapt; punten om en om naar Vitality, Strength, Attack speed, Agility;
   - alles gekocht zodra het kon (goedkoopste eerst); het laatst gekochte wapen voor dichtbij in de hand, beste uitrusting per vak.
   Gedrag (SKILL): hij slaat en loopt weg (kite): na een klap outTime s weg van wie dichtbij staat, dan weer naar binnen.
   Hij ziet een aanzet pas na 'react' s. Dan kiest hij per aanval één keer: met schild blokken (kans block) of zonder schild
   pareren (parry, op het goede moment), anders ontwijken (kans dodge), anders wordt hij geraakt. Hij straft tegenstanders af die
   herstellen, gaat naar brood als hij onder breadAt van zijn leven zit, en speelt het doel: in de cirkel staan, de olifant door
   het voetvolk lokken, wegblijven bij overleven, dieren vangen met netten, de bestiarius beschermen.
   Gemeten: duur, winst/verlies, en hoeveel van je echte leven je op het laagste punt kwijt was (brood telt mee). Valt je echte
   leven op 0, dan telt het als dood. */
const BALANCE = (() => {
  // kite = slaan en weglopen (1) of blijven staan (0); outTime = zo lang loopt hij weg na een klap, daarna pas weer naar binnen.
  // out = hoeveel hij bij het rondlopen ook naar buiten stapt (0 = puur rondjes, 1 = schuin weg).
  // Bewegen: kite = kans dat hij na een klap wegloopt; keep = afstand die hij aanhoudt als zijn wapen nog niet klaar is;
  // still = deel van de tijd dat hij dan stilstaat (anders stapt hij opzij); flip = zo vaak per seconde draait hij zijn rondje om;
  // center = hoe ver van het midden hij het liefst is (0 = midden, 1 = muur); back = kans dat hij bij het weglopen achteruit
  // loopt (naar zijn doelwit kijkend, dus trager); arc = met zo'n boog (radialen) loopt hij aan.
  const SKILL = { react: .25, dodge: .6, parry: .3, block: .3, aimErr: .1, breadAt: .7, bash: 3, kite: 1, outTime: .6, out: .35,
                  keep: 20, still: .2, flip: .3, center: .5, back: 0, arc: 0,
                  swingDelay: .12, hitRate: .9 };   // slaan: zo lang wacht hij als het kan (wapen klaar, iemand binnen bereik); zo vaak raakt een klap
  const lists = def => {
    const out = [...roundsOf(def), ...extraOf(def).filter(Boolean).map(e => e.foes)];
    for (const c of [def, ...(def.rounds || []).filter(r => !Array.isArray(r))]) {
      for (const h of [].concat(c.hatches || [])) if (h.foes) out.push(h.foes);
      for (const w of [].concat(c.waves || [])) if (w.foes) for (let k = 0; k < (w.max ?? 3); k++) out.push(w.foes);
    }
    return out;
  };
  const count = def => lists(def).flat().reduce((n, [, c]) => n + c, 0);
  const xpOf = def => lists(def).flat().reduce((n, [t, c]) => n + foeXp(t) * c, 0);
  function series() {
    const out = []; let n = 0;
    STAGES.forEach((st, si) => {
      st.fights.forEach((def, fi) => { n++; out.push({ label: toRoman(n), num: n, stage: si, idx: fi, def }); });
      out.push({ label: 'T' + (si + 1), num: n + .5, stage: si, idx: 't', def: st.tourney });
    });
    return out;
  }
  function loadout(list, i) {
    let xp = 0, money = 0, tourneys = 0; const owned = ['fists'], gear = {};
    const shopAt = k => Object.values(SHOPS).find(sh => sh.wares.includes(k));
    const priceOf = k => (GEAR[k] || WEAPONS[k]).price;
    let wish = Object.values(SHOPS).flatMap(sh => sh.wares).filter(k => k !== 'arrows' && !(GEAR[k] && (GEAR[k].slot === 'mount' || GEAR[k].slot === 'quiver')) && !(WEAPONS[k] && isBow(k)))
      .sort((a, b) => priceOf(a) - priceOf(b));
    for (let j = 0; j < i; j++) {
      const { def } = list[j];
      xp += xpOf(def); money += def.reward || 0; if (def.kind === 'tournament') tourneys++;
      for (const k of [...wish]) {
        if (shopAt(k).after > tourneys || ((GEAR[k] || WEAPONS[k]).after || 0) > tourneys || money < priceOf(k)) continue;
        money -= priceOf(k); wish = wish.filter(x => x !== k); owned.push(k); if (GEAR[k]) gear[GEAR[k].slot] = k;
      }
    }
    const melee = owned.filter(k => WEAPONS[k] && !isBow(k)).sort((a, b) => WEAPONS[b].price - WEAPONS[a].price)[0];   // laatst gekocht
    const lvl = levelOf(xp), pts = (lvl - 1) * POINTS.perLevel, order = ['vitality', 'strength', 'haste', 'agility'], stats = { strength: 0, agility: 0, vitality: 0, haste: 0 };
    for (let p = 0; p < pts; p++) stats[order[p % order.length]]++;
    return { xp, lvl, stats, melee, money, owned, gear: { body: gear.body || null, head: gear.head || null, shield: gear.shield || null, mount: null, quiver: null } };
  }

  // Vaardigheid per moeilijkheid: de schuifjes (en 'Fit bot to me') gelden voor 'hard', zoals Jasper speelt.
  // Op 'normal' en 'easy' speelt de bot slechter, zoals iemand die voor die stand kiest: trager, minder vaak afweren, slordiger mikken.
  const BY_DIFF = { hard: { react: 0, dodge: 1, block: 1, parry: 1, aimErr: 1, delay: 0, hit: 1 }, normal: { react: .05, dodge: .85, block: .85, parry: .85, aimErr: 1.3, delay: .05, hit: .95 },
                    easy: { react: .1, dodge: .7, block: .7, parry: .7, aimErr: 1.6, delay: .1, hit: .9 } };
  // Hoe goed de bot zich voordoet: 'auto' = zoals de moeilijkheid van het spel, of vast 'hard' / 'normal' / 'easy'.
  let LEVEL = 'auto';
  try { LEVEL = localStorage.getItem('rn-bot-level') || 'auto'; } catch (e) {}
  const levelNow = () => LEVEL === 'auto' ? difficulty : LEVEL;
  function skillFor(base) {
    const m = BY_DIFF[levelNow()] || BY_DIFF.hard;
    return { ...base, react: base.react + m.react, dodge: base.dodge * m.dodge, block: base.block * m.block, parry: base.parry * m.parry, aimErr: base.aimErr * m.aimErr,
             swingDelay: base.swingDelay + m.delay, hitRate: base.hitRate * m.hit };
  }
  // ---------- De bot ----------
  const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const gapTo = f => Math.hypot(f.x - P.x, f.y - P.y) - f.d.radius - PLAYER.radius;
  // Hoe ver een aanval van f reikt (met wat speling): gewone klap, speer, sprong van een dier, sprint.
  const reachOf = f => f.d.ranged ? f.d.ranged.arrow * f.d.ranged.life : Math.max(f.d.reach + (f.d.lunge || 0), f.d.dart ? f.d.reach + f.d.orbit + 14 : 0, f.d.dash ? f.d.dash.range : 0, f.d.sprint ? f.d.sprint.range * .5 : 0, f.d.jump ? 60 : 0) + 8;
  // Toestanden waarin een aanval op komst is, en hoe lang nog tot de klap (murmillo: eerst een duw, dan de steek).
  const ATK = ['windup', 'thrust', 'combo', 'dart', 'swipes'];   // dart = de Thraciër schiet naar binnen
  const hitIn = f => f.state === 'windup' && f.d.bash && f.d.bash.gap ? f.t + f.d.bash.gap : f.state === 'windup' && f.d.dart ? f.t + f.d.dart.time * .5 : f.t;
  function inside(x, y, m = 22) { const k = Math.hypot(x / (W.rx - m), y / (W.ry - m)); return k > 1 ? [x / k, y / k] : [x, y]; }
  function step(mem, dt, sk) {
    keys.clear(); P.atkBuf = 0;
    const live = S.foes.filter(f => targetable(f) && hostile(P, f));
    const g = (S.cfg && S.cfg.goal) || {}, type = S.cfg && S.cfg.type, w = WEAPONS[S.melee], reach = w.reach;
    let goal = null, why = '';   // waar hij heen wil
    // 1) Gevaar: wie zet aan op mij? Pas na de reactietijd gezien; per aanval één keuze.
    for (const f of live) {
      if (ATK.includes(f.state) && f.tg === P) mem.seen.set(f, (mem.seen.get(f) || 0) + dt);
      else {
        const was = mem.plan.get(f);   // aanval voorbij: was het ontwijken gelukt?
        if (was === 'dodge' && mem.log && !(mem.lastHit && mem.lastHit.f === f && mem.time - mem.lastHit.t < .5)) mem.log(`dodged ${f.d.name}`, 'ok');
        mem.seen.delete(f); mem.plan.delete(f);
      }
    }
    let block = false, dodge = null;
    for (const f of live) {
      if (!((mem.seen.get(f) || 0) >= sk.react) || gapTo(f) > reachOf(f) + 15) continue;
      let plan = mem.plan.get(f);
      if (!plan) {
        const heavy = (f.d.knock || 0) >= BLOCK.heavy || f.d.heavy || isCharge(f) || f.d.animal && (f.state === 'chargeAim' || f.state === 'aim' || f.state === 'windup' && (f.d.dash || f.d.pounce)), ranged = !!f.d.ranged;   // charges van dieren: niet blokken
        const r = Math.random();
        if (me.shield && !heavy && !f.d.hook && r < sk.block) plan = 'block';
        else if (!me.shield && me.canParry && !heavy && !ranged && r < sk.parry) plan = 'parry';
        else plan = Math.random() < sk.dodge ? 'dodge' : 'none';
        mem.plan.set(f, plan); mem.plans[plan] = (mem.plans[plan] || 0) + 1;
      }
      if (plan === 'block') block = true;
      else if (plan === 'parry') { if (hitIn(f) <= BLOCK.window * .7 && !mem.parried.has(f)) { P.guardPress = true; mem.parried.add(f); } }
      else if (plan === 'dodge') {
        // dieren en sprinters springen recht vooruit: opzij; de rest: achteruit
        const [ax, ay] = unit(P.x - f.x, P.y - f.y), side = f.d.dash || f.d.sprint || f.d.jump || f.d.ranged;   // de Thraciër (dart): achteruit, zijn sprong is kort
        dodge = side ? [-ay * (mem.side || 1), ax * (mem.side || 1)] : [ax, ay];
        if (f.d.ranged) mem.strafe = { dir: dodge, until: mem.time + f.t + .5 };   // blijf opzij lopen tot de pijl voorbij is
      }
    }
    for (const f of [...mem.parried]) if (!ATK.includes(f.state)) mem.parried.delete(f);
    // Pijlen: de boogschutter schiet naar waar je op dat moment staat; na de reactietijd stap je opzij uit de baan.
    for (const a of S.arrows || []) {
      if (a.mine || a.stuck || a.side === P.side || a.t < sk.react) continue;
      const sp = Math.hypot(a.vx, a.vy) || 1, rx = P.x - a.x, ry = P.y - a.y, along = (rx * a.vx + ry * a.vy) / sp, perp = (rx * a.vy - ry * a.vx) / sp;
      if (along <= 0 || Math.abs(perp) > 20) continue;
      if (!mem.arrows.has(a)) { const p = Math.random() < sk.dodge; mem.arrows.set(a, p); if (p) mem.plans.arrowDodge = (mem.plans.arrowDodge || 0) + 1; }
      if (mem.arrows.get(a)) { const s = perp >= 0 ? 1 : -1; dodge = [a.vy / sp * s, -a.vx / sp * s]; }
    }
    mem.time += dt;
    if (!dodge && mem.strafe && mem.time < mem.strafe.until) dodge = mem.strafe.dir;
    // 2) Brood als je leven laag is
    const bread = (S.breads || []).filter(b => b.state === 'ground').sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0];
    if (bread && mem.eff / mem.max < sk.breadAt && Math.hypot(bread.x - P.x, bread.y - P.y) < 170) { goal = [bread.x, bread.y]; why = 'bread'; }
    // 2b) XP oprapen: als niemand vlakbij staat, of na het gevecht (dan staat iedereen stil)
    const safe = !live.some(f => gapTo(f) < 50);
    if (!goal && (safe || S.collect > 0)) {
      const orb = (S.orbs || []).filter(o => o.state !== 'taken').sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0];
      if (orb && (S.collect > 0 || Math.hypot(orb.x - P.x, orb.y - P.y) < 120)) { goal = [orb.x, orb.y]; why = 'xp'; }
    }
    // 3) Doelwit kiezen
    let cands = live;
    if (g.kind === 'trample') cands = live.filter(f => f.d.ai !== 'elephant');
    if (type === 'escort') { const b = S.foes.find(f => f.d.ai === 'bestiarius' && targetable(f)); if (b) cands = [...cands].sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y)).slice(0, 3); }
    const champ = g.kind === 'champion' ? cands.find(f => f.d.champ) : null;
    const score = f => gapTo(f) - (f.state === 'recover' || f.state === 'stagger' ? 40 : 0) - (f === champ ? 30 : 0) - (f.d.ranged ? 15 : 0);
    const t = [...cands].sort((p, q) => score(p) - score(q))[0];
    // 4) Doel van het gevecht
    if (!goal && g.kind === 'hold' && Math.hypot(P.x, P.y) > (g.radius || 34) * .7) { goal = [0, 0]; why = 'hold'; }
    if (!goal && g.kind === 'trample') {   // lok de olifant door het voetvolk: ga achter de groep staan
      const e = live.find(f => f.d.ai === 'elephant'), crowd = live.filter(f => f.d.ai !== 'elephant');
      if (e && crowd.length) {
        const cx = crowd.reduce((s, f) => s + f.x, 0) / crowd.length, cy = crowd.reduce((s, f) => s + f.y, 0) / crowd.length, [ux, uy] = unit(cx - e.x, cy - e.y);
        goal = inside(cx + ux * 45, cy + uy * 45); why = 'lure';
        if (Math.hypot(e.x - P.x, e.y - P.y) < 70) { const [vx, vy] = unit(P.x - e.x, P.y - e.y); goal = inside(P.x + vx * 60 + ux * 30, P.y + vy * 60 + uy * 30); }
      }
    }
    if (!goal && g.kind === 'survive') {   // weg van wie dichtbij komt, alleen slaan als het kan
      const near = live.filter(f => gapTo(f) < 90);
      if (near.length) { let sx = 0, sy = 0; for (const f of near) { const [ux, uy] = unit(P.x - f.x, P.y - f.y); sx += ux; sy += uy; } const [ux, uy] = unit(sx, sy); goal = inside(P.x + ux * 70 - uy * 20, P.y + uy * 70 + ux * 20, 40); why = 'kite'; }
    }
    // Slaan en weglopen: na elke klap loopt hij outTime s weg (van wie dichtbij staat, schuin, langs de muur), en gaat pas
    // weer naar binnen als zijn wapen klaar is.
    if (P.swing > 0 && !mem.wasSwing) mem.waiting = false;   // na elke klap opnieuw kiezen
    if (P.swing > 0 && !mem.wasSwing && Math.random() < sk.kite) { mem.mode = 'out'; mem.outT = sk.outTime; mem.backpedal = Math.random() < sk.back; }
    if (Math.random() < sk.flip * dt) mem.orbit = -(mem.orbit || 1);   // rondje omkeren
    mem.wasSwing = P.swing > 0;
    if (!goal && t && mem.mode === 'out' && g.kind !== 'trample') {
      mem.outT -= dt;
      if (mem.outT <= 0 && P.cd <= .1) mem.mode = 'in';
      else {
        let sx = 0, sy = 0;
        for (const f of live) { const gp = gapTo(f); if (gp > 140) continue; const [ux, uy] = unit(P.x - f.x, P.y - f.y), w = 1 / Math.max(8, gp); sx += ux * w; sy += uy * w; }
        // Rondjes, zoals een speler: vooral opzij om zijn doelwit heen (dat gaat op volle snelheid), een beetje naar buiten.
        let [ax, ay] = unit(sx || P.x - t.x, sy || P.y - t.y);
        const s2 = mem.orbit || 1, wall = Math.hypot(P.x / W.rx, P.y / W.ry);
        if (wall > .8 && (P.x * -ay * s2 + P.y * ax * s2) > 0) mem.orbit = -s2;   // zou de muur in lopen: andere kant op draaien
        const o = mem.orbit || 1, dx = ax * sk.out - ay * o, dy = ay * sk.out + ax * o; [ax, ay] = unit(dx, dy);
        goal = inside(P.x + ax * 60, P.y + ay * 60, 40); why = 'circle';
      }
    }
    if (!goal && t) {
      const gp = gapTo(t), o = mem.orbit || 1, [tx, ty] = unit(t.x - P.x, t.y - P.y);
      // aanlopen, met een boog (arc) zolang hij nog niet vlakbij is
      const approach = () => { const a = Math.atan2(ty, tx) + (gp > 30 ? sk.arc * o : 0); goal = [P.x + Math.cos(a) * 60, P.y + Math.sin(a) * 60]; why = 'approach'; };
      if (P.cd > .15 && gp < reach + 40) {   // wapen nog niet klaar: op 'keep' afstand wachten, stilstaan of opzij stappen
        if (!mem.waiting) { mem.waiting = true; mem.planted = Math.random() < sk.still; }   // per wachtmoment één keer kiezen: staan of bewegen
        if (mem.planted && gp > 3) why = 'stand';   // blijft staan waar hij staat
        else if (gp < sk.keep - 6) { goal = [P.x - tx * 30 - ty * o * 10, P.y - ty * 30 + tx * o * 10]; why = 'space'; }
        else if (gp > sk.keep + 10) approach();
        else { goal = [P.x - ty * o * 30, P.y + tx * o * 30]; why = 'strafe'; }
      }
      else { mem.waiting = false; if (gp > reach - 4) approach(); }
      if (!goal && why === '' && gp < 2 && t.d.radius > 14) { goal = [P.x - tx * 30, P.y - ty * 30]; why = 'space'; }
    }
    // voorkeur voor het midden (center): verder weg dan dat, dan trekt hij zijn doel een stuk naar binnen
    if (goal && why !== 'bread' && why !== 'xp' && Math.hypot(P.x / W.rx, P.y / W.ry) > sk.center + .25) goal = [goal[0] * .75, goal[1] * .75];
    // Mimic: loop zoals jij in de meest gelijkende momenten uit je opname (alleen als hij niet ontwijkt of brood/XP/doel haalt)
    if (sk.mimic && LEARN.ready && !['bread', 'xp', 'hold', 'lure', 'kite'].includes(why)) {
      mem.mimT = (mem.mimT || 0) - dt;
      if (mem.mimT <= 0) { mem.mimV = knn(featNow()); mem.mimT = .1; }
      if (mem.mimV && Math.hypot(mem.mimV[0], mem.mimV[1]) > .15) { goal = [P.x + mem.mimV[0] * 60, P.y + mem.mimV[1] * 60]; why = 'mimic'; }
    }
    if (dodge) { goal = inside(P.x + dodge[0] * 70, P.y + dodge[1] * 70); why = 'dodge'; }
    // Midden houden: alles wat hij doet (rondjes, wegstappen, ontwijken, aanlopen) blijft binnen de cirkel, zoals een speler die
    // het doel snapt; staat hij erbuiten (weggeduwd), dan loopt hij terug.
    if (g.kind === 'hold' && why !== 'bread') { const R = (g.radius || 34) * .75; if (!goal) { goal = [P.x, P.y]; why = why || 'hold'; } const d = Math.hypot(goal[0], goal[1]); if (d > R) goal = [goal[0] / d * R, goal[1] / d * R]; }
    // 5) Bewegen (zoals met de muis naar een punt lopen), richten en slaan
    if (goal) { const [gx, gy] = inside(goal[0], goal[1]); steer.active = true; steer.down = true; steer.x = gx; steer.y = gy; }
    else { steer.active = false; steer.down = false; }
    steer.mouse = true;
    // Kijken: met je neus vooruit, waar je heen loopt (zoals een speler die de rechterstick alleen gebruikt om te mikken).
    const sp = Math.hypot(P.vx, P.vy);
    if (goal && sp > 10) { steer.hx = P.x + P.vx / sp * 50; steer.hy = P.y + P.vy / sp * 50; }
    if (t && why === 'circle' && mem.backpedal) { steer.hx = t.x; steer.hy = t.y; }   // achteruit weglopen: blijft naar zijn doelwit kijken
    const crowded = live.filter(f => gapTo(f) < 20).length;
    if (block) keys.add('k');
    else if (me.shield && crowded >= sk.bash && !(P.bashCd > 0)) { keys.add('k'); P.atkBuf = .2; }   // schildstoot in de drukte
    else if (t && gapTo(t) <= reach && P.cd === 0 && why !== 'dodge' && g.kind !== 'trample' && t.state !== 'parry') {
      // een speler slaat niet op het eerste mogelijke moment: per kans een wachttijd rond swingDelay
      if (mem.wait == null) mem.wait = sk.swingDelay * (.5 + Math.random());
      mem.readyT = (mem.readyT || 0) + dt;
      if (mem.readyT >= mem.wait) { P.atkBuf = .2; mem.readyT = 0; mem.wait = null; mem.missNext = Math.random() > sk.hitRate; }
    } else { mem.readyT = 0; mem.wait = null; }   // niet in een parade van de Thraciër slaan   // vertrappen: niet zelf slaan, de olifant doet het
    // Mikken: alleen vlak voor een klap (of achter je schild draai je vanzelf naar wie het dichtst bij staat).
    const aimNow = t && (P.atkBuf > 0 || gapTo(t) <= reach + 8 && P.cd <= .15);
    if (aimNow) { const err = (Math.random() - .5) * 2 * sk.aimErr + (P.atkBuf > 0 && mem.missNext ? (Math.random() < .5 ? -1 : 1) * (1 + Math.random() * .5) : 0), a = Math.atan2(t.y - P.y, t.x - P.x) + err;
      if (P.atkBuf > 0) mem.missNext = false; steer.hx = P.x + Math.cos(a) * 50; steer.hy = P.y + Math.sin(a) * 50; }
    // netten: een verzwakt dier binnen bereik
    if (S.netsLeft > 0 && t && t.d.animal && t.hp <= t.d.hp * HUNT.capture && Math.hypot(t.x - P.x, t.y - P.y) < HUNT.range * .8) { steer.hx = t.x; steer.hy = t.y; throwPlayerNet(); }
    if (Math.random() < dt / 3) mem.side = Math.random() < .5 ? -1 : 1;
    mem.why = why; mem.target = t; mem.goal = goal; mem.blocking = block || keys.has('k');   // voor BALANCE.watch
  }

  // Eén gevecht spelen.
  function play(entry, lo, opt = {}) {
    const sk = skillFor({ ...SKILL, ...(opt.skill || {}) });
    if (typeof entry === 'string') { const list = series(), i = list.findIndex(e => e.label === entry); entry = list[i]; lo = lo || loadout(list, i); }
    const cap = opt.cap || (entry.idx === 't' ? 300 : 160);
    for (const id of ['title', 'settings', 'credits', 'start', 'result', 'stats', 'town', 'shop', 'pick', 'judge']) { const el = $(id); if (el) el.hidden = true; }
    S.test = null; S.god = false; S.finished = false; S.stage = entry.stage;
    S.inStage = entry.idx === 't' ? STAGES[entry.stage].fights.length : entry.idx; S.mode = entry.idx === 't' ? 'tournament' : 'fight';
    Object.assign(S.stats, lo.stats); S.melee = lo.melee; S.ranged = null; S.active = 'melee'; S.gear = { ...lo.gear }; syncWeapon();
    S.xp = lo.xp; S.points = 0; S.over = null; S.seen = { basics: true, blockOk: 99 };
    const realMax = me.maxHp, BIG = 9999, oldHp = PLAYER.hp;
    PLAYER.hp = BIG; startFight(); S.paused = false;
    const mem = { seen: new Map(), plan: new Map(), parried: new Set(), arrows: new Map(), side: 1, time: 0, strafe: null, eff: realMax, max: realMax, plans: {}, hits: 0 };
    let t = 0, minEff = realMax, breads = 0, died = false, maxOn = 0, engT = 0, dealt = 0, dealt0 = S.dealt || 0;
    const dt = 1 / 60;
    for (; t < cap && !S.over; t += dt) {
      if (S.intro > 0) S.intro = 0;
      step(mem, dt, sk);
      const hp0 = P.hp, round0 = S.round;
      const nearBy = S.foes.some(f => f.side !== 'hero' && targetable(f) && gapTo(f) < 60), d0 = S.dealt || 0;
      update(dt);
      if (S.round === round0) dealt += Math.max(0, (S.dealt || 0) - d0);
      if (nearBy) engT += dt;
      if (S.round !== round0) mem.eff = Math.min(realMax, mem.eff + Math.ceil(realMax * TOURNAMENT.heal));   // tussen rondes: deel van je echte leven terug
      else if (P.hp < hp0) { mem.eff -= hp0 - P.hp; mem.hits++; }
      else if (P.hp > hp0) { mem.eff = Math.min(realMax, mem.eff + (P.hp - hp0)); breads++; }
      minEff = Math.min(minEff, mem.eff);
      maxOn = Math.max(maxOn, S.foes.filter(f => f.side !== 'hero' && targetable(f)).length);
      if (mem.eff <= 0) { died = true; break; }
    }
    const res = { fight: entry.label, kind: entry.def.kind, type: fightTag(entry.def) || '', enemies: count(entry.def), maxOn, level: lo.lvl, weapon: WEAPONS[lo.melee].name,
                  gear: [lo.gear.body, lo.gear.head, lo.gear.shield].filter(Boolean).join(' ') || '-', hp: realMax, seconds: Math.round(t),
                  result: died ? 'DIED' : S.over === 'won' ? 'won' : S.over === 'lost' ? 'LOST' : 'timeout', lowest: Math.round((realMax - minEff) / realMax * 100), breads, dps: engT > 1 ? +(dealt / engT).toFixed(1) : null, hits: mem.hits, plans: mem.plans };
    PLAYER.hp = oldHp; S.paused = true; S.over = 'done'; keys.clear(); steer.active = false; steer.mouse = false;
    return res;
  }
  // Alle gevechten (of een deel), elk 'runs' keer. Per gevecht: hoe vaak gewonnen, en mediaan van duur en laagste punt.
  // diff: op welke moeilijkheid (standaard 'hard', zoals Jasper speelt; de bot speelt op elke stand zoals in BY_DIFF).
  function run({ from = 1, to = 99, runs = 3, cap, skill, quiet = false, diff = 'hard' } = {}) {
    const list = series(), rows = [], was = difficulty; difficulty = diff;
    const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    list.forEach((e, i) => {
      if (e.num < from || e.num > to) return;
      const lo = loadout(list, i), rs = [];
      for (let r = 0; r < runs; r++) rs.push(play(e, lo, { cap, skill }));
      const a = rs[0];
      rows.push({ fight: a.fight, type: a.type, enemies: a.enemies, maxOn: Math.max(...rs.map(r => r.maxOn)), level: a.level, weapon: a.weapon, gear: a.gear, hp: a.hp,
                  wins: rs.filter(r => r.result === 'won').length + '/' + runs, results: rs.map(r => r.result[0]).join(''),
                  seconds: med(rs.map(r => r.seconds)), lowest: med(rs.map(r => r.lowest)), breads: med(rs.map(r => r.breads)), dps: med(rs.map(r => r.dps)) });
    });
    difficulty = was;
    if (!quiet) console.table(rows);
    return rows;
  }
  // ---------- Jouw speelgedrag opnemen en de bot daarop afstellen ----------
  // Testmenu (spqr): 'Record my play' aan, gewoon spelen, dan 'Fit bot to me'. Opname blijft bewaard in deze browser
  // (localStorage), ook na herladen, tot je 'Clear' kiest. Per aanval op jou: na hoeveel tijd je reageerde en hoe
  // (blokken, pareren, wegstappen, niets) en of je geraakt werd; na elke klap van jou: hoe lang en hoe (rondje of recht weg)
  // je wegliep; bij brood: hoeveel leven je nog had; bij een schildstoot: hoeveel vijanden er voor je stonden; per gevecht:
  // je laagste punt. 'Fit bot to me' zet de schuifjes van de bot op die cijfers (en onthoudt ze); 'Compare' laat de bot jouw
  // gevechten spelen en zet zijn uitslag naast de jouwe.
  const DEFAULT_SKILL = { ...SKILL };
  // ---------- Paden en momenten (stap 1 en 2) ----------
  // Per opgenomen gevecht bewaren we in de browser (IndexedDB 'pugnate-rec', want het is te veel voor localStorage):
  //  - 'paths': jouw pad en dat van de tegenstanders (elke 0,1 s), om naast de bot te tekenen;
  //  - 'samples': per 0,1 s de situatie (feat: je leven, wapen klaar, de 3 dichtstbijzijnde vijanden: plek, of ze
  //    aanzetten, soort) en wat je deed (je looprichting). LEARN.knn zoekt de k meest gelijkende momenten en neemt hun
  //    gemiddelde looprichting: zo kan de bot 'lopen zoals jij' (schuifje Mimic).
  const IDB = { name: 'pugnate-rec', ver: 1 };
  const idbOpen = () => new Promise((res, rej) => { const r = indexedDB.open(IDB.name, IDB.ver);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('paths')) db.createObjectStore('paths', { keyPath: 'id', autoIncrement: true }); if (!db.objectStoreNames.contains('samples')) db.createObjectStore('samples', { autoIncrement: true }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idbDo = (store, mode, fn) => idbOpen().then(db => new Promise((res, rej) => { const tx = db.transaction(store, mode), st = tx.objectStore(store), out = fn(st); tx.oncomplete = () => res(out && out.result); tx.onerror = () => rej(tx.error); }));
  const idbAdd = (store, v) => idbDo(store, 'readwrite', st => st.add(v)).catch(() => {});
  const idbAll = store => idbDo(store, 'readonly', st => st.getAll()).catch(() => []);
  const idbClear = () => Promise.all(['paths', 'samples'].map(st => idbDo(st, 'readwrite', o => o.clear()))).catch(() => {});
  const ST = f => ['windup', 'thrust', 'combo', 'dart', 'aim', 'chargeAim', 'run', 'charge', 'dash'].includes(f.state) ? 1 : ['recover', 'stagger', 'stunned'].includes(f.state) ? -1 : 0;
  // de situatie, als 14 getallen
  function featNow() {
    const foes = S.foes.filter(f => targetable(f) && hostile(P, f)).sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y)).slice(0, 3);
    const v = [P.hp / me.maxHp, P.cd === 0 ? 1 : 0];
    for (let i = 0; i < 3; i++) { const f = foes[i]; if (f) v.push((f.x - P.x) / 100, (f.y - P.y) / 100, ST(f), f.d.animal ? 1 : f.d.ranged ? .5 : 0); else v.push(3, 3, 0, 0); }
    return v;
  }
  const LEARN = { X: [], Y: [], k: 7, ready: false, n: 0 };
  async function loadSamples() {
    const recs = await idbAll('samples'); LEARN.X = []; LEARN.Y = [];
    for (const r of recs) for (let i = 0; i < r.X.length; i++) { LEARN.X.push(r.X[i]); LEARN.Y.push(r.Y[i]); }
    LEARN.n = LEARN.X.length; LEARN.ready = LEARN.n > 200; return LEARN.n;
  }
  // gemiddelde looprichting van de k meest gelijkende momenten (gewogen: dichtbij telt zwaarder)
  function knn(v) {
    if (!LEARN.ready) return null;
    const k = LEARN.k, best = [];
    for (let i = 0; i < LEARN.X.length; i++) {
      const x = LEARN.X[i]; let d = 0; for (let j = 0; j < v.length; j++) { const q = x[j] - v[j]; d += q * q; }
      if (best.length < k) { best.push([d, i]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[k - 1][0]) { best[k - 1] = [d, i]; best.sort((a, b) => a[0] - b[0]); }
    }
    let vx = 0, vy = 0, w = 0; for (const [d, i] of best) { const ww = 1 / (.05 + d); vx += LEARN.Y[i][0] * ww; vy += LEARN.Y[i][1] * ww; w += ww; }
    return [vx / w, vy / w];
  }
  try { const saved = JSON.parse(localStorage.getItem('rn-bot-skill') || 'null'); if (saved) Object.assign(SKILL, saved); } catch (e) {}
  const REC = { key: 'rn-rec' };
  const blankMove = () => ({ keep: [], center: [], arcs: [], stillT: 0, nearT: 0, flips: 0, tanT: 0, backT: 0, moveT: 0, wallT: 0, fightT: 0, delays: [], swHit: 0, swMiss: 0, engT: 0, dmg: 0 });
  const blank = () => ({ eps: [], retreats: [], breads: [], bashes: [], fights: [], move: blankMove() });
  const keepSome = (arr, v) => { if (arr.length < 4000) arr.push(v); else arr[Math.floor(Math.random() * arr.length)] = v; };
  let data = blank(), on = false, live = null;
  try { data = { ...blank(), ...JSON.parse(localStorage.getItem(REC.key) || '{}') }; data.move = { ...blankMove(), ...(data.move || {}) }; on = localStorage.getItem('rn-rec-on') === '1'; } catch (e) {}
  const saveRec = () => { try { localStorage.setItem(REC.key, JSON.stringify(data)); } catch (e) {} };
  const labelNow = () => { if (S.test) return null; const e = series().find(x => x.stage === S.stage && (S.mode === 'tournament' ? x.idx === 't' : x.idx === S.inStage)); return e ? e.label : null; };
  function badge() {
    let b = document.getElementById('recBadge');
    if (!on) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'recBadge'; b.style.cssText = 'position:fixed;right:12px;top:10px;z-index:60;padding:2px 8px;border-radius:10px;background:rgba(160,30,25,.85);color:#fff;font:700 11px system-ui,sans-serif;pointer-events:none'; b.textContent = '● REC'; document.body.appendChild(b); }
  }
  function startLive() {
    live = { path: [], foePaths: {}, rid: 0, X: [], Y: [], dealt: S.dealt || 0, engT: 0, dmg: 0, ready: null, swingChk: null, ep: new Map(), retreat: null, wasSwing: false, wasBash: false, minHp: P.hp, maxHp: me.maxHp, t: 0, label: labelNow(), hitBy: new Map(), over: null, breads: (S.breads || []).length };
  }
  // Aanval voorbij: geblokt of geparreerd (op enig moment), anders ontweken als hij je niet raakte, anders 'none'.
  function endEp(f, e) {
    const hit = !!live.hitBy.get(f), k = e.kind || (hit ? 'none' : 'dodge'), rt = e.kind ? e.rt : k === 'dodge' ? e.moveRt : null;
    data.eps.push({ k, rt, hit, sh: e.shield, cp: e.canParry, hv: e.heavy, hk: e.hook, rg: e.ranged });
    live.hitBy.delete(f);
  }
  window.REC_TICK = dt => {
    if (!on) return;   // (de lus roept dit alleen aan als het spel loopt)
    if (!live || live.stamp !== S.fightStamp) { startLive(); live.stamp = S.fightStamp; }
    if (S.intro > 0) return;
    live.t += dt; live.minHp = Math.min(live.minHp, P.hp);
    const foes = S.foes.filter(f => targetable(f) && hostile(P, f));
    // aanvallen op jou
    for (const f of foes) {
      const active = ATK.includes(f.state) && f.tg === P && gapTo(f) <= reachOf(f) + 15;
      let e = live.ep.get(f);
      if (active && !e) { const [vx0, vy0] = unit(P.x - f.x, P.y - f.y); e = { t0: live.t, away0: P.vx * vx0 + P.vy * vy0, guard0: !!P.guard, shield: !!me.shield, canParry: !!me.canParry, heavy: (f.d.knock || 0) >= BLOCK.heavy || !!f.d.heavy, hook: !!f.d.hook, ranged: !!f.d.ranged, side: !!(f.d.dash || f.d.sprint || f.d.jump || f.d.ranged) }; live.ep.set(f, e); }
      if (!e) continue;
      if (active && !e.kind) {
        const rt = live.t - e.t0, [ux, uy] = unit(P.x - f.x, P.y - f.y);
        const away = P.vx * ux + P.vy * uy, across = Math.abs(-P.vx * uy + P.vy * ux);
        if (P.guard) { e.kind = 'block'; e.rt = e.guard0 ? null : rt; }
        else if (P.parryT > 0 || P.parried > 0) { e.kind = 'parry'; e.rt = rt; }
        // reactietijd bij wegstappen: wanneer je duidelijk harder weg (of opzij) begon te lopen dan bij het begin van de aanzet
        else if (e.moveRt == null && (away - e.away0 > 40 || e.side && across > 60)) e.moveRt = rt < .08 ? null : rt;
      }
      if (!active) { endEp(f, e); live.ep.delete(f); }
    }
    for (const [f, e] of live.ep) if (!foes.includes(f)) { endEp(f, e); live.ep.delete(f); }
    // na jouw klap: weglopen?
    const swing = P.swing > 0;
    if (swing && !live.wasSwing) {
      if (live.retreat) { const r0 = live.retreat; data.retreats.push({ d: r0.gMax - r0.g0 >= 12 ? r0.tMax : r0.tan >= 25 ? r0.dur : 0, r: r0.rad, tg: r0.tan, bp: (r0.bpT || 0) > r0.dur * .5 }); }
      const near = foes.sort((a, b) => gapTo(a) - gapTo(b))[0];
      live.retreat = near ? { f: near, t: 0, dur: 0, rad: 0, tan: 0, back: 0, g0: gapTo(near), gMax: gapTo(near), tMax: 0 } : null;
    }
    live.wasSwing = swing;
    const r = live.retreat;
    if (r) {
      r.t += dt;
      // 'weg' zoals de bot het ook bepaalt: weg van iedereen binnen 140, de dichtstbijzijnden het zwaarst
      let sx = 0, sy = 0; for (const f of foes) { const gp = gapTo(f); if (gp > 140) continue; const [vx, vy] = unit(P.x - f.x, P.y - f.y), w = 1 / Math.max(8, gp); sx += vx * w; sy += vy * w; }
      const [ux, uy] = unit(sx || P.x - r.f.x, sy || P.y - r.f.y), rad = P.vx * ux + P.vy * uy, tan = Math.abs(-P.vx * uy + P.vy * ux);
      if (rad > 15 || (r.dur > 0 && tan > 40 && rad > -10)) { r.dur += dt; r.rad += Math.max(0, rad) * dt; r.tan += tan * dt; r.back = 0; if (Math.cos(P.face - Math.atan2(r.f.y - P.y, r.f.x - P.x)) > .7) r.bpT = (r.bpT || 0) + dt; }   // weglopen terwijl je naar hem blijft kijken
      else if (rad < -20) r.back += dt;
      const gNow = gapTo(r.f); if (gNow > r.gMax) { r.gMax = gNow; r.tMax = r.t; }
      if (r.back > .12 || r.t > 2 || !targetable(r.f)) { data.retreats.push({ d: r.gMax - r.g0 >= 12 ? r.tMax : r.tan >= 25 ? r.dur : 0, r: r.rad, tg: r.tan, bp: (r.bpT || 0) > r.dur * .5 }); live.retreat = null; }   // weg = afstand opgelopen, of een stuk rond gelopen
    }
    // Hoe je loopt: afstand tijdens wachten, stilstaan, rondje omkeren, plek in de arena, achteruit lopen, boog bij aanlopen.
    const M = data.move, sp = Math.hypot(P.vx, P.vy), rr = Math.hypot(P.x / W.rx, P.y / W.ry);
    let near = null, ng = Infinity; for (const f of foes) { const gp = gapTo(f); if (gp < ng) { ng = gp; near = f; } }
    live.samp = (live.samp || 0) + dt; const sample = live.samp >= .1; if (sample) live.samp = 0;
    M.fightT += dt; if (rr > .9) M.wallT += dt;
    if (sample && near) keepSome(M.center, +rr.toFixed(2));
    // stilstaan: alleen gemeten terwijl je op je wapen wacht, dichtbij en niet aan het weglopen (zoals de bot het ook doet)
    if (near && ng < 60 && P.cd > .15 && !(P.swing > 0) && !(live.retreat && live.retreat.dur > 0)) { M.nearT += dt; if (sp < 15) M.stillT += dt; }
    if (sample && near && ng < 100 && !(P.swing > 0) && P.cd > .15 && !(live.retreat && live.retreat.dur > 0)) keepSome(M.keep, Math.round(ng));
    if (sp > 30) { M.moveT += dt; if (Math.cos(Math.atan2(P.vy, P.vx) - P.face) < -.5) M.backT += dt; }
    if (near && ng < 140) {
      const [ux, uy] = unit(P.x - near.x, P.y - near.y), tan = -P.vx * uy + P.vy * ux, closing = -(P.vx * ux + P.vy * uy);
      if (Math.abs(tan) > 40) {
        M.tanT += dt; const sg = Math.sign(tan);
        if (live.tanSign && sg !== live.tanSign && live.tanFor > .25 && near === live.tanFoe) M.flips++;
        if (sg !== live.tanSign || near !== live.tanFoe) live.tanFor = 0;
        live.tanSign = sg; live.tanFoe = near; live.tanFor += dt;
      }
      if (sample && closing > 20 && ng > 30 && sp > 30 && !(live.retreat && live.retreat.dur > 0)) {
        const d = Math.atan2(P.vy, P.vx) - Math.atan2(near.y - P.y, near.x - P.x);
        keepSome(M.arcs, +Math.abs(Math.atan2(Math.sin(d), Math.cos(d))).toFixed(2));
      }
    }
    // Slaan: hoe lang wacht je als het kan (wapen klaar, iemand binnen bereik), en hoe vaak raakt je klap iets?
    const Wp = WEAPONS[S.melee], canHit = S.active === "melee" && P.cd === 0 && !P.guard && foes.some(f => gapTo(f) <= Wp.reach);
    if (swing && !live.wasSwing2 && S.active === 'melee') {
      if (live.ready != null) M.delays && keepSome(M.delays, +live.ready.toFixed(2));
      live.ready = null; live.swingChk = { t: .35, d0: live.dealt };   // live.dealt = stand van vóór deze stap (de klap raakt meteen)
    } else if (canHit) live.ready = (live.ready ?? 0) + dt;
    else live.ready = null;
    live.wasSwing2 = swing;
    if (live.swingChk && (live.swingChk.t -= dt) <= 0) { if ((S.dealt || 0) > live.swingChk.d0) M.swHit++; else M.swMiss++; live.swingChk = null; }
    // schade per seconde als je in gevecht bent (iemand binnen 60)
    const dd = Math.max(0, (S.dealt || 0) - live.dealt); live.dealt = S.dealt || 0;
    if (near && ng < 60) { M.engT += dt; live.engT += dt; }
    M.dmg += dd; live.dmg += dd;
    // pad en momenten (elke 0,1 s)
    if (sample) {
      const t = +live.t.toFixed(1);
      live.path.push([t, Math.round(P.x), Math.round(P.y)]);
      for (const f of S.foes) if (targetable(f) && f.side !== 'hero') { if (f._rid == null) f._rid = live.rid++; (live.foePaths[f._rid] || (live.foePaths[f._rid] = { n: f.d.name, p: [] })).p.push([t, Math.round(f.x), Math.round(f.y)]); }
      const sp2 = me.speed || 1; live.X.push(featNow().map(x => +x.toFixed(2))); live.Y.push([+(P.vx / sp2).toFixed(2), +(P.vy / sp2).toFixed(2)]);
    }
    // brood opgeraapt
    const nb = (S.breads || []).length;
    if (nb < live.breads && P.hp > live.lastHp) data.breads.push(+(live.lastHp / me.maxHp).toFixed(2));
    live.breads = nb; live.lastHp = P.hp;
    // schildstoot
    const bash = P.bash > 0;
    if (bash && !live.wasBash) data.bashes.push(foes.filter(f => gapTo(f) < 24).length);
    live.wasBash = bash;
    if (S.over && !live.over && S.over !== 'done') {
      live.over = S.over;
      if (live.label) data.fights.push({ l: live.label, res: S.over, low: Math.round((live.maxHp - live.minHp) / live.maxHp * 100), s: Math.round(live.t), d: difficulty, dps: live.engT > 1 ? +(live.dmg / live.engT).toFixed(1) : null });
      if (live.label && live.path.length > 10) {
        idbAdd('paths', { label: live.label, date: new Date().toISOString().slice(0, 16).replace('T', ' '), res: S.over, diff: difficulty, dur: Math.round(live.t), path: live.path, foes: live.foePaths });
        idbAdd('samples', { label: live.label, X: live.X, Y: live.Y });
      }
      saveRec(); if (document.getElementById('devRecNote')) render();
      clearTimeout(FOLDER.timer); FOLDER.timer = setTimeout(() => saveToFolder(false), 800);   // na elk gevecht ook naar de map
    }
    if (Math.random() < dt / 10) saveRec();
  };
  const median = a => { const s = a.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  // De cijfers en wat ze voor de schuifjes betekenen.
  function fit() {
    const E = data.eps, out = {}, why = [];
    const rts = E.map(e => e.rt).filter(x => x != null && x > .05 && x < 1);
    if (rts.length >= 5) { out.react = +Math.min(.6, Math.max(.1, median(rts))).toFixed(2); why.push(`reaction: median ${out.react} s (${rts.length} reactions)`); }
    const shE = E.filter(e => e.sh && !e.hv && !e.hk && !e.rg);
    if (shE.length >= 5) { out.block = +(shE.filter(e => e.k === 'block').length / shE.length).toFixed(2); why.push(`block with shield: ${pct(out.block * shE.length, shE.length)}% of ${shE.length} attacks`); }
    const paE = E.filter(e => !e.sh && e.cp && !e.hv && !e.rg);
    if (paE.length >= 5) { out.parry = +(paE.filter(e => e.k === 'parry').length / paE.length).toFixed(2); why.push(`parry: ${pct(out.parry * paE.length, paE.length)}% of ${paE.length} attacks`); }
    const rest = E.filter(e => e.k !== 'block' && e.k !== 'parry');
    if (rest.length >= 5) { out.dodge = +(rest.filter(e => e.k === 'dodge').length / rest.length).toFixed(2); why.push(`dodge (when not blocking/parrying): ${pct(out.dodge * rest.length, rest.length)}% of ${rest.length}`); }
    const R = data.retreats;
    if (R.length >= 5) {
      const ran = R.filter(r => r.d > .2);
      out.kite = +(ran.length / R.length).toFixed(2); why.push(`after a strike you moved away ${pct(ran.length, R.length)}% of ${R.length} times`);
      if (ran.length >= 3) { out.back = +(ran.filter(r => r.bp).length / ran.length).toFixed(2); why.push(`while moving away you kept facing your foe (walking backwards or sideways) ${pct(out.back * ran.length, ran.length)}% of the time`); }
      if (ran.length >= 3) { out.outTime = +Math.min(1.5, median(ran.map(r => r.d))).toFixed(2); out.out = +Math.min(1, median(ran.map(r => r.r / Math.max(1, r.tg)))).toFixed(2); why.push(`moving away lasted ${out.outTime} s; outward vs around: ${out.out} (0 = pure circles)`); }
    }
    const M = data.move;
    if (M.keep.length >= 20) { out.keep = Math.round(median(M.keep)); why.push(`while waiting for your weapon you kept ${out.keep} px from the nearest foe`); }
    if (M.nearT > 10) { out.still = +(M.stillT / M.nearT).toFixed(2); why.push(`waiting for your weapon close to a foe, you stood still ${pct(M.stillT, M.nearT)}% of the time`); }
    if (M.tanT > 10) { out.flip = +(M.flips / M.tanT).toFixed(2); why.push(`you reversed your circle ${out.flip}× per second`); }
    if (M.center.length >= 50) { out.center = +median(M.center).toFixed(2); why.push(`you were usually at ${Math.round(out.center * 100)}% of the way from the center to the wall (${pct(M.wallT, M.fightT)}% of the time against the wall)`); }
    if (M.arcs.length >= 20) { out.arc = +Math.min(.8, median(M.arcs)).toFixed(2); why.push(`you approached at an angle of ${Math.round(out.arc * 57)}° (0 = straight at them)`); }
    if (M.moveT > 10) why.push(`backwards overall: ${pct(M.backT, M.moveT)}% of your moving time`);
    if (M.delays.length >= 10) { out.swingDelay = +Math.min(1, median(M.delays)).toFixed(2); why.push(`when you could strike, you waited ${out.swingDelay} s (median of ${M.delays.length})`); }
    if (M.swHit + M.swMiss >= 10) { out.hitRate = +Math.max(.3, M.swHit / (M.swHit + M.swMiss)).toFixed(2); why.push(`${pct(M.swHit, M.swHit + M.swMiss)}% of your strikes hit something (${M.swHit + M.swMiss} strikes)`); }
    if (M.engT > 10) why.push(`damage while fighting: ${(M.dmg / M.engT).toFixed(1)} per second`);
    if (data.breads.length >= 3) { out.breadAt = +Math.min(1, median(data.breads) + .05).toFixed(2); why.push(`you took bread at ${Math.round(median(data.breads) * 100)}% HP`); }
    if (data.bashes.length >= 3) { out.bash = Math.max(1, Math.round(median(data.bashes))); why.push(`shield bash at ${out.bash} foes in front`); }
    const hitPct = E.length ? pct(E.filter(e => e.hit).length, E.length) : null;
    return { out, why, n: E.length, hitPct };
  }
  function render(extra = '') {
    const el = document.getElementById('devRecNote'); if (!el) return;
    const f = fit(), b = document.getElementById('devRec'); if (b) b.textContent = on ? '■ Stop recording' : '● Record my play';
    el.innerHTML = `${on ? '<b>Recording.</b> ' : ''}${f.n} attacks on you recorded (${f.hitPct ?? '–'}% hit), ${data.retreats.length} strikes, ${data.fights.length} fights.`
      + (f.why.length ? '<br>' + f.why.join('<br>') : '')
      + (FOLDER.need ? '<br><b>Not saved to your folder:</b> click “Save to folder” to allow it again.' : FOLDER.last ? `<br>Saved to ${FOLDER.name || 'folder'}/${FOLDER.dir}/${FOLDER.file} at ${new Date(FOLDER.last).toTimeString().slice(0, 5)}.` : '') + extra;
  }
  function applyFit() {
    const f = fit();
    if (!Object.keys(f.out).length) { render('<br><b>Not enough data yet:</b> play a few fights with recording on.'); return f; }
    Object.assign(SKILL, f.out); try { localStorage.setItem('rn-bot-skill', JSON.stringify(SKILL)); } catch (e) {}
    for (const [k, v] of Object.entries(f.out)) { const s = document.getElementById('botS_' + k), t = document.getElementById('botV_' + k); if (s) s.value = v; if (t) t.textContent = v; }
    render('<br><b>Bot set to:</b> ' + Object.entries(f.out).map(([k, v]) => `${k} ${v}`).join(', '));
    return f;
  }
  // De bot speelt jouw opgenomen gevechten (elk 2 keer, met de huidige schuifjes) en zet zijn uitslag naast de jouwe.
  function compare() {
    const labels = [...new Set(data.fights.map(f => f.l))], rows = [];
    if (!labels.length) { render('<br>No recorded fights yet.'); return; }
    const was = difficulty; let i = 0;
    const next = () => {
      if (i >= labels.length) {
        difficulty = was; S.paused = true;
        const tbl = '<table style="margin-top:6px;border-collapse:collapse"><tr><th>fight</th><th>you</th><th>bot</th><th>dmg/s you</th><th>bot</th></tr>' + rows.map(r => `<tr><td>${r.l}</td><td style="padding:0 8px">${r.you}</td><td>${r.bot}</td><td style="padding:0 8px">${r.ydps ?? '–'}</td><td>${r.bdps ?? '–'}</td></tr>`).join('') + '</table>';
        render('<br><b>Lowest HP point (median), you vs bot:</b>' + tbl); return;
      }
      const l = labels[i++], mine = data.fights.filter(f => f.l === l);
      difficulty = mine[mine.length - 1].d || was;
      const bot = [play(l), play(l)];
      rows.push({ l, you: `${median(mine.map(f => f.low))}% (${mine.filter(f => f.res === 'won').length}/${mine.length} won)`, bot: `${median(bot.map(b => b.lowest))}% (${bot.filter(b => b.result === 'won').length}/2 won)`,
                  ydps: median(mine.map(f => f.dps)), bdps: median(bot.map(b => b.dps)) });
      render(`<br>Comparing… ${i}/${labels.length}`); setTimeout(next, 30);
    };
    next();
  }
  // ---------- Opname naar een map op je pc ----------
  // 'Save to folder': kies één keer een map (bijv. de map van het spel); daarna schrijft het spel na elk opgenomen gevecht
  // recordings/pugnate-rec.json in die map: de cijfers, de paden en momenten, en de schuifjes van de bot. Zo raak je niets
  // kwijt (browser wissen, andere browser) en kan Claude er ook bij. 'Load file' zet zo'n bestand terug in de browser.
  // Na herladen vraagt Chrome bij de eerstvolgende 'Save to folder' opnieuw om toestemming (een klik).
  const FOLDER = { timer: 0, last: 0, need: false, file: 'pugnate-rec.json', dir: 'recordings' };
  const hOpen = () => new Promise((res, rej) => { const r = indexedDB.open('pugnate-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const hGet = () => hOpen().then(db => new Promise(res => { const q = db.transaction('h').objectStore('h').get('dir'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); })).catch(() => null);
  const hSet = v => hOpen().then(db => new Promise(res => { const tx = db.transaction('h', 'readwrite'); tx.objectStore('h').put(v, 'dir'); tx.oncomplete = () => res(true); tx.onerror = () => res(false); })).catch(() => false);
  async function exportObj() { return { v: 1, saved: new Date().toISOString(), rec: data, skill: { ...SKILL }, level: LEVEL, paths: await idbAll('paths'), samples: await idbAll('samples') }; }
  async function saveToFolder(ask) {
    try {
      let dir = await hGet();
      if (!dir && ask) { if (!window.showDirectoryPicker) { download(); return false; } dir = await showDirectoryPicker({ id: 'pugnate-rec', mode: 'readwrite' }); await hSet(dir); }
      if (!dir) return false;
      let p = await dir.queryPermission({ mode: 'readwrite' }); if (p !== 'granted' && ask) p = await dir.requestPermission({ mode: 'readwrite' });
      if (p !== 'granted') { FOLDER.need = true; render(); return false; }
      const sub = await dir.getDirectoryHandle(FOLDER.dir, { create: true }), fh = await sub.getFileHandle(FOLDER.file, { create: true }), w = await fh.createWritable();
      await w.write(JSON.stringify(await exportObj())); await w.close();
      FOLDER.need = false; FOLDER.last = Date.now(); FOLDER.name = dir.name; render(); return true;
    } catch (e) { if (ask) render('<br>Saving to folder failed: ' + e.message); return false; }
  }
  async function download() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(await exportObj())], { type: 'application/json' }));
    a.download = FOLDER.file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function importObj(o) {
    if (!o || !o.rec) throw new Error('not a Pugnate recording');
    data = { ...blank(), ...o.rec }; data.move = { ...blankMove(), ...(o.rec.move || {}) }; saveRec(); await idbClear();
    for (const p of o.paths || []) { const q = { ...p }; delete q.id; await idbAdd('paths', q); }
    for (const s of o.samples || []) await idbAdd('samples', s);
    if (o.skill) { Object.assign(SKILL, o.skill); try { localStorage.setItem('rn-bot-skill', JSON.stringify(SKILL)); } catch (e) {} }
    const n = await loadSamples(); render(`<br>Loaded: ${data.fights.length} fights, ${n} moments.`); return n;
  }
  function loadFile() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => { try { await importObj(JSON.parse(await inp.files[0].text())); } catch (e) { render('<br>Could not load: ' + e.message); } };
    inp.click();
  }
  const rec = {
    save: () => saveToFolder(true), download, loadFile, import: importObj, export: exportObj,
    toggle() { on = !on; try { localStorage.setItem('rn-rec-on', on ? '1' : '0'); } catch (e) {} if (!on) saveRec(); badge(); render(); },
    fit: applyFit, compare, render, data: () => data,
    clear() { data = blank(); saveRec(); idbClear(); LEARN.X = []; LEARN.Y = []; LEARN.ready = false; LEARN.n = 0; render('<br>Recording cleared (also paths and moments).'); },
    reset() { Object.assign(SKILL, DEFAULT_SKILL); try { localStorage.removeItem('rn-bot-skill'); } catch (e) {} render('<br>Bot back to its default settings.'); }
  };
  // Wie raakt je? (meteen bij het laden, zodat 'Watch bot' deze laag bewaart en terugzet)
  REC.orig = window.hitPlayer;
  window.hitPlayer = function (f) { const h = P.hp; REC.orig(f); if (on && live && P.hp < h) live.hitBy.set(realFoe(f) || f, true); };
  badge();

  // ---------- Meekijken: BALANCE.watch('IV') of 'Watch bot' in het testmenu (spqr) ----------
  // De bot speelt in het echte spel, op echte snelheid (of versneld), met je echte leven. Boven hem staat wat hij doet,
  // een lijn naar zijn doelwit, en bij elke tegenstander die aanzet zijn keuze (D = ontwijken, B = blokken, P = pareren, - = niets).
  // Links een paneel met zijn instellingen (schuifjes, meteen van kracht), wat er gebeurt, en 'Copy settings'.
  let W8 = null;
  const PLAN = { dodge: ['D', '#7ec8f0'], block: ['B', '#f0c56a'], parry: ['P', '#dfe6ee'], none: ['–', '#d4463b'] };
  const SLIDERS = [['react', 'Reaction (s)', 0, .6, .01], ['dodge', 'Dodge chance', 0, 1, .05], ['block', 'Block chance (shield)', 0, 1, .05],
                   ['parry', 'Parry chance (no shield)', 0, 1, .05], ['kite', 'Run away after a strike (chance)', 0, 1, .05], ['outTime', 'Circle away after a strike (s)', 0, 1.5, .05], ['out', 'Circle: step outward (0 = pure circle)', 0, 1, .05],
                   ['keep', 'Distance kept while waiting (px)', 0, 60, 1], ['still', 'Stand still while waiting', 0, 1, .05], ['flip', 'Reverse circle (per s)', 0, 2, .05],
                   ['center', 'Preferred distance from center (0-1)', 0, 1, .05], ['back', 'Backpedal when moving away (chance)', 0, 1, .05], ['arc', 'Curve when approaching (rad)', 0, .8, .02],
                   ['swingDelay', 'Wait before striking (s)', 0, 1, .02], ['hitRate', 'Strikes that hit', .3, 1, .05],
                   ['breadAt', 'Go for bread below', 0, 1, .05], ['aimErr', 'Aim error (rad)', 0, .5, .01], ['bash', 'Shield bash at crowd of', 1, 8, 1]];
  function panel() {
    let el = document.getElementById('botPanel'); if (el) return el;
    el = document.createElement('div'); el.id = 'botPanel';
    el.style.cssText = 'position:fixed;left:10px;top:70px;z-index:60;width:270px;max-height:calc(100vh - 240px);overflow:auto;padding:10px 12px;border-radius:8px;background:rgba(20,12,6,.88);color:#f3e6c8;font:12px/1.35 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.5)';
    const opts = series().map(e => `<option value="${e.label}">${e.label}${e.def.kind === 'boss' ? ' (boss)' : ''}${fightTag(e.def) ? ' · ' + fightTag(e.def) : ''}</option>`).join('');
    el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font-size:13px">Player bot</b><button id="botClose" style="background:none;border:0;color:#f3e6c8;font-size:16px;cursor:pointer">×</button></div>
      <select id="botFight" style="width:100%;margin-bottom:4px">${opts}</select>
      <div style="display:flex;gap:6px;margin-bottom:6px"><button id="botGo" style="flex:1">Play</button><button id="botStop" style="flex:1">Stop (take over)</button></div>
      <div style="display:flex;gap:4px;align-items:center;margin-bottom:6px">Speed ${[.25, .5, 1, 2, 4].map(s => `<button data-speed="${s}" style="padding:1px 5px">${s}×</button>`).join('')}</div>
      <label style="display:block;margin-bottom:4px">Game <select id="botDiff">${Object.entries(DIFFICULTY).map(([k, d]) => `<option value="${k}"${k === difficulty ? ' selected' : ''}>${d.nl}</option>`).join('')}</select>
        · bot plays like <select id="botLevel"><option value="auto">game</option><option value="hard">hard</option><option value="normal">normal</option><option value="easy">easy</option></select></label>
      <label style="display:block;margin-bottom:2px"><input type="checkbox" id="botGod"> Immortal (keeps playing at 1 hp)</label>
      <label style="display:block;margin-bottom:6px"><input type="checkbox" id="botCamp"> Keep going: play the whole run (buys gear, spends points)</label>
      <div id="botSliders"></div>
      <button id="botCopy" style="margin:4px 0 8px">Copy settings</button>
      <div id="botState" style="border-top:1px solid rgba(243,230,200,.25);padding-top:6px"></div>
      <div style="border-top:1px solid rgba(243,230,200,.25);margin-top:6px;padding-top:6px"><b>Your recorded paths</b>
        <div style="display:flex;gap:6px;margin:4px 0"><select id="botPaths" style="flex:1"><option value="">(load first)</option></select><button id="botPathLoad">Load</button></div>
        <button id="botPathGo" style="width:100%">Play this fight: bot next to your path</button>
        <div style="font-size:11px;opacity:.8;margin-top:3px">gold = you (dot = where you were at this moment), blue = bot, red = enemies then</div>
        <label style="display:block;margin-top:6px"><input type="checkbox" id="botMimic"> Mimic: move like my recording (experimental)</label>
        <div id="botLearn" style="font-size:11px;opacity:.8"></div></div>
      <div id="botLog" style="margin-top:6px;font-family:ui-monospace,monospace;font-size:11px"></div>`;
    document.body.appendChild(el);
    el.querySelector('#botSliders').innerHTML = SLIDERS.map(([k, n, a, b, s]) => `<label style="display:grid;grid-template-columns:1fr 42px;gap:2px 6px;margin-bottom:3px">${n}<span id="botV_${k}" style="text-align:right">${SKILL[k]}</span><input type="range" id="botS_${k}" min="${a}" max="${b}" step="${s}" value="${SKILL[k]}" style="grid-column:1/-1"></label>`).join('');
    for (const [k] of SLIDERS) el.querySelector('#botS_' + k).oninput = ev => { SKILL[k] = +ev.target.value; el.querySelector('#botV_' + k).textContent = SKILL[k]; };
    el.querySelector('#botGo').onclick = () => watch(el.querySelector('#botFight').value);
    el.querySelector('#botLevel').value = LEVEL;
    let paths = [];
    el.querySelector('#botPathLoad').onclick = async () => {
      paths = (await idbAll('paths')).reverse();
      el.querySelector('#botPaths').innerHTML = paths.length ? paths.map((p, i) => `<option value="${i}">${p.label} · ${p.res} · ${p.dur}s · ${p.diff} · ${p.date}</option>`).join('') : '<option value="">no recorded fights yet</option>';
      const n = await loadSamples(); el.querySelector('#botLearn').textContent = `${n} moments loaded${LEARN.ready ? '' : ' (need 200+ for Mimic)'}`;
    };
    el.querySelector('#botPathGo').onclick = () => { const p = paths[+el.querySelector('#botPaths').value]; if (p) watch(p.label, { trail: p }); };
    el.querySelector('#botMimic').checked = !!SKILL.mimic;
    el.querySelector('#botMimic').onchange = async ev => { SKILL.mimic = ev.target.checked; if (SKILL.mimic && !LEARN.ready) { const n = await loadSamples(); el.querySelector('#botLearn').textContent = `${n} moments loaded${LEARN.ready ? '' : ' (need 200+ for Mimic)'}`; } };
    el.querySelector('#botLevel').onchange = ev => setLevel(ev.target.value);
    el.querySelector('#botDiff').onchange = ev => { difficulty = ev.target.value; try { localStorage.setItem('rn-difficulty', difficulty); } catch (e) {} if (typeof showDifficulty === 'function') showDifficulty(); log('game difficulty: ' + difficulty + ' (applies to the next fight)', 'info'); };
    el.querySelector('#botStop').onclick = () => stop();
    el.querySelector('#botClose').onclick = () => { stop(); el.remove(); };
    el.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { if (W8) W8.speed = +b.dataset.speed; markSpeed(); });
    el.querySelector('#botCopy').onclick = () => { const txt = JSON.stringify(SKILL); try { navigator.clipboard.writeText(txt); } catch (e) {} log('settings: ' + txt, 'info'); };
    return el;
  }
  function markSpeed() { const el = document.getElementById('botPanel'); if (el) el.querySelectorAll('[data-speed]').forEach(b => b.style.outline = W8 && +b.dataset.speed === W8.speed ? '2px solid #f0c56a' : ''); }
  function log(text, kind) {
    if (!W8) return;
    const col = { ok: '#7ee36a', bad: '#ff8a7a', info: '#f0c56a' }[kind] || '#f3e6c8';
    W8.lines.unshift(`<div style="color:${col}">${W8.mem.time.toFixed(1)}s ${text}</div>`); W8.lines.length = Math.min(W8.lines.length, 40);
    const el = document.getElementById('botLog'); if (el) el.innerHTML = W8.lines.join('');
  }
  function watch(entry, opt = {}) {
    const prevLines = opt.carry && W8 ? W8.lines : null;   // doorspelen: het logboek loopt door
    stop();
    const list = series();
    let i = typeof entry === 'string' ? list.findIndex(e => e.label === entry) : list.findIndex(e => e.stage === entry.stage && e.idx === entry.idx);
    if (i < 0) i = 0;
    const e = list[i], lo = loadout(list, i), el = panel();
    el.querySelector('#botFight').value = e.label;
    for (const id of ['title', 'settings', 'credits', 'start', 'result', 'stats', 'town', 'shop', 'pick', 'judge', 'dev']) { const x = document.getElementById(id); if (x) x.hidden = true; }
    S.test = null; S.finished = false; S.stage = e.stage; S.god = el.querySelector('#botGod').checked;
    S.inStage = e.idx === 't' ? STAGES[e.stage].fights.length : e.idx; S.mode = e.idx === 't' ? 'tournament' : 'fight';
    if (!opt.carry) {   // nieuw begin: wat je redelijkerwijs hebt; bij doorspelen houdt hij wat hij zelf verdiende en kocht
      Object.assign(S.stats, lo.stats); S.melee = lo.melee; S.gear = { ...lo.gear }; S.xp = lo.xp; S.points = 0; S.money = lo.money;
      CAMP = { owned: [...lo.owned] }; S.owned = [...lo.owned];
    }
    S.ranged = null; S.active = 'melee'; syncWeapon(); S.over = null;
    if (typeof judgeEnd === 'function') judgeEnd();
    S.emptyArena = false; document.body.classList.remove('arena-pick'); SFX.init(); keys.clear();
    startFight(); S.paused = false; if (typeof hideHint === 'function') hideHint();   // geen uitleg-tips: die zijn voor jou
    const mem = { seen: new Map(), plan: new Map(), parried: new Set(), arrows: new Map(), side: 1, time: 0, strafe: null, eff: me.maxHp, max: me.maxHp, plans: {}, hits: 0 };
    W8 = { e, lo, mem, speed: opt.speed || (W8 && W8.speed) || 1, lines: prevLines || [], hp0: P.hp, record: !!opt.record, path: [], trail: opt.trail || null };
    mem.log = log;
    // wie raakt mij, en wat was het plan?
    const orig = window.hitPlayer; W8.orig = orig;
    window.hitPlayer = function (f) {
      const h = P.hp, src = realFoe(f) || f, plan = src && mem.plan.get(src);
      orig(f);
      const name = f.arrow ? 'arrow' : (src && src.d ? src.d.name : '?');
      if (P.hp < h) { mem.lastHit = { f: src, t: mem.time }; log(`hit −${h - P.hp} by ${name}${plan ? ' (planned ' + plan + ')' : ' (not seen in time)'}`, 'bad'); }
      else if (P.parried > .3) log(`parried ${name}`, 'ok');
      else if (P.block > .25) log(`blocked ${name}`, 'ok');
    };
    window.BOT_TICK = dt => {
      if (S.over || !W8) {
        if (W8 && S.over && !W8.done) {
          W8.done = true; log(`fight over: ${S.over}${S.over === 'won' ? `, +${S.delta} denarii` : S.delta ? `, −${-S.delta} denarii` : ''}`, 'info'); state();
          const camp = document.getElementById('botCamp');
          if (camp && camp.checked) { const w = W8; setTimeout(() => { if (W8 === w) nextFight(); }, 2500); }
        }
        return;
      }
      const total = dt * W8.speed, n = Math.max(1, Math.ceil(total / (1 / 60) - 1e-6)), sub = total / n;
      for (let k = 0; k < n && !S.over && !S.paused; k++) {
        if (!(S.intro > 0)) step(mem, sub, skillFor(SKILL));
        const hp0 = P.hp; update(sub);
        W8.pathT = (W8.pathT || 0) + sub; if (W8.pathT >= .1) { W8.pathT = 0; W8.path.push([+mem.time.toFixed(1), Math.round(P.x), Math.round(P.y)]); }
        if (W8.record && window.REC_TICK) REC_TICK(sub);   // de bot opnemen alsof hij een speler is (om 'Fit bot to me' te controleren)
        if (P.hp > hp0 && !(S.intro > 0)) log(`ate bread +${P.hp - hp0}`, 'ok');
      }
      if (!$('hint').hidden) hideHint();   // uitleg-tips zijn voor jou, niet voor de bot
      if (performance.now() - (W8.stAt || 0) > 150) { W8.stAt = performance.now(); state(); }
    };
    window.BOT_DRAW = drawBot;
    markSpeed(); log(`${e.label}: level ${lo.lvl}, ${WEAPONS[lo.melee].name}${lo.gear.shield ? ', ' + GEAR[lo.gear.shield].name : ''}, ${me.maxHp} hp`, 'info');
  }
  // Doorspelen: na winst naar het volgende gevecht (na verlies hetzelfde opnieuw, zoals in het spel), met de XP en denarii
  // die hij zelf verdiende. Eerst zijn punten verdelen (om en om) en kopen wat hij kan betalen, goedkoopste eerst.
  let CAMP = null;
  function nextFight() {
    const list = series(); let i = list.findIndex(x => x.label === W8.e.label);
    const won = S.over === 'won';
    if (won) i++;
    else if (W8.e.idx !== 't') {   // verloren gewoon gevecht: missio, net als in het spel
      const ok = Math.random() < missioChance();
      if (!ok) { S.xp = S.xpStart; S.points = S.pointsStart; }
      log(ok ? 'missio: spared, keeps the XP' : 'no missio: XP from this fight lost', ok ? 'ok' : 'bad');
    }
    if (i >= list.length) { log('the whole run is done!', 'info'); return; }
    const camp = CAMP || (CAMP = { owned: [...(S.owned || ['fists'])] });
    const order = ['vitality', 'strength', 'haste', 'agility'], spent = [];
    while (S.points >= 1) { const k = order.reduce((a, b) => S.stats[b] < S.stats[a] ? b : a); S.stats[k]++; S.points--; spent.push(k); }
    const tourneys = list.slice(0, i).filter(x => x.idx === 't').length, bought = [];
    const priceOf = k => (GEAR[k] || WEAPONS[k]).price, shopAt = k => Object.values(SHOPS).find(sh => sh.wares.includes(k));
    const wish = Object.values(SHOPS).flatMap(sh => sh.wares).filter(k => k !== 'arrows' && !camp.owned.includes(k) && !(GEAR[k] && ['mount', 'quiver'].includes(GEAR[k].slot)) && !(WEAPONS[k] && isBow(k)))
      .sort((a, b) => priceOf(a) - priceOf(b));
    for (const k of wish) {
      if (shopAt(k).after > tourneys || ((GEAR[k] || WEAPONS[k]).after || 0) > tourneys || S.money < priceOf(k)) continue;
      S.money -= priceOf(k); camp.owned.push(k); bought.push((GEAR[k] || WEAPONS[k]).name);
    }
    S.owned = [...camp.owned];
    S.melee = camp.owned.filter(k => WEAPONS[k] && !isBow(k)).sort((a, b) => WEAPONS[b].price - WEAPONS[a].price)[0];
    for (const slot of ['body', 'head', 'shield']) S.gear[slot] = camp.owned.filter(k => GEAR[k] && GEAR[k].slot === slot).sort((a, b) => GEAR[b].price - GEAR[a].price)[0] || null;
    const next = list[i];
    watch(next.label, { carry: true });
    log(`${won ? 'on to' : 'again:'} ${next.label} · level ${levelOf(S.xp)}${spent.length ? ' (+' + spent.join(', ') + ')' : ''} · ${S.money} denarii left`
      + (bought.length ? ' · bought ' + bought.join(', ') : ''), 'info');
  }
  function state() {
    const el = document.getElementById('botState'); if (!el || !W8) return;
    const m = W8.mem, t = m.target;
    const threats = [...m.plan].map(([f, p]) => `${f.d.name}: <b style="color:${PLAN[p][1]}">${p}</b>`).join(', ') || '–';
    el.innerHTML = `Doing: <b>${m.blocking ? 'block' : m.why || 'wait'}</b><br>Target: ${t ? t.d.name + ' (' + Math.round(t.hp) + ' hp)' : '–'}<br>Reacting to: ${threats}<br>`
      + `Game: ${difficulty} · bot plays like: ${levelNow()}${levelNow() === 'hard' ? ' (full skill)' : ''} · HP ${P.hp} / ${me.maxHp} · ${S.money} denarii · plans: ${Object.entries(m.plans).map(([k, v]) => k + ' ' + v).join(', ') || '–'}`;
  }
  function stop() {
    window.BOT_TICK = null; window.BOT_DRAW = null;
    if (W8 && W8.orig) window.hitPlayer = W8.orig;
    if (W8) { keys.clear(); steer.active = false; steer.down = false; }
    W8 = null;
  }
  // In de wereld tekenen (met de camera mee): lijn naar het doelwit, waar hij heen loopt, wat hij doet, keuzes per aanvaller.
  function drawPath(ctx, pts, col, w, upto) {
    if (!pts || pts.length < 2) return;
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.beginPath();
    let first = true; for (const [t, x, y] of pts) { if (upto != null && t > upto) break; if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const at = (pts, t) => { let p = pts[0]; for (const q of pts) { if (q[0] > t) break; p = q; } return p; };
  function drawBot(ctx) {
    if (!W8) return; const m = W8.mem;
    ctx.save(); ctx.lineWidth = 1.2;
    if (W8.trail) {   // jouw opgenomen pad naast dat van de bot
      const T = m.time, tr = W8.trail;
      for (const fp of Object.values(tr.foes || {})) drawPath(ctx, fp.p, 'rgba(212,70,59,.35)', 1, T);
      drawPath(ctx, tr.path, 'rgba(240,197,106,.35)', 2);       // je hele pad, zwak
      drawPath(ctx, tr.path, 'rgba(240,197,106,.95)', 2.2, T);   // tot nu
      const g = at(tr.path, T); if (g) { ctx.fillStyle = 'rgba(240,197,106,.9)'; ctx.strokeStyle = 'rgba(30,15,8,.8)'; ctx.beginPath(); ctx.arc(g[1], g[2], 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }   // jouw 'geest'
      for (const fp of Object.values(tr.foes || {})) { const q = at(fp.p, T); if (q && q[0] <= T && fp.p[fp.p.length - 1][0] >= T) { ctx.fillStyle = 'rgba(212,70,59,.6)'; ctx.beginPath(); ctx.arc(q[1], q[2], 4, 0, Math.PI * 2); ctx.fill(); } }
      drawPath(ctx, W8.path, 'rgba(126,200,240,.9)', 2);        // pad van de bot
    }
    ctx.lineWidth = 1.2;
    if (m.target && targetable(m.target)) { ctx.strokeStyle = 'rgba(240,197,106,.7)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(m.target.x, m.target.y); ctx.stroke(); ctx.setLineDash([]); }
    if (m.goal && steer.active) { ctx.strokeStyle = 'rgba(126,200,240,.8)'; ctx.beginPath(); ctx.arc(steer.x, steer.y, 4, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(steer.x, steer.y); ctx.stroke(); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 8px system-ui,sans-serif';
    const label = (m.blocking ? 'BLOCK' : m.why || '').toUpperCase();
    if (label) { ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(20,12,6,.9)'; ctx.strokeText(label, P.x, P.y - 22); ctx.fillStyle = '#fff3d6'; ctx.fillText(label, P.x, P.y - 22); }
    for (const [f, p] of m.plan) {
      if (!targetable(f)) continue;
      const [ch, col] = PLAN[p] || ['?', '#fff']; const y = f.y - f.d.radius - 18;
      ctx.fillStyle = 'rgba(20,12,6,.85)'; ctx.beginPath(); ctx.arc(f.x, y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.fillText(ch, f.x, y + .5);
    }
    for (const [f, s] of m.seen) {   // reactietijd: een balkje dat vol loopt tot hij het ziet
      if (!targetable(f) || m.plan.has(f)) continue;
      const k = Math.min(1, s / Math.max(.01, SKILL.react)), y = f.y - f.d.radius - 18;
      ctx.fillStyle = 'rgba(20,12,6,.8)'; ctx.fillRect(f.x - 8, y - 2, 16, 4); ctx.fillStyle = '#f3e6c8'; ctx.fillRect(f.x - 8, y - 2, 16 * k, 4);
    }
    ctx.restore();
  }
  const setLevel = v => { LEVEL = v; try { localStorage.setItem('rn-bot-level', v); } catch (e) {} const sel = document.getElementById('botLevel'); if (sel) sel.value = v; };
  return { run, play, series, loadout, SKILL, watch, stop, rec, setLevel, level: () => LEVEL, learn: { load: loadSamples, knn, feat: featNow, state: LEARN, paths: () => idbAll('paths') } };
})();
