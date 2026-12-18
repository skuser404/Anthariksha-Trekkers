import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authReturnTarget } from '../lib/authFlow.js';

/**
 * Supabase falls back to the project's Site URL (this site's home page) when it cannot
 * use the requested return address, for example when a link was opened after the
 * allow-list changed. Hands those visits to /login, the one callback page, so the
 * sign-in completes or the customer sees why it did not. Renders nothing.
 */
export default function AuthReturnForwarder() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const target = authReturnTarget(location.pathname, location.search, location.hash);
    if (target) navigate(target, { replace: true });
  }, [location.pathname, location.search, location.hash, navigate]);
  return null;
}
