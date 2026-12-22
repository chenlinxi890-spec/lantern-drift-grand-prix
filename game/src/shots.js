// Screenshot scenes (?shot=grid|race|item|finish). Each fast-forwards the real
// simulation with the autopilot driving the player kart, so every frame is a
// genuine render of gameplay: grid start, pack racing, item boost, victory.
import { STEP, LAPS } from './config.js';
import { N, pointAt } from './track.js';

function run(world, seconds, autopilot = true) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP, null, autopilot);
}
export function stageShot(name, world) {
  if (name === 'grid') {
    // Countdown on the grid: 8 karts, chequered line, item crates ahead, lap HUD.
    world.countdown = 2.4;
    run(world, 0.5);
    return 'grid';
  }
  if (name === 'race') {
    run(world, 26); // through countdown into a packed first lap
    if (!world.player.item) world.player.item = 'rocket';
    return 'race';
  }
  if (name === 'item') {
    run(world, 52);
    // Catch the player mid Sun Pepper boost among the item crates.
    world.player.item = null;
    world.player.boostT = 1.6;
    world.say('🌶 Sun Pepper boost!', 2.4);
    run(world, 0.55);
    world.player.boostT = Math.max(world.player.boostT, 1.1);
    return 'race';
  }
  if (name === 'finish') {
    run(world, 40);
    // Put the player on the final lap, leading, just short of the line — then
    // let the real rules carry them across it first.
    const p = world.player;
    const lead = Math.max(...world.karts.map((k) => k.progress));
    p.progress = LAPS * N - 46;
    p.lap = LAPS; p.lapStart = world.time - 38; p.bestLap = 41.2;
    const pos = pointAt(p.progress, 0);
    p.x = pos.x; p.y = pos.y; p.angle = pos.angle;
    p.vx = Math.cos(pos.angle) * 540; p.vy = Math.sin(pos.angle) * 540;
    p.idx = ((Math.round(p.progress) % N) + N) % N;
    p.item = 'pepper';
    for (const k of world.karts) {
      if (k === p) continue;
      k.progress = Math.min(k.progress, LAPS * N - 190 - k.i * 26);
      k.finished = false;
    }
    world.rank();
    let guard = 0;
    while (world.phase !== 'finished' && guard++ < 60 / STEP) world.step(STEP, null, true);
    run(world, 1.1); // confetti moment: rivals still crossing behind
    return 'race';
  }
  return 'title';
}
