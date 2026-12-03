// Everything the player sees, painted on one canvas: the whole circuit at once (the
// track fits the 1280x800 frame, so one screenshot shows the full course), the cars, the
// skid marks, the HUD with lap, speed, time and position, a minimap, and the title,
// countdown, pause and results screens. No images: every visual is drawn from code.
import { FIELD, COLORS, PLAYER, RACE } from './config.js';
import { ROAD_HALF } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

/** Format seconds as M:SS.mmm — the race clock and the lap times. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function createRenderer(canvas, track, random) {
  const ctx = canvas.getContext('2d');
  const W = FIELD.width;
  const H = FIELD.height;

  // Grass speckles, fixed by the seed so the frame is the same every run.
  const speckles = [];
  for (let i = 0; i < 420; i += 1) {
    speckles.push({ x: random() * W, y: random() * H, r: 1 + random() * 2.4, a: 0.05 + random() * 0.08 });
  }
  // A few trees and tyre stacks outside the road, for a circuit that feels like a place.
  const trees = [];
  for (let i = 0; i < 26; i += 1) {
    const x = 30 + random() * (W - 60);
    const y = 30 + random() * (H - 60);
    trees.push({ x, y, r: 10 + random() * 9 });
  }

  function fit() {
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.width = Math.round(W * scale * window.devicePixelRatio);
    canvas.height = Math.round(H * scale * window.devicePixelRatio);
    canvas.style.width = `${Math.round(W * scale)}px`;
    canvas.style.height = `${Math.round(H * scale)}px`;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  function tracePath() {
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.count; i += 1) ctx.lineTo(track.samples[i].x, track.samples[i].y);
    ctx.closePath();
  }

  function drawGrass() {
    ctx.fillStyle = COLORS.grassA;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = COLORS.grassB;
    for (let y = 0; y < H; y += 80) {
      if ((y / 80) % 2 === 0) ctx.fillRect(0, y, W, 40);
    }
    ctx.fillStyle = '#ffffff';
    for (const s of speckles) {
      ctx.globalAlpha = s.a;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTrack(startIndex) {
    // White edge, then asphalt, then a dashed centre line.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    tracePath();
    ctx.strokeStyle = COLORS.asphaltEdge;
    ctx.lineWidth = ROAD_HALF * 2 + 10;
    ctx.stroke();
    tracePath();
    ctx.strokeStyle = COLORS.asphalt;
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.stroke();
    tracePath();
    ctx.strokeStyle = 'rgba(245, 242, 232, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red-and-white curbs on both edges, one dash every few samples.
    for (let i = 0; i < track.count; i += 6) {
      const s = track.samples[i];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const red = (i / 6) % 2 === 0;
      ctx.strokeStyle = red ? COLORS.curbRed : COLORS.curbWhite;
      ctx.lineWidth = 7;
      for (const side of [-1, 1]) {
        const x1 = s.x + nx * ROAD_HALF * side;
        const y1 = s.y + ny * ROAD_HALF * side;
        const n2 = track.samples[(i + 5) % track.count];
        const x2 = n2.x - Math.sin(n2.angle) * ROAD_HALF * side;
        const y2 = n2.y + Math.cos(n2.angle) * ROAD_HALF * side;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    drawStartLine(startIndex);
  }

  function drawStartLine(startIndex) {
    const s = track.samples[startIndex];
    const dx = Math.cos(s.angle);
    const dy = Math.sin(s.angle);
    const nx = -dy;
    const ny = dx;
    const cols = 8;
    const rows = 2;
    const cell = (ROAD_HALF * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const along = (r - 0.5) * 7;
        const across = -ROAD_HALF + c * cell;
        const x = s.x + dx * along + nx * across;
        const y = s.y + dy * along + ny * across;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f9fa' : '#14161a';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle);
        ctx.fillRect(0, 0, 8, cell + 1);
        ctx.restore();
      }
    }
  }

  function drawSkids(car) {
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.55)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const skid of car.skids) {
      ctx.globalAlpha = skid.life * 0.5;
      ctx.beginPath();
      ctx.moveTo(skid.x - Math.cos(skid.angle) * 14, skid.y - Math.sin(skid.angle) * 14);
      ctx.lineTo(skid.x + Math.cos(skid.angle) * 14, skid.y + Math.sin(skid.angle) * 14);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(x, y, angle, color, number, isPlayer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // Shadow, then the body: nose, cabin, wing and number, told apart by colour.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.beginPath();
    ctx.roundRect(-PLAYER.length / 2 + 3, -PLAYER.width / 2 + 3, PLAYER.length, PLAYER.width, 6);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-PLAYER.length / 2, -PLAYER.width / 2, PLAYER.length, PLAYER.width, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.roundRect(-4, -7, 12, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#14161a';
    ctx.fillRect(-PLAYER.length / 2 - 2, -PLAYER.width / 2 + 1, 5, 5);
    ctx.fillRect(-PLAYER.length / 2 - 2, PLAYER.width / 2 - 6, 5, 5);
    ctx.fillStyle = isPlayer ? '#ffd43b' : 'rgba(255,255,255,0.9)';
    ctx.fillRect(PLAYER.length / 2 - 4, -PLAYER.width / 2 + 2, 3, PLAYER.width - 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), -8, 0);
    ctx.restore();
  }

  function drawTrees() {
    for (const t of trees) {
      // Keep trees fully off the road: skip any whose canopy touches asphalt.
      let onRoad = false;
      for (let i = 0; i < track.count; i += 1) {
        const s = track.samples[i];
        if ((s.x - t.x) ** 2 + (s.y - t.y) ** 2 < (ROAD_HALF + t.r + 6) ** 2) {
          onRoad = true;
          break;
        }
      }
      if (onRoad) continue;
      ctx.fillStyle = '#2b7a3d';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#37a24e';
      ctx.beginPath();
      ctx.arc(t.x - 3, t.y - 3, t.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = COLORS.hudBg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function drawHud(view) {
    const { player, position, raceTime } = view;
    const speedKmh = Math.round(Math.abs(player.speed) * 0.55);
    ctx.textBaseline = 'alphabetic';
    // LAP — big, top left.
    panel(16, 14, 190, 74);
    ctx.fillStyle = COLORS.hudAccent;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LAP', 30, 36);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`${Math.min(player.lap, RACE.laps)} / ${RACE.laps}`, 30, 72);
    // SPEED — big, top centre.
    panel(W / 2 - 110, 14, 220, 74);
    ctx.fillStyle = COLORS.hudAccent;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPEED', W / 2, 36);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`${speedKmh}`, W / 2 - 18, 72);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#adb5bd';
    ctx.fillText('km/h', W / 2 + 62, 72);
    if (player.offTrack && Math.abs(player.speed) > 30) {
      ctx.fillStyle = '#ffa94d';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('OFF TRACK', W / 2, 104);
    }
    // TIME, POSITION, BEST — top right.
    panel(W - 286, 14, 270, 74);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.hudAccent;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('TIME', W - 272, 36);
    ctx.fillText('POS', W - 172, 36);
    ctx.fillText('BEST LAP', W - 102, 36);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(formatTime(raceTime).slice(0, 7), W - 272, 68);
    ctx.fillText(`${position} / 4`, W - 172, 68);
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(player.bestLap === null ? '--:--' : formatTime(player.bestLap).slice(0, 7), W - 102, 66);
    // Flash message (LAP 2, FINAL LAP, WRONG WAY never shows: the loop has no wrong way).
    if (view.flash && view.flashUntil > performance.now()) {
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.hudAccent;
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText(view.flash, W / 2, 170);
    }
    drawMinimap(view);
  }

  function drawMinimap(view) {
    const mw = 168;
    const mh = 106;
    const x0 = W - mw - 16;
    const y0 = H - mh - 16;
    panel(x0 - 8, y0 - 8, mw + 16, mh + 16);
    const sx = mw / W;
    const sy = mh / H;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x * sx + x0, track.samples[0].y * sy + y0);
    for (let i = 1; i < track.count; i += 1) {
      ctx.lineTo(track.samples[i].x * sx + x0, track.samples[i].y * sy + y0);
    }
    ctx.closePath();
    ctx.stroke();
    const dot = (x, y, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x * sx + x0, y * sy + y0, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const rival of view.rivals) dot(rival.x, rival.y, rival.color, 3.5);
    dot(view.player.x, view.player.y, '#ffffff', 4.5);
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(view.player.x * sx + x0, view.player.y * sy + y0, 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawTitle(view) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('SUNSET SPRINT  •  3 LAPS  •  4 CARS', W / 2, 218);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 92px system-ui, sans-serif';
    ctx.fillText('KESTREL RING', W / 2, 310);
    ctx.fillStyle = '#dee2e6';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('A top-down circuit racer — brake early, drift the hairpin, own the S-curves.', W / 2, 356);
    panel(W / 2 - 330, 396, 660, 118);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('↑ / W  accelerate      ↓ / S  brake & reverse      ← → / A D  steer', W / 2, 432);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('SPACE handbrake drift  •  P pause  •  R restart  •  click also works', W / 2, 466);
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(view.bestMs ? `Best race: ${formatTime(view.bestMs / 1000)}  —  press ENTER or click to race` : 'Press ENTER or click to race', W / 2, 566);
  }

  function drawCountdown(view) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 14, 20, 0.35)';
    ctx.fillRect(0, 0, W, H);
    const label = view.countdown > 0 ? String(Math.ceil(view.countdown)) : 'GO!';
    ctx.fillStyle = view.countdown > 0 ? '#ff6b6b' : '#69db7c';
    ctx.font = 'bold 150px system-ui, sans-serif';
    ctx.fillText(label, W / 2, H / 2 + 50);
    // Three lights above the number.
    for (let i = 0; i < 3; i += 1) {
      const lit = view.countdown <= 3 - i && view.countdown > 0;
      ctx.fillStyle = lit ? '#ff6b6b' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(W / 2 - 60 + i * 60, H / 2 - 130, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.66)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('P or Esc to resume  •  R to restart', W / 2, H / 2 + 48);
  }

  function drawFinish(view) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('RACE COMPLETE', W / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    const suffix = view.position === 1 ? 'st' : view.position === 2 ? 'nd' : view.position === 3 ? 'rd' : 'th';
    ctx.fillText(`You finished ${view.position}${suffix} of 4`, W / 2, 258);
    panel(W / 2 - 250, 300, 500, 190);
    ctx.fillStyle = '#adb5bd';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TOTAL TIME', W / 2 - 220, 340);
    ctx.fillText('BEST LAP', W / 2 - 220, 380);
    ctx.fillText('LAP TIMES', W / 2 - 220, 420);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(formatTime(view.player.finishTime), W / 2 - 40, 342);
    ctx.fillText(view.player.bestLap === null ? '--' : formatTime(view.player.bestLap), W / 2 - 40, 382);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(view.player.lapTimes.map((t) => formatTime(t).slice(0, 7)).join('   '), W / 2 - 40, 421);
    if (view.newBest) {
      ctx.fillStyle = '#69db7c';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ NEW BEST RACE ★', W / 2, 468);
    }
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press R or ENTER to race again', W / 2, 540);
  }

  return {
    /** Paint one frame. `view` carries the world, the screen and the HUD numbers. */
    draw(view) {
      drawGrass();
      drawTrack(view.startIndex);
      drawTrees();
      drawSkids(view.player);
      // Rivals behind the player on screen so the player's car reads first.
      for (const rival of view.rivals) {
        drawCar(rival.x, rival.y, rival.angle, rival.color, rival.number, false);
      }
      drawCar(view.player.x, view.player.y, view.player.angle, COLORS.playerColor, 7, true);
      // Speed you can see: streaks at the frame's edges when flat out.
      const speedRatio = Math.abs(view.player.speed) / PLAYER.maxSpeed;
      if (view.screen === SCREEN_PLAY && speedRatio > 0.78) {
        ctx.strokeStyle = `rgba(255,255,255,${(speedRatio - 0.78) * 1.4})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i += 1) {
          const y = ((i * 137 + performance.now() / 3) % (H + 120)) - 60;
          ctx.beginPath();
          ctx.moveTo(6, y);
          ctx.lineTo(46, y);
          ctx.moveTo(W - 6, H - y);
          ctx.lineTo(W - 46, H - y);
          ctx.stroke();
        }
      }
      if (view.screen !== SCREEN_TITLE) drawHud(view);
      if (view.screen === SCREEN_TITLE) drawTitle(view);
      if (view.screen === SCREEN_COUNTDOWN) drawCountdown(view);
      if (view.screen === SCREEN_PAUSED) drawPaused();
      if (view.screen === SCREEN_FINISH) drawFinish(view);
    },
  };
}
