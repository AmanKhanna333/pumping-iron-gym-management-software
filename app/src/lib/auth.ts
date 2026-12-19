/**
 * Staff sign-in with Cognito: phone number + password (SRP, so the password itself never leaves the phone).
 * New logins get a temporary password from the owner and choose their own on first sign-in.
 * The library keeps the session in this browser and renews it quietly for 30 days.
 */
import { AuthenticationDetails, CognitoUser, CognitoUserPool, type CognitoUserSession } from 'amazon-cognito-identity-js';
import { AWS_CONFIG } from '../config';
import { cleanPhone } from './format';

/**
 * "Keep me signed in": on (the default) the session lives in the phone's permanent storage, so staff stay signed in
 * for up to 30 days. Off, it lives only until the browser or app is closed (for a shared computer).
 */
const KEEP = 'gymdesk-keep';
const keeping = () => {
  try {
    return localStorage.getItem(KEEP) !== '0';
  } catch {
    return true;
  }
};
const where = (): Storage => (keeping() ? localStorage : sessionStorage);
const sessionStore = {
  getItem: (k: string) => where().getItem(k),
  setItem: (k: string, v: string) => where().setItem(k, v),
  removeItem: (k: string) => where().removeItem(k),
  clear: () => where().clear(),
};
function chooseStorage(keep: boolean) {
  try {
    // Wipe any sign-in left in the other place so only one session exists.
    const other = keep ? sessionStorage : localStorage;
    for (const k of Object.keys(other)) if (k.startsWith('CognitoIdentityServiceProvider.')) other.removeItem(k);
    localStorage.setItem(KEEP, keep ? '1' : '0');
  } catch {
    /* private mode: sign-in still works for this visit */
  }
}

const pool = new CognitoUserPool({
  Storage: sessionStore,
  UserPoolId: AWS_CONFIG.userPoolId,
  ClientId: AWS_CONFIG.userPoolClientId,
  ...(AWS_CONFIG.cognitoEndpoint ? { endpoint: AWS_CONFIG.cognitoEndpoint } : {}),
});

export class SignedOut extends Error {
  constructor(message = 'Please sign in again.') {
    super(message);
  }
}

export const PASSWORD_RULES = 'At least 8 characters, with a capital letter, a small letter, a number and a symbol (like @ or #).';

export function passwordProblem(p: string): string | null {
  if (p.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Z]/.test(p)) return 'Add a capital letter.';
  if (!/[a-z]/.test(p)) return 'Add a small letter.';
  if (!/\d/.test(p)) return 'Add a number.';
  if (!/[^A-Za-z0-9]/.test(p)) return 'Add a symbol, like @ or #.';
  return null;
}

function friendly(e: unknown): string {
  const err = e as { code?: string; name?: string; message?: string };
  const code = err.code ?? err.name ?? '';
  const msg = err.message ?? '';
  if (code === 'NotAuthorizedException') {
    if (/disabled/i.test(msg)) return 'This login has been switched off. Ask the owner.';
    if (/attempts exceeded/i.test(msg)) return 'Too many wrong tries. Wait 15 minutes, or ask the owner to set a new password for you.';
    if (/temporary password has expired/i.test(msg)) return 'Your temporary password has expired. Ask the owner to set a new one.';
    return 'Wrong phone number or password.';
  }
  if (code === 'UserNotFoundException') return 'Wrong phone number or password.';
  if (code === 'InvalidPasswordException') return `Choose a stronger password. ${PASSWORD_RULES}`;
  if (code === 'PasswordResetRequiredException') return 'Ask the owner to set a new password for you.';
  if (code === 'LimitExceededException' || code === 'TooManyRequestsException') return 'Too many tries. Wait a few minutes and try again.';
  if (code === 'NetworkError' || /network|fetch/i.test(msg)) return 'No internet connection. Check the Wi-Fi or mobile data and try again.';
  return msg || 'Could not sign in. Try again.';
}

export type SignInResult = { kind: 'ok'; sub: string } | { kind: 'newPassword'; finish: (password: string) => Promise<string> };

const subOf = (s: CognitoUserSession) => String(s.getIdToken().payload.sub);

