export type MaoriDirection = 'en-mi' | 'mi-en';
export interface MaoriWord {
  id: string;
  english: string;
  maori: string;
  enAccepted?: string[];
  miAccepted?: string[];
}
export interface MaoriGroup { id: string; title: string; lesson: string; words: MaoriWord[] }
export interface MaoriChapter { id: string; title: string; groups: MaoriGroup[] }

const word = (id: string, english: string, maori: string, enAccepted: string[] = [], miAccepted: string[] = []): MaoriWord => ({ id, english, maori, enAccepted, miAccepted });
const g = (id: string, title: string, lesson: string, words: MaoriWord[]): MaoriGroup => ({ id, title, lesson, words });

// Each published answer is reviewed against Te Aka. Keep macrons in canonical forms.
export const maoriChapters: MaoriChapter[] = [
  { id: 'chapter-1', title: 'People and descriptions', groups: [
    g('1.1','Who is here?','Use ko to identify a person. Ahau means I, koe means one person you, and ia means he, she or they.',[
      word('ahau','I','ahau'),word('koe','you (one person)','koe'),word('ia','he, she or they','ia'),word('tangata','person','tangata'),word('tamaiti','child','tamaiti'),word('pakeke','adult','pakeke'),word('wahine','woman','wahine'),word('tane','man','tāne'),word('hoa','friend','hoa'),word('kaiako','teacher','kaiako'),word('ākonga','student','ākonga'),word('whānau','family','whānau')]),
    g('1.2','How I feel','Kei te + state + person describes a current feeling. Kei te harikoa ahau means I am happy right now.',[
      word('harikoa','happy','harikoa',['glad','joyful'],['koa']),word('pōuri','sad','pōuri'),word('ngenge','tired','ngenge'),word('hiakai','hungry','hiakai'),word('matewai','thirsty','matewai'),word('riri','angry','riri'),word('wehi','scared','wehi'),word('hikaka','excited','hikaka'),word('māharahara','worried','māharahara'),word('ora','well','ora'),word('hōhā','bored','hōhā'),word('māuiui','sick','māuiui')]),
    g('1.3','Animals','Te marks a single familiar animal. Ngā marks more than one.',[
      word('kuri','dog','kurī'),word('ngeru','cat','ngeru'),word('manu','bird','manu'),word('ika','fish','ika'),word('hoiho','horse','hōiho'),word('kau','cow','kau'),word('hipi','sheep','hipi'),word('poaka','pig','poaka'),word('pārera','duck','pārera'),word('heihei','chicken','heihei'),word('rapeti','rabbit','rapeti'),word('kiore','mouse','kiore')]),
    g('1.4','Colours','He + colour + te + noun describes a quality, as in He parauri te kurī.',[
      word('parauri','brown','parauri',['dark brown']),word('pango','black','pango'),word('mā','white','mā'),word('whero','red','whero'),word('kikorangi','blue','kikorangi'),word('kākāriki','green','kākāriki'),word('kōwhai','yellow','kōwhai'),word('karaka','orange','karaka'),word('waiporoporo','purple','waiporoporo'),word('māwhero','pink','māwhero')]),
    g('1.5','Around the house','Tēnei means this, tēnā means that by you, and tērā means that over there.',[
      word('whare','house','whare'),word('rūma','room','rūma'),word('tatau','door','tatau'),word('matapihi','window','matapihi'),word('tēpu','table','tēpu'),word('tūru','chair','tūru'),word('moenga','bed','moenga'),word('rama','lamp','rama'),word('pukapuka','book','pukapuka'),word('pene','pen','pene'),word('pēke','bag','pēke'),word('kapu','cup','kapu'),word('pereti','plate','pereti'),word('karaka','clock','karaka')]),
    g('1.6','Size and shape','Adjectives follow the noun in a phrase. Use the cue to choose weight, length or height.',[
      word('nui','big','nui'),word('iti','small','iti'),word('roa','long','roa'),word('poto','short','poto'),word('tiketike','tall','tiketike'),word('iti iho','low','iti iho'),word('whānui','wide','whānui'),word('kuiti','narrow','kuiti'),word('taumaha','heavy','taumaha'),word('māmā','light (weight)','māmā'),word('porowhita','round','porowhita'),word('papatipu','flat','papatipu')]),
    g('1.7','Food and drink','Ask He aha tēnei? to identify one item. Use the picture or context to make the sense clear.',[
      word('wai','water','wai'),word('miraka','milk','miraka'),word('tī','tea','tī'),word('parāoa','bread','parāoa'),word('raihi','rice','raihi'),word('āporo','apple','āpōro'),word('panana','banana','panana'),word('rīwai','potato','rīwai'),word('kūmara','sweet potato','kūmara'),word('kāroti','carrot','kāroti'),word('hēki','egg','hēki'),word('mīti','meat','mīti'),word('tīhi','cheese','tīhi'),word('pata','butter','pata')]),
    g('1.8','Getting dressed','Describe one clothing item, then several. Reuse colours and sizes.',[
      word('hāte','shirt','hāte'),word('tarau','trousers','tarau'),word('remu','skirt','remu'),word('kākahu','dress','kākahu'),word('koti','jacket','koti'),word('kākahu mahana','jersey','kākahu mahana'),word('pōtae','hat','pōtae'),word('hū','shoe','hū'),word('tōkena','sock','tōkena'),word('kākahu kaki','scarf','kākahu kaki'),word('whitiki','belt','whitiki'),word('kākahu ua','coat','kākahu ua'),word('karapu','glove','karapu'),word('kākahu ōrite','uniform','kākahu ōrite')]),
  ]},
  { id: 'chapter-2', title: 'A day out', groups: [
    g('2.1','What is happening?','Kei te before a verb describes an action happening now.',[
      word('haere','go','haere'),word('hoki','return','hoki'),word('hīkoi','walk','hīkoi'),word('oma','run','oma'),word('kauhoe','swim','kauhoe'),word('peke','jump','peke'),word('noho','sit','noho'),word('tū','stand','tū'),word('moe','sleep','moe'),word('waiata','sing','waiata'),word('kanikani','dance','kanikani'),word('tākaro','play','tākaro')]),
    g('2.2','Destinations','Kei te kura ahau means I am at school. Add ki after the action for movement toward a place.',[
      word('kāinga','home','kāinga'),word('kura','school','kura'),word('toa','shop','toa'),word('pāka','park','pāka'),word('one','beach','one'),word('awa','river','awa'),word('maunga','mountain','maunga'),word('roto','lake','roto'),word(' tāone','town','tāone'),word('whare pukapuka','library','whare pukapuka'),word('hōhipera','hospital','hōhipera'),word('māra','garden','māra'),word('papa tākaro','playground','papa tākaro'),word('hokomaha','supermarket','hokomaha')]),
    g('2.3','Where is it?','Ask Kei hea? for a location. Use a landmark in the English cue for position words.',[
      word('runga','on top','runga'),word('raro','under','raro'),word('roto','inside','roto'),word('waho','outside','waho'),word('mua','in front','mua'),word('muri','behind','muri'),word('taha','beside','taha'),word('waenganui','between','waenganui'),word('tata','near','tata'),word('tawhiti','far away','tawhiti')]),
    g('2.4','Getting around','Identify vehicles, then combine them with a destination or action.',[
      word('motokā','car','motokā'),word('pahi','bus','pahi'),word('paihikara','bicycle','paihikara'),word('tereina','train','tereina'),word('rererangi','aeroplane','rererangi'),word('waka','boat','waka'),word('taraka','truck','taraka'),word('motopaika','motorbike','motopaika'),word('huarahi','road','huarahi'),word('piriti','bridge','piriti'),word('taunga rererangi','airport','taunga rererangi'),word('teihana','station','teihana')]),
    g('2.5','How many?','Count objects. Use kotahi for one and e rua ngā for two or more.',[
      word('kore','zero','kore'),word('kotahi','one','kotahi'),word('rua','two','rua'),word('toru','three','toru'),word('whā','four','whā'),word('rima','five','rima'),word('ono','six','ono'),word('whitu','seven','whitu'),word('waru','eight','waru'),word('iwa','nine','iwa'),word('tekau','ten','tekau'),word('rau','one hundred','rau')]),
    g('2.6','Days','Use Ko te ___ tēnei rā to say what day today is. Both common weekday naming conventions are included.',[
      word('Mane','Monday','Mane',['Monday'],['Rāhina']),word('Tūrei','Tuesday','Tūrei',[],['Rātū']),word('Wenerei','Wednesday','Wenerei',[],['Rāapa']),word('Tāite','Thursday','Tāite',[],['Rāpare']),word('Paraire','Friday','Paraire',[],['Rāmere']),word('Hātarei','Saturday','Hātarei',[],['Rāhoroi']),word('Rātapu','Sunday','Rātapu'),word('inanahi','yesterday','inanahi'),word('i tēnei rā','today','i tēnei rā'),word('āpōpō','tomorrow','āpōpō')]),
    g('2.7','Months','Use Ko te marama o ___ tēnei to name the month. These are Gregorian month names.',[
      word('Hānuere','January','Hānuere'),word('Huitanguru','February','Huitanguru'),word('Poutūterangi','March','Poutūterangi'),word('Paengawhāwhā','April','Paengawhāwhā'),word('Haratua','May','Haratua'),word('Hune','June','Hune'),word('Hōngongoi','July','Hōngongoi'),word('Here-turi-kōkā','August','Here-turi-kōkā'),word('Mahuru','September','Mahuru'),word('Oketopa','October','Oketopa'),word('Noema','November','Noema'),word('Hakihea','December','Hakihea')]),
    g('2.8','Weather and seasons','Describe the weather today and distinguish temperature from a person’s feeling.',[
      word('rā','sun','rā'),word('ua','rain','ua'),word('hau','wind','hau'),word('kapua','cloud','kapua'),word('huka','snow','huka'),word('kohu','fog','kohu'),word('whatitiri','thunder','whatitiri'),word('uira','lightning','uira'),word('āniwaniwa','rainbow','āniwaniwa'),word('huka kōpaka','frost','huka kōpaka'),word('wera','hot','wera'),word('makariri','cold','makariri'),word('mākū','wet','mākū'),word('maroke','dry','maroke'),word('kōanga','spring','kōanga'),word('raumati','summer','raumati'),word('ngahuru','autumn','ngahuru'),word('takurua','winter','takurua')]),
  ]},
];

