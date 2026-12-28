/**
 * The page clients see (/bienvenue). One document, `public_site/page`, written in
 * Paramètres > Page vitrine; its photos are in `public_photos`.
 */
/** `photo`: one of the photos of the page, when the owner chose one. */
export interface Package { name: string; adult: number; child: number; detail: string; photo?: string }
export interface PageContent {
  published: boolean;
  title: string;
  intro: string;
  phone: string;
  whatsapp: string;
  address: string;
  mapUrl: string;
  facebook: string;
  instagram: string;
  hours: string;
  booking: string;
  packages: Package[];
  childNote: string;
  steps: string[];
  included: string[];
  lunch: string[];
  extras: string[];
  photos: { id: string; caption: string }[];
}

/** Where the owner starts from. Prices come from « Positions et tarifs ». */
export const DRAFT: PageContent = {
  published: false,
  title: "Une journée sur l'eau, à Ghar El Melh",
  intro: "On laisse la voiture, on traverse en bateau, et la journée commence : paillote sur la mer ou cabane sur le sable, et du poisson au déjeuner.",
  phone: '50 180 150',
  whatsapp: '',
  address: 'Coucou Beach, Ghar El Melh, Bizerte',
  mapUrl: '',
  facebook: 'https://www.facebook.com/flamingocoucoubeach',
  instagram: '',
  hours: 'Tous les jours, de 9h à 19h',
  booking: 'Réservation obligatoire, par téléphone.',
  packages: [],
  childNote: 'Prix enfant de 5 à 12 ans. Gratuit avant 5 ans.',
  steps: [
    'Vous vous garez : le parking est surveillé.',
    'Vous traversez : le bateau vous amène à la plage.',
    'Vous vous installez : votre place est à vous pour la journée.',
    'Vous déjeunez : du poisson, face à la mer.',
  ],
  included: ['Parking surveillé', 'Aller et retour en bateau', 'Votre place pour la journée', 'Déjeuner complet'],
  lunch: ['Salade verte', 'Salade méchouia', 'Dorade et frites', 'Dessert', 'Eau minérale'],
  extras: ['Pâtes et ojja aux fruits de mer', 'Grillades de fruits de mer', 'Jus frais, café et thé', 'Terrain de volley', 'Douches et vestiaires'],
  photos: [],
};

/** "Vous traversez : le bateau…" */
export function splitStep(step: string) {
  const at = step.indexOf(':');
  return at > 0 ? { title: step.slice(0, at).trim(), text: step.slice(at + 1).trim() } : { title: step.trim(), text: '' };
}

/** Digits with the country, 216 when it is missing. '' when it is not a number. */
export function dialable(phone: string) {
  const digits = phone.replace(/[^\d+]/g, '').replace(/^00/, '+');
  if (/^\d{8}$/.test(digits)) return `+216${digits}`;
  return /^\+\d{8,15}$/.test(digits) ? digits : /^216\d{8}$/.test(digits) ? `+${digits}` : '';
}

/** Only web addresses: anything else must never become a link. */
export const webLink = (url: string) => (/^https:\/\/[^\s"'<>]+$/.test(url.trim()) ? url.trim() : '');

export const mapLink = ({ mapUrl, address }: Pick<PageContent, 'mapUrl' | 'address'>) =>
  webLink(mapUrl) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Flamingo Coucou Beach, ${address}`)}`;

type Value = { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; arrayValue?: { values?: Value[] }; mapValue?: { fields?: Record<string, Value> } };
function decode(value: Value): unknown {
  if (value.arrayValue) return (value.arrayValue.values ?? []).map(decode);
  if (value.mapValue) return decodeFields(value.mapValue.fields ?? {});
  if (value.integerValue !== undefined) return Number(value.integerValue);
  return value.stringValue ?? value.doubleValue ?? value.booleanValue ?? null;
}
const decodeFields = (fields: Record<string, Value>) => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));

const env = import.meta.env;
const HOST = env.DEV && env.VITE_USE_FIREBASE_EMULATORS === 'true' ? 'http://127.0.0.1:8181' : 'https://firestore.googleapis.com';
const ROOT = `${HOST}/v1/projects/${env.VITE_FIREBASE_PROJECT_ID}/databases/${encodeURIComponent(env.VITE_FIRESTORE_DATABASE_ID || '(default)')}/documents`;

/** Read without the Firebase library: a client's phone downloads a few kilobytes. null: not published. */
async function read(path: string): Promise<Record<string, unknown> | null> {
  const answer = await fetch(`${ROOT}/${path}?key=${env.VITE_FIREBASE_API_KEY}`);
  if (answer.status === 403 || answer.status === 404) return null;
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
  return decodeFields(((await answer.json()) as { fields?: Record<string, Value> }).fields ?? {});
}

/** Fields missing from an older version are empty, not invented. */
const EMPTY: PageContent = {
  ...DRAFT, title: 'Flamingo Coucou Beach', intro: '', phone: '', address: '', facebook: '', hours: '', booking: '', childNote: '',
  steps: [], included: [], lunch: [], extras: [],
};
export const complete = (data: Partial<PageContent>): PageContent => ({ ...EMPTY, ...data });

export const readPage = async () => {
  const data = await read('public_site/page');
  return data?.published === true ? complete(data as Partial<PageContent>) : null;
};
export const readPhoto = async (id: string) => {
  const data = (await read(`public_photos/${encodeURIComponent(id)}`))?.data;
  return typeof data === 'string' && data.startsWith('data:image/jpeg;base64,') ? data : null;
};
