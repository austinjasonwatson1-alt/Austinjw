// The power and accuracy meters drawn over the kick scene.

import { CONFIG } from '../config';
import { sweetSpotHalf } from './physics';
import type { SceneView } from './render';

export function drawMeters(ctx: CanvasRenderingContext2D, w: number, h: number, v: SceneView) {
  const m = CONFIG.meters;
  const live = v.phase === 'power' || v.phase === 'accuracy';
  const jig = live && !v.reduced ? v.pressure * CONFIG.pressure.shakePx : 0;
  // Colour-blind palette (blue for good, orange for danger) plus shapes that carry the meaning without colour.
  const P = v.colorblind
    ? { good: '#3aa0ff', goodFill: 'rgba(58,160,255,0.38)', low: '#3aa0ff', mid: '#f0e442', high: '#e69f00', over: '#d55e00', overZone: 'rgba(213,94,0,0.3)', edge: '#d55e00', near: '#e69f00', centre: '#f0e442' }
    : { good: '#29d16b', goodFill: 'rgba(41,209,107,0.35)', low: '#2bd46a', mid: '#e8e23a', high: '#ffb21f', over: '#ff3b2f', overZone: 'rgba(255,70,50,0.22)', edge: '#b3261e', near: '#e3a21a', centre: '#e3c21a' };
  ctx.save();
  ctx.translate(Math.sin(v.time * 53) * jig, Math.cos(v.time * 61) * jig);
  const compact = w < 640;

  // POWER: vertical, right side
  const showPower = v.phase !== 'aim';
  const pw = compact ? 18 : 24;
  const ph = Math.min(h * 0.46, 340);
  const px = w - (compact ? 40 : 70);
  const py = h * 0.5 - ph / 2;
  ctx.save();
  ctx.globalAlpha = showPower ? (v.phase === 'flight' || v.phase === 'result' ? 0.75 : 1) : 0.35;
  panel(ctx, px - 12, py - 34, pw + 24, ph + 62);
  const valToY = (val: number) => py + ph - (val / m.powerMax) * ph;
  const topY = valToY(1);
  // track
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = P.overZone;
  ctx.fillRect(px, py, pw, topY - py);
  // Overdrive zone: hatched, so it reads as "danger" without colour
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, topY - py);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  for (let y = py - pw; y < topY + pw; y += 7) {
    ctx.beginPath();
    ctx.moveTo(px, y + pw);
    ctx.lineTo(px + pw, y);
    ctx.stroke();
  }
  ctx.restore();
  if (v.powerBand) {
    // Onside kicks want a soft touch: stop inside the band.
    const y0 = valToY(v.powerBand[1]);
    const y1 = valToY(v.powerBand[0]);
    ctx.fillStyle = P.goodFill;
    ctx.fillRect(px - 5, y0, pw + 10, y1 - y0);
    ctx.strokeStyle = P.good;
    ctx.lineWidth = 2;
    ctx.strokeRect(px - 5, y0, pw + 10, y1 - y0);
  }
  // fill
  const val = v.powerLocked ?? v.power;
  if (showPower) {
    const fy = valToY(val);
    const g = ctx.createLinearGradient(0, py + ph, 0, py);
    g.addColorStop(0, P.low);
    g.addColorStop(0.75 / m.powerMax, P.mid);
    g.addColorStop(1 / m.powerMax, P.high);
    g.addColorStop(1, P.over);
    ctx.fillStyle = g;
    ctx.fillRect(px, fy, pw, py + ph - fy);
  }
  // top line
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - 6, topY);
  ctx.lineTo(px + pw + 6, topY);
  ctx.stroke();
  if (v.powerLocked !== null) {
    const ly = valToY(v.powerLocked);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(px - 10, ly);
    ctx.lineTo(px - 2, ly - 6);
    ctx.lineTo(px - 2, ly + 6);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${compact ? 12 : 13}px Oswald, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('POWER', px + pw / 2, py - 14);
  ctx.font = `700 ${compact ? 12 : 15}px Oswald, Impact, sans-serif`;
  ctx.fillText(showPower ? `${Math.round(val * 100)}` : '—', px + pw / 2, py + ph + 20);
  ctx.restore();

  // ACCURACY: horizontal, bottom centre
  const showAcc = v.phase === 'accuracy' || v.phase === 'flight' || v.phase === 'result';
  const aw = Math.min(560, w * (compact ? 0.8 : 0.5));
  const ah = compact ? 16 : 20;
  const ax = w / 2 - aw / 2;
  const ay = h - (compact ? (h > w * 1.2 ? 124 : 96) : 64);
  ctx.save();
  ctx.globalAlpha = showAcc ? (v.phase === 'accuracy' ? 1 : 0.8) : v.phase === 'power' ? 0.45 : 0.2;
  panel(ctx, ax - 14, ay - 30, aw + 28, ah + 44);
  const sHalf = sweetSpotHalf(v.kicker, v.powerLocked ?? Math.min(1, v.power), v.setup.weather);
  const toX = (e: number) => ax + ((e + 1) / 2) * aw;
  const g = ctx.createLinearGradient(ax, 0, ax + aw, 0);
  g.addColorStop(0, P.edge);
  g.addColorStop(0.5 - sHalf * 1.2, P.near);
  g.addColorStop(0.5, P.centre);
  g.addColorStop(0.5 + sHalf * 1.2, P.near);
  g.addColorStop(1, P.edge);
  ctx.fillStyle = g;
  ctx.fillRect(ax, ay, aw, ah);
  // sweet spot
  ctx.fillStyle = P.good;
  ctx.fillRect(toX(-sHalf), ay - 3, toX(sHalf) - toX(-sHalf), ah + 6);
  // Brackets on the sweet spot's edges: its shape, not just its colour
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  for (const [x, d] of [[toX(-sHalf), 1], [toX(sHalf), -1]] as const) {
    ctx.beginPath();
    ctx.moveTo(x + d * 5, ay - 7);
    ctx.lineTo(x, ay - 7);
    ctx.lineTo(x, ay + ah + 7);
    ctx.lineTo(x + d * 5, ay + ah + 7);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(toX(0) - 1, ay - 3, 2, ah + 6);
  // marker
  if (showAcc) {
    const mx = toX(v.accuracyLocked ?? v.accuracy);
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx - 2.5, ay - 9, 5, ah + 18);
    ctx.beginPath();
    ctx.moveTo(mx - 7, ay - 14);
    ctx.lineTo(mx + 7, ay - 14);
    ctx.lineTo(mx, ay - 6);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${compact ? 12 : 13}px Oswald, Impact, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('ACCURACY', ax, ay - 14);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(v.leftFoot ? (compact ? 'SLICE ◀   ▶ HOOK' : 'SLICE ◀            ▶ HOOK') : compact ? 'HOOK ◀   ▶ SLICE' : 'HOOK ◀            ▶ SLICE', ax + aw, ay - 14);
  ctx.restore();
  ctx.restore();
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(6,10,22,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
