import { useId, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { matchPlaces, type Place } from '@shared/destinations'
import { cn } from '../lib/cn'
import { PinIcon } from './layout/icons'

// Suggestions under a destination field while typing: "T" offers Thailand, Tenerife, Tokyo… (from the usability test
// on 6 Dec, where a tester expected the field to help). Built as an ARIA combobox: the field keeps the focus, the arrow
// keys move through the list, Enter picks, Escape closes, and a screen reader hears the highlighted place.
// About the height of six places, the most the list shows
const LIST_HEIGHT = 280

// Returns the props for the <input> and the list, which is placed in the field's box (that box needs `relative`).
export function usePlaceSuggestions({ value, onChange, skip }: {
  value: string
  onChange: (value: string) => void
  // Places already suggested in the trip, which are not offered again
  skip?: string[]
}) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  // The list opens upwards when the field is near the bottom of the window (the Plan tab with many places, or a
  // phone with the keyboard open) and there is more room above it
  const [above, setAbove] = useState(false)
  const places = matchPlaces(value, 6, skip)
  const shown = open && places.length > 0

  function pick(place: Place) {
    onChange(place.name)
    setOpen(false)
    setActive(-1)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!places.length) return
      e.preventDefault()
      setOpen(true)
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive(i => (!shown ? (step === 1 ? 0 : places.length - 1) : (i + step + places.length) % places.length))
    } else if (e.key === 'Enter' && shown && active >= 0) {
      // Picks the place instead of sending the form
      e.preventDefault()
      pick(places[active])
    } else if (e.key === 'Escape' && shown) {
      e.preventDefault()
      setOpen(false)
      setActive(-1)
    }
  }

  const inputProps = {
    value,
    role: 'combobox' as const,
    'aria-autocomplete': 'list' as const,
    'aria-expanded': shown,
    'aria-controls': shown ? listId : undefined,
    'aria-activedescendant': shown && active >= 0 ? `${listId}-${active}` : undefined,
    autoComplete: 'off',
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.value)
      const box = e.target.getBoundingClientRect()
      const below = window.innerHeight - box.bottom
      setAbove(below < LIST_HEIGHT && box.top > below)
      setOpen(true)
      setActive(-1)
    },
    onKeyDown,
    onBlur: () => { setOpen(false); setActive(-1) },
  }

  const list = shown && (
    <ul
      id={listId}
      role="listbox"
      aria-label="Matching places"
      className={cn(
        'absolute inset-x-0 z-20 flex flex-col overflow-hidden rounded-md border border-line bg-white py-1 shadow-float',
        above ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
      )}
    >
      {places.map((p, i) => (
        <li
          key={`${p.name}|${p.country ?? ''}`}
          id={`${listId}-${i}`}
          role="option"
          aria-selected={i === active}
          aria-label={p.country ? `${p.name}, ${p.country}` : p.name}
          // Keeps the focus in the field, so the click does not close the list before it lands
          onMouseDown={e => e.preventDefault()}
          onClick={() => pick(p)}
          onMouseEnter={() => setActive(i)}
          className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 px-3.5 text-base', i === active && 'bg-canvas')}
        >
          <span aria-hidden="true" className="flex text-faint"><PinIcon /></span>
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate font-semibold">{p.name}</span>
            {p.country && <span className="truncate text-sm text-muted">{p.country}</span>}
          </span>
        </li>
      ))}
    </ul>
  )

  return { inputProps, list }
}
