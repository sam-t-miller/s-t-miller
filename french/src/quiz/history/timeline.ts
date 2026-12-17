import { sample } from '../sample';
import { headlines } from './headlines';

export interface TimelineEvent {
  readonly year: number;
  readonly title: string;
  readonly summary: string;
}

const years = Object.keys(headlines).map(Number);

export function chooseTimelineEvents(random = Math.random): TimelineEvent[] {
  const events = sample(years, 5, random).map(year => {
    const [headline] = sample(headlines[year], 1, random);
    return { year, ...headline };
  });

  return sample(events, events.length, random);
}
