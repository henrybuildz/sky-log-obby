/** Every tuning number lives here. Units are world units and seconds. */
export const PHYSICS = {
  steerSpeed: 14, // top sideways speed
  jumpVelocity: 18,
  gravity: 50,
  coyoteTime: 0.15,
  jumpBuffer: 0.15,
  groundAccel: 140, // sideways steering on the ground
  airAccel: 90, // and in mid-air
  maxFallSpeed: 60,
  step: 1 / 120, // fixed physics timestep
  fallLimit: 15, // respawn this far below the last checkpoint
  respawnDelay: 0.25, // must stay under 0.5
  playerHalfWidth: 0.7,
  playerHeight: 3.5,
  ledgeAssist: 0.5, // feet this far below a top edge still climb onto it
};

/** The endless run. Forward speed depends only on how far along the course you are. */
export const RUN = {
  minSpeed: 14,
  maxSpeed: 26,
  rampDistance: 3000, // top speed is reached about here
  lives: 3,
  countdown: 5, // seconds before running again after a fall
  skipGuard: 0.4, // presses this soon after a fall do not skip the countdown
  checkpointTime: 1.4, // length of a checkpoint platform, in seconds of running
  generateAhead: 450, // keep at least this much course built in front
  shakeTime: 0.3, // a platform left behind shakes this long,
  fallTime: 1.5, // then falls for this long before it is reused
};

export const TOUCH = {
  touchSteer: 0.1, // world units the log moves per pixel a finger slides
  tapTime: 0.2, // a finger lifted within this many seconds...
  tapDistance: 12, // ...that never moved more than this many pixels, was a tap: jump
  deadZone: 4, // pixels of sideways movement ignored before steering starts
  brake: 80, // how hard it slows into the target (keep under PHYSICS.airAccel)
  ease: 25, // how briskly it closes the last bit
};

export const CAMERA = {
  pitch: (27 * Math.PI) / 180,
  distance: 19,
  portraitDistance: 23,
  lookAhead: 6,
  lookUp: 1.5,
  fov: 62,
  portraitFov: 72,
  follow: 10, // higher = tighter follow (sideways and up/down)
};

export const GRAPHICS = {
  low: { pixelRatio: 1.25, shadowMap: 1024 },
  high: { pixelRatio: 2, shadowMap: 2048 },
  touchHigh: { pixelRatio: 1.5 }, // High on phones and tablets
  aoSamples: { desktop: 12, touch: 6 },
  exposure: 1.0,
  light: { sky: 1.5, sun: 2.0, environment: 0.35 },
  bloom: { strength: 0.55, radius: 0.35 },
  ao: { intensity: 0.75, radius: 1.3 },
  godRayOpacity: 0.1,
};
