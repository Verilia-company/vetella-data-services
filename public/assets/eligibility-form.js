import {answerLimit,isChoice,maxOptions,maxQuestions,questionFields,questionTypes} from './eligibility-questions.js';
import {esc} from './workspace-ui.js';

const optionRow=(value='')=>'<div class="eligibility-option"><label>Choice<input data-option-text maxlength="150" required value="'+esc(value)+'"></label>'+
  '<button class="button outline" type="button" data-question-edit="remove-option" aria-label="Remove choice" title="Remove choice">×</button></div>';
function questionCard(question={prompt:'',type:'short',required:true}) {
  const {prompt,type,required,options}=questionFields(question);
  return '<fieldset class="eligibility-card" data-question-card><legend data-question-number>Question</legend>'+
    '<div class="eligibility-main"><label>Question text<input data-question-text maxlength="300" required value="'+esc(prompt)+'"></label>'+
    '<label>Answer type<select data-question-type>'+Object.entries(questionTypes).map(([id,label])=>
      '<option value="'+id+'"'+(id===type?' selected':'')+'>'+label+'</option>').join('')+'</select></label></div>'+
    '<div data-question-options'+(isChoice(type)?'':' hidden')+'><div data-option-list>'+
    (isChoice(type)?options.map(optionRow).join(''):'')+'</div>'+
    '<button class="button outline" type="button" data-question-edit="add-option">Add choice</button></div>'+
    '<div class="eligibility-controls"><label><input type="checkbox" data-question-required'+(required?' checked':'')+'>Required</label>'+
    '<div class="eligibility-move"><button class="button outline" type="button" data-question-edit="up" aria-label="Move question up">↑</button>'+
    '<button class="button outline" type="button" data-question-edit="down" aria-label="Move question down">↓</button>'+
    '<button class="button outline" type="button" data-question-edit="remove" aria-label="Remove question" title="Remove question"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button></div></div></fieldset>';
}
export function questionEditor(questions=[]) {
  return '<section class="eligibility-editor" data-question-editor aria-label="Eligibility questions"><h3>Eligibility questions <small>(optional)</small></h3>'+
    '<div data-question-list>'+questions.map(questionCard).join('')+'</div>'+
    '<button class="button outline" type="button" data-question-edit="add"'+(questions.length>=maxQuestions?' disabled':'')+'>Add question</button></section>';
}

function refreshOptions(card) {
  const panel=card.querySelector('[data-question-options]');
  const list=panel.querySelector('[data-option-list]');
  panel.hidden=!isChoice(card.querySelector('[data-question-type]').value);
  if(!panel.hidden && !list.children.length)list.innerHTML=optionRow()+optionRow();
  list.querySelectorAll('input').forEach(input=>{input.disabled=panel.hidden;});
  list.querySelectorAll('[data-question-edit="remove-option"]').forEach(button=>{button.disabled=list.children.length<=2;});
  panel.querySelector('[data-question-edit="add-option"]').disabled=list.children.length>=maxOptions;
}

function refreshEditor(editor) {
  const cards=[...editor.querySelector('[data-question-list]').children];
  cards.forEach((card,index)=>{
    card.querySelector('[data-question-number]').textContent='Question '+(index+1);
    card.querySelector('[data-question-edit="up"]').disabled=index===0;
    card.querySelector('[data-question-edit="down"]').disabled=index===cards.length-1;
    refreshOptions(card);
  });
  editor.querySelector('[data-question-edit="add"]').disabled=cards.length>=maxQuestions;
}
export function prepareQuestionEditors(app) {
  app.querySelectorAll('[data-question-editor]').forEach(refreshEditor);
}

export function enableQuestionEditor(app) {
  app.addEventListener('change',event=>{
    if(event.target.matches('[data-question-type]'))refreshOptions(event.target.closest('[data-question-card]'));
  });
  app.addEventListener('click',event=>{
    const button=event.target.closest('[data-question-edit]');
    if(!button)return;
    const editor=button.closest('[data-question-editor]');
    const list=editor.querySelector('[data-question-list]');
    const card=button.closest('[data-question-card]');
    let focus=button;
    switch(button.dataset.questionEdit){
    case 'add':
      list.insertAdjacentHTML('beforeend',questionCard());
      focus=list.lastElementChild.querySelector('[data-question-text]');
      break;
    case 'remove':
      focus=(card.nextElementSibling??card.previousElementSibling)?.querySelector('[data-question-text]')??editor.querySelector('[data-question-edit="add"]');
      card.remove();
      break;
    case 'up':
      list.insertBefore(card,card.previousElementSibling);
      break;
    case 'down':
      list.insertBefore(card.nextElementSibling,card);
      break;
    case 'add-option':{
      const options=card.querySelector('[data-option-list]');
      options.insertAdjacentHTML('beforeend',optionRow());
      focus=options.lastElementChild.querySelector('input');
      break;
    }
    case 'remove-option':{
      const row=button.closest('.eligibility-option');
      focus=(row.nextElementSibling??row.previousElementSibling).querySelector('input');
      row.remove();
      break;
    }
    }
    refreshEditor(editor);
    (focus.disabled?card?.querySelector('[data-question-text]'):focus)?.focus();
  });
}

export function formQuestions(form) {
  return Array.from(form.querySelectorAll('[data-question-card]'),card=>{
    const type=card.querySelector('[data-question-type]').value;
    return {prompt:card.querySelector('[data-question-text]').value,type,required:card.querySelector('[data-question-required]').checked,
      options:isChoice(type)?Array.from(card.querySelectorAll('[data-option-text]'),input=>input.value):[]};
  });
}

export function questionInputs(questions) {
  return questions.map((question,index)=>{
    const {prompt,type,required,options}=questionFields(question);
    const name='eligibility-'+index;
    const req=required?' required':'';
    const heading=esc(prompt)+(required?' <span aria-hidden="true">*</span>':'');
    const attrs=' name="'+name+'"';
    let input;
    if(type==='dropdown')input='<select'+attrs+req+'><option value="">Choose an answer</option>'+
      options.map(option=>'<option value="'+esc(option)+'">'+esc(option)+'</option>').join('')+'</select>';
    else if(type==='choice'||type==='checkboxes'){
      const checkbox=type==='checkboxes';
      return '<fieldset class="eligibility-answer" data-response="'+esc(prompt)+'" data-response-name="'+name+'"'+(checkbox?' data-multiple':'')+'><legend>'+heading+'</legend>'+
        (checkbox && required?'<p>Choose at least one option.</p>':'')+
        options.map(option=>'<label><input type="'+(checkbox?'checkbox':'radio')+'"'+attrs+(!checkbox?req:'')+
          ' value="'+esc(option)+'">'+esc(option)+'</label>').join('')+'</fieldset>';
    } else if(type==='short')input='<input'+attrs+req+' maxlength="'+answerLimit(type)+'">';
    else input='<textarea'+attrs+req+' rows="3" maxlength="'+answerLimit(type)+'"></textarea>';
    return '<label class="eligibility-answer" data-response="'+esc(prompt)+'" data-response-name="'+name+'">'+heading+input+'</label>';
  }).join('');
}

export function formAnswers(form,fields) {
  return Array.from(form.querySelectorAll('[data-response]'),row=>({
    question:row.dataset.response,answer:row.hasAttribute('data-multiple')?fields.getAll(row.dataset.responseName):fields.get(row.dataset.responseName)??''
  }));
}
