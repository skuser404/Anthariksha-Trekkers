export const MASCOT_WELCOME_MESSAGE = 'Welcome to Anthariksha Trekkers. Your next adventure starts here.';

/**
 * Pure state resolver for the interactive Auth Explorer mascot.
 * Accepts ONLY non-sensitive UI focus/mode flags — never password values or raw secrets.
 */
export function resolveMascotState({
  mode = 'signin',
  focusedField = 'none',
  busy = null,
  done = false,
  emailLength = 0
} = {}) {
  const safeEmailProgress = Math.max(0, Math.min(1, Number(emailLength || 0) / 28));

  if (done) {
    return {
      pose: 'success',
      eyesClosed: false,
      gazeX: 0,
      gazeY: 0,
      magnifyingActive: false,
      caption: 'Trail verified. Continuing safely…',
      badge: 'Verified'
    };
  }

  if (busy) {
    return {
      pose: 'submitting',
      eyesClosed: false,
      gazeX: 1.5,
      gazeY: -0.5,
      magnifyingActive: true,
      caption: busy === 'google' ? 'Opening Google sign-in…' : 'Checking credentials securely…',
      badge: 'Tracking'
    };
  }

  if (focusedField === 'password') {
    return {
      pose: 'password',
      eyesClosed: true,
      gazeX: 0,
      gazeY: 0,
      magnifyingActive: false,
      caption: 'Eyes closed — your password stays private.',
      badge: 'Private'
    };
  }

  if (focusedField === 'email') {
    const gazeX = Number((-3.6 + safeEmailProgress * 7.2).toFixed(2));
    return {
      pose: 'email',
      eyesClosed: false,
      gazeX,
      gazeY: 1.2,
      magnifyingActive: true,
      caption: mode === 'forgot' ? 'Checking address format for recovery link…' : 'Tracking e-mail input…',
      badge: 'Tracking'
    };
  }

  if (mode === 'signup') {
    return {
      pose: 'signup',
      eyesClosed: false,
      gazeX: 0,
      gazeY: 0,
      magnifyingActive: false,
      caption: MASCOT_WELCOME_MESSAGE,
      badge: 'Welcome'
    };
  }

  if (mode === 'forgot') {
    return {
      pose: 'forgot',
      eyesClosed: false,
      gazeX: 0,
      gazeY: 0,
      magnifyingActive: false,
      caption: 'Calm recovery mode — check your inbox after sending.',
      badge: 'Recovery'
    };
  }

  return {
    pose: 'idle',
    eyesClosed: false,
    gazeX: 0,
    gazeY: 0,
    magnifyingActive: false,
    caption: 'Trail Guide ready to verify your sign-in.',
    badge: 'Ready'
  };
}
