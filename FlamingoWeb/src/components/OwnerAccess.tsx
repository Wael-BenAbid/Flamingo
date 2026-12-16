import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { db } from '../lib/firebase';
import { Button, buttonVariants } from '@/components/ui/button';
import { confirmAction, toast } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Panel } from '@/components/ui/page';
import { Switch } from '@/components/ui/switch';

interface MobileAccess {
  enabled: boolean;
  /** Lowest accepted build number on each platform. */
  android: number;
  ios: number;
}

/** First builds that record their sign-in; older ones are refused whatever the number. */
const FIRST_BUILDS: MobileAccess = { enabled: false, android: 3, ios: 2 };

/** Settings shown to the owner only; firestore.rules refuses everyone else. */
export function OwnerAccess() {
  const [saved, setSaved] = useState<MobileAccess | null>(null);
  const [failed, setFailed] = useState(false);
  const [builds, setBuilds] = useState({ android: '', ios: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => onSnapshot(
    doc(db, 'app_access', 'mobile'),
    (snap) => {
      const next = { ...FIRST_BUILDS, ...(snap.data() as Partial<MobileAccess> | undefined) };
      setSaved(next);
      setBuilds({ android: String(next.android), ios: String(next.ios) });
      setFailed(false);
    },
    () => setFailed(true),
  ), []);

  const android = Number(builds.android);
  const ios = Number(builds.ios);
  const valid = [android, ios].every((n) => Number.isInteger(n) && n >= 1);
  const changed = saved !== null && (android !== saved.android || ios !== saved.ios);

  const save = async (enabled: boolean) => {
    if (enabled) {
      const ok = await confirmAction({
        title: 'Bloquer les anciennes versions mobiles ?',
        description: `Les applications Android avant la version ${android} et iPhone avant la version ${ios} ne pourront plus lire ni modifier les données. Installez d'abord la nouvelle version sur les téléphones de l'équipe.`,
        confirmLabel: 'Bloquer',
        cancelLabel: 'Annuler',
        destructive: true,
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      await setDoc(doc(db, 'app_access', 'mobile'), { enabled, android, ios, updatedAt: serverTimestamp() });
      toast.success(enabled ? 'Anciennes versions mobiles bloquées' : 'Toutes les versions mobiles sont acceptées');
    } catch {
      toast.error("Le réglage n'a pas été enregistré", 'Vérifiez la connexion, puis réessayez.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title="Accès propriétaire"
      description="Visible par vous seul."
      actions={
        <Link to="/tracking" className={buttonVariants({ variant: 'outline' })}>
          Tracking & métriques
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      }
    >
      {failed ? (
        <p role="alert" className="text-sm text-error-ink">Réglage non chargé. Vérifiez la connexion, puis rechargez la page.</p>
      ) : (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-6">
            <div>
              <Label htmlFor="block-old-versions" className="text-base font-semibold">Bloquer les anciennes versions mobiles</Label>
              <p className="mt-1 text-sm text-muted-foreground">
                Les téléphones qui n'ont pas la version minimum n'ont plus accès aux données. Le site web et votre compte restent toujours ouverts.
              </p>
            </div>
            <Switch
              id="block-old-versions"
              className="mt-1"
              checked={saved?.enabled ?? false}
              disabled={!saved || saving || !valid}
              onCheckedChange={(checked) => void save(checked)}
            />
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="min-android">Version Android minimum</Label>
              <Input id="min-android" type="number" min={1} className="w-44" disabled={!saved || saving}
                value={builds.android} onChange={(e) => setBuilds({ ...builds, android: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="min-ios">Version iPhone minimum</Label>
              <Input id="min-ios" type="number" min={1} className="w-44" disabled={!saved || saving}
                value={builds.ios} onChange={(e) => setBuilds({ ...builds, ios: e.target.value })} />
            </div>
            {changed && (
              <Button disabled={!valid || saving} onClick={() => void save(saved.enabled)}>Enregistrer</Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            C'est le numéro entre parenthèses dans la page Tracking : « version 1.2 (3) » est la version 3.
          </p>
        </div>
      )}
    </Panel>
  );
}
