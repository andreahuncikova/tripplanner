// Suggestions for the destination fields (New trip and "Suggest another place" in the Plan tab): typing "T" offers
// Thailand, Tenerife, Tokyo… The list is in the app itself, so it works offline and needs no map service or key.
// It is only a help: any other place can still be typed in.

export interface Place {
  name: string
  // For cities and islands, the country they are in, shown in grey next to the name
  country?: string
}

// Common trips for young people from Denmark (countries, cities, islands), roughly the most popular first,
// so "T" shows Thailand before Togo
const POPULAR: Place[] = [
  { name: 'Spain' }, { name: 'Italy' }, { name: 'Greece' }, { name: 'Thailand' }, { name: 'Portugal' }, { name: 'France' },
  { name: 'Croatia' }, { name: 'Bali', country: 'Indonesia' }, { name: 'Barcelona', country: 'Spain' }, { name: 'London', country: 'United Kingdom' },
  { name: 'Paris', country: 'France' }, { name: 'Rome', country: 'Italy' }, { name: 'Lisbon', country: 'Portugal' },
  { name: 'Berlin', country: 'Germany' }, { name: 'Amsterdam', country: 'Netherlands' }, { name: 'Prague', country: 'Czechia' },
  { name: 'Budapest', country: 'Hungary' }, { name: 'Vienna', country: 'Austria' }, { name: 'Copenhagen', country: 'Denmark' },
  { name: 'Stockholm', country: 'Sweden' }, { name: 'Oslo', country: 'Norway' }, { name: 'Iceland' }, { name: 'Tenerife', country: 'Spain' },
  { name: 'Gran Canaria', country: 'Spain' }, { name: 'Mallorca', country: 'Spain' }, { name: 'Ibiza', country: 'Spain' },
  { name: 'Madrid', country: 'Spain' }, { name: 'Malaga', country: 'Spain' }, { name: 'Seville', country: 'Spain' }, { name: 'Valencia', country: 'Spain' },
  { name: 'Porto', country: 'Portugal' }, { name: 'Madeira', country: 'Portugal' }, { name: 'Algarve', country: 'Portugal' },
  { name: 'Milan', country: 'Italy' }, { name: 'Venice', country: 'Italy' }, { name: 'Florence', country: 'Italy' }, { name: 'Naples', country: 'Italy' },
  { name: 'Tuscany', country: 'Italy' }, { name: 'Sicily', country: 'Italy' }, { name: 'Sardinia', country: 'Italy' }, { name: 'Lake Garda', country: 'Italy' },
  { name: 'Amalfi Coast', country: 'Italy' }, { name: 'Athens', country: 'Greece' }, { name: 'Crete', country: 'Greece' },
  { name: 'Santorini', country: 'Greece' }, { name: 'Mykonos', country: 'Greece' }, { name: 'Rhodes', country: 'Greece' }, { name: 'Corfu', country: 'Greece' },
  { name: 'Nice', country: 'France' }, { name: 'Provence', country: 'France' }, { name: 'Split', country: 'Croatia' },
  { name: 'Dubrovnik', country: 'Croatia' }, { name: 'Hvar', country: 'Croatia' }, { name: 'Zagreb', country: 'Croatia' },
  { name: 'Turkey' }, { name: 'Istanbul', country: 'Turkey' }, { name: 'Antalya', country: 'Turkey' }, { name: 'Cyprus' }, { name: 'Malta' },
  { name: 'Montenegro' }, { name: 'Albania' }, { name: 'Bulgaria' }, { name: 'Morocco' }, { name: 'Marrakech', country: 'Morocco' },
  { name: 'Egypt' }, { name: 'Dubai', country: 'United Arab Emirates' }, { name: 'Bangkok', country: 'Thailand' },
  { name: 'Phuket', country: 'Thailand' }, { name: 'Koh Samui', country: 'Thailand' }, { name: 'Koh Phangan', country: 'Thailand' },
  { name: 'Chiang Mai', country: 'Thailand' }, { name: 'Krabi', country: 'Thailand' }, { name: 'Vietnam' }, { name: 'Hanoi', country: 'Vietnam' },
  { name: 'Ho Chi Minh City', country: 'Vietnam' }, { name: 'Indonesia' }, { name: 'Japan' }, { name: 'Tokyo', country: 'Japan' },
  { name: 'Kyoto', country: 'Japan' }, { name: 'Osaka', country: 'Japan' }, { name: 'South Korea' }, { name: 'Seoul', country: 'South Korea' },
  { name: 'Singapore' }, { name: 'Malaysia' }, { name: 'Philippines' }, { name: 'Sri Lanka' }, { name: 'India' }, { name: 'Maldives' },
  { name: 'United States' }, { name: 'New York', country: 'United States' }, { name: 'Los Angeles', country: 'United States' },
  { name: 'San Francisco', country: 'United States' }, { name: 'Miami', country: 'United States' }, { name: 'Las Vegas', country: 'United States' },
  { name: 'Hawaii', country: 'United States' }, { name: 'Canada' }, { name: 'Mexico' }, { name: 'Cancun', country: 'Mexico' },
  { name: 'Costa Rica' }, { name: 'Cuba' }, { name: 'Brazil' }, { name: 'Rio de Janeiro', country: 'Brazil' }, { name: 'Peru' },
  { name: 'Argentina' }, { name: 'Australia' }, { name: 'Sydney', country: 'Australia' }, { name: 'Melbourne', country: 'Australia' },
  { name: 'New Zealand' }, { name: 'South Africa' }, { name: 'Cape Town', country: 'South Africa' }, { name: 'Kenya' }, { name: 'Tanzania' },
  { name: 'Zanzibar', country: 'Tanzania' }, { name: 'Norway' }, { name: 'Sweden' }, { name: 'Finland' }, { name: 'Lapland', country: 'Finland' },
  { name: 'Helsinki', country: 'Finland' }, { name: 'Tallinn', country: 'Estonia' }, { name: 'Riga', country: 'Latvia' }, { name: 'Vilnius', country: 'Lithuania' },
  { name: 'Krakow', country: 'Poland' }, { name: 'Warsaw', country: 'Poland' }, { name: 'Gdansk', country: 'Poland' }, { name: 'Bratislava', country: 'Slovakia' },
  { name: 'High Tatras', country: 'Slovakia' }, { name: 'Ljubljana', country: 'Slovenia' }, { name: 'Lake Bled', country: 'Slovenia' },
  { name: 'Munich', country: 'Germany' }, { name: 'Hamburg', country: 'Germany' }, { name: 'Brussels', country: 'Belgium' },
  { name: 'Edinburgh', country: 'United Kingdom' }, { name: 'Dublin', country: 'Ireland' }, { name: 'Faroe Islands', country: 'Denmark' },
  { name: 'Aarhus', country: 'Denmark' }, { name: 'Bornholm', country: 'Denmark' }, { name: 'Skagen', country: 'Denmark' },
  { name: 'Alps' }, { name: 'Switzerland' }, { name: 'Zurich', country: 'Switzerland' }, { name: 'Austria' }, { name: 'Germany' },
]

