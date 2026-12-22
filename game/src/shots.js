// Screenshot scenes (?shot=grid|race|item|finish). Each fast-forwards the real
// simulation with the autopilot driving the player kart, so every frame is a
// genuine render of gameplay: grid start, pack racing, item boost, victory.
import { STEP } from './config.js';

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
    run(world, 17); // through countdown into a packed first lap
    if (!world.player.item) world.player.item = 'rocket';
    return 'race';
  }
  if (name === 'item') {
    run(world, 37);
    // Catch the player mid Sun Pepper boost among the item crates.
    world.player.item = null;
    world.player.boostT = 1.6;
    world.say('🌶 Sun Pepper boost!', 2.4);
    run(world, 0.55);
    world.player.boostT = Math.max(world.player.boostT, 1.1);
    return 'race';
  }
  if (name === 'finish') {
    // A full race run by the real rules (seed chosen so the autopilot's
    // drive wins it): three laps, items, traffic — then the chequered line.
    world.reset(1839);
    let guard = 0;
    while (world.phase !== 'finished' && guard++ < 300 / STEP) world.step(STEP, null, true);
    run(world, 0.9); // victory moment: rivals still crossing behind
    return 'race';
  }
  return 'title';
}
