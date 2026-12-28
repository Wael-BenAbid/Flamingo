import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowUp, CloudOff, ExternalLink, Eye, ImagePlus, Plus, Save, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { EmptyState, Panel } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { parseAmount } from '@/lib/amount';
import { logAudit } from '@/lib/auditLogger';
import { db } from '@/lib/firebase';
import { PictureError, toJpeg } from '@/lib/picture';
import { complete, dialable, DRAFT, readPhoto, webLink, type PageContent } from '@/vitrine/content';
import { Showcase } from '@/vitrine/Showcase';

const PAGE = () => doc(db, 'public_site', 'page');
const MAX_PHOTOS = 9;
type Lines = 'steps' | 'included' | 'lunch' | 'extras';
interface Form extends Omit<PageContent, 'packages' | Lines>, Record<Lines, string> {
  packages: { key: string; name: string; adult: string; child: string; detail: string; photo: string }[];
}

const LISTS: { field: Lines; label: string; hint: string }[] = [
  { field: 'steps', label: 'Comment se passe la journée', hint: 'Une étape par ligne. Ce qui est avant « : » devient le titre.' },
  { field: 'included', label: 'Compris dans le prix', hint: 'Une chose par ligne.' },
  { field: 'lunch', label: 'Au déjeuner', hint: 'Un plat par ligne.' },
  { field: 'extras', label: 'Sur place aussi', hint: 'Ce qui se paie en plus, les activités. Une chose par ligne.' },
];
const typed = (value: number) => String(value || '').replace('.', ',');
const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 20);
const amount = (text: string) => (text.trim() ? parseAmount(text) : 0);

const toForm = (page: PageContent): Form => ({
  ...page,
  ...(Object.fromEntries(LISTS.map(({ field }) => [field, page[field].join('\n')])) as Record<Lines, string>),
  packages: page.packages.map((p) => ({ key: crypto.randomUUID(), name: p.name, adult: typed(p.adult), child: typed(p.child), detail: p.detail, photo: p.photo ?? '' })),
});
const toPage = (form: Form): PageContent => ({
  ...form,
  ...(Object.fromEntries(LISTS.map(({ field }) => [field, lines(form[field])])) as Record<Lines, string[]>),
  packages: form.packages.map((p) => ({ name: p.name.trim(), adult: amount(p.adult) ?? 0, child: amount(p.child) ?? 0, detail: p.detail.trim(), photo: form.photos.some(({ id }) => id === p.photo) ? p.photo : '' })),
  photos: form.photos.map(({ id, caption }) => ({ id, caption: caption.trim() })),
});

function problemOf(form: Form): string | null {
  if (!form.title.trim()) return 'Donnez un titre à la page.';
  const bad = form.packages.find((p) => !p.name.trim() || !amount(p.adult) || amount(p.child) === null);
  if (bad) return `Vérifiez le nom et les prix du forfait${bad.name.trim() ? ` « ${bad.name.trim()} »` : ''}.`;
  if (form.phone.trim() && !dialable(form.phone)) return 'Vérifiez le numéro de téléphone.';
  if (form.whatsapp.trim() && !dialable(form.whatsapp)) return 'Vérifiez le numéro WhatsApp.';
  const link = ([['mapUrl', 'Google Maps'], ['facebook', 'Facebook'], ['instagram', 'Instagram']] as const).find(([field]) => form[field].trim() && !webLink(form[field]));
  if (link) return `L'adresse ${link[1]} doit commencer par https://`;
  if (form.published && !dialable(form.phone)) return 'Pour publier, il faut un numéro de téléphone.';
  if (form.published && form.packages.length === 0) return 'Pour publier, il faut au moins un forfait.';
  return null;
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset className="space-y-4 border-t border-border pt-6">
    <legend className="float-left mb-4 w-full font-heading text-lg font-semibold">{title}</legend>
    <div className="clear-both space-y-4">{children}</div>
  </fieldset>
);

