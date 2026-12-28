import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarCheck, Clock, Facebook, Instagram, MapPin, Menu, MessageCircle, Phone, X } from 'lucide-react';
import './vitrine.css';
import { dialable, mapLink, readPhoto, splitStep, webLink, type PageContent } from './content';
import { SeaBackdrop } from './SeaBackdrop';

const dt = (amount: number) => amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const CLUB = 'Flamingo Coucou Beach';
/** Shapes of the photos of the gallery, one after the other: a wall of equal squares looks like a catalogue. */
const SHAPES = ['aspect-[4/5]', 'aspect-[3/2]', 'aspect-square', 'aspect-[3/4]', 'aspect-[4/3]'];

/** Loaded when it comes near the screen. */
function usePhoto(id: string | undefined, local: string | undefined) {
  const frame = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<string | null>(local ?? null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (local) return setData(local);
    if (!id || !frame.current) return;
    // A quick scroll gives several entries at once: any of them counts.
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      void readPhoto(id).then((found) => (found ? setData(found) : setGone(true)), () => setGone(true));
    }, { rootMargin: '700px' });
    watch.observe(frame.current);
    return () => watch.disconnect();
  }, [id, local]);
  return { frame, data, gone };
}

type Opened = { data: string; caption: string };
function ClubPhoto({ id, caption, local, shape, onOpen }: { id: string; caption: string; local?: string; shape: string; onOpen: (photo: Opened) => void }) {
  const { frame, data, gone } = usePhoto(id, local);
  if (gone) return null;
  return (
    <div ref={frame} className={`relative w-full overflow-hidden rounded-xl bg-[var(--sand)] ${shape}`}>
      {data && (
        <button type="button" className="group block h-full w-full" aria-label={`Agrandir : ${caption || 'photo du club'}`} onClick={() => onOpen({ data, caption })}>
          <img src={data} alt={caption || CLUB} className="h-full w-full object-cover transition duration-1000 ease-out group-hover:scale-[1.04]" />
          {caption && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#04202f]/80 to-transparent px-4 pb-3 pt-12 text-left font-medium text-white">{caption}</span>}
        </button>
      )}
    </div>
  );
}

/** The photo the owner chose for a package. Without one, a view of the sea, which says nothing about the place. */
function PackagePhoto({ id, local, rank }: { id?: string; local?: string; rank: number }) {
  const { frame, data, gone } = usePhoto(id, local);
  const src = !id || gone ? `/vitrine/vue-${(rank % 4) + 1}.webp` : data;
  return <div ref={frame} className="aspect-[3/2] overflow-hidden bg-[var(--sand)]">{src && <img src={src} alt="" loading="lazy" className="h-full w-full object-cover transition duration-1000 ease-out group-hover:scale-[1.04]" />}</div>;
}

const Lines = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="reveal">
    <h3 className="display text-3xl sm:text-4xl">{title}</h3>
    <ul className="mt-5 divide-y divide-[var(--sand)] border-y border-[var(--sand)] text-lg">{children}</ul>
  </div>
);

