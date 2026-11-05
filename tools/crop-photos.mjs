/**
 * Crops each site photo to the exact shape of the box it sits in, so the box never has to cut it.
 * Reads the uncropped photos in src/assets/photos/originals/<name>.jpg and writes src/assets/photos/<name>.jpg.
 *
 *   node tools/crop-photos.mjs
 *
 * `at` says where the crop sits along the side that gets trimmed: 0 = keep the left (or top) edge,
 * 1 = keep the right (or bottom) edge. Pick it so people and the main subject stay inside the middle 94%:
 * photos zoom in 6% and drift slightly while the page scrolls.
 * Box shapes come from the components: Hero 4:3, Coach 4:5, Coach teaser 4:5, floors 4:3,
 * gallery 16:9 for the first photo and square for the rest.
 */
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(process.cwd(), 'src/assets/photos');
const crops = [
  // name, box shape (width / height), where along the trimmed side, [original to crop from]
  ['hero', 4 / 3, 0.53], // Buddha in the middle, two full poses, the outer two framing it
  ['coach', 4 / 5, 0.175], // the Buddha's face on the left, Anil on the right of centre
  ['coach-home', 4 / 5, 0.55],
  ['floor-strength', 4 / 3, 0.24],
  ['floor-cardio', 4 / 3, 0.312], // all faces in the mirror, down to the waist
  ['floor-terrace', 4 / 3, 0.62],
  ['floor-strength-gym', 4 / 3, 0.12],
  ['floor-terrace-gym', 4 / 3, 0.46],
  ['gallery-1', 16 / 9, 0.5],
  ['gallery-1-laptop', 1, 0.5, 'gallery-1'], // the same photo: the first gallery box is square on laptops
  ['gallery-2', 1, 0.46],
  ['gallery-3', 1, 0.82],
  ['gallery-4', 1, 0.48], // the biceps pose, centred
  ['gallery-5', 1, 0.24],
  ['gallery-6', 1, 0.48],
];

for (const [name, shape, at, from = name] of crops) {
  const src = join(DIR, 'originals', `${from}.jpg`);
  if (!existsSync(src)) {
    console.log(`skip ${name}: no originals/${from}.jpg`);
    continue;
  }
  const img = sharp(src).rotate();
  const { width: W, height: H } = await img.metadata();
  let w = W;
  let h = Math.round(W / shape);
  if (h > H) {
    h = H;
    w = Math.round(H * shape);
  }
  const left = Math.round((W - w) * at);
  const top = Math.round((H - h) * at);
  await sharp(src)
    .rotate()
    .extract({ left: w < W ? left : 0, top: h < H ? top : 0, width: w, height: h })
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(join(DIR, `${name}.jpg`));
  console.log(`${name.padEnd(20)} ${W}x${H} -> ${w}x${h}`);
}
