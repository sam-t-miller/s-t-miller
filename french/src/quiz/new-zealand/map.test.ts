import { geoContains, geoPath } from 'd3-geo';
import type { Polygon } from 'geojson';
import { describe, expect, it } from 'vitest';
import { gradeTypedAnswer } from '../grade';
import { allQuizQuestions, chooseQuizQuestions, newZealandQuestions } from '../questions';
import { locate, nzProjection } from './map';
import { land, lakes } from './map.json';

describe('New Zealand geography', () => {
  it('includes the top 100 urban areas and all five landmark types in the quiz pools', () => {
    const questions = chooseQuizQuestions(500, Math.random, 'new-zealand');
    expect(questions).toEqual(expect.arrayContaining([...newZealandQuestions]));
    expect(new Set(questions.map(question => question.id)).size).toBe(questions.length);
    const towns = questions.filter(question => question.clues[0].text === 'Which town or city is marked?');
    expect(towns).toHaveLength(100);
    expect(towns.map(question => question.answer.accepted[0])).toEqual(expect.arrayContaining(['Auckland', 'Kihikihi']));
    for (const kind of ['mountain pass', 'mountain', 'mountain range', 'national park', 'lake']) {
      expect(questions.some(question => question.clues[0].text === `Which ${kind} is marked?`)).toBe(true);
    }
    for (const category of ['random', 'geography']) {
      expect(chooseQuizQuestions(allQuizQuestions.length, Math.random, category)).toEqual(expect.arrayContaining(questions));
    }
  });

  it('accepts familiar alternatives and unaccented names', () => {
    const answer = (name: string) => newZealandQuestions.find(q => q.answer.accepted[0] === name)!.answer;
    expect(gradeTypedAnswer(answer('Whangārei'), ' whangarei ')).toBe(true);
    expect(gradeTypedAnswer(answer('Lake Taupō'), 'taupo')).toBe(true);
    expect(gradeTypedAnswer(answer('Aoraki / Mount Cook'), 'Mt Cook')).toBe(true);
    expect(gradeTypedAnswer(answer('Aoraki / Mount Cook'), 'Aoraki')).toBe(true);
    expect(gradeTypedAnswer(answer('Aoraki / Mount Cook'), 'Ruapehu')).toBe(false);
  });

  it('partitions the catalog into Easy, Medium and Hard and includes every place in All', () => {
    const easy = chooseQuizQuestions(500, () => 0, 'new-zealand', {}, 'easy');
    const medium = chooseQuizQuestions(500, () => 0, 'new-zealand', {}, 'medium');
    const hard = chooseQuizQuestions(500, () => 0, 'new-zealand', {}, 'hard');
    const all = chooseQuizQuestions(500, () => 0, 'new-zealand', {}, 'all');

    expect(easy.map(question => question.answer.accepted[0])).toEqual([
      'Auckland', 'Christchurch', 'Wellington', 'Hamilton', 'Dunedin', 'Rotorua', 'Taupō', 'Lake Taupō',
    ]);
    expect(hard.map(question => question.answer.accepted[0])).toEqual([
      'Kumeū-Huapai',
      'Beachlands-Pine Harbour',
      'Waitara',
      'Stratford',
      'Tuakau',
      'Carterton',
      'Ōmokoroa',
      'Woodend',
      'Marton',
      'Ngongotahā',
      'Ōtaki',
      'Ōpōtiki',
      'Waipukurau',
      'Kaikohe',
      'Wairoa',
      'Putāruru',
      'Tūrangi',
      'Te Kauwhata',
      'Kihikihi',
    ]);
    expect(medium).toHaveLength(120);
    expect(all).toEqual(newZealandQuestions);
    expect(new Set([...easy, ...medium, ...hard])).toEqual(new Set(all));
  });

  it('keeps every dot safely inside a frame showing at least a third of a main island', () => {
    const islands: Polygon[] = land.slice(0, 2).map(ring => ({ type: 'Polygon', coordinates: [ring] }));
    const full = geoPath(nzProjection());
    for (const question of newZealandQuestions) {
      const { x, y, frame } = locate(question.nzLocation!);
      const [left, top, width, height] = frame;
      const margin = Math.min(x - left, left + width - x, y - top, top + height - y);
      expect(margin, question.id).toBeGreaterThan(20);
      const visible = geoPath(nzProjection().clipExtent([[left, top], [left + width, top + height]]));
      const fraction = Math.max(...islands.map(island => visible.area(island) / full.area(island)));
      expect(fraction, question.id).toBeGreaterThanOrEqual(1 / 3);
    }
  });

  it('marks each lake on water', () => {
    for (const question of newZealandQuestions.filter(q => q.id.startsWith('nz-lake-'))) {
      expect(lakes.some(ring => geoContains({ type: 'Polygon', coordinates: [ring] }, question.nzLocation!)), question.id).toBe(true);
    }
  });
});
