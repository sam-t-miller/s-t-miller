# Geography quiz proof of concept

From `french/`, run `pnpm dev:quiz` and open the printed `/quiz/` URL.
Try Auckland, then Wellington. The first answer invites a retry, the second
offers replay. Refreshing starts over. The quiz runs in the browser with
bundled answers, so it suits self-study and provides no protection against
looking up answers.

`pnpm build` builds the French app and the quiz separately. Pages stages
`src/quiz/dist/` at `/quiz/`. Use `pnpm preview:quiz` to preview that build.
Run `pnpm check`, `pnpm test` and, after building, `pnpm test:visual`.

## What ships

- `src/quiz/questions.ts` defines one question with a stable ID. Its category
  (World capitals) belongs to a metacategory (Geography). Labels can change
  without invalidating IDs.
- The question supplies an ordered list of clues and a separate answer
  specification. The country-name clue includes the complete question.
  The landscape is decorative and carries no information needed for grading.
- `Quiz.svelte` renders the clues and owns the current attempt. `grade.ts`
  compares a typed response to the accepted answers. The first accepted
  spelling is the one shown after success. Case and extra whitespace are
  ignored. Spelling and accents matter.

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
session builder, additional input modes, persistence or server. If the catalog
moves to JSON or an API, validate IDs, links, clue combinations and accepted
answers when loading it.
