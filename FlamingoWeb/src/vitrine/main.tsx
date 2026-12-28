import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { readPage, type PageContent } from './content';
import { Showcase } from './Showcase';

/** null: not published. */
function Page() {
  const [page, setPage] = useState<PageContent | null | 'loading' | 'failed'>('loading');
  useEffect(() => { readPage().then(setPage, () => setPage('failed')); }, []);
  if (page && typeof page === 'object') return <Showcase page={page} />;
  return (
    <div className="vitrine relative isolate grid min-h-screen place-items-center overflow-hidden px-6 text-center">
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet="/vitrine/plage-tel.webp" />
        <img src="/vitrine/plage.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-bottom" />
      </picture>
      <div role="status" className="rounded-xl bg-[var(--paper)] px-8 py-9">
        <img src="/logo-flamingo.jpeg" alt="" className="mx-auto h-32 w-32 rounded-full object-cover" />
        <h1 className="display mt-4 text-4xl">Flamingo Coucou Beach</h1>
        <p className="mt-2 text-lg">{page === 'loading' ? 'Un instant…' : page === 'failed' ? 'La page ne se charge pas. Vérifiez votre connexion, puis réessayez.' : 'Notre page arrive bientôt.'}</p>
        {page === 'failed' && <button type="button" onClick={() => window.location.reload()} className="cta cta-coral mt-5">Réessayer</button>}
      </div>
    </div>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><Page /></StrictMode>);
