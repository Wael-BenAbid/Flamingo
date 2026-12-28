import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { Seascape } from '@/components/ui/seascape';
import { readPage, type PageContent } from './content';
import { Showcase } from './Showcase';

/** null: not published. */
function Page() {
  const [page, setPage] = useState<PageContent | null | 'loading' | 'failed'>('loading');
  useEffect(() => { readPage().then(setPage, () => setPage('failed')); }, []);
  if (page && typeof page === 'object') return <Showcase page={page} />;
  return (
    <Seascape className="grid min-h-screen place-items-center px-6 text-center">
      <div role="status">
        <img src="/logo-flamingo.jpeg" alt="" className="mx-auto h-24 w-24 rounded-full object-cover ring-2 ring-white/40" />
        <h1 className="mt-5 text-4xl font-bold">Flamingo Coucou Beach</h1>
        <p className="mt-3 text-lg">{page === 'loading' ? 'Un instant…' : page === 'failed' ? 'La page ne se charge pas. Vérifiez votre connexion, puis réessayez.' : 'Notre page arrive bientôt.'}</p>
        {page === 'failed' && <button type="button" onClick={() => window.location.reload()} className="mt-5 h-12 rounded-2xl bg-white px-6 font-semibold text-primary-ink">Réessayer</button>}
      </div>
    </Seascape>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><Page /></StrictMode>);
