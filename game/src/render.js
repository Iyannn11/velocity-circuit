// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The whole circuit is drawn at once — asphalt with edge lines and a dashed
// centre, red/white curbs in the corners, a checkered start/finish line, grass with mow
// stripes, a lake, trees, tyre stacks and the grandstand — then the cars, the skid
// marks and dust, and a HUD that always shows lap, position, time and speed.
import { CAR, FIELD, FONT, KMH_PER_PXS, LAPS, PALETTE, TRACK_HALF_WIDTH } from './config.js';
import { SAMPLES, TRACK_LENGTH } from './track.js';
import { formatMs, kmh } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const HUD_H = 64;
const TREES = [
  [80, 110], [240, 100], [430, 80], [700, 90], [950, 80], [1120, 140],
  [1240, 300], [1240, 520], [80, 300], [60, 520], [980, 660], [300, 665],
  [1080, 640], [180, 130], [560, 120],
];
const TYRES = [[1188, 340], [1188, 480], [96, 250], [96, 560], [640, 138], [1240, 640]];

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // The circuit's path, built once: centreline, both edges, and the curb zones.
  const centrePath = new Path2D();
  const leftPath = new Path2D();
  const rightPath = new Path2D();
  const half = TRACK_HALF_WIDTH;
  SAMPLES.forEach((p, i) => {
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const lx = p.x + nx * (half - 3);
    const ly = p.y + ny * (half - 3);
    const rx = p.x - nx * (half - 3);
    const ry = p.y - ny * (half - 3);
    if (i === 0) {
      centrePath.moveTo(p.x, p.y);
      leftPath.moveTo(lx, ly);
      rightPath.moveTo(rx, ry);
    } else {
      centrePath.lineTo(p.x, p.y);
      leftPath.lineTo(lx, ly);
      rightPath.lineTo(rx, ry);
    }
  });
  centrePath.closePath();
  leftPath.closePath();
  rightPath.closePath();

  // Curb blocks: short red/white dashes on both edges wherever the road bends hard.
  const curbs = [];
  let zone = [];
  const flushZone = () => {
    for (let i = 0; i < zone.length; i += 3) {
      const p = SAMPLES[zone[i]];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      curbs.push({ x: p.x + nx * half, y: p.y + ny * half, angle: p.angle, red: (i / 3 | 0) % 2 === 0 });
      curbs.push({ x: p.x - nx * half, y: p.y - ny * half, angle: p.angle, red: (i / 3 | 0) % 2 === 0 });
    }
    zone = [];
  };
  for (let i = 0; i < SAMPLES.length; i += 1) {
    if (Math.abs(SAMPLES[i].curve) > 0.004) zone.push(i);
    else if (zone.length > 0) flushZone();
  }
  if (zone.length > 0) flushZone();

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

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = 700) {
    if (!fonts.has(size + weight)) fonts.set(size + weight, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(size + weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawGrass() {
    context.fillStyle = PALETTE.grassLight;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mow stripes: alternating diagonal bands, subtle.
    context.fillStyle = PALETTE.grassDark;
    for (let x = -FIELD.height; x < FIELD.width; x += 96) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + 48, 0);
      context.lineTo(x + 48 + FIELD.height, FIELD.height);
      context.lineTo(x + FIELD.height, FIELD.height);
      context.closePath();
      context.fill();
    }
    // The lake inside the top-left of the loop, with a sand beach.
    context.fillStyle = PALETTE.sand;
    context.beginPath();
    context.ellipse(478, 428, 46, 24, 0.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.lake;
    context.beginPath();
    context.ellipse(380, 378, 92, 56, -0.25, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.lakeDeep;
    context.beginPath();
    context.ellipse(372, 382, 62, 34, -0.25, 0, Math.PI * 2);
    context.fill();
    // Trees around the outside.
    for (const [tx, ty] of TREES) {
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(tx, ty, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeLight;
      context.beginPath();
      context.arc(tx - 4, ty - 4, 9, 0, Math.PI * 2);
      context.fill();
    }
    // Tyre stacks guarding the corner exits.
    for (const [tx, ty] of TYRES) {
      context.fillStyle = PALETTE.tyre;
      context.beginPath();
      context.arc(tx, ty, 11, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2c2f38';
      context.beginPath();
      context.arc(tx, ty, 5, 0, Math.PI * 2);
      context.fill();
    }
    // The grandstand watching the start straight.
    context.fillStyle = PALETTE.grandstand;
    context.fillRect(470, 656, 340, 42);
    context.fillStyle = PALETTE.grandstandRoof;
    context.fillRect(470, 656, 340, 10);
    context.fillStyle = '#ffffff';
    for (let i = 0; i < 12; i += 1) {
      context.fillRect(482 + i * 27, 672, 14, 18);
    }
    text('GRANDSTAND', 640, 648, 13, '#ffffff', 'center');
  }

  function drawTrack() {
    // Asphalt edge, then the asphalt itself.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = half * 2 + 12;
    context.stroke(centrePath);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = half * 2;
    context.stroke(centrePath);
    // Edge lines.
    context.strokeStyle = PALETTE.edgeLine;
    context.lineWidth = 3;
    context.stroke(leftPath);
    context.stroke(rightPath);
    // Dashed centre line.
    context.strokeStyle = PALETTE.centreDash;
    context.lineWidth = 3;
    context.setLineDash([18, 24]);
    context.stroke(centrePath);
    context.setLineDash([]);
    // Red/white curbs in the corners.
    for (const curb of curbs) {
      context.save();
      context.translate(curb.x, curb.y);
      context.rotate(curb.angle);
      context.fillStyle = curb.red ? PALETTE.curbRed : PALETTE.curbWhite;
      context.fillRect(-7, -5, 14, 10);
      context.restore();
    }
    drawFinishLine();
  }

  function drawFinishLine() {
    const p = SAMPLES[0];
    const tx = Math.cos(p.angle);
    const ty = Math.sin(p.angle);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const cols = 8;
    const colW = (half * 2) / cols;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const along = (row - 1) * 11;
        const across = -half + col * colW;
        context.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#ffffff';
        context.fillRect(p.x + tx * along + nx * across, p.y + ty * along + ny * across, 11, colW);
      }
    }
    text('START / FINISH', p.x + nx * (half + 26), p.y + ny * (half + 26), 13, '#ffffff', 'center');
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    // Soft shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.28)';
    context.beginPath();
    context.ellipse(2, 3, CAR.length / 2 + 2, CAR.width / 2 + 2, car.angle, 0, Math.PI * 2);
    context.fill();
    context.rotate(car.angle);
    // Wheels.
    context.fillStyle = '#14161a';
    context.fillRect(-12, -CAR.width / 2 - 2, 9, 5);
    context.fillRect(4, -CAR.width / 2 - 2, 9, 5);
    context.fillRect(-12, CAR.width / 2 - 3, 9, 5);
    context.fillRect(4, CAR.width / 2 - 3, 9, 5);
    // Body: nose taper, bright paint, white centre stripe for the player.
    context.fillStyle = car.color;
    context.beginPath();
    context.moveTo(CAR.length / 2, 0);
    context.lineTo(CAR.length / 2 - 6, -CAR.width / 2);
    context.lineTo(-CAR.length / 2 + 4, -CAR.width / 2);
    context.lineTo(-CAR.length / 2, -CAR.width / 2 + 3);
    context.lineTo(-CAR.length / 2, CAR.width / 2 - 3);
    context.lineTo(-CAR.length / 2 + 4, CAR.width / 2);
    context.lineTo(CAR.length / 2 - 6, CAR.width / 2);
    context.closePath();
    context.fill();
    if (car.index === 0) {
      context.fillStyle = 'rgba(255, 255, 255, 0.85)';
      context.fillRect(-6, -2.5, CAR.length - 8, 5);
    }
    // Windshield + roof + spoiler.
    context.fillStyle = '#10151d';
    context.fillRect(2, -CAR.width / 2 + 3, 7, CAR.width - 6);
    context.fillStyle = car.accent;
    context.fillRect(-7, -CAR.width / 2 + 4, 7, CAR.width - 8);
    context.fillStyle = '#14161a';
    context.fillRect(-CAR.length / 2 - 1, -CAR.width / 2 - 1, 3, CAR.width + 2);
    // Headlights.
    context.fillStyle = '#fff9c4';
    context.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 2, 2, 4);
    context.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 6, 2, 4);
    // Brake lights glow while braking.
    if (car.braking) {
      context.fillStyle = '#ff1744';
      context.beginPath();
      context.arc(-CAR.length / 2, -CAR.width / 2 + 3, 3.5, 0, Math.PI * 2);
      context.arc(-CAR.length / 2, CAR.width / 2 - 3, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    // Race number on the roof.
    text(car.index === 0 ? '1' : String(car.index + 1), -3, 4, 10, '#111111', 'center');
    context.restore();
    // Name tag above the car, on a dark pill so it reads over grass and asphalt.
    // Alternate cars sit a little higher so bunched tags never print over each other.
    const tagY = car.y - 26 - (car.index % 2) * 12;
    context.font = `700 11px ${FONT}`;
    const tagW = context.measureText(car.name).width + 12;
    context.fillStyle = 'rgba(12, 16, 24, 0.75)';
    roundRect(context, car.x - tagW / 2, tagY - 10, tagW, 15, 7);
    context.fill();
    text(car.name, car.x, tagY + 2, 11, car.index === 0 ? '#ffffff' : '#e0e0e0', 'center');
  }

  function drawHud(state, screen, best, positionOf) {
    const player = state.player;
    const pos = positionOf(player);
    const speed = kmh(player);
    // Top bar: three dark panels.
    context.fillStyle = PALETTE.hudPanel;
    roundRect(context, 16, 12, 250, HUD_H, 12);
    context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = PALETTE.hudPanel;
    roundRect(context, 282, 12, 330, HUD_H, 12);
    context.fill();
    context.stroke();
    context.fillStyle = PALETTE.hudPanel;
    roundRect(context, 1014, 12, 250, HUD_H, 12);
    context.fill();
    context.stroke();

    text(`LAP ${Math.min(player.lap, LAPS)} / ${LAPS}`, 30, 40, 30, PALETTE.text, 'left');
    text('VELOCITY CIRCUIT', 30, 62, 12, PALETTE.accent, 'left');
    text(`POS ${pos} / 4`, 300, 40, 30, pos === 1 ? PALETTE.gold : PALETTE.text, 'left');
    text(`TIME ${formatMs(state.raceMs)}`, 300, 62, 13, PALETTE.textDim, 'left');
    text(`BEST ${best > 0 ? formatMs(best) : '--:--.-'}`, 470, 62, 13, PALETTE.textDim, 'left');
    text(`${speed}`, 1150, 48, 34, PALETTE.text, 'right');
    text('km/h', 1252, 44, 14, PALETTE.textDim, 'right');
    // Speed bar under the number.
    const barW = 210;
    const ratio = Math.min(1, speed / 220);
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    roundRect(context, 1030, 56, barW, 9, 4);
    context.fill();
    context.fillStyle = ratio > 0.85 ? PALETTE.speedBarHot : PALETTE.speedBar;
    roundRect(context, 1030, 56, Math.max(9, barW * ratio), 9, 4);
    context.fill();

    // Lap / checkpoint flash message.
    if (state.messageMs > 0 && state.message) {
      context.globalAlpha = Math.min(1, state.messageMs / 500);
      text(state.message, FIELD.width / 2, 150, 44, PALETTE.gold, 'center');
      context.globalAlpha = 1;
    }
    // Controls hint, bottom-left.
    text('W gas   S brake   A / D steer   R restart   P pause   M mute', 16, FIELD.height - 12, 12, 'rgba(255,255,255,0.75)', 'left');
    drawMinimap(state);
  }

  function drawMinimap(state) {
    const x = FIELD.width - 206;
    const y = FIELD.height - 150;
    const w = 190;
    const h = 134;
    context.fillStyle = PALETTE.hudPanel;
    roundRect(context, x, y, w, h, 10);
    context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    context.stroke();
    text('TRACK MAP', x + 12, y + 16, 11, PALETTE.textDim, 'left');
    const minX = 120;
    const maxX = 1180;
    const minY = 180;
    const maxY = 620;
    const scale = Math.min((w - 24) / (maxX - minX), (h - 34) / (maxY - minY));
    const ox = x + 12 + ((w - 24) - (maxX - minX) * scale) / 2;
    const oy = y + 24 + ((h - 34) - (maxY - minY) * scale) / 2;
    const map = (px, py) => [ox + (px - minX) * scale, oy + (py - minY) * scale];
    context.strokeStyle = '#ffffff';
    context.lineWidth = 3;
    context.beginPath();
    SAMPLES.forEach((p, i) => {
      const [mx, my] = map(p.x, p.y);
      if (i === 0) context.moveTo(mx, my);
      else context.lineTo(mx, my);
    });
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      const [mx, my] = map(car.x, car.y);
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(mx, my, car.index === 0 ? 5 : 4, 0, Math.PI * 2);
      context.fill();
      if (car.index === 0) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 620;
    const height = 150 + lines.length * 36;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2 - 20;
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 1.5;
    context.stroke();
    text(title, FIELD.width / 2, y + 64, 46, accent ?? PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 112 + i * 36, 20, PALETTE.textDim, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 21, PALETTE.accent, 'center');
  }

  /** Paint one frame: scenery, track, marks, cars, HUD, then the screen's panel. */
  function draw(state, screen, best, positionOf) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0c1018';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass();
    drawTrack();
    // Skid marks.
    for (const skid of state.skids) {
      context.fillStyle = `rgba(20, 20, 24, ${0.55 * skid.life})`;
      context.fillRect(skid.x - 2, skid.y - 2, 4, 4);
    }
    // Dust puffs.
    for (const puff of state.dust) {
      context.fillStyle = `rgba(214, 196, 160, ${0.5 * puff.life})`;
      context.beginPath();
      context.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
      context.fill();
    }
    for (const car of state.cars) drawCar(car);
    drawHud(state, screen, best, positionOf);
    if (screen === SCREEN_TITLE) {
      drawPanel('VELOCITY CIRCUIT', [
        'Top-down circuit racing: 3 laps, 4 cars, one winner.',
        'Gas ↑ / W   Brake ↓ / S   Steer ← → / A D',
        best > 0 ? `Best race: ${formatMs(best)}` : 'No race yet — set the first best time.',
      ], 'Press SPACE or click to race');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The race is waiting for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const player = state.player;
      const pos = positionOf(player);
      drawPanel('RACE COMPLETE', [
        `You finished ${pos === 1 ? '1st' : pos === 2 ? '2nd' : pos === 3 ? '3rd' : '4th'} of 4 — ${formatMs(player.finishMs)}`,
        best > 0 ? `Best race: ${formatMs(best)}` : '',
      ].filter(Boolean), 'Press R to race again');
    } else if (!state.running) {
      // Countdown lights over the track.
      const count = Math.ceil(state.countdown);
      const label = count > 0 ? String(count) : 'GO!';
      context.fillStyle = 'rgba(12, 16, 24, 0.55)';
      context.beginPath();
      context.arc(FIELD.width / 2, FIELD.height / 2 - 40, 74, 0, Math.PI * 2);
      context.fill();
      text(label, FIELD.width / 2, FIELD.height / 2 - 14, 64, label === 'GO!' ? PALETTE.speedBar : PALETTE.gold, 'center');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
