// Only use the page returned by workspace_media for this post. No chat content
// is copied into replies, logged, persisted separately or sent to a model.
const guide=m=>typeof m?.text==='string' && m.author==='Vetella Guide · Automated' && !m.mine && !m.private && !m.file && !m.admin;
const welcome=' has joined the track. Welcome! What would you like to learn first?';
const practice={
 evaluation:{
  question:'Which answer would you trust more? A) A confident claim with no evidence. B) A claim you can check against a reliable source.',
  best:'B',reason:'B gives you something to verify. Check that the source actually supports the claim. Confidence alone cannot establish accuracy.',
  next:'Open the evaluation sample on your track page. Find one claim in the crop rotation answers that you would verify.',
  terms:/\b(ai|ml|models?|evaluation|evaluating|rating|answers?|accuracy|evidence|references?|research|statistics|maps?|verify|data|facts?|ranking|prompts?|sources?|reliable|verification|check|clarity|simple|examples?|shorter|concise|confidence|confident|proof|time|hurry)\b/i
 },
 annotation:{
  question:'How would you draw a tight box around a whole cup with a visible handle? A) Include the handle. B) Leave it out.',
  best:'A',reason:'A includes the whole cup. Keep the edges close to the object and check the project rules for exceptions.',
  next:'Try drawing a box around a different object and check each edge before submitting a sample on your track page.',
  terms:/\b(annotat\w*|labell?ing|boxes|box|handle|edge|objects?|hidden|overlap|count|occlusion)\b/i
 },
 video:{
  question:'Which view makes a first-person task easier to review? A) Both hands and the object. B) Just the finished result.',
  best:'A',reason:'A shows how the task was done. Keep the camera steady and other people’s faces out of view.',
  next:'Record yourself packing a bag and watch it with the sound off. Check whether every action is visible. Keep clips out of chat.',
  terms:/\b(video|record\w*|filming|lighting|camera|hands?|angle|objects?|light|stable|steady|window|frame|tripod|framing)\b/i
 },
 language:{
  question:'When checking a transcript, which would you do? A) Guess a word that sounds right. B) Replay the unclear section.',
  best:'B',reason:'B helps you check what was actually said. If a word is still unclear, follow the task’s rules for marking it.',
  next:'Record yourself saying one sentence and transcribe it. Replay it to check for missing words. Keep recordings out of chat.',
  terms:/\b(languages?|transcri\w*|translat\w*|voice|audio|sound|noise|echo|speaker|microphone|speech|replay\w*|greeting|english|luganda|swahili)\b/i
 }
};
const interests=/\b(learn\w*|beginner|new here|basics|first|start\w*|interested|training|how to|begin|newbie|practice|practise|try|skills?|courses?|academy|sample|not sure|don.t know|no idea|teach me|everything|help me)\b/i;
const sensitive=/@|https?:|www\.|\d{5}|\b(otp|password|account|payments?|earn(?:ing|ings)?|money|refund|pay|job|scam|harass\w*|support|verification code|vendor code|train\s*plex|true face|contact|private)\b/i;

function promptFor(rows,i){
 const post=rows[i],prior=rows.slice(0,i).reverse();
 if(post.parent)return prior.find(m=>m.id===post.parent && guide(m));
 const name=post.author?.trim().split(/\s+/)[0];
 for(const m of prior){
   const age=Date.parse(post.date)-Date.parse(m.date);
   if(!Number.isFinite(age)||age<0||age>30*60*1000)break;
   if(m.mine)break; // do not answer twice against a single prompt
   if(!guide(m))continue;
   if(m.parent){
     if(prior.some(p=>p.id===m.parent&&p.mine&&!p.private&&!p.file))return m;
     continue;
   }
   if(m.text.endsWith(welcome)){
     if(name && m.text===name+welcome)return m;
     continue;
   }
   // Only the immediately preceding public group question invites an
   // unthreaded answer. Others can use Reply to select the same exercise.
   if(m===prior[0] && m.text.includes('?'))return m;
 }
}

