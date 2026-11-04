/**
 * "Install the app": on Android and laptops Chrome offers a one-tap install (we keep its offer and show
 * it from our own button); on iPhone there is no prompt, so the app shows the Share → Add to Home Screen steps.
 */
import { signal } from '@preact/signals';

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const standalone = () => {
  try {
    return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
};

/** Chrome's install offer, once it has made one. */
export const installOffer = signal<InstallPrompt | null>(null);
/** True when the app is already open from the home screen. */
export const installed = signal(standalone());

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installOffer.value = e as InstallPrompt;
});
addEventListener('appinstalled', () => {
  installed.value = true;
  installOffer.value = null;
});

export type Platform = 'ios' | 'android' | 'other';
export function platform(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}

/** Shows Chrome's install box if it offered one; otherwise the caller shows the steps. */
export async function installNow(): Promise<'installed' | 'dismissed' | 'steps'> {
  const offer = installOffer.value;
  if (!offer) return 'steps';
  await offer.prompt();
  const choice = await offer.userChoice;
  installOffer.value = null;
  return choice.outcome === 'accepted' ? 'installed' : 'dismissed';
}
