import { useState } from 'preact/hooks';
import { db, signIn, DEMO } from '../data/store';
import { InstallItem } from '../ui/Install';
import { signInCloud, signInNotice, type SignInStep } from '../data/cloud';
import { PASSWORD_RULES, passwordProblem } from '../lib/auth';
import { cleanPhone, initials, validPhone } from '../lib/format';
import { Field, inputValue } from '../ui/kit';
import type { Role } from '../data/types';

const ROLE_TEXT: Record<Role, string> = {
  owner: 'Owner: everything, including income, expenses and settings',
  desk: 'Front desk: members, check-in, payments and renewals',
  trainer: 'Trainer: members, check-in and training; no money',
};

function Brand() {
  return (
    <p class="num" style={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '0.04em' }}>
      GYM<span style={{ color: 'var(--yellow)' }}>DESK</span>
    </p>
  );
}

export function Login() {
  return DEMO ? <DemoLogin /> : <PhoneLogin />;
}

/** Demo sign-in: pick who is at the desk. */
function DemoLogin() {
  const staff = db.value!.staff.filter((s) => s.active);
  return (
    <main class="main" id="main" style={{ maxWidth: '560px', paddingTop: '48px' }}>
      <div class="stack">
        <Brand />
        <h1 class="section__title" style={{ fontSize: '1.75rem' }}>
          Who's using the app?
        </h1>
        <p class="muted">Each person sees only what their job needs. Try all three to compare.</p>
      </div>
      <div class="list">
        {staff.map((s) => (
          <button type="button" class="item" style={{ background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', width: '100%' }} onClick={() => signIn(s)}>
            <span class="avatar" aria-hidden="true">
              {initials(s.name)}
            </span>
            <span class="item__main">
              <span class="item__title" style={{ display: 'block' }}>
                {s.name}
              </span>
              <span class="item__sub" style={{ display: 'block', whiteSpace: 'normal' }}>
                {ROLE_TEXT[s.role]}
              </span>
            </span>
          </button>
        ))}
      </div>
      <p class="small muted">
        This is a demo with made-up members, payments and visits, saved only on this device. In the real app, everyone signs in with their phone number and
        password.
      </p>
    </main>
  );
}

/** The real sign-in: phone number and password. First time, the person swaps the owner's temporary password for their own. */
function PhoneLogin() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<Extract<SignInStep, { kind: 'newPassword' }> | null>(null);
  const [fresh, setFresh] = useState('');
  const [again, setAgain] = useState('');
  // Preact's types want one fixed input type; the browser is happy either way.
  const pwType = (show ? 'text' : 'password') as 'text';

  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    if (!validPhone(phone)) return setError('Enter your 10-digit mobile number.');
    if (!password) return setError('Enter your password.');
    setBusy(true);
    try {
      const r = await signInCloud(cleanPhone(phone), password, keep);
      if (r.kind === 'newPassword') {
        setStep(r);
        setPassword('');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const choose = async (e: Event) => {
    e.preventDefault();
    setError('');
    const problem = passwordProblem(fresh);
    if (problem) return setError(problem);
    if (fresh !== again) return setError('The two passwords are not the same.');
    setBusy(true);
    try {
      await step!.finish(fresh);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main class="main" id="main" tabIndex={-1} style={{ maxWidth: '460px', paddingTop: '48px' }}>
      <div class="stack">
        <Brand />
        <h1 class="section__title" style={{ fontSize: '1.75rem' }}>
          {step ? 'Choose your own password' : 'Staff sign-in'}
        </h1>
        {step ? (
          <p class="muted">This is your first sign-in. Pick a password only you know; the owner's temporary one stops working.</p>
        ) : (
          <p class="muted">For Pumping Iron Gym staff. Members don't need to sign in.</p>
        )}
      </div>
      {signInNotice.value && !step && (
        <p class="panel panel--pad" role="status">
          {signInNotice.value}
        </p>
      )}
      {!step ? (
        <>
          <form class="form" onSubmit={submit} noValidate>
            <Field label="Mobile number">
              {(id) => (
                <input
                  id={id}
                  class="input"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="username"
                  value={phone}
                  onInput={(e) => setPhone(inputValue(e))}
                  placeholder="10 digits"
                />
              )}
            </Field>
            <Field label="Password">
              {(id) => (
                <input
                  id={id}
                  class="input"
                  type={pwType}
                  autoComplete="current-password"
                  value={password}
                  onInput={(e) => setPassword(inputValue(e))}
                />
              )}
            </Field>
            <label class="check">
              <input type="checkbox" checked={show} onChange={(e) => setShow((e.currentTarget as HTMLInputElement).checked)} />
              <span>Show password</span>
            </label>
            <label class="check">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep((e.currentTarget as HTMLInputElement).checked)} />
              <span>Keep me signed in (turn off on a shared phone or computer)</span>
            </label>
            {error && (
              <p class="field__error" role="alert">
                {error}
              </p>
            )}
            <button class="btn btn--primary btn--block" type="submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <p class="small muted">Forgot your password? Ask the owner to set a new one in Settings, Staff.</p>
          </form>
          <InstallItem />
        </>
      ) : (
        <form class="form" onSubmit={choose} noValidate>
          <Field label="New password" hint={PASSWORD_RULES}>
            {(id, desc) => (
              <input
                id={id}
                aria-describedby={desc}
                class="input"
                type={pwType}
                autoComplete="new-password"
                value={fresh}
                onInput={(e) => setFresh(inputValue(e))}
              />
            )}
          </Field>
          <Field label="Type it again">
            {(id) => (
              <input id={id} class="input" type={pwType} autoComplete="new-password" value={again} onInput={(e) => setAgain(inputValue(e))} />
            )}
          </Field>
          <label class="check">
            <input type="checkbox" checked={show} onChange={(e) => setShow((e.currentTarget as HTMLInputElement).checked)} />
            <span>Show passwords</span>
          </label>
          {error && (
            <p class="field__error" role="alert">
              {error}
            </p>
          )}
          <button class="btn btn--primary btn--block" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save password and continue'}
          </button>
        </form>
      )}
    </main>
  );
}
