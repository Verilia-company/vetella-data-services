import {tracks} from '../public/assets/tracks.js';
// A fixed editorial calendar keeps public notices independent of member conversations.
const community={
 1:[
  "What would you like to learn this week? Choose a track and tell us one skill you already use at home, in class or at work. Beginners are welcome.",
  "A language you use at home can be valuable for speech work. Add it to My profile under Languages. Which language would you love to see better represented in AI?",
  "This week, try a second track. If you enjoy checking details, start with Annotation. If you like comparing ideas, try AI Evaluation. What made you choose yours?"
 ],
 3:[
  "Make ten minutes for the Academy today. Finish one lesson, then explain the idea here in one sentence. Who can give an everyday example?",
  "Today’s challenge is to teach a teammate one thing you learned in the Academy. Which tip would have saved you time when you started?",
  "Have a question about a sample? Try @groq followed by your question. Keep personal details, recordings and client work out of the group."
 ],
 5:[
  "Friday check-in! What did you practise this week? Share one small win and one thing you want to improve. Encourage a teammate who is just starting.",
  "Before the weekend, check your availability and languages in My profile. Accurate details help us match people to projects. What work would you like to try next?",
  "Open Tracks and check your sample feedback. If you have a revision, try one change at a time. Which part of preparing a sample should we explain next?"
 ]
};
const practice={
 language:[
  "Record a 15-second greeting in your strongest language. Listen back with earphones. Which sound would you remove before recording again?",
  "Translate “I’m on my way” as you would say it to a friend. How would you change it for someone older?",
  "Listen to a conversation you have permission to use. Mark each change of speaker. What makes overlapping voices difficult?",
  "Read one sentence twice, first close to your microphone and then a hand’s width away. Which version is clearer?"
 ],
 video:[
  "Film yourself packing a bag for 20 seconds. Keep both hands in view and avoid faces. What made the shot steadier?",
  "Try recording with a window behind you, then facing you. Which angle makes the objects easier to see?",
  "Watch your practice clip with the sound off. Can you still tell what the hands are doing? What would you change?",
  "Try framing a simple task from chest height. Which objects disappear from the frame when you reach forward?"
 ],
 annotation:[
  "Look at a photo of a busy table. Pick one type of object and count it twice. What could make two people disagree?",
  "Imagine a bike partly hidden by a wall. Before drawing its box, what would you look for in the labelling instructions?",
  "Practise drawing a tight box around a cup. Does your box include its handle? Explain your decision.",
  "Review one image from left to right and then in reverse. Did you miss any small objects the first time?"
 ],
 evaluation:[
  "Imagine an AI gives directions to your nearest market. What local fact would you check before trusting the answer?",
  "Compare a long answer with a short one. If both are accurate, what would make one more useful to a beginner?",
  "Think of a confident answer that could still be wrong. What evidence would you ask for before giving it a high score?",
  "Ask how to explain a familiar task to a child. Which matters most here, accuracy, simple language or examples? Explain your choice."
 ]
};
export function calendar(now=Date.now()){
 const local=new Date(now+10800000),day=local.toISOString().slice(0,10),d=local.getUTCDay();
 const week=Math.floor((local.getTime()-4*86400000)/604800000);
 const posts=[];
 if(community[d])posts.push({track:'community',text:community[d][week%3]});
 if(d===2||d===4)for(const t of tracks){
   const prompt=practice[t.id][(week*2+(d===4?1:0))%4];
   posts.push({track:t.id,title:t.title+' · Vetella Guide',text:prompt+' '+(d===2?
    'For more practice, look for '+t.courses[0][1]+' in the Academy.':
    'Share your approach here. Submit samples on your track page only.')});
 }
 return {day,posts};
}
export async function announce(notice,devices,{push,email}){
 const attempts=await Promise.allSettled(devices.map(d=>push(d)));
 if(attempts.some(a=>a.status==='fulfilled'&&a.value==='sent'))return 'push';
 const result=await email(notice);
 return result?.emailId?'email':'failed';
}
