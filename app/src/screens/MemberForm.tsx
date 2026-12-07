import { useState } from 'preact/hooks';
import { db } from '../data/store';
import { addMember, updateMember, updateEnquiry, type MemberInput } from '../data/actions';
import { Page, Section, Field, Choice, Avatar, toast, inputValue } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { go, back } from '../router';
import { usePlanForm, PlanFields, planButtonLabel } from './Payments';
import { cleanPhone, validPhone, rupees } from '../lib/format';
import { resizePhoto } from '../lib/photo';
import type { Batch, Member } from '../data/types';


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
  const [joined, setJoined] = useState(existing?.joinedOn ?? '');
  const [tried, setTried] = useState(false);
  const P = usePlanForm();
  const [photoError, setPhotoError] = useState('');
  const set = <K extends keyof MemberInput>(k: K, v: MemberInput[K]) => setF((x) => ({ ...x, [k]: v }));

  const phone = cleanPhone(f.phone);
  const duplicate: Member | undefined = phone.length === 10 ? d.members.find((m) => m.phone === phone && m.id !== id) : undefined;
  const errors = {
    name: f.name.trim().length < 2 ? 'Enter the member’s name.' : '',
    phone: !validPhone(f.phone) ? 'Enter a 10-digit mobile number.' : '',
  };
  const ok = !errors.name && !errors.phone;

  const save = (e: Event) => {
    e.preventDefault();
    setTried(true);
    P.setTried(true);
    if (!ok || (!existing && !P.valid)) {
      document.querySelector<HTMLElement>('[aria-invalid="true"], .field__error')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (existing) {
      updateMember(existing.id, f, joined);
      toast('Details saved');
      back(`/m/${existing.id}`);
    } else {
      const m = addMember(f);
      if (enquiry) updateEnquiry(enquiry.id, { status: 'joined', memberId: m.id }, 'Joined as a member');
      const { payment } = P.commit({ id: m.id, name: m.name, phone: m.phone });
      if (payment) go(`/receipt/${payment.id}?welcome=1`, true);
      else {
        toast(P.skip ? `${m.name} added. Start a plan when they join.` : `${m.name} added. ${rupees(P.priced.price)} is due.`);
        go(`/m/${m.id}`, true);
      }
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
          {existing && (
            <Field label="Member since">
              {(fid) => <input id={fid} class="input" type="date" value={joined} onInput={(e) => setJoined(inputValue(e))} />}
            </Field>
          )}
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
        </Section>

        {!existing && <PlanFields P={P} allowSkip />}

        <div class="form__actions">
          <button class="btn btn--primary btn--lg" type="submit" disabled={!existing && !P.plan && !P.skip}>
            {existing ? 'Save details' : planButtonLabel(P, false)}
          </button>
          <button class="btn btn--lg btn--ghost" type="button" onClick={() => back(existing ? `/m/${existing.id}` : '/members')}>
            Cancel
          </button>
        </div>
      </form>
    </Page>
  );
}
