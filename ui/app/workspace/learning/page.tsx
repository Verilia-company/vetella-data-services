import {invitations} from "../../../../public/assets/invitations.js";
export {default} from "../page";

const {headline:title,description,image,alt}=invitations.academy;
const images=[{url:"https://vetelladata.com"+image,alt,width:1200,height:1200}];
export const metadata={
  openGraph:{title,description,images},
  twitter:{card:"summary_large_image" as const,title,description,images}
};
