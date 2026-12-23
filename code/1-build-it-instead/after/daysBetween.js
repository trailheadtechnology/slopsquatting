const DAY = 24 * 60 * 60 * 1000;

const utc = (d) => Date.UTC(
  d.getFullYear(),
  d.getMonth(),
  d.getDate()
);

export function daysBetween(a, b) {
  return (utc(b) - utc(a)) / DAY;
}
