import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { Segmented } from '@/components/ui/page';
import { parseAmount } from '@/lib/amount';
import { dtText } from '@/lib/money';

export type MoneyKind = 'advance' | 'penalty' | 'payment';

const TEXTS: Record<MoneyKind, { title: string; reason: string; example: string; save: string }> = {
  advance: { title: 'Donner une avance', reason: 'Raison', example: 'Transport, avance demandée…', save: "Enregistrer l'avance" },
  penalty: { title: 'Noter une pénalité', reason: 'Motif', example: 'Retard, casse…', save: 'Enregistrer la pénalité' },
  payment: { title: 'Payer le salaire', reason: 'Payé en', example: '', save: 'Enregistrer le paiement' },
};

const METHODS = [
  { value: 'cash', label: 'Espèces' },
  { value: 'transfer', label: 'Virement' },
  { value: 'check', label: 'Chèque' },
] as const;

/** An advance, a penalty or a salary payment, for the month shown. */
export function MoneyDialog({ kind, name, month, remaining, onSave, onClose }: {
  kind: MoneyKind;
  name: string;
  month: string;
  /** What is left to pay for the month; null when unknown. */
  remaining: number | null;
  onSave: (amount: number, reason: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [amountText, setAmountText] = useState('');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]['value']>('cash');
  const texts = TEXTS[kind];
  const amount = parseAmount(amountText);

  return (
    <FormDialog
      title={texts.title}
      description={`${name}, ${month}`}
      problem={amount ? null : 'Entrez un montant plus grand que 0.'}
      saveLabel={texts.save}
      onSave={() => onSave(amount ?? 0, kind === 'payment' ? method : reason.trim() || 'Non spécifié')}
      onClose={onClose}
    >
      {(tried) => (
        <>
          <div className="space-y-2">
            <NumberField label="Montant" unit="DT" value={amountText} invalid={tried && !amount} onChange={setAmountText} />
            {kind === 'payment' && remaining !== null && remaining > 0 && (
              <Button type="button" variant="tertiary" className="w-full" onClick={() => setAmountText(String(remaining).replace('.', ','))}>
                Tout ce qui reste : {dtText(remaining)}
              </Button>
            )}
          </div>
          {kind === 'payment' ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{texts.reason}</p>
              <Segmented label="Moyen de paiement" value={method} onChange={setMethod} options={[...METHODS]} className="flex w-full" />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="money-reason">{texts.reason}</Label>
              <Input id="money-reason" maxLength={200} placeholder={texts.example} value={reason} onChange={(event) => setReason(event.target.value)} />
            </div>
          )}
        </>
      )}
    </FormDialog>
  );
}
