// A time zone with daylight saving, so every machine runs the same checks.
process.env.TZ = 'America/Los_Angeles';

// Expected values you can check on a calendar.
export const cases = [
  ['Same day', '2026-01-05T09:00', '2026-01-05T17:00', 0],
  ['Next day', '2026-01-05T00:00', '2026-01-06T00:00', 1],
  ['Reversed dates', '2026-01-15T00:00', '2026-01-05T00:00', -10],
  ['Late night to early morning', '2026-01-05T23:00', '2026-01-06T01:00', 1],
  ['Leap day', '2028-02-28T00:00', '2028-03-01T00:00', 2],
  ['No leap day', '2027-02-28T00:00', '2027-03-01T00:00', 1],
  ['Clocks go forward', '2026-03-07T00:00', '2026-03-09T00:00', 2],
  ['Clocks go forward, reversed', '2026-03-09T00:00', '2026-03-07T00:00', -2],
  ['Clocks go back', '2026-10-31T00:00', '2026-11-02T00:00', 2],
  ['New year', '2026-12-31T23:59', '2027-01-01T00:00', 1],
  ['Full year', '2026-01-01T00:00', '2027-01-01T00:00', 365],
  ['Full leap year', '2028-01-01T00:00', '2029-01-01T00:00', 366],
];
