import type { ImageMetadata } from 'astro';

/**
 * Finds photos in src/assets/photos/ by name (without the extension).
 * Astro resizes them and converts them to modern formats at build time.
 */
const photoFiles = import.meta.glob<{ default: ImageMetadata }>(
  '/src/assets/photos/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP}',
  { eager: true },
);

const brandFiles = import.meta.glob<{ default: ImageMetadata }>('/src/assets/brand/*.{svg,png,webp,jpg,jpeg}', {
  eager: true,
});

const byName = (files: Record<string, { default: ImageMetadata }>, name: string) => {
  for (const [path, mod] of Object.entries(files)) {
    const base = path.split('/').pop()!.replace(/\.[^.]+$/, '');
    if (base === name) return mod.default;
  }
  return undefined;
};

export const findPhoto = (name: string) => byName(photoFiles, name);
/** Logo file: src/assets/brand/logo.svg (or .png). */
export const findLogo = () => byName(brandFiles, 'logo');
/** UPI QR image: src/assets/brand/upi-qr.png (or .jpg). */
export const findUpiQr = () => byName(brandFiles, 'upi-qr');
