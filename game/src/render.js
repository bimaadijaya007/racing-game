// Everything the player sees, painted on one canvas: a camera that follows the car
// through a 2400x1500 world (the whole circuit lives in the minimap), layered
// scenery — grandstand, pit building, billboards, tyre stacks, trees, light poles, a
// start gantry — under a warm sunset wash, then the cars with their drift smoke, the
// HUD with lap, speed, time, position and a live standings tower, and the title,
// countdown, pause and results screens. No images: every visual is drawn from code,
// and every random-looking detail comes from the seeded generator, so a fixed seed
// always paints the same frame.
import { FIELD, WORLD, COLORS, PLAYER, RACE } from './config.js';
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

/** Fixed scenery: grandstand and pit building in the infield, billboards trackside. */
const GRANDSTAND = { x: 780, y: 1044, w: 398, h: 137 };
const PIT_BUILDING = { x: 1276, y: 1059, w: 416, h: 104 };
const BILLBOARDS = [
  { x: 1187, y: 185, w: 218, h: 48, text: 'SUNSET GP', bg: '#f08c00', fg: '#1a1207' },
  { x: 373, y: 185, w: 218, h: 48, text: 'APEX TYRES', bg: '#1971c2', fg: '#ffffff' },
  { x: 1714, y: 900, w: 218, h: 48, text: 'TURBO FUEL', bg: '#e5484d', fg: '#ffffff' },
];
const LIGHT_POLES = [[651, 900], [910, 622], [1714, 585], [1862, 1112]];
const SEAT_COLORS = ['#e8590c', '#ffd43b', '#4dabf7', '#f1f3f5', '#ff8787', '#69db7c'];

