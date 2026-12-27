import { useState } from 'react';
import { Copy, KeyRound, Mail } from 'lucide-react';
import { format, startOfMonth } from 'date-fns';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/feedback';
import { FormDialog, FormError } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { NumberField } from '@/components/ui/number-field';
import { Segmented } from '@/components/ui/page';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { parseAmount } from '@/lib/amount';
import { logAudit } from '@/lib/auditLogger';
import { db } from '@/lib/firebase';
import { createStaffAccount, generateTemporaryPassword, sendPasswordReset } from '@/lib/staffAccounts';
import { WorkerCategory, type Worker } from '@/types/workers';
import { USER_ROLES, type StaffRole } from '../../../shared/constants';

export interface NewAccount {
  name: string;
  email: string;
  password: string;
}

export function roleOf(category?: string): Exclude<StaffRole, 'none'> {
  switch (category) {
    case WorkerCategory.RESPONSABLE: return USER_ROLES.RESPONSABLE;
    case WorkerCategory.CUISINIER: return USER_ROLES.CUISINIER;
    case WorkerCategory.BARMAN: return USER_ROLES.BARMAN;
    default: return USER_ROLES.SERVEUR;
  }
}

const readable = (error: unknown) => new FormError(error instanceof Error ? error.message : 'Vérifiez la connexion, puis réessayez.');

