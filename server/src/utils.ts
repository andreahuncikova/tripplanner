// One free date window, as stored in group.dateRanges
export interface DateRange {
  label: string;
  start: string;
  end: string;
  voterIds: string[];   // user ids of the members who voted for this window
  selected: boolean;
}

const EN_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// The time as "HH:MM", for chat messages
export function ts(): string {
  const d = new Date();
  return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
}

// The real last day of the month, so a time zone like UTC+2 cannot turn 30 June into 29 June
export function snapMonthEnd(dateStr: string): string {
  const d    = new Date(dateStr + 'T12:00:00');
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0); // day 0 of next month = last day of this month
  return `${last.getFullYear()}-${String(last.getMonth()+1).padStart(2,'0')}-${String(last.getDate()).padStart(2,'0')}`;
}

// A Date as "YYYY-MM-DD"
function toKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

// Days from a to b, both included
function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
}

// e.g. "3 – 12 April (10 days)"
function formatRange(start: Date, end: Date): string {
  const days    = daysBetween(start, end);
  const dayWord = days === 1 ? 'day' : 'days';
  const sm      = start.getMonth(), em = end.getMonth();
  const dateStr = sm === em
    ? `${start.getDate()} – ${end.getDate()} ${EN_MONTHS[sm]}`
    : `${start.getDate()} ${EN_MONTHS[sm]} – ${end.getDate()} ${EN_MONTHS[em]}`;
  return `${dateStr} (${days} ${dayWord})`;
}

// Builds the label for a confirmed trip
export function formatTripLabel(startKey: string, dur: number): string {
  const s = new Date(startKey + 'T12:00:00');
  const e = new Date(s);
  e.setDate(e.getDate() + dur - 1);
  return formatRange(s, e);
}

// Finds the windows of days when nobody in the group has marked that they cannot travel
export function computeDateRanges(
  memberIds: string[],                      // user ids of the trip's members
  unavailMap: Record<string, string[]>,
  windowStart?: string | null,
  windowEnd?: string | null,
  minDays = 1,                              // shorter windows are left out, e.g. the trip length the organiser chose
): DateRange[] {
  // Every day that at least one member cannot travel
  const blocked        = new Set<string>();
  const allUnavailKeys: string[] = [];
  memberIds.forEach(id => {
    (unavailMap[id] || []).forEach(d => {
      blocked.add(d);
      allUnavailKeys.push(d);
    });
  });

  let scanStart: Date, scanEnd: Date;

  if (windowStart && windowEnd) {
    // The months the organiser chose
    scanStart = new Date(windowStart + 'T12:00:00');
    const weDate = new Date(windowEnd + 'T12:00:00');
    scanEnd = new Date(weDate.getFullYear(), weDate.getMonth() + 1, 0);
    scanStart.setHours(0,0,0,0); scanEnd.setHours(0,0,0,0);
  } else {
    // No months chosen: the months where someone marked a day
    if (!allUnavailKeys.length) return [];
    const monthStrs = [...new Set(allUnavailKeys.map(d => d.substring(0, 7)))].sort();
    const [fy, fm]  = monthStrs[0].split('-').map(Number);
    const [ly, lm]  = monthStrs[monthStrs.length - 1].split('-').map(Number);
    scanStart = new Date(fy, fm - 1, 1);
    scanEnd   = new Date(ly, lm, 0);
  }

  const ranges: DateRange[] = [];
  const cur       = new Date(scanStart);
  let windowStart_: Date | null = null; // start of the current run of free days

  while (cur <= scanEnd) {
    const key = toKey(cur);
    if (blocked.has(key)) {
      // A blocked day ends the current run of free days
      if (windowStart_) {
        const prev = new Date(cur); prev.setDate(prev.getDate() - 1);
        ranges.push({
          label: formatRange(windowStart_, prev),
          start: toKey(windowStart_),
          end:   toKey(prev),
          voterIds: [],
          selected: false
        });
        windowStart_ = null;
      }
    } else {
      if (!windowStart_) windowStart_ = new Date(cur);
    }
    cur.setDate(cur.getDate() + 1);
  }

  // The run that lasts until the last day
  if (windowStart_) {
    ranges.push({
      label: formatRange(windowStart_, scanEnd),
      start: toKey(windowStart_),
      end:   toKey(scanEnd),
      voterIds: [],
      selected: false
    });
  }

  // Short windows are left out before the 8 are chosen, so 1-day gaps cannot push the long ones out
  return ranges.filter(r => daysBetween(new Date(r.start + 'T12:00:00'), new Date(r.end + 'T12:00:00')) >= minDays).slice(0, 8);
}

