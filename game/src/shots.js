// The screenshot scenes behind ?shot=start|play|battle|end. Each one plays the real
// rules forward from a fresh world for a fixed amount of time, every car driven by the
// same autopilot the rivals use in a live race, so the frame is what a real race looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Seconds of racing the play scene shows (mid lap 1, cars bunched). */
const PLAY_SECONDS = 16;
/** Seconds of racing the battle scene shows (lap 2, late — cars through the left side). */
const BATTLE_SECONDS = 20;
/** The end scene plays until the player finishes, or this long, whichever is first. */
const END_LIMIT_SECONDS = 300;

/** Run the world forward `seconds` of race time, autopilot on every car. */
function simulate(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, null);
    if (world.state.player.finished) break;
  }
}

/**
 * Set `world` to the named scene (start, play, battle or end; any other name is start)
 * and return the screen to draw over it and the best time to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'battle' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    simulate(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'battle') {
    simulate(world, BATTLE_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  simulate(world, END_LIMIT_SECONDS);
  // Only a finished player gets the results screen; if the autopilot somehow never
  // finishes, show the race still running rather than a 0:00.0 result.
  if (world.state.player.finished) return { screen: SCREEN_OVER, best: world.state.player.finishMs };
  return { screen: SCREEN_PLAY, best: 0 };
}
