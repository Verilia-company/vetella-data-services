import {tracks,trackMatch,trackStatus,membership,latestSample,trackMembers,trackSamples,pinnedTasks,linkSteps,linkNote} from './tracks.js';
import {tasks,people,profile} from './workspace-data.js';

let justJoined;
function renderGuide(id){justJoined=id}
export function consumeJoin(){const id=justJoined;justJoined=undefined;return id}
const forum = id => '/workspace/community?item=' + encodeURIComponent('@track:' + id);
const courseLink = id => '/academy/' + id;

// What the Tracks page shows. Contributors see their own progress; admins see members and samples.
export function trackView(user, change, render) {
  const admin = user.role === 'admin';
  const run = async (action, input) => { await change(action, input);
    if(action==='track-join')renderGuide(input.track);
    render(); };
  if (admin) {
    const everyone = people().filter(p => p.role === 'contributor');
    return {admin, run, rows: tracks.map(t => {
      const members = trackMembers().filter(m => m.track === t.id).map(m => {
        const p = profile(m.email);
        return {email:m.email, name:p?.name || m.email, joined:m.joined, status:trackStatus(m.email, t.id),
          equipment:m.equipment.length + ' of ' + t.equipment.length + (m.checkedAt?' · checked':'')};
      });
      const suggested = everyone.filter(p => trackMatch(p, t.id) && !membership(p.email, t.id))
        .map(p => ({email:p.email, name:p.name || p.email}));
      const samples = trackSamples().filter(s => s.track === t.id).sort((a, b) => b.submitted.localeCompare(a.submitted)).map(s => ({
        id:s.id, name:s.name, email:s.email, status:s.status, submitted:s.submitted, feedback:s.feedback ?? '',
        score:s.score == null ? null : s.score + ' / ' + s.outOf,
        answers:t.sample.fields.filter(f => s.answers[f.key] != null && f.type !== 'quiz')
          .map(f => ({label:f.label, value:s.answers[f.key], link:f.type === 'link'})),
      }));
      return {id:t.id, title:t.title, summary:t.summary, forum:forum(t.id), members, suggested, samples,
        pinned:pinnedTasks(tasks(), t.id).length};
    })};
  }
  const me = profile(user.email) ?? {};
  return {admin, run, linkSteps, linkNote, rows: tracks.map(t => {
    const m = membership(user.email, t.id), last = latestSample(user.email, t.id);
    const attempts = trackSamples().filter(s => s.email === user.email && s.track === t.id).length;
    return {id:t.id, title:t.title, summary:t.summary, match:trackMatch(me, t.id), status:trackStatus(user.email, t.id),
      checked:!!m?.checkedAt||!!m?.equipment?.length,alerts:m?.announcements!==false,joined:!!m, forum:forum(t.id), pinned:pinnedTasks(tasks(), t.id).length,
      equipment:t.equipment.map(([id, label]) => ({id, label, checked:!!m?.equipment.includes(id)})),
      courses:t.courses.map(([id, title]) => ({id, title, href:courseLink(id)})),
      sample:{intro:t.sample.intro, passage:t.sample.passage, responses:t.sample.responses, fields:t.sample.fields},
      latest:last ? {status:last.status, feedback:last.feedback ?? '', submitted:last.submitted, score:last.score == null ? null : last.score + ' / ' + last.outOf} : null,
      canSubmit:!!m && last?.status !== 'Submitted' && last?.status !== 'Qualified' && attempts < 3,
      attemptsLeft:3 - attempts};
  })};
}
// Contributors without a Track get a prompt on the overview and profile.
export const needsTracks = user => user.role === 'contributor' && !trackMembers().some(m => m.email === user.email);
