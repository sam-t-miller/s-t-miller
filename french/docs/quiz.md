# Quizzes

## Māori words

Choose **Languages → Māori** to study two themed chapters of 100 words each.
Groups unlock in order after perfect English-to-Māori and Māori-to-English
rounds. Each chapter ends with a full 100-word assessment in both directions.
After each vocabulary group, **Putting it all together** offers an optional
round of ten sentences. Pass the group's word quizzes in both directions to
unlock it. The first round uses the first group's words. Later rounds draw
seven sentences featuring the group's new words and three from earlier groups,
including previous chapters. A perfect sentence round earns a checkmark for
that direction. The next group opens when you pass the word quizzes.
Progress stays in this browser unless the owner signs in to sync. Answers are
typed, and macrons are required. A row of accessible vowel buttons can insert
ā, ē, ī, ō and ū.

Course vocabulary is bundled in `src/quiz/maori-course.ts`, with Te Aka Māori
Dictionary used to check word forms and senses. The separate course grader
keeps macrons significant without changing the existing geography and history
quiz grader. Source workbook content is not copied into the app.

From `french/`, run `pnpm dev:quiz` and open the printed `/quiz/` URL.
Choose a category or a random mix to start a round of up to ten questions.
Refreshing ends the current round but keeps past attempts. The quiz runs in
the browser with bundled answers.

## Offline use

The quiz downloads its pages, question data, maps, illustrations, fonts, and
flags after the first online visit. The home page shows when the download is
ready. Once it is ready, all quiz types can be opened and played without a
connection, including after closing and reopening the browser. The first
download needs to finish while online. Visitors stay on local progress storage.
You can also add the quiz to your phone's home screen from the browser menu.

The quiz checks for an existing owner session through Cloudflare Access when
it opens. The owner's progress comes from the private quiz-progress API,
including when the backend has no records. Guest progress stays in the
browser and is never imported. IndexedDB caches the owner's progress and
queues new changes during an offline session. This includes correct-answer
activity, practice history, recent answers, Māori lesson passes, revision flags
and removals, and completed Daily Quiz scores. Streaks, badges, practice weights
and lesson availability are derived from the merged changes. Guests keep using
the existing local storage. Unfinished rounds, typed responses, generated
question sets, retry state and question order stay on the device.

New quiz files download in the background on a later online visit. An
incomplete download leaves the last complete offline version available.

Choose **Daily quiz** for 30 shuffled questions with at least two from each
category, including previously mastered questions. A new quiz opens at midnight
New Zealand time. Your questions and unfinished progress save automatically in
this browser, including offline. Open Daily quiz again to resume the same
question. A fresh device restores completed scores but not an unfinished round.
If you started yesterday's quiz, the menu also offers a way to resume it on the
original device.

After the first pass, you can retry each missed question once or skip to the
results. The results show your first-pass score and your score with retries,
both out of 30. Open a completed quiz to see your results or choose Play again.
The Daily badge counts toward the date of the quiz. Correct answers count
toward your activity goals on the browser's local date when you answer.
Daily quiz, Random all and Languages → Random draw Māori words and sentences
from the lessons and practice rounds you have unlocked.

`pnpm build` builds the French app and the quiz separately. Pages stages
`src/quiz/dist/` at `/quiz/`. Use `pnpm preview:quiz` to preview that build.
Run `pnpm check`, `pnpm test` and, after building, `pnpm test:visual`.

## What ships

- `src/quiz/questions.ts` defines stable question IDs for World capitals,
  World flags and Guess the country. All three belong to Geography.
- Each question supplies clues and a separate answer specification.
- `Quiz.svelte` renders the clues and owns the current attempt. `grade.ts`
  compares a typed response to the accepted answers. The first accepted
  spelling is the one shown after success. Case, extra whitespace and
  accents are ignored.

## Adding quizzes to random rounds

Include each new quiz in **Daily quiz**, **Random all** and each relevant group’s
**Random** round. For a custom question type, add its pool in
`random-questions.ts` and render it in `RandomQuiz.svelte`. Test selection,
scoring and navigation, including exclusion from unrelated groups.

