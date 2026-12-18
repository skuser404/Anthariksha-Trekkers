import { useEffect, useState } from 'react';
import { AlertTriangle, Phone } from 'lucide-react';
import {
  BOOKING_DEGRADED_MESSAGE,
  getProtectionSnapshot,
  PROTECTION_STATES,
  subscribeProtectionState
} from '../lib/protectionState.js';
import { useContactChannels } from '../lib/cms.js';

/**
 * Conditionally displayed ONLY when the booking service is in DEGRADED or
 * EMERGENCY protection state. Silent in NORMAL / GUARDED / RECOVERY states.
 * Never hardcodes unverified contact phone numbers: reads strictly from CMS contact channels.
 */
export default function BookingDegradedBanner({ forcedState = null }) {
  const [snapshot, setSnapshot] = useState(() => getProtectionSnapshot());
  const { phoneDisplay, phoneHref } = useContactChannels();

  useEffect(() => subscribeProtectionState(setSnapshot), []);

  const activeState = forcedState || snapshot.state;
  const isRestricted =
    activeState === PROTECTION_STATES.DEGRADED || activeState === PROTECTION_STATES.EMERGENCY;

  if (!isRestricted) return null;

  return (
    <div
      role="status"
      data-testid="booking-degraded-banner"
      data-protection-state={activeState}
      className="rounded-xl border border-amber-400/50 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden />
        <p className="leading-snug font-medium">{BOOKING_DEGRADED_MESSAGE}</p>
      </div>
      {phoneDisplay && phoneHref && (
        <a
          href={phoneHref}
          className="inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center rounded-full border border-amber-600/30 bg-white px-3 py-1.5 text-[12px] font-bold text-amber-950 hover:bg-amber-100/70 transition-colors"
        >
          <Phone size={13} aria-hidden />
          <span>Call {phoneDisplay}</span>
        </a>
      )}
    </div>
  );
}
