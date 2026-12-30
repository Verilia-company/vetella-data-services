// Native speaker voice profiles: the languages we recruit for, their dialects and the profile choices.
// Shared by the browser page and the server, which checks every value against these lists.
export const voiceLanguages=[
 {code:'lg',name:'Luganda',greeting:'Oli otya'},
 {code:'sw',name:'Swahili',greeting:'Habari'},
 {code:'rw',name:'Kinyarwanda',greeting:'Muraho'},
 {code:'hi',name:'Hindi',greeting:'Namaste'},
 {code:'ar',name:'Arabic',greeting:'Marhaba',dialects:['Egyptian','Levantine (Syria, Lebanon, Jordan, Palestine)','Gulf (Saudi Arabia, UAE, Kuwait, Qatar, Bahrain, Oman)',
   'Iraqi','Yemeni','Sudanese','Libyan','Tunisian','Algerian','Moroccan','Modern Standard Arabic only']},
 {code:'en',name:'English',greeting:'Hello',dialects:['American (General)','American (Southern)','Canadian','British (Southern England)','British (Northern England)',
   'Scottish','Irish','Welsh','Australian','New Zealand','South African','Nigerian','Ghanaian','Kenyan','Ugandan','Indian']},
 {code:'es',name:'Spanish',greeting:'Hola',dialects:['Spain (Castilian)','Spain (Andalusian)','Mexican','Central American','Caribbean (Cuba, Puerto Rico, Dominican Republic)',
   'Colombian','Venezuelan','Andean (Peru, Ecuador, Bolivia)','Chilean','Rioplatense (Argentina, Uruguay)','US Spanish','Equatorial Guinean']},
 {code:'de',name:'German',greeting:'Hallo',dialects:['Standard German (Northern Germany)','Central Germany','Southern Germany (Bavarian, Swabian)','Austrian','Swiss German']},
 {code:'fr',name:'French',greeting:'Bonjour',dialects:['France (Standard / Parisian)','Southern France','Belgian','Swiss','Canadian (Québécois)','West African',
   'Central African','North African','Caribbean (Haitian, Antillean)']},
 {code:'it',name:'Italian',greeting:'Ciao',dialects:['Standard Italian','Northern Italy (Milan, Turin, Venice)','Central Italy (Tuscan, Roman)','Southern Italy (Neapolitan, Calabrian, Apulian)',
   'Sicilian','Sardinian','Swiss Italian']}];
export const genders=['Female','Male','Prefer not to say'];
export const ages=['18–24','25–34','35–44','45–59','60+'];
export const statuses=['New','Shortlisted','Contacted','Not a fit'];
export const consentVersion='voice-consent-2026-12';
export const minSeconds=90,maxSeconds=180;
export const languageOf=code=>voiceLanguages.find(l=>l.code===code);
export const scriptId=code=>code+'-market-1';
export const OTHER='Other';

// Check a voice profile before it is saved. Returns the cleaned values or throws a message for the person.
export function cleanVoice(input,known=[]){
 const i=input&&typeof input==='object'?input:{};
 const language=languageOf(i.native);
 if(!language)throw Error('Choose your native language.');
 let dialect=null;
 if(language.dialects){
   const typed=String(i.dialect??'').replace(/\s+/g,' ').trim();
   if(!typed)throw Error('Choose your '+language.name+' dialect.');
   if(!language.dialects.includes(typed)){
     if(!/^Other · .{2,50}$/u.test(typed)||/[<>{}]/.test(typed))throw Error('Name your '+language.name+' dialect.');
   }
   dialect=typed;
 }
 if(!genders.includes(i.gender))throw Error('Choose your gender, or "Prefer not to say".');
 if(!ages.includes(i.age))throw Error('Choose your age range.');
 const others=[...new Set(Array.isArray(i.others)?i.others:[])].filter(x=>x!==language.name);
 if(others.length>8||others.some(x=>typeof x!=='string'||known.length&&!known.includes(x)))throw Error('Choose up to 8 other languages from the list.');
 return {native:language.code,dialect,gender:i.gender,age:i.age,others};
}
