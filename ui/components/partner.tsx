import {ArrowRight,Handshake,Languages,GraduationCap,Mic2,MapPin,Users,Layers,AudioLines} from "lucide-react";
import {ContributionRow} from "./contribution-row";
import {ShareInvite} from "./share-invite";

const enquiry="/contact?service=contributor";
const partners=[
  [Mic2,"Recording studios","Host recording sessions, direct voice talent and check audio against the project brief."],
  [Languages,"Language teams","Transcribe interviews, translate prompts and review AI answers in the languages you know best."],
  [GraduationCap,"Campus networks","Connect students with practical data projects and coordinate training on campus."],
  [MapPin,"Field teams","Collect images, video and speech on location with permission from participants."],
  [Users,"Recruitment partners","Find and screen people with the languages, skills or experience a project needs."],
  [Layers,"Data vendors","Manage annotation batches, review labels and deliver datasets against agreed quality standards."]
] as const;

export function Partner(){
 return <main id="main">
   <section className="page-hero invitation"><div className="invite-grid">
     <div className="invite-copy">
       <div className="invite-brand"><Handshake aria-hidden/>Vetella partnerships</div>
       <h1>Partner with us on <em>AI data projects.</em></h1>
       <p>Run a studio, lead a language team or organise a campus network? Help us build datasets that reflect how people speak, work and live.</p>
       <div className="invite-actions">
         <a href={enquiry}>Introduce your team <ArrowRight size={19} aria-hidden/></a>
         <ShareInvite partner/>
       </div>
       <a className="invite-login" href="/contributors">Working solo? Become a contributor</a>
     </div>
     <div className="invite-picture">
       <img src="/assets/partner-hero.webp" fetchPriority="high" alt="Two collaborators reviewing a recording brief in a studio"/>
       <div><AudioLines aria-hidden/>Studio partnerships</div>
     </div>
   </div></section>
   <section className="invite-detail">
     <h2>Ways to partner</h2>
     <ContributionRow partner>{partners.map(([Icon,title,body])=>
       <article key={title}><Icon size={32} aria-hidden/><h3>{title}</h3><p>{body}</p></article>
     )}</ContributionRow>
     <div className="invite-steps">
       <h2>What to include in your enquiry</h2>
       <ol>
         <li>Introduce your team and tell us where you work and which languages you cover.</li>
         <li>Describe a project you’ve delivered or the facilities and skills you can offer.</li>
         <li>Share your availability and how much work you can complete in a typical week.</li>
       </ol>
       <a href={enquiry}>Start an enquiry <ArrowRight size={19} aria-hidden/></a>
     </div>
   </section>
 </main>
}
