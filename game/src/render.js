// Canvas renderer: sunset festival circuit, detailed top-down karts, HUD,
// minimap and standings. Camera follows the player with look-ahead.
import { TRACK_HALF, LAPS, ITEMS, MAX_SPEED } from './config.js';
import { POINTS, N, DECOR, at, pointAt } from './track.js';
import { ordinal, fmtTime } from './world.js';

const TAU = Math.PI * 2;
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.camX = 0; this.camY = 0; this.zoom = 1; this.shake = 0; this.t = 0;
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.dpr = dpr;
  }
  draw(world, mode) {
    const { ctx } = this;
    this.t += 1 / 60;
    const p = world.player;
    const targetZoom = mode === 'grid' ? Math.min(this.w / 1920, this.h / 1220)
      : Math.max(0.62, Math.min(1.02, Math.min(this.w / 1380, this.h / 900)));
    this.zoom += (targetZoom - this.zoom) * 0.06;
    let tx = p.x + p.vx * 0.32, ty = p.y + p.vy * 0.32;
    // Grid/title framing centres the whole starting grid, not just the line.
    if (mode === 'grid') { const c = pointAt(-16, 0); tx = c.x + 10; ty = c.y + 95; }
    if (mode === 'title') { const c = pointAt(-14, 0); tx = c.x + 110; ty = c.y + 70; }
    if (!this.camInit) { this.camX = tx; this.camY = ty; this.zoom = targetZoom; this.camInit = true; }
    this.camX += (tx - this.camX) * 0.14; this.camY += (ty - this.camY) * 0.14;
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    this.shake *= 0.86;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawGround(world);
    ctx.save();
    ctx.translate(this.w / 2 + shakeX, this.h / 2 + shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);
    this.drawScenery(world, false);
    this.drawTrack(world);
    this.drawSkids(world);
    this.drawSlicks(world);
    this.drawBoxes(world);
    this.drawScenery(world, true);
    for (const r of world.rockets) this.drawRocket(r);
    const sorted = [...world.karts].sort((a, b) => a.y - b.y);
    for (const k of sorted) this.drawKart(k, world);
    this.drawParticles(world);
    ctx.restore();
    this.drawVignette();
    if (mode !== 'title') this.drawHud(world, mode);
  }
  viewRadius() { return Math.hypot(this.w, this.h) / 2 / this.zoom + 260; }
  visible(x, y) { return Math.hypot(x - this.camX, y - this.camY) < this.viewRadius(); }

  drawGround(world) {
    const { ctx } = this;
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, '#2c6e3e'); g.addColorStop(0.55, '#256236'); g.addColorStop(1, '#1c4f2c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
    // Mown stripes in world space.
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(this.zoom, this.zoom); ctx.translate(-this.camX, -this.camY);
    const R = this.viewRadius();
    const x0 = Math.floor((this.camX - R) / 300) * 300, x1 = this.camX + R;
    for (let x = x0; x < x1; x += 300) {
      if (((x / 300) % 2 + 2) % 2 === 0) continue;
      ctx.fillStyle = 'rgba(255,255,220,0.045)';
      ctx.fillRect(x, this.camY - R, 300, R * 2);
    }
    // Festival pond inside the big loop.
    ctx.fillStyle = '#2b7fa8';
    ctx.beginPath(); ctx.ellipse(-60, 60, 430, 300, 0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3d9cc4';
    ctx.beginPath(); ctx.ellipse(-90, 30, 370, 245, 0.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(-90, 30, 90 + i * 62, 58 + i * 42, 0.4, this.t * 0.12 + i, this.t * 0.12 + i + 2.1);
      ctx.stroke();
    }
    // Sandy shore + grandstand by the start line.
    ctx.strokeStyle = '#e4c98a'; ctx.lineWidth = 20;
    ctx.beginPath(); ctx.ellipse(-60, 60, 445, 315, 0.4, 0, TAU); ctx.stroke();
    const gs = pointAt(2, -330);
    ctx.save(); ctx.translate(gs.x, gs.y); ctx.rotate(gs.angle);
    ctx.fillStyle = '#7a4a8c'; rr(ctx, -230, -78, 460, 156, 18); ctx.fill();
    ctx.fillStyle = '#9b5de5'; rr(ctx, -230, -78, 460, 44, 18); ctx.fill();
    const crowd = ['#ffd23e', '#ff5d8f', '#2fd4c4', '#fff3d6', '#f06423', '#2e9be6'];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 34; i++) {
      ctx.fillStyle = crowd[(i * 7 + row * 3) % crowd.length];
      ctx.beginPath(); ctx.arc(-208 + i * 12.4, -18 + row * 26 + Math.sin(this.t * 5 + i) * 2.4, 5, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#fff7e6'; ctx.font = '800 25px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🏮 LANTERN DRIFT GRAND PRIX 🏮', 0, -46);
    ctx.restore();
    ctx.restore();
  }

  drawTrack(world) {
    const { ctx } = this;
    const R = this.viewRadius();
    const seg = (width, styleFor) => {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = width;
      for (let i = 0; i < N; i++) {
        const a = POINTS[i], b = POINTS[(i + 1) % N];
        if (Math.hypot(a.x - this.camX, a.y - this.camY) > R && Math.hypot(b.x - this.camX, b.y - this.camY) > R) continue;
        ctx.strokeStyle = styleFor(i);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    };
    seg(TRACK_HALF * 2 + 44, () => 'rgba(0,0,0,0.20)');                    // drop shadow verge
    seg(TRACK_HALF * 2 + 34, (i) => (Math.floor(i / 3) % 2 ? '#e8452c' : '#f7f2e7')); // kerbs
    seg(TRACK_HALF * 2, () => '#3c414d');                                  // asphalt
    seg(TRACK_HALF * 2 - 26, () => '#454b58');                             // worn centre
    // Edge lines + centre dashes.
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const p = pointAt(i, side * (TRACK_HALF - 12));
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,210,62,0.8)';
    for (let i = 0; i < N; i += 6) {
      const p = POINTS[i];
      if (!this.visible(p.x, p.y)) continue;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.ty, p.tx));
      rr(ctx, -17, -3.5, 34, 7, 3); ctx.fill(); ctx.restore();
    }
    // Chequered start / finish line + gantry banner.
    const s = at(0);
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
    const rows = 8, cell = (TRACK_HALF * 2) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#15181f' : '#ffffff';
      ctx.fillRect(-cell / 1.6 + c * cell / 1.6, -TRACK_HALF + r * cell, cell / 1.6, cell);
    }
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(-9, -TRACK_HALF - 58, 18, 46); ctx.fillRect(-9, TRACK_HALF + 12, 18, 46);
    ctx.fillStyle = '#c22e4a'; rr(ctx, -26, -TRACK_HALF - 66, 52, TRACK_HALF * 2 + 132, 16); ctx.fill();
    ctx.fillStyle = '#ffd23e'; rr(ctx, -26, -TRACK_HALF - 66, 52, 16, 8); ctx.fill();
    ctx.save(); ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#fff7e6'; ctx.font = '900 34px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🏁 START · FINISH 🏁', 0, 12); ctx.restore();
    ctx.restore();
    // Grid slots.
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 4;
    for (let slot = 0; slot < 8; slot++) {
      const idx = -14 - Math.floor(slot / 2) * 11, lat = slot % 2 ? 56 : -56;
      const p = pointAt(idx, lat);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      ctx.strokeRect(-40, -30, 80, 60); ctx.restore();
    }
  }

  drawScenery(world, foreground) {
    const { ctx } = this;
    for (const d of DECOR) {
      if (!this.visible(d.x, d.y)) continue;
      const isLantern = d.kind === 'lantern';
      if (foreground !== isLantern && d.kind !== 'flowers') {
        // trees behind karts, lanterns/flowers in front layer pass
        if (foreground) continue;
      }
      if (foreground && !isLantern && d.kind !== 'flowers') continue;
      if (!foreground && (isLantern || d.kind === 'flowers')) continue;
      ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.s, d.s);
      if (d.kind === 'tree') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(10, 14, 42, 20, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#6b4423'; ctx.fillRect(-5, -4, 10, 26);
        const greens = ['#1e6b34', '#278544', '#35a355'];
        greens.forEach((g, i) => {
          ctx.fillStyle = g; ctx.beginPath();
          ctx.arc((i - 1) * 20, -18 - (i === 1 ? 16 : 0), 34 - i * 4, 0, TAU); ctx.fill();
        });
        ctx.fillStyle = 'rgba(255,190,90,0.9)';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-22 + i * 15, -34 + (i % 2) * 18, 3.4, 0, TAU); ctx.fill(); }
      } else if (d.kind === 'pine') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(8, 16, 34, 16, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-4, 0, 8, 24);
        ['#14532d', '#1c6b3c', '#278544'].forEach((g, i) => {
          ctx.fillStyle = g; ctx.beginPath();
          ctx.moveTo(0, -78 + i * 26); ctx.lineTo(34 - i * 6, -18 + i * 22); ctx.lineTo(-34 + i * 6, -18 + i * 22);
          ctx.closePath(); ctx.fill();
        });
      } else if (d.kind === 'flowers') {
        const cols = ['#ff8fab', '#ffd23e', '#ffffff', '#c77dff'];
        for (let i = 0; i < 9; i++) {
          ctx.fillStyle = cols[(i + Math.floor(d.hue * 4)) % 4];
          ctx.beginPath(); ctx.arc(Math.sin(i * 2.4) * 26, Math.cos(i * 1.9) * 20, 4.6, 0, TAU); ctx.fill();
        }
      } else { // lantern post with warm glow
        const cols = ['#ff9f2e', '#ff5d8f', '#ffd23e'];
        const glow = ctx.createRadialGradient(0, -26, 2, 0, -26, 58);
        glow.addColorStop(0, 'rgba(255,190,80,0.5)'); glow.addColorStop(1, 'rgba(255,190,80,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -26, 58, 0, TAU); ctx.fill();
        ctx.fillStyle = '#4a2f18'; ctx.fillRect(-3, -24, 6, 44);
        ctx.fillStyle = cols[Math.floor(d.hue * 3) % 3];
        ctx.beginPath(); ctx.ellipse(0, -34, 15, 19, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(120,40,10,0.55)'; ctx.lineWidth = 2;
        for (const off of [-8, 0, 8]) { ctx.beginPath(); ctx.ellipse(off / 2, -34, 7, 18, 0, 0, TAU); ctx.stroke(); }
        ctx.fillStyle = '#7a2b12'; ctx.fillRect(-7, -56, 14, 5); ctx.fillRect(-7, -17, 14, 5);
      }
      ctx.restore();
    }
  }

  drawSkids(world) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(18,18,22,0.4)';
    for (const s of world.skids) {
      if (!this.visible(s.x, s.y)) continue;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
      ctx.globalAlpha = Math.min(0.55, s.life / 7);
      ctx.fillRect(-16, -24, 15, 8); ctx.fillRect(-16, 16, 15, 8);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  drawSlicks(world) {
    const { ctx } = this;
    for (const s of world.slicks) {
      if (!this.visible(s.x, s.y)) continue;
      ctx.save(); ctx.translate(s.x, s.y);
      ctx.fillStyle = 'rgba(214,144,20,0.88)';
      ctx.beginPath(); ctx.ellipse(0, 0, 40, 30, s.age, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,196,64,0.9)';
      ctx.beginPath(); ctx.ellipse(-8, -6, 24, 16, s.age, 0, TAU); ctx.fill();
      ctx.font = '24px serif'; ctx.textAlign = 'center'; ctx.fillText('🍯', 0, 8);
      ctx.restore();
    }
  }
  drawBoxes(world) {
    const { ctx } = this;
    for (const b of world.boxes) {
      if (!b.active || !this.visible(b.x, b.y)) continue;
      const bob = Math.sin(this.t * 3.2 + b.index) * 5;
      ctx.save(); ctx.translate(b.x, b.y + bob); ctx.rotate(Math.sin(this.t * 2 + b.index) * 0.18);
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
      glow.addColorStop(0, 'rgba(255,220,110,0.75)'); glow.addColorStop(1, 'rgba(255,220,110,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 62, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(4, 30 - bob, 30, 10, 0, 0, TAU); ctx.fill();
      const g = ctx.createLinearGradient(-26, -26, 26, 26);
      g.addColorStop(0, '#ffe98a'); g.addColorStop(0.5, '#ffb03a'); g.addColorStop(1, '#f06423');
      ctx.fillStyle = g; rr(ctx, -27, -27, 54, 54, 12); ctx.fill();
      ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 4; rr(ctx, -27, -27, 54, 54, 12); ctx.stroke();
      ctx.fillStyle = '#7a2b12'; ctx.font = '900 34px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★', 0, 13);
      ctx.restore();
    }
  }
  drawRocket(r) {
    const { ctx } = this;
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.angle);
    ctx.font = '40px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🚀', 0, 2);
    ctx.restore(); ctx.textBaseline = 'alphabetic';
  }
  drawKart(k, world) {
    const { ctx } = this;
    ctx.save(); ctx.translate(k.x, k.y);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(5, 12, 46, 30, k.angle, 0, TAU); ctx.fill();
    ctx.rotate(k.angle);
    // Wheels (front pair steers).
    const wheel = (x, y, steer) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(steer);
      ctx.fillStyle = '#15181f'; rr(ctx, -13, -8, 26, 16, 6); ctx.fill();
      ctx.fillStyle = '#9aa5b1'; ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, TAU); ctx.fill();
      ctx.restore();
    };
    wheel(27, -29, k.steerVis * 0.45); wheel(27, 29, k.steerVis * 0.45);
    wheel(-28, -30, 0); wheel(-28, 30, 0);
    // Body: nose, side pods, seat, spoiler.
    ctx.fillStyle = k.body;
    ctx.beginPath();
    ctx.moveTo(48, 0); ctx.quadraticCurveTo(46, -20, 22, -24); ctx.lineTo(-6, -27);
    ctx.quadraticCurveTo(-34, -27, -38, -14); ctx.lineTo(-38, 14);
    ctx.quadraticCurveTo(-34, 27, -6, 27); ctx.lineTo(22, 24);
    ctx.quadraticCurveTo(46, 20, 48, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = k.trim;
    ctx.beginPath(); ctx.moveTo(48, 0); ctx.quadraticCurveTo(40, -13, 16, -15); ctx.lineTo(16, 15);
    ctx.quadraticCurveTo(40, 13, 48, 0); ctx.closePath(); ctx.fill();
    rr(ctx, -16, -31, 34, 10, 5); ctx.fill(); rr(ctx, -16, 21, 34, 10, 5); ctx.fill();
    ctx.fillStyle = '#22262f'; rr(ctx, -30, -17, 34, 34, 9); ctx.fill();       // seat
    ctx.fillStyle = k.body; rr(ctx, -48, -30, 12, 60, 5); ctx.fill();          // spoiler
    ctx.fillStyle = k.trim; rr(ctx, -48, -30, 12, 12, 5); ctx.fill(); rr(ctx, -48, 18, 12, 12, 5); ctx.fill();
    // Driver: suit, arms to wheel, helmet with visor.
    ctx.strokeStyle = k.trim; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -12); ctx.lineTo(13, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(13, 9); ctx.stroke();
    ctx.fillStyle = k.trim; ctx.beginPath(); ctx.arc(-10, 0, 15, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#22262f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(17, 0, 10, -1.2, 1.2); ctx.stroke();
    ctx.fillStyle = k.helmet; ctx.beginPath(); ctx.arc(-8, 0, 14.5, 0, TAU); ctx.fill();
    ctx.fillStyle = k.body; ctx.beginPath(); ctx.arc(-8, 0, 14.5, -0.7, 0.7); ctx.lineTo(-8, 0); ctx.fill();
    ctx.fillStyle = '#1b2a3a'; rr(ctx, 0, -9, 8, 18, 4); ctx.fill();            // visor
    ctx.fillStyle = '#ffffff'; ctx.font = '900 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(k.i + 1), 30, 5.5);
    if (k.shieldT > 0) {
      ctx.strokeStyle = 'rgba(140,230,255,0.9)'; ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(140,230,255,0.16)';
      ctx.beginPath(); ctx.arc(0, 0, 56 + Math.sin(this.t * 6) * 3, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    // Name plate + player marker (screen-aligned).
    ctx.save(); ctx.translate(k.x, k.y);
    if (k.isPlayer) {
      const bob = Math.sin(this.t * 5) * 4;
      ctx.fillStyle = '#ffd23e'; ctx.strokeStyle = '#7a2b12'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -58 + bob); ctx.lineTo(-13, -80 + bob); ctx.lineTo(13, -80 + bob);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.font = '800 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    const label = `${k.place} ${k.name}`;
    const wdt = ctx.measureText(label).width + 16;
    ctx.fillStyle = k.isPlayer ? 'rgba(240,100,35,0.92)' : 'rgba(16,20,34,0.72)';
    rr(ctx, -wdt / 2, -104, wdt, 22, 11); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText(label, 0, -88);
    ctx.restore();
  }
  drawParticles(world) {
    const { ctx } = this;
    for (const p of world.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') ctx.fillStyle = `rgba(235,235,240,${a * 0.5})`;
      else if (p.kind === 'flame') ctx.fillStyle = a > 0.55 ? `rgba(255,210,62,${a})` : `rgba(240,100,35,${a})`;
      else ctx.fillStyle = `rgba(255,230,130,${a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.7 - a * 0.7 : a), 0, TAU); ctx.fill();
    }
  }
  drawVignette() {
    const { ctx } = this;
    const g = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.42,
      this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.78);
    g.addColorStop(0, 'rgba(30,10,40,0)'); g.addColorStop(1, 'rgba(30,10,40,0.34)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
    const sky = ctx.createLinearGradient(0, 0, 0, 120);
    sky.addColorStop(0, 'rgba(255,140,60,0.20)'); sky.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, this.w, 120);
  }

  drawHud(world, mode) {
    const { ctx } = this, p = world.player;
    ctx.textAlign = 'left';
    const plate = (x, y, w, h, fill = 'rgba(16,14,36,0.72)') => {
      ctx.fillStyle = fill; rr(ctx, x, y, w, h, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(255,196,86,0.55)'; ctx.lineWidth = 2; rr(ctx, x, y, w, h, 14); ctx.stroke();
    };
    // Position + lap (top-left): the lap counter the brief asks to see.
    plate(18, 16, 252, 104);
    ctx.fillStyle = '#ffc456'; ctx.font = '900 54px Trebuchet MS, sans-serif';
    ctx.fillText(ordinal(p.place), 34, 72);
    ctx.fillStyle = '#fff7e6'; ctx.font = '800 17px Trebuchet MS, sans-serif';
    ctx.fillText(`of ${world.karts.length} racers`, 128, 52);
    ctx.font = '900 26px Trebuchet MS, sans-serif'; ctx.fillStyle = '#8be9d8';
    ctx.fillText(`LAP ${Math.min(p.lap, LAPS)} / ${LAPS}`, 128, 88);
    // Race clock + laps (top-centre).
    plate(this.w / 2 - 150, 16, 300, 64);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff7e6';
    ctx.font = '900 30px Trebuchet MS, sans-serif';
    ctx.fillText(`⏱ ${fmtTime(world.time)}`, this.w / 2, 52);
    ctx.font = '700 14px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffd98a';
    ctx.fillText(`best lap ${fmtTime(p.bestLap)}${p.lastLap ? ` · last ${fmtTime(p.lastLap)}` : ''}`, this.w / 2, 72);
    // Standings (left, under position; hidden once the results panel is up).
    if (world.phase !== 'finished' && mode !== 'grid') {
    plate(18, 132, 196, 34 + world.standings.length * 25);
    ctx.textAlign = 'left'; ctx.font = '800 14px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffd98a';
    ctx.fillText('STANDINGS', 34, 156);
    world.standings.forEach((k, i) => {
      const y = 182 + i * 25;
      ctx.fillStyle = k.body; rr(ctx, 32, y - 13, 16, 16, 4); ctx.fill();
      ctx.fillStyle = k.isPlayer ? '#ffc456' : '#fff7e6';
      ctx.font = `${k.isPlayer ? '900' : '700'} 15px Trebuchet MS, sans-serif`;
      const gap = k.finished ? fmtTime(k.finishTime)
        : i === 0 ? 'leader' : `+${Math.max(0, (world.standings[0].progress - k.progress) / 22).toFixed(1)}s`;
      ctx.fillText(`${i + 1}. ${k.name}`, 56, y);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,247,230,0.75)'; ctx.font = '700 13px Trebuchet MS, sans-serif';
      ctx.fillText(gap, 202, y); ctx.textAlign = 'left';
    });
    }
    // Speed + drift meter (bottom-right, above the item button).
    const kmh = Math.round(Math.abs(p.speed) * 0.36);
    plate(this.w - 238, this.h - 96, 220, 78);
    ctx.textAlign = 'right'; ctx.fillStyle = p.boostT > 0 ? '#ffd23e' : '#fff7e6';
    ctx.font = '900 38px Trebuchet MS, sans-serif';
    ctx.fillText(`${kmh}`, this.w - 92, this.h - 27);
    ctx.font = '800 15px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffd98a';
    ctx.fillText('km/h', this.w - 36, this.h - 27);
    ctx.textAlign = 'left'; ctx.font = '700 12px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffe9c4';
    ctx.fillText(p.drifting ? 'DRIFT CHARGING…' : p.boostT > 0 ? 'BOOSTING!' : 'SHIFT = drift', this.w - 222, this.h - 74);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(ctx, this.w - 222, this.h - 66, 148, 10, 5); ctx.fill();
    const charge = p.drifting ? Math.min(1, p.driftCharge / 1.35) : Math.min(1, Math.abs(p.speed) / MAX_SPEED);
    ctx.fillStyle = p.driftCharge > 1.35 ? '#ff5d8f' : '#ffc456';
    if (charge > 0.02) { rr(ctx, this.w - 222, this.h - 66, 148 * charge, 10, 5); ctx.fill(); }
    // Item slot label (the button itself is DOM, bottom-right above speed).
    ctx.textAlign = 'center';
    if (p.item) {
      ctx.font = '800 14px Trebuchet MS, sans-serif'; ctx.fillStyle = '#fff7e6';
      ctx.textAlign = 'right'; ctx.fillText(ITEMS[p.item].label, this.w - 22, this.h - 196);
      ctx.font = '700 12px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffd98a';
      ctx.fillText('SPACE to use', this.w - 22, this.h - 180);
    } else {
      ctx.font = '700 12.5px Trebuchet MS, sans-serif'; ctx.fillStyle = 'rgba(255,247,230,0.85)';
      ctx.textAlign = 'right'; ctx.fillText('grab a ★ crate', this.w - 22, this.h - 188);
    }
    if (mode !== 'grid') this.drawMinimap(world);
    // Centre messages: countdown, GO, final lap, finish.
    ctx.textAlign = 'center';
    if (world.phase === 'countdown') {
      const n = Math.ceil(world.countdown);
      const cx = this.w / 2 + 395; // clear of the grid, over the track ahead
      ctx.font = '900 34px Trebuchet MS, sans-serif'; ctx.fillStyle = '#fff7e6';
      ctx.fillText('🏮 Lantern Drift Grand Prix 🏮', this.w / 2, 122);
      ctx.font = '700 19px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffe9c4';
      ctx.fillText('3 laps · 8 karts on the grid · finish first!', this.w / 2, 150);
      ctx.font = '900 128px Trebuchet MS, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillText(String(n), cx + 5, this.h * 0.44 + 6);
      ctx.fillStyle = '#ffd23e'; ctx.fillText(String(n), cx, this.h * 0.44);
      // Start lights.
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = n <= 3 - i ? '#e8452c' : 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.arc(cx - 52 + i * 52, this.h * 0.44 + 56, 20, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#15181f'; ctx.lineWidth = 4; ctx.stroke();
      }
    } else if (world.messageT > 0 && world.message && world.phase !== 'finished') {
      ctx.font = '900 42px Trebuchet MS, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillText(world.message, this.w / 2 + 3, this.h * 0.23 + 4);
      ctx.fillStyle = '#ffd23e'; ctx.fillText(world.message, this.w / 2, this.h * 0.23);
    }
    if (p.offTrack && world.phase === 'racing' && !p.finished) {
      ctx.font = '800 19px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffb3a0';
      ctx.fillText('🌿 Off track — grass is slow!', this.w / 2, this.h - 42);
    }
    if (world.phase === 'finished') this.drawResults(world);
    if (mode === 'paused') {
      ctx.fillStyle = 'rgba(10,8,28,0.55)'; ctx.fillRect(0, 0, this.w, this.h);
      ctx.font = '900 58px Trebuchet MS, sans-serif'; ctx.fillStyle = '#fff7e6';
      ctx.fillText('⏸ PAUSED', this.w / 2, this.h / 2 - 10);
      ctx.font = '700 20px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffd98a';
      ctx.fillText('P resume · R restart race', this.w / 2, this.h / 2 + 34);
    }
  }
  drawMinimap(world) {
    const { ctx } = this;
    const mw = 218, mh = 178, mx = 18, my = this.h - mh - 18;
    ctx.fillStyle = 'rgba(16,14,36,0.66)'; rr(ctx, mx, my, mw, mh, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,86,0.5)'; ctx.lineWidth = 2; rr(ctx, mx, my, mw, mh, 14); ctx.stroke();
    const sx = (x) => mx + ((x + 1500) / 3000) * mw;
    const sy = (y) => my + ((y + 1250) / 2500) * mh;
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 9; ctx.lineJoin = 'round';
    ctx.beginPath();
    POINTS.forEach((p, i) => { if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y)); });
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#3c414d'; ctx.lineWidth = 5; ctx.stroke();
    const s = at(0);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(sx(s.x) - 5, sy(s.y) - 5, 10, 10);
    ctx.fillStyle = '#15181f'; ctx.fillRect(sx(s.x), sy(s.y) - 5, 5, 5); ctx.fillRect(sx(s.x) - 5, sy(s.y), 5, 5);
    for (const k of world.karts) {
      ctx.fillStyle = k.body;
      ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 7 : 5, 0, TAU); ctx.fill();
      ctx.strokeStyle = k.isPlayer ? '#ffd23e' : 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2.4; ctx.stroke();
    }
    ctx.fillStyle = 'rgba(16,14,36,0.85)'; rr(ctx, mx + 8, my + mh - 28, 202, 20, 8); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.font = '800 12px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('SUNSET LANTERN CIRCUIT', mx + 16, my + mh - 14);
  }
  drawResults(world) {
    const { ctx } = this, p = world.player;
    const w = 520, h = 152 + world.standings.length * 34;
    const x = this.w / 2 - w / 2, y = this.h / 2 - h / 2 + 24;
    ctx.fillStyle = 'rgba(24,16,48,0.93)'; rr(ctx, x, y, w, h, 22); ctx.fill();
    ctx.strokeStyle = '#ffc456'; ctx.lineWidth = 3; rr(ctx, x, y, w, h, 22); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '900 42px Trebuchet MS, sans-serif';
    ctx.fillStyle = p.place === 1 ? '#ffd23e' : '#fff7e6';
    ctx.fillText(p.place === 1 ? '🏆 VICTORY!' : `🏁 ${ordinal(p.place)} PLACE`, this.w / 2, y + 56);
    ctx.font = '700 17px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffe9c4';
    ctx.fillText(`Your time ${fmtTime(p.finishTime)} · best lap ${fmtTime(p.bestLap)}`, this.w / 2, y + 84);
    world.standings.forEach((k, i) => {
      const ry = y + 122 + i * 34;
      if (k.isPlayer) { ctx.fillStyle = 'rgba(240,100,35,0.35)'; rr(ctx, x + 22, ry - 23, w - 44, 30, 9); ctx.fill(); }
      ctx.fillStyle = k.body; rr(ctx, x + 40, ry - 19, 20, 20, 5); ctx.fill();
      ctx.textAlign = 'left'; ctx.fillStyle = '#fff7e6';
      ctx.font = `${k.isPlayer ? '900' : '700'} 18px Trebuchet MS, sans-serif`;
      ctx.fillText(`${i + 1}. ${k.name}${i === 0 ? ' 👑' : ''}`, x + 72, ry - 3);
      ctx.textAlign = 'right'; ctx.fillStyle = '#ffd98a'; ctx.font = '700 16px Trebuchet MS, sans-serif';
      ctx.fillText(k.finished ? fmtTime(k.finishTime) : `lap ${Math.min(k.lap, LAPS)} · still racing`, x + w - 40, ry - 3);
      ctx.textAlign = 'center';
    });
    ctx.font = '800 17px Trebuchet MS, sans-serif'; ctx.fillStyle = '#8be9d8';
    ctx.fillText('Press R or Enter to race again', this.w / 2, y + h - 18);
  }
}
