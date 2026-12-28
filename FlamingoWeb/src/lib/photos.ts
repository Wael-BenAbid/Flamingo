import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { useSyncExternalStore } from 'react';
import { db } from './firebase';

/**
 * Photos of the menu and of the stock, collection `photos`: small squares kept apart from the
 * items, so older apps still read a light menu. The phones show the same ones.
 */
const SIDE = 320;
const MAX_LENGTH = 90_000;

export type PhotoKind = 'menu' | 'stock';
export const photoId = (kind: PhotoKind, id: string) => `${kind}_${id}`;

export class PhotoError extends Error {}

/** The middle of the picture, as a small JPEG. Drawing it again also drops the place where it was taken. */
export async function shrinkPhoto(file: Blob): Promise<string> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file);
  } catch {
    throw new PhotoError('Cette image ne peut pas être lue. Choisissez une photo JPEG ou PNG.');
  }
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const context = canvas.getContext('2d');
  if (!context) throw new PhotoError("Ce navigateur ne peut pas préparer l'image.");
  // A transparent logo would turn black in a JPEG.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, SIDE, SIDE);
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
  picture.close();
  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= MAX_LENGTH) return data;
  }
  throw new PhotoError('Cette image est trop lourde. Choisissez-en une autre.');
}

/** null takes the photo away. */
export const savePhoto = (kind: PhotoKind, id: string, data: string | null) => {
  const place = doc(db, 'photos', photoId(kind, id));
  return data ? setDoc(place, { data, updatedAt: serverTimestamp() }) : deleteDoc(place);
};

let photos: ReadonlyMap<string, string> = new Map();
let stop: (() => void) | null = null;
const readers = new Set<() => void>();
const change = (next: ReadonlyMap<string, string>) => {
  photos = next;
  readers.forEach((reader) => reader());
};

// Read once and kept while the site is open: going from page to page must not load them again.
function follow(reader: () => void) {
  readers.add(reader);
  stop ??= onSnapshot(
    collection(db, 'photos'),
    (snapshot) => {
      const next = new Map(photos);
      for (const { type, doc: photo } of snapshot.docChanges()) {
        if (type === 'removed') next.delete(photo.id);
        else next.set(photo.id, String(photo.data().data ?? ''));
      }
      change(next);
    },
    () => {
      // Signed out, or refused: the next page that needs them asks again. Without photos the icons stay.
      stop = null;
      change(new Map());
    },
  );
  return () => { readers.delete(reader); };
}

export function usePhotos() {
  const all = useSyncExternalStore(follow, () => photos);
  return (kind: PhotoKind, id: string) => all.get(photoId(kind, id)) || undefined;
}
