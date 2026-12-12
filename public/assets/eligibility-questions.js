export const questionTypes={
  short:'Short answer',paragraph:'Paragraph',choice:'Multiple choice',checkboxes:'Checkboxes',dropdown:'Dropdown'
};
export const maxQuestions=12;
export const maxOptions=12;
export const isChoice=type=>['choice','checkboxes','dropdown'].includes(type);
export const questionFields=question=>typeof question==='string'?
  {prompt:question,type:'paragraph',required:true,options:[]}:question;
export const answerLimit=type=>type==='short'?300:2000;

export function saveQuestions(questions) {
  if(!Array.isArray(questions) || questions.length>maxQuestions)throw Error('Enter up to '+maxQuestions+' eligibility questions.');
  return questions.map(question=>{
    const {prompt,type,required,options=[]}=questionFields(question)??{};
    if(typeof prompt!=='string' || !prompt.trim() || prompt.trim().length>300)throw Error('Enter a question of up to 300 characters.');
    if(!Object.hasOwn(questionTypes,type) || typeof required!=='boolean')throw Error('Choose a valid question type and requirement.');
    if(type==='paragraph' && required)return prompt.trim();
    if(!isChoice(type))return {prompt:prompt.trim(),type,required};
    if(!Array.isArray(options) || options.length<2 || options.length>maxOptions ||
       options.some(option=>typeof option!=='string' || !option.trim() || option.trim().length>150))
      throw Error('Add 2–'+maxOptions+' choices of up to 150 characters each.');
    const choices=options.map(option=>option.trim());
    if(new Set(choices).size!==choices.length)throw Error('Each choice in a question must be different.');
    const pass=question.pass;
    if(pass!=null && (!required || type==='checkboxes' || !choices.includes(pass)))throw Error('Choose a valid qualifying answer.');
    return {prompt:prompt.trim(),type,required,options:choices,...(pass==null?{}:{pass})};
  });
}

export function screenAnswers(questions,answers) {
  const invalid=()=>Error('Answer the current eligibility questions and use the choices provided.');
  if(!Array.isArray(answers) || answers.length!==questions.length)throw invalid();
  return questions.flatMap((question,index)=>{
    const {prompt,type,required,options}=questionFields(question);
    const reply=answers[index];
    if(reply?.question!==prompt)throw invalid();
    if(type==='checkboxes'){
      const picks=reply.answer;
      if(!Array.isArray(picks) || (required && !picks.length) ||
         new Set(picks).size!==picks.length || picks.some(pick=>!options.includes(pick)))throw invalid();
      return picks.length?[{question:prompt,answer:options.filter(option=>picks.includes(option)).join('\n')}]:[];
    }
    if(typeof reply.answer!=='string')throw invalid();
    const answer=reply.answer.trim();
    if(!answer && !required)return [];
    if(!answer || answer.length>answerLimit(type) || (isChoice(type) && !options.includes(answer)))throw invalid();
    if(question.pass!=null && answer!==question.pass)throw Error('Your answer does not meet this requirement · '+prompt);
    return [{question:prompt,answer}];
  });
}
