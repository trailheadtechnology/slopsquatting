import { daysBetween } from './daysBetween.js';

// A fixed date, so the output is the same every time.
const today = new Date(2026, 2, 6);

const deadlines = [
  ['Abstract sent', new Date(2026, 1, 22)],
  ['Demo rehearsal', new Date(2026, 2, 6)],
  ['Slides due', new Date(2026, 2, 7)],
  ['Conference talk', new Date(2026, 2, 16)],
];

function describe(days) {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

for (const [name, date] of deadlines) {
  console.log(`${name.padEnd(18)}${describe(daysBetween(today, date))}`);
}
