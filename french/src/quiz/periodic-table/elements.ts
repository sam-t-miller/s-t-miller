// Names, symbols and the conventional 18-column layout follow the IUPAC table.
// https://iupac.org/what-we-do/periodic-table-of-elements/
const blocks = [
  [1, 1, 'H Hydrogen'],
  [1, 18, 'He Helium'],
  [2, 1, 'Li Lithium, Be Beryllium'],
  [2, 13, 'B Boron, C Carbon, N Nitrogen, O Oxygen, F Fluorine, Ne Neon'],
  [3, 1, 'Na Sodium, Mg Magnesium'],
  [3, 13, 'Al Aluminium, Si Silicon, P Phosphorus, S Sulfur, Cl Chlorine, Ar Argon'],
  [4, 1, 'K Potassium, Ca Calcium, Sc Scandium, Ti Titanium, V Vanadium, Cr Chromium, Mn Manganese, Fe Iron, Co Cobalt, Ni Nickel, Cu Copper, Zn Zinc, Ga Gallium, Ge Germanium, As Arsenic, Se Selenium, Br Bromine, Kr Krypton'],
  [5, 1, 'Rb Rubidium, Sr Strontium, Y Yttrium, Zr Zirconium, Nb Niobium, Mo Molybdenum, Tc Technetium, Ru Ruthenium, Rh Rhodium, Pd Palladium, Ag Silver, Cd Cadmium, In Indium, Sn Tin, Sb Antimony, Te Tellurium, I Iodine, Xe Xenon'],
  [6, 1, 'Cs Caesium, Ba Barium'],
  [6, null, 'La Lanthanum, Ce Cerium, Pr Praseodymium, Nd Neodymium, Pm Promethium, Sm Samarium, Eu Europium, Gd Gadolinium, Tb Terbium, Dy Dysprosium, Ho Holmium, Er Erbium, Tm Thulium, Yb Ytterbium, Lu Lutetium'],
  [6, 4, 'Hf Hafnium, Ta Tantalum, W Tungsten, Re Rhenium, Os Osmium, Ir Iridium, Pt Platinum, Au Gold, Hg Mercury, Tl Thallium, Pb Lead, Bi Bismuth, Po Polonium, At Astatine, Rn Radon'],
  [7, 1, 'Fr Francium, Ra Radium'],
  [7, null, 'Ac Actinium, Th Thorium, Pa Protactinium, U Uranium, Np Neptunium, Pu Plutonium, Am Americium, Cm Curium, Bk Berkelium, Cf Californium, Es Einsteinium, Fm Fermium, Md Mendelevium, No Nobelium, Lr Lawrencium'],
  [7, 4, 'Rf Rutherfordium, Db Dubnium, Sg Seaborgium, Bh Bohrium, Hs Hassium, Mt Meitnerium, Ds Darmstadtium, Rg Roentgenium, Cn Copernicium, Nh Nihonium, Fl Flerovium, Mc Moscovium, Lv Livermorium, Ts Tennessine, Og Oganesson'],
] as const;

const nameAliases: Readonly<Record<string, readonly string[]>> = {
  Al: ['Aluminum'],
  S: ['Sulphur'],
  Cs: ['Cesium'],
};

export const elementDirections = [
  { id: 'symbol-to-name', label: 'Symbol → name', example: 'Fe → Iron' },
  { id: 'name-to-symbol', label: 'Name → symbol', example: 'Iron → Fe' },
] as const;

export type ElementDirection = typeof elementDirections[number]['id'];

export interface PeriodicElement {
  atomicNumber: number;
  name: string;
  symbol: string;
  aliases: readonly string[];
  period: number;
  group: number | null;
  row: number;
  column: number;
}

export const periodicElements: readonly PeriodicElement[] = blocks.flatMap(([period, firstGroup, entries]) =>
  entries.split(', ').map((entry, offset) => {
    const [symbol, name] = entry.split(' ');
    return {
      symbol, name, aliases: nameAliases[symbol] ?? [], period,
      group: firstGroup === null ? null : firstGroup + offset,
      row: firstGroup === null ? period + 3 : period,
      column: (firstGroup ?? 3) + offset,
    };
  }),
).map((element, index) => ({ ...element, atomicNumber: index + 1 }));

export interface ElementRecall {
  element: PeriodicElement;
  direction: ElementDirection;
}

export function elementLocation(element: PeriodicElement): string {
  if (element.group !== null) return `period ${element.period}, group ${element.group}`;
  const series = element.period === 6 ? 'lanthanide' : 'actinide';
  return `${series} row, position ${element.column - 2} from the left`;
}
