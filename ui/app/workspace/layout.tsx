import "../../../public/assets/promotions.css";
import "../../../public/assets/certificate.css";
import "./chats.css";
import "../theme.css";
export const metadata = {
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
