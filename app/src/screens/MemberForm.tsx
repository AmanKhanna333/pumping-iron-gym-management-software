import { useState } from 'preact/hooks';
import { db } from '../data/store';
import { addMember, updateMember, updateEnquiry, type MemberInput } from '../data/actions';
import { Page, Section, Field, Choice, Check, Avatar, Steps, toast, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { go, back } from '../router';
import { cleanPhone, validPhone } from '../lib/format';
import { resizePhoto } from '../lib/photo';
import type { Batch, Member } from '../data/types';

const GOALS = ['Weight loss', 'Muscle gain', 'Strength', 'General fitness', 'Sports fitness', 'Wedding prep', 'Recovery after injury', 'Seniors fitness'];
const ID_TYPES = ['Aadhaar', 'PAN', 'Driving licence', 'Voter ID', 'College ID', 'Other'];

export function MemberForm({ id, name, from }: { id?: string; name?: string; from?: string }) {
  const d = db.value!;
  const existing = id ? d.members.find((m) => m.id === id) : undefined;
  const enquiry = from ? d.enquiries.find((e) => e.id === from) : undefined;
  const [f, setF] = useState<MemberInput>(() =>
    existing
      ? {
          name: existing.name,
          phone: existing.phone,
          gender: existing.gender,
          dob: existing.dob,
          address: existing.address,
          emergencyName: existing.emergencyName,
          emergencyPhone: existing.emergencyPhone,
          idType: existing.idType,
          idNumber: existing.idNumber,
          goal: existing.goal,
          batch: existing.batch,
          photo: existing.photo,
          health: { ...existing.health },
          consent: !!existing.consentAt,
        }
      : {
          name: enquiry?.name ?? name ?? '',
          phone: enquiry?.phone ?? '',
          goal: enquiry?.goal,
          batch: enquiry?.preferredTime === 'Evening' ? 'evening' : 'morning',
          health: {},
          consent: false,
        },
  );
  const [tried, setTried] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const set = <K extends keyof MemberInput>(k: K, v: MemberInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const setHealth = (k: keyof MemberInput['health'], v: string | boolean) => setF((x) => ({ ...x, health: { ...x.health, [k]: v } }));

  const phone = cleanPhone(f.phone);
  const duplicate: Member | undefined = phone.length === 10 ? d.members.find((m) => m.phone === phone && m.id !== id) : undefined;
  const errors = {
    name: f.name.trim().length < 2 ? 'Enter the member’s name.' : '',
    phone: !validPhone(f.phone) ? 'Enter a 10-digit mobile number.' : '',
    consent: !f.consent ? 'Ask the member and tick this before saving.' : '',
  };
  const ok = !errors.name && !errors.phone && !errors.consent;

  const save = (e: Event) => {
    e.preventDefault();
    setTried(true);
    if (!ok) {
      document.querySelector<HTMLElement>('[aria-invalid="true"], .field__error')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (existing) {
      updateMember(existing.id, f);
      toast('Details saved');
      back(`/m/${existing.id}`);
    } else {
      const m = addMember(f);
      if (enquiry) updateEnquiry(enquiry.id, { status: 'joined', memberId: m.id }, 'Joined as a member');
      toast(`${m.name} saved. Now choose their plan and payment.`);
      go(`/m/${m.id}/plan?new=1`, true);
    }
  };

  const onPhoto = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      set('photo', await resizePhoto(file));
      setPhotoError('');
    } catch (err) {
      setPhotoError((err as Error).message);
    }
  };

  return (
    <Page title={existing ? 'Edit details' : 'Add member'} backTo={existing ? `/m/${existing.id}` : '/members'}>
      <form class="form" onSubmit={save} noValidate>
        {!existing && <Steps current={1} labels={['Member details', 'Plan and payment']} />}
        <Section title="Photo">
          <div class="row" style={{ gap: '16px' }}>
            <Avatar member={{ name: f.name || '?', photo: f.photo }} size="lg" />
            <div class="stack" style={{ gap: '6px' }}>
              <label class="btn btn--sm">
                <Icon name="camera" size={18} /> {f.photo ? 'Retake photo' : 'Take photo'}
                <input type="file" accept="image/*" capture="user" class="visually-hidden" onChange={onPhoto} />
              </label>
              {f.photo && (
                <button class="btn btn--sm btn--ghost" type="button" onClick={() => set('photo', undefined)}>
                  Remove photo
                </button>
              )}
              {photoError && <p class="field__error">{photoError}</p>}
            </div>
          </div>
        </Section>

        <Section title="About them">
          <div class="grid-2">
            <Field label="Full name" error={tried ? errors.name : ''}>
              {(fid, desc) => (
                <input
                  id={fid}
                  class="input"
                  value={f.name}
                  autocomplete="off"
                  aria-invalid={tried && !!errors.name}
                  aria-describedby={desc}
                  onInput={(e) => set('name', inputValue(e))}
                />
              )}
            </Field>
            <Field
              label="Mobile number"
              error={tried ? errors.phone : ''}
              hint={duplicate ? `Already used by ${duplicate.name} (no. ${duplicate.no}).` : 'Used for WhatsApp and check-in (last 4 digits).'}
            >
              {(fid, desc) => (
                <input
                  id={fid}
                  class="input"
                  type="tel"
                  inputMode="numeric"
                  value={f.phone}
                  aria-invalid={tried && !!errors.phone}
                  aria-describedby={desc}
                  onInput={(e) => set('phone', inputValue(e))}
                />
              )}
            </Field>
          </div>
          <div class="grid-2">
            <Choice
              label="Gender"
              value={f.gender ?? ('' as never)}
              options={[
                { value: 'male', label: 'Man' },
                { value: 'female', label: 'Woman' },
                { value: 'other', label: 'Other' },
              ]}
              onChange={(v) => set('gender', v as Member['gender'])}
            />
            <Choice<Batch>
              label="Usually comes"
              value={f.batch}
              options={[
                { value: 'morning', label: 'Morning' },
                { value: 'evening', label: 'Evening' },
                { value: 'any', label: 'Any time' },
              ]}
              onChange={(v) => set('batch', v)}
            />
          </div>
          <div class="grid-2">
            <Field label="Birthday">
              {(fid) => <input id={fid} class="input" type="date" value={f.dob ?? ''} onInput={(e) => set('dob', inputValue(e) || undefined)} />}
            </Field>
            <Field label="Goal">
              {(fid) => (
                <select id={fid} class="select" value={f.goal ?? ''} onChange={(e) => set('goal', inputValue(e) || undefined)}>
                  <option value="">Choose a goal</option>
                  {GOALS.map((g) => (
                    <option value={g}>{g}</option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <Field label="Address">{(fid) => <input id={fid} class="input" value={f.address ?? ''} onInput={(e) => set('address', inputValue(e))} />}</Field>
          <div class="grid-2">
            <Field label="Emergency contact name">
              {(fid) => <input id={fid} class="input" value={f.emergencyName ?? ''} onInput={(e) => set('emergencyName', inputValue(e))} />}
            </Field>
            <Field label="Emergency contact phone">
              {(fid) => (
                <input id={fid} class="input" type="tel" inputMode="numeric" value={f.emergencyPhone ?? ''} onInput={(e) => set('emergencyPhone', inputValue(e))} />
              )}
            </Field>
          </div>
          <div class="grid-2">
            <Field label="ID proof">
              {(fid) => (
                <select id={fid} class="select" value={f.idType ?? ''} onChange={(e) => set('idType', inputValue(e) || undefined)}>
                  <option value="">Not shown</option>
                  {ID_TYPES.map((t) => (
                    <option value={t}>{t}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Last 4 digits of the ID" hint="Don't store the full number; the last 4 are enough to match it.">
              {(fid, desc) => (
                <input
                  id={fid}
                  class="input"
                  inputMode="numeric"
                  maxLength={4}
                  aria-describedby={desc}
                  value={f.idNumber ?? ''}
                  onInput={(e) => set('idNumber', inputValue(e).replace(/\D/g, '').slice(-4))}
                />
              )}
            </Field>
          </div>
        </Section>

        <Section title="Health">
          <p class="small muted">So the trainer knows what to avoid. Ask before the first workout.</p>
          <Field label="Injuries or pain" hint="For example: knee injury, back pain, recent surgery.">
            {(fid, desc) => (
              <input id={fid} aria-describedby={desc} class="input" value={f.health.injuries ?? ''} onInput={(e) => setHealth('injuries', inputValue(e))} />
            )}
          </Field>
          <div class="chips chips--wrap">
            <Check label="High or low blood pressure" checked={!!f.health.bp} onChange={(v) => setHealth('bp', v)} />
            <Check label="Diabetes" checked={!!f.health.diabetes} onChange={(v) => setHealth('diabetes', v)} />
            <Check label="Heart condition" checked={!!f.health.heart} onChange={(v) => setHealth('heart', v)} />
          </div>
          <Field label="Anything else">
            {(fid) => <input id={fid} class="input" value={f.health.other ?? ''} onInput={(e) => setHealth('other', inputValue(e))} />}
          </Field>
          <Check label="Doctor's note given (if they have a condition)" checked={!!f.health.doctorNote} onChange={(v) => setHealth('doctorNote', v)} />
        </Section>

        <Section title="Consent">
          <div class={`panel panel--pad${tried && errors.consent ? ' tile--alert' : ''}`} style={{ position: 'relative' }}>
            <Check
              label={
                <>
                  <strong>The member agrees</strong> that {d.settings.gymName} keeps these details to run their membership, and that they can ask for
                  them to be deleted.
                </>
              }
              checked={f.consent}
              onChange={(v) => set('consent', v)}
            />
            {tried && errors.consent && <p class="field__error">{errors.consent}</p>}
          </div>
        </Section>

        <div class="form__actions">
          <button class="btn btn--primary btn--lg" type="submit">
            {existing ? 'Save details' : 'Next: plan and payment'}
          </button>
          <button class="btn btn--lg btn--ghost" type="button" onClick={() => back(existing ? `/m/${existing.id}` : '/members')}>
            Cancel
          </button>
        </div>
      </form>
    </Page>
  );
}
