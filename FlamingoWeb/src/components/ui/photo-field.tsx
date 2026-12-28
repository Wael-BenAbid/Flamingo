import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { shrinkPhoto } from '@/lib/photos';
import { PictureError } from '@/lib/picture';
import { Button } from './button';

/** Choose, replace or take away a photo. It is only sent when the form is saved. */
export function PhotoField({ value, onChange }: { value: string | null; onChange: (photo: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const read = async (file?: File) => {
    if (!file) return;
    setReading(true);
    setProblem(null);
    try {
      onChange(await shrinkPhoto(file));
    } catch (error) {
      setProblem(error instanceof PictureError ? error.message : "La photo n'a pas pu être préparée.");
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">Photo (facultatif)</p>
      <div className="flex items-center gap-4">
        <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary-soft text-primary-ink">
          {reading ? <Loader2 className="h-6 w-6 animate-spin" aria-label="Préparation de la photo" />
            : value ? <img src={value} alt="Photo choisie" className="h-full w-full object-cover" />
            : <ImagePlus className="h-7 w-7" aria-hidden="true" />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={reading} onClick={() => input.current?.click()}>{value ? 'Changer la photo' : 'Choisir une photo'}</Button>
          {value && <Button type="button" variant="ghost" size="icon" aria-label="Retirer la photo" title="Retirer" onClick={() => onChange(null)}><Trash2 aria-hidden="true" /></Button>}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          aria-label="Fichier de la photo"
          className="hidden"
          onChange={(event) => {
            void read(event.target.files?.[0]);
            // Choosing the same file again must work.
            event.target.value = '';
          }}
        />
      </div>
      <p role="alert" className="text-sm font-medium text-error-ink empty:hidden">{problem}</p>
    </div>
  );
}
