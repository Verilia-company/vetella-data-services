import { Site, meta, ids } from "../../../components/site";
export const dynamicParams = false;
export function generateStaticParams() {
  return ids
    .filter((id) => id !== "index" && id !== "404")
    .map((id) => ({ slug: id.split("/") }));
}
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props) {
  return meta((await params).slug.join("/"));
}
export default async function Page({ params }: Props) {
  return <Site id={(await params).slug.join("/")} />;
}
