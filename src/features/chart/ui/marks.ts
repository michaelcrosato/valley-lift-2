import { WORLD_SIZE } from '#world/layout.ts';
import { RIVER_LINE } from '#world/river.ts';
import { isDrawn, squareAt, type ChartData, type Note, type Spot } from '../api.ts';
import { at, SCALE } from './ink.ts';

const RED = '#a92f1d';
const LEAD = '#3a342e';
const BLUE = '#34587a';
const PAPER = 'rgb(233 223 197 / 0.85)';

export interface Label extends Spot {
  readonly text: string;
}
/** What goes on top of the sheet, in words and with the red pencil. */
export interface Marks {
  readonly chart: ChartData;
  /** Where you are and which way your nose points, or nothing while nobody can tell. */
  readonly you: (Spot & { readonly heading: number }) | undefined;
  /** Where to go, or around where to look, so many metres about. */
  readonly goal: (Spot & { readonly about?: number }) | undefined;
  readonly names: readonly Label[];
  readonly river: string;
  /** The hour at which you last knew where you were, and what to write beside a note. */
  readonly sureAt: string;
  readonly said: (n: Note) => string;
  /** How long the measure at the edge is, in words. */
  readonly measure: string;
}
/** The part of the valley that is shown: its middle, and metres from one side to the other. */
export interface Part extends Spot {
  readonly across: number;
}

/** Metres that the line at the edge stands for. */
export const MEASURE = 1000;
/** Where along the river its name stands, as shares of its length. */
const NAMED = [0.2, 0.45, 0.78];

/** Keeps the part on the paper: at the edge of the valley you are not in the middle any more. */
export const within = ({ x, z, across }: Part): Part => {
  const most = Math.max(0, (WORLD_SIZE - across) / 2);
  const keep = (v: number): number => Math.min(most, Math.max(-most, v));
  return { x: keep(x), z: keep(z), across };
};

