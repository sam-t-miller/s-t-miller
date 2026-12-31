import type { MaoriWord } from './maori-course';

export interface MaoriSentenceReview {
  id: string;
  groupIds: readonly [string, string];
  words: readonly MaoriWord[];
  tip?: string;
}

function sentence(id: string, english: string, maori: string, enAccepted?: string[], miAccepted?: string[]): MaoriWord {
  return { id, english, maori, enAccepted, miAccepted };
}

export const maoriSentenceReviews: readonly MaoriSentenceReview[] = [
  {
    id: 'review-1-2', groupIds: ['1.1', '1.2'], words: [
      sentence('student', 'The student is happy.', 'Kei te harikoa te ākonga.',
        ['The learner is happy', 'The pupil is happy', 'The student is glad'], ['Kei te koa te ākonga']),
      sentence('hungry', 'I am hungry.', 'Kei te hiakai ahau.', ["I'm hungry"], ['Kei te hiakai au']),
      sentence('tired', 'The teacher is tired.', 'Kei te ngenge te kaiako.'),
    ],
  },
  {
    id: 'review-1-4', groupIds: ['1.3', '1.4'], words: [
      sentence('cat', 'The cat is black.', 'He pango te ngeru.'),
      sentence('horse', 'The horse is white.', 'He mā te hōiho.'),
      sentence('bird', 'The bird is yellow.', 'He kōwhai te manu.'),
    ],
  },
  {
    id: 'review-1-6', groupIds: ['1.5', '1.6'], words: [
      sentence('table', 'This is a long table.', 'He tēpu roa tēnei.'),
      sentence('bag', 'This is a heavy bag.', 'He pēke taumaha tēnei.'),
      sentence('cup', 'The cup is small.', 'He iti te kapu.', ['The cup is little']),
    ],
  },
  {
    id: 'review-1-8', groupIds: ['1.7', '1.8'], words: [
      sentence('apple', 'This is a red apple.', 'He āpōro whero tēnei.'),
      sentence('bread', 'This is bread.', 'He parāoa tēnei.'),
      sentence('shirt', 'The shirt is blue.', 'He kikorangi te hāte.'),
    ],
  },
  {
    id: 'review-2-2', groupIds: ['2.1', '2.2'], words: [
      sentence('school', 'I am walking to school.', 'Kei te hīkoi ahau ki te kura.',
        ["I'm walking to school"], ['Kei te hīkoi au ki te kura']),
      sentence('park', 'The child is running to the park.', 'Kei te oma te tamaiti ki te pāka.'),
      sentence('library', 'The teacher is going to the library.', 'Kei te haere te kaiako ki te whare pukapuka.'),
    ],
  },
  {
    id: 'review-2-4', groupIds: ['2.3', '2.4'],
    tip: 'Use “Kei” for location: kei mua i means in front of, kei muri i means behind, and kei raro i means under.',
    words: [
      sentence('car', 'The car is in front of the house.', 'Kei mua i te whare te motokā.'),
      sentence('bus', 'The bus is behind the school.', 'Kei muri i te kura te pahi.'),
      sentence('boat', 'The boat is under the bridge.', 'Kei raro i te piriti te waka.',
        ['The boat is below the bridge', 'The canoe is under the bridge', 'The canoe is below the bridge']),
    ],
  },
  {
    id: 'review-2-6', groupIds: ['2.5', '2.6'], words: [
      sentence('books', 'There are two books.', 'E rua ngā pukapuka.', ['There are 2 books']),
      sentence('cats', 'There are three cats.', 'E toru ngā ngeru.', ['There are 3 cats']),
      sentence('monday', 'Today is Monday.', 'Ko te Mane tēnei rā.', ["It's Monday today", 'It is Monday today'], ['Ko te Rāhina tēnei rā']),
    ],
  },
  {
    id: 'review-2-8', groupIds: ['2.7', '2.8'], words: [
      sentence('january', 'This month is January.', 'Ko te marama o Hānuere tēnei.', ['It is January', "It's January"]),
      sentence('raining', 'It is raining.', 'Kei te ua.', ["It's raining"]),
      sentence('cold', 'It is cold today.', 'Kei te makariri i tēnei rā.', ["It's cold today", 'Today is cold'], ['He makariri i tēnei rā']),
    ],
  },
];