## Practice history

The quiz saves the last five outcomes for each question in this browser under
`quiz.attempts.v1`. Only the first submission counts toward practice history.
A blank answer reveals the solution and counts as a miss. Editing an answer
after seeing feedback cannot erase the miss. If storage is unavailable or
malformed, the quiz keeps progress in memory for the page session and leaves
the saved data untouched.

Category and random rounds share question IDs. Headlines tracks each year
across variations in the clues. Country finder tracks each requested country
across regions, separately from the typed map quiz. A wrong tap ends the
region without recording results for any remaining targets.

Each eligible question starts with a weight of one, plus one for each miss in
its last five attempts. Five consecutive correct answers retire the question.
Rounds draw without replacement. Country finder weights each region by its
highest-weight target before drawing individual countries. When no eligible
questions remain, the player can choose another quiz.

## Population game

Choose **Geography → Population** to rank five countries from most to fewest
people. Drag a block onto a rank or select a country and then a rank with
a tap, Enter or Space. Once all five countries are in place, you can still
swap blocks. Choose **Submit answer** to lock the order, reveal all five
populations and score the round. Choose **Play again** for a new round.

**Geography → Random** and **Random all** each include one population
ranking in a standard ten-question round. All five ranks must be correct to
earn the point. After submitting, review the ranks and choose **Next question**
or **See your score**.

