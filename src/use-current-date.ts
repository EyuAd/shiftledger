import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Keep calendar-based summaries current after midnight or a suspended app resumes. */
export function useCurrentDate() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 60000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, []);
  return now;
}
