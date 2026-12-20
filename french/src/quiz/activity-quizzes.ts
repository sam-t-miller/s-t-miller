import type { QuizId } from './activity';
import flags from './patches/flags.svg';
import map from './patches/map.svg';
import capitals from './patches/capitals.svg';
import newZealand from './patches/new-zealand.svg';
import countries from './patches/countries.svg';
import population from './patches/population.svg';
import presidents from './patches/presidents.svg';
import newspaper from './patches/newspaper.svg';
import maori from './landscape.svg';

export const activityQuizzes = {
  'world-flags': { label: 'Flags', art: flags, color: '#f6dfd2' },
  'world-countries': { label: 'Guess the country', art: map, color: '#e2eadb' },
  'world-capitals': { label: 'Capitals', art: capitals, color: '#eee8c8' },
  'new-zealand': { label: 'New Zealand', art: newZealand, color: '#dbe9ef' },
  'country-finder': { label: 'Country finder', art: countries, color: '#dcebea' },
  population: { label: 'Population', art: population, color: '#fae9c9' },
  presidents: { label: 'Presidents', art: presidents, color: '#dbe6f0' },
  headlines: { label: 'Headlines', art: newspaper, color: '#efe6cf' },
  timeline: { label: 'Timeline', art: newspaper, color: '#e4e9d8' },
  maori: { label: 'Māori', art: maori, color: '#d6e9df' },
} satisfies Record<QuizId, { label: string; art: string; color: string }>;