export const maoriAllWords = maoriChapters.flatMap(chapter => chapter.groups.flatMap(group => group.words));
export const maoriStorageKey = 'quiz.maori.progress.v1';

export function normalizeMaoriAnswer(value: string): string {
  return value.normalize('NFC').replace(/[’‘ʼ]/gu, "'").trim().replace(/\s+/gu, ' ').replace(/^[.,!?;:¡¿«»“”"()[\]{}]+|[.,!?;:¡¿«»“”"()[\]{}]+$/gu, '').toLocaleLowerCase('mi');
}
export function gradeMaoriAnswer(word: MaoriWord, direction: MaoriDirection, response: string): boolean {
  const accepted = direction === 'en-mi' ? [word.maori, ...(word.miAccepted ?? [])] : [word.english, ...(word.enAccepted ?? [])];
  const answer = normalizeMaoriAnswer(response);
  return answer !== '' && accepted.some(value => normalizeMaoriAnswer(value) === answer);
}
export function isMacronNearMiss(word: MaoriWord, direction: MaoriDirection, response: string): boolean {
  if (direction !== 'en-mi') return false;
  const plain = (s: string) => normalizeMaoriAnswer(s).normalize('NFD').replace(/\p{M}/gu, '');
  return plain(response) === plain(word.maori) && normalizeMaoriAnswer(response) !== normalizeMaoriAnswer(word.maori);
}
