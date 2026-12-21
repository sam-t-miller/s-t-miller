import { questionWeight, type Attempts } from './progress';
import { sample } from './sample';
import { countryCodes } from './flags';

export const countryNames = Object.fromEntries(
  Object.entries(countryCodes).map(([name, code]) => [code, name]),
);

export interface Region {
  name: string;
  codes: string[];
  center: [number, number];
  radius: number;
}

// Geographic center and angular radius (degrees) keep remote territories out
// of each regional view and allow Pacific maps to cross the date line.
function region(name: string, codes: string, center: [number, number], radius: number): Region {
  return { name, codes: codes.split(' '), center, radius };
}

export const regions = [
  region('Oceania', 'AU NZ', [145, -29], 36),
  region('Melanesia', 'PG SB VU FJ', [161, -10], 24),
  region('Micronesia', 'PW FM MH NR KI', [169, 4], 42),
  region('South Pacific', 'FJ TV WS TO VU', [180, -15], 18),
  region('Scandinavia', 'NO SE DK', [17, 63], 11),
  region('Nordic countries', 'IS NO SE FI DK', [5, 63], 16),
  region('Baltic states', 'EE LV LT', [25, 57], 6),
  region('Western Europe', 'IE GB NL BE LU FR DE', [2, 51], 7),
  region('Central Europe', 'DE PL CZ SK AT HU CH LI SI', [15, 49], 9),
  region('Southwestern Europe', 'PT ES AD FR MC', [1, 43], 11),
  region('Italy & neighbors', 'CH AT SI IT SM VA MT', [12, 42], 9),
  region('Balkans', 'HR BA RS ME XK AL MK BG GR RO', [21, 42], 10),
  region('Former USSR · Europe', 'EE LV LT BY UA MD RU', [30, 52], 8),
  region('Former USSR · Caucasus & Central Asia', 'GE AM AZ KZ TM UZ KG TJ', [60, 43], 17),
  region('Eastern Mediterranean', 'CY SY LB IL PS JO', [36, 33], 8),
  region('Western Asia', 'TR IR IQ SA YE OM AE KW', [46, 27], 14),
  region('Gulf states', 'AE QA BH KW', [52, 26], 7),
  region('South Asia', 'AF PK IN NP BT BD LK MV', [78, 20], 18),
  region('East Asia', 'CN MN KP KR JP TW', [122, 37], 16),
  region('Mainland Southeast Asia', 'MM TH LA KH VN MY', [103, 14], 17),
  region('Maritime Southeast Asia', 'ID MY SG BN PH TL', [119, 3], 26),
  region('North Africa', 'MA DZ TN LY EG SD', [11, 27], 19),
  region('West Africa · Atlantic', 'CV SN GM GW GN SL LR MR', [-16, 16], 17),
  region('West Africa · Gulf of Guinea', 'CI GH TG BJ NG BF ML NE', [3, 14], 18),
  region('Central Africa', 'TD CM CF GQ GA CG CD ST AO', [18, 3], 15),
  region('Horn of Africa & neighbors', 'SD SS ER DJ ET SO KE', [37, 10], 19),
  region('East Africa · Great Lakes', 'UG KE RW BI TZ MW ZM', [33, -4], 8),
  region('Southern Africa', 'AO ZM NA BW ZW MZ ZA LS SZ MW', [25, -21], 14),
  region('Indian Ocean', 'MG KM SC MU MZ TZ', [46, -14], 20),
  region('North America', 'CA US MX', [-102, 42], 24),
  region('Central America', 'BZ GT HN SV NI CR PA', [-84, 13], 10),
  region('Greater Antilles & Bahamas', 'BS CU JM HT DO', [-76, 22], 10),
  region('Eastern Caribbean', 'KN AG DM LC VC BB GD TT', [-61, 14], 6),
  region('Northern South America', 'CO VE GY SR EC PE BR', [-64, 2], 14),
  region('Southern South America', 'PE BO BR PY UY AR CL', [-59, -24], 19),
];

export const finderId = (code: string) => `finder-${code}`;
const regionId = (region: Region) => `finder-region-${region.name}`;

export type CountryFinderQuestion = ReturnType<typeof createCountryQuiz>[number];

export function countryFinderQuestionIds({ region, targets }: CountryFinderQuestion): string[] {
  return [regionId(region), ...targets.map(finderId)];
}

export function chooseTargets(
  region: Region, random = Math.random, attempts: Attempts = {}, used = new Set<string>(),
  recent?: ReadonlySet<string>,
): string[] {
  const eligible = region.codes.filter(code => !used.has(code) && questionWeight(attempts, finderId(code)) > 0);
  const fresh = eligible.filter(code => !recent?.has(finderId(code)));
  const pool = fresh.length ? fresh : eligible;
  const count = 1 + Math.floor(random() * Math.min(4, pool.length));
  return sample(pool, count, random, code => questionWeight(attempts, finderId(code)));
}

export function createCountryQuiz(random = Math.random, attempts: Attempts = {}, recent?: ReadonlySet<string>) {
  // Give regions containing difficult targets more chances, even on a one-tap round.
  const ordered = sample(regions, regions.length, random,
    region => Math.max(...region.codes.map(code => questionWeight(attempts, finderId(code)))),
    region => recent?.has(regionId(region)) ?? false);
  const used = new Set<string>();
  const quiz = [];
  for (const region of ordered) {
    const targets = chooseTargets(region, random, attempts, used, recent);
    // A country may also belong to a region already in the round.
    if (!targets.length) continue;
    targets.forEach(code => used.add(code));
    quiz.push({ region, targets });
    if (quiz.length === 10) break;
  }
  return quiz;
}
