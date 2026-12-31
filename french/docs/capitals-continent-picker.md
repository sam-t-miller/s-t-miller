# Region picker for Capitals and Guess the country

Try the shared setup in the [interactive prototype](../home/previews/capitals-continents.html). Switch quizzes at the top. Both use the current 197 countries with separate sample revision flags. Start quiz shows a representative capital prompt or a country highlighted on a map.

## Proposed flow

- Open **Capitals** or **Guess the country** from Geography. Both quizzes open the same picker with **Whole world** selected. Tap a land area on the unlabelled map or pick a region from the buttons below. The buttons also cover small areas that are harder to select on a phone.
- The picker includes North America, Central America, South America, Europe, Africa, Asia, Central Asia, and Oceania. Central America covers the seven countries from Belize and Guatemala through Panama. The Caribbean stays with North America. Central Asia covers Kazakhstan, Kyrgyzstan, Tajikistan, Turkmenistan, and Uzbekistan. Each region has its own pool.
- Use the round submenu to choose **All capitals** or **All countries**, or **Flagged only**. Changing the region preserves the selected mode. Whole world is available in either mode.
- Show the pool size for both modes and the length of the next round. Draw up to ten eligible questions. When a region has no flagged questions in the selected quiz, explain why Start quiz is disabled and allow the player to switch mode or region. Try Oceania in Capitals or Africa in Guess the country to see this state.
- Use the region buttons for keyboard and screen-reader interaction. Announce the region, mode, and round length on change. Focus the setup heading on entry and the first prompt when the round starts. Return focus to the quiz tile when leaving setup.

## Production integration

1. Add a shared region setup next to the New Zealand and Presidents branches in [Quiz.svelte](../src/quiz/Quiz.svelte). Route both quiz tiles and both modes of their existing revision sheets through setup, initialized to Whole world and the chosen mode. Use the existing revision flags from the quiz store. Play again should reuse the previous selection, and Change region should reopen the picker.
2. Add one explicit ISO country-code-to-region mapping. Use the country-code join from [capitals.ts](../src/quiz/capitals.ts) and [flags.ts](../src/quiz/flags.ts) for both Capitals and Guess the country. Keep the existing question IDs so revision flags, scoring, and progress history still match. The prototype puts Russia in Europe, and Cyprus, Türkiye, and the Caucasus countries in Asia. Include countries that disappear at world-map scale in the region data. Antarctica has no eligible questions.
3. Add an optional geography scope to the question picker in [questions.ts](../src/quiz/questions.ts). Filter by quiz category, region, and flagged ID set before sampling. Preserve weighting and recent-question handling. Keep the existing history key for Whole world and add a region suffix for scoped rounds. Daily Quiz and Geography Random retain their existing entry points and eligibility.
4. Reuse the bundled world atlas, quiz controls, and country map prompt. Use the same live pool logic for counts and sampling, including progress weights that can make questions unavailable in normal mode. Keep the region buttons available if map artwork fails to load, and package setup with the offline quiz.

## Acceptance checks for implementation

- Whole world uses the original pool for both quizzes. Each question belongs to exactly one region and can be reached by selecting that region or Whole world. Central America and Central Asia are available on the map and in the region buttons.
- Flagged only is selected through the round submenu. Pressing or holding a map area or region button leaves the selected mode as it was. Flags from another quiz or region cannot enter the round. Check empty pools, one-question pools, and pools larger than ten. Saved flags arriving while setup is open refresh the count and Start button.
- Check touch, mouse, and keyboard at narrow and wide sizes, including focus order and the highlight for small regions. Verify Play again, Change region, and both quizzes’ existing prompt, scoring, and retry flows.