/** The page of the club for its clients. Nothing changes for them before « Enregistrer ». */
export function ShowcaseSettings({ onUnsaved }: { onUnsaved: (unsaved: boolean) => void }) {
  const { user, role } = useAuth();
  const [saved, setSaved] = useState<Form | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  /** Photos by id: those just chosen, and those already online. */
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const [fresh, setFresh] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  /** null: at rest. Otherwise what is being sent. */
  const [saving, setSaving] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    let open = true;
    (async () => {
      const known = await getDoc(PAGE());
      let page = known.exists() ? complete(known.data() as Partial<PageContent>) : null;
      if (!page) {
        const areas = (await getDocs(collection(db, 'positions'))).docs.map((d) => d.data()).sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99));
        page = { ...DRAFT, packages: areas.filter((a) => a.type && a.price > 0).map((a) => ({ name: String(a.type), adult: Number(a.price), child: Number(a.childPrice) || 0, detail: '' })) };
      }
      if (!open) return;
      const start = toForm(page);
      setSaved(known.exists() ? start : null);
      setForm(start);
      for (const { id } of page.photos) void readPhoto(id).then((data) => { if (open && data) setPictures((all) => ({ ...all, [id]: data })); }, () => undefined);
    })().catch(() => { if (open) setUnreadable(true); });
    return () => { open = false; };
  }, []);

  const changed = !!form && JSON.stringify(form) !== JSON.stringify(saved);
  useEffect(() => onUnsaved(changed && saved !== null), [changed, saved, onUnsaved]);
  const page = useMemo(() => (form ? toPage(form) : null), [form]);

  if (unreadable) return <Panel><EmptyState icon={CloudOff} title="La page n'a pas pu être lue" description="Vérifiez la connexion, puis rechargez la page." /></Panel>;
  if (!form || !page) return <Panel title="Page vitrine"><div className="space-y-4" aria-busy="true">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div></Panel>;

  const set = (next: Partial<Form>) => setForm({ ...form, ...next });
  const setPackage = (key: string, next: Partial<Form['packages'][number]>) => set({ packages: form.packages.map((p) => (p.key === key ? { ...p, ...next } : p)) });
  const problem = problemOf(form);

  const addPhotos = async (files: FileList | null) => {
    const room = MAX_PHOTOS - form.photos.length;
    const added: string[] = [];
    try {
      for (const file of [...(files ?? [])].slice(0, room)) {
        const data = await toJpeg(file, { longest: 1200 }, 260_000);
        const id = crypto.randomUUID();
        added.push(id);
        setPictures((all) => ({ ...all, [id]: data }));
      }
      if ((files?.length ?? 0) > room) toast.warning(`${MAX_PHOTOS} photos au maximum`, 'Les suivantes ne sont pas ajoutées.');
    } catch (error) {
      toast.error('Photo non ajoutée', error instanceof PictureError ? error.message : 'Essayez avec une autre image.');
    }
    setFresh((all) => [...all, ...added]);
    setForm((now) => now && { ...now, photos: [...now.photos, ...added.map((id) => ({ id, caption: '' }))] });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problem) return;
    if (form.published && !saved?.published && !(await confirmAction({
      title: 'Montrer la page aux clients ?',
      description: 'Relisez les prix, les horaires et le téléphone : toute personne qui a le lien les verra.',
      confirmLabel: 'Oui, publier',
    }))) return;
    setSaving('Enregistrement…');
    try {
      // The photos first: the page must never name one that is not there.
      const toSend = fresh.filter((one) => form.photos.some((photo) => photo.id === one));
      for (const [i, id] of toSend.entries()) {
        setSaving(`Envoi de la photo ${i + 1} sur ${toSend.length}…`);
        await setDoc(doc(db, 'public_photos', id), { data: pictures[id], updatedAt: serverTimestamp() });
      }
      await setDoc(PAGE(), { ...page, updatedAt: serverTimestamp() });
      const kept = new Set(page.photos.map(({ id }) => id));
      for (const { id } of saved?.photos ?? []) if (!kept.has(id)) void deleteDoc(doc(db, 'public_photos', id)).catch(() => undefined);
      setFresh([]);
      setSaved(form);
      setTried(false);
      void logAudit(user, role, 'update-showcase', { collection: 'public_site', documentId: 'page', details: { state: page.published ? 'visible' : 'cachée' } });
      toast.success('Page vitrine enregistrée', page.published ? 'Les clients voient les changements.' : 'Elle reste cachée aux clients.');
    } catch {
      notSaved();
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <Panel
        title="Page vitrine"
        description="La page du club pour les clients : présentation, forfaits, prix et coordonnées."
        actions={(
          <>
            <Button type="button" variant="outline" onClick={() => setPreview(true)}><Eye aria-hidden="true" />Aperçu</Button>
            {saved?.published && <Button variant="ghost" size="icon" aria-label="Ouvrir la page des clients" title="Ouvrir la page des clients" onClick={() => window.open('/bienvenue', '_blank', 'noopener')}><ExternalLink aria-hidden="true" /></Button>}
          </>
        )}
      >
        <form onSubmit={save} className="space-y-8" noValidate>
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-muted px-4 py-3.5">
            <Label htmlFor="showcase-published" className="text-sm font-semibold">
              Visible par les clients
              <span className="mt-0.5 block text-xs font-normal text-muted-foreground">Adresse à partager : {window.location.origin}/bienvenue</span>
            </Label>
            <Switch id="showcase-published" checked={form.published} onCheckedChange={(published) => set({ published })} />
          </div>

          <Part title="Présentation">
            <TextField label="Titre" maxLength={80} value={form.title} invalid={tried && !form.title.trim()} onChange={(e) => set({ title: e.target.value })} />
            <div className="space-y-1.5">
              <Label htmlFor="showcase-intro">Texte d'accueil</Label>
              <Textarea id="showcase-intro" rows={3} maxLength={400} value={form.intro} onChange={(e) => set({ intro: e.target.value })} />
            </div>
          </Part>

          <Part title="Forfaits et prix">
            <ul className="space-y-3">
              {form.packages.map((item, i) => (
                <li key={item.key} className="space-y-3 rounded-2xl border border-border p-4">
                  <div className="flex items-end gap-2">
                    <TextField className="flex-1" label="Nom du forfait" maxLength={60} placeholder="Paillote sur la mer" value={item.name} invalid={tried && !item.name.trim()} onChange={(e) => setPackage(item.key, { name: e.target.value })} />
                    {i > 0 && <Button type="button" variant="ghost" size="icon" aria-label={`Monter ${item.name || 'ce forfait'}`} onClick={() => { const next = [...form.packages]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; set({ packages: next }); }}><ArrowUp aria-hidden="true" /></Button>}
                    <Button type="button" variant="ghost" size="icon" aria-label={`Retirer ${item.name || 'ce forfait'}`} onClick={() => set({ packages: form.packages.filter((p) => p.key !== item.key) })}><Trash2 aria-hidden="true" /></Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[8rem_8rem_minmax(0,1fr)]">
                    <NumberField label="Adulte" unit="DT" value={item.adult} invalid={tried && !amount(item.adult)} onChange={(adult) => setPackage(item.key, { adult })} />
                    <NumberField label="Enfant" unit="DT" value={item.child} invalid={tried && amount(item.child) === null} onChange={(child) => setPackage(item.key, { child })} />
                    <TextField label="Précision (facultatif)" maxLength={120} placeholder="Avec hamac, jusqu'à 6 personnes…" value={item.detail} onChange={(e) => setPackage(item.key, { detail: e.target.value })} />
                  </div>
                  {form.photos.length > 0 && (
                    <fieldset>
                      <legend className="mb-2 text-sm font-medium">Photo de ce forfait</legend>
                      <div className="flex flex-wrap gap-2">
                        {form.photos.map((photo, n) => (
                          <button key={photo.id} type="button" aria-pressed={item.photo === photo.id} aria-label={`${photo.caption || `Photo ${n + 1}`} pour ${item.name || 'ce forfait'}`} onClick={() => setPackage(item.key, { photo: item.photo === photo.id ? '' : photo.id })} className="h-14 w-20 overflow-hidden rounded-lg border-2 border-border bg-muted aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/40">
                            {pictures[photo.id] && <img src={pictures[photo.id]} alt="" className="h-full w-full object-cover" />}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  )}
                </li>
              ))}
            </ul>
            <Button type="button" variant="outline" disabled={form.packages.length >= 12} onClick={() => set({ packages: [...form.packages, { key: crypto.randomUUID(), name: '', adult: '', child: '', detail: '', photo: '' }] })}><Plus aria-hidden="true" />Ajouter un forfait</Button>
            <p className="text-xs text-muted-foreground">Ces prix sont seulement affichés. Ceux qui servent à la caisse restent dans « Positions et tarifs ».</p>
            <TextField label="Règle pour les enfants" maxLength={120} value={form.childNote} onChange={(e) => set({ childNote: e.target.value })} />
          </Part>

          <Part title="Coordonnées">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Téléphone" type="tel" maxLength={25} value={form.phone} invalid={tried && !!form.phone.trim() && !dialable(form.phone)} onChange={(e) => set({ phone: e.target.value })} />
              <TextField label="WhatsApp (vide : le même numéro)" type="tel" maxLength={25} value={form.whatsapp} invalid={tried && !!form.whatsapp.trim() && !dialable(form.whatsapp)} onChange={(e) => set({ whatsapp: e.target.value })} />
              <TextField label="Adresse" maxLength={150} value={form.address} onChange={(e) => set({ address: e.target.value })} />
              <TextField label="Lien Google Maps (facultatif)" type="url" maxLength={300} placeholder="https://maps.app.goo.gl/…" value={form.mapUrl} onChange={(e) => set({ mapUrl: e.target.value })} />
              <TextField label="Horaires" maxLength={120} value={form.hours} onChange={(e) => set({ hours: e.target.value })} />
              <TextField label="Réservation" maxLength={150} value={form.booking} onChange={(e) => set({ booking: e.target.value })} />
              <TextField label="Facebook" type="url" maxLength={200} value={form.facebook} onChange={(e) => set({ facebook: e.target.value })} />
              <TextField label="Instagram" type="url" maxLength={200} placeholder="https://www.instagram.com/…" value={form.instagram} onChange={(e) => set({ instagram: e.target.value })} />
            </div>
          </Part>

          <Part title="Sur place">
            <div className="grid gap-4 sm:grid-cols-2">
              {LISTS.map(({ field, label, hint }) => (
                <div key={field} className="space-y-1.5">
                  <Label htmlFor={`showcase-${field}`}>{label}</Label>
                  <Textarea id={`showcase-${field}`} rows={5} maxLength={1200} value={form[field]} onChange={(e) => set({ [field]: e.target.value } as Partial<Form>)} />
                  <p className="text-xs text-muted-foreground">{hint}</p>
                </div>
              ))}
            </div>
          </Part>

          <Part title="Photos">
            <p className="text-sm text-muted-foreground">Vos propres photos du club. La première se place à côté de la présentation du club. Vous pouvez aussi en choisir une pour chaque forfait, plus haut.</p>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {form.photos.map((photo, i) => (
                <li key={photo.id} className="space-y-2 rounded-2xl border border-border p-2.5">
                  <div className="aspect-[4/3] overflow-hidden rounded-xl bg-muted">{pictures[photo.id] && <img src={pictures[photo.id]} alt={photo.caption || `Photo ${i + 1}`} className="h-full w-full object-cover" />}</div>
                  <div className="flex items-end gap-1">
                    <TextField className="flex-1" label="Légende" maxLength={80} value={photo.caption} onChange={(e) => set({ photos: form.photos.map((p) => (p.id === photo.id ? { ...p, caption: e.target.value } : p)) })} />
                    {i > 0 && <Button type="button" variant="ghost" size="icon" aria-label={`Avancer la photo ${i + 1}`} onClick={() => { const next = [...form.photos]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; set({ photos: next }); }}><ArrowUp className="-rotate-90" aria-hidden="true" /></Button>}
                    <Button type="button" variant="ghost" size="icon" aria-label={`Retirer la photo ${i + 1}`} onClick={() => set({ photos: form.photos.filter((p) => p.id !== photo.id) })}><Trash2 aria-hidden="true" /></Button>
                  </div>
                </li>
              ))}
            </ul>
            {form.photos.length < MAX_PHOTOS && (
              <label className="flex cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border px-4 py-6 text-sm font-semibold text-primary-ink transition hover:border-primary focus-within:ring-2 focus-within:ring-ring">
                <ImagePlus className="h-5 w-5" aria-hidden="true" />Ajouter des photos
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const { files } = e.target; void addPhotos(files).finally(() => { e.target.value = ''; }); }} />
              </label>
            )}
          </Part>

          <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-border bg-card p-3 shadow-level-3 md:bottom-4">
            {tried && problem ? <p role="alert" className="mr-auto text-sm font-semibold text-error-ink">{problem}</p>
              : saving ? <p role="status" className="mr-auto text-sm font-semibold text-foreground">{saving} Gardez cette page ouverte.</p>
              : changed && saved ? <p role="status" className="mr-auto text-sm font-semibold text-warning-ink">Pas encore enregistré : les clients ne voient pas ces changements.</p>
              : null}
            <Button type="submit" size="lg" disabled={!!saving || !changed}><Save aria-hidden="true" />Enregistrer</Button>
          </div>
        </form>
      </Panel>

      {preview && (
        <div role="dialog" aria-modal="true" aria-label="Aperçu de la page vitrine" className="fixed inset-0 z-50 overflow-y-auto bg-background">
          <Button type="button" autoFocus className="fixed right-4 top-4 z-10" onClick={() => setPreview(false)} onKeyDown={(e) => { if (e.key === 'Escape') setPreview(false); }}><X aria-hidden="true" />Fermer l'aperçu</Button>
          <Showcase page={page} local={pictures} inPreview />
        </div>
      )}
    </>
  );
}