// Every country, so any country can be found; the ones already above are skipped below
const COUNTRIES = [
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda', 'Argentina', 'Armenia', 'Australia', 'Austria',
  'Azerbaijan', 'Bahamas', 'Bahrain', 'Bangladesh', 'Barbados', 'Belarus', 'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia',
  'Bosnia and Herzegovina', 'Botswana', 'Brazil', 'Brunei', 'Bulgaria', 'Burkina Faso', 'Burundi', 'Cambodia', 'Cameroon', 'Canada',
  'Cape Verde', 'Central African Republic', 'Chad', 'Chile', 'China', 'Colombia', 'Comoros', 'Congo', 'Costa Rica', 'Croatia', 'Cuba',
  'Cyprus', 'Czechia', 'Denmark', 'Djibouti', 'Dominica', 'Dominican Republic', 'DR Congo', 'Ecuador', 'Egypt', 'El Salvador',
  'Equatorial Guinea', 'Eritrea', 'Estonia', 'Eswatini', 'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon', 'Gambia', 'Georgia', 'Germany',
  'Ghana', 'Greece', 'Greenland', 'Grenada', 'Guatemala', 'Guinea', 'Guinea-Bissau', 'Guyana', 'Haiti', 'Honduras', 'Hong Kong', 'Hungary',
  'Iceland', 'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Ivory Coast', 'Jamaica', 'Japan', 'Jordan', 'Kazakhstan',
  'Kenya', 'Kiribati', 'Kosovo', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia', 'Libya', 'Liechtenstein',
  'Lithuania', 'Luxembourg', 'Madagascar', 'Malawi', 'Malaysia', 'Maldives', 'Mali', 'Malta', 'Marshall Islands', 'Mauritania',
  'Mauritius', 'Mexico', 'Micronesia', 'Moldova', 'Monaco', 'Mongolia', 'Montenegro', 'Morocco', 'Mozambique', 'Myanmar', 'Namibia',
  'Nauru', 'Nepal', 'Netherlands', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'North Korea', 'North Macedonia', 'Norway', 'Oman',
  'Pakistan', 'Palau', 'Palestine', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Poland', 'Portugal', 'Puerto Rico',
  'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis', 'Saint Lucia', 'Saint Vincent and the Grenadines', 'Samoa',
  'San Marino', 'São Tomé and Príncipe', 'Saudi Arabia', 'Senegal', 'Serbia', 'Seychelles', 'Sierra Leone', 'Singapore', 'Slovakia',
  'Slovenia', 'Solomon Islands', 'Somalia', 'South Africa', 'South Korea', 'South Sudan', 'Spain', 'Sri Lanka', 'Sudan', 'Suriname',
  'Sweden', 'Switzerland', 'Syria', 'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Tonga', 'Trinidad and Tobago',
  'Tunisia', 'Turkey', 'Turkmenistan', 'Tuvalu', 'Uganda', 'Ukraine', 'United Arab Emirates', 'United Kingdom', 'United States',
  'Uruguay', 'Uzbekistan', 'Vanuatu', 'Vatican City', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe',
]

const key = (p: Place) => `${p.name}|${p.country ?? ''}`
const popularKeys = new Set(POPULAR.map(key))
export const PLACES: Place[] = [...POPULAR, ...COUNTRIES.map(name => ({ name })).filter(p => !popularKeys.has(key(p)))]

// "São Tomé" and "sao tome" are the same when searching: lower case, without accents
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

// The places whose name starts with what was typed come first ("t" → Thailand), then the ones where a later word
// does ("york" → New York). Within each group the list order stays, so popular places come first.
// Places in `skip` (already suggested in the trip) and a place typed out in full are left out.
export function matchPlaces(typed: string, limit = 6, skip: string[] = []): Place[] {
  const q = fold(typed)
  if (!q) return []
  const skipped = new Set(skip.map(fold))
  const starts: Place[] = []
  const words: Place[] = []
  for (const p of PLACES) {
    const name = fold(p.name)
    if (skipped.has(name)) continue
    if (name.startsWith(q)) starts.push(p)
    else if (name.split(/[\s-]+/).some(w => w.startsWith(q))) words.push(p)
  }
  const found = [...starts, ...words].slice(0, limit)
  // Nothing to suggest when the only match is exactly what is already in the field
  return found.length === 1 && fold(found[0].name) === q ? [] : found
}
