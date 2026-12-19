<script lang="ts">
  import type { Question } from '../questions';
  import whiteHouse from '../patches/presidents.svg';

  let { question }: { question: Question } = $props();
</script>

<div id="prompt" class="president-prompt" tabindex="-1">
  <div class="prompt-kicker"><span>★</span> Dates to president <span>★</span></div>
  <div class="seal">
    <img src={whiteHouse} alt="" />
    <span>United States</span>
  </div>
  <h1>Who was the US president?</h1>
  <div class="date-ticket">
    <span class="ticket-label">In office</span>
    <p class="dates">{question.clues[0].text}</p>
    <span class="ticket-edge" aria-hidden="true"></span>
  </div>
  <p class="prompt-note">Select the name that belongs to this chapter of history.</p>
</div>

<style>
  #prompt {
    display: grid;
    justify-items: center;
    margin: 0;
    color: #202e48;
    line-height: 1.3;
    text-align: center;
  }
  .prompt-kicker {
    display: flex;
    align-items: center;
    gap: .65rem;
    margin-bottom: clamp(.8rem, 3vh, 1.4rem);
    color: #8f312a;
    font: 750 .67rem/1.4 system-ui, sans-serif;
    letter-spacing: .18em;
    text-transform: uppercase;
  }
  .prompt-kicker span { font-size: .72rem; }
  .seal {
    display: grid;
    justify-items: center;
    gap: .15rem;
    margin-bottom: .75rem;
    color: #8f312a;
    font: 700 .57rem/1.2 system-ui, sans-serif;
    letter-spacing: .2em;
    text-transform: uppercase;
  }
  .seal img {
    display: block;
    width: clamp(5rem, 19vw, 7rem);
    aspect-ratio: 1.25;
    object-fit: contain;
    filter: sepia(.35) saturate(.72);
  }
  h1 {
    margin: 0;
    font: 500 clamp(1.65rem, 6vw, 2.3rem)/1.04 Georgia, serif;
    letter-spacing: -.04em;
    text-wrap: balance;
  }
  .date-ticket {
    position: relative;
    width: fit-content;
    max-width: 100%;
    margin-top: clamp(.9rem, 3vh, 1.5rem);
    padding: .6rem clamp(.8rem, 4vw, 1.35rem) .65rem;
    border: 1px solid #ae8e66;
    outline: 1px solid #ae8e6660;
    outline-offset: -4px;
    background: repeating-linear-gradient(113deg, #7c563306 0 1px, transparent 1px 5px), #fff7e4;
    box-shadow: 0 2px 0 #ad896044;
  }
  .ticket-label {
    color: #8f312a;
    font: 750 .59rem/1.2 system-ui, sans-serif;
    letter-spacing: .15em;
    text-transform: uppercase;
  }
  .dates {
    margin: .2rem 0 0;
    font: 700 clamp(1rem, 4vw, 1.32rem)/1.25 system-ui, sans-serif;
    font-variant-numeric: lining-nums tabular-nums;
    color: #202e48;
  }
  .ticket-edge {
    position: absolute;
    top: 50%;
    left: -.27rem;
    width: .5rem;
    aspect-ratio: 1;
    border: 1px solid #ae8e66;
    border-radius: 50%;
    background: #f7edda;
    transform: translateY(-50%);
  }
  .prompt-note {
    margin: .8rem 0 0;
    color: #536076;
    font: italic .9rem/1.35 Georgia, serif;
  }
  #prompt:focus-visible { outline: 2px solid #8f312a; outline-offset: 4px; }
  @media (max-height: 600px) {
    .prompt-kicker { margin-bottom: .25rem; }
    .seal { margin-bottom: .2rem; }
    .seal img { width: 3.3rem; }
    .date-ticket { margin-top: .5rem; padding-block: .35rem; }
    .prompt-note { margin-top: .4rem; }
  }
</style>
