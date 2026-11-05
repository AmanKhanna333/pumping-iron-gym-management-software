import { cleanPhone } from './format';

/** Fill {placeholders} in a message template. Unknown placeholders are left as they are. */
export const fillTemplate = (template: string, vars: Record<string, string | number | undefined>): string =>
  template.replace(/\{(\w+)\}/g, (all, key: string) => (vars[key] === undefined || vars[key] === '' ? all : String(vars[key])));

/**
 * Link that opens WhatsApp with the message typed in; staff press Send themselves.
 * Sample people in the demo get no number, so WhatsApp asks which chat to use (no stranger gets a message).
 *
 * WhatsApp's own send address, not wa.me: wa.me forwards to it, and that forward breaks emoji and some
 * symbols into "?" boxes on many phones and on WhatsApp Desktop.
 */
export const waLink = (phone: string | undefined, text: string): string => {
  const d = phone ? cleanPhone(phone) : '';
  const t = encodeURIComponent(text);
  return d.length === 10 ? `https://api.whatsapp.com/send?phone=91${d}&text=${t}` : `https://api.whatsapp.com/send?text=${t}`;
};

export const telLink = (phone: string): string => `tel:+91${cleanPhone(phone)}`;
