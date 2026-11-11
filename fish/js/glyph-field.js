/* ============================================================
   NEON TIDE — animated glyph field
   A field of random numerals / glyphs whose colour and brightness
   are driven by two travelling wave centres. The interference
   produces moiré-like rings and impossible shapes that slowly morph.
   ============================================================ */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const GLYPHS =
    '000111222333444555666777888999' +
    '0123456789<>[]{}()/\\|=+*-:;!?#$%&@^~' +
    'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ';
  const LEVEL_ALPHA = [0.62, 0.86, 1];
  const GROUPS = 11;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const glyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];

  class GlyphField {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.cells = [];
      this.groups = Array.from({ length: GROUPS }, () => []);
      this.time = 10 + Math.random() * 20;
      this.acc = 0;
      this.last = 0;
      this.lastDraw = 0;
      this.shuffleAcc = 0;
      this.nextTear = 5;
      this.tear = null;
      this.pointer = { x: 0.5, y: 0.5 };
      this.pointerTarget = { x: 0.5, y: 0.5 };
      this.W = 0;
      this.H = 0;
      this.resizeQueued = false;

      this.frame = this.frame.bind(this);
      this.resize = this.resize.bind(this);

      window.addEventListener('resize', () => {
        if (this.resizeQueued) return;
        this.resizeQueued = true;
        requestAnimationFrame(() => {
          this.resizeQueued = false;
          this.resize();
        });
      });

      window.addEventListener('pointermove', (e) => {
        this.pointerTarget.x = e.clientX / Math.max(1, this.W);
        this.pointerTarget.y = e.clientY / Math.max(1, this.H);
      }, { passive: true });

      this.resize();
      this.draw();
    }

    resize() {
      this.W = window.innerWidth;
      this.H = window.innerHeight;
      const small = this.W < 700;
      const quality = Math.min(window.devicePixelRatio || 1, 1.6) * (small ? 1 : 0.85);

      this.canvas.width = Math.max(1, Math.round(this.W * quality));
      this.canvas.height = Math.max(1, Math.round(this.H * quality));
      this.canvas.style.width = this.W + 'px';
      this.canvas.style.height = this.H + 'px';
      this.ctx.setTransform(quality, 0, 0, quality, 0, 0);

      this.cellW = small ? 16 : 19;
      this.cellH = small ? 22 : 25;
      this.fontSize = small ? 12 : 14;

      const bg = this.ctx.createLinearGradient(0, 0, 0, this.H);
      bg.addColorStop(0, '#020a15');
      bg.addColorStop(0.52, '#010710');
      bg.addColorStop(1, '#010409');
      this.bg = bg;

      this.build();
    }

    build() {
      const cols = Math.ceil(this.W / this.cellW) + 1;
      const rows = Math.ceil(this.H / this.cellH) + 1;
      const cells = [];
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          cells.push({
            x: col * this.cellW + this.cellW * 0.5,
            y: row * this.cellH + this.cellH * 0.5,
            ch: glyph(),
            seed: Math.random() * TAU,
          });
        }
      }
      this.cells = cells;
      this.groups.forEach((g) => (g.length = 0));
    }

    start() {
      if (!this.last) this.last = performance.now();
      requestAnimationFrame(this.frame);
    }

    frame(now) {
      requestAnimationFrame(this.frame);
      if (document.hidden) {
        this.last = now;
        return;
      }
      if (!this.last) this.last = now;
      this.acc += now - this.last;
      this.last = now;
      const interval = 1000 / 27;
      if (this.acc < interval) return;
      const dt = Math.min(this.acc / 1000, 0.1);
      this.acc = 0;
      this.update(dt);
      this.draw();
    }

    update(dt) {
      this.time += dt;
      this.pointer.x += (this.pointerTarget.x - this.pointer.x) * Math.min(1, dt * 2.2);
      this.pointer.y += (this.pointerTarget.y - this.pointer.y) * Math.min(1, dt * 2.2);

      // randomly mutate a slice of the field every beat
      this.shuffleAcc += dt;
      if (this.shuffleAcc > 0.085) {
        this.shuffleAcc = 0;
        const count = Math.floor(this.cells.length * 0.085);
        for (let i = 0; i < count; i++) {
          const cell = this.cells[(Math.random() * this.cells.length) | 0];
          cell.ch = glyph();
        }
      }

      // occasional horizontal signal tear
      if (this.time > this.nextTear) {
        this.tear = {
          y: Math.random() * this.H,
          h: 6 + Math.random() * 18,
          offset: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 14),
          until: this.time + 0.13,
        };
        this.nextTear = this.time + 3.5 + Math.random() * 7;
      }
      if (this.tear && this.time > this.tear.until) this.tear = null;
    }

    draw() {
      const ctx = this.ctx;
      const t = this.time;
      const W = this.W;
      const H = this.H;
      const minDim = Math.max(320, Math.min(W, H));

      ctx.fillStyle = this.bg;
      ctx.fillRect(0, 0, W, H);

      const px = (this.pointer.x - 0.5) * 0.75;
      const py = (this.pointer.y - 0.5) * 0.75;

      const c1x = Math.cos(t * 0.5) * 0.34 + px * 0.55;
      const c1y = Math.sin(t * 0.42) * 0.28 + py * 0.55;
      const c2x = Math.cos(t * 0.33 + 2.1) * 0.4 - px * 0.35;
      const c2y = Math.sin(t * 0.51 + 1.3) * 0.32 - py * 0.35;

      const groups = this.groups;
      for (let i = 0; i < groups.length; i++) groups[i].length = 0;

      const tear = this.tear;
      const cells = this.cells;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const nx = (cell.x - W * 0.5) / minDim;
        const ny = (cell.y - H * 0.5) / minDim;
        const dx1 = nx - c1x;
        const dy1 = ny - c1y;
        const dx2 = nx - c2x;
        const dy2 = ny - c2y;
        const d1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
        const d2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
        const ang = Math.atan2(ny - c1y, nx - c1x);

        // Two travelling circular wavefronts create thin moiré bands.
        // Each band flips colour, bending into a hypnotic vortex.
        const v =
          Math.sin(d1 * 25 - t * 2.2) +
          Math.sin(d2 * 21 + t * 1.7) +
          Math.sin(ang * 3 + d1 * 6 - t * 0.5) * 0.45;
        const a = Math.abs(v) / 2.45;

        let group = 0;
        if (a >= 0.24) {
          const zone = Math.floor(((ang + Math.PI) / TAU) * 2 + (ny + 1) * 1.05 + t * 0.06);
          const hue = v > 0 ? (zone % 2 === 0 ? 0 : 2) : 1;
          const level = a > 0.63 ? 2 : a > 0.42 ? 1 : 0;
          group = 1 + hue * 3 + level;
        }
        if (a > 0.93 && Math.random() < 0.008) group = 10;

        groups[group].push(cell);
      }

      ctx.font = `500 ${this.fontSize}px "Cascadia Mono", "Consolas", "SFMono-Regular", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const hues = [
        188 + Math.sin(t * 0.37) * 16,
        315 + Math.sin(t * 0.29 + 1.7) * 15,
        88 + Math.sin(t * 0.33 + 3.1) * 22,
      ];

      // dim matrix layer
      ctx.fillStyle = 'hsla(204, 62%, 38%, 0.05)';
      this.paintGroup(groups[0], tear);

      for (let level = 0; level < 3; level++) {
        ctx.font = `500 ${(this.fontSize + (level - 1) * 0.8).toFixed(1)}px "Cascadia Mono", "Consolas", "SFMono-Regular", monospace`;
        for (let hue = 0; hue < 3; hue++) {
          ctx.fillStyle = `hsla(${hues[hue].toFixed(1)}, 100%, ${(67 + level * 4).toFixed(0)}%, ${LEVEL_ALPHA[level]})`;
          this.paintGroup(groups[1 + hue * 3 + level], tear);
        }
      }

      ctx.fillStyle = 'hsla(184, 100%, 92%, 0.85)';
      this.paintGroup(groups[10], tear);
    }

    paintGroup(arr, tear) {
      const ctx = this.ctx;
      for (let i = 0; i < arr.length; i++) {
        const cell = arr[i];
        let x = cell.x;
        if (tear && cell.y > tear.y && cell.y < tear.y + tear.h) x += tear.offset;
        ctx.fillText(cell.ch, x, cell.y);
      }
    }
  }

  window.GlyphField = GlyphField;
})();
