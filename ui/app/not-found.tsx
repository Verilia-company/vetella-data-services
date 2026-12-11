import { Site, meta } from "../components/site";
export const metadata = meta("404");
export default function Missing() {
  return <Site id="404" />;
}
