# Region picker for Capitals and Guess the country

Both quizzes use the shared setup in [Quiz.svelte](../src/quiz/Quiz.svelte). The standalone [interactive prototype](../home/previews/capitals-continents.html) is still available for design review.

## Implemented flow

- Open **Capitals** or **Guess the country** from Geography. Both quizzes open the same picker with **Whole world** selected. Click anywhere on the unlabelled map. Land selects its region; ocean areas select the nearest region. The broad amber area has priority and selects Central America, including the Caribbean.
- The picker includes North America, Central America, South America, Europe, Africa, Asia, Central Asia, and Oceania. Central America includes Belize and Guatemala through Panama, plus the Caribbean. Central Asia covers Kazakhstan, Kyrgyzstan, Tajikistan, Turkmenistan, and Uzbekistan. A North America round also includes Central America questions. Region names remain available to keyboard and screen-reader users without a visible region list.
- Use the round submenu to choose **All capitals** or **All countries**, or **Flagged only**. Changing the region preserves the selected mode. Whole world is available in either mode.
- Show the pool size for both modes and the length of the next round. Draw up to ten eligible questions. When a region has no flagged questions in the selected quiz, explain why Start quiz is disabled and allow the player to switch mode or region. Try Oceania in Capitals or Africa in Guess the country to see this state.
- Use the keyboard-accessible region controls for screen-reader interaction. The map has no country labels; each map area selects its region without changing the question mode. Focus the setup heading on entry and return focus to the quiz tile when leaving setup.

## Implementation notes

- [GeographySetup.svelte](../src/quiz/GeographySetup.svelte) is shared by Capitals and Guess the country. Both quiz tiles open it, and flagged practice is selected in its round submenu. Restarting a round keeps its region.
- [geography-regions.ts](../src/quiz/geography-regions.ts) maps all eligible country codes to exactly one region. Russia is in Europe; Cyprus, Türkiye, and the Caucasus countries are in Asia. Antarctica has no quiz questions.
- [questions.ts](../src/quiz/questions.ts) applies category, region, progress, and flag filters before sampling. Counts and round selection use the same eligibility logic. Whole-world history keys remain unchanged, with a region suffix for scoped rounds. Daily Quiz and Geography Random keep their existing entry points.
- The menu uses the bundled world atlas and remains usable if map artwork fails to load.

## Acceptance checks for implementation

- Whole world uses the original pool for both quizzes. Each question belongs to exactly one region and can be reached by selecting that region or Whole world. Central America and Central Asia are available on the map. Clicks across the full map, including ocean space, select a region; clicks within the amber Central America and Caribbean area select Central America. A North America round includes both North America and Central America questions.
- Flagged only is selected through the round submenu. The Capitals and Guess the country tiles have no hold gesture for flags; pressing or holding a map area or region button leaves the selected mode as it was. Flags from another quiz or region cannot enter the round. Check empty pools, one-question pools, and pools larger than ten. Saved flags arriving while setup is open refresh the count and Start button.
- Check touch, mouse, and keyboard at narrow and wide sizes, including focus order and the highlight for small regions. Verify Play again, Change region, and both quizzes’ existing prompt, scoring, and retry flows.
