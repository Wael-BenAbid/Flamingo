import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarCheck, Check, Clock, Facebook, Instagram, MapPin, MessageCircle, Phone } from 'lucide-react';
import { Seascape } from '@/components/ui/seascape';
import { dialable, mapLink, readPhoto, splitStep, webLink, type PageContent } from './content';

const dt = (amount: number) => amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** "Salade verte, dorade, dessert." */
const sentence = (items: string[]) => `${items.map((item, i) => (i > 0 ? item.charAt(0).toLowerCase() + item.slice(1) : item)).join(', ')}.`;

/** The boat of the logo, on its way to the beach. */
const Boat = () => (
  <svg viewBox="0 0 150 80" className="h-full w-full" aria-hidden="true">
    <path d="M58 40V20h44l12 20Z" fill="#FFFFFF" />
    <path d="M65 37V25h14v12Zm19 0V25h14l7 12Z" fill="#1C88AF" />
    <path d="M50 18h60l3 5H50Z" fill="#F2597F" />
    <path d="M6 40h138c-6 18-18 28-32 28H32C18 68 10 56 6 40Z" fill="#FFFFFF" />
    <path d="M10 49h130l-4 8H14Z" fill="#F2597F" />
  </svg>
);

/** Loaded when it comes near the screen. */
function Photo({ id, caption, local, className }: { id: string; caption: string; local?: string; className?: string }) {
  const frame = useRef<HTMLElement>(null);
  const [data, setData] = useState<string | null>(local ?? null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (local) return setData(local);
    if (!frame.current) return;
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      readPhoto(id).then((found) => (found ? setData(found) : setGone(true)), () => setGone(true));
    }, { rootMargin: '600px' });
    watch.observe(frame.current);
    return () => watch.disconnect();
  }, [id, local]);
  if (gone) return null;
  return (
    <figure ref={frame} className={className}>
      <div className="h-full overflow-hidden rounded-3xl bg-blue-100">
        {data && <img src={data} alt={caption || 'Flamingo Coucou Beach'} className="h-full w-full animate-rise object-cover" />}
      </div>
      {caption && <figcaption className="mt-2 text-sm text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}

const Title = ({ children }: { children: ReactNode }) => <h2 className="text-[30px] font-bold leading-tight text-foreground sm:text-[40px]">{children}</h2>;

/** The page itself. `local`: photos just chosen in Paramètres, not sent yet. */
export function Showcase({ page, local = {} }: { page: PageContent; local?: Record<string, string> }) {
  const phone = dialable(page.phone);
  const whatsapp = dialable(page.whatsapp || page.phone);
  const chat = whatsapp && `https://wa.me/${whatsapp.slice(1)}?text=${encodeURIComponent('Bonjour, je voudrais réserver une journée à Flamingo Coucou Beach.')}`;
  const social = [
    { icon: Facebook, name: 'Facebook', url: webLink(page.facebook) },
    { icon: Instagram, name: 'Instagram', url: webLink(page.instagram) },
  ].filter(({ url }) => url);
  const [first, ...others] = page.photos;
  const buttons = 'inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl px-6 font-heading text-lg font-semibold transition active:scale-[0.97]';

  return (
    <div className="bg-background text-foreground">
      <Seascape className="flex min-h-[88vh] flex-col max-sm:[&_.moon]:!bottom-[86%] max-sm:[&_.sun]:!bottom-[86%]">
        <header className="mx-auto flex w-full max-w-6xl items-center gap-3 px-5 pt-5 sm:px-8 sm:pt-8">
          <img src="/logo-flamingo.jpeg" alt="" width={56} height={56} className="h-14 w-14 rounded-full object-cover ring-2 ring-white/40" />
          <p className="font-heading text-xl font-bold leading-tight">Flamingo <span className="block text-sm font-medium text-white/85">Coucou Beach</span></p>
        </header>
        <div className="crossing absolute bottom-[21%] h-14 w-28 sm:h-20 sm:w-40" aria-hidden="true"><div className="h-full w-full animate-bob"><Boat /></div></div>
        <div className="relative mx-auto w-full max-w-6xl flex-1 px-5 pb-56 pt-14 sm:px-8 sm:pb-64 sm:pt-24">
          <h1 className="max-w-3xl text-[42px] font-bold leading-[1.04] sm:text-[68px]">{page.title}</h1>
          {page.intro && <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/95 sm:text-xl">{page.intro}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            {phone && <a href={`tel:${phone}`} className={`${buttons} bg-white text-primary-ink`}><Phone className="h-5 w-5" aria-hidden="true" />Appeler le {page.phone}</a>}
            {chat && <a href={chat} target="_blank" rel="noreferrer" className={`${buttons} bg-overlay/45 text-white ring-1 ring-white/50`}><MessageCircle className="h-5 w-5" aria-hidden="true" />WhatsApp</a>}
          </div>
        </div>
      </Seascape>

      <main>
        {page.steps.length > 0 && (
          <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24" aria-label="Votre journée">
            <Title>Comment se passe la journée</Title>
            <ol className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
              {page.steps.map(splitStep).map(({ title, text }, i) => (
                <li key={i} className="border-t-4 border-primary pt-4">
                  <span className="font-heading text-lg font-bold text-primary-ink">{i + 1}</span>
                  <h3 className="mt-1 text-2xl font-semibold leading-snug">{title}</h3>
                  {text && <p className="mt-1.5 text-base leading-relaxed text-muted-foreground first-letter:uppercase">{text}</p>}
                </li>
              ))}
            </ol>
          </section>
        )}

        {first && <Photo {...first} local={local[first.id]} className="mx-auto h-[56vw] max-h-[560px] max-w-6xl px-5 sm:px-8" />}

        {page.packages.length > 0 && (
          <section className={`bg-amber-50 py-16 sm:py-24 ${first ? 'mt-16 sm:mt-24' : ''}`} aria-label="Forfaits et prix">
            <div className="mx-auto grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-20">
              <div>
                <Title>Les forfaits</Title>
                <ul className="mt-6 divide-y-2 divide-amber-200">
                  {page.packages.map((item) => (
                    <li key={item.name} className="flex items-end justify-between gap-5 py-6">
                      <div className="min-w-0">
                        <h3 className="text-2xl font-semibold leading-snug sm:text-[28px]">{item.name}</h3>
                        {item.detail && <p className="mt-1 text-base text-muted-foreground">{item.detail}</p>}
                        {item.child > 0 && <p className="mt-1 text-base text-foreground">Enfant : <strong>{dt(item.child)} DT</strong></p>}
                      </div>
                      <p className="shrink-0 whitespace-nowrap font-heading text-[44px] font-bold leading-none text-primary-ink sm:text-[60px]">{dt(item.adult)}<span className="ml-1 text-lg font-semibold">DT</span></p>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-muted-foreground">Prix par adulte, pour la journée. {page.childNote}</p>
              </div>
              <div className="space-y-10 lg:pt-3">
                {page.included.length > 0 && (
                  <div>
                    <h3 className="text-xl font-semibold">Compris dans le prix</h3>
                    <ul className="mt-4 space-y-3">
                      {page.included.map((line) => <li key={line} className="flex gap-3 text-lg"><Check className="mt-1 h-5 w-5 shrink-0 text-success-ink" aria-hidden="true" />{line}</li>)}
                    </ul>
                  </div>
                )}
                {page.lunch.length > 0 && (
                  <div>
                    <h3 className="text-xl font-semibold">Au déjeuner</h3>
                    <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{sentence(page.lunch)}</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {others.length > 0 && (
          <section className="mx-auto max-w-6xl px-5 pt-16 sm:px-8 sm:pt-24" aria-label="Photos">
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
              {others.map((photo) => <Photo key={photo.id} {...photo} local={local[photo.id]} className="[&>div]:aspect-[4/3] [&>div]:h-auto" />)}
            </div>
          </section>
        )}

        {page.extras.length > 0 && (
          <section className="mx-auto max-w-6xl px-5 pt-16 sm:px-8 sm:pt-24" aria-label="Sur place">
            <Title>Sur place aussi</Title>
            <ul className="mt-6 flex flex-wrap gap-2.5">
              {page.extras.map((line) => <li key={line} className="rounded-full bg-info-soft px-5 py-2.5 text-base font-medium text-info-ink">{line}</li>)}
            </ul>
          </section>
        )}

        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24" aria-label="Infos pratiques">
          <div className="grid gap-10 rounded-3xl bg-sidebar-gradient p-7 text-white sm:p-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div>
              <h2 className="text-[30px] font-bold leading-tight sm:text-[40px]">Venir nous voir</h2>
              <dl className="mt-7 space-y-5 text-lg">
                {[
                  { icon: MapPin, name: 'Adresse', value: page.address },
                  { icon: Clock, name: 'Horaires', value: page.hours },
                  { icon: CalendarCheck, name: 'Réservation', value: page.booking },
                ].filter(({ value }) => value).map(({ icon: Icon, name, value }) => (
                  <div key={name} className="flex gap-4">
                    <dt><Icon className="mt-1 h-5 w-5 text-white/75" aria-hidden="true" /><span className="sr-only">{name}</span></dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="flex flex-col gap-3">
              <a href={mapLink(page)} target="_blank" rel="noreferrer" className={`${buttons} bg-white text-primary-ink`}><MapPin className="h-5 w-5" aria-hidden="true" />Voir l'itinéraire</a>
              {phone && <a href={`tel:${phone}`} className={`${buttons} bg-primary-gradient text-white`}><Phone className="h-5 w-5" aria-hidden="true" />{page.phone}</a>}
              {social.length > 0 && (
                <p className="flex justify-center gap-2 pt-1">
                  {social.map(({ icon: Icon, name, url }) => (
                    <a key={name} href={url} target="_blank" rel="noreferrer" aria-label={name} className="grid h-12 w-12 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"><Icon className="h-5 w-5" aria-hidden="true" /></a>
                  ))}
                </p>
              )}
            </div>
          </div>
          <p className="mt-10 text-center text-sm text-muted-foreground">Flamingo Coucou Beach, Ghar El Melh</p>
        </section>
      </main>
    </div>
  );
}
