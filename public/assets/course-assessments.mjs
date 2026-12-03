export function courseAssessments(course) {
  const final = {id:'final', title:course.assessmentTitle ?? 'Final assessment', questions:course.questions, lessonKey:course.assessmentLessonKey ?? '', version:course.examVersion ?? 0};
  const groups = [...(course.checkpoints ?? []), final];
  const order = course.assessmentOrder ?? [];
  return [...new Set([...order,...groups.map(group => group.id)])].map(id => groups.find(group => group.id === id)).filter(Boolean);
}

export function describeAssessments(course) {
  return courseAssessments(course).map(group=>({
    id:group.id, title:group.title, count:group.questions.length,
    version:group.version??0, lessonKey:group.lessonKey??'', optional:group.optional===true
  }));
}

export function requiredQuestionCount(meta) {
  return assessmentSpecs(meta).reduce((count,group)=>count+(group.optional?0:group.count),0);
}

export function hasPassingScore(result,group) {
  return group.count>0 && result?.version===group.version && result.score*5>=group.count*4;
}

export function assessmentSpecs(meta) {
  return meta.assessments ?? [{id:'final', title:'Final assessment', count:meta.questions, version:meta.examVersion ?? 0}];
}

export function assessmentProgress(record, meta) {
  const specs = assessmentSpecs(meta);
  const quizResults = {};
  for (const group of specs) {
    let result = record?.quizResults?.[group.id];
    if (!result && group.id === 'final' && (!record?.quizResults || specs.length === 1)) {
      result = {version:record?.examVersion ?? 0, score:record?.score};
    }
    if (result && result.version === group.version && Number.isInteger(result.score) && result.score >= 0 && result.score <= group.count) {
      quizResults[group.id] = {version:group.version,score:result.score};
    }
  }
  const required=specs.filter(group=>!group.optional);
  const score = required.every(group => quizResults[group.id]) ? required.reduce((total,group) => total + quizResults[group.id].score,0) : null;
  return {quizResults,score};
}

export function passedAssessments(record,meta) {
  const {quizResults} = assessmentProgress(record,meta);
  return assessmentSpecs(meta).every(group => group.optional || hasPassingScore(quizResults[group.id],group));
}

export function mergeAssessmentScores(a,b,meta) {
  const left = assessmentProgress(a,meta).quizResults;
  const right = assessmentProgress(b,meta).quizResults;
  for (const [id,result] of Object.entries(right)) {
    if (!left[id] || left[id].score < result.score) left[id] = result;
  }
  return assessmentProgress({quizResults:left},meta);
}
