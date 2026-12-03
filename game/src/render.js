// Drawing only: the circuit, the night market around it, the eight carts, the rain, the
// HUD and every menu. The 1280x480 playfield is scaled to fit the window and centred, the
// margin filled with the backdrop colour. Flat shapes, canvas text and a little glow: the
// whole track is always visible, so one screenshot shows the race as it is.
import { FIELD, FONT, LAPS, PALETTE, POINTS, TRACKS } from './config.js';
import { fmtTime } from './world.js';
import { ghostAt } from './ghost.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';
export const SCREEN_STANDINGS = 'standings';

const DIFFS = [
  { id: 'rookie', label: 'ROOKIE', mul: 0.92 },
  { id: 'pro', label: 'PRO', mul: 1.0 },
  { id: 'master', label: 'MASTER', mul: 1.07 },
];

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return (((h ^ (h >> 16)) >>> 0) % 1000) / 1000;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const trackPaths = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function toField(clientX, clientY) {
    return { x: (clientX - view.x) / view.scale, y: (clientY - view.y) / view.scale };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function trackPath(track) {
    let p = trackPaths.get(track);
    if (!p) {
      p = new Path2D();
      p.moveTo(track.xs[0], track.ys[0]);
      for (let i = 1; i < track.count; i += 1) p.lineTo(track.xs[i], track.ys[i]);
      p.closePath();
      trackPaths.set(track, p);
    }
    return p;
  }

  function drawTrack(track, now) {
    const path = trackPath(track);
    const w = track.width;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    // Shoulder, then the red/white curb, then the asphalt, then the dashed centre line.
    context.strokeStyle = '#1d232e';
    context.lineWidth = w + 20;
    context.stroke(path);
    context.strokeStyle = PALETTE.curbB;
    context.lineWidth = w + 10;
    context.setLineDash([]);
    context.stroke(path);
    context.strokeStyle = PALETTE.curbA;
    context.setLineDash([16, 16]);
    context.stroke(path);
    context.setLineDash([]);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = w;
    context.stroke(path);
    context.strokeStyle = '#232833';
    context.lineWidth = w - 14;
    context.stroke(path);
    context.strokeStyle = PALETTE.centreLine;
    context.globalAlpha = 0.55;
    context.lineWidth = 3;
    context.setLineDash([14, 20]);
    context.stroke(path);
    context.setLineDash([]);
    context.globalAlpha = 1;

    // Rain puddles on the asphalt.
    for (const p of track.scenery.puddles) {
      context.save();
      context.translate(p.x, p.y);
      context.rotate(p.a);
      context.fillStyle = PALETTE.puddle;
      context.globalAlpha = 0.75;
      context.beginPath();
      context.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#7fb2d9';
      context.globalAlpha = 0.35;
      context.beginPath();
      context.ellipse(-p.rx * 0.25, -p.ry * 0.3, p.rx * 0.45, p.ry * 0.4, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    context.globalAlpha = 1;

    // Buildings: dark blocks with a few lit windows, placed by a hash so they never move.
    for (const b of track.scenery.buildings) {
      context.save();
      context.translate(b.x, b.y);
      context.rotate(b.a);
      context.fillStyle = PALETTE.building;
      context.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      context.fillStyle = PALETTE.windowLit;
      const cols = Math.max(1, Math.floor(b.w / 14));
      const rows = Math.max(1, Math.floor(b.h / 14));
      for (let c = 0; c < cols; c += 1) {
        for (let r = 0; r < rows; r += 1) {
          if (hash2(b.x + c * 7, b.y + r * 11) < 0.4) {
            context.globalAlpha = 0.5 + hash2(b.x + r, b.y + c) * 0.5;
            context.fillRect(-b.w / 2 + 5 + c * 14, -b.h / 2 + 5 + r * 14, 6, 7);
          }
        }
      }
      context.restore();
    }
    context.globalAlpha = 1;

    // Market stalls: a coloured roof, a striped awning, a counter.
    for (const s of track.scenery.stalls) {
      context.save();
      context.translate(s.x, s.y);
      context.rotate(s.a);
      context.fillStyle = '#3a2c1c';
      context.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
      context.fillStyle = PALETTE.stallRoof[s.c % PALETTE.stallRoof.length];
      context.fillRect(-s.w / 2 - 2, -s.h / 2 - 6, s.w + 4, 9);
      context.fillStyle = '#f5f1e6';
      for (let x = -s.w / 2; x < s.w / 2; x += 10) context.fillRect(x, -s.h / 2 - 6, 5, 9);
      context.fillStyle = '#ffd23e';
      context.fillRect(-s.w / 2 + 3, s.h / 2 - 8, s.w - 6, 4);
      context.restore();
    }

    // Trees.
    for (const t of track.scenery.trees) {
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2a6b3c';
      context.beginPath();
      context.arc(t.x - 2, t.y - 2, t.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }

    // Lantern strings glowing along both edges, pulsing gently.
    for (const s of track.scenery.strings) {
      const pulse = 0.55 + 0.45 * Math.sin(now * 2 + s.ph);
      context.fillStyle = `rgba(255, 176, 66, ${0.25 * pulse})`;
      context.beginPath();
      context.arc(s.x, s.y, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = `rgba(255, 205, 110, ${0.5 + 0.5 * pulse})`;
      context.beginPath();
      context.arc(s.x, s.y, 2.6, 0, Math.PI * 2);
      context.fill();
    }

    // The start/finish line: a checkered band and a gantry with the race name.
    const x0 = track.xs[0];
    const y0 = track.ys[0];
    const a0 = track.angs[0];
    context.save();
    context.translate(x0, y0);
    context.rotate(a0);
    const half = w / 2;
    const cell = 7;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < Math.floor((w * 2) / cell); c += 1) {
        context.fillStyle = (r + c) % 2 === 0 ? '#f5f1e6' : '#14181f';
        context.fillRect(-7 + r * cell, -half + c * cell, cell, cell);
      }
    }
    context.fillStyle = '#14181f';
    context.fillRect(-13, -half - 4, 5, 6);
    context.fillRect(-13, half - 2, 5, 6);
    context.fillStyle = PALETTE.accent;
    context.fillRect(-13, -half - 4, 5, w + 8);
    text('LANTERN RUN', 0, -half - 12, 13, PALETTE.accent, 'center', '700');
    context.restore();
  }

  function drawPickup(p, now) {
    const bob = Math.sin(now * 3 + p.s) * 2;
    const glow = 0.5 + 0.3 * Math.sin(now * 4 + p.s);
    context.fillStyle = `rgba(255, 176, 66, ${0.22 * glow})`;
    context.beginPath();
    context.arc(p.x, p.y + bob, 16, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ff9d2e';
    context.beginPath();
    context.ellipse(p.x, p.y + bob, 7, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffd76e';
    context.beginPath();
    context.ellipse(p.x, p.y + bob, 4, 6, 0, 0, Math.PI * 2);
    context.fill();
  }

  function drawCart(x, y, angle, color, number, opts) {
    const o = opts || {};
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    if (o.ghost) context.globalAlpha = 0.45;
    // Headlight cone: the night market is dark, and every cart carries its own light.
    if (!o.ghost) {
      const grad = context.createLinearGradient(17, 0, 95, 0);
      grad.addColorStop(0, 'rgba(255, 240, 190, 0.30)');
      grad.addColorStop(1, 'rgba(255, 240, 190, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(15, -7);
      context.lineTo(95, -30);
      context.lineTo(95, 30);
      context.lineTo(15, 7);
      context.closePath();
      context.fill();
    }
    // Boost flame behind the cart.
    if (o.boosting) {
      context.fillStyle = '#ff8c1a';
      context.beginPath();
      context.moveTo(-17, -6);
      context.lineTo(-30 - Math.random() * 6, 0);
      context.lineTo(-17, 6);
      context.closePath();
      context.fill();
      context.fillStyle = '#ffd23e';
      context.beginPath();
      context.moveTo(-17, -3);
      context.lineTo(-26, 0);
      context.lineTo(-17, 3);
      context.closePath();
      context.fill();
    }
    // Body: a rounded cart with a roof, a windshield and its number.
    context.fillStyle = '#0c0f14';
    roundRect(-19, -11, 38, 22, 6);
    context.fill();
    context.fillStyle = color;
    roundRect(-17, -9, 34, 18, 5);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.28)';
    roundRect(-4, -7, 12, 14, 3);
    context.fill();
    context.fillStyle = '#10141c';
    context.fillRect(8, -7, 5, 14);
    context.fillStyle = '#fff6d8';
    context.beginPath();
    context.arc(17, -5, 2, 0, Math.PI * 2);
    context.arc(17, 5, 2, 0, Math.PI * 2);
    context.fill();
    if (!o.ghost) {
      text(String(number), -11, 4, 10, '#10141c', 'center', '800');
    }
    if (o.isPlayer) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1.5;
      roundRect(-21, -13, 42, 26, 7);
      context.stroke();
      // The player's lantern rides on the back of the cart.
      context.fillStyle = '#ffb347';
      context.beginPath();
      context.arc(-20, 0, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawRain(track, now) {
    const drops = track.rain === 0 ? 0 : [0, 70, 150, 260][track.rain];
    if (drops === 0) return;
    context.strokeStyle = 'rgba(180, 210, 235, 0.28)';
    context.lineWidth = 1;
    context.beginPath();
    for (let i = 0; i < drops; i += 1) {
      const x = (i * 97.3 + now * 260) % 1320 - 20;
      const y = (i * 57.7 + now * 520) % 520 - 20;
      context.moveTo(x, y);
      context.lineTo(x - 4, y + 11);
    }
    context.stroke();
  }

  function drawMinimap(race, x, y, w, h) {
    const track = race.track;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < track.count; i += 1) {
      if (track.xs[i] < minX) minX = track.xs[i];
      if (track.xs[i] > maxX) maxX = track.xs[i];
      if (track.ys[i] < minY) minY = track.ys[i];
      if (track.ys[i] > maxY) maxY = track.ys[i];
    }
    const sx = w / (maxX - minX);
    const sy = h / (maxY - minY);
    const s = Math.min(sx, sy) * 0.92;
    const ox = x + (w - (maxX - minX) * s) / 2;
    const oy = y + (h - (maxY - minY) * s) / 2;
    context.strokeStyle = '#5a6478';
    context.lineWidth = 3;
    context.beginPath();
    for (let i = 0; i < track.count; i += 1) {
      const px = ox + (track.xs[i] - minX) * s;
      const py = oy + (track.ys[i] - minY) * s;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.stroke();
    // Start line tick.
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(ox + (track.xs[0] - minX) * s - 4, oy + (track.ys[0] - minY) * s);
    context.lineTo(ox + (track.xs[0] - minX) * s + 4, oy + (track.ys[0] - minY) * s);
    context.stroke();
    for (const r of race.racers) {
      const px = ox + (r.car.x - minX) * s;
      const py = oy + (r.car.y - minY) * s;
      context.fillStyle = r.isPlayer ? '#ffffff' : r.color;
      context.beginPath();
      context.arc(px, py, r.isPlayer ? 4 : 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function button(view, id, x, y, w, h, label, opts) {
    const o = opts || {};
    const hover = view.hover && view.hover.x >= x && view.hover.x <= x + w && view.hover.y >= y && view.hover.y <= y + h;
    context.fillStyle = o.selected ? PALETTE.accent : hover ? '#232c3b' : '#1d2531';
    context.fillRect(x, y, w, h);
    context.strokeStyle = o.selected ? PALETTE.accent : PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    text(label, x + w / 2, y + h / 2 + 6, o.small ? 15 : 18, o.selected ? '#14181f' : PALETTE.text, 'center', '700');
    view._buttons.push({ id, x, y, w, h });
  }

  function drawHud(race, now) {
    const p = race.player;
    const track = race.track;
    // Top-left: lap and circuit.
    panel(12, 10, 250, 56);
    text(`LAP ${Math.max(1, Math.min(p.lap, LAPS))}/${LAPS}`, 24, 38, 26, PALETTE.text, 'left', '800');
    text(`${track.def.name.toUpperCase()} · ${track.def.sub.toUpperCase()}`, 24, 58, 12, PALETTE.muted, 'left', '600');
    // Top-centre: race time, best lap, weather.
    panel(520, 10, 240, 56);
    text(fmtTime(race.raceTime), 640, 38, 26, PALETTE.text, 'center', '800');
    const best = p.bestLap !== null ? fmtTime(p.bestLap) : '--:--.---';
    text(`BEST ${best}   ·   ${race.rain.label}`, 640, 58, 12, PALETTE.muted, 'center', '600');
    // Top-right: position, huge, and the running order.
    panel(1018, 10, 250, 56);
    text(`P${p.place || 8}`, 1090, 44, 34, PALETTE.accent, 'left', '800');
    text(`/ ${race.racers.length}`, 1150, 44, 20, PALETTE.muted, 'left', '700');
    // A dark backing so the order stays readable over the market stalls behind it.
    context.fillStyle = 'rgba(10, 14, 20, 0.72)';
    context.fillRect(1018, 70, 250, race.racers.length * 17 + 8);
    const order = [...race.racers].sort((a, b) => (a.place || 99) - (b.place || 99));
    for (let i = 0; i < order.length; i += 1) {
      const r = order[i];
      const y = 76 + i * 17;
      context.fillStyle = r.color;
      context.fillRect(1024, y - 9, 10, 10);
      text(`${r.place || (i + 1)}. ${r.name}${r.finished ? '  ✓' : ''}`, 1040, y, 12, r.isPlayer ? PALETTE.text : PALETTE.muted, 'left', r.isPlayer ? '700' : '400');
      if (r.isPlayer) text(fmtTime(r.lastLap), 1256, y, 12, PALETTE.muted, 'right', '400');
    }
    // Bottom-right: speed and the lantern boost meter, all inside one panel so the
    // glowing lanterns on the track can never wash the labels out.
    panel(1018, 380, 250, 88);
    text('LANTERN BOOST', 1032, 402, 11, PALETTE.accent, 'left', '700');
    text(`${Math.round(p.charge)}%`, 1256, 402, 11, PALETTE.muted, 'right', '600');
    context.fillStyle = '#232c3b';
    context.fillRect(1032, 410, 224, 10);
    context.fillStyle = p.charge > 20 ? '#ffb347' : '#5a4a2a';
    context.fillRect(1032, 410, 224 * Math.max(0, p.charge) / 100, 10);
    const kmh = Math.round(Math.abs(p.car.speed) * 0.9);
    text(`${kmh}`, 1032, 458, 40, PALETTE.text, 'left', '800');
    text('km/h', 1110, 458, 14, PALETTE.muted, 'left', '600');
    text(p.boosting ? 'BOOST!' : 'SHIFT', 1256, 458, 12, p.boosting ? PALETTE.accent : PALETTE.muted, 'right', '700');
    // Bottom-left: minimap and the last lap.
    panel(12, 356, 190, 112);
    drawMinimap(race, 22, 366, 170, 76);
    text(`LAST ${fmtTime(p.lastLap)}`, 22, 462, 12, PALETTE.muted, 'left', '600');
    // Messages under the top bar, newest last.
    const live = race.messages.filter((m) => race.raceTime < m.until);
    for (let i = 0; i < live.length; i += 1) {
      text(live[i].text, 640, 96 + i * 24, 20, PALETTE.accent, 'center', '800');
    }
    // Controls, small, along the bottom.
    text('↑↓ drive · ←→ steer · SPACE drift · SHIFT boost · P pause · R restart · M mute', 640, 470, 12, PALETTE.muted, 'center', '400');
    // Countdown, big in the middle.
    if (race.phase === 'countdown') {
      const n = Math.ceil(race.countdown);
      context.fillStyle = 'rgba(10, 14, 20, 0.45)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      text(n > 0 ? String(n) : 'GO!', 640, 290, 120, n > 0 ? PALETTE.text : PALETTE.green, 'center', '800');
      text('Get ready — lights out on GO', 640, 330, 16, PALETTE.muted, 'center', '600');
    }
  }

  function drawRace(view) {
    const race = view.race;
    drawTrack(race.track, view.now);
    for (const p of race.track.pickups) if (!p.taken) drawPickup(p, view.now);
    // The time-trial ghost, translucent, a lap ahead of memory.
    if (race.mode === 'timetrial' && race.ghost && race.player.started && !race.player.finished) {
      const g = ghostAt(race.ghost, race.raceTime - race.player.lapStart);
      if (g) drawCart(g.x, g.y, g.angle, '#9fb4c8', race.player.number, { ghost: true });
    }
    // Carts, slowest first so the leader paints last.
    const order = [...race.racers].sort((a, b) => (a.place || 99) - (b.place || 99));
    for (let i = order.length - 1; i >= 0; i -= 1) {
      const r = order[i];
      drawCart(r.car.x, r.car.y, r.car.angle, r.color, r.number, { isPlayer: r.isPlayer, boosting: r.boosting });
    }
    drawRain(race.track, view.now);
    drawHud(race, view.now);
  }

  function drawTitle(view) {
    const race = view.race;
    drawTrack(race.track, view.now);
    // The grid, parked and waiting, as the title's backdrop.
    for (const r of race.racers) drawCart(r.car.x, r.car.y, r.car.angle, r.color, r.number, { isPlayer: r.isPlayer });
    context.fillStyle = 'rgba(10, 14, 20, 0.62)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('LANTERN RUN', 640, 92, 64, PALETTE.text, 'center', '800');
    text('NIGHT-MARKET GRAND PRIX · KOTA LENTERA', 640, 122, 18, PALETTE.accent, 'center', '700');
    text('3 laps · 8 carts · lantern boost · monsoon drift · 5 circuits · a ghost to chase', 640, 146, 14, PALETTE.muted, 'center', '400');
    // The five circuits, one row each; the selected one is lit.
    for (let i = 0; i < TRACKS.length; i += 1) {
      const t = TRACKS[i];
      const y = 168 + i * 34;
      const sel = view.selTrack === i;
      context.fillStyle = sel ? '#232c3b' : '#171e29';
      context.fillRect(280, y, 720, 30);
      context.strokeStyle = sel ? PALETTE.accent : PALETTE.panelEdge;
      context.strokeRect(280.5, y + 0.5, 719, 29);
      view._buttons.push({ id: `track-${i}`, x: 280, y, w: 720, h: 30 });
      text(`${i + 1}. ${t.name} — ${t.sub}`, 296, y + 20, 15, sel ? PALETTE.text : PALETTE.muted, 'left', sel ? '700' : '400');
      const best = view.bests[t.id];
      text(`${['DRY', 'DRIZZLE', 'RAIN', 'MONSOON'][t.rain]}  ·  BEST ${best ? fmtTime(best) : '--:--.---'}`, 984, y + 20, 13, PALETTE.muted, 'right', '400');
    }
    // Difficulty.
    text('RIVALS', 300, 356, 12, PALETTE.muted, 'left', '700');
    for (let i = 0; i < DIFFS.length; i += 1) {
      button(view, `diff-${DIFFS[i].id}`, 380 + i * 130, 336, 120, 30, DIFFS[i].label, { selected: view.selDiff === DIFFS[i].id, small: true });
    }
    // Modes.
    button(view, 'mode-champ', 280, 384, 230, 40, 'CHAMPIONSHIP ×5');
    button(view, 'mode-single', 525, 384, 230, 40, 'SINGLE RACE');
    button(view, 'mode-time', 770, 384, 230, 40, 'TIME TRIAL · GHOST');
    text('Click a circuit, pick a mode — or press 1–5 then Enter. Arrow keys + Space drive the cart.', 640, 452, 13, PALETTE.muted, 'center', '400');
    text('↑↓ throttle/brake · ←→ steer · SPACE handbrake drift · SHIFT lantern boost · P pause · M mute', 640, 472, 12, PALETTE.muted, 'center', '400');
  }

  function drawResults(view) {
    const race = view.race;
    drawTrack(race.track, view.now);
    context.fillStyle = 'rgba(10, 14, 20, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const p = race.player;
    const title = race.mode === 'timetrial'
      ? 'TIME TRIAL — BEST LAP ' + fmtTime(p.bestLap)
      : p.place === 1 ? 'YOU WIN THE RACE!' : `P${p.place} — ${race.track.def.name.toUpperCase()}`;
    text(title, 640, 78, 34, p.place === 1 ? PALETTE.accent : PALETTE.text, 'center', '800');
    text(`Race time ${fmtTime(p.finishTime)} · Best lap ${fmtTime(p.bestLap)} · ${race.track.def.name}`, 640, 104, 14, PALETTE.muted, 'center', '400');
    const order = [...race.racers].sort((a, b) => (a.place || 99) - (b.place || 99));
    panel(340, 126, 600, 40 + order.length * 26);
    text('PLACE', 360, 152, 12, PALETTE.muted, 'left', '700');
    text('DRIVER', 430, 152, 12, PALETTE.muted, 'left', '700');
    text('TIME', 700, 152, 12, PALETTE.muted, 'right', '700');
    text('BEST LAP', 830, 152, 12, PALETTE.muted, 'right', '700');
    text('PTS', 910, 152, 12, PALETTE.muted, 'right', '700');
    for (let i = 0; i < order.length; i += 1) {
      const r = order[i];
      const y = 178 + i * 26;
      context.fillStyle = r.color;
      context.fillRect(360, y - 10, 12, 12);
      text(`P${r.place}`, 382, y + 2, 14, r.isPlayer ? PALETTE.text : PALETTE.muted, 'left', r.isPlayer ? '700' : '400');
      text(`${r.name}${r.isPlayer ? ' (you)' : ''}`, 430, y + 2, 14, r.isPlayer ? PALETTE.text : PALETTE.muted, 'left', r.isPlayer ? '700' : '400');
      const gap = r.place === 1 ? fmtTime(r.finishTime) : `+${(r.finishTime - order[0].finishTime).toFixed(3)}`;
      text(gap, 700, y + 2, 14, PALETTE.muted, 'right', '400');
      text(fmtTime(r.bestLap), 830, y + 2, 14, PALETTE.muted, 'right', '400');
      text(race.mode === 'championship' ? String(POINTS[r.place - 1] ?? 0) : '—', 910, y + 2, 14, PALETTE.muted, 'right', '400');
    }
    const y = 126 + 40 + order.length * 26 + 18;
    if (race.mode === 'championship') button(view, 'next-race', 440, y, 200, 40, view.champ.round >= 5 ? 'FINAL STANDINGS' : 'NEXT RACE →');
    button(view, 'race-again', 660, y, 160, 40, 'RACE AGAIN');
    button(view, 'to-menu', 840, y, 100, 40, 'MENU');
  }

  function drawStandings(view) {
    const champ = view.champ;
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const leader = [...champ.standings].sort((a, b) => b.points - a.points)[0];
    const done = champ.round >= 5;
    text(done ? `CHAMPION: ${leader.name.toUpperCase()} — ${leader.points} PTS` : `CHAMPIONSHIP — AFTER ROUND ${champ.round} OF 5`, 640, 78, 30, PALETTE.accent, 'center', '800');
    text('5 circuits · 3 laps each · points 10-8-6-5-4-3-2-1', 640, 104, 14, PALETTE.muted, 'center', '400');
    const order = [...champ.standings].sort((a, b) => b.points - a.points);
    panel(380, 126, 520, 40 + order.length * 26);
    text('PLACE', 400, 152, 12, PALETTE.muted, 'left', '700');
    text('DRIVER', 470, 152, 12, PALETTE.muted, 'left', '700');
    text('POINTS', 860, 152, 12, PALETTE.muted, 'right', '700');
    for (let i = 0; i < order.length; i += 1) {
      const r = order[i];
      const y = 178 + i * 26;
      context.fillStyle = r.color;
      context.fillRect(400, y - 10, 12, 12);
      text(`P${i + 1}`, 422, y + 2, 14, r.isPlayer ? PALETTE.text : PALETTE.muted, 'left', r.isPlayer ? '700' : '400');
      text(`${r.name}${r.isPlayer ? ' (you)' : ''}`, 470, y + 2, 14, r.isPlayer ? PALETTE.text : PALETTE.muted, 'left', r.isPlayer ? '700' : '400');
      text(String(r.points), 860, y + 2, 14, r.isPlayer ? PALETTE.text : PALETTE.muted, 'right', '700');
    }
    const y = 126 + 40 + order.length * 26 + 18;
    if (!done) button(view, 'next-race', 440, y, 200, 40, 'NEXT RACE →');
    button(view, 'race-again', 660, y, 160, 40, 'RACE AGAIN');
    button(view, 'to-menu', 840, y, 100, 40, 'MENU');
  }

  function drawPaused(view) {
    drawRace(view);
    context.fillStyle = 'rgba(10, 14, 20, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(440, 150, 400, 180);
    text('PAUSED', 640, 210, 40, PALETTE.text, 'center', '800');
    text(`${view.race.track.def.name} · Lap ${Math.max(1, view.race.player.lap)}/${LAPS}`, 640, 238, 14, PALETTE.muted, 'center', '400');
    button(view, 'resume', 520, 258, 240, 36, 'RESUME (P)');
    button(view, 'restart', 520, 300, 240, 36, 'RESTART (R)');
  }

  /** Paint one frame for the view: { screen, race, champ, selTrack, selDiff, bests, now, hover }. */
  function draw(view) {
    view._buttons = [];
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (view.screen === SCREEN_TITLE) drawTitle(view);
    else if (view.screen === SCREEN_RACE) drawRace(view);
    else if (view.screen === SCREEN_PAUSED) drawPaused(view);
    else if (view.screen === SCREEN_RESULTS) drawResults(view);
    else if (view.screen === SCREEN_STANDINGS) drawStandings(view);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