/** Draws a part of the valley on a square canvas of `size` pixels, of which `rem` are one rem. */
export const drawMap = (
  g: CanvasRenderingContext2D,
  size: number,
  rem: number,
  sheet: CanvasImageSource,
  part: Part,
  m: Marks,
): void => {
  const { x, z, across } = within(part);
  const k = size / across;
  const px = (v: number): number => size / 2 + (v - x) * k;
  const py = (v: number): number => size / 2 + (v - z) * k;
  const { chart } = m;
  const drawn = (s: Spot): boolean => isDrawn(chart, squareAt(s.x), squareAt(s.z));
  const line = (width: number, colour: string, draw: () => void): void => {
    g.lineWidth = width * rem;
    g.strokeStyle = colour;
    g.beginPath();
    draw();
    g.stroke();
  };
  /** A word with a little rubbed out around it. */
  const write = (text: string, wx: number, wy: number, high: number, colour: string, weight = 600): void => {
    g.font = `italic ${weight} ${high * rem}px 'Barlow Semi Condensed', sans-serif`;
    g.lineWidth = 0.45 * rem;
    g.strokeStyle = PAPER;
    g.strokeText(text, wx, wy);
    g.fillStyle = colour;
    g.fillText(text, wx, wy);
  };

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, size, size);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.imageSmoothingQuality = 'high';
  const wide = across * SCALE;
  g.drawImage(sheet, at(x) - wide / 2, at(z) - wide / 2, wide, wide, 0, 0, size, size);

  for (const share of NAMED) {
    const p = RIVER_LINE[Math.floor(share * RIVER_LINE.length)]!;
    if (!drawn(p)) continue;
    g.save();
    // Beside the water, and never upside down.
    const turned = Math.atan2(p.dz, p.dx);
    const over = p.dx < 0 ? turned + Math.PI : turned;
    g.translate(px(p.x), py(p.z));
    g.rotate(over);
    write(m.river, 0, -(p.half * k + 1.1 * rem), 1.5, BLUE);
    g.restore();
  }

  for (const n of chart.notes) {
    const [nx, ny] = [px(n.x), py(n.z)];
    const s = 0.65 * rem;
    if (n.what === 'crash')
      line(0.28, LEAD, () => {
        g.moveTo(nx - s, ny - s);
        g.lineTo(nx + s, ny + s);
        g.moveTo(nx + s, ny - s);
        g.lineTo(nx - s, ny + s);
      });
    else if (n.what === 'wire')
      line(0.2, LEAD, () => {
        g.moveTo(nx - 1.5 * s, ny - 0.4 * s);
        g.quadraticCurveTo(nx - 0.6 * s, ny + 0.5 * s, nx - 0.2 * s, ny - 0.1 * s);
        g.moveTo(nx + 0.3 * s, ny + 0.2 * s);
        g.quadraticCurveTo(nx + 0.8 * s, ny + 0.4 * s, nx + 1.5 * s, ny - 0.5 * s);
      });
    else
      for (const row of [-0.7, 0, 0.7])
        line(0.18, LEAD, () => {
          g.moveTo(nx - 1.5 * s, ny + row * s);
          g.bezierCurveTo(
            nx - 0.5 * s,
            ny + (row - 0.6) * s,
            nx + 0.5 * s,
            ny + (row + 0.6) * s,
            nx + 1.5 * s,
            ny + row * s,
          );
        });
    write(m.said(n), nx, ny + 1.7 * rem, 1.4, LEAD, 500);
  }

  for (const l of m.names) if (drawn(l)) write(l.text, px(l.x), py(l.z) - 1.7 * rem, 1.9, LEAD, 700);

  if (m.goal) {
    const [gx, gy] = [px(m.goal.x), py(m.goal.z)];
    const edge = 1.6 * rem;
    const [ex, ey] = [clampTo(gx, edge, size), clampTo(gy, edge, size)];
    const { about } = m.goal;
    // Whoever drew it round the woods did it twice, to be on the safe side.
    if (about !== undefined)
      line(0.22, RED, () => {
        g.ellipse(gx, gy, about * k, about * k * 0.97, -0.4, 0.3, Math.PI * 2 + 0.22);
        g.ellipse(gx, gy, about * k * 1.02, about * k, 0.5, Math.PI * 1.1, Math.PI * 1.9);
      });
    const off = ex !== gx || ey !== gy;
    if (off) {
      // It is off the paper, that way.
      const way = Math.atan2(gy - ey, gx - ex);
      arrow(g, ex, ey, way + Math.PI / 2, 0.8 * rem, RED, false);
    } else if (about === undefined)
      line(0.28, RED, () => {
        // Drawn in one go, and not quite closed.
        g.ellipse(gx, gy, 1.25 * rem, 1.1 * rem, -0.3, 0.3, Math.PI * 2 + 0.1);
      });
  }

  const { sure, reckoned } = chart;
  if (m.you) arrow(g, px(m.you.x), py(m.you.z), m.you.heading, 1.15 * rem, RED, true);
  else if (sure && reckoned) {
    const [sx, sy, rx, ry] = [px(sure.x), py(sure.z), px(reckoned.x), py(reckoned.z)];
    const c = 0.5 * rem;
    line(0.28, RED, () => {
      g.moveTo(sx - c, sy - c);
      g.lineTo(sx + c, sy + c);
      g.moveTo(sx + c, sy - c);
      g.lineTo(sx - c, sy + c);
    });
    const far = Math.hypot(rx - sx, ry - sy);
    const ring = 0.8 * rem;
    if (far > ring + c) {
      g.setLineDash([0.6 * rem, 0.65 * rem]);
      line(0.2, RED, () => {
        g.moveTo(sx, sy);
        g.lineTo(rx - ((rx - sx) / far) * ring, ry - ((ry - sy) / far) * ring);
      });
      g.setLineDash([]);
      line(0.22, RED, () => {
        g.moveTo(rx + ring, ry);
        g.arc(rx, ry, ring, 0, Math.PI * 2);
      });
    }
    write(m.sureAt, sx, sy + 1.6 * rem, 1.5, RED);
  }

  // Which way is up, and how far is far.
  arrow(g, size - 1.7 * rem, 2.6 * rem, 0, 0.9 * rem, LEAD, false);
  g.textAlign = 'left';
  const long = MEASURE * k;
  const [mx, my] = [1.1 * rem, size - 1.1 * rem];
  line(0.2, LEAD, () => {
    g.moveTo(mx, my - 0.5 * rem);
    g.lineTo(mx, my);
    g.lineTo(mx + long, my);
    g.lineTo(mx + long, my - 0.5 * rem);
  });
  write(m.measure, mx + long + 0.7 * rem, my - 0.3 * rem, 1.4, LEAD, 500);
};

const clampTo = (v: number, edge: number, size: number): number => Math.min(size - edge, Math.max(edge, v));

/** An arrow head that points along a heading, solid or in two strokes. */
const arrow = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  heading: number,
  long: number,
  colour: string,
  solid: boolean,
): void => {
  g.save();
  g.translate(x, y);
  g.rotate(heading);
  g.beginPath();
  g.moveTo(-0.62 * long, 0.8 * long);
  g.lineTo(0, -long);
  g.lineTo(0.62 * long, 0.8 * long);
  if (solid) {
    g.lineTo(0, 0.42 * long);
    g.closePath();
    g.lineWidth = 0.45 * long;
    g.strokeStyle = PAPER;
    g.stroke();
    g.fillStyle = colour;
    g.fill();
  } else {
    g.moveTo(0, -long);
    g.lineTo(0, 1.4 * long);
    g.lineWidth = 0.24 * long;
    g.strokeStyle = colour;
    g.stroke();
  }
  g.restore();
};