function discussionTip(prompt,q){
 if(/street name or landmark/i.test(prompt))
   return 'Compare the location on a current map with a second local source. If they disagree, flag the directions as uncertain.';
 if(/evidence|high score|local fact|trusting/i.test(prompt))
   return /source|evidence|reference|check|data|research/i.test(q)
     ? 'A useful next step is to check the source itself. Pick one claim and explain exactly what the source would need to say to support it.'
     : 'Try separating confidence from evidence. If an AI gives you directions, which street name or landmark could you check on a current map?';
 if(/shorter|long answer|simple language/i.test(prompt)){
   if(/time|hurry|quick|rush/i.test(q))return 'When time is limited, put the action first. Try writing a one-sentence direction that still includes the detail a beginner needs most.';
   return 'Test that choice against the reader’s goal. A quick direction can be short, while a new skill may need an example. Try rewriting one instruction for a beginner.';
 }
 if(/box|labelling|object.*count|miss any small/i.test(prompt))
   return 'Check the labelling rule before deciding. Describe one edge case and how two reviewers could apply the same rule to it.';
 if(/sound|speaker|microphone|translate/i.test(prompt))
   return 'Try the same sentence twice, changing just one thing. Compare clarity and meaning, then describe the difference in words. Keep recordings out of chat.';
 if(/steadier|frame|angle|hands are doing/i.test(prompt))
   return 'Try your approach on a second take. Watch with the sound off and check whether you can follow both hands throughout. Keep clips out of chat.';
}

export function learnerReply(track,rows,id){
 if(!track||!Array.isArray(rows))return;
 const i=rows.findIndex(m=>m.id===id),post=rows[i];
 if(!post?.mine||post.private||post.file||post.admin||typeof post.text!=='string')return;
 const q=post.text.trim();
 if(!/[\p{L}]/u.test(q)||sensitive.test(q)||/^(hi|hey|hello|thanks?( you)?|thank you|ok(ay)?|good (morning|evening)|bye|stop|no thanks)[\s!.]*$/i.test(q))return;
 const prompt=promptFor(rows,i);
 if(!prompt||!prompt.text.includes('?'))return;
 const exercise=practice[track.id];
 const intro=prompt.text.endsWith(welcome);
 const chosen=/^(?:(?:i (?:choose|think|prefer)|option|answer|choice|the answer is)\s+)?([ab])(?:[.!,)?]|$|\s+(?:because|is|as|since|would|for)\b)/i.exec(q)?.[1].toUpperCase();
 const quiz=exercise&&prompt.text.includes(exercise.question);
 if(quiz && !chosen && /^(?:why|how|what|where|which|who|when)\b/i.test(q) && !/^why[?!. ]*$/i.test(q))return;
 const direct=!!post.parent;
 const relevant=interests.test(q)||exercise?.terms.test(q)||(!exercise&&Object.values(practice).some(item=>item.terms.test(q)));
 let answer;
 if(quiz){
   if(chosen)answer=(chosen===exercise.best?'That’s right. ':'Let’s check that choice. ')+exercise.reason+' '+exercise.next;
   else if(relevant||/^(yes|no|unsure|why|the first|the second)\b/i.test(q)||direct)answer=exercise.reason+' '+exercise.next;
 }else if(/\b(equipment|device|phone|laptop|tools?)\b/i.test(q)&&(direct||intro)){
   answer='Equipment checklist for '+track.title+'\n• '+track.equipment.map(e=>e[1]).join('\n• ');
 }else if(!intro&&(!prompt.parent||/street name or landmark/i.test(prompt.text))&&(direct||exercise?.terms.test(q))){
   answer=discussionTip(prompt.text,q);
 }
 if(!answer && !quiz && (relevant||direct||((intro||prompt.parent)&&/^(yes|sure|ready|please|let.s go)[!. ]*$/i.test(q)))){
   if(exercise){
     const course=track.id==='evaluation'&&/rank|preference/i.test(q)?track.courses[1]:
       track.id==='annotation'&&/box|image/i.test(q)?track.courses[1]:track.courses[0];
     answer='Start with '+course[1]+' in the Academy. Here’s a quick practice question. '+exercise.question+' Reply A or B and tell me why.';
   }else{
     const match=Object.entries(practice).find(([,item])=>item.terms.test(q));
     answer=match?'Open Tracks and choose '+({evaluation:'AI/ML Evaluation',annotation:'Annotation',video:'Egocentric & Video Collection',language:'Language & Transcription'})[match[0]]+'. '+match[1].next:
       'Start with AI Data Services Foundations in the Academy. Which would you like to try first, comparing AI answers, labelling images, recording video or transcribing speech?';
   }
 }
 if(!answer)return;
 // A fast A/B answer can arrive inside the existing per-member cooldown.
 // Wait in the background before asking the database for its normal reservation.
 const elapsed=Date.parse(post.date)-Date.parse(prompt.date);
 const delay=prompt.parent&&Number.isFinite(elapsed)?Math.max(0,15500-Math.max(0,elapsed)):0;
 return {answer,delay};
}
