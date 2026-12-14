import { readFileSync } from 'node:fs';
import { adjudicate } from '../src/lib/adjudication.ts';

const id = process.argv[2];
if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Usage: npm run judge -- <job-id>');
function read(name) {
  return JSON.parse(readFileSync(`output/judging/${id}/${name}.json`, 'utf8').replace(/^\uFEFF/, ''));
}
const result = adjudicate(read('task-a'), [read('a'), read('b')]);
console.table(result.teams.map(t => ({ position: t.id, score: t.score, rank: result.ranks[t.index] || 'tie' })));
console.table(result.speakers.map(s => ({ role: s.id, score: s.score })));
