import { timeDay } from 'd3-time';

export function daysBetween(a, b) {
  return timeDay.count(a, b);
}