/** The page itself. `local`: photos just chosen in Paramètres, not sent yet. */
export function Showcase({ page, local = {}, inPreview }: { page: PageContent; local?: Record<string, string>; inPreview?: boolean }) {
  const phone = dialable(page.phone);
  const whatsapp = dialable(page.whatsapp || page.phone);
  const chat = (what: string) => `https://wa.me/${whatsapp.slice(1)}?text=${encodeURIComponent(`Bonjour, je voudrais réserver ${what} à ${CLUB}.`)}`;
  const social = [
    { icon: Facebook, name: 'Facebook', url: webLink(page.facebook) },
    { icon: Instagram, name: 'Instagram', url: webLink(page.instagram) },
  ].filter(({ url }) => url);
  const [first, ...others] = page.photos;
  const prices = page.packages.map(({ adult }) => adult).filter((price) => price > 0);
  const links = [
    page.steps.length > 0 && ['#journee', 'La journée'],
    page.packages.length > 0 && ['#forfaits', 'Forfaits'],
    others.length > 0 && ['#photos', 'Photos'],
    ['#infos', 'Nous trouver'],
  ].filter((link): link is [string, string] => Array.isArray(link));

  const viewer = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  useEffect(() => { if (opened) viewer.current?.showModal(); }, [opened]);
  const [menu, setMenu] = useState(false);
  const [away, setAway] = useState(false);

  /* What comes into sight arrives gently, once. */
  const root = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const leave = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting));
    if (top.current) leave.observe(top.current);
    const watch = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting, boundingClientRect }) => {
      if (!isIntersecting && boundingClientRect.top > 0) return;
      target.removeAttribute('data-waiting');
      watch.unobserve(target);
    }), { rootMargin: '0px 0px -8% 0px' });
    root.current?.querySelectorAll('.reveal').forEach((part) => {
      if (part.getBoundingClientRect().top > window.innerHeight) part.setAttribute('data-waiting', '');
      watch.observe(part);
    });
    return () => { leave.disconnect(); watch.disconnect(); };
  }, []);

  return (
    <div ref={root} className="vitrine font-sans">
      <SeaBackdrop />
      <div ref={top} className="absolute top-0 h-10 w-px" aria-hidden="true" />

      <header className={`${inPreview ? 'absolute' : 'fixed'} inset-x-0 top-0 z-30 transition-colors duration-500 ${(away && !inPreview) || menu ? 'bg-[var(--paper)] shadow-[0_12px_30px_-24px_rgb(6_40_61)]' : ''}`}>
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-2.5 sm:px-8">
          <img src="/logo-flamingo.jpeg" alt={CLUB} width={112} height={112} className={`rounded-full bg-white object-cover transition-all duration-500 ${away && !inPreview ? 'h-14 w-14' : 'h-16 w-16 sm:h-24 sm:w-24'}`} />
          <nav aria-label="Rubriques" className={`ml-auto hidden gap-1 md:flex ${inPreview ? 'mr-44' : ''}`}>
            {links.map(([to, name]) => <a key={to} href={to} className="inline-flex min-h-11 items-center rounded-lg px-3.5 font-semibold underline-offset-8 hover:underline">{name}</a>)}
          </nav>
          {phone && !inPreview && <a href={`tel:${phone}`} className="hidden min-h-11 items-center gap-2 whitespace-nowrap font-bold md:inline-flex"><Phone className="h-4 w-4" aria-hidden="true" />{page.phone}</a>}
          {!inPreview && (
            <button type="button" aria-expanded={menu} aria-label={menu ? 'Fermer le menu' : 'Ouvrir le menu'} className="ml-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--paper)] md:hidden" onClick={() => setMenu(!menu)}>
              {menu ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
            </button>
          )}
        </div>
        {menu && (
          <nav aria-label="Menu" className="px-5 pb-5 md:hidden">
            {links.map(([to, name]) => <a key={to} href={to} onClick={() => setMenu(false)} className="display flex min-h-14 items-center border-t border-[var(--sand)] text-2xl">{name}</a>)}
          </nav>
        )}
      </header>

      <main>
        <section data-sea="0 0.1" className="flex min-h-[100vh] flex-col" aria-label="Accueil">
          <div className="mx-auto w-full max-w-6xl px-5 pt-28 sm:px-8 sm:pt-36">
            <h1 className="arrive display max-w-[13ch] text-[2.75rem] leading-[1.04] sm:text-[clamp(3.5rem,6.4vw,5.5rem)]">{page.title}</h1>
            {page.intro && <p className="arrive mt-5 max-w-[34rem] text-lg font-medium leading-relaxed [animation-delay:150ms] sm:text-xl">{page.intro}</p>}
          </div>
          <div className="mx-auto mt-auto w-full max-w-6xl px-5 pb-28 pt-24 sm:px-8 sm:pb-14">
            <div className="arrive flex flex-wrap items-center gap-3 [animation-delay:300ms]">
              {whatsapp && <a href={chat('une journée')} target="_blank" rel="noreferrer" className="cta cta-coral"><MessageCircle className="h-5 w-5" aria-hidden="true" />Réserver sur WhatsApp</a>}
              {page.packages.length > 0 && <a href="#forfaits" className="cta cta-paper">Voir les forfaits</a>}
            </div>
          </div>
        </section>

        <section id="journee" data-sea="0.2 0.47" className="mx-auto max-w-6xl px-5 pb-[30vh] pt-[22vh] sm:px-8" aria-label="Votre journée">
          {(page.address || page.hours || prices.length > 0) && (
            <div className="reveal max-w-xl rounded-xl bg-[var(--paper)] p-7 sm:p-10">
              <h2 className="display text-4xl leading-tight sm:text-5xl">Bienvenue au club</h2>
              {page.address && <p className="mt-2 text-lg text-[var(--ink-soft)]">{page.address}</p>}
              <dl className="mt-7 flex flex-wrap gap-x-12 gap-y-5">
                {prices.length > 0 && <div><dt className="text-[var(--ink-soft)]">À partir de</dt><dd className="display text-3xl">{dt(Math.min(...prices))} DT</dd></div>}
                {page.hours && <div><dt className="text-[var(--ink-soft)]">Horaires</dt><dd className="display text-3xl">{page.hours}</dd></div>}
              </dl>
            </div>
          )}
          {page.steps.length > 0 && (
            <ol className="mt-[38vh] space-y-[34vh]">
              {page.steps.map((step, i) => {
                const { title, text } = splitStep(step);
                return (
                  <li key={i} className={`reveal w-fit max-w-md rounded-xl bg-[var(--paper)] px-7 py-6 sm:px-9 sm:py-8 ${i % 2 ? 'ml-auto' : ''}`}>
                    <h3 className="display text-3xl leading-tight sm:text-[2.5rem]">{title}</h3>
                    {text && <p className="mt-2 text-lg leading-snug text-[var(--ink-soft)] first-letter:uppercase">{text}</p>}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {page.packages.length > 0 && (
          <section id="forfaits" data-sea="0.5 0.6" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-[26vh] pt-6 sm:px-8" aria-label="Forfaits et prix">
            <div className="reveal max-w-2xl rounded-xl bg-[var(--paper)] p-7 sm:p-10">
              <h2 className="display text-4xl leading-tight sm:text-5xl">Choisissez votre place</h2>
              <p className="mt-3 text-lg text-[var(--ink-soft)]">Prix par adulte, pour la journée. {page.childNote}</p>
            </div>
            <ul className="mt-8 grid gap-7 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3">
              {page.packages.map((item, i) => (
                <li key={`${item.name}${i}`} className="reveal group flex flex-col overflow-hidden rounded-xl bg-[var(--paper)] shadow-[0_30px_50px_-34px_rgb(4_32_47/0.9)]">
                  <PackagePhoto id={item.photo || undefined} local={item.photo ? local[item.photo] : undefined} rank={i} />
                  <div className="flex flex-1 flex-col p-6">
                    <h3 className="display text-[1.75rem] leading-tight">{item.name}</h3>
                    {item.detail && <p className="mt-1.5 text-[var(--ink-soft)]">{item.detail}</p>}
                    <p className="mb-6 mt-4">
                      <span className="display whitespace-nowrap text-[2.75rem] leading-none">{dt(item.adult)} <span className="text-2xl">DT</span></span>
                      {item.child > 0 && <span className="mt-1.5 block text-[var(--ink-soft)]">Enfant : {dt(item.child)} DT</span>}
                    </p>
                    {whatsapp && <a href={chat(`« ${item.name} »`)} target="_blank" rel="noreferrer" aria-label={`Réserver ${item.name} sur WhatsApp`} className="cta cta-coral mt-auto w-full !shadow-none">Réserver</a>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(first || page.included.length + page.lunch.length + page.extras.length > 0) && (
          <div data-sea="0.66 0.8" data-covers className="beach">
            <div className="mx-auto max-w-6xl space-y-20 px-5 py-12 sm:space-y-28 sm:px-8 sm:py-20">
              {(first || page.included.length + page.lunch.length > 0) && (
                <section aria-label="Compris dans le prix" className={`grid gap-12 lg:gap-16 ${first ? 'lg:grid-cols-[1.15fr_1fr] lg:items-center' : ''}`}>
                  {first && <div className="reveal"><ClubPhoto key={first.id} {...first} local={local[first.id]} shape="aspect-[4/3] lg:aspect-[4/5]" onOpen={setOpened} /></div>}
                  <div className={`grid gap-12 ${first ? '' : 'md:grid-cols-2'}`}>
                    {page.included.length > 0 && <Lines title="Tout est compris">{page.included.map((line) => <li key={line} className="py-3">{line}</li>)}</Lines>}
                    {page.lunch.length > 0 && <Lines title="Au déjeuner">{page.lunch.map((line) => <li key={line} className="py-3">{line}</li>)}</Lines>}
                  </div>
                </section>
              )}
              {others.length > 0 && (
                <section id="photos" className="scroll-mt-24" aria-label="Photos">
                  <h2 className="reveal display text-4xl sm:text-6xl">Le club en photos</h2>
                  <div className={`mt-8 gap-4 sm:gap-6 ${others.length === 1 ? '' : others.length < 6 ? 'columns-2' : 'columns-2 lg:columns-3'}`}>
                    {others.map((photo, i) => <div key={photo.id} className="reveal mb-4 break-inside-avoid sm:mb-6"><ClubPhoto {...photo} local={local[photo.id]} shape={others.length === 1 ? 'aspect-[3/2]' : SHAPES[i % SHAPES.length]} onOpen={setOpened} /></div>)}
                  </div>
                </section>
              )}
              {page.extras.length > 0 && (
                <section aria-label="Sur place">
                  <h2 className="reveal display text-3xl sm:text-5xl">Sur place, il y a aussi</h2>
                  <ul className="mt-7 grid gap-x-12 text-lg sm:grid-cols-2 lg:grid-cols-3">
                    {page.extras.map((line) => <li key={line} className="reveal border-t border-[var(--sand)] py-4">{line}</li>)}
                  </ul>
                </section>
              )}
            </div>
          </div>
        )}

        {/* The evening: the boat leaves, then the way to come. */}
        <section id="infos" data-sea="0.86 1" className="scroll-mt-[-55vh] pt-[95vh]" aria-label="Infos pratiques">
          <div className="mx-auto max-w-6xl px-5 pb-[14vh] sm:px-8">
            <div className="reveal grid gap-10 rounded-xl bg-[var(--deep)] p-7 text-white sm:p-12 lg:grid-cols-[1.25fr_1fr] lg:items-end">
              <div>
                <h2 className="display text-4xl sm:text-6xl">On vous attend</h2>
                <dl className="mt-8 space-y-4 text-lg">
                  {[
                    { icon: MapPin, name: 'Adresse', value: page.address },
                    { icon: Clock, name: 'Horaires', value: page.hours },
                    { icon: CalendarCheck, name: 'Réservation', value: page.booking },
                  ].filter(({ value }) => value).map(({ icon: Icon, name, value }) => (
                    <div key={name} className="flex gap-4"><dt><Icon className="mt-1 h-5 w-5" aria-hidden="true" /><span className="sr-only">{name}</span></dt><dd>{value}</dd></div>
                  ))}
                </dl>
              </div>
              <div className="flex flex-col gap-3">
                {phone && <a href={`tel:${phone}`} className="display flex min-h-14 items-center gap-3 text-4xl underline-offset-8 hover:underline"><Phone className="h-6 w-6" aria-hidden="true" />{page.phone}</a>}
                {whatsapp && <a href={chat('une journée')} target="_blank" rel="noreferrer" className="cta cta-coral"><MessageCircle className="h-5 w-5" aria-hidden="true" />Écrire sur WhatsApp</a>}
                <a href={mapLink(page)} target="_blank" rel="noreferrer" className="cta cta-paper"><MapPin className="h-5 w-5" aria-hidden="true" />Voir l'itinéraire</a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative bg-[var(--deep)] pb-28 pt-8 text-white sm:pb-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 sm:px-8">
          <p>{CLUB}, Ghar El Melh</p>
          {social.length > 0 && (
            <p className="flex flex-wrap gap-2">
              {social.map(({ icon: Icon, name, url }) => <a key={name} href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"><Icon className="h-5 w-5" aria-hidden="true" />{name}</a>)}
            </p>
          )}
        </div>
      </footer>

      {/* On a phone, booking stays under the thumb. */}
      {!inPreview && (phone || whatsapp) && (
        <div className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col gap-2.5 bg-[var(--paper)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-22px_rgb(6_40_61)] sm:hidden">
          {phone && <a href={`tel:${phone}`} className="cta !px-3 bg-[var(--deep)] text-white"><Phone className="h-5 w-5" aria-hidden="true" />Appeler</a>}
          {whatsapp && <a href={chat('une journée')} target="_blank" rel="noreferrer" className="cta cta-coral !px-3"><MessageCircle className="h-5 w-5" aria-hidden="true" />WhatsApp</a>}
        </div>
      )}

      <dialog ref={viewer} aria-label="Photo" className="max-h-none max-w-none bg-transparent p-0 backdrop:bg-[#04202f]/90" onClose={() => setOpened(null)} onClick={() => viewer.current?.close()}>
        {opened && (
          <figure className="relative">
            <img src={opened.data} alt={opened.caption || CLUB} className="max-h-[86vh] max-w-[94vw] rounded-xl" />
            {opened.caption && <figcaption className="mt-3 text-center text-lg font-medium text-white">{opened.caption}</figcaption>}
            <button type="button" aria-label="Fermer la photo" className="absolute right-3 top-3 grid h-12 w-12 place-items-center rounded-full bg-[var(--paper)] text-[var(--ink)]"><X className="h-6 w-6" aria-hidden="true" /></button>
          </figure>
        )}
      </dialog>
    </div>
  );
}
