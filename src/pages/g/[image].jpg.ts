/**
 * The greeting card pictures, made when the website is built, from src/assets/greetings/<slug>.(jpg|png):
 *   /g/<slug>.jpg        the card, at most 1080 pixels wide, for sharing as a photo and for the card page;
 *   /g/<slug>-share.jpg  a 1080 × 1080 square with the whole card in the middle on a soft blurred copy of
 *                        itself, because WhatsApp shows link pictures as squares (and wants them under 600 KB).
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { CARDS } from '../../../app/src/data/cards';
import { CARD_WIDTH as SIZE, cardSource as sourceOf } from '../../lib/greetings';

export const getStaticPaths = (() =>
  CARDS.flatMap((c) => [{ params: { image: c.slug } }, { params: { image: `${c.slug}-share` } }])) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const name = String(params.image);
  const share = name.endsWith('-share');
  const src = sourceOf(share ? name.slice(0, -'-share'.length) : name);
  let out: Buffer;
  if (!share) {
    out = await sharp(src).rotate().resize({ width: SIZE, withoutEnlargement: true }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  } else {
    const back = await sharp(src).rotate().resize(SIZE, SIZE, { fit: 'cover' }).blur(40).modulate({ brightness: 0.5 }).toBuffer();
    const card = await sharp(src).rotate().resize(SIZE, SIZE, { fit: 'inside' }).toBuffer();
    out = await sharp(back).composite([{ input: card, gravity: 'center' }]).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  }
  return new Response(new Uint8Array(out), { headers: { 'Content-Type': 'image/jpeg' } });
};
