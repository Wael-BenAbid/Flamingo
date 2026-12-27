import { useId, useState } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/feedback';
import { Label } from '@/components/ui/label';
import { Panel } from '@/components/ui/page';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/context/AuthContext';
import { allowBrowserNotifications, useNotifications, type BrowserAnswer } from '@/lib/notifications';
import { chime } from '@/lib/sound';

const REFUSED: Record<Exclude<BrowserAnswer, 'granted'>, string> = {
  denied: "Le navigateur bloque les notifications de ce site. Autorisez-les avec l'icône à gauche de l'adresse, puis réessayez.",
  unsupported: 'Ce navigateur ne sait pas les afficher. Les messages dans Flamingo, eux, continuent.',
};

function Choice({ label, hint, checked, onChange, problem }: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  problem?: string | null;
}) {
  const id = useId();
  return (
    <li className="px-5 py-4 sm:px-6">
      <div className="flex items-center justify-between gap-6">
        <div>
          <Label htmlFor={id} className="text-sm font-semibold">{label}</Label>
          <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
        </div>
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </div>
      {problem && <p role="alert" className="mt-3 rounded-xl bg-warning-soft px-4 py-3 text-sm font-medium text-warning-ink">{problem}</p>}
    </li>
  );
}

export function NotificationSettings() {
  const { isOwner } = useAuth();
  const { choices, choose } = useNotifications();
  const [problem, setProblem] = useState<string | null>(null);
  // The permission may have been taken back in the browser since then.
  const browser = choices.browser && 'Notification' in window && Notification.permission === 'granted';

  const changeBrowser = async (next: boolean) => {
    setProblem(null);
    if (!next) return choose({ browser: false });
    const answer = await allowBrowserNotifications();
    choose({ browser: answer === 'granted' });
    if (answer !== 'granted') setProblem(REFUSED[answer]);
  };

  const changeSound = (next: boolean) => {
    choose({ sound: next });
    if (next) chime([784, 1047], 0.25);
  };

  const tryIt = () => {
    toast.info('Nouvelle réservation : exemple', "aujourd'hui à 12:30, 4 personnes");
    if (choices.sound) chime([784, 1047], 0.25);
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Me prévenir pour"
        description="Tant que Flamingo est ouvert dans ce navigateur. Réglé pour cet appareil."
        actions={<Button variant="outline" onClick={tryIt}><Play aria-hidden="true" />Essayer</Button>}
        bodyClassName="p-0 sm:p-0"
      >
        <ul className="divide-y divide-border/70">
          <Choice label="Nouvelles réservations" hint="Quand quelqu'un d'autre ajoute une réservation." checked={choices.reservations} onChange={(reservations) => choose({ reservations })} />
          <Choice label="Stock bas" hint="Quand un article passe sous son seuil minimum." checked={choices.stock} onChange={(stock) => choose({ stock })} />
          {isOwner && (
            <Choice label="Demandes d'accès" hint="Quand une personne attend que vous choisissiez son rôle." checked={choices.access} onChange={(access) => choose({ access })} />
          )}
        </ul>
      </Panel>

      <Panel title="De quelle façon" description="Le message dans Flamingo s'affiche toujours." bodyClassName="p-0 sm:p-0">
        <ul className="divide-y divide-border/70">
          <Choice label="Son" hint="Deux notes courtes à chaque alerte." checked={choices.sound} onChange={changeSound} />
          <Choice
            label="Notification de l'ordinateur"
            hint="Quand Flamingo est ouvert, mais caché derrière une autre fenêtre."
            checked={browser}
            onChange={(next) => void changeBrowser(next)}
            problem={problem}
          />
        </ul>
      </Panel>
    </div>
  );
}
