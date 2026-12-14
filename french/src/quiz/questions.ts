export interface Category {
  readonly id: string;
  readonly name: string;
  readonly metacategory: { readonly id: string; readonly name: string };
}

export interface TextClue {
  readonly id: string;
  readonly kind: 'text';
  readonly text: string;
}

export interface TypedAnswer {
  readonly kind: 'typed';
  readonly accepted: readonly [string, ...string[]];
}

export interface Question {
  readonly id: string;
  readonly category: Category;
  readonly clues: readonly [TextClue, ...TextClue[]];
  readonly answer: TypedAnswer;
}

const worldCapitals: Category = {
  id: 'world-capitals',
  name: 'World capitals',
  metacategory: { id: 'geography', name: 'Geography' },
};

export const newZealandCapital: Question = {
  id: 'capital-nz',
  category: worldCapitals,
  clues: [{ id: 'country-name', kind: 'text', text: 'What is the capital of New Zealand?' }],
  answer: { kind: 'typed', accepted: ['Wellington'] },
};
