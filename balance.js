/* ---------- Balanstest met een speler-bot ----------
   In de console: BALANCE.run()  (opties: { from, to, runs, cap, skill }). Nummers zoals in de reeks; toernooi n telt als n + ½
   na het laatste gevecht van zijn blok (T1 = 5.5, T2 = 10.5 ...). BALANCE.play(label) speelt één gevecht ('IV', 'T2').
   De bot speelt als een gemiddelde speler, met wat je op dat moment redelijkerwijs hebt:
   - alle XP van de gevechten ervoor opgeraapt; punten om en om naar Vitality, Strength, Attack speed, Agility;
   - alles gekocht zodra het kon (goedkoopste eerst); het laatst gekochte wapen voor dichtbij in de hand, beste uitrusting per vak.
   Gedrag (SKILL): hij ziet een aanzet pas na 'react' s. Dan kiest hij per aanval één keer: ontwijken (kans dodge), met schild
   blokken (block) of zonder schild pareren (parry, op het goede moment), anders wordt hij geraakt. Hij straft tegenstanders af die
   herstellen, gaat naar brood als hij onder breadAt van zijn leven zit, en speelt het doel: in de cirkel staan, de olifant door
   het voetvolk lokken, wegblijven bij overleven, dieren vangen met netten, de bestiarius beschermen.
   Gemeten: duur, winst/verlies, en hoeveel van je echte leven je op het laagste punt kwijt was (brood telt mee). Valt je echte
   leven op 0, dan telt het als dood. */
