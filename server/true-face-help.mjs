// This same approved guidance appears in the project and in shared chats.
// Only the topic identifier is accepted from a contributor.
export const helpTopics=[
 {id:'signup',label:'Verification code didn’t arrive',tip:'If sign-up is incomplete, go back to sign-up in the TrainPlex mobile app and choose Google with the same email. Already have an account? Sign in to that account to keep your draft. Never share verification codes or passwords.'},
 {id:'vendor',label:'Vendor code or referral field',tip:'In True Face → Resources, review the guidelines and tap Copy code. Enter it in the TrainPlex vendor code field before submitting. If you only see a referral field, pause and ask Vetella privately. If you already submitted without the code, keep your set and ask us to check the link. Don’t submit again or post the code.'},
 {id:'draft',label:'My set still says Draft',tip:'Open your existing set in TrainPlex. Check each section for unfinished prompts and confirm the vendor code before submitting. Keep your photos in TrainPlex. Don’t create another set.'},
 {id:'review',label:'Submitted or accepted in TrainPlex',tip:'If your complete set was submitted with Vetella’s vendor code, open True Face → Progress and request review once. If a review is already pending, no further upload is needed. We check client approval and vendor attribution before crediting US$4 in Earnings.'}
];
export function projectAnswer(task,q){
 const community=task==='@community';
 if(task!=='true-face-2026'&&!(community&&/train\s*plex|true\s*face|vendor\s*code/i.test(q)))return;
 const topic=id=>helpTopics.find(t=>t.id===id).tip;
 if(/withdraw|consent|privacy|delete|harass|scam|password/i.test(q))return;
 if(/vendor|referral|without (?:a |the )?code|forgot (?:the )?code/i.test(q))return topic('vendor');
 if(/\botp\b|verification code|verify my email|sign[ -]?up|code.{0,24}(?:not coming|failed|not arriv|not sent|didn.t come)|(?:receive|missing|waiting for) (?:my |the |a )?code\b/i.test(q))return topic('signup');
 if(/\bdraft\b/i.test(q))return topic('draft');
 if(/\baccepted\b|already submitted|submitted my (?:photos|set)|payment process/i.test(q))return topic('review');
}
