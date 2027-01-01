import { expect, type Page } from '@playwright/test';
import { countryNames } from '../src/quiz/country-regions';
import { maoriAnswerOptions } from '../src/quiz/maori-course';
import type { RandomQuizQuestion } from '../src/quiz/random-questions';

export async function answer(page: Page, question: RandomQuizQuestion, miss: boolean | 'partial' = false) {
  if (question.kind === 'population' || question.kind === 'timeline') {
    const population = question.kind === 'population';
    const choices = population
      ? [...question.countries].sort((a, b) => a.correctRank - b.correctRank).map(country => countryNames[country.code])
      : [...question.events].sort((a, b) => a.year - b.year).map(event => event.title);
    if (miss === 'partial') [choices[0], choices[1]] = [choices[1], choices[0]];
    else if (miss) choices.push(choices.shift()!);
    const tray = page.getByRole('group', { name: population ? 'Countries' : 'Events' });
    for (const [index, choice] of choices.entries()) {
      await tray.getByRole('button', { name: choice, exact: true }).press('Enter');
      await page.locator(`[data-rank="${index + 1}"]`).press('Space');
    }
    await page.getByRole('button', { name: population ? 'Submit answer' : 'Reveal the years' }).click();
    return;
  }
  if (question.kind === 'country-finder') {
    if (miss) {
      await page.getByRole('button', { name: /Ocean/ }).press('Space');
      return;
    }
    for (const code of question.targets) await page.locator(`[data-country="${code}"]`).press('Enter');
    return;
  }
  if (question.kind === 'history' || (question.kind === 'typed' && question.question.termRange)) {
    if (question.kind === 'history' && miss) {
      await page.getByRole('combobox', { name: 'Jump to year' }).selectOption(String(question.year === 1800 ? 1801 : question.year - 1));
      await page.getByRole('button', { name: 'Check year' }).click();
      return;
    }
    const slider = page.getByRole('slider');
    const target = question.kind === 'history' ? question.year : question.question.termRange![0];
    const step = question.kind === 'history' ? 10 : 6;
    let remaining = target - Number(await slider.getAttribute('aria-valuenow'));
    while (Math.abs(remaining) >= step) {
      await slider.press(remaining > 0 ? 'PageUp' : 'PageDown');
      remaining -= Math.sign(remaining) * step;
    }
    for (let i = 0; i < Math.abs(remaining); i++) await slider.press(remaining > 0 ? 'ArrowRight' : 'ArrowLeft');
    if (question.kind === 'history') await page.getByRole('button', { name: 'Check year' }).click();
    else await slider.locator('.seal').press('Enter');
    return;
  }
  const recall = question.kind === 'typed' ? question.question.elementRecall : undefined;
  const label = recall ? recall.direction === 'symbol-to-name' ? 'Element name' : 'Chemical symbol' : 'Your answer';
  const input = page.getByRole('textbox', { name: label });
  if (miss && recall) await input.fill('Wrong answer');
  else if (miss) await expect(input).toHaveValue('');
  else await input.fill(question.kind === 'maori'
    ? maoriAnswerOptions(question.word, question.direction)[0]
    : question.question.answer.accepted[0]);
  await page.getByRole('button', { name: 'Check answer' }).click();
}
