import "../../../public/assets/promotions.css";
import "../../../public/assets/certificate.css";
import "./chats.css";
import "../theme.css";
import {invitations} from "../../../public/assets/invitations.js";
const {headline:title,description,image,alt}=invitations.contributors;
const images=[{url:"https://vetelladata.com"+image,alt,width:1200,height:1200}];
export const metadata = {
  openGraph:{title,description,images},
  twitter:{card:"summary_large_image" as const,title,description,images},
  manifest: "/workspace-manifest.json",
  icons: {
    icon: "/assets/workspace-192.png",
    apple: "/assets/workspace-192.png",
  },
};
export default function MobileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
