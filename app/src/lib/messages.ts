import type { DB, Member, TemplateKey } from '../data/types';
import type { MemberView } from '../data/derive';
import { fillTemplate, waLink } from './whatsapp';
import { fmtDate } from './dates';

export const firstName = (name: string) => name.split(' ')[0] ?? name;

export function message(d: DB, key: TemplateKey, vars: Record<string, string | number | undefined>): string {
  return fillTemplate(d.settings.templates[key], { gym: d.settings.gymName, fee: d.settings.trialFee, upi: d.settings.upiId, ...vars });
}

export function memberVars(v: MemberView) {
  return {
    name: firstName(v.member.name),
    plan: v.current?.planName,
    start: fmtDate(v.current?.start),
    end: fmtDate(v.lastEnd),
  };
}

/** WhatsApp link to a member. Sample (made-up) members get no number, so nobody real is messaged. */
export const memberWa = (m: Pick<Member, 'phone' | 'sample'>, text: string) => waLink(m.sample ? undefined : m.phone, text);
