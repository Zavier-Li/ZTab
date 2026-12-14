import { POSITIONS, type ScoreDraft } from './types.ts';

export const roles = ['PM', 'DPM', 'LO', 'DLO', 'MG', 'GW', 'MO', 'OW'] as const;
export const order = ['PM', 'LO', 'DPM', 'DLO', 'MG', 'MO', 'GW', 'OW'] as const;
export const rubric = {
  speaker: [
    ['论证与因果分析', 'Analysis & mechanisms', 35],
    ['交锋与回应', 'Engagement', 25],
    ['影响比较', 'Weighing', 20],
    ['角色履行', 'Role fulfilment', 10],
    ['结构与清晰度', 'Clarity & structure', 10],
  ],
  team: [
    ['核心论证成立度', 'Case strength', 30],
    ['关键争点胜负', 'Clash resolution', 30],
    ['独立贡献', 'Distinct contribution', 25],
    ['协作与一致性', 'Coherence', 15],
  ],
} as const;

export interface Entry { marks: number[]; reason: string; quote: string }
export interface Review {
  speaker: Record<string, Entry>;
  team: Record<string, Entry>;
}
export interface Debate { motion: string; speeches: Record<string, string>; english: boolean }

export function validateDebate(data: Debate) {
  if (typeof data?.motion !== 'string' || !data.motion.trim() ||
      roles.some(r => typeof data.speeches?.[r] !== 'string' || !data.speeches[r].trim()))
    throw Error('Include a motion and all eight speeches.');
}

function score(entries: Entry[], kind: keyof Review) {
  // Average two 0–10 assessments before mapping to the tournament scale.
  const points = rubric[kind].reduce((sum, [, , weight], i) =>
    sum + weight * (entries[0].marks[i] + entries[1].marks[i]), 0);
  return kind === 'speaker' ? 60 + points / 50 : points / 20;
}

export function adjudicate(data: Debate, reviews: [Review, Review]) {
  validateDebate(data);
  const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();
  function assess(kind: keyof Review, id: string, sources: string[]) {
    const entries = reviews.map(review => {
      const entry = review?.[kind]?.[id];
      if (!Array.isArray(entry?.marks) || entry.marks.length !== rubric[kind].length ||
          entry.marks.some(n => !Number.isInteger(n) || n < 0 || n > 10) ||
          typeof entry.reason !== 'string' || !entry.reason.trim())
        throw Error(`${id} · Invalid rubric or missing rationale`);
      if (typeof entry.quote !== 'string' || !entry.quote.trim() ||
          !sources.some(r => normalize(data.speeches[r]).includes(normalize(entry.quote))))
        throw Error(`${id} · Unverified quote`);
      return entry;
    });
    return { id, entries, score: score(entries, kind) };
  }
  const speakers = roles.map(r => assess('speaker', r, [r]));
  const teams = POSITIONS.map((p, i) => ({
    ...assess('team', p, roles.slice(i*2, i*2+2)), index: i,
  })).sort((a,b) => b.score - a.score);
  const ranks = POSITIONS.map((_, i) => {
    const team = teams.find(t => t.index === i)!;
    return teams.filter(t => t.score === team.score).length > 1 ? '' : String(teams.indexOf(team)+1);
  });
  return { teams, speakers, ranks };
}

export function officialDraft(scores: number[], ranks: string[]): ScoreDraft {
  if ([...ranks].sort().join() !== '1,2,3,4') throw Error('Invalid ranking');
  return { judgeId: 'official', ranks, quick: ranks.join(''),
    score1: POSITIONS.map((_,i) => scores[i*2].toFixed(2)),
    score2: POSITIONS.map((_,i) => scores[i*2+1].toFixed(2)) };
}
