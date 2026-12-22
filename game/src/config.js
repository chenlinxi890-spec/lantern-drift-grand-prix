// Lantern Drift Grand Prix — shared tuning. All distances are world units,
// speeds are world units per second, times are seconds.
export const STEP = 1 / 120;          // fixed physics step
export const LAPS = 3;
export const TRACK_HALF = 118;        // half the asphalt width
export const KART_R = 26;             // collision radius
export const RACERS = [
  { name: 'YOU',   body: '#f06423', trim: '#ffd23e', helmet: '#fff3d6', skill: 1.0 },
  { name: 'MISO',  body: '#2e9be6', trim: '#ffffff', helmet: '#173a5e', skill: 0.972 },
  { name: 'PICO',  body: '#37c978', trim: '#0d5c34', helmet: '#eafff1', skill: 0.982 },
  { name: 'NOVA',  body: '#9b5de5', trim: '#f1c0ff', helmet: '#2c1450', skill: 0.99 },
  { name: 'BAMBOO',body: '#f2c230', trim: '#7a4d00', helmet: '#fff8dd', skill: 0.966 },
  { name: 'CORAL', body: '#ff5d8f', trim: '#ffffff', helmet: '#6e1230', skill: 0.975 },
  { name: 'SLATE', body: '#5b6b7a', trim: '#cfd8e3', helmet: '#101820', skill: 0.962 },
  { name: 'MINT',  body: '#2fd4c4', trim: '#075e57', helmet: '#eafffb', skill: 0.978 },
];
export const ITEMS = {
  pepper: { icon: '🌶', label: 'Sun Pepper' },
  bubble: { icon: '🫧', label: 'Bubble Shield' },
  honey:  { icon: '🍯', label: 'Honey Slick' },
  rocket: { icon: '🚀', label: 'Paper Rocket' },
};
export const MAX_SPEED = 560;
export const BOOST_SPEED = 800;
export const ACCEL = 430;
export const BRAKE = 620;
export const REVERSE_SPEED = 190;
export const STEER_RATE = 3.05;       // rad/s at full lock, scaled by speed
export const DRIFT_GRIP = 2.1;        // lateral grip while drifting (lower = slidier)
export const NORMAL_GRIP = 11.5;
export const GRASS_DRAG = 1.15;       // extra drag off the asphalt
export const COUNTDOWN = 3.4;
