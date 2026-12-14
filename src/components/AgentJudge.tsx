import { useState } from 'react';
import { Scale } from 'lucide-react';
import { getLanguage } from '@/lib/i18n';
import { POSITIONS, type ScoreDraft, type Team } from '@/lib/types';
import { type adjudicate, officialDraft, roles, rubric } from '@/lib/adjudication';
import { download, errorText } from '@/lib/utils';
import { Button } from './ui/button';

type Report = ReturnType<typeof adjudicate> & { model: string; date: string };

async function submit(path: string, body: string | File) {
  const response = await fetch('/api/' + path, {
    method: 'POST', body, headers: { 'X-ZTab': 'judge',
      ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } :
        { 'X-Extension': body.name.split('.').pop()! }) },
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

export function AgentJudge({ teams, apply, disabled, venue }: {
  teams: Team[]; apply: (draft: ScoreDraft) => void; disabled: boolean; venue: string;
}) {
  const english = getLanguage() === 'en';
  const label = (zh: string, en: string) => english ? en : zh;
  const [motion, setMotion] = useState('');
  const [speeches, setSpeeches] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState('');
  const [report, setReport] = useState<Report>();
  const [ranks, setRanks] = useState<string[]>([]);
  const [swaps, setSwaps] = useState<boolean[]>(teams.map(() => false));
  const count = roles.filter(r => speeches[r]?.trim()).length;
  const input = { motion, speeches, english };
  function edit(values: Record<string,string>) {
    setJob('');
    setReport(undefined);
    setSpeeches(old => ({ ...old, ...values }));
  }
  async function upload(id: string, file: File) {
    setPending(old => [...old, id]);
    setError('');
    try {
      const text = /\.txt$/i.test(file.name) ? await file.text() : (await submit('asr', file)).text;
      edit({ [id]: text });
    } catch (e) { setError(old => old + ' ' + id + ' · ' + errorText(e)); }
    finally { setPending(old => old.filter(r => r !== id)); }
  }
  async function judge() {
    setBusy(true);
    setError('');
    setReport(undefined);
    try {
      const result = await submit('judge', JSON.stringify({ ...input, job }));
      if (result.job) {
        if (job) setError(label('等待两份裁判报告','Waiting for both reports'));
        setJob(result.job);
        return;
      }
      setJob('');
      setReport(result);
      setRanks(result.ranks);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  function speakerIndex(i: number) { return swaps[Math.floor(i/2)] ? i ^ 1 : i; }
  function name(i: number) {
    const t = teams[Math.floor(i/2)];
    return (speakerIndex(i)%2 ? t.speaker2 : t.speaker1) || label('辩手 ', 'Speaker ') + (speakerIndex(i)%2+1);
  }
  function assessment(item: Report['teams'][number] | Report['speakers'][number], kind: keyof typeof rubric) {
    return <details className="py-2 text-sm">
      <summary className="cursor-pointer">{item.id} · {'index' in item ? teams[item.index].name : name(roles.findIndex(r => r === item.id))}
        <strong className="ml-3">{item.score.toFixed(2)}</strong></summary>
      {item.entries.map((entry,i) => <div key={i} className="mt-2 border-l-2 border-border pl-3">
        <b>#{i+1} · {rubric[kind].map((d,j) => d[+english] + ' ' + entry.marks[j]).join(' / ')}</b>
        <p>{entry.reason}</p><q className="subtle">{entry.quote}</q>
      </div>)}
    </details>;
  }
  return <details className="border-t border-border p-4 text-sm" onKeyDown={e => e.stopPropagation()}>
    <summary className="cursor-pointer"><Scale className="inline mr-2" size={17}/>{label('Agent 裁判', 'Agent judge')} · {count}/8</summary>
    <p className="subtle my-3">{label('默认本地转写，辩题和角色稿保存到 output/judging 供 Codex 评审。若已配置外部服务，选音频即上传，开始评审时发送全文。切换页面前请导出。', 'Local ASR and Codex jobs in output/judging by default. Configured services receive audio on selection and transcripts on review. Export before leaving.')}</p>
    <details className="mb-3"><summary className="cursor-pointer">{label('统一量表与计分规则', 'Rubric and scoring')}</summary>
      {(['team','speaker'] as const).map(k => <p key={k}>{k === 'team' ? label('队伍','Team') : label('个人','Speaker')} · {rubric[k].map(d => d[+english]+' '+d[2]+'%').join(' / ')}</p>)}
      {label('各项 0–10 分，0 缺失，5 基本达标，8 扎实，10 卓越。两次评审取加权均值，队分乘 10，个人分乘 4 加 60。', 'Each mark ranges from 0 (absent) through 5 (competent) and 8 (strong) to 10 (exceptional). Two reviews averaged with weights. Team ×10, speaker ×4 +60.')}
    </details>
    <fieldset disabled={busy} className="min-w-0">
      <label>{label('辩题及背景','Motion and context')}<textarea className="w-full" value={motion} onChange={e => { setMotion(e.target.value); setReport(undefined); setJob(''); }}/></label>
      <p className="my-2">{label('按角色粘贴或上传 TXT / 音频。整队稿可放入第一栏，将光标放在第二位发言起点后点击拆分。', 'Paste or upload TXT / audio by role. For team input, place the cursor at the second speech in the first box and split.')}</p>
      {teams.map((team,i) => <div key={team.id} className="py-3 border-t border-border">
        <b>{POSITIONS[i]} · {team.name}</b>
        <Button size="sm" variant="ghost" onClick={() => setSwaps(swaps.map((v,j) => j===i ? !v : v))}>{label('互换辩手姓名','Swap names')}</Button>
        <div className="grid gap-3 md:grid-cols-2">
          {roles.slice(i*2,i*2+2).map((id,j) => {
            const next = roles[i*2+1];
            const key = 'speech-' + team.id + '-' + id;
            return <div key={id} className="min-w-0">
              <label htmlFor={key}>{id} · {name(i*2+j)}</label>
              <textarea id={key} className="w-full" rows={4} value={speeches[id] ?? ''} disabled={pending.includes(id)} onChange={e => edit({[id]: e.target.value})}/>
              <div className="flex gap-2 flex-wrap items-center">
                <input className="max-w-full" type="file" aria-label={id} accept=".txt,audio/*,.m4a,.webm" disabled={pending.includes(id)} onChange={e => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file && (!speeches[id] || confirm(label('替换已有转录稿？','Replace transcript?')))) void upload(id,file);
                }}/>
                {pending.includes(id) && <span role="status">{label('转录中…','Transcribing…')}</span>}
                {!j && !speeches[next] && speeches[id] && <Button size="sm" variant="outline" disabled={!!pending.length} onClick={() => {
                  const split = (document.getElementById(key) as HTMLTextAreaElement).selectionStart;
                  const text = speeches[id];
                  if (text.slice(0,split).trim() && text.slice(split).trim()) edit({[id]: text.slice(0,split), [next]: text.slice(split)});
                  else setError(label('请先在两段发言之间放置光标','Place the cursor between speeches.'));
                }}>{label('在光标处拆分','Split at cursor')}</Button>}
              </div>
            </div>;
          })}
        </div>
      </div>)}
    </fieldset>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || !!pending.length || count !== 8 || !motion.trim()} onClick={judge}>{busy ? label('处理中…','Processing…') : job ? label('读取裁判报告','Load reviews') : label('开始双轮评审','Run two reviews')}</Button>
      <Button variant="outline" onClick={() => void download(JSON.stringify({ venue, input, rubric, report, ranks, roster: roles.map((role,i) => ({role, name:name(i),team:teams[Math.floor(i/2)].name})) },null,2),venue+'-BP.json','application/json').catch(e => setError(errorText(e)))}>{label('导出全文与评审','Export transcripts and reviews')}</Button>
    </div>
    {job && <div className="my-3 p-4 bg-[var(--soft)] rounded-xl">
      <b>{label('把下面这句话发给本项目的 Codex，完成后点击「读取裁判报告」。','Send this to Codex in this project, then click Load reviews.')}</b>
      <p className="select-all mt-2" data-job={job}>{label('请按 AGENTS.md 启动两位独立子裁判评审任务 ', 'Follow AGENTS.md and spawn two independent judges for job ')}{job}</p>
    </div>}
    {error && <p role="alert" className="compact-score-error break-words">{error}</p>}
    {report && <div className="mt-4 break-words">
      <strong>{label('排名与个人分 · 展开查看依据','Ranking and speaker scores · expand for evidence')} · {report.model}</strong>
      {report.ranks.includes('') && <p>{label('队分相同，请核对争点后指定并列队伍的名次。','Resolve tied teams after reviewing the clashes.')}</p>}
      <div className="grid gap-3 my-4 md:grid-cols-2">
      {report.teams.map((team,i) => <div key={team.id} className="rounded-xl border border-border p-4">
        {report.ranks[team.index] ? <b className="text-primary text-lg">#{i+1}</b> : <select aria-label={team.id} value={ranks[team.index]} onChange={e => setRanks(ranks.map((v,j) => j===team.index ? e.target.value : v))}>
          <option value="">—</option>{report.teams.map((t,k) => t.score===team.score && <option key={k}>{k+1}</option>)}</select>}
        {assessment(team,'team')}
        {assessment(report.speakers[2*team.index],'speaker')}
        {assessment(report.speakers[2*team.index+1],'speaker')}
      </div>)}
      </div>
      <Button disabled={disabled || !!pending.length || [...ranks].sort().join() !== '1,2,3,4'} onClick={() => {
        if (confirm(label('确认将排名和八位辩手分数写入本场正式成绩？已有正式成绩将被覆盖。','Replace official results with these ranks and eight scores?')))
          apply(officialDraft(roles.map((_,i) => report.speakers[speakerIndex(i)].score), ranks));
      }}>{label('确认写入正式成绩','Apply official results')}</Button>
    </div>}
  </details>;
}
