export const rupees = (n: number): string => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const num = (n: number): string => Math.round(n).toLocaleString('en-IN');

/** Keep only digits, and drop a leading 91 / 0 so numbers are stored as 10 digits. */
export const cleanPhone = (s: string): string => {
  let d = s.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d;
};
export const validPhone = (s: string): boolean => /^[6-9]\d{9}$/.test(cleanPhone(s));
export const fmtPhone = (s: string): string => {
  const d = cleanPhone(s);
  if (!d) return 'No number yet';
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : s;
};

export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

export const uid = (): string =>
  (globalThis.crypto && 'randomUUID' in globalThis.crypto
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  ).slice(0, 18);

export const plural = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
