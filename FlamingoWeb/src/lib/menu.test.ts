import { describe, expect, it } from 'vitest';
import { availability, categoryResolver, isAvailable, sortCategories, type MenuCategory, type RawMenuItem } from './menu';

const categories: MenuCategory[] = [
  { id: 'c-entrees', name: 'Entrées', display_order: 2 },
  { id: 'boissons-fraiches', name: 'Boissons', display_order: 1 },
];
const item = (fields: Partial<RawMenuItem>): RawMenuItem => ({ id: 'x', name: 'Article', price: 1, ...fields });

describe('menu', () => {
  it('finds the category by id, name, or name without accents', () => {
    const categoryOf = categoryResolver(categories);
    expect(categoryOf(item({ category_id: 'c-entrees' }))).toBe('c-entrees');
    expect(categoryOf(item({ categoryId: 'c-entrees' }))).toBe('c-entrees');
    expect(categoryOf(item({ category: 'boissons' }))).toBe('boissons-fraiches');
    expect(categoryOf(item({ category: 'ENTREES' }))).toBe('c-entrees');
    expect(categoryOf(item({ category: 'Boissons fraîches' }))).toBe('boissons-fraiches');
    expect(categoryOf(item({ category: 'Glaces' }))).toBeNull();
    expect(categoryOf(item({}))).toBeNull();
  });

  it('prefers an exact id to a name', () => {
    const categoryOf = categoryResolver([{ id: 'a', name: 'b' }, { id: 'b', name: 'a' }]);
    expect(categoryOf(item({ category_id: 'a' }))).toBe('a');
  });

  it('is unavailable as soon as one field says so, and writes them all back', () => {
    const old = item({ isAvailable: false, is_available: true });
    expect(isAvailable(item({}))).toBe(true);
    expect(isAvailable(old)).toBe(false);
    expect(isAvailable({ ...old, ...availability(true, old) })).toBe(true);
    expect(availability(true, item({}))).toEqual({ is_available: true, available: true });
  });

  it('sorts by the chosen order, then by name', () => {
    expect([...categories].sort(sortCategories).map((c) => c.id)).toEqual(['boissons-fraiches', 'c-entrees']);
  });
});
