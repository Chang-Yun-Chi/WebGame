/* ============================================================
   NEON TIDE — game
   Top-down neon fishing in a living field of data.
   ============================================================ */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const RAD = Math.PI / 180;
  const $ = (id) => document.getElementById(id);

  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const sonarCanvas = $('sonar');
  const sonarCtx = sonarCanvas.getContext('2d');
  const glyphs = new GlyphField($('glyphs'));
  const audio = new AudioEngine();

  const dom = {
    score: $('score'),
    catchCount: $('catchCount'),
    status: $('status'),
    statusText: $('statusText'),
    reelPanel: $('reelPanel'),
    fishName: $('fishName'),
    tensionFill: $('tensionFill'),
    tensionVal: $('tensionVal'),
    tensionBar: $('tensionBar'),
    progressFill: $('progressFill'),
    progressVal: $('progressVal'),
    catchToast: $('catchToast'),
    intro: $('intro'),
    startBtn: $('startBtn'),
    soundBtn: $('soundBtn'),
    glitch: $('glitchFlash'),
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const round2 = (n) => Math.round(n * 100) / 100;

  const colorCache = new Map();
  function rgba(hex, alpha) {
    let c = colorCache.get(hex);
    if (!c) {
      const h = hex.replace('#', '');
      c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
      colorCache.set(hex, c);
    }
    return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  }

  function padScore(n) {
    return String(Math.max(0, Math.floor(n))).padStart(6, '0');
  }

  /* ---------------------------------------------------------- */
  /* data                                                        */
  /* ---------------------------------------------------------- */

  const RARITY = {
    common: { label: 'COMMON', cn: '常見', color: '#7fe8ff' },
    uncommon: { label: 'UNCOMMON', cn: '稀有', color: '#b8ff5a' },
    rare: { label: 'RARE', cn: '珍稀', color: '#ffc857' },
    legendary: { label: 'LEGENDARY', cn: '傳說', color: '#ff5c8a' },
  };

  const SPECIES = {
    bream: {
      name: '霓虹鯛', en: 'NEON BREAM', rarity: 'common', shape: 'fish',
      color: '#4bf3ff', accent: '#dcffff', size: 8, speed: 58, strength: 0.8,
      score: 120, school: [9, 13], weight: [0.4, 1.6], tag: '群游型',
    },
    puffer: {
      name: '像素河豚', en: 'PIXEL PUFFER', rarity: 'common', shape: 'puffer',
      color: '#b8ff5a', accent: '#f2ffd0', size: 11, speed: 40, strength: 0.95,
      score: 170, school: [5, 8], weight: [0.9, 2.8], tag: '脹氣型',
    },
    eel: {
      name: '數據鰻', en: 'DATA EEL', rarity: 'common', shape: 'eel',
      color: '#9b7bff', accent: '#e4daff', size: 9, speed: 66, strength: 1.05,
      score: 210, school: [4, 7], weight: [0.6, 2.2], tag: '帶電型',
    },
    ray: {
      name: '幻影魟', en: 'PHANTOM RAY', rarity: 'uncommon', shape: 'ray',
      color: '#ff54d8', accent: '#ffd8f5', size: 18, speed: 44, strength: 1.2,
      score: 340, school: [3, 5], weight: [3.2, 8.5], tag: '滑翔型',
    },
    lantern: {
      name: '量子燈魚', en: 'QUANTUM LANTERN', rarity: 'uncommon', shape: 'fish',
      color: '#ffc857', accent: '#fff5cc', size: 7, speed: 52, strength: 1.0,
      score: 310, school: [7, 10], weight: [0.2, 0.9], tag: '發光型',
    },
    tuna: {
      name: '深藍鮪魚', en: 'ABYSS TUNA', rarity: 'rare', shape: 'tuna',
      color: '#5d9cff', accent: '#dbe9ff', size: 21, speed: 72, strength: 1.4,
      score: 560, school: [2, 3], weight: [18, 46], tag: '高速型',
    },
    koi: {
      name: '黃金錦鯉', en: 'GOLDEN KOI', rarity: 'rare', shape: 'koi',
      color: '#ffd75e', accent: '#fff8d8', size: 15, speed: 42, strength: 1.25,
      score: 780, school: [1, 2], weight: [2.5, 6.8], tag: '吉兆型',
    },
    leviathan: {
      name: '深淵利維坦', en: 'ABYSSAL LEVIATHAN', rarity: 'legendary', shape: 'leviathan',
      color: '#ff4d6d', accent: '#ffd6dd', size: 34, speed: 36, strength: 1.85,
      score: 2400, school: [1, 1], weight: [120, 260], tag: '異常訊號',
    },
  };

  const state = {
    mode: 'intro',
    t: 0,
    score: 0,
    catches: 0,
    shownScore: 0,
    pointerHeld: false,
    spaceHeld: false,
    chargeStart: 0,
    chargePower: 0,
    tension: 0,
    progress: 0,
    dangerT: 0,
    biteAt: 0,
    shake: 0,
    aim: { x: window.innerWidth * 0.5, y: window.innerHeight * 0.35 },
    pointerActive: false,
    keys: new Set(),
    hintUntil: 0,
    reelTick: 0,
    toastTimer: 0,
    lastSonar: 0,
    sonarAngle: 0,
    modeAt: 0,
  };

  let W = 1;
  let H = 1;
  let DPR = 1;
  let worldReady = false;

  const boat = { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, bob: 0 };
  const ROD_TIP = { x: 53, y: 17 };
  const ROD_BASE = { x: 13, y: 8 };

  let lure = null;
  let castAnim = null;
  const schools = [];
  const fishList = [];
  const particles = [];
  const ripples = [];
  const respawns = [];

  function rodTip() {
    const c = Math.cos(boat.angle);
    const s = Math.sin(boat.angle);
    return {
      x: boat.x + c * ROD_TIP.x - s * ROD_TIP.y,
      y: boat.y + s * ROD_TIP.x + c * ROD_TIP.y,
    };
  }

  function setStatus(text, tone) {
    dom.statusText.textContent = text;
    dom.status.className = 'status' + (tone ? ' is-' + tone : '');
  }

  function setMode(mode) {
    state.mode = mode;
    state.modeAt = state.t;
  }
  /* ---------------------------------------------------------- */
  /* entities                                                    */
  /* ---------------------------------------------------------- */

  class Fish {
    constructor(spec, school, x, y, angle) {
      this.spec = spec;
      this.school = school;
      this.x = x;
      this.y = y;
      this.angle = angle;
      this.size = spec.size * rand(0.86, 1.16);
      const sp = spec.speed * rand(0.9, 1.1);
      this.vx = Math.cos(angle) * sp;
      this.vy = Math.sin(angle) * sp;
      this.phase = rand(0, TAU);
      this.wander = rand(0, TAU);
      this.state = 'swim';
      this.fleeUntil = 0;
      this.trail = [];
      this.trailTimer = 0;
      this.thrash = rand(0, TAU);
      this.nearT = 0;
      this.biteFlash = 0;
    }
  }

  function addFish(key, school, x, y, angle) {
    const spec = SPECIES[key];
    const f = new Fish(spec, school, x, y, angle);
    school.members.push(f);
    fishList.push(f);
    return f;
  }

  function spawnSchool(key, cx, cy, count) {
    const spec = SPECIES[key];
    const school = { key, spec, members: [], cx, cy, drift: rand(0, TAU) };
    const n = count == null ? Math.round(rand(spec.school[0], spec.school[1])) : count;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const r = Math.sqrt(Math.random()) * (18 + spec.size * 2.8);
      addFish(key, school, cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + Math.PI);
    }
    schools.push(school);
    return school;
  }

  function initWorld() {
    schools.length = 0;
    fishList.length = 0;
    particles.length = 0;
    ripples.length = 0;
    respawns.length = 0;
    lure = null;
    castAnim = null;

    boat.x = W * 0.5;
    boat.y = H * 0.64;
    boat.vx = 0;
    boat.vy = 0;
    boat.angle = -Math.PI / 2;

    const plan = [
      ['bream', 3],
      ['puffer', 2],
      ['eel', 2],
      ['lantern', 1],
      ['ray', 1],
      ['tuna', 1],
      ['koi', 1],
      ['leviathan', 1],
    ];

    const minX = 90;
    const maxX = Math.max(minX + 10, W - 90);
    const minY = 110;
    const maxY = Math.max(minY + 10, H - 80);
    const placed = [];

    let index = 0;
    for (const [key, groups] of plan) {
      for (let g = 0; g < groups; g++) {
        let cx = 0;
        let cy = 0;
        let tries = 0;
        do {
          if (index === 0) {
            cx = W * 0.5;
            cy = H * 0.36;
          } else if (index === 1) {
            cx = W * 0.26;
            cy = H * 0.55;
          } else if (index === 2) {
            cx = W * 0.74;
            cy = H * 0.52;
          } else {
            cx = rand(minX, maxX);
            cy = rand(minY, maxY);
          }
          tries++;
        } while (
          tries < 24 &&
          (Math.hypot(cx - boat.x, cy - boat.y) < 190 ||
            placed.some((p) => Math.hypot(cx - p.x, cy - p.y) < 120))
        );
        placed.push({ x: cx, y: cy });
        spawnSchool(key, cx, cy);
        index++;
      }
    }
    worldReady = true;
  }

  /* ---------------------------------------------------------- */
  /* particles / ripples                                         */
  /* ---------------------------------------------------------- */

  function addRipple(x, y, opts = {}) {
    ripples.push({
      x,
      y,
      r: opts.r == null ? 3 : opts.r,
      rate: opts.rate == null ? 26 : opts.rate,
      max: opts.max == null ? 70 : opts.max,
      life: opts.life == null ? 1.25 : opts.life,
      maxLife: opts.life == null ? 1.25 : opts.life,
      color: opts.color || '#6df7ff',
      width: opts.width == null ? 1 : opts.width,
    });
  }

  function addParticle(x, y, opts = {}) {
    const life = opts.life == null ? rand(0.45, 1.1) : opts.life;
    particles.push({
      x,
      y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      life,
      maxLife: life,
      size: opts.size == null ? rand(1, 2.6) : opts.size,
      color: opts.color || '#8ffbff',
      kind: opts.kind || 'spark',
      gravity: opts.gravity || 0,
      drag: opts.drag == null ? 0.96 : opts.drag,
    });
  }

  function splash(x, y, count = 16, color = '#9efaff') {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const sp = rand(18, 105);
      addParticle(x, y, {
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 12,
        size: rand(1, 3.4),
        life: rand(0.35, 0.9),
        color: Math.random() < 0.4 ? '#eaffff' : color,
        kind: Math.random() < 0.55 ? 'spark' : 'bubble',
        gravity: 30,
        drag: 0.94,
      });
    }
    addRipple(x, y, { max: 54, life: 1.1, color });
  }

  function bubbleTrail(x, y, color, count = 2) {
    for (let i = 0; i < count; i++) {
      addParticle(x + rand(-4, 4), y + rand(-4, 4), {
        vx: rand(-6, 6),
        vy: rand(-16, -4),
        size: rand(0.8, 2),
        life: rand(0.5, 1.4),
        color,
        kind: 'bubble',
        drag: 0.99,
      });
    }
  }

  /* ---------------------------------------------------------- */
  /* viewport                                                    */
  /* ---------------------------------------------------------- */

  function resize() {
    W = Math.max(320, window.innerWidth);
    H = Math.max(320, window.innerHeight);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    if (!worldReady) {
      initWorld();
    } else {
      boat.x = clamp(boat.x, 70, W - 70);
      boat.y = clamp(boat.y, 90, H - 70);
      for (const f of fishList) {
        f.x = clamp(f.x, 40, W - 40);
        f.y = clamp(f.y, 60, H - 40);
      }
      for (const s of schools) {
        s.cx = clamp(s.cx, 80, W - 80);
        s.cy = clamp(s.cy, 90, H - 70);
      }
      if (lure) {
        lure.x = clamp(lure.x, 50, W - 50);
        lure.y = clamp(lure.y, 60, H - 60);
      }
    }
  }

  window.addEventListener('resize', resize);
  /* ---------------------------------------------------------- */
  /* fishing flow                                                */
  /* ---------------------------------------------------------- */

  let toastTimeout = 0;

  function computeTarget(power) {
    const tip = rodTip();
    const minD = 120;
    const maxD = Math.min(640, Math.min(W, H) * 0.68);
    const wanted = minD + (maxD - minD) * power;
    const dx = state.aim.x - tip.x;
    const dy = state.aim.y - tip.y;
    const d = Math.hypot(dx, dy) || 1;
    return {
      x: clamp(tip.x + (dx / d) * wanted, 58, W - 58),
      y: clamp(tip.y + (dy / d) * wanted, 74, H - 58),
    };
  }

  function beginCharge() {
    if (state.mode !== 'idle') return;
    setMode('charging');
    state.chargeStart = state.t;
    state.chargePower = 0.12;
    setStatus('蓄力中… 放開拋竿', 'alert');
  }

  function releaseCast() {
    if (state.mode !== 'charging') return;
    const power = clamp((state.t - state.chargeStart) / 0.95, 0.14, 1);
    const tip = rodTip();
    const target = computeTarget(power);
    castAnim = {
      t: 0,
      dur: clamp(dist(tip.x, tip.y, target.x, target.y) / 1250, 0.18, 0.42),
      from: tip,
      to: target,
      power,
    };
    setMode('casting');
    setStatus('拋竿！', 'alert');
    audio.cast();
    addRipple(boat.x, boat.y, { max: 46, life: 0.8, color: '#69f8ff', width: 1 });
  }

  function landCast() {
    const point = castAnim.to;
    castAnim = null;
    lure = {
      x: point.x,
      y: point.y,
      castPower: 0,
      candidate: null,
      pickAt: state.t + 0.45,
      landedAt: state.t,
      bob: rand(0, TAU),
      nextRing: state.t + 0.9,
    };
    setMode('waiting');
    setStatus('等待魚訊 · 注意浮標', '');
    splash(point.x, point.y, 22, '#6ef8ff');
    audio.splash();
    state.shake = Math.max(state.shake, 2.4);
  }

  function pickCandidate() {
    if (!lure || state.mode !== 'waiting') return;
    let best = null;
    let bestD = Infinity;
    for (const f of fishList) {
      if (f.state !== 'swim') continue;
      const d = dist(f.x, f.y, lure.x, lure.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    const waited = state.t - lure.landedAt;
    const range = waited > 5 ? 1400 : waited > 2.4 ? 800 : 560;
    if (best && bestD < range) {
      best.state = 'interested';
      best.nearT = 0;
      lure.candidate = best;
      lure.pickAt = Infinity;
      addRipple(best.x, best.y, { max: 30, life: 0.7, color: best.spec.color, width: 0.8 });
    } else {
      lure.pickAt = state.t + 0.7;
    }
  }

  function beginBite(f) {
    if (state.mode !== 'waiting' || !lure) return;
    f.state = 'biting';
    f.nearT = 0;
    lure.candidate = f;
    state.biteAt = state.t;
    setMode('bite');
    setStatus('魚訊！點擊揚竿', 'alert');
    audio.bite();
    state.shake = Math.max(state.shake, 3);
    splash(lure.x, lure.y, 9, '#ffd36b');
    addRipple(lure.x, lure.y, { max: 44, life: 0.8, color: '#ffd36b', width: 1.4 });
  }

  function missBite(late) {
    const f = lure && lure.candidate;
    if (f) {
      f.state = 'flee';
      f.fleeUntil = state.t + rand(2.4, 3.8);
      f.nearT = 0;
    }
    if (lure) {
      lure.candidate = null;
      lure.pickAt = state.t + 1.1;
    }
    setMode('waiting');
    setStatus(late ? '魚兒溜走了… 重新等待魚訊' : '太早了… 重新等待魚訊', 'danger');
    audio.escape();
    splash(lure.x, lure.y, 14, '#ffc857');
    state.shake = Math.max(state.shake, 2);
  }

  function startReel(f) {
    f.state = 'hooked';
    f.thrash = rand(0, TAU);
    state.tension = 42;
    state.progress = 3;
    state.dangerT = 0;
    setMode('reeling');
    audio.strike();
    audio.hook();
    setStatus('按住收線 · 鬆開釋放張力', 'good');
    dom.reelPanel.hidden = false;
    dom.fishName.textContent = `${f.spec.name} · ${f.spec.en}`;
    dom.tensionBar.querySelector('.fill').classList.remove('is-hot');
    state.shake = Math.max(state.shake, 3.5);
    splash(lure.x, lure.y, 18, f.spec.color);
  }

  function retrieveLine() {
    if (!['waiting', 'bite', 'casting', 'charging'].includes(state.mode)) return;
    if (lure && lure.candidate) {
      lure.candidate.state = 'flee';
      lure.candidate.fleeUntil = state.t + 2;
      lure.candidate = null;
    }
    if (lure) addRipple(lure.x, lure.y, { max: 32, life: 0.7, color: '#7ff8ff' });
    else addRipple(boat.x, boat.y, { max: 34, life: 0.7, color: '#7ff8ff' });
    lure = null;
    castAnim = null;
    setMode('idle');
    setStatus('已收回釣線 · 按住左鍵蓄力拋竿', '');
  }

  function catchFish() {
    if (!lure || !lure.candidate) return;
    const f = lure.candidate;
    const spec = f.spec;
    const weight = round2(rand(spec.weight[0], spec.weight[1]));
    const multiplier = spec.rarity === 'legendary' ? 1.35 : spec.rarity === 'rare' ? 1.15 : 1;
    const points = Math.round((spec.score + weight * 3.5) * multiplier);

    state.score += points;
    state.catches++;
    state.shake = Math.max(state.shake, 6);
    audio.catchFish();

    const cx = lure.x;
    const cy = lure.y;
    splash(cx, cy, 34, spec.color);
    addRipple(cx, cy, { max: 110, life: 1.5, color: spec.color, width: 2 });
    addRipple(cx, cy, { max: 70, life: 1.1, color: '#ffffff', width: 1 });
    for (let i = 0; i < 22; i++) {
      const a = rand(0, TAU);
      const sp = rand(20, 130);
      addParticle(cx, cy, {
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        color: Math.random() < 0.35 ? '#ffffff' : spec.color,
        size: rand(1, 3),
        life: rand(0.5, 1.4),
        kind: 'spark',
        gravity: 26,
      });
    }

    showCatchToast(spec, weight, points);

    f.state = 'removed';
    const memberIndex = f.school.members.indexOf(f);
    if (memberIndex >= 0) f.school.members.splice(memberIndex, 1);
    const index = fishList.indexOf(f);
    if (index >= 0) fishList.splice(index, 1);
    respawns.push({ school: f.school, at: state.t + rand(7, 12) });

    setMode('caught');
    setStatus(`釣獲 ${spec.name}！`, 'good');
    dom.reelPanel.hidden = true;
    lure = null;
    castAnim = null;
    state.pointerHeld = false;
    state.spaceHeld = false;
  }

  function snapLine() {
    const f = lure && lure.candidate;
    if (f) {
      f.state = 'flee';
      f.fleeUntil = state.t + rand(3, 5);
    }
    audio.snap();
    state.shake = Math.max(state.shake, 10);
    flashGlitch();
    if (lure) {
      splash(lure.x, lure.y, 26, '#ff5470');
      addRipple(lure.x, lure.y, { max: 90, life: 1.2, color: '#ff5470', width: 2 });
    }
    dom.reelPanel.hidden = true;
    setMode('lost');
    setStatus('線斷了！魚逃走了', 'danger');
    lure = null;
    castAnim = null;
    state.pointerHeld = false;
    state.spaceHeld = false;
  }

  function flashGlitch() {
    dom.glitch.classList.remove('active');
    void dom.glitch.offsetWidth;
    dom.glitch.classList.add('active');
    window.setTimeout(() => dom.glitch.classList.remove('active'), 450);
  }

  function showCatchToast(spec, weight, points) {
    const rarity = RARITY[spec.rarity];
    const serial = Math.floor(rand(0, 0xffff)).toString(16).toUpperCase().padStart(4, '0');
    dom.catchToast.style.setProperty('--rarity', rarity.color);
    dom.catchToast.innerHTML = `
      <div class="toast-rarity"><i></i>${rarity.label} // ${rarity.cn}</div>
      <div class="toast-main">
        <div class="toast-emblem"><span>◈</span></div>
        <div class="toast-name">
          <h3>${spec.name}</h3>
          <p>${spec.en} · ${spec.tag}</p>
        </div>
        <div class="toast-score"><small>+</small>${points}</div>
      </div>
      <div class="toast-foot">
        <span>WEIGHT ${weight.toFixed(2)} KG</span>
        <span>SPECIMEN #${serial}</span>
      </div>`;
    dom.catchToast.hidden = false;
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => {
      dom.catchToast.hidden = true;
    }, 4600);
  }
  /* ---------------------------------------------------------- */
  /* simulation                                                  */
  /* ---------------------------------------------------------- */

  function angleLerp(a, b, t) {
    let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a + d * t;
  }

  function updateBoat(dt) {
    let ix = 0;
    let iy = 0;
    if (state.mode === 'idle') {
      const k = state.keys;
      if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
      if (k.has('KeyW') || k.has('ArrowUp')) iy -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) iy += 1;
    }
    const moving = ix !== 0 || iy !== 0;
    const speed = 155;
    const targetVx = ix * speed;
    const targetVy = iy * speed;
    boat.vx = lerp(boat.vx, targetVx, Math.min(1, dt * 4.5));
    boat.vy = lerp(boat.vy, targetVy, Math.min(1, dt * 4.5));
    boat.x += boat.vx * dt;
    boat.y += boat.vy * dt;
    boat.x = clamp(boat.x, 64, W - 64);
    boat.y = clamp(boat.y, 86, H - 64);

    if (state.pointerActive) {
      const aimAngle = Math.atan2(state.aim.y - boat.y, state.aim.x - boat.x);
      boat.angle = angleLerp(boat.angle, aimAngle, Math.min(1, dt * 5));
    } else if (moving) {
      boat.angle = angleLerp(boat.angle, Math.atan2(boat.vy, boat.vx), Math.min(1, dt * 3));
    }

    boat.bob += dt;
    const sp = Math.hypot(boat.vx, boat.vy);
    if (sp > 16) {
      boat.wakeTimer = (boat.wakeTimer || 0) + dt;
      if (boat.wakeTimer > 0.13) {
        boat.wakeTimer = 0;
        const c = Math.cos(boat.angle);
        const s = Math.sin(boat.angle);
        addRipple(boat.x - c * 34, boat.y - s * 34, {
          max: 34 + sp * 0.16,
          life: 0.85,
          rate: 22,
          color: '#5feaff',
          width: 0.8,
        });
      }
    }
  }

  function updateFish(dt) {
    const margin = 54;
    for (const f of fishList) {
      const spec = f.spec;

      if (f.state === 'hooked') {
        const tension = state.tension / 100;
        const amp = 5 + tension * 16;
        f.x = lerp(f.x, lure.x + Math.cos(state.t * 7.5 + f.phase) * amp, Math.min(1, dt * 6));
        f.y = lerp(f.y, lure.y + Math.sin(state.t * 9.2 + f.phase * 1.3) * amp * 0.7, Math.min(1, dt * 6));
        f.angle = state.t * 5 + f.phase + Math.sin(state.t * 13) * 0.5;
        if (Math.random() < dt * 7) {
          bubbleTrail(f.x + rand(-8, 8), f.y + rand(-8, 8), spec.color, 1);
        }
        continue;
      }

      let fx = 0;
      let fy = 0;

      f.wander += dt * (0.5 + spec.speed * 0.003);
      const wa = f.wander + f.phase * 0.4;
      fx += Math.cos(wa) * 10;
      fy += Math.sin(wa * 1.17) * 10;

      const mates = f.school.members;
      let sepX = 0;
      let sepY = 0;
      let aliX = 0;
      let aliY = 0;
      let cohX = 0;
      let cohY = 0;
      let sepN = 0;
      let nearN = 0;
      const sepR = f.size * 2.1 + 9;
      const nearR = 84;

      for (const m of mates) {
        if (m === f || m.state === 'hooked') continue;
        const dx = f.x - m.x;
        const dy = f.y - m.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.001 && d2 < sepR * sepR) {
          const d = Math.sqrt(d2);
          sepX += (dx / d) * (1 - d / sepR);
          sepY += (dy / d) * (1 - d / sepR);
          sepN++;
        }
        if (d2 < nearR * nearR) {
          aliX += m.vx;
          aliY += m.vy;
          cohX += m.x;
          cohY += m.y;
          nearN++;
        }
      }

      if (sepN > 0) {
        fx += (sepX / sepN) * 190;
        fy += (sepY / sepN) * 190;
      }
      if (nearN > 0) {
        fx += ((aliX / nearN) - f.vx) * 0.22;
        fy += ((aliY / nearN) - f.vy) * 0.22;
        fx += ((cohX / nearN) - f.x) * 0.045;
        fy += ((cohY / nearN) - f.y) * 0.045;
      }

      if (f.x < margin) fx += (margin - f.x) * 2.4;
      if (f.x > W - margin) fx -= (f.x - (W - margin)) * 2.4;
      if (f.y < margin) fy += (margin - f.y) * 2.4;
      if (f.y > H - margin) fy -= (f.y - (H - margin)) * 2.4;

      if (f.state === 'flee') {
        if (lure) {
          const dx = f.x - lure.x;
          const dy = f.y - lure.y;
          const d = Math.hypot(dx, dy) || 1;
          fx += (dx / d) * 120;
          fy += (dy / d) * 120;
        }
        if (state.t > f.fleeUntil) {
          f.state = 'swim';
        }
      }

      if (f.state === 'interested' || f.state === 'biting') {
        const dx = lure.x - f.x;
        const dy = lure.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        const seekSpeed = Math.max(95, spec.speed * 1.9);
        const desired = d > 36 ? seekSpeed : seekSpeed * 0.25;
        f.vx = lerp(f.vx, (dx / d) * desired, Math.min(1, dt * 3.6));
        f.vy = lerp(f.vy, (dy / d) * desired, Math.min(1, dt * 3.6));
        if (d < 30) {
          f.nearT += dt;
          if (f.state === 'interested' && state.mode === 'waiting' && f.nearT > 0.3) {
            beginBite(f);
          }
        } else {
          f.nearT = Math.max(0, f.nearT - dt * 0.5);
        }
        if (Math.random() < dt * 2.4 && d < 70) {
          addRipple(f.x, f.y, { max: 22, life: 0.6, color: spec.color, width: 0.7 });
        }
      } else {
        f.vx += fx * dt;
        f.vy += fy * dt;
      }

      let sp = Math.hypot(f.vx, f.vy) || 0.001;
      let targetSpeed = spec.speed;
      if (f.state === 'flee') targetSpeed *= 1.7;
      if (f.state === 'interested' || f.state === 'biting') targetSpeed = Math.max(30, Math.hypot(f.vx, f.vy));
      if (f.state === 'swim') {
        const corrected = lerp(sp, targetSpeed, Math.min(1, dt * 1.4));
        f.vx = (f.vx / sp) * corrected;
        f.vy = (f.vy / sp) * corrected;
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.x < 30 || f.x > W - 30) {
        f.x = clamp(f.x, 30, W - 30);
        f.vx *= -0.6;
      }
      if (f.y < 44 || f.y > H - 30) {
        f.y = clamp(f.y, 44, H - 30);
        f.vy *= -0.6;
      }

      f.angle = angleLerp(f.angle, Math.atan2(f.vy, f.vx), Math.min(1, dt * 5.5));

      f.trailTimer += dt;
      if (f.trailTimer > 0.1) {
        f.trailTimer = 0;
        f.trail.push({ x: f.x, y: f.y });
        if (f.trail.length > 8) f.trail.shift();
      }
      if (Math.random() < dt * 0.16) {
        bubbleTrail(f.x, f.y, spec.color, 1);
      }
    }
  }
  function updateFishing(dt) {
    switch (state.mode) {
      case 'charging':
        state.chargePower = clamp((state.t - state.chargeStart) / 0.95, 0.14, 1);
        break;
      case 'casting':
        if (castAnim) {
          castAnim.t += dt;
          if (castAnim.t >= castAnim.dur) landCast();
        }
        break;
      case 'waiting':
        if (lure) {
          lure.bob += dt;
          if (state.t >= lure.pickAt) pickCandidate();
          if (state.t > (lure.nextRing || 0)) {
            lure.nextRing = state.t + rand(1.1, 2.2);
            addRipple(lure.x, lure.y, {
              max: 26,
              life: 0.9,
              rate: 16,
              color: '#7ff8ff',
              width: 0.6,
            });
          }
        }
        if (state.hintUntil && state.t > state.hintUntil) {
          state.hintUntil = 0;
          if (state.mode === 'waiting') setStatus('等待魚訊 · 注意浮標', '');
        }
        break;
      case 'bite':
        if (state.t - state.biteAt > 1.15) missBite(true);
        break;
      case 'reeling':
        updateReel(dt);
        break;
      case 'caught':
        if (state.t - state.modeAt > 1.35) {
          setMode('idle');
          setStatus('按住左鍵蓄力拋竿 · 尋找下一尾幻光', '');
        }
        break;
      case 'lost':
        if (state.t - state.modeAt > 1.4) {
          setMode('idle');
          setStatus('整理釣線… 按住左鍵再試一次', '');
        }
        break;
      default:
        break;
    }
  }

  function updateReel(dt) {
    if (!lure || !lure.candidate) {
      setMode('idle');
      dom.reelPanel.hidden = true;
      return;
    }
    const f = lure.candidate;
    const strength = f.spec.strength;
    const pulse = Math.pow(Math.max(0, Math.sin(state.t * (2.1 + strength * 0.55) + f.phase * 1.7)), 2);
    const pull = strength * (9 + 37 * pulse) + 3.2 * Math.sin(state.t * 6.4 + f.phase);
    const held = state.pointerHeld || state.spaceHeld;

    state.tension += ((held ? 27 : -46) + pull) * dt;
    state.tension = clamp(state.tension, 0, 100);
    if (state.tension >= 97) state.dangerT += dt;
    else state.dangerT = Math.max(0, state.dangerT - dt * 2.2);

    const safe = state.tension >= 32 && state.tension <= 82;
    if (held) {
      const rate = 12 + state.tension * 0.17 + (safe ? 4 : 0) - (state.tension > 90 ? 9 : 0);
      state.progress += rate * dt;
      state.progress = Math.max(0, state.progress - pulse * 1.3 * dt);
      if (state.t - state.reelTick > 0.115) {
        state.reelTick = state.t;
        audio.reelTick();
      }
      if (Math.random() < dt * 3.2) {
        bubbleTrail(lure.x + rand(-9, 9), lure.y + rand(-8, 8), f.spec.color, 1);
      }
    } else {
      state.progress = Math.max(0, state.progress - 2.1 * dt);
    }

    if (state.dangerT > 0.52 || state.tension >= 100) {
      snapLine();
      return;
    }
    if (state.progress >= 100) {
      catchFish();
    }
  }

  function updateEffects(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      if (p.kind === 'bubble') p.vy -= 12 * dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.life -= dt;
      r.r += r.rate * dt;
      if (r.life <= 0 || r.r > r.max) ripples.splice(i, 1);
    }
  }

  function updateRespawns() {
    for (let i = respawns.length - 1; i >= 0; i--) {
      const r = respawns[i];
      if (state.t < r.at) continue;
      respawns.splice(i, 1);
      const s = r.school;
      if (!schools.includes(s)) continue;
      const a = rand(0, TAU);
      const radius = rand(30, 90);
      const x = clamp(s.cx + Math.cos(a) * radius, 60, W - 60);
      const y = clamp(s.cy + Math.sin(a) * radius, 70, H - 60);
      addFish(s.key, s, x, y, rand(0, TAU));
      addRipple(x, y, { max: 28, life: 0.7, color: s.spec.color, width: 0.8 });
    }
  }

  function updateHud(dt) {
    state.shownScore = lerp(state.shownScore, state.score, Math.min(1, dt * 6));
    dom.score.textContent = padScore(state.shownScore);
    dom.catchCount.textContent = String(state.catches).padStart(2, '0');

    if (!dom.reelPanel.hidden) {
      const tension = clamp(state.tension, 0, 100);
      const progress = clamp(state.progress, 0, 100);
      dom.tensionFill.style.width = tension.toFixed(1) + '%';
      dom.tensionFill.classList.toggle('is-hot', tension > 84);
      dom.tensionVal.textContent = Math.round(tension) + '%';
      dom.progressFill.style.width = progress.toFixed(1) + '%';
      dom.progressVal.textContent = Math.round(progress) + '%';
    }
  }

  function update(dt) {
    state.t += dt;
    updateBoat(dt);
    updateFish(dt);
    updateFishing(dt);
    updateEffects(dt);
    updateRespawns();
    state.shake = Math.max(0, state.shake - dt * 24);
    updateHud(dt);
  }
  /* ---------------------------------------------------------- */
  /* rendering — water / ambience                                */
  /* ---------------------------------------------------------- */

  function drawWater(now) {
    const t = now * 0.001;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(4, 24, 42, 0.5)');
    grad.addColorStop(0.45, 'rgba(2, 13, 27, 0.47)');
    grad.addColorStop(1, 'rgba(0, 6, 15, 0.66)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.5, -H * 0.22, 0, W * 0.5, -H * 0.22, H * 1.05);
    glow.addColorStop(0, 'rgba(85, 225, 255, 0.1)');
    glow.addColorStop(0.5, 'rgba(44, 140, 190, 0.035)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // bathymetric grid
    const step = 118;
    const off = (t * 4) % step;
    ctx.strokeStyle = 'rgba(84, 226, 255, 0.026)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -off; x < W; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = -off * 0.55; y < H; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // drifting caustic filaments
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const yBase = H * (0.14 + i * 0.115);
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 34) {
        const y =
          yBase +
          Math.sin(x * 0.011 + t * 0.6 + i * 1.4) * (16 + i * 2) +
          Math.sin(x * 0.027 - t * 0.9 + i * 2.2) * 6;
        if (x < 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(92, 233, 255, ${0.033 + (i % 3) * 0.008})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();

    // slow scanning depth band
    const bandY = ((t * 26) % (H + 320)) - 160;
    const band = ctx.createLinearGradient(0, bandY, 0, bandY + 170);
    band.addColorStop(0, 'rgba(90, 240, 255, 0)');
    band.addColorStop(0.5, 'rgba(90, 240, 255, 0.028)');
    band.addColorStop(1, 'rgba(90, 240, 255, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, bandY, W, 170);

    // suspended data motes
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34; i++) {
      const speed = 7 + (i % 4) * 4;
      const x = (i * 197.3 + t * speed) % (W + 60) - 30;
      const y = (i * 113.7 + Math.sin(t * 0.5 + i) * 18 + H) % H;
      const a = 0.08 + (i % 5) * 0.018;
      ctx.fillStyle = `rgba(140, 250, 255, ${a})`;
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    ctx.restore();
  }

  function drawRipples() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of ripples) {
      const life = Math.max(0, r.life / r.maxLife);
      const alpha = life * 0.55;
      if (alpha <= 0.01) continue;
      ctx.strokeStyle = rgba(r.color, alpha);
      ctx.lineWidth = Math.max(0.4, r.width * (0.4 + life * 0.8));
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      const life = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'bubble') {
        ctx.strokeStyle = rgba(p.color, life * 0.55);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + (1 - life) * 0.7), 0, TAU);
        ctx.stroke();
      } else {
        ctx.strokeStyle = rgba(p.color, life * 0.85);
        ctx.lineWidth = p.size * 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.018, p.y - p.vy * 0.018);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  /* ---------------------------------------------------------- */
  /* rendering — fish                                            */
  /* ---------------------------------------------------------- */

  function drawFish(now) {
    const t = now * 0.001;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of fishList) {
      if (f.trail.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < f.trail.length; i++) {
        const p = f.trail[i];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = rgba(f.spec.color, f.state === 'hooked' ? 0.2 : 0.11);
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();

    for (const f of fishList) {
      drawOneFish(f, t);
    }
  }

  function drawOneFish(f, t) {
    const spec = f.spec;
    const s = f.size;
    const wag = Math.sin(t * (5.5 + spec.speed * 0.03) + f.phase);

    ctx.save();
    ctx.translate(f.x + 5, f.y + 9);
    ctx.rotate(f.angle);
    ctx.fillStyle = 'rgba(0, 7, 14, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 1.55, s * 0.62, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(f.x, f.y + Math.sin(t * 1.6 + f.phase) * 1.1);
    ctx.rotate(f.angle);
    if (f.state === 'hooked') ctx.rotate(Math.sin(t * 17) * 0.22);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const glow = spec.rarity === 'rare' || spec.rarity === 'legendary' || f.state === 'hooked';
    if (glow) {
      ctx.shadowColor = spec.color;
      ctx.shadowBlur = f.state === 'hooked' ? 18 : 12;
    }

    ctx.fillStyle = rgba(spec.color, f.state === 'hooked' ? 0.32 : 0.15);
    ctx.strokeStyle = rgba(spec.color, 0.9);
    ctx.lineWidth = 1.15;

    switch (spec.shape) {
      case 'puffer': shapePuffer(f, spec, t, wag); break;
      case 'eel': shapeEel(f, spec, t, wag); break;
      case 'ray': shapeRay(f, spec, t, wag); break;
      case 'tuna': shapeTuna(f, spec, t, wag); break;
      case 'koi': shapeKoi(f, spec, t, wag); break;
      case 'leviathan': shapeLeviathan(f, spec, t, wag); break;
      default: shapeFish(f, spec, t, wag); break;
    }

    if (f.state === 'hooked') {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, s * 1.9 + Math.sin(t * 12) * 1.5, 0, TAU);
      ctx.stroke();
    }

    ctx.restore();
  }

  function shapeFish(f, spec, t, wag) {
    const s = f.size;
    const L = s * 1.65;
    const B = s * 0.6;

    ctx.beginPath();
    ctx.moveTo(-L * 0.68, 0);
    ctx.lineTo(-L * 1.16, -B * 1.6 + wag * 2);
    ctx.lineTo(-L * 0.96, 0);
    ctx.lineTo(-L * 1.16, B * 1.6 + wag * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, L, B, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = rgba(spec.color, 0.3);
    ctx.beginPath();
    ctx.moveTo(-L * 0.18, -B * 0.85);
    ctx.quadraticCurveTo(L * 0.12, -B * 2.05, L * 0.5, -B * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(spec.accent, 0.36);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-L * 0.45, 0);
    ctx.quadraticCurveTo(0, B * 0.35, L * 0.6, 0);
    ctx.stroke();

    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(L * 0.55, -B * 0.3, Math.max(1, s * 0.19), 0, TAU);
    ctx.fill();

    if (spec.tag === '發光型') {
      ctx.strokeStyle = rgba(spec.accent, 0.35);
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(L * 0.75, -B * 0.6);
      ctx.quadraticCurveTo(L * 1.1, -B * 1.8, L * 0.85, -B * 2.1);
      ctx.stroke();
      ctx.fillStyle = rgba(spec.accent, 0.9);
      ctx.beginPath();
      ctx.arc(L * 0.85, -B * 2.1, 1.3, 0, TAU);
      ctx.fill();
    }
  }

  function shapePuffer(f, spec, t, wag) {
    const s = f.size;
    const r = s * 1.02;

    ctx.beginPath();
    ctx.moveTo(-r * 0.75, 0);
    ctx.lineTo(-r * 1.35, -r * 0.55 + wag * 2);
    ctx.lineTo(-r * 1.22, 0);
    ctx.lineTo(-r * 1.35, r * 0.55 + wag * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = rgba(spec.color, 0.62);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + wag * 0.03;
      const len = r * (1.22 + (i % 2) * 0.18);
      ctx.moveTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    }
    ctx.stroke();

    ctx.fillStyle = rgba(spec.color, 0.16);
    ctx.strokeStyle = rgba(spec.color, 0.9);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = rgba(spec.accent, 0.55);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.8 + f.phase;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 1.1, 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(r * 0.55, -r * 0.3, Math.max(1, s * 0.17), 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(spec.accent, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(r * 0.86, 0, r * 0.24, -0.7, 0.7);
    ctx.stroke();
  }

  function shapeEel(f, spec, t, wag) {
    const s = f.size;
    const L = s * 2.9;

    ctx.strokeStyle = rgba(spec.color, 0.2);
    ctx.lineWidth = s * 0.92;
    ctx.beginPath();
    for (let i = 0; i <= 9; i++) {
      const k = i / 9;
      const x = L * (0.52 - k * 1.5);
      const y = Math.sin(t * 8 + f.phase + i * 0.82) * s * 0.5 * (0.2 + k * 0.9) + wag * s * 0.12;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.strokeStyle = rgba(spec.accent, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 9; i++) {
      const k = i / 9;
      const x = L * (0.52 - k * 1.5);
      const y = Math.sin(t * 8 + f.phase + i * 0.82) * s * 0.5 * (0.2 + k * 0.9) + wag * s * 0.12;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    const headX = L * 0.52;
    const headY = Math.sin(t * 8 + f.phase) * s * 0.12 + wag * s * 0.12;
    ctx.fillStyle = rgba(spec.color, 0.3);
    ctx.strokeStyle = rgba(spec.color, 0.9);
    ctx.beginPath();
    ctx.ellipse(headX, headY, s * 0.62, s * 0.46, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(headX + s * 0.24, headY - s * 0.17, 1.2, 0, TAU);
    ctx.fill();
  }

  function shapeRay(f, spec, t, wag) {
    const s = f.size;
    const len = s * 1.55;
    const span = s * 1.85;
    const flap = Math.sin(t * 2.7 + f.phase) * s * 0.2;

    ctx.beginPath();
    ctx.moveTo(len, 0);
    ctx.quadraticCurveTo(s * 0.3, -span * 0.6 + flap, -len * 0.55, -span * 0.52 + flap);
    ctx.quadraticCurveTo(-len * 0.2, 0, -len * 0.55, span * 0.52 + flap);
    ctx.quadraticCurveTo(s * 0.3, span * 0.6 + flap, len, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = rgba(spec.color, 0.55);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, 0);
    ctx.quadraticCurveTo(-len * 1.2, wag * 7, -len * 1.85, wag * 12);
    ctx.stroke();

    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(len * 0.42, -s * 0.18, 1.4, 0, TAU);
    ctx.arc(len * 0.42, s * 0.18, 1.4, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(spec.accent, 0.28);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(len * 0.8, 0);
    ctx.lineTo(len * 0.4, 0);
    ctx.stroke();
  }

  function shapeTuna(f, spec, t, wag) {
    const s = f.size;
    const L = s * 1.85;
    const B = s * 0.7;

    ctx.beginPath();
    ctx.moveTo(-L * 0.75, 0);
    ctx.lineTo(-L * 1.3, -B * 1.5 + wag * 2);
    ctx.lineTo(-L * 1.08, 0);
    ctx.lineTo(-L * 1.3, B * 1.5 + wag * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(L, 0);
    ctx.bezierCurveTo(L * 0.55, -B, -L * 0.4, -B * 0.92, -L * 0.78, 0);
    ctx.bezierCurveTo(-L * 0.4, B * 0.92, L * 0.55, B, L, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = rgba(spec.accent, 0.22);
    ctx.beginPath();
    ctx.moveTo(-L * 0.1, -B * 0.85);
    ctx.quadraticCurveTo(L * 0.15, -B * 1.9, L * 0.45, -B * 0.8);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(spec.accent, 0.35);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(L * 0.15, -B * 0.35);
    ctx.lineTo(-L * 0.5, -B * 0.2);
    ctx.stroke();

    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(L * 0.62, -B * 0.24, Math.max(1.1, s * 0.16), 0, TAU);
    ctx.fill();
  }

  function shapeKoi(f, spec, t, wag) {
    const s = f.size;
    const L = s * 1.7;
    const B = s * 0.62;

    ctx.beginPath();
    ctx.moveTo(-L * 0.55, 0);
    ctx.bezierCurveTo(-L * 1.0, -B * 1.4 + wag * 4, -L * 1.55, -B * 2.2, -L * 1.9, -B * 0.3 + wag * 7);
    ctx.bezierCurveTo(-L * 1.5, B * 0.5, -L * 1.05, B * 1.2, -L * 0.55, 0);
    ctx.closePath();
    ctx.fillStyle = rgba(spec.color, 0.22);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, L, B, 0, 0, TAU);
    ctx.fillStyle = rgba(spec.color, 0.18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = rgba(spec.accent, 0.55);
    ctx.beginPath();
    ctx.arc(-L * 0.2, -B * 0.12, B * 0.42, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba(spec.color, 0.8);
    ctx.beginPath();
    ctx.arc(L * 0.2, B * 0.14, B * 0.3, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(spec.accent, 0.28);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-L * 0.3, -B * 0.5);
    ctx.quadraticCurveTo(-L * 0.9, -B * 0.9, -L * 1.3, -B * 0.6 + wag * 3);
    ctx.stroke();

    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(L * 0.58, -B * 0.28, Math.max(1, s * 0.17), 0, TAU);
    ctx.fill();
  }

  function shapeLeviathan(f, spec, t, wag) {
    const s = f.size;
    const L = s * 2.5;
    const B = s * 0.8;

    const aura = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, s * 3.2);
    aura.addColorStop(0, rgba(spec.color, 0.2));
    aura.addColorStop(0.55, rgba(spec.color, 0.055));
    aura.addColorStop(1, rgba(spec.color, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, s * 3.2, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-L * 0.7, 0);
    ctx.lineTo(-L * 1.35, -B * 1.8 + wag * 3);
    ctx.lineTo(-L * 1.08, 0);
    ctx.lineTo(-L * 1.35, B * 1.8 + wag * 3);
    ctx.closePath();
    ctx.fillStyle = rgba(spec.color, 0.2);
    ctx.fill();
    ctx.strokeStyle = rgba(spec.color, 0.9);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const x = -L * 0.5 + i * (L * 0.2);
      ctx.beginPath();
      ctx.moveTo(x - s * 0.22, -B * 0.6);
      ctx.lineTo(x + s * 0.1, -B * (1.4 + (i % 2) * 0.5));
      ctx.lineTo(x + s * 0.3, -B * 0.55);
      ctx.closePath();
      ctx.fillStyle = rgba(spec.color, 0.45);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(L, 0);
    ctx.bezierCurveTo(L * 0.55, -B * 1.15, -L * 0.35, -B * 1.0, -L * 0.8, 0);
    ctx.bezierCurveTo(-L * 0.35, B * 1.0, L * 0.55, B * 1.15, L, 0);
    ctx.closePath();
    ctx.fillStyle = rgba(spec.color, 0.18);
    ctx.fill();
    ctx.strokeStyle = rgba(spec.color, 0.95);
    ctx.stroke();

    ctx.strokeStyle = rgba(spec.accent, 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L * 0.8, 0);
    ctx.quadraticCurveTo(L * 0.2, B * 0.35, -L * 0.5, 0);
    ctx.stroke();

    ctx.fillStyle = '#fff0f2';
    ctx.beginPath();
    ctx.ellipse(L * 0.58, -B * 0.3, s * 0.1, s * 0.06, 0, 0, TAU);
    ctx.ellipse(L * 0.58, B * 0.3, s * 0.1, s * 0.06, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.arc(L * 0.6, -B * 0.3, s * 0.045, 0, TAU);
    ctx.arc(L * 0.6, B * 0.3, s * 0.045, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(spec.accent, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L * 0.92, 0);
    ctx.lineTo(L * 0.7, 0);
    ctx.stroke();
  }
  /* ---------------------------------------------------------- */
  /* rendering — boat / line / lure / aim                        */
  /* ---------------------------------------------------------- */

  function drawBoat(now) {
    const t = now * 0.001;
    ctx.save();
    ctx.translate(boat.x, boat.y + Math.sin(boat.bob * 1.7) * 1.2);

    const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 104);
    aura.addColorStop(0, 'rgba(80, 245, 255, 0.14)');
    aura.addColorStop(0.45, 'rgba(30, 160, 200, 0.05)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 104, 0, TAU);
    ctx.fill();

    ctx.rotate(boat.angle);

    ctx.fillStyle = 'rgba(0, 4, 10, 0.5)';
    ctx.beginPath();
    ctx.ellipse(2, 7, 48, 15, 0, 0, TAU);
    ctx.fill();

    const hull = ctx.createLinearGradient(-44, 0, 46, 0);
    hull.addColorStop(0, '#06121f');
    hull.addColorStop(0.55, '#0a2437');
    hull.addColorStop(1, '#0d3047');
    ctx.beginPath();
    ctx.moveTo(47, 0);
    ctx.bezierCurveTo(36, -17, 12, -19, -27, -12);
    ctx.lineTo(-43, -5);
    ctx.lineTo(-45, 0);
    ctx.lineTo(-43, 5);
    ctx.lineTo(-27, 12);
    ctx.bezierCurveTo(12, 19, 36, 17, 47, 0);
    ctx.closePath();
    ctx.fillStyle = hull;
    ctx.fill();
    ctx.strokeStyle = 'rgba(92, 240, 255, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(35, 0);
    ctx.bezierCurveTo(26, -12, 8, -13, -25, -8);
    ctx.lineTo(-35, -3);
    ctx.lineTo(-36, 3);
    ctx.lineTo(-25, 8);
    ctx.bezierCurveTo(8, 13, 26, 12, 35, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(8, 34, 50, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(75, 243, 255, 0.18)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.fillStyle = 'rgba(3, 13, 22, 0.95)';
    ctx.strokeStyle = 'rgba(75, 243, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(-13, -8, 22, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `rgba(100, 250, 255, ${0.45 + Math.sin(t * 2.4) * 0.1})`;
    ctx.fillRect(-8, -5, 11, 10);

    ctx.strokeStyle = 'rgba(75, 243, 255, 0.3)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.lineTo(-2, 4);
    ctx.moveTo(2, -4);
    ctx.lineTo(2, 4);
    ctx.stroke();

    // antenna
    ctx.strokeStyle = 'rgba(140, 240, 255, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-25, -6);
    ctx.lineTo(-34, -14);
    ctx.stroke();
    const blink = 0.35 + Math.max(0, Math.sin(t * 3.2)) * 0.65;
    ctx.fillStyle = `rgba(255, 80, 140, ${blink})`;
    ctx.shadowColor = '#ff4d8c';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(-34, -14, 1.8, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;

    // rod
    ctx.strokeStyle = 'rgba(160, 245, 255, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ROD_BASE.x, ROD_BASE.y);
    ctx.quadraticCurveTo(33, 7, ROD_TIP.x, ROD_TIP.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 63, 216, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(ROD_BASE.x + 2, ROD_BASE.y + 1);
    ctx.quadraticCurveTo(33, 8, ROD_TIP.x, ROD_TIP.y + 0.8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(120, 250, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(ROD_BASE.x, ROD_BASE.y, 4.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 250, 255, 0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();

    // rod tip glow (world space, to sit on top)
    const tip = rodTip();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(140, 250, 255, 0.9)';
    ctx.shadowColor = '#6ff7ff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 1.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawFishingLine(now) {
    if (!['casting', 'waiting', 'bite', 'reeling'].includes(state.mode)) return;
    const tip = rodTip();
    let hx = 0;
    let hy = 0;
    if (state.mode === 'casting' && castAnim) {
      const k = clamp(castAnim.t / castAnim.dur, 0, 1);
      const e = 1 - Math.pow(1 - k, 2);
      hx = lerp(castAnim.from.x, castAnim.to.x, e);
      hy = lerp(castAnim.from.y, castAnim.to.y, e);
    } else if (lure) {
      hx = lure.x;
      hy = lure.y;
    } else {
      return;
    }

    const tension = state.mode === 'reeling' ? state.tension / 100 : 0.1;
    const d = Math.hypot(hx - tip.x, hy - tip.y) || 1;
    const sag = state.mode === 'casting' ? 6 : (1 - tension) * Math.min(40, d * 0.12) + 6;
    const nx = -(hy - tip.y) / d;
    const ny = (hx - tip.x) / d;
    const cx = (tip.x + hx) / 2 + nx * sag;
    const cy = (tip.y + hy) / 2 + ny * sag;

    const hot = state.mode === 'reeling' && state.tension > 84;
    ctx.save();
    ctx.strokeStyle = hot ? 'rgba(255, 84, 112, 0.85)' : 'rgba(130, 246, 255, 0.6)';
    ctx.lineWidth = hot ? 1.4 : 1;
    ctx.shadowColor = hot ? '#ff5470' : '#7ff8ff';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(cx, cy, hx, hy);
    ctx.stroke();
    ctx.restore();

    if (state.mode === 'casting') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(220, 255, 255, 0.95)';
      ctx.shadowColor = '#6ff7ff';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(hx, hy, 2.6, 0, TAU);
      ctx.fill();
      ctx.restore();
      if (Math.random() < 0.55) {
        addParticle(hx + rand(-2, 2), hy + rand(-2, 2), {
          vx: rand(-14, 14),
          vy: rand(-14, 14),
          size: rand(0.8, 2),
          life: rand(0.2, 0.5),
          color: '#9ffcff',
          kind: 'spark',
          drag: 0.93,
        });
      }
    }
  }

  function drawLure(now) {
    if (!lure) return;
    if (!['waiting', 'bite', 'reeling'].includes(state.mode)) return;
    const t = now * 0.001;
    const biting = state.mode === 'bite';
    const dip = biting ? Math.sin((state.t - state.biteAt) * 28) * 3.5 : 0;
    const bob = Math.sin(lure.bob * 2.4) * 1.4;
    const x = lure.x;
    const y = lure.y + bob + dip;
    const color = biting ? '#ffd36b' : '#79f9ff';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const aura = ctx.createRadialGradient(x, y, 1, x, y, biting ? 42 : 28);
    aura.addColorStop(0, rgba(color, biting ? 0.3 : 0.16));
    aura.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y, biting ? 42 : 28, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(color, biting ? 0.75 : 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 9 + Math.sin(t * 3) * 1.5, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = 'rgba(230, 255, 255, 0.95)';
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(color, 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.lineTo(x - 4, y);
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + 8, y);
    ctx.stroke();
    ctx.restore();

    if (biting) {
      const remain = clamp(1 - (state.t - state.biteAt) / 1.15, 0, 1);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 211, 107, ${0.35 + remain * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 12 + remain * 34, -Math.PI / 2, -Math.PI / 2 + TAU * remain);
      ctx.stroke();
      ctx.restore();

      const pop = 1 + Math.sin(t * 18) * 0.08;
      ctx.save();
      ctx.translate(x, y - 34);
      ctx.scale(pop, pop);
      ctx.fillStyle = 'rgba(5, 16, 26, 0.85)';
      ctx.strokeStyle = '#ffd36b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(11, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-11, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe8a8';
      ctx.font = '700 13px "Cascadia Mono", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    }
  }

  function drawAim(now) {
    if (!state.pointerActive) return;
    if (state.mode !== 'idle' && state.mode !== 'charging') return;
    const t = now * 0.001;
    const charging = state.mode === 'charging';
    const power = charging ? state.chargePower : 0;

    if (charging) {
      const target = computeTarget(power);
      const tip = rodTip();
      const hot = power > 0.72;
      const color = hot ? '#ffc857' : '#6ff7ff';

      ctx.save();
      ctx.setLineDash([2, 9]);
      ctx.lineDashOffset = -t * 26;
      ctx.strokeStyle = rgba(color, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      const d = Math.hypot(target.x - tip.x, target.y - tip.y) || 1;
      const nx = -(target.y - tip.y) / d;
      const ny = (target.x - tip.x) / d;
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo(
        (tip.x + target.x) / 2 + nx * 10,
        (tip.y + target.y) / 2 + ny * 10,
        target.x,
        target.y
      );
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(target.x, target.y);
      ctx.strokeStyle = rgba(color, 0.8);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 30, -Math.PI / 2 + TAU * power, -Math.PI / 2 + TAU);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + t * 0.25;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
        ctx.lineTo(Math.cos(a) * 39, Math.sin(a) * 39);
        ctx.strokeStyle = rgba(color, 0.5);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(color, 0.9);
      ctx.font = '700 8px "Cascadia Mono", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(power * 100)}%`, 0, 49);
      ctx.restore();
    } else {
      const x = state.aim.x;
      const y = state.aim.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 0.35);
      ctx.strokeStyle = 'rgba(120, 246, 255, 0.5)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
        ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 3.4, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function render(now) {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (state.shake > 0.15) {
      ctx.translate(rand(-1, 1) * state.shake, rand(-1, 1) * state.shake);
    }
    drawWater(now);
    drawRipples();
    drawFish(now);
    drawFishingLine(now);
    drawLure(now);
    drawBoat(now);
    drawParticles();
    drawAim(now);
    ctx.restore();
  }
  /* ---------------------------------------------------------- */
  /* sonar                                                       */
  /* ---------------------------------------------------------- */

  function drawSonar(now) {
    const c = sonarCtx;
    const S = sonarCanvas.width;
    const cx = S / 2;
    const cy = S / 2;
    const R = S * 0.455;

    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath();
    c.arc(cx, cy, R, 0, TAU);
    c.clip();

    const bg = c.createRadialGradient(cx, cy, 0, cx, cy, R);
    bg.addColorStop(0, 'rgba(4, 24, 40, 0.94)');
    bg.addColorStop(0.7, 'rgba(2, 13, 24, 0.96)');
    bg.addColorStop(1, 'rgba(1, 7, 14, 0.98)');
    c.fillStyle = bg;
    c.fillRect(0, 0, S, S);

    c.strokeStyle = 'rgba(75, 243, 255, 0.13)';
    c.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      c.beginPath();
      c.arc(cx, cy, (R * i) / 3, 0, TAU);
      c.stroke();
    }
    c.strokeStyle = 'rgba(75, 243, 255, 0.07)';
    c.beginPath();
    c.moveTo(cx - R, cy);
    c.lineTo(cx + R, cy);
    c.moveTo(cx, cy - R);
    c.lineTo(cx, cy + R);
    c.stroke();

    const sweep = (now * 0.00062) % TAU;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const a0 = sweep - i * 0.05;
      const a1 = a0 - 0.055;
      c.fillStyle = `rgba(90, 244, 255, ${0.038 * (1 - i / 26)})`;
      c.beginPath();
      c.moveTo(cx, cy);
      c.arc(cx, cy, R, a1, a0);
      c.closePath();
      c.fill();
    }
    c.strokeStyle = 'rgba(120, 250, 255, 0.4)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R);
    c.stroke();
    c.restore();

    const range = Math.max(W, H) * 0.92;
    for (const f of fishList) {
      const dx = f.x - boat.x;
      const dy = f.y - boat.y;
      if (Math.hypot(dx, dy) > range) continue;
      const px = cx + (dx / range) * R;
      const py = cy + (dy / range) * R;
      const isTarget = lure && lure.candidate === f;
      c.fillStyle = rgba(f.spec.color, isTarget ? 1 : 0.52);
      c.beginPath();
      c.arc(px, py, f.size > 15 ? 2.5 : 1.7, 0, TAU);
      c.fill();
      if (isTarget) {
        c.strokeStyle = rgba(f.spec.color, 0.65);
        c.lineWidth = 1;
        c.beginPath();
        c.arc(px, py, 5.5 + Math.sin(now * 0.008) * 1.2, 0, TAU);
        c.stroke();
      }
    }

    if (lure) {
      const dx = lure.x - boat.x;
      const dy = lure.y - boat.y;
      const px = cx + (dx / range) * R;
      const py = cy + (dy / range) * R;
      c.save();
      c.translate(px, py);
      c.rotate(Math.PI / 4);
      c.fillStyle = state.mode === 'bite' ? '#ffd36b' : '#ff3fd8';
      c.shadowColor = c.fillStyle;
      c.shadowBlur = 8;
      c.fillRect(-3, -3, 6, 6);
      c.restore();
    }

    c.restore();

    c.strokeStyle = 'rgba(75, 243, 255, 0.5)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(cx, cy, R, 0, TAU);
    c.stroke();

    c.strokeStyle = 'rgba(75, 243, 255, 0.28)';
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU;
      const len = i % 3 === 0 ? 8 : 4;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * (R + 2), cy + Math.sin(a) * (R + 2));
      c.lineTo(cx + Math.cos(a) * (R + 2 + len), cy + Math.sin(a) * (R + 2 + len));
      c.stroke();
    }

    c.save();
    c.translate(cx, cy);
    c.rotate(boat.angle);
    c.fillStyle = 'rgba(180, 255, 255, 0.95)';
    c.shadowColor = '#6ff7ff';
    c.shadowBlur = 8;
    c.beginPath();
    c.moveTo(8, 0);
    c.lineTo(-5, -4.5);
    c.lineTo(-2, 0);
    c.lineTo(-5, 4.5);
    c.closePath();
    c.fill();
    c.restore();

    c.fillStyle = 'rgba(126, 157, 176, 0.55)';
    c.font = '700 8px "Cascadia Mono", "Consolas", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('N', cx, cy - R + 7);
  }

  /* ---------------------------------------------------------- */
  /* input                                                       */
  /* ---------------------------------------------------------- */

  function strikeBite() {
    if (state.mode !== 'bite' || !lure || !lure.candidate) return;
    if (state.t - state.biteAt <= 1.15) startReel(lure.candidate);
    else missBite(true);
  }

  function earlyStrike() {
    if (!lure) return;
    setStatus('還沒有魚訊… 再耐心等一下', 'danger');
    state.hintUntil = state.t + 1.4;
    addRipple(lure.x, lure.y, { max: 34, life: 0.7, color: '#ffc857', width: 1 });
  }

  function primaryPress(source) {
    if (state.mode === 'intro') return;
    audio.unlock();
    if (state.mode === 'idle') {
      beginCharge();
    } else if (state.mode === 'bite') {
      strikeBite();
    } else if (state.mode === 'waiting') {
      earlyStrike();
    }
  }

  function primaryRelease(source) {
    if (state.mode === 'charging') releaseCast();
  }

  window.addEventListener('pointermove', (e) => {
    state.aim.x = e.clientX;
    state.aim.y = e.clientY;
    state.pointerActive = true;
  }, { passive: true });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    state.aim.x = e.clientX;
    state.aim.y = e.clientY;
    state.pointerActive = true;
    state.pointerHeld = true;
    primaryPress('pointer');
    if (state.mode === 'bite') e.preventDefault();
  });

  window.addEventListener('pointerup', (e) => {
    state.pointerHeld = false;
    primaryRelease('pointer');
  });

  window.addEventListener('pointercancel', () => {
    state.pointerHeld = false;
    if (state.mode === 'charging') retrieveLine();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (state.mode === 'intro') {
        startGame();
        return;
      }
      if (!e.repeat) {
        state.spaceHeld = true;
        primaryPress('key');
      }
      return;
    }
    if (e.code === 'Enter' && state.mode === 'intro') {
      startGame();
      return;
    }
    if (e.code === 'KeyQ' && !e.repeat) {
      retrieveLine();
      return;
    }
    state.keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      state.spaceHeld = false;
      primaryRelease('key');
      return;
    }
    state.keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    state.keys.clear();
    state.pointerHeld = false;
    state.spaceHeld = false;
    if (state.mode === 'charging') retrieveLine();
  });

  dom.soundBtn.addEventListener('click', () => {
    audio.unlock();
    audio.setMuted(!audio.muted);
    dom.soundBtn.classList.toggle('is-muted', audio.muted);
    dom.soundBtn.setAttribute('aria-pressed', String(!audio.muted));
  });

  function startGame() {
    if (state.mode !== 'intro') return;
    audio.unlock();
    dom.intro.classList.add('is-hidden');
    setMode('idle');
    setStatus('按住左鍵蓄力拋竿 · 或按 SPACE', '');
    dom.startBtn.blur();
    splash(boat.x, boat.y + 20, 10, '#7ff8ff');
  }

  dom.startBtn.addEventListener('click', startGame);

  /* ---------------------------------------------------------- */
  /* main loop                                                   */
  /* ---------------------------------------------------------- */

  let lastFrame = 0;

  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) {
      lastFrame = now;
      return;
    }
    if (!lastFrame) lastFrame = now;
    let dt = (now - lastFrame) / 1000;
    lastFrame = now;
    dt = Math.min(dt, 0.05);
    update(dt);
    render(now);

    if (now - state.lastSonar > 72) {
      state.lastSonar = now;
      drawSonar(now);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lastFrame = performance.now();
  });

  resize();
  glyphs.start();
  drawSonar(performance.now());
  requestAnimationFrame(loop);
})();
