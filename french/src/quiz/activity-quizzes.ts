const flags = new URL('./patches/flags.svg', import.meta.url).href;
const map = new URL('./patches/map.svg', import.meta.url).href;
const capitals = new URL('./patches/capitals.svg', import.meta.url).href;
const newZealand = new URL('./patches/new-zealand.svg', import.meta.url).href;
const countries = new URL('./patches/countries.svg', import.meta.url).href;
const population = new URL('./patches/population.svg', import.meta.url).href;
const presidents = new URL('./patches/presidents.svg', import.meta.url).href;
const newspaper = new URL('./patches/newspaper.svg', import.meta.url).href;
const maori = new URL('./landscape.svg', import.meta.url).href;
const periodicTable = new URL('./patches/periodic-table.png', import.meta.url).href;

type QuizMetadata = {
  scoring: 'answer' | 'target' | 'ranking';
  label: string;
  art: string;
  color: string;
} & ({ group: string; href: string; tile: string } | { group?: never; href?: never; tile?: never });

export const activityQuizzes = {
  'world-flags': { scoring: 'answer', label: 'Flags', art: flags, color: '#f6dfd2' },
  'world-countries': { scoring: 'answer', label: 'Guess the country', art: map, color: '#e2eadb' },
  'world-capitals': { scoring: 'answer', label: 'Capitals', art: capitals, color: '#eee8c8' },
  'new-zealand': { scoring: 'answer', label: 'New Zealand', art: newZealand, color: '#dbe9ef' },
  'country-finder': { scoring: 'target', label: 'Country finder', art: countries, group: 'geography', href: '/quiz/countries.html', tile: 'tile-country-finder', color: '#dcebea' },
  population: { scoring: 'ranking', label: 'Population', art: population, group: 'geography', href: '/quiz/population.html', tile: 'tile-population', color: '#fae9c9' },
  presidents: { scoring: 'answer', label: 'Presidents', art: presidents, color: '#dbe6f0' },
  'periodic-table': { scoring: 'answer', label: 'Periodic table', art: periodicTable, color: '#e4ede0' },
  headlines: { scoring: 'answer', label: 'Headlines', art: newspaper, group: 'history', href: '/quiz/history.html', tile: 'tile-history-headlines', color: '#efe6cf' },
  timeline: { scoring: 'ranking', label: 'Timeline', art: newspaper, group: 'history', href: '/quiz/timeline.html', tile: 'tile-history-timeline', color: '#e4e9d8' },
  maori: { scoring: 'answer', label: 'Māori', art: maori, group: 'languages', href: '/quiz/maori.html', tile: 'tile-maori', color: '#d6e9df' },
} satisfies Record<string, QuizMetadata>;

export type QuizId = keyof typeof activityQuizzes;
export const quizIds = Object.keys(activityQuizzes) as QuizId[];

export const standaloneQuizzes = quizIds.flatMap(id => {
  const quiz = activityQuizzes[id];
  return 'href' in quiz ? [{ id, ...quiz }] : [];
});
