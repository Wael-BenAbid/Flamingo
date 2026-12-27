/**
 * Menu documents come from the site, the phones and older imports, so the same
 * thing has several field names. Everything that reads the menu goes through here.
 */
export interface MenuCategory {
  id: string;
  name: string;
  display_order?: number;
  available?: boolean;
  /** Who prepares it. Nobody in particular: kitchen and bar both see it. */
  target_role?: 'cuisinier' | 'barman' | null;
}

export interface RawMenuItem {
  id: string;
  name: string;
  category_id?: string;
  categoryId?: string;
  category?: string;
  price: number;
  is_available?: boolean;
  isAvailable?: boolean;
  available?: boolean;
}

export const normalizeKey = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const sortCategories = (left: MenuCategory, right: MenuCategory) =>
  Math.max(0, Number(left.display_order) || 0) - Math.max(0, Number(right.display_order) || 0) ||
  left.name.localeCompare(right.name, 'fr');

export const isAvailable = (item: RawMenuItem) =>
  item.available !== false && item.is_available !== false && item.isAvailable !== false;

/** Every field that another version of Flamingo may read. */
export const availability = (on: boolean, item?: RawMenuItem) => ({
  is_available: on,
  available: on,
  ...(item?.isAvailable === undefined ? {} : { isAvailable: on }),
});

/** Finds the category of an item by id, then by name, then by a name without accents. */
export function categoryResolver(categories: MenuCategory[]) {
  const lookups = [
    { read: (value: string) => value, ids: new Map(categories.map((c) => [c.id, c.id])) },
    { read: (value: string) => value.toLowerCase(), ids: new Map(categories.map((c) => [c.name.trim().toLowerCase(), c.id])) },
    { read: normalizeKey, ids: new Map([...categories.map((c) => [normalizeKey(c.id), c.id] as const), ...categories.map((c) => [normalizeKey(c.name), c.id] as const)]) },
  ];
  return (item: RawMenuItem): string | null => {
    const candidates = [item.category_id, item.categoryId, item.category].map((value) => value?.trim()).filter((value): value is string => !!value);
    for (const { read, ids } of lookups) {
      for (const candidate of candidates) {
        const id = ids.get(read(candidate));
        if (id) return id;
      }
    }
    return null;
  };
}
