import { expect, it } from 'vitest';
import { adjudicate, officialDraft, roles, validateDebate } from '../adjudication';
import { POSITIONS } from '../types';

const data = { motion: 'Motion', english: true,
  speeches: Object.fromEntries(roles.map(id => [id, 'Speech from ' + id])) };
function review() {
  const entries = (ids: readonly string[], size: number) => Object.fromEntries(ids.map((id,i) =>
    [id, { marks: Array<number>(size).fill(i+1), reason: 'Comparison', quote: data.speeches[size===4 ? roles[i*2] : id] }]));
  return { speaker: entries(roles,5), team: entries(POSITIONS,4) };
}
it('averages rubric weights and keeps scores in roster order', () => {
  const second = review();
  second.speaker.PM.marks[0] = 9;
  const result = adjudicate(data,[review(),second]);
  expect(result.teams.map(t => t.score)).toEqual([40,30,20,10]);
  const draft = officialDraft(result.speakers.map(s => s.score),result.ranks);
  expect(draft.quick).toBe('4321');
  expect(draft.score1).toEqual(['69.60','72.00','80.00','88.00']);
});
it('leaves tied places for review', () => {
  const a = review();
  a.team.CG.marks.fill(4);
  expect(adjudicate(data,[a,a]).ranks).toEqual(['4','3','','']);
});
it('rejects missing speeches, incorrect attribution and invalid marks', () => {
  expect(() => validateDebate({...data,speeches:{}})).toThrow();
  const a = review();
  a.team.OG.quote = data.speeches.OW;
  expect(() => adjudicate(data,[a,review()])).toThrow(/OG/);
  a.speaker.PM.marks[0] = 11;
  expect(() => adjudicate(data,[a,review()])).toThrow(/PM/);
});
