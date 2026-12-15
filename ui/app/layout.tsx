import {ChoiceSearch} from "../components/choice-search";
import "./choice-search.css";
import "./help.css";
export const metadata = {
  title: "My workspace · Vetella",
  robots: { index: false },
  icons: { icon: "/assets/workspace-192.png" },
};
export const viewport = { themeColor: "#f4f7fc", viewportFit: "cover" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{document.documentElement.dataset.theme=localStorage.getItem('vetella-theme')==='dark'?'dark':'light'}catch{}`,
          }}
        />
      </head>
      <body><ChoiceSearch/>{children}</body>
    </html>
  );
}
