import { useState } from 'react';
import { Counter } from '@/components/ui/counter';
import { PlacePicker } from '@/components/reservations/ReservationPieces';
import { toast } from '@/components/ui/feedback';
import { FormDialog } from '@/components/ui/form-dialog';
import { Label } from '@/components/ui/label';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { useToday } from '@/hooks/useToday';
import { logAudit } from '@/lib/auditLogger';
import { dtText } from '@/lib/money';
import {
  areaOf, cleanPhone, clientName, entryPrice, isPhone, placeHolders, placeNumbers,
  type Area, type Reservation,
} from '@/lib/reservations';

/** A new reservation, or changes to one. */
export function ReservationDialog({ reservation, day, reservations, areas, onClose }: {
  reservation: Reservation | null;
  /** Day on the screen: the one offered for a new reservation. */
  day: string;
  reservations: Reservation[];
  areas: Area[];
  onClose: () => void;
}) {
  const { user, role } = useAuth();
  const { create, update } = useFirestore();
  const today = useToday();
  const [firstName, setFirstName] = useState(reservation?.firstName ?? '');
  const [lastName, setLastName] = useState(reservation?.lastName ?? '');
  const [phone, setPhone] = useState(reservation?.phone ?? '');
  const [adults, setAdults] = useState(reservation?.adults ?? 2);
  const [children, setChildren] = useState(reservation?.children ?? 0);
  const [date, setDate] = useState(reservation?.date ?? (day < today ? today : day));
  const [time, setTime] = useState(reservation?.time ?? '09:30');
  const [picked, setType] = useState(reservation?.positionType);
  const [number, setNumber] = useState(reservation?.positionNumber?.trim() ?? '');
  const [notes, setNotes] = useState(reservation?.notes ?? '');

  // The areas may arrive after the window has opened.
  const type = picked ?? areas[0]?.type ?? '';
  const area = areaOf(areas, type);
  const holdersOf = (name: string) => placeHolders(reservations, { date, type: name, except: reservation?.id });
  const holders = holdersOf(type);
  const numbers = placeNumbers(area);
  const full = numbers.every((place) => holders.has(place));
  // The number is given up when the day or the area changes, or when somebody else takes it meanwhile.
  const place = numbers.includes(number) && !holders.has(number) ? number : '';
  const party = { adults, children, positionType: area?.type ?? '' };
  const price = entryPrice(party, areas);

  const wrong = {
    firstName: !firstName.trim(),
    lastName: !lastName.trim(),
    phone: !isPhone(phone),
    date: !date || (date < today && date !== reservation?.date),
    place: !!area && !full && !place,
  };
  const problem = wrong.firstName ? 'Entrez le prénom.'
    : wrong.lastName ? 'Entrez le nom.'
    : wrong.phone ? 'Entrez un numéro de téléphone valide.'
    : wrong.date ? (date ? 'Cette date est déjà passée.' : 'Choisissez la date.')
    : areas.length === 0 ? "Aucun espace n'est réglé. Ajoutez-en un dans Paramètres."
    : !area ? "Choisissez l'espace."
    : wrong.place ? 'Choisissez une place.'
    : null;

  const save = async () => {
    const values = {
      firstName: firstName.trim(), lastName: lastName.trim(), phone: cleanPhone(phone),
      ...party, date, time, positionNumber: place, status: reservation?.status ?? 'pending', notes: notes.trim(),
    };
    const name = clientName(values);
    let id = reservation?.id;
    if (reservation) {
      // A price written on an older record would no longer be the one of this party.
      const repriced = !!reservation.totalPrice
        && (adults !== reservation.adults || children !== reservation.children || values.positionType !== reservation.positionType);
      await update<Reservation>('reservations', reservation.id, { ...values, ...(repriced ? { totalPrice: price ?? 0 } : {}) });
    } else {
      id = await create('reservations', values);
    }
    void logAudit(user, role, reservation ? 'update-reservation' : 'create-reservation', {
      collection: 'reservations', documentId: id, details: { name, date, adults, children },
    });
    toast.success(reservation ? 'Réservation modifiée' : 'Réservation ajoutée', name);
  };

  return (
    <FormDialog
      title={reservation ? 'Modifier la réservation' : 'Nouvelle réservation'}
      problem={problem}
      saveLabel={reservation ? 'Enregistrer' : 'Réserver'}
      className="sm:max-w-xl"
      onSave={save}
      onClose={onClose}
    >
      {(tried) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Prénom" maxLength={50} value={firstName} invalid={tried && wrong.firstName} onChange={(event) => setFirstName(event.target.value)} />
            <TextField label="Nom" maxLength={50} value={lastName} invalid={tried && wrong.lastName} onChange={(event) => setLastName(event.target.value)} />
            <TextField label="Téléphone" type="tel" maxLength={20} placeholder="22 345 678" className="max-sm:col-span-2 sm:col-span-2" value={phone} invalid={tried && wrong.phone} onChange={(event) => setPhone(event.target.value)} />
            <TextField label="Date" type="date" min={reservation && reservation.date < today ? undefined : today} value={date} invalid={tried && wrong.date} onChange={(event) => setDate(event.target.value)} />
            <TextField label="Heure" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
            <div className="space-y-1.5"><p className="text-sm font-medium">Adultes</p><Counter label="adultes" min={1} value={adults} onChange={setAdults} /></div>
            <div className="space-y-1.5"><p className="text-sm font-medium">Enfants</p><Counter label="enfants" value={children} onChange={setChildren} /></div>
          </div>

          <PlacePicker areas={areas} type={area?.type ?? ''} number={place} holdersOf={holdersOf} invalid={tried && wrong.place} onType={setType} onNumber={setNumber} />
          {area && numbers.length > 0 && full && (
            <p className="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-ink">
              Tout est pris ce jour-là. La réservation est gardée sans place, en liste d'attente.
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reservation-notes">Notes</Label>
            <Textarea id="reservation-notes" rows={2} maxLength={500} placeholder="Anniversaire, chaise bébé…" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>

          {price !== null && (
            <p className="flex items-baseline justify-between gap-4 rounded-2xl bg-primary-soft px-4 py-3 text-primary-ink">
              <span className="text-sm font-semibold">Prix de l'entrée</span>
              <span className="font-heading text-2xl font-bold tabular-nums">{dtText(price)}</span>
            </p>
          )}
        </>
      )}
    </FormDialog>
  );
}
