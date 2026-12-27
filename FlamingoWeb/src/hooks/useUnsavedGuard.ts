import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { confirmAction } from '@/components/ui/feedback';

/**
 * Asks before losing what was typed but not saved: when the page is closed, and
 * when a link of the site is followed. `leave()` answers true when it may go.
 */
export function useUnsavedGuard(what: string) {
  const [unsaved, setUnsaved] = useState(false);
  const navigate = useNavigate();

  const leave = useCallback(async () => {
    if (!unsaved) return true;
    const ok = await confirmAction({
      title: 'Abandonner les modifications ?',
      description: what,
      confirmLabel: 'Abandonner',
      cancelLabel: 'Continuer à modifier',
      destructive: true,
    });
    if (ok) setUnsaved(false);
    return ok;
  }, [unsaved, what]);

  useEffect(() => {
    if (!unsaved) return;
    const closing = (event: BeforeUnloadEvent) => event.preventDefault();
    const following = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href^="/"]');
      if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      void leave().then((ok) => { if (ok) navigate(link.getAttribute('href') ?? '/'); });
    };
    window.addEventListener('beforeunload', closing);
    document.addEventListener('click', following, true);
    return () => {
      window.removeEventListener('beforeunload', closing);
      document.removeEventListener('click', following, true);
    };
  }, [unsaved, leave, navigate]);

  return { setUnsaved, leave };
}
