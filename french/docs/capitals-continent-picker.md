# Capitals quiz continent picker

[Open the interactive prototype](../home/previews/capitals-continents.html). The preview uses the current 197 capitals and example revision flags. Start quiz shows a sample first question in the chosen scope. Use Oceania to try the empty flagged state.

## Proposed flow

- Open **Capitals** from Geography to see a world map and round setup. **Whole world** is selected by default. Pick one of six continents by pressing its label or land area. The Americas are separate, with Central America and the Caribbean grouped under North America.
- Choose **All capitals** or **Flagged only**. Holding a continent for 500 ms selects it and switches to Flagged only. Changing the region after that preserves the mode so another flagged pool is one tap away. Whole world also works with Flagged only.
- Show the pool size for both modes and the length of the next round. Draw up to ten eligible questions. In flagged mode, a region with zero saved questions shows an empty-state message and disables Start quiz. Switching mode or region immediately updates the pool.
- Use the same continent label buttons for keyboard and screen-reader interaction. Provide the visible Flagged only button as the keyboard and single-tap equivalent to a hold. Announce the new region, mode, and round length. Cancel a pending hold when the pointer moves, leaves, or the browser takes over scrolling.
- Put focus on the setup heading when entering setup and on the first question after Start quiz. If the player goes back from setup, focus the Capitals tile again.

## Production integration

1. Add a Capitals setup branch next to the existing New Zealand and Presidents branches in [Quiz.svelte](../src/quiz/Quiz.svelte). Route normal Capitals entry and both modes in the existing tile sheet through setup, initialized to Whole world and the chosen mode. Use the existing revision flags from the quiz store. On the results screen, Play again should reuse the current setup and Change region should return to it.
2. Add one explicit ISO country-code-to-continent mapping for all bundled capitals. Use the country-code join already built from [capitals.ts](../src/quiz/capitals.ts) and [flags.ts](../src/quiz/flags.ts) when creating capital questions. Keep the existing question IDs so revision flags, scoring, and progress history still match. Use a single home region for each country. The prototype puts Russia in Europe, and Cyprus, Türkiye, and the Caucasus countries in Asia. Small countries need a quiz assignment even if their boundaries disappear at world-map scale. Antarctica has no eligible questions.
3. Add an optional Capitals scope to the question picker in [questions.ts](../src/quiz/questions.ts). Intersect the continent with the eligible Capitals questions and existing flagged ID set before sampling. Preserve question weighting and recent-question handling. Keep the current history key for Whole world and add a region suffix for scoped rounds. Direct setup should leave daily quiz, Geography Random, and other quiz categories on their existing paths.
4. Build the map component from the bundled world atlas and reuse the app’s quiz and revision controls. Use the same live pool logic for counts and sampling, including the progress-weight rules that can make questions unavailable in normal mode. Provide continent buttons even if map artwork fails to load, and keep setup available offline with the rest of the quiz.

## Acceptance checks for implementation

- Whole world still draws from the original Capitals pool. Each continent returns only questions assigned to it. Every current capital has exactly one assignment.
- Long press enters the same continent and mode as choosing the continent and then pressing Flagged only. The release causes no second activation. Scrolling, moving off the target, and browser pointer cancellation cancel a pending hold.
- A flagged question from a different continent or quiz category never enters a scoped revision round. Check empty pools, one-question pools, and pools larger than ten. Saved flags arriving while setup is open refresh the count and Start button.
- Check touch, mouse, and keyboard, including small screens, focus order, and reduced motion. Verify Play again, Change region, and the existing capital answers and retry flow.