/** Adds a worker with an account, links an account that already exists, or changes a record. */
export function WorkerDialog({ worker, onCreated, onClose }: {
  worker: Worker | null;
  onCreated: (account: NewAccount) => void;
  onClose: () => void;
}) {
  const { user, role, isOwner } = useAuth();
  const { update } = useFirestore();
  const [mode, setMode] = useState<'new' | 'link'>('new');
  const [fullName, setFullName] = useState(worker?.fullName ?? '');
  const [email, setEmail] = useState(worker?.email ?? '');
  const [password, setPassword] = useState('');
  const [uid, setUid] = useState('');
  const [category, setCategory] = useState<string>(worker?.category ?? WorkerCategory.SERVEUR);
  const [wageText, setWageText] = useState(String(worker?.dailyWage ?? 40).replace('.', ','));
  const [startDate, setStartDate] = useState(worker?.startDate ?? format(startOfMonth(new Date()), 'yyyy-MM-dd'));

  const wage = parseAmount(wageText);
  const creating = !worker && mode === 'new';
  const linking = !worker && mode === 'link';
  const problem = linking && !uid.trim() ? "Entrez l'identifiant du compte."
    : !fullName.trim() ? 'Entrez le nom complet.'
    : creating && !email.trim() ? "Entrez l'adresse e-mail du compte."
    : creating && password.trim().length < 6 ? 'Le mot de passe doit avoir au moins 6 caractères.'
    : wage === null ? 'Entrez le salaire par jour.'
    : null;

  const fields = () => ({ fullName: fullName.trim(), email: email.trim(), category, dailyWage: wage ?? 0, startDate });

  const saveChanges = async (existing: Worker) => {
    // Changing a record never opens an access: the role only follows the category of someone
    // the owner already accepted, and only when the owner makes the change.
    const follows = isOwner && existing.role && existing.role !== USER_ROLES.NONE && category !== existing.category;
    const changes = { ...fields(), email: email.trim() || existing.email || '' };
    await update('workers', existing.id, { ...changes, ...(follows ? { role: roleOf(category) } : {}) });
    void logAudit(user, role, 'update-worker', {
      collection: 'workers', documentId: existing.id, details: { name: changes.fullName, category },
    });
    toast.success('Fiche enregistrée', changes.fullName);
  };

  const addRecord = async (id: string, address: string) => {
    await setDoc(doc(db, 'workers', id), {
      ...fields(),
      ...(isOwner ? { role: roleOf(category) } : {}),
      email: address,
      uid: id,
      totalAdvances: 0, totalPenalties: 0, totalPaid: 0, totalEarned: 0,
      attendanceCount: 0, currentPresence: 'absent',
      createdAt: new Date().toISOString(),
    });
    void logAudit(user, role, 'create-worker', {
      collection: 'workers', documentId: id, details: { name: fullName.trim(), category, email: address },
    });
  };

  const createAccount = async () => {
    const account = await createStaffAccount({
      email, password, displayName: fullName.trim(), role: roleOf(category), category,
    }).catch((error) => { throw readable(error); });
    try {
      await addRecord(account.uid, account.email);
    } catch {
      // The account exists now: only its record is missing.
      setUid(account.uid);
      setMode('link');
      throw new FormError("Le compte est créé, mais pas la fiche. Appuyez encore sur Ajouter pour l'enregistrer.");
    }
    onCreated({ name: fullName.trim(), email: account.email, password: account.password });
  };

  const linkAccount = async () => {
    const id = uid.trim();
    const existing = await getDoc(doc(db, 'workers', id));
    if (existing.exists()) throw new FormError(`Ce compte a déjà une fiche : ${existing.data().fullName}.`);
    await addRecord(id, email.trim());
    toast.success('Travailleur ajouté', fullName.trim());
  };

  const resetPassword = async () => {
    // The address of the account, not the one being typed.
    if (!worker?.email) return;
    try {
      await sendPasswordReset(worker.email);
      toast.success('E-mail envoyé', worker.email);
    } catch (error) {
      toast.error("L'e-mail n'a pas été envoyé", error instanceof Error ? error.message : undefined);
    }
  };

  return (
    <FormDialog
      title={worker ? 'Modifier la fiche' : 'Nouveau travailleur'}
      problem={problem}
      saveLabel={worker ? 'Enregistrer' : 'Ajouter'}
      onSave={() => (worker ? saveChanges(worker) : creating ? createAccount() : linkAccount())}
      onClose={onClose}
    >
      {(tried) => (
        <>
          {!worker && (
            <Segmented
              label="Compte"
              value={mode}
              onChange={setMode}
              options={[{ value: 'new', label: 'Nouveau compte' }, { value: 'link', label: 'Compte déjà créé' }]}
              className="flex w-full"
            />
          )}
          {linking && (
            <div className="space-y-1.5">
              <Label htmlFor="worker-uid">Identifiant du compte</Label>
              <Input id="worker-uid" autoComplete="off" value={uid} aria-invalid={tried && !uid.trim()} onChange={(event) => setUid(event.target.value)} />
              <p className="text-xs text-muted-foreground">
                Il se trouve dans la console Firebase, rubrique Authentication. Plus simple : la personne se connecte
                elle-même, puis le propriétaire accepte sa demande.
              </p>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="worker-name">Nom complet</Label>
            <Input id="worker-name" maxLength={100} autoComplete="off" placeholder="Mohamed Karim" value={fullName} aria-invalid={tried && !fullName.trim()} onChange={(event) => setFullName(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="worker-email">Adresse e-mail</Label>
            <Input id="worker-email" type="email" autoComplete="off" value={email} aria-invalid={tried && creating && !email.trim()} onChange={(event) => setEmail(event.target.value)} />
            {worker?.email && (
              <Button type="button" variant="link" className="h-auto px-0" onClick={() => void resetPassword()}>
                <Mail aria-hidden="true" />Envoyer un e-mail pour changer le mot de passe
              </Button>
            )}
          </div>
          {creating && (
            <div className="space-y-1.5">
              <Label htmlFor="worker-password">Mot de passe</Label>
              <div className="flex gap-2">
                <Input id="worker-password" autoComplete="new-password" value={password} aria-invalid={tried && password.trim().length < 6} onChange={(event) => setPassword(event.target.value)} />
                <Button type="button" variant="outline" className="h-11" onClick={() => setPassword(generateTemporaryPassword())}>
                  <KeyRound aria-hidden="true" />Proposer
                </Button>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="worker-category" className="text-xs text-muted-foreground">Métier</Label>
              <NativeSelect id="worker-category" value={category} onChange={(event) => setCategory(event.target.value)}>
                {Object.values(WorkerCategory).map((name) => <option key={name} value={name}>{name}</option>)}
              </NativeSelect>
            </div>
            <NumberField label="Salaire par jour" unit="DT" value={wageText} invalid={tried && wage === null} onChange={setWageText} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="worker-start">Date d'entrée</Label>
            <Input id="worker-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </div>
          {!worker && (
            <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info-ink">
              {isOwner ? 'Le compte reçoit le rôle qui va avec le métier.' : 'Seul le propriétaire donne un rôle : la personne attendra son accord.'}
            </p>
          )}
        </>
      )}
    </FormDialog>
  );
}

/** The password is shown once: it cannot be read again later. */
export function AccountCreated({ account, onClose }: { account: NewAccount; onClose: () => void }) {
  const [open, setOpen] = useState(true);
  const copy = () => navigator.clipboard.writeText(`${account.email}\n${account.password}`)
    .then(() => toast.success('Copié'), () => toast.error('Copie impossible', 'Notez le mot de passe à la main.'));
  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={(shown) => { if (!shown) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Compte créé pour {account.name}</DialogTitle>
          <DialogDescription>Donnez-lui ces informations maintenant : le mot de passe ne sera plus affiché.</DialogDescription>
        </DialogHeader>
        <dl className="space-y-3 rounded-2xl bg-muted/60 p-4">
          <div><dt className="text-xs text-muted-foreground">Adresse e-mail</dt><dd className="break-all text-base font-semibold">{account.email}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Mot de passe</dt><dd className="break-all font-mono text-base font-semibold">{account.password}</dd></div>
        </dl>
        <DialogFooter>
          <Button variant="outline" onClick={() => void copy()}><Copy aria-hidden="true" />Copier</Button>
          <Button onClick={() => setOpen(false)}>C'est noté</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