export function createRenderer(canvas, track, random) {
  const ctx = canvas.getContext('2d');
  const W = FIELD.width;
  const H = FIELD.height;
  const WW = WORLD.width;
  const WH = WORLD.height;

  /** Distance from a point to the nearest centreline sample (build-time checks). */
  function trackDistance(x, y) {
    let best = Infinity;
    for (let i = 0; i < track.count; i += 2) {
      const s = track.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  // Grass speckles, fixed by the seed so the frame is the same every run.
  const speckles = [];
  for (let i = 0; i < 700; i += 1) {
    speckles.push({ x: random() * WW, y: random() * WH, r: 1.6 + random() * 4, a: 0.05 + random() * 0.08 });
  }
  // Asphalt grain: a dot of wear somewhere across the road at every other sample.
  const grain = [];
  for (let i = 0; i < track.count; i += 2) {
    const s = track.samples[i];
    const off = (random() * 2 - 1) * (ROAD_HALF - 7);
    grain.push({
      x: s.x - Math.sin(s.angle) * off,
      y: s.y + Math.cos(s.angle) * off,
      r: 0.8 + random() * 1.6,
      light: random() > 0.5,
      a: 0.04 + random() * 0.07,
    });
  }
  // Trees outside the road, each checked clear of the asphalt and the buildings.
  const trees = [];
  for (let i = 0; i < 160 && trees.length < 56; i += 1) {
    const x = 48 + random() * (WW - 96);
    const y = 48 + random() * (WH - 96);
    const r = 19 + random() * 17;
    if (trackDistance(x, y) < ROAD_HALF + r + 22) continue;
    let blocked = false;
    for (const b of [GRANDSTAND, PIT_BUILDING, ...BILLBOARDS]) {
      if (x > b.x - r - 10 && x < b.x + b.w + r + 10 && y > b.y - r - 10 && y < b.y + b.h + r + 28) blocked = true;
    }
    if (!blocked) trees.push({ x, y, r });
  }
  // Grandstand crowd: rows of seat dots, colours from the seed.
  const seats = [];
  for (let row = 0; row < 5; row += 1) {
    for (let k = 0; k < 26; k += 1) {
      seats.push({
        x: GRANDSTAND.x + 16 + k * ((GRANDSTAND.w - 32) / 26),
        y: GRANDSTAND.y + 52 + row * 17.5,
        color: SEAT_COLORS[Math.floor(random() * SEAT_COLORS.length)],
      });
    }
  }
  // Tyre stacks on the outside of the sharpest corners, spaced around the lap.
  const tyreStacks = [];
  {
    let lastPick = -1000;
    for (let i = 0; i < track.count; i += 2) {
      const s = track.samples[i];
      const c = Math.abs(s.curvature);
      if (c < 0.07 || i - lastPick < 150) continue;
      let isMax = true;
      for (let j = -24; j <= 24; j += 4) {
        const o = track.samples[(i + j + track.count) % track.count];
        if (Math.abs(o.curvature) > c) { isMax = false; break; }
      }
      if (!isMax) continue;
      const side = -Math.sign(s.curvature);
      const x = s.x - Math.sin(s.angle) * side * (ROAD_HALF + 30);
      const y = s.y + Math.cos(s.angle) * side * (ROAD_HALF + 30);
      if (trackDistance(x, y) < ROAD_HALF + 20) continue;
      tyreStacks.push({ x, y, flip: tyreStacks.length % 2 === 0 });
      lastPick = i;
      if (tyreStacks.length >= 8) break;
    }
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
    ctx.fillRect(0, 0, WW, WH);
    ctx.fillStyle = COLORS.grassB;
    for (let y = 0; y < WH; y += 148) {
      if ((y / 148) % 2 === 0) ctx.fillRect(0, y, WW, 74);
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
    // Worn grain on the asphalt.
    for (const g of grain) {
      ctx.globalAlpha = g.a;
      ctx.fillStyle = g.light ? '#e9ecef' : '#14161a';
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    tracePath();
    ctx.strokeStyle = 'rgba(245, 242, 232, 0.55)';
    ctx.lineWidth = 5;
    ctx.setLineDash([44, 52]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red-and-white curbs on both edges, one dash every few samples.
    for (let i = 0; i < track.count; i += 6) {
      const s = track.samples[i];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const red = (i / 6) % 2 === 0;
      ctx.strokeStyle = red ? COLORS.curbRed : COLORS.curbWhite;
      ctx.lineWidth = 12;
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
    drawGantry(startIndex);
  }

  function drawStartLine(startIndex) {
    const s = track.samples[startIndex];
    const dx = Math.cos(s.angle);
    const dy = Math.sin(s.angle);
    const nx = -dy;
    const ny = dx;
    const cols = 10;
    const rows = 3;
    const cell = (ROAD_HALF * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const along = (r - 1) * 12;
        const across = -ROAD_HALF + c * cell;
        const x = s.x + dx * along + nx * across;
        const y = s.y + dy * along + ny * across;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f9fa' : '#14161a';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle);
        ctx.fillRect(0, 0, 13, cell + 1);
        ctx.restore();
      }
    }
  }

  /** The start gantry: two posts and a named banner spanning the line. */
  function drawGantry(startIndex) {
    const s = track.samples[startIndex];
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    ctx.fillStyle = '#22262d';
    for (const side of [-1, 1]) {
      const x = s.x + nx * (ROAD_HALF + 20) * side;
      const y = s.y + ny * (ROAD_HALF + 20) * side;
      ctx.fillRect(x - 8.5, y - 8.5, 17, 17);
    }
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle + Math.PI / 2);
    const span = ROAD_HALF + 26;
    ctx.fillStyle = '#22262d';
    ctx.beginPath();
    ctx.roundRect(-span, -17, span * 2, 34, 5);
    ctx.fill();
    // Checkered ends, then the name in the middle.
    for (const endX of [-span, span - 34]) {
      for (let k = 0; k < 2; k += 1) {
        ctx.fillStyle = k === 0 ? '#f8f9fa' : '#14161a';
        ctx.fillRect(endX + k * 17, -17, 17, 17);
        ctx.fillStyle = k === 0 ? '#14161a' : '#f8f9fa';
        ctx.fillRect(endX + k * 17, 0, 17, 17);
      }
    }
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KESTREL RING', 0, 2);
    ctx.restore();
  }

  function drawScenery() {
    // Grandstand: roof band with the circuit's name, then rows of crowd.
    const g = GRANDSTAND;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
    ctx.fillRect(g.x + 11, g.y + 15, g.w, g.h);
    ctx.fillStyle = '#6d5c49';
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 7);
    ctx.fill();
    ctx.fillStyle = '#7a2e22';
    ctx.fillRect(g.x, g.y, g.w, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KESTREL RING GRANDSTAND', g.x + g.w / 2, g.y + 17);
    for (const seat of seats) {
      ctx.fillStyle = seat.color;
      ctx.fillRect(seat.x, seat.y, 8.5, 8.5);
    }
    // Pit building: pale block, dark roof, windows, a striped awning, garage doors.
    const p = PIT_BUILDING;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
    ctx.fillRect(p.x + 11, p.y + 15, p.w, p.h);
    ctx.fillStyle = '#cfd4da';
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, 7);
    ctx.fill();
    ctx.fillStyle = '#343a40';
    ctx.fillRect(p.x, p.y, p.w, 22);
    ctx.fillStyle = '#343a40';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('PIT LANE', p.x + p.w / 2, p.y + 44);
    for (let k = 0; k < 6; k += 1) {
      ctx.fillStyle = k % 2 === 0 ? '#d43d2f' : '#f5f2e8';
      ctx.fillRect(p.x + 18 + k * 65, p.y + 58, 65, 13);
    }
    ctx.fillStyle = '#495057';
    for (let k = 0; k < 3; k += 1) ctx.fillRect(p.x + 30 + k * 126, p.y + 79, 96, 19);
    // Billboards on posts.
    for (const b of BILLBOARDS) {
      ctx.fillStyle = '#22262d';
      ctx.fillRect(b.x + 26, b.y + b.h, 10, 20);
      ctx.fillRect(b.x + b.w - 36, b.y + b.h, 10, 20);
      ctx.fillStyle = b.bg;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = b.fg;
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(b.text, b.x + b.w / 2, b.y + b.h / 2 + 2);
    }
    // Light poles with a warm dusk glow.
    for (const [x, y] of LIGHT_POLES) {
      const glow = ctx.createRadialGradient(x, y - 52, 4, x, y - 52, 62);
      glow.addColorStop(0, 'rgba(255, 196, 96, 0.35)');
      glow.addColorStop(1, 'rgba(255, 196, 96, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y - 52, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2b2f36';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 48);
      ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(x - 17, y - 58, 34, 11);
    }
    // Tyre stacks at the sharp corners.
    for (const t of tyreStacks) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.beginPath();
      ctx.arc(t.x + 5, t.y + 7, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#212429';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = t.flip ? '#d43d2f' : '#f5f2e8';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 14.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#101216';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trees, each with its long evening shadow.
    for (const t of trees) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.ellipse(t.x + 15, t.y + 17, t.r * 1.05, t.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2b7a3d';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#37a24e';
      ctx.beginPath();
      ctx.arc(t.x - 6, t.y - 6, t.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The sunset itself: warm light from the top, dusk settling at the bottom. */
  function drawSunset() {
    const wash = ctx.createLinearGradient(0, 0, 0, WH);
    wash.addColorStop(0, 'rgba(255, 110, 30, 0.10)');
    wash.addColorStop(0.45, 'rgba(255, 80, 60, 0.04)');
    wash.addColorStop(1, 'rgba(20, 8, 50, 0.13)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, WW, WH);
    const sun = ctx.createRadialGradient(2056, 234, 20, 2056, 234, 520);
    sun.addColorStop(0, 'rgba(255, 176, 66, 0.20)');
    sun.addColorStop(1, 'rgba(255, 176, 66, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, WW, WH);
  }

  function drawSkids(car) {
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.55)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const skid of car.skids) {
      ctx.globalAlpha = skid.life * 0.5;
      ctx.beginPath();
      ctx.moveTo(skid.x - Math.cos(skid.angle) * 22, skid.y - Math.sin(skid.angle) * 22);
      ctx.lineTo(skid.x + Math.cos(skid.angle) * 22, skid.y + Math.sin(skid.angle) * 22);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawPuffs(puffs) {
    for (const puff of puffs) {
      ctx.globalAlpha = Math.max(0, puff.life) * 0.30;
      ctx.fillStyle = '#e9ebee';
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
      ctx.fill();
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
    ctx.roundRect(-3, -6.5, 11, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#14161a';
    ctx.fillRect(-PLAYER.length / 2 - 2, -PLAYER.width / 2 + 1, 5, 5);
    ctx.fillRect(-PLAYER.length / 2 - 2, PLAYER.width / 2 - 6, 5, 5);
    ctx.fillStyle = isPlayer ? '#ffd43b' : 'rgba(255,255,255,0.9)';
    ctx.fillRect(PLAYER.length / 2 - 4, -PLAYER.width / 2 + 2, 3, PLAYER.width - 4);
    // Headlights in the dusk.
    ctx.fillStyle = 'rgba(255, 226, 160, 0.95)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(PLAYER.length / 2 - 1, side * (PLAYER.width / 2 - 3.5), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), -8, 0);
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = COLORS.hudBg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function drawStandings(view) {
    if (!view.standings) return;
    panel(16, 122, 198, 128);
    ctx.fillStyle = COLORS.hudAccent;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('STANDINGS', 28, 144);
    view.standings.forEach((entry, i) => {
      const y = 168 + i * 21;
      ctx.fillStyle = '#adb5bd';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(`${i + 1}`, 28, y);
      ctx.fillStyle = entry.color;
      ctx.beginPath();
      ctx.roundRect(46, y - 10, 10, 10, 2);
      ctx.fill();
      ctx.fillStyle = entry.isPlayer ? COLORS.hudAccent : COLORS.hudText;
      ctx.font = entry.isPlayer ? 'bold 14px system-ui, sans-serif' : '14px system-ui, sans-serif';
      ctx.fillText(entry.name, 62, y);
      ctx.fillStyle = '#adb5bd';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      const gap = entry.gapSec === null
        ? (entry.finished ? 'FINISH' : `LAP ${Math.min(entry.lap, RACE.laps)}`)
        : `+${entry.gapSec.toFixed(1)}`;
      ctx.fillText(gap, 202, y);
      ctx.textAlign = 'left';
    });
  }

  function drawHud(view) {
    const { player, position, raceTime } = view;
    const speedKmh = Math.round(Math.abs(player.speed) * 0.64);
    ctx.textBaseline = 'alphabetic';
    // LAP — big, top left, with the last lap and the running lap time under it.
    panel(16, 14, 190, 96);
    ctx.fillStyle = COLORS.hudAccent;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LAP', 30, 36);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`${Math.min(player.lap, RACE.laps)} / ${RACE.laps}`, 30, 72);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '12px system-ui, sans-serif';
    const lastLap = player.lapTimes.length ? player.lapTimes[player.lapTimes.length - 1] : null;
    ctx.fillText(`LAST ${lastLap === null ? '--:--' : formatTime(lastLap).slice(0, 7)}`, 30, 94);
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(Math.max(0, player.raceTime - player.lapStart)).slice(0, 7), 192, 94);
    ctx.textAlign = 'left';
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
    // Flash message (LAP 2, FINAL LAP).
    if (view.flash && view.flashUntil > performance.now()) {
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.hudAccent;
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText(view.flash, W / 2, 170);
    }
    drawStandings(view);
    drawMinimap(view);
  }

  function drawMinimap(view) {
    const mw = 200;
    const mh = 125;
    const x0 = W - mw - 16;
    const y0 = H - mh - 16;
    panel(x0 - 8, y0 - 8, mw + 16, mh + 16);
    const sx = mw / WW;
    const sy = mh / WH;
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
    ctx.textBaseline = 'alphabetic';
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
    ctx.fillText('A top-down circuit racer — S-curves, two hairpins, one long sunset lap.', W / 2, 356);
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
    ctx.textBaseline = 'alphabetic';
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
    ctx.textBaseline = 'alphabetic';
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
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('RACE COMPLETE', W / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    const suffix = view.position === 1 ? 'st' : view.position === 2 ? 'nd' : view.position === 3 ? 'rd' : 'th';
    ctx.fillText(`You finished ${view.position}${suffix} of 4`, W / 2, 208);
    ctx.fillStyle = '#dee2e6';
    ctx.font = '20px system-ui, sans-serif';
    const best = view.player.bestLap === null ? '--' : formatTime(view.player.bestLap);
    ctx.fillText(`TOTAL TIME ${formatTime(view.player.finishTime)}   •   BEST LAP ${best}`, W / 2, 248);
    if (view.standings) {
      // The full classification: every car, its time or its gap to the winner.
      panel(W / 2 - 300, 272, 600, 196);
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.hudAccent;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('CLASSIFICATION', W / 2 - 276, 300);
      view.standings.forEach((entry, i) => {
        const y = 336 + i * 36;
        ctx.fillStyle = '#adb5bd';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.fillText(`${i + 1}`, W / 2 - 276, y);
        ctx.fillStyle = entry.color;
        ctx.beginPath();
        ctx.roundRect(W / 2 - 248, y - 14, 15, 15, 3);
        ctx.fill();
        ctx.fillStyle = entry.isPlayer ? COLORS.hudAccent : '#ffffff';
        ctx.font = 'bold 19px system-ui, sans-serif';
        ctx.fillText(`${entry.name}  #${entry.number}`, W / 2 - 224, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 19px system-ui, sans-serif';
        const result = entry.finished
          ? formatTime(entry.finishTime)
          : (entry.gapSec === null ? '—' : `+${entry.gapSec.toFixed(1)}s`);
        ctx.fillText(result, W / 2 + 276, y);
        ctx.textAlign = 'left';
      });
    } else {
      panel(W / 2 - 250, 300, 500, 130);
      ctx.fillStyle = '#adb5bd';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('LAP TIMES', W / 2 - 220, 340);
      ctx.fillStyle = '#ffffff';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(view.player.lapTimes.map((t) => formatTime(t).slice(0, 7)).join('   '), W / 2 - 40, 341);
    }
    ctx.textAlign = 'center';
    if (view.standings) {
      ctx.fillStyle = '#adb5bd';
      ctx.font = '17px system-ui, sans-serif';
      ctx.fillText(`LAP TIMES   ${view.player.lapTimes.map((t) => formatTime(t).slice(0, 7)).join('    ')}`, W / 2, 506);
    }
    if (view.newBest) {
      ctx.fillStyle = '#69db7c';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('★ NEW BEST RACE ★', W / 2, 540);
    }
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press R or ENTER to race again', W / 2, 580);
  }

  return {
    /** Paint one frame. `view` carries the world, the screen and the HUD numbers. */
    draw(view) {
      // The camera follows the player's car, clamped so the viewport never leaves
      // the world; the world layers are painted through it, the HUD is not.
      const camX = Math.max(0, Math.min(WW - W, view.player.x - W / 2));
      const camY = Math.max(0, Math.min(WH - H, view.player.y - H / 2));
      ctx.save();
      ctx.translate(-camX, -camY);
      drawGrass();
      drawTrack(view.startIndex);
      drawScenery();
      drawSunset();
      drawSkids(view.player);
      drawPuffs(view.player.puffs ?? []);
      // Rivals behind the player on screen so the player's car reads first.
      for (const rival of view.rivals) {
        drawPuffs(rival.puffs ?? []);
        drawCar(rival.x, rival.y, rival.angle, rival.color, rival.number, false);
      }
      drawCar(view.player.x, view.player.y, view.player.angle, COLORS.playerColor, 7, true);
      ctx.restore();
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
