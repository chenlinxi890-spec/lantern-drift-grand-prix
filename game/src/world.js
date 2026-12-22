// Race simulation: karts, drift physics, AI drivers, items, laps and places.
// Pure logic (no DOM) so screenshot scenes can fast-forward the real rules.
import {
  LAPS, TRACK_HALF, KART_R, RACERS, MAX_SPEED, BOOST_SPEED, ACCEL, BRAKE,
  REVERSE_SPEED, STEER_RATE, DRIFT_GRIP, NORMAL_GRIP, GRASS_DRAG, COUNTDOWN,
} from './config.js';
import { N, at, pointAt, nearest, ITEM_BOX_SPOTS } from './track.js';

const wrapDelta = (d) => ((d % N) + N * 1.5) % N - N / 2;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class World {
  constructor(seed = 20261223) { this.reset(seed); }
  reset(seed = 20261223) {
    this.seed = seed;
    let s = seed >>> 0;
    this.rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    this.phase = 'countdown'; // countdown | racing | finished
    this.countdown = COUNTDOWN;
    this.time = 0;
    this.message = ''; this.messageT = 0;
    this.particles = []; this.slicks = []; this.rockets = []; this.skids = [];
    this.boxes = ITEM_BOX_SPOTS.map((b) => ({ ...b, ...pointAt(b.index, b.lateral), active: true, respawn: 0 }));
    this.events = [];
    // Starting grid: two columns behind the line, player starts 6th and fights up.
    const gridOrder = [1, 3, 2, 5, 4, 0, 6, 7];
    this.karts = RACERS.map((r, i) => {
      const slot = gridOrder.indexOf(i);
      const row = Math.floor(slot / 2), col = slot % 2;
      const idx = -14 - row * 11;
      const lateral = col === 0 ? -56 : 56;
      const p = pointAt(idx, lateral);
      return {
        i, name: r.name, body: r.body, trim: r.trim, helmet: r.helmet, skill: r.skill,
        isPlayer: i === 0, slot, x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, steerVis: 0,
        idx: ((idx % N) + N) % N, lateral, progress: idx, lap: 1, place: slot + 1,
        item: null, boostT: 0, shieldT: 0, spinT: 0, driftCharge: 0, drifting: false,
        finished: false, finishTime: 0, lapStart: 0, bestLap: Infinity, lastLap: 0,
        aiOffset: (this.rnd() - 0.5) * 110, aiWobble: this.rnd() * Math.PI * 2,
        itemCooldown: 2 + this.rnd() * 3, offTrack: false, speed: 0,
      };
    });
    this.player = this.karts[0];
    this.rank();
  }
  say(text, secs = 2.2) { this.message = text; this.messageT = secs; }
  emit(type, kart) { this.events.push({ type, kart }); }

  rank() {
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress || a.slot - b.slot;
    });
    sorted.forEach((k, i) => { k.place = i + 1; });
    this.standings = sorted;
  }

  giveItem(kart) {
    // Trailing racers draw stronger items, leaders draw defensive ones.
    const r = this.rnd();
    if (kart.place <= 2) kart.item = r < 0.45 ? 'honey' : r < 0.8 ? 'bubble' : 'pepper';
    else if (kart.place <= 5) kart.item = r < 0.4 ? 'pepper' : r < 0.65 ? 'bubble' : r < 0.85 ? 'honey' : 'rocket';
    else kart.item = r < 0.45 ? 'pepper' : r < 0.8 ? 'rocket' : 'bubble';
    kart.itemCooldown = 2.4 + this.rnd() * 3.2;
    if (kart.isPlayer) this.emit('pickup', kart);
  }

  useItem(kart) {
    if (!kart.item || kart.spinT > 0 || this.phase !== 'racing') return;
    const item = kart.item; kart.item = null;
    if (item === 'pepper') { kart.boostT = Math.max(kart.boostT, 1.7); this.emit('boost', kart); }
    if (item === 'bubble') { kart.shieldT = 9; this.emit('shield', kart); }
    if (item === 'honey') {
      this.slicks.push({
        x: kart.x - Math.cos(kart.angle) * 52, y: kart.y - Math.sin(kart.angle) * 52,
        owner: kart.i, age: 0, life: 22,
      });
      this.emit('drop', kart);
    }
    if (item === 'rocket') {
      const ahead = this.standings.filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
        .sort((a, b) => a.progress - b.progress)[0];
      this.rockets.push({
        x: kart.x + Math.cos(kart.angle) * 46, y: kart.y + Math.sin(kart.angle) * 46,
        angle: kart.angle, speed: 620, target: ahead ? ahead.i : -1, owner: kart.i, life: 5,
      });
      this.emit('rocket', kart);
    }
  }

  hitKart(kart, source) {
    if (kart.shieldT > 0) { kart.shieldT = 0; this.emit('shieldPop', kart); return; }
    if (kart.spinT > 0) return;
    kart.spinT = 1.15; kart.boostT = 0; kart.driftCharge = 0;
    if (kart.isPlayer) { this.say(source === 'honey' ? '🍯 Honey slick! You spun out!' : '💥 Paper rocket hit!', 1.8); }
    this.emit('spin', kart);
  }

  /** AI (and screenshot autopilot) driving inputs for one kart. */
  aiInput(kart, dt) {
    const speed = Math.hypot(kart.vx, kart.vy);
    // Short look-ahead keeps karts on the asphalt through tight bends; a
    // longer one cut corners onto the grass and caused pile-ups.
    const look = 6 + speed * 0.016;
    kart.aiWobble += dt * 0.35;
    // Racing line: lean to the inside of the coming bend, plus personal offset.
    const bend = at(kart.idx + look + 10).curve;
    let lateral = kart.aiOffset * 0.45 + Math.sin(kart.aiWobble) * 10 - Math.sign(bend) * Math.min(38, Math.abs(bend) * 72);
    if (kart.offTrack) lateral = 0; // head straight back to the centre line
    // Avoid honey slicks and slower karts directly ahead: swing wide, lift off.
    let blocked = false;
    for (const s of this.slicks) {
      const d = Math.hypot(s.x - kart.x, s.y - kart.y);
      if (d < 190) lateral += (kart.lateral >= 0 ? 70 : -70);
    }
    for (const other of this.karts) {
      if (other === kart) continue;
      const ahead = other.progress - kart.progress;
      if (ahead > 0 && ahead < 7 && Math.abs(other.lateral - kart.lateral) < 52) {
        lateral += kart.lateral >= other.lateral ? 62 : -62;
        blocked = Math.hypot(other.vx, other.vy) < speed - 60;
      }
    }
    lateral = Math.max(-74, Math.min(74, lateral));
    // Smooth the chosen line so drivers do not weave across the whole track.
    kart.aiLateral = kart.aiLateral === undefined ? lateral
      : kart.aiLateral + (lateral - kart.aiLateral) * Math.min(1, dt * 1.6);
    const target = pointAt(kart.idx + look, kart.offTrack ? 0 : kart.aiLateral);
    const want = Math.atan2(target.y - kart.y, target.x - kart.x);
    const diff = angDiff(want, kart.angle);
    const steer = Math.max(-1, Math.min(1, diff * 3.1));
    // Brake early for sharp bends ahead, scaled by skill and rubber-banding.
    const sharp = Math.max(Math.abs(at(kart.idx + 14).curve), Math.abs(at(kart.idx + 26).curve), Math.abs(at(kart.idx + 40).curve));
    let top = MAX_SPEED * kart.skill * (sharp > 1.0 ? 0.64 : sharp > 0.8 ? 0.76 : sharp > 0.6 ? 0.87 : sharp > 0.45 ? 0.95 : 1);
    if (kart.offTrack) top = Math.min(top, 300);
    if (!kart.isPlayer) {
      const gap = this.player.progress - kart.progress;
      top *= gap > 130 ? 1.055 : gap < -190 ? 0.96 : 1; // gentle catch-up, never teleporting
    }
    if (blocked) top = Math.min(top, speed * 0.92);
    // Facing the fence after a spin: reverse out briefly instead of grinding.
    kart.recoverT = Math.max(0, (kart.recoverT || 0) - dt);
    if (speed < 40 && Math.abs(diff) > 1.25 && kart.offTrack && this.phase === 'racing') {
      if (!kart.reversing) { kart.reversing = true; kart.recoverT = 0.85; }
    }
    if (kart.reversing) {
      if (kart.recoverT <= 0 || Math.abs(diff) < 0.7) kart.reversing = false;
      else return { steer: -Math.sign(diff), throttle: 0, brake: 1, drift: false, useItem: false };
    }
    const throttle = speed < top ? 1 : 0;
    const brake = speed > top + 55 ? 1 : 0;
    const drift = Math.abs(diff) > 0.78 && speed > 360 && !kart.offTrack;
    if (kart.item) { // AI drivers — and the screenshot autopilot in the player kart
      kart.itemCooldown -= dt;
      if (kart.itemCooldown <= 0 && kart.spinT <= 0) this.useItem(kart);
    }
    return { steer, throttle, brake, drift, useItem: false };
  }

  stepKart(kart, input, dt) {
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    let fSpeed = kart.vx * fx + kart.vy * fy;
    let latSpeed = -kart.vx * fy + kart.vy * fx;
    kart.speed = fSpeed;
    kart.steerVis += ((input.steer || 0) - kart.steerVis) * Math.min(1, dt * 14);
    if (kart.spinT > 0) {
      kart.spinT -= dt;
      kart.angle += dt * 11 * (kart.spinT > 0.55 ? 1 : 0.4);
      fSpeed *= Math.exp(-2.6 * dt); latSpeed *= Math.exp(-2.6 * dt);
    } else if (this.phase === 'racing' || kart.finished) {
      // Arcade steering: some lock even at a crawl, so a spun kart can recover.
      const speedFactor = (0.42 + 0.58 * Math.min(1, Math.abs(fSpeed) / 210)) * (fSpeed < -8 ? -1 : 1);
      const wasDrifting = kart.drifting;
      kart.drifting = !!input.drift && Math.abs(input.steer) > 0.25 && fSpeed > 260;
      if (kart.drifting) {
        kart.driftCharge = Math.min(2.2, kart.driftCharge + dt);
        kart.angle += input.steer * STEER_RATE * 1.28 * speedFactor * dt;
        if (this.rnd() < 0.75) this.spawnSmoke(kart);
        if (Math.abs(latSpeed) > 60) this.skids.push({ x: kart.x, y: kart.y, a: kart.angle, life: 7 });
      } else {
        kart.angle += input.steer * STEER_RATE * speedFactor * dt;
        if (wasDrifting && kart.driftCharge > 0.45) {
          kart.boostT = Math.max(kart.boostT, kart.driftCharge > 1.35 ? 1.5 : 0.8);
          this.emit('boost', kart);
          if (kart.isPlayer) this.say(kart.driftCharge > 1.35 ? '🔥 MEGA drift boost!' : '💨 Drift boost!', 1.1);
        }
        kart.driftCharge = 0;
      }
      const top = kart.boostT > 0 ? BOOST_SPEED : MAX_SPEED * (kart.isPlayer ? 1 : kart.skill + 0.015);
      if (input.throttle) fSpeed += ACCEL * (kart.boostT > 0 ? 1.5 : 1) * dt;
      if (input.brake) fSpeed -= (fSpeed > 12 ? BRAKE : ACCEL * 0.55) * dt;
      fSpeed -= fSpeed * 0.32 * dt;                       // rolling drag
      if (fSpeed > top) fSpeed -= (fSpeed - top) * 1.7 * dt;
      fSpeed = Math.max(-REVERSE_SPEED, fSpeed);
      const grip = kart.drifting ? DRIFT_GRIP : NORMAL_GRIP;
      latSpeed *= Math.exp(-grip * dt);
      if (kart.offTrack && fSpeed > 235) fSpeed -= (fSpeed - 235) * GRASS_DRAG * dt;
    }
    kart.boostT = Math.max(0, kart.boostT - dt);
    kart.shieldT = Math.max(0, kart.shieldT - dt);
    if (kart.boostT > 0 && this.rnd() < 0.9) this.spawnFlame(kart);
    const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
    kart.vx = nfx * fSpeed - nfy * latSpeed;
    kart.vy = nfy * fSpeed + nfx * latSpeed;
    kart.x += kart.vx * dt; kart.y += kart.vy * dt;
    // Track position, lap and finish.
    const near = nearest(kart.x, kart.y, kart.idx);
    const delta = wrapDelta(near.index - kart.idx);
    if (Math.abs(delta) < 60) kart.progress += delta;
    kart.idx = near.index; kart.lateral = near.lateral;
    kart.offTrack = Math.abs(near.lateral) > TRACK_HALF;
    if (Math.abs(near.lateral) > TRACK_HALF + 105) { // soft festival fence
      const p = at(near.index);
      const push = (Math.abs(near.lateral) - (TRACK_HALF + 105)) * Math.sign(near.lateral);
      kart.x -= p.nx * push; kart.y -= p.ny * push;
      kart.vx *= 0.72; kart.vy *= 0.72;
    }
    // A kart wedged stationary for 4 seconds is reset to the centre line.
    if (this.phase === 'racing' && !kart.finished && Math.abs(fSpeed) < 22 && kart.spinT <= 0) {
      kart.stuckT = (kart.stuckT || 0) + dt;
      if (kart.stuckT > 4) {
        const p = pointAt(kart.idx, 0);
        kart.x = p.x; kart.y = p.y; kart.angle = p.angle; kart.vx = 0; kart.vy = 0;
        kart.stuckT = 0; kart.reversing = false;
        this.burst(kart.x, kart.y, 'sparkle', 18);
        if (kart.isPlayer) this.say('↩ Reset to the track!', 1.4);
      }
    } else kart.stuckT = 0;
    const newLap = Math.min(LAPS, Math.max(1, Math.floor(kart.progress / N) + 1));
    if (newLap > kart.lap && !kart.finished) {
      kart.lastLap = this.time - kart.lapStart; kart.lapStart = this.time;
      kart.bestLap = Math.min(kart.bestLap, kart.lastLap);
      kart.lap = newLap;
      if (kart.isPlayer) {
        this.say(newLap === LAPS ? '🏁 FINAL LAP!' : `Lap ${newLap} / ${LAPS}`, 2);
        this.emit('lap', kart);
      }
    }
    if (!kart.finished && kart.progress >= LAPS * N) {
      kart.finished = true; kart.finishTime = this.time;
      kart.lastLap = this.time - kart.lapStart;
      kart.bestLap = Math.min(kart.bestLap, kart.lastLap);
      this.rank();
      if (kart.isPlayer) {
        this.phase = 'finished';
        this.say(kart.place === 1 ? '🏆 YOU WIN THE GRAND PRIX!' : `Finished ${ordinal(kart.place)}!`, 6);
        this.emit('finish', kart);
      }
    }
  }

  spawnSmoke(kart) {
    this.particles.push({
      x: kart.x - Math.cos(kart.angle) * 22, y: kart.y - Math.sin(kart.angle) * 22,
      vx: -kart.vx * 0.12 + (this.rnd() - 0.5) * 40, vy: -kart.vy * 0.12 + (this.rnd() - 0.5) * 40,
      life: 0.65, max: 0.65, size: 13 + this.rnd() * 12, kind: 'smoke',
    });
  }
  spawnFlame(kart) {
    const back = kart.angle + Math.PI + (this.rnd() - 0.5) * 0.35;
    this.particles.push({
      x: kart.x - Math.cos(kart.angle) * 34, y: kart.y - Math.sin(kart.angle) * 34,
      vx: Math.cos(back) * 260, vy: Math.sin(back) * 260,
      life: 0.32, max: 0.32, size: 15 + this.rnd() * 13, kind: 'flame',
    });
  }
  burst(x, y, kind, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2, sp = 60 + this.rnd() * 230;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7, max: 0.7, size: 6 + this.rnd() * 8, kind });
    }
  }

  /** Advance the whole race. `playerInput` drives kart 0 unless autopilot. */
  step(dt, playerInput, autopilot = false) {
    this.events.length = 0;
    if (this.messageT > 0) this.messageT -= dt;
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (after !== before && after >= 0) this.emit(after === 0 ? 'go' : 'beep', this.player);
      if (this.countdown <= 0) { this.phase = 'racing'; this.say('GO! 🏁', 1.2); }
    } else {
      this.time += dt;
    }
    for (const kart of this.karts) {
      const input = kart.isPlayer && !autopilot && !kart.finished
        ? playerInput : this.aiInput(kart, dt);
      if (kart.isPlayer && playerInput && playerInput.useItem && !autopilot) this.useItem(kart);
      this.stepKart(kart, input, dt);
    }
    // Kart-to-kart bumps.
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i], b = this.karts[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0.01 && d < KART_R * 2) {
          const push = (KART_R * 2 - d) / 2, ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
          const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
          if (rel < 0) {
            a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
            b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
            if ((a.isPlayer || b.isPlayer) && rel < -130) this.emit('thud', this.player);
          }
        }
      }
    }
    // Item crates.
    for (const box of this.boxes) {
      if (!box.active) { box.respawn -= dt; if (box.respawn <= 0) box.active = true; continue; }
      for (const kart of this.karts) {
        if (this.phase === 'racing' && !kart.item && Math.hypot(kart.x - box.x, kart.y - box.y) < 46) {
          box.active = false; box.respawn = 6;
          this.giveItem(kart);
          this.burst(box.x, box.y, 'sparkle', 14);
          break;
        }
      }
    }
    // Honey slicks.
    for (const s of this.slicks) {
      s.age += dt;
      for (const kart of this.karts) {
        if (s.age > 0.8 && kart.i !== s.owner && Math.hypot(kart.x - s.x, kart.y - s.y) < 38) {
          this.hitKart(kart, 'honey'); s.life = 0;
        }
      }
    }
    this.slicks = this.slicks.filter((s) => s.age < s.life);
    // Paper rockets home in on the kart ahead.
    for (const r of this.rockets) {
      r.life -= dt;
      const target = this.karts[r.target];
      if (target && !target.finished) {
        const want = Math.atan2(target.y - r.y, target.x - r.x);
        r.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, angDiff(want, r.angle)));
        if (Math.hypot(target.x - r.x, target.y - r.y) < 42) {
          this.hitKart(target, 'rocket'); this.burst(r.x, r.y, 'sparkle', 20); r.life = 0;
        }
      }
      r.speed = Math.min(880, r.speed + 520 * dt);
      r.x += Math.cos(r.angle) * r.speed * dt;
      r.y += Math.sin(r.angle) * r.speed * dt;
      if (this.rnd() < 0.8) this.particles.push({ x: r.x, y: r.y, vx: 0, vy: 0, life: 0.4, max: 0.4, size: 9, kind: 'smoke' });
    }
    this.rockets = this.rockets.filter((r) => r.life > 0);
    for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const s of this.skids) s.life -= dt;
    this.skids = this.skids.filter((s) => s.life > 0).slice(-420);
    this.rank();
  }
}
export const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]}`;
export const fmtTime = (t) => {
  if (!isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};
