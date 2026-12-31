export const geographyRegions = [
  { id: 'north-america', name: 'North America', codes: 'CA MX US' },
  { id: 'central-america', name: 'Central America', codes: 'AG BB BS BZ CR CU DM DO GD GT HN HT JM KN LC NI PA SV TT VC' },
  { id: 'south-america', name: 'South America', codes: 'AR BO BR CL CO EC GY PE PY SR UY VE' },
  {
    id: 'europe',
    name: 'Europe',
    codes: 'AD AL AT BA BE BG BY CH CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK',
  },
  {
    id: 'africa',
    name: 'Africa',
    codes: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW',
  },
  {
    id: 'asia',
    name: 'Asia',
    codes: 'AE AF AM AZ BD BH BN BT CN CY GE ID IL IN IQ IR JO JP KH KP KR KW LA LB LK MM MN MV MY NP OM PH PK PS QA SA SG SY TH TL TR TW VN YE',
  },
  { id: 'central-asia', name: 'Central Asia', codes: 'KZ KG TJ TM UZ' },
  { id: 'oceania', name: 'Oceania', codes: 'AU FJ FM KI MH NR NZ PG PW SB TO TV VU WS' },
] as const;

export type GeographyRegion = typeof geographyRegions[number]['id'];

const regionByCountry = new Map<string, GeographyRegion>();
for (const region of geographyRegions) {
  for (const code of region.codes.split(' ')) {
    if (regionByCountry.has(code)) throw new Error(`Country ${code} belongs to multiple geography regions`);
    regionByCountry.set(code, region.id);
  }
}

export function geographyRegionForCode(code: string): GeographyRegion | undefined {
  return regionByCountry.get(code);
}

export function geographyRegionName(regionId: GeographyRegion): string {
  return geographyRegions.find(region => region.id === regionId)!.name;
}
