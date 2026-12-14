/**
 * "Renewal alerts on this phone": the evening notice (about 9:09 pm) with how many plans end tomorrow.
 * Each phone switches itself on; iPhones need GymDesk added to the Home Screen first.
 */
import { useEffect, useState } from 'preact/hooks';
import { alertsOn, alertsSupported, sendTestAlert, turnAlertsOff, turnAlertsOn } from '../data/cloud';
import { Sheet, toast } from './kit';

const isIphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function AlertsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) alertsOn().then(setOn, () => setOn(false));
  }, [open]);

  const run = async (job: () => Promise<void>, done: string) => {
    setBusy(true);
    setError('');
    try {
      await job();
      setOn(await alertsOn());
      toast(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const needsHome = isIphone && !installed;
  return (
    <Sheet open={open} title="Renewal alerts on this phone" onClose={onClose}>
      <p>Every evening at about 9:09 pm this phone shows how many plans end tomorrow, even when GymDesk is closed. It shows only the number. Nothing is sent to members.</p>
      {needsHome ? (
        <p class="due">On an iPhone, first add GymDesk to the Home Screen (Share, then Add to Home Screen), open it from that icon, and come back here.</p>
      ) : !alertsSupported() ? (
        <p class="due">This browser cannot show alerts. Open GymDesk in Chrome or Safari, or from the Home Screen icon.</p>
      ) : (
        <div class="stack">
          <p>
            Alerts on this phone: <strong>{on ? 'On' : 'Off'}</strong>
          </p>
          {on ? (
            <div class="row">
              <button type="button" class="btn" disabled={busy} onClick={() => run(sendTestAlert, 'Test sent')}>
                Send a test
              </button>
              <button type="button" class="btn" disabled={busy} onClick={() => run(turnAlertsOff, 'Alerts turned off')}>
                Turn off
              </button>
            </div>
          ) : (
            <button type="button" class="btn btn--primary" disabled={busy} onClick={() => run(turnAlertsOn, 'Alerts turned on')}>
              Turn on alerts
            </button>
          )}
          {error && <p class="due" role="alert">{error}</p>}
        </div>
      )}
    </Sheet>
  );
}
