import { describe, expect, it } from 'vitest';
import { complete, dialable, mapLink, splitStep, webLink } from './content';

describe('page for clients', () => {
  it('calls the number however it is written', () => {
    for (const phone of ['50 180 150', '+216 50-180-150', '00216 50180150', '21650180150']) expect(dialable(phone)).toBe('+21650180150');
    expect(dialable('+33 6 12 34 56 78')).toBe('+33612345678');
    expect(dialable('bientôt')).toBe('');
  });

  it('only links to web addresses', () => {
    expect(webLink(' https://www.facebook.com/x ')).toBe('https://www.facebook.com/x');
    expect(webLink('javascript:alert(1)')).toBe('');
    expect(webLink('http://x.tn')).toBe('');
    expect(mapLink({ mapUrl: 'javascript:alert(1)', address: 'Ghar El Melh' })).toContain('https://www.google.com/maps/search/');
  });

  it('reads a step, and never invents what is missing', () => {
    expect(splitStep('Vous traversez : en bateau')).toEqual({ title: 'Vous traversez', text: 'en bateau' });
    expect(splitStep('Bon appétit')).toEqual({ title: 'Bon appétit', text: '' });
    expect(complete({ published: true })).toMatchObject({ phone: '', included: [], packages: [] });
  });
});