const BALANCE = (() => {
  const SKILL = { react: .25, dodge: .6, parry: .5, block: .85, aimErr: .1, breadAt: .7, bash: 3 };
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
    return { xp, lvl, stats, melee, gear: { body: gear.body || null, head: gear.head || null, shield: gear.shield || null, mount: null, quiver: null } };
  }

  // ---------- De bot ----------
  const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const gapTo = f => Math.hypot(f.x - P.x, f.y - P.y) - f.d.radius - PLAYER.radius;
  // Hoe ver een aanval van f reikt (met wat speling): gewone klap, speer, sprong van een dier, sprint.
  const reachOf = f => f.d.ranged ? f.d.ranged.arrow * f.d.ranged.life : Math.max(f.d.reach + (f.d.lunge || 0), f.d.dash ? f.d.dash.range : 0, f.d.sprint ? f.d.sprint.range * .5 : 0, f.d.jump ? 60 : 0) + 8;
  // Toestanden waarin een aanval op komst is, en hoe lang nog tot de klap (murmillo: eerst een duw, dan de steek).
  const ATK = ['windup', 'thrust', 'combo'];
  const hitIn = f => f.state === 'windup' && f.d.bash && f.d.bash.gap ? f.t + f.d.bash.gap : f.t;
  function inside(x, y, m = 22) { const k = Math.hypot(x / (W.rx - m), y / (W.ry - m)); return k > 1 ? [x / k, y / k] : [x, y]; }
  function step(mem, dt, sk) {
    keys.clear(); P.atkBuf = 0;
    const live = S.foes.filter(f => targetable(f) && hostile(P, f));
    const g = (S.cfg && S.cfg.goal) || {}, type = S.cfg && S.cfg.type, w = WEAPONS[S.melee], reach = w.reach;
    let goal = null, why = '';   // waar hij heen wil
    // 1) Gevaar: wie zet aan op mij? Pas na de reactietijd gezien; per aanval één keuze.
    for (const f of live) {
      if (ATK.includes(f.state) && f.tg === P) mem.seen.set(f, (mem.seen.get(f) || 0) + dt);
      else { mem.seen.delete(f); mem.plan.delete(f); }
    }
    let block = false, dodge = null;
    for (const f of live) {
      if (!((mem.seen.get(f) || 0) >= sk.react) || gapTo(f) > reachOf(f) + 15) continue;
      let plan = mem.plan.get(f);
      if (!plan) {
        const heavy = (f.d.knock || 0) >= BLOCK.heavy || f.d.heavy, ranged = !!f.d.ranged;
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
        const [ax, ay] = unit(P.x - f.x, P.y - f.y), side = f.d.dash || f.d.sprint || f.d.jump || f.d.ranged;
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
    if (!goal && t) {   // naar je doelwit, net binnen bereik
      const gp = gapTo(t);
      if (gp > reach - 4) { goal = [t.x, t.y]; why = 'approach'; }
      else if (gp < 2 && t.d.radius > 14) { const [ux, uy] = unit(P.x - t.x, P.y - t.y); goal = [P.x + ux * 30, P.y + uy * 30]; why = 'space'; }
    }
    if (dodge) { goal = inside(P.x + dodge[0] * 70, P.y + dodge[1] * 70); why = 'dodge'; }
    // 5) Bewegen (zoals met de muis naar een punt lopen), richten en slaan
    if (goal) { const [gx, gy] = inside(goal[0], goal[1]); steer.active = true; steer.down = true; steer.x = gx; steer.y = gy; }
    else { steer.active = false; steer.down = false; }
    steer.mouse = true;
    if (t) { const err = (Math.random() - .5) * 2 * sk.aimErr, a = Math.atan2(t.y - P.y, t.x - P.x) + err; steer.hx = P.x + Math.cos(a) * 50; steer.hy = P.y + Math.sin(a) * 50; }
    const crowded = live.filter(f => gapTo(f) < 20).length;
    if (block) keys.add('k');
    else if (me.shield && crowded >= sk.bash && !(P.bashCd > 0)) { keys.add('k'); P.atkBuf = .2; }   // schildstoot in de drukte
    else if (t && gapTo(t) <= reach && P.cd === 0 && why !== 'dodge' && g.kind !== 'trample') P.atkBuf = .2;   // vertrappen: niet zelf slaan, de olifant doet het
    // netten: een verzwakt dier binnen bereik
    if (S.netsLeft > 0 && t && t.d.animal && t.hp <= t.d.hp * HUNT.capture && Math.hypot(t.x - P.x, t.y - P.y) < HUNT.range * .8) { steer.hx = t.x; steer.hy = t.y; throwPlayerNet(); }
    if (Math.random() < dt / 3) mem.side = Math.random() < .5 ? -1 : 1;
  }

  // Eén gevecht spelen.
  function play(entry, lo, opt = {}) {
    const sk = { ...SKILL, ...(opt.skill || {}) };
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
    let t = 0, minEff = realMax, breads = 0, died = false, maxOn = 0;
    const dt = 1 / 60;
    for (; t < cap && !S.over; t += dt) {
      if (S.intro > 0) S.intro = 0;
      step(mem, dt, sk);
      const hp0 = P.hp, round0 = S.round;
      update(dt);
      if (S.round !== round0) mem.eff = Math.min(realMax, mem.eff + Math.ceil(realMax * TOURNAMENT.heal));   // tussen rondes: deel van je echte leven terug
      else if (P.hp < hp0) { mem.eff -= hp0 - P.hp; mem.hits++; }
      else if (P.hp > hp0) { mem.eff = Math.min(realMax, mem.eff + (P.hp - hp0)); breads++; }
      minEff = Math.min(minEff, mem.eff);
      maxOn = Math.max(maxOn, S.foes.filter(f => f.side !== 'hero' && targetable(f)).length);
      if (mem.eff <= 0) { died = true; break; }
    }
    const res = { fight: entry.label, kind: entry.def.kind, type: fightTag(entry.def) || '', enemies: count(entry.def), maxOn, level: lo.lvl, weapon: WEAPONS[lo.melee].name,
                  gear: [lo.gear.body, lo.gear.head, lo.gear.shield].filter(Boolean).join(' ') || '-', hp: realMax, seconds: Math.round(t),
                  result: died ? 'DIED' : S.over === 'won' ? 'won' : S.over === 'lost' ? 'LOST' : 'timeout', lowest: Math.round((realMax - minEff) / realMax * 100), breads, hits: mem.hits, plans: mem.plans };
    PLAYER.hp = oldHp; S.paused = true; S.over = 'done'; keys.clear(); steer.active = false; steer.mouse = false;
    return res;
  }
  // Alle gevechten (of een deel), elk 'runs' keer. Per gevecht: hoe vaak gewonnen, en mediaan van duur en laagste punt.
  function run({ from = 1, to = 99, runs = 3, cap, skill, quiet = false } = {}) {
    const list = series(), rows = [];
    const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    list.forEach((e, i) => {
      if (e.num < from || e.num > to) return;
      const lo = loadout(list, i), rs = [];
      for (let r = 0; r < runs; r++) rs.push(play(e, lo, { cap, skill }));
      const a = rs[0];
      rows.push({ fight: a.fight, type: a.type, enemies: a.enemies, maxOn: Math.max(...rs.map(r => r.maxOn)), level: a.level, weapon: a.weapon, gear: a.gear, hp: a.hp,
                  wins: rs.filter(r => r.result === 'won').length + '/' + runs, results: rs.map(r => r.result[0]).join(''),
                  seconds: med(rs.map(r => r.seconds)), lowest: med(rs.map(r => r.lowest)), breads: med(rs.map(r => r.breads)) });
    });
    if (!quiet) console.table(rows);
    return rows;
  }
  return { run, play, series, loadout, SKILL };
})();
