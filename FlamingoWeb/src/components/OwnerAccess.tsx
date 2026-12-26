import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_VERSIONS, latestBuild, versionName } from '../lib/appVersions';
import { db } from '../lib/firebase';
import { Button, buttonVariants } from '@/components/ui/button';
import { confirmAction, toast } from '@/components/ui/feedback';
import { Label } from '@/components/ui/label';
import { Panel } from '@/components/ui/page';
import { Switch } from '@/components/ui/switch';

interface MobileAccess {
  enabled: boolean;
  /** Lowest accepted build number on each platform. */
  android: number;
  ios: number;
}

/** Until the owner chooses, the minimum offered is the last version of each app. */
const LAST_BUILDS: MobileAccess = { enabled: false, android: latestBuild('android'), ios: latestBuild('ios') };

function VersionSelect({ id, label, platform, value, disabled, onChange }: {
  id: string;
  label: string;
  platform: 'android' | 'ios';
  value: number;
  disabled: boolean;
  onChange: (build: number) => void;
}) {
  const known = APP_VERSIONS[platform];
  const versions = known.some((v) => v.build === value)
    ? known
    : [...known, { name: versionName(platform, value), build: value }].sort((a, b) => a.build - b.build);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className="block h-10 w-64 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {versions.map((v) => (
          <option key={v.build} value={v.build}>
            Flamingo {v.name}{v.build === latestBuild(platform) ? ' (dernière)' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Settings shown to the owner only; firestore.rules refuses everyone else. */
export function OwnerAccess() {
  const [saved, setSaved] = useState<MobileAccess | null>(null);
  const [failed, setFailed] = useState(false);
  const [builds, setBuilds] = useState({ android: LAST_BUILDS.android, ios: LAST_BUILDS.ios });
  const [saving, setSaving] = useState(false);

  useEffect(() => onSnapshot(
    doc(db, 'app_access', 'mobile'),
    (snap) => {
      const next = { ...LAST_BUILDS, ...(snap.data() as Partial<MobileAccess> | undefined) };
      setSaved(next);
      setBuilds({ android: next.android, ios: next.ios });
      setFailed(false);
    },
    () => setFailed(true),
  ), []);

  const { android, ios } = builds;
  const changed = saved !== null && (android !== saved.android || ios !== saved.ios);

  const save = async (enabled: boolean) => {
    if (enabled) {
      const ok = await confirmAction({
        title: "Bloquer les anciennes versions de l'application ?",
        description: `Flamingo ne marchera plus sur les téléphones Android avant la version ${versionName('android', android)}, ni sur les iPhone avant la version ${versionName('ios', ios)}, tant que l'application n'est pas mise à jour. Tous les comptes sont concernés, même le vôtre. Installez d'abord la nouvelle version sur tous les téléphones.`,
        confirmLabel: 'Bloquer',
        cancelLabel: 'Annuler',
        destructive: true,
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      await setDoc(doc(db, 'app_access', 'mobile'), { enabled, android, ios, updatedAt: serverTimestamp() });
      toast.success(enabled ? "Anciennes versions de l'application bloquées" : "Toutes les versions de l'application sont acceptées");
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
              <Label htmlFor="block-old-versions" className="text-base font-semibold">Mise à jour de l'application obligatoire</Label>
              <p className="mt-1 text-sm text-muted-foreground">
                Sans la version minimum de Flamingo, l'application ne marche plus : elle demande d'installer la nouvelle version. Tous les comptes sont concernés, même les administrateurs et le vôtre. Le site web reste toujours ouvert.
              </p>
            </div>
            <Switch
              id="block-old-versions"
              className="mt-1"
              checked={saved?.enabled ?? false}
              disabled={!saved || saving}
              onCheckedChange={(checked) => void save(checked)}
            />
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <VersionSelect id="min-android" label="Application Flamingo sur Android" platform="android"
              value={android} disabled={!saved || saving} onChange={(build) => setBuilds({ ...builds, android: build })} />
            <VersionSelect id="min-ios" label="Application Flamingo sur iPhone" platform="ios"
              value={ios} disabled={!saved || saving} onChange={(build) => setBuilds({ ...builds, ios: build })} />
            {changed && (
              <Button disabled={saving} onClick={() => void save(saved.enabled)}>Enregistrer</Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Il s'agit de la version de l'application Flamingo, pas de celle du téléphone. La page Tracking montre la version installée sur chaque téléphone.
          </p>
        </div>
      )}
    </Panel>
  );
}
