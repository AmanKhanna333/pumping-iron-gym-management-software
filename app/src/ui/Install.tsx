import { useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { DEMO } from '../data/store';
import { installed, installNow, installOffer, platform } from '../lib/install';
import { Icon } from './Icon';
import { Sheet, toast } from './kit';

/** The steps for phones that can't install with one tap. */
export function InstallSteps() {
  const p = platform();
  if (p === 'ios') {
    return (
      <ol class="install-steps">
        <li>Open this page in <strong>Safari</strong>.</li>
        <li>
          Tap the <strong>Share</strong> button <span aria-hidden="true">(the square with an arrow ↑)</span>.
        </li>
        <li>
          Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
        </li>
      </ol>
    );
  }
  if (p === 'android') {
    return (
      <ol class="install-steps">
        <li>
          Tap the <strong>⋮</strong> menu at the top right of Chrome.
        </li>
        <li>
          Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
        </li>
        <li>
          Tap <strong>Install</strong>.
        </li>
      </ol>
    );
  }
  return (
    <ol class="install-steps">
      <li>
        In Chrome or Edge, click the <strong>install</strong> icon at the right end of the address bar.
      </li>
      <li>
        Or open the <strong>⋮</strong> menu and choose <strong>Install Pumping Iron Desk</strong>.
      </li>
    </ol>
  );
}

/** "Install the app on this phone", in the menu and on the sign-in screen. Hidden once installed. */
export function InstallItem({ compact, onDone }: { compact?: boolean; onDone?: () => void }) {
  const [steps, setSteps] = useState(false);
  if (DEMO || installed.value) return null;
  const go = async () => {
    const r = await installNow();
    if (r === 'steps') setSteps(true);
    else if (r === 'installed') {
      toast('Installed. Open it from your home screen.');
      onDone?.();
    }
  };
  return (
    <>
      {compact ? (
        <button class="btn btn--sm btn--ghost" type="button" onClick={go}>
          <Icon name="download" size={18} /> Install app
        </button>
      ) : (
        <button class="item install-item" type="button" onClick={go}>
          <Icon name="mobile" />
          <span class="item__main">
            <span class="item__title" style={{ display: 'block' }}>
              Install the app on this {platform() === 'other' ? 'computer' : 'phone'}
            </span>
            <span class="item__sub" style={{ display: 'block' }}>
              {installOffer.value ? 'One tap. It opens like any other app.' : 'Opens from the home screen, full screen.'}
            </span>
          </span>
          <Icon name="next" size={18} />
        </button>
      )}
      {steps &&
        createPortal(
          <Sheet open title="Install Pumping Iron Desk" onClose={() => setSteps(false)}>
            <InstallSteps />
            <p class="small muted">After that, open Pumping Iron Desk from your home screen. You stay signed in.</p>
          </Sheet>,
          document.body,
        )}
    </>
  );
}
