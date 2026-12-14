import {ContributionRow} from "./contribution-row";
import {Camera,Video,Languages,FileAudio,FileScan,PenLine,ClipboardCheck,ArrowRight,AudioLines,ScanLine,MessagesSquare,GraduationCap,Check} from "lucide-react";
import {ShareInvite} from "./share-invite";
const join="/auth?next=%2Fworkspace%3Fjoin%3Dcontributor";
export function InviteHero({academy=false}){
 const Icon=academy?GraduationCap:AudioLines;
 return <section className="page-hero invitation"><div className="invite-grid">
 <div className="invite-copy"><div className="invite-brand"><Icon/>{academy?"Vetella Academy":"Contributor network"}</div>
 <h1>{academy?"Learn the skills ":"Become an AI "}<em>{academy?"behind AI.":"Data Contributor"}</em></h1>
 <p>{academy?"Learn to label images, transcribe speech and evaluate AI responses. Practise at your own pace and earn a certificate when you pass.":"Your voice, language and eye for detail can help AI understand more people. Apply for paid tasks that match your skills."}</p>
 <div className="invite-actions"><a href={academy?"#academy-search":join}>{academy?"Explore courses":"Join as a contributor"}<ArrowRight size={20}/></a><ShareInvite academy={academy}/></div>
 <a className="invite-login" href={academy?"/workspace/learning":"/auth?next=%2Fworkspace"}>{academy?"Go to my learning":"Already a member? Sign in"}</a></div>
 <div className="invite-picture"><img src={"/assets/"+(academy?"academy":"contributors")+"-hero.webp"} alt="" fetchPriority="high"/><div><Check size={19}/>{academy?"Practical exercises":"Project-based work"}</div></div>
 </div></section>
}
export function Contribute(){
 return <main id="main"><InviteHero/><section className="invite-detail">
 <h2>How you can contribute</h2><ContributionRow>{([
   [AudioLines,"Record speech","Read short prompts in a language you speak so AI can recognise different accents."],
   [ScanLine,"Label images","Outline objects in photos to teach AI what to look for."],
   [MessagesSquare,"Review answers","Compare two AI responses and explain which one is more useful."],
   [Camera,"Image collection","Photograph everyday objects and places to help AI recognise them in different settings."],
   [AudioLines,"Audio collection","Capture sounds like rainfall, traffic or birdsong so AI can tell them apart."],
   [Video,"Video collection","Film everyday activities, such as folding a shirt, to show AI how people move."],
   [FileAudio,"Transcribe audio","Turn conversations into accurate text and mark when each speaker talks."],
   [Languages,"Translate content","Adapt text or speech to sound natural in another language."],
   [PenLine,"Write prompts","Create questions that test how well AI follows instructions."],
   [FileScan,"Label documents","Mark fields like dates and totals so AI can read different document layouts."],
   [ClipboardCheck,"Check data quality","Spot missing labels, incorrect transcripts or inconsistent answers before delivery."]
 ] as const).map(([Icon,title,body])=><article key={title}><Icon aria-hidden size={32}/><h3>{title}</h3><p>{body}</p></article>)}</ContributionRow>
 <div className="invite-steps"><h2>From profile to payment</h2><ol><li>Tell us your languages and skills.</li><li>Check the requirements and reward before applying. Availability varies by project.</li><li>Submit your work for review. Track earnings for approved submissions in your dashboard.</li><li>Refer other contributors using a task’s referral link and earn 10% of their approved earnings on that task.</li></ol>
 <a href={join}>Create my profile <ArrowRight size={19}/></a></div></section></main>
}
