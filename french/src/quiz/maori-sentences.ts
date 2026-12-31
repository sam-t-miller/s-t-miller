import type { MaoriWord } from './maori-course';

export interface MaoriSentenceBank {
  id: string;
  groupIds: readonly [string, string];
  words: readonly MaoriWord[];
  tip?: string;
}

function sentence(id: string, english: string, maori: string, enAccepted?: string[], miAccepted?: string[]): MaoriWord {
  return { id, english, maori, enAccepted, miAccepted };
}

// Preserve bank IDs so saved mixed rounds can still resolve their questions.
export const maoriSentenceBanks: readonly MaoriSentenceBank[] = [
  {
    id: 'review-1-2', groupIds: ['1.1', '1.2'], words: [
      sentence('student', 'The student is happy.', 'Kei te harikoa te ākonga.',
        ['The learner is happy', 'The pupil is happy', 'The student is glad'], ['Kei te koa te ākonga']),
      sentence('hungry', 'I am hungry.', 'Kei te hiakai ahau.', ["I'm hungry"], ['Kei te hiakai au']),
      sentence('tired', 'The teacher is tired.', 'Kei te ngenge te kaiako.'),
      sentence('sad', 'The woman is sad.', 'Kei te pōuri te wahine.'),
      sentence('thirsty', 'The man is thirsty.', 'Kei te matewai te tāne.'),
      sentence('sick', 'The child is sick.', 'Kei te māuiui te tamaiti.', ['The child is ill', 'The child is unwell']),
      sentence('worried', 'The adult is worried.', 'Kei te māharahara te pakeke.', ['The adult is concerned']),
      sentence('scared', 'You are scared.', 'Kei te wehi koe.', ["You're scared", 'You are afraid', "You're afraid"]),
      sentence('angry', 'The friend is angry.', 'Kei te riri te hoa.'),
      sentence('well', 'The family is well.', 'Kei te ora te whānau.', ['The family is doing well', 'The family are well']),
    ],
  },
  {
    id: 'review-1-4', groupIds: ['1.3', '1.4'], words: [
      sentence('cat', 'The cat is black.', 'He pango te ngeru.'),
      sentence('horse', 'The horse is white.', 'He mā te hōiho.'),
      sentence('bird', 'The bird is yellow.', 'He kōwhai te manu.'),
      sentence('fish', 'The fish is orange.', 'He karaka te ika.'),
      sentence('duck', 'The duck is green.', 'He kākāriki te pārera.'),
      sentence('chicken', 'The chicken is red.', 'He whero te heihei.', ['The hen is red']),
      sentence('pig', 'The pig is pink.', 'He māwhero te poaka.'),
      sentence('rabbit', 'The rabbit is brown.', 'He parauri te rapeti.', ['The rabbit is dark brown']),
      sentence('mouse', 'The mouse is black.', 'He pango te kiore.'),
      sentence('sheep', 'The sheep are white.', 'He mā ngā hipi.'),
    ],
  },
  {
    id: 'review-1-6', groupIds: ['1.5', '1.6'], words: [
      sentence('table', 'This is a long table.', 'He tēpu roa tēnei.'),
      sentence('bag', 'This is a heavy bag.', 'He pēke taumaha tēnei.'),
      sentence('cup', 'The cup is small.', 'He iti te kapu.', ['The cup is little']),
      sentence('room', 'The room is big.', 'He nui te rūma.', ['The room is large']),
      sentence('window', 'The window is wide.', 'He whānui te matapihi.'),
      sentence('door', 'The door is tall.', 'He tiketike te tatau.', ['The door is high']),
      sentence('pen', 'This is a short pen.', 'He pene poto tēnei.'),
      sentence('plate', 'The plate is round.', 'He porowhita te pereti.', ['The plate is circular']),
      sentence('chair', 'The chair is light.', 'He māmā te tūru.', ['The chair is lightweight']),
      sentence('book', 'This is a small book.', 'He pukapuka iti tēnei.', ['This is a little book']),
    ],
  },
  {
    id: 'review-1-8', groupIds: ['1.7', '1.8'], words: [
      sentence('apple', 'This is a red apple.', 'He āpōro whero tēnei.'),
      sentence('bread', 'This is bread.', 'He parāoa tēnei.'),
      sentence('shirt', 'The shirt is blue.', 'He kikorangi te hāte.'),
      sentence('banana', 'This is a banana.', 'He panana tēnei.'),
      sentence('tea', 'This is tea.', 'He tī tēnei.'),
      sentence('milk', 'This is milk.', 'He miraka tēnei.'),
      sentence('sweet-potato', 'This is a big sweet potato.', 'He kūmara nui tēnei.',
        ['This is a large sweet potato', 'This is a big kūmara', 'This is a large kūmara']),
      sentence('hat', 'This is a black hat.', 'He pōtae pango tēnei.'),
      sentence('shoes', 'The shoes are small.', 'He iti ngā hū.', ['The shoes are little']),
      sentence('jacket', 'This is a long jacket.', 'He koti roa tēnei.'),
    ],
  },
  {
    id: 'review-2-2', groupIds: ['2.1', '2.2'],
    tip: 'Use ki te for movement towards a place and i te for where the action happens.',
    words: [
      sentence('school', 'I am walking to school.', 'Kei te hīkoi ahau ki te kura.',
        ["I'm walking to school"], ['Kei te hīkoi au ki te kura']),
      sentence('park', 'The child is running to the park.', 'Kei te oma te tamaiti ki te pāka.'),
      sentence('library', 'The teacher is going to the library.', 'Kei te haere te kaiako ki te whare pukapuka.'),
      sentence('home', 'I am going back home.', 'Kei te hoki ahau ki te kāinga.',
        ["I'm going back home", 'I am returning home', "I'm returning home"], ['Kei te hoki au ki te kāinga']),
      sentence('dancing', 'The student is dancing in the park.', 'Kei te kanikani te ākonga i te pāka.',
        ['The pupil is dancing in the park', 'The learner is dancing in the park']),
      sentence('garden', 'The family is singing in the garden.', 'Kei te waiata te whānau i te māra.',
        ['The family are singing in the garden']),
      sentence('playground', 'The child is playing in the playground.', 'Kei te tākaro te tamaiti i te papa tākaro.',
        ['The child is playing at the playground']),
      sentence('hospital', 'The adult is sitting at the hospital.', 'Kei te noho te pakeke i te hōhipera.',
        ['The adult is sitting in the hospital']),
      sentence('lake', 'I am swimming in the lake.', 'Kei te kauhoe ahau i te roto.',
        ["I'm swimming in the lake"], ['Kei te kauhoe au i te roto']),
      sentence('supermarket', 'The woman is going to the supermarket.', 'Kei te haere te wahine ki te hokomaha.'),
    ],
  },
  {
    id: 'review-2-4', groupIds: ['2.3', '2.4'],
    tip: 'Use kei for location. Most position words take i before the landmark. Use kei te taha o for beside and me to join the two landmarks for between.',
    words: [
      sentence('car', 'The car is in front of the house.', 'Kei mua i te whare te motokā.'),
      sentence('bus', 'The bus is behind the school.', 'Kei muri i te kura te pahi.'),
      sentence('boat', 'The boat is under the bridge.', 'Kei raro i te piriti te waka.',
        ['The boat is below the bridge', 'The canoe is under the bridge', 'The canoe is below the bridge']),
      sentence('train', 'The train is on the bridge.', 'Kei runga i te piriti te tereina.', ['The train is on top of the bridge']),
      sentence('bicycle', 'The bicycle is inside the room.', 'Kei roto i te rūma te paihikara.',
        ['The bike is inside the room', 'The bicycle is in the room', 'The bike is in the room']),
      sentence('truck', 'The truck is outside the house.', 'Kei waho i te whare te taraka.',
        ['The lorry is outside the house']),
      sentence('road', 'The road is beside the airport.', 'Kei te taha o te taunga rererangi te huarahi.',
        ['The road is next to the airport', 'The road is alongside the airport']),
      sentence('station', 'The station is between the school and the park.', 'Kei waenganui i te kura me te pāka te teihana.',
        ['The station is between the park and the school'], ['Kei waenganui i te pāka me te kura te teihana']),
      sentence('motorbike', 'The motorbike is beside the shop.', 'Kei te taha o te toa te motopaika.',
        ['The motorbike is next to the shop', 'The motorcycle is beside the shop', 'The motorcycle is next to the shop',
          'The motorbike is beside the store', 'The motorbike is next to the store',
          'The motorcycle is beside the store', 'The motorcycle is next to the store']),
      sentence('plane', 'The aeroplane is at the airport.', 'Kei te taunga rererangi te rererangi.',
        ['The airplane is at the airport', 'The plane is at the airport']),
    ],
  },
  {
    id: 'review-2-6', groupIds: ['2.5', '2.6'], words: [
      sentence('books', 'There are two books.', 'E rua ngā pukapuka.', ['There are 2 books']),
      sentence('cats', 'There are three cats.', 'E toru ngā ngeru.', ['There are 3 cats']),
      sentence('monday', 'Today is Monday.', 'Ko te Mane tēnei rā.', ["It's Monday today", 'It is Monday today'], ['Ko te Rāhina tēnei rā']),
      sentence('dog', 'There is one dog.', 'Kotahi te kurī.', ["There's one dog", 'There is 1 dog']),
      sentence('cups', 'There are four cups.', 'E whā ngā kapu.', ['There are 4 cups']),
      sentence('hats', 'There are five hats.', 'E rima ngā pōtae.', ['There are 5 hats']),
      sentence('chairs', 'There are seven chairs.', 'E whitu ngā tūru.', ['There are 7 chairs']),
      sentence('thursday', 'Today is Thursday.', 'Ko te Tāite tēnei rā.', ["It's Thursday today", 'It is Thursday today'], ['Ko te Rāpare tēnei rā']),
      sentence('friday', 'Tomorrow is Friday.', 'Ko te Paraire te rā āpōpō.',
        ['It is Friday tomorrow', "It's Friday tomorrow"], ['Ko te Rāmere te rā āpōpō', 'Ko te Paraire āpōpō', 'Ko te Rāmere āpōpō']),
      sentence('sunday', 'Today is Sunday.', 'Ko te Rātapu tēnei rā.', ["It's Sunday today", 'It is Sunday today']),
    ],
  },
  {
    id: 'review-2-8', groupIds: ['2.7', '2.8'],
    tip: 'Te rangi means the sky. Use kei te rangi to say where you see clouds or a rainbow.',
    words: [
      sentence('january', 'This month is January.', 'Ko te marama o Hānuere tēnei.', ['It is January', "It's January"]),
      sentence('raining', 'It is raining.', 'Kei te ua.', ["It's raining"]),
      sentence('cold', 'It is cold today.', 'Kei te makariri i tēnei rā.', ["It's cold today", 'Today is cold'], ['He makariri i tēnei rā']),
      sentence('may', 'This month is May.', 'Ko te marama o Haratua tēnei.', ['It is May', "It's May"]),
      sentence('july', 'This month is July.', 'Ko te marama o Hōngongoi tēnei.', ['It is July', "It's July"]),
      sentence('december', 'This month is December.', 'Ko te marama o Hakihea tēnei.', ['It is December', "It's December"]),
      sentence('spring', 'It is spring.', 'Ko te kōanga tēnei.', ["It's spring", 'This is spring']),
      sentence('windy', 'It is windy today.', 'He rā hau tēnei.', ["It's windy today", 'This is a windy day', 'Today is a windy day']),
      sentence('clouds', 'There is a cloud in the sky.', 'He kapua kei te rangi.',
        ["There's a cloud in the sky", 'There are clouds in the sky']),
      sentence('rainbow', 'There is a rainbow in the sky.', 'He āniwaniwa kei te rangi.', ["There's a rainbow in the sky"]),
    ],
  },
];
