import { db, signIn } from '../data/store';
import { initials } from '../lib/format';
import type { Role } from '../data/types';

const ROLE_TEXT: Record<Role, string> = {
  owner: 'Owner: everything, including income, expenses and settings',
  desk: 'Front desk: members, check-in, payments and renewals',
  trainer: 'Trainer: members, check-in and training; no money',
};

/** Demo sign-in: pick who is at the desk. On AWS this becomes phone number and password. */
export function Login() {
  const staff = db.value!.staff.filter((s) => s.active);
  return (
    <main class="main" id="main" style={{ maxWidth: '560px', paddingTop: '48px' }}>
      <div class="stack">
        <p class="num" style={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '0.04em' }}>
          PUMPING IRON <span style={{ color: 'var(--yellow)' }}>DESK</span>
        </p>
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
      {db.value!.sample && (
        <p class="small muted">
          This is a demo with made-up members, payments and visits, saved only on this device. Once the app is on AWS, everyone signs in with their phone
          number and password.
        </p>
      )}
    </main>
  );
}
