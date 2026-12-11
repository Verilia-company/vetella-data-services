import "./theme.css";
export const metadata = {
  title: "My workspace · Vetella",
  robots: { index: false },
  icons: { icon: "/assets/workspace-192.png" },
};
export const viewport = { themeColor: "#0c1834", viewportFit: "cover" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