The game bundles the 2024 [World Bank population totals](https://data.worldbank.org/indicator/SP.POP.TOTL)
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The snapshot in
`src/quiz/population/populations.ts` includes 195 quiz countries with a reported
value. Each round is independent of typed quiz practice history.

## Country maps

**Guess the country** uses the same country catalog as World flags. Each
question shows an unlabeled regional map and asks for the highlighted
country's name. Common alternative names can be added by country code in
`src/quiz/questions.ts`.

The bundled atlas is derived from [Natural Earth's 1:50m Admin 0 countries
(version 5.1.1)](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/).
The data is [public domain](https://www.naturalearthdata.com/about/terms-of-use/).
To regenerate it, extract the archive and run the following from `french/`
with Mapshaper installed.

```sh
mapshaper /path/to/ne_50m_admin_0_countries.shp \
  -each 'code = ISO_A2_EH === "-99" || (ISO_A2_EH === "AU" && ADM0_A3 !== "AUS") ? ADM0_A3 : ISO_A2_EH' \
  -filter-fields code -rename-layers countries \
  -o format=topojson id-field=code quantization=1000000 src/quiz/maps/world-countries.json
```

## Extending the model

Keep the catalog independent of how a practice session selects questions.
For example, a session could choose World capitals, then select just the
flag clue on each question. A flag-only variant needs neutral wording such
as “What is the capital of this country?” so the hidden name stays hidden.

| Future need | Change |
| --- | --- |
| Similar flags or related topics | Add directed links with a relation and target question ID. A Slovenia flag question could link to similar flags and to Slovenia's capital and location questions. Resolve IDs through the catalog and deduplicate visited IDs when traversing links. |
| Optional or combined clues | Add image and map kinds alongside text. Select by clue ID before rendering, skip unsupported combinations, and keep at least one clue. Supply accessible alternatives that preserve the task. |
| Multiple choice or image selection | Add a choice answer kind with stable option IDs and text or image content. Grade the selected ID independently of display order. |
| Map taps or drag and drop | Add answer kinds with their own response types, controls and pure graders. Use coordinates relative to the displayed image for regions, or item-to-target ID pairs for drops. Provide keyboard controls. |

These are extension points. The proof of concept has no relationship graph,
session builder or server. If the catalog moves to JSON or an API, validate
IDs, links, clue combinations and accepted answers when loading it.

## History quizzes

### US presidents

Choose **Presidents** under **History** and select a direction. Replay keeps
the same direction. History and Random all can draw either direction, but
exclude the reverse of a question already drawn in the round.

- **Dates to president** shows the full dates in office. A surname works
  when it identifies one person across the whole catalog. Use a full name
  for shared surnames, including W or HW to distinguish the two Bushes.
- **President to years** asks about one term at a time, with the president and
  three events always visible as clues. For example, Barack Obama’s first and
  second terms are separate questions. Spin the half wheel, then tap the seal
  or a year on the rim to submit; after the answer, continue from the wheel panel.

Each entry in `src/quiz/history/presidents.ts` covers one continuous period
in office and holds the start date and three event clues for each term.
Cleveland and Trump each have two entries. Each clue describes a specific
event within its term, including for terms that ended early.
The next president’s start date closes the preceding entry. Progress uses each
term’s start date, so separate terms are mastered independently.
The boundaries between consecutive terms follow the [Senate's inaugural history](https://www.inaugural.senate.gov/past-inaugural-ceremonies/).

Dates follow the [National Archives list](https://www.archives.gov/research/census/presidents)
with succession dated to the predecessor’s death where the oath came later,
as in the Miller Center timelines for
[Tyler](https://millercenter.org/president/john-tyler/key-events),
[Fillmore](https://millercenter.org/president/millard-fillmore/key-events)
and [Arthur](https://millercenter.org/president/chester-arthur/key-events).
References for events include the [Miller Center presidential biographies](https://millercenter.org/president),
[Harrison’s proclamation calling Congress into session](https://www.presidency.ucsb.edu/documents/proclamation-45-b-convening-extra-session-the-congress)
and the [order on the Paris Agreement](https://www.whitehouse.gov/presidential-actions/2025/01/putting-america-first-in-international-environmental-agreements/).
Sources for the shorter terms also include the National Park Service account of
[Lincoln’s visit to Richmond](https://www.nps.gov/rich/learn/historyculture/lincvisit.htm),
the Library of Congress account of [Taft taking office as civil governor](https://tile.loc.gov/storage-services/service/rbc/lcrbmrp/t2420/t2420.pdf#page=9),
and the State Department records of Roosevelt’s [Yalta conference](https://history.state.gov/milestones/1937-1945/yalta-conf),
[meeting with King Abdulaziz](https://history.state.gov/historicaldocuments/frus1945v08/d2)
and [selection of UN conference delegates](https://history.state.gov/historicaldocuments/frus1945v01/d17).

### Headlines

Choose **Headlines** on the quiz page or open `/quiz/history.html`.
Each round draws up to ten distinct years. For each question, the player sees
three randomly chosen headlines about events in one year. An exact guess
earns a point. Submitting a blank answer reveals the year without awarding a point.

Choose **Timeline** or open `/quiz/timeline.html` to put five events from
different years in chronological order. Drag or tap events into the timeline,
earliest first, then reveal the years to see how many landed in the right
position. Events can also be selected and placed with a keyboard.

The headlines in `src/quiz/history/headlines.ts` are original summaries.
Use the year of the specific event named, distinguishing, for example, a
film's premiere from its Oscar win. Keep five to ten distinct clues for
each year from 1800 through 2026 and avoid giving away the year in the text.
Tests check coverage, uniqueness and selection. Dates need editorial review.

References used for spot checks include the annual event timelines
(e.g. [1800](https://en.wikipedia.org/wiki/1800)), NZ History’s
[constitutional timeline](https://nzhistory.govt.nz/politics/milestones),
[shipping history](https://nzhistory.govt.nz/page/first-shipment-frozen-meat-leaves-nz)
and [Bastion Point history](https://nzhistory.govt.nz/occupation-bastion-point-begins).
For 2026 see [NASA](https://www.nasa.gov/mission/artemis-ii/),
[the ECB](https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.pr260101~c830245e42.en.html),
[the Academy](https://www.oscars.org/oscars/ceremonies/2026),
[the IOC](https://www.olympics.com/ioc/news/ioc-president-s-speech-milano-cortina-2026-olympic-winter-games-closing-ceremony)
and [FIFA](https://gpcustomersupportfwc2026.tickets.fifa.com/hc/en-gb/articles/28783291386653-1-When-and-where-is-the-FIFA-World-Cup-2026-being-held).
