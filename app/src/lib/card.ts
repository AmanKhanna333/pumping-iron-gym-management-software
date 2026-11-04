/**
 * Festival greeting card: a 1080 × 1350 image drawn on this phone (nothing is uploaded),
 * for WhatsApp status, groups and broadcast lists. Gym colours, the festival's own glow,
 * the greeting in English and Hindi, and the gym's details at the bottom.
 */
import type { Festival, Lang } from '../data/festivals';

const W = 1080;
const H = 1350;

function rand(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest font size (down to `min`) at which `text` fits in `width` on one line. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, start: number, min: number, width: number) {
  let size = start;
  ctx.font = font(size);
  while (size > min && ctx.measureText(text).width > width) {
    size -= 4;
    ctx.font = font(size);
  }
  return size;
}

function barbell(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  // The gym's mark, from the website icon (a 64-unit box).
  const k = s / 64;
  const r = (rx: number, ry: number, rw: number, rh: number, rr: number) => {
    ctx.beginPath();
    ctx.roundRect(x + rx * k, y + ry * k, rw * k, rh * k, rr * k);
    ctx.fill();
  };
  ctx.fillStyle = '#f5b700';
  r(7, 22, 7, 20, 2);
  r(15, 16, 8, 32, 2);
  r(41, 16, 8, 32, 2);
  r(50, 22, 7, 20, 2);
  r(23, 29, 18, 6, 1);
}

export interface CardInfo {
  gymName: string;
  phone: string;
  address: string;
  trialFee: number;
}

export async function greetingCard(f: Festival, lang: Lang, info: CardInfo): Promise<Blob> {
  await Promise.all([
    document.fonts.load('700 100px Oswald'),
    document.fonts.load('600 40px Oswald'),
    document.fonts.load('600 60px Mukta', 'दीपावली शुभकामनाएँ'),
    document.fonts.load('400 40px Mukta', 'सेहत ख़ुशियाँ Health'),
  ]).catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const [glow, accent] = f.colors;

  // Background: near-black with the festival's glow behind the greeting.
  ctx.fillStyle = '#0b0b0b';
  ctx.fillRect(0, 0, W, H);
  let g = ctx.createRadialGradient(W / 2, 470, 40, W / 2, 470, 820);
  g.addColorStop(0, glow);
  g.addColorStop(1, 'rgba(11,11,11,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Soft lights, the same every time for a festival.
  const r = rand([...f.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  for (let i = 0; i < 46; i++) {
    const x = r() * W;
    const y = 120 + r() * 820;
    const rad = 4 + r() * 34;
    ctx.globalAlpha = 0.06 + r() * 0.22;
    ctx.fillStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = rad * 1.5;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  // Top: the gym's name between two thin gold rules.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f5b700';
  ctx.font = '600 40px Oswald, "Arial Narrow", sans-serif';
  if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '10px';
  const top = info.gymName.toUpperCase();
  ctx.fillText(top, W / 2 + 5, 118);
  const tw = ctx.measureText(top).width + 60;
  if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';
  ctx.fillRect(80, 104, Math.max(0, (W - tw) / 2 - 100), 3);
  ctx.fillRect(W / 2 + tw / 2 + 20, 104, Math.max(0, (W - tw) / 2 - 100), 3);

  // Work out the greeting block first, then centre it between the name at the top and the band at the bottom.
  const greet = f.greeting.toUpperCase();
  const words = greet.split(' ');
  const oswald = (s: number) => `700 ${s}px Oswald, "Arial Narrow", sans-serif`;
  const lines = words.length > 2 && fit(ctx, greet, oswald, 132, 96, 940) <= 96 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [greet];
  const size = Math.min(...lines.map((l) => fit(ctx, l, oswald, 132, 64, 940)));
  const hiSize = fit(ctx, f.greetingHi, (s) => `600 ${s}px Mukta, sans-serif`, 64, 40, 920);
  ctx.font = '400 46px Mukta, sans-serif';
  const wish = (lang === 'hi' ? f.wishHi : f.wish).replace('{year}', f.date.slice(0, 4));
  const wishLines = wrap(ctx, wish, 880).slice(0, 4);
  const EMOJI = 168;
  const blockH = EMOJI + 40 + size * 1.02 * lines.length + 30 + hiSize * 1.3 + 24 + wishLines.length * 62;
  const bandY = H - 250;
  let y = Math.max(150, 150 + (bandY - 40 - 150 - blockH) / 2);

  // The festival's symbol.
  ctx.font = `${EMOJI}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.fillText(f.emoji, W / 2, y + EMOJI * 0.88);
  y += EMOJI + 40;

  // Greeting in English, big and gold.
  ctx.font = oswald(size);
  g = ctx.createLinearGradient(0, y, 0, y + size * lines.length);
  g.addColorStop(0, '#ffe08a');
  g.addColorStop(1, '#f5b700');
  ctx.fillStyle = g;
  for (const l of lines) {
    ctx.fillText(l, W / 2, y + size * 0.82);
    y += size * 1.02;
  }

  // Greeting in Hindi.
  y += 30;
  ctx.font = `600 ${hiSize}px Mukta, sans-serif`;
  ctx.fillStyle = '#f3eee6';
  ctx.fillText(f.greetingHi, W / 2, y + hiSize * 0.75);
  y += hiSize * 1.3 + 24;

  // The wish, in the language chosen.
  ctx.font = '400 46px Mukta, sans-serif';
  ctx.fillStyle = '#d8d1c5';
  for (const l of wishLines) {
    y += 62;
    ctx.fillText(l, W / 2, y - 14);
  }

  // Bottom band: who it's from and how to reach the gym.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(60, bandY, W - 120, 190, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,183,0,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  barbell(ctx, 100, bandY + 47, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3eee6';
  ctx.font = lang === 'hi' ? '600 42px Mukta, sans-serif' : '600 44px Oswald, "Arial Narrow", sans-serif';
  ctx.fillText(lang === 'hi' ? 'शुभकामनाओं सहित' : 'With warm wishes from', 222, bandY + 72);
  ctx.fillStyle = '#f5b700';
  ctx.font = '600 44px Oswald, "Arial Narrow", sans-serif';
  ctx.fillText(info.gymName.toUpperCase(), 222, bandY + 124);
  ctx.fillStyle = '#cfc8bc';
  ctx.font = '400 32px Mukta, sans-serif';
  const phone = info.phone.replace(/(\d{5})(\d{5})/, '$1 $2');
  ctx.fillText(`${info.address} · ${phone}`, 222, bandY + 166, W - 300);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))), 'image/jpeg', 0.9));
}
