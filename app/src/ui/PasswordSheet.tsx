/**
 * "Change my password", for whoever is signed in (owner, desk or trainer). The old and new passwords go
 * straight to Cognito from this phone; nobody else, not even the owner, ever sees them.
 */
import { useState } from 'preact/hooks';
import { changeMyPassword } from '../data/cloud';
import { PASSWORD_RULES, passwordProblem } from '../lib/auth';
import { Sheet, Field, Check, toast, inputValue } from './kit';

export function PasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [old, setOld] = useState('');
  const [fresh, setFresh] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [everywhere, setEverywhere] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const type = (show ? 'text' : 'password') as 'text';

  const close = () => {
    setOld('');
    setFresh('');
    setAgain('');
    setError('');
    setShow(false);
    onClose();
  };
  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    if (!old) return setError('Enter your current password.');
    const problem = passwordProblem(fresh);
    if (problem) return setError(problem);
    if (fresh !== again) return setError('The two new passwords are not the same.');
    if (fresh === old) return setError('The new password is the same as the current one.');
    if (!navigator.onLine) return setError('Changing the password needs the internet.');
    setBusy(true);
    try {
      await changeMyPassword(old, fresh, everywhere);
      close();
      toast(everywhere ? 'Password changed. Other phones and computers are signed out within the hour.' : 'Password changed.');
    } catch (err) {
      setError((err as Error).message || 'Could not change the password. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} title="Change my password" onClose={close}>
      <form class="form" onSubmit={(e) => void submit(e)} noValidate>
        <Field label="Current password">
          {(id) => <input id={id} class="input" type={type} autoComplete="current-password" value={old} onInput={(e) => setOld(inputValue(e))} />}
        </Field>
        <Field label="New password" hint={PASSWORD_RULES}>
          {(id, desc) => (
            <input id={id} aria-describedby={desc} class="input" type={type} autoComplete="new-password" value={fresh} onInput={(e) => setFresh(inputValue(e))} />
          )}
        </Field>
        <Field label="New password again">
          {(id) => <input id={id} class="input" type={type} autoComplete="new-password" value={again} onInput={(e) => setAgain(inputValue(e))} />}
        </Field>
        <Check label="Show passwords" checked={show} onChange={setShow} />
        <Check
          label="Sign out this login on every other phone and computer"
          hint="Recommended if anyone else ever knew or saw your password. This phone stays signed in."
          checked={everywhere}
          onChange={setEverywhere}
        />
        {error && (
          <p class="field__error" role="alert">
            {error}
          </p>
        )}
        <div class="row">
          <button class="btn btn--primary" type="submit" disabled={busy}>
            {busy ? 'Changing…' : 'Change password'}
          </button>
          <button class="btn btn--ghost" type="button" onClick={close} disabled={busy}>
            Cancel
          </button>
        </div>
      </form>
    </Sheet>
  );
}
