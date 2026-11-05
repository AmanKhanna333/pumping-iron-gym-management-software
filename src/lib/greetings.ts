/** Where each greeting card's picture is kept, and its size once made (at most 1080 pixels wide). */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const DIR = join(process.cwd(), 'src/assets/greetings');
export const CARD_WIDTH = 1080;

export function cardSource(slug: string): string {
  const file = readdirSync(DIR).find((f) => f.replace(/\.(jpe?g|png|webp)$/i, '') === slug);
  if (!file) throw new Error(`Greeting card picture missing: src/assets/greetings/${slug}.jpg`);
  return join(DIR, file);
}

export async function cardSize(slug: string): Promise<{ width: number; height: number }> {
  const m = await sharp(cardSource(slug)).rotate().metadata();
  const w = m.autoOrient?.width ?? m.width ?? CARD_WIDTH;
  const h = m.autoOrient?.height ?? m.height ?? CARD_WIDTH;
  const width = Math.min(w, CARD_WIDTH);
  return { width, height: Math.round((h * width) / w) };
}
