import { useState, type FormEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog';
import { notSaved } from './feedback';

/** A refusal the person can correct: its message shows in the form. */
export class FormError extends Error {}

/**
 * A form in a window that stays mounted until its exit movement is over.
 * The title and the buttons stay in sight, however long the form is.
 */
export function FormDialog({ title, description, problem, saveLabel, className, onSave, onClose, children }: {
  title: string;
  description?: ReactNode;
  /** What prevents saving, shown once the person has tried. */
  problem: string | null;
  saveLabel: string;
  className?: string;
  onSave: () => Promise<unknown>;
  onClose: () => void;
  children: (tried: boolean) => ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const message = failure || (tried && problem);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    setFailure(null);
    if (problem) return;
    setSaving(true);
    try {
      await onSave();
      setOpen(false);
    } catch (error) {
      if (error instanceof FormError) setFailure(error.message);
      else notSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={(shown) => { if (!shown) onClose(); }}>
      <DialogContent className={cn('flex flex-col gap-0 overflow-hidden p-0 sm:max-w-md', className)}>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <DialogHeader className="gap-1 px-6 pb-4 pr-12 pt-6">
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="grid min-h-0 flex-1 auto-rows-max gap-5 overflow-y-auto overscroll-contain px-6 pb-6 pt-1">{children(tried)}</div>
          <DialogFooter className="mx-0 mb-0 mt-0">
            {message && <p role="alert" className="text-sm font-medium text-error-ink sm:mr-auto sm:self-center">{message}</p>}
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Enregistrement…' : saveLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
