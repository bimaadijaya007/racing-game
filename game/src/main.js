// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, countdown, play (with pause) and
// race complete. ?seed=N fixes the rivals and the grass. ?shot=start|race|finish (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, PLAYER, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack, startSample, sampleDistance } from './track.js';
import { createPlayerCar, stepPlayerCar, checkFinishLine } from './car.js';
import { createRivals, stepRivals, racePosition, buildStandings } from './rivals.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
const COUNTDOWN_SECONDS = 3;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = buildTrack();
const startIndex = startSample(track);
const renderer = createRenderer(canvas, track, random);
const audio = createAudio();

function readBestMs() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBestMs(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best race then lasts this visit only.
  }
}

function runShot(name) {
  const view = stageShot(name, track, startIndex, createRandom(seed));
  let painted = 0;
  function paint() {
    renderer.draw(view);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let bestMs = readBestMs();
  let player = createPlayerCar(track, startIndex);
  let rivals = createRivals(track, startIndex, createRandom(seed));
  let raceTime = 0;
  let countdown = COUNTDOWN_SECONDS;
  let lastCountSecond = COUNTDOWN_SECONDS;
  let flash = null;
  let flashUntil = 0;
  let newBest = false;
  let accumulator = 0;
  let last = performance.now();

  function position() {
    return racePosition(player.totalProgress, rivals);
  }

  function resetRace() {
    player = createPlayerCar(track, startIndex);
    rivals = createRivals(track, startIndex, createRandom(seed));
    raceTime = 0;
    countdown = COUNTDOWN_SECONDS;
    lastCountSecond = COUNTDOWN_SECONDS;
    flash = null;
    newBest = false;
    screen = SCREEN_COUNTDOWN;
    audio.countBeep(false);
  }

  function view() {
    return {
      player,
      rivals,
      track,
      startIndex,
      raceTime,
      position: position(),
      standings: buildStandings(player, rivals),
      screen,
      countdown,
      flash,
      flashUntil,
      newBest,
      bestMs,
    };
  }

  function announce(text) {
    status.textContent = text;
  }

  function step(dt) {
    if (screen === SCREEN_COUNTDOWN) {
      countdown -= dt;
      const whole = Math.ceil(countdown);
      if (whole !== lastCountSecond && whole > 0) {
        lastCountSecond = whole;
        audio.countBeep(false);
      }
      if (countdown <= 0) {
        screen = SCREEN_PLAY;
        audio.countBeep(true);
        announce('Go! Lap 1 of 3.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const prevDist = sampleDistance(track, player.sample);
    stepPlayerCar(player, input.held, dt, track, true);
    stepRivals(rivals, dt, track, player.totalProgress, raceTime, 3);
    raceTime += dt;
    audio.setEngine(Math.abs(player.speed) / PLAYER.maxSpeed, player.drifting);
    const result = checkFinishLine(player, prevDist, track);
    if (result === 'lap') {
      audio.lapBeep();
      flash = player.lap === 3 ? 'FINAL LAP' : `LAP ${player.lap}/3`;
      flashUntil = performance.now() + 2200;
      announce(`${flash}. Position ${position()} of 4.`);
    } else if (result === 'finish') {
      screen = SCREEN_FINISH;
      audio.setEngine(0, false);
      audio.finishJingle();
      const ms = Math.round(player.finishTime * 1000);
      if (bestMs === 0 || ms < bestMs) {
        newBest = true;
        bestMs = ms;
        saveBestMs(ms);
      }
      announce(`Race complete. You finished ${position()} of 4 in ${player.finishTime.toFixed(1)} seconds.`);
    }
  }

  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    for (const action of input.takePressed()) {
      audio.unlock();
      if (action === ACTION_CONFIRM) {
        if (screen === SCREEN_TITLE) resetRace();
        else if (screen === SCREEN_FINISH) resetRace();
      } else if (action === ACTION_PAUSE) {
        if (screen === SCREEN_PLAY) {
          screen = SCREEN_PAUSED;
          audio.setEngine(0, false);
        } else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      } else if (action === ACTION_RESTART) {
        if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_FINISH) resetRace();
      }
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        step(STEP);
        accumulator -= STEP;
      }
    }
    renderer.draw(view());
    requestAnimationFrame(frame);
  }

  // What a play-test reads: the live race state, for asserting laps and speed.
  // The centreline samples, for a play-test driver that steers by them.
  window.__track = track.samples;
  window.__race = {
    get lap() { return player.lap; },
    get speed() { return player.speed; },
    get raceTime() { return raceTime; },
    get position() { return position(); },
    get finished() { return player.finished; },
    get screen() { return screen; },
    get x() { return player.x; },
    get y() { return player.y; },
    get angle() { return player.angle; },
    get offTrack() { return player.offTrack; },
    get bestLap() { return player.bestLap; },
  };
  announce('Kestrel Ring. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
