import { useState } from 'react';
import { toast } from '@/components/ui/feedback';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { parseAmount } from '@/lib/amount';

/** Adds a charge to the day, or changes one. */
export function ChargeDialog({ charge, day, onSave, onClose }: {
  charge: { objet: string; montant: number } | null;
  /** "27 décembre" */
  day: string;
  onSave: (objet: string, montant: number) => Promise<unknown>;
  onClose: () => void;
}) {
  const [objet, setObjet] = useState(charge?.objet ?? '');
  const [amount, setAmount] = useState(charge ? String(charge.montant).replace('.', ',') : '');
  const montant = parseAmount(amount);
  const problem = !objet.trim() ? 'Dites à quoi correspond la charge.' : !montant ? 'Entrez un montant plus grand que 0.' : null;

  const save = async () => {
    await onSave(objet.trim(), montant ?? 0);
    toast.success(charge ? 'Charge modifiée' : 'Charge ajoutée', objet.trim());
  };

  return (
    <FormDialog
      title={charge ? 'Modifier la charge' : 'Nouvelle charge'}
      description={`Elle est retirée du bénéfice du ${day}.`}
      problem={problem}
      saveLabel={charge ? 'Enregistrer' : 'Ajouter'}
      onSave={save}
      onClose={onClose}
    >
      {(tried) => (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="charge-objet">Objet</Label>
            <Input
              id="charge-objet"
              maxLength={200}
              placeholder="Supermarché, carburant, fournisseur…"
              value={objet}
              aria-invalid={tried && !objet.trim()}
              onChange={(event) => setObjet(event.target.value)}
            />
          </div>
          <NumberField label="Montant" unit="DT" value={amount} invalid={tried && !montant} onChange={setAmount} />
        </>
      )}
    </FormDialog>
  );
}