export function signIn(phone: string, password: string, keep = true): Promise<SignInResult> {
  chooseStorage(keep);
  return signInAs(`+91${cleanPhone(phone)}`, password);
}

function signInAs(Username: string, password: string): Promise<SignInResult> {
  const user = new CognitoUser({ Username, Pool: pool });
  return new Promise((resolve, reject) => {
    user.authenticateUser(new AuthenticationDetails({ Username, Password: password }), {
      onSuccess: (s) => resolve({ kind: 'ok', sub: subOf(s) }),
      onFailure: (e) => reject(new Error(friendly(e))),
      newPasswordRequired: () =>
        resolve({
          kind: 'newPassword',
          finish: (newPassword) =>
            new Promise((res, rej) =>
              user.completeNewPasswordChallenge(newPassword, {}, {
                onSuccess: (s) => res(subOf(s)),
                onFailure: (e) => rej(new Error(friendly(e))),
              }),
            ),
        }),
    });
  });
}

function session(): Promise<CognitoUserSession> {
  const user = pool.getCurrentUser();
  if (!user) return Promise.reject(new SignedOut());
  return new Promise((resolve, reject) =>
    user.getSession((err: Error | null, s: CognitoUserSession | null) => {
      if (err) {
        const code = (err as { code?: string }).code ?? '';
        // No internet is not the same as signed out: keep the session for later.
        if (code === 'NetworkError' || /network|fetch/i.test(err.message)) reject(new Error('offline'));
        else reject(new SignedOut());
      } else if (!s || !s.isValid()) reject(new SignedOut());
      else resolve(s);
    }),
  );
}

/**
 * Change the signed-in person's own password (old and new go to Cognito only, never to the gym's server).
 * With `everywhere`, every other phone and browser signed in with this login is signed out too (each one
 * stops within the hour, when its current pass runs out), and this phone signs straight back in.
 * Returns 'signInAgain' when the password changed but this phone couldn't sign back in (no internet).
 */
export async function changePassword(oldPassword: string, newPassword: string, everywhere: boolean): Promise<'ok' | 'signInAgain'> {
  const user = pool.getCurrentUser();
  if (!user) throw new SignedOut();
  const s = await new Promise<CognitoUserSession>((resolve, reject) =>
    user.getSession((err: Error | null, sess: CognitoUserSession | null) => (err || !sess ? reject(err && /network|fetch/i.test(err.message) ? new Error(friendly(err)) : new SignedOut()) : resolve(sess))),
  );
  // Sign back in as the same login: its phone number, or else the login's own name in Cognito.
  const phone = String(s.getIdToken().payload.phone_number ?? '');
  const username = phone ? `+91${cleanPhone(phone)}` : user.getUsername();
  await new Promise<void>((resolve, reject) =>
    user.changePassword(oldPassword, newPassword, (err) => {
      if (!err) return resolve();
      const code = (err as { code?: string }).code ?? err.name ?? '';
      if (code === 'NotAuthorizedException') return reject(new Error('Your current password is not right.'));
      reject(new Error(friendly(err)));
    }),
  );
  if (!everywhere) return 'ok';
  try {
    await new Promise<void>((resolve, reject) => user.globalSignOut({ onSuccess: () => resolve(), onFailure: reject }));
  } catch {
    // The password is changed either way; other phones still stop when they next need the password.
    return 'ok';
  }
  try {
    const r = await signInAs(username, newPassword);
    return r.kind === 'ok' ? 'ok' : 'signInAgain';
  } catch {
    return 'signInAgain';
  }
}

/** The ID token for API calls (renewed automatically when it runs out after an hour). */
export async function idToken(): Promise<string> {
  return (await session()).getIdToken().getJwtToken();
}

/** Who is signed in on this browser, without going online if possible. */
export function currentSub(): string | null {
  const user = pool.getCurrentUser();
  if (!user) return null;
  const key = `CognitoIdentityServiceProvider.${AWS_CONFIG.userPoolClientId}.${user.getUsername()}.idToken`;
  try {
    const token = where().getItem(key);
    if (!token) return null;
    const payload = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return payload.sub ? String(payload.sub) : null;
  } catch {
    return null;
  }
}

export function signOut() {
  pool.getCurrentUser()?.signOut();
}
