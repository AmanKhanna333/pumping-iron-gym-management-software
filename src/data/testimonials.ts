/**
 * Member testimonials. Add only members who gave written permission.
 * `photo` is optional: put the file in src/assets/photos/ and write its name without the extension.
 *
 * Example:
 * { name: 'Rahul S.', since: 2025, photo: 'member-rahul',
 *   en: 'Lost 8 kg in four months. The trainers keep you on track.',
 *   hi: 'चार महीने में 8 किलो कम किया। ट्रेनर हमेशा साथ देते हैं।' },
 */
export const testimonials: {
  name: string;
  since?: number;
  photo?: string;
  en: string;
  hi: string;
}[] = [];
