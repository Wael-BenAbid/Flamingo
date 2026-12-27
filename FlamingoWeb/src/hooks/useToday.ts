import { useEffect, useState } from 'react';
import { localDay, serviceDay } from '@/lib/local-day';

function useDay(dayOf: () => string) {
  const [day, setDay] = useState(() => dayOf());
  useEffect(() => {
    const check = () => setDay(dayOf());
    const timer = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [dayOf]);
  return day;
}

/** Today ("yyyy-MM-dd"). It changes at midnight, even on a screen that nobody closes. */
export const useToday = () => useDay(localDay);

/** For orders, kitchen and payment: it changes early in the morning, so nothing disappears during a late evening. */
export const useServiceDay = () => useDay(serviceDay);
