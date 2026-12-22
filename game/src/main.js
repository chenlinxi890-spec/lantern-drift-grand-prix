// Lantern Drift Grand Prix — entry point: input, game loop, menus, sound.
import { STEP, ITEMS } from './config.js';
import { World, ordinal } from './world.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const menu = document.getElementById('menu');
const startBtn = document.getElementById('startBtn');
const howBtn = document.getElementById('howBtn');
const how = document.getElementById('how');
const soundBtn = document.getElementById('soundBtn');
const itemBtn = document.getElementById('itemBtn');
const pauseBtn = document.getElementById('pauseBtn');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261223;
const world = new World(seed);
const renderer = new Renderer(canvas);
const sound = new Sound();
renderer.resize();
addEventListener('resize', () => renderer.resize());

let mode = 'title'; // title | race | paused | grid (screenshot)
const keys = new Set();
let pointer = null; // {x} while mouse held: steer + accelerate
let useQueued = false;

const shot = params.get('shot');
if (shot) {
  mode = stageShot(shot, world);
  menu.hidden = true;
  itemBtn.hidden = false; pauseBtn.hidden = true;
  updateItemBtn();
  renderer.draw(world, mode);
  // A few extra frames so glow/particles settle identically every capture.
  renderer.draw(world, mode); renderer.draw(world, mode);
} else {
  renderer.draw(world, 'title');
}

function updateItemBtn() {
  const item = world.player.item;
  itemBtn.textContent = item ? ITEMS[item].icon : '★';
  itemBtn.style.opacity = item ? '1' : '0.45';
  itemBtn.title = item ? `Use ${ITEMS[item].label} (Space)` : 'No item — grab a glowing crate';
}
function startRace() {
  sound.ensure();
  world.reset(seed + Math.floor(Math.random() * 100000));
  renderer.camInit = false;
  mode = 'race';
  menu.hidden = true; itemBtn.hidden = false; pauseBtn.hidden = false;
  updateItemBtn();
  status.textContent = 'Race starting. Countdown on the grid.';
}
startBtn.addEventListener('click', startRace);
howBtn.addEventListener('click', () => { how.hidden = !how.hidden; });
soundBtn.addEventListener('click', () => {
  sound.ensure();
  soundBtn.textContent = sound.toggleMute() ? '🔇 Sound Off' : '🔊 Sound On';
});
itemBtn.addEventListener('click', () => { useQueued = true; });
pauseBtn.addEventListener('click', () => togglePause());
function togglePause() {
  if (mode === 'race') { mode = 'paused'; pauseBtn.textContent = '▶'; }
  else if (mode === 'paused') { mode = 'race'; pauseBtn.textContent = '⏸'; }
}

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === ' ' && !e.repeat) useQueued = true;
  if (k === 'enter' && (mode === 'title' || world.phase === 'finished')) startRace();
  if (k === 'p' || k === 'escape') togglePause();
  if (k === 'r' && mode !== 'title') startRace();
  if (k === 'm') soundBtn.click();
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', (e) => { pointer = { x: e.clientX }; sound.ensure(); });
addEventListener('pointermove', (e) => { if (pointer) pointer.x = e.clientX; });
addEventListener('pointerup', () => { pointer = null; });

function readInput() {
  let steer = 0, throttle = 0, brake = 0;
  if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
  if (keys.has('d') || keys.has('arrowright')) steer += 1;
  if (keys.has('w') || keys.has('arrowup')) throttle = 1;
  if (keys.has('s') || keys.has('arrowdown')) brake = 1;
  if (pointer && mode === 'race') {
    throttle = 1;
    steer = Math.max(-1, Math.min(1, (pointer.x - innerWidth / 2) / (innerWidth * 0.28)));
  }
  const drift = keys.has('shift');
  const input = { steer, throttle, brake, drift, useItem: useQueued };
  useQueued = false;
  return input;
}

let last = performance.now(), acc = 0, announcedPlace = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (shot) return; // screenshot scenes are staged once, deterministically
  if (mode === 'title') { renderer.draw(world, 'title'); return; }
  if (mode === 'paused') { renderer.draw(world, 'paused'); sound.setEngine(0, false); return; }
  acc += dt;
  const input = readInput();
  let first = true;
  while (acc >= STEP) {
    world.step(STEP, first ? input : { ...input, useItem: false });
    first = false; acc -= STEP;
    for (const ev of world.events) handleEvent(ev);
  }
  const p = world.player;
  sound.setEngine(Math.abs(p.speed) / 620, p.boostT > 0);
  if (p.place !== announcedPlace && world.phase === 'racing') {
    announcedPlace = p.place;
    status.textContent = `You are ${ordinal(p.place)} of ${world.karts.length}, lap ${p.lap} of 3.`;
  }
  updateItemBtn();
  renderer.draw(world, 'race');
}
function handleEvent(ev) {
  const mine = ev.kart && ev.kart.isPlayer;
  if (ev.type === 'beep') sound.beep(false);
  if (ev.type === 'go') sound.beep(true);
  if (ev.type === 'pickup' && mine) sound.pickup();
  if (ev.type === 'boost' && mine) sound.boost();
  if (ev.type === 'shield' && mine) sound.shield();
  if (ev.type === 'rocket' && mine) sound.rocket();
  if (ev.type === 'spin' && mine) { sound.spin(); renderer.shake = 14; }
  if (ev.type === 'thud' && mine) { sound.thud(); renderer.shake = 9; }
  if (ev.type === 'lap' && mine) sound.lap();
  if (ev.type === 'finish' && mine) { sound.fanfare(); world.burst(world.player.x, world.player.y, 'sparkle', 42); }
}
requestAnimationFrame(frame);
