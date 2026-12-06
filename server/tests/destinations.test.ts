import { describe, expect, it } from 'vitest';
import { PLACES, matchPlaces } from '../../shared/destinations';

const names = (typed: string, skip?: string[]) => matchPlaces(typed, 6, skip).map(p => p.name);

describe('destination suggestions', () => {
  it('offers Thailand for "T", before less common countries', () => {
    const found = names('T');
    expect(found[0]).toBe('Thailand');
    expect(found).not.toContain('Togo');
  });

  it('ignores case and accents', () => {
    expect(names('barc')).toEqual(['Barcelona']);
    expect(names('sao tome')).toEqual(['São Tomé and Príncipe']);
  });

  it('also finds a later word of the name, after the names that start with it', () => {
    expect(names('york')).toEqual(['New York']);
    expect(names('can')).toEqual(['Canada', 'Cancun', 'Gran Canaria']);
  });

  it('leaves out places already suggested and a place typed out in full', () => {
    expect(names('bal', ['bali'])).not.toContain('Bali');
    expect(names('Lisbon')).toEqual([]);
    expect(names('  ')).toEqual([]);
  });

  it('shows at most six and lists every country once', () => {
    expect(names('s')).toHaveLength(6);
    const countries = PLACES.filter(p => !p.country).map(p => p.name);
    expect(new Set(countries).size).toBe(countries.length);
  });
});
