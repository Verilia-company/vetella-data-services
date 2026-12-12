import {
  AudioLines,
  BookOpen,
  Boxes,
  BrainCircuit,
  ChartSpline,
  ClipboardCheck,
  FileText,
  Focus,
  Images,
  Landmark,
  Languages,
  Layers,
  MessagesSquare,
  ScanLine,
  ShieldCheck,
  Video,
  Wallet,
  Users,
  Award,
  Mail,
  GraduationCap,
  Sparkles,
  BriefcaseBusiness,
  type LucideIcon,
} from "lucide-react";

const topics: [RegExp, LucideIcon, number][] = [
  [/video|creative|tracking|capture/i, Video, 1],
  [/audio|speech|voice|transcri/i, AudioLines, 2],
  [/ocr|document|text/i, FileText, 3],
  [/image|camera|photo/i, Images, 4],
  [/segmentation|annotation|detection|labelling/i, ScanLine, 0],
  [/privacy|security|quality|governance|consent/i, ShieldCheck, 2],
  [/language|translat/i, Languages, 1],
  [/evaluation|assessment|review|submission/i, ClipboardCheck, 4],
  [/time.series|analytics|statistics/i, ChartSpline, 2],
  [/payment|payout|earning|order|price|purchase/i, Wallet, 2],
  [/certificate|credential/i, Award, 3],
  [/foundation|learning|academy|courses/i, GraduationCap, 0],
  [/contributor|collaborate|referral|users|about/i, Users, 1],
  [/mail|contact|enquir/i, Mail, 3],
  [/task|project|work|business/i, BriefcaseBusiness, 0],
  [/africa|public/i, Landmark, 2],
  [/chat|community/i, MessagesSquare, 2],
  [/preference|ai-|model/i, BrainCircuit, 1],
  [/data|lidar|3d/i, Boxes, 0],
  [/guide|reading/i, BookOpen, 3],
  [/service/i, Focus, 0],
];
const colors = [
  ["#2156de", "#0d3396", "#bfd3ff"],
  ["#8150de", "#5026a5", "#ddd1ff"],
  ["#008577", "#005858", "#a4eee2"],
  ["#d05a20", "#96310c", "#ffe1b3"],
  ["#bf3979", "#81205c", "#ffd1e7"],
];
export function TopicArt({
  topic = "",
  size = 54,
  icon,
}: {
  topic?: string;
  size?: number;
  icon?: LucideIcon;
}) {
  const match = topics.find(([re]) => re.test(topic));
  const Icon = icon || match?.[1] || Layers;
  const [base, shade, tint] = colors[match?.[2] ?? 0];
  return (
    <svg
      className="topic-art"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="18"
        fill={tint}
        fillOpacity=".42"
      />
      <path
        d="M6 38Q24 10 57 21M9 49Q31 29 59 34"
        stroke={base}
        strokeOpacity=".22"
        strokeDasharray="2 3"
      />
      <g transform="rotate(-10 32 32)">
        <rect x="13" y="17" width="37" height="37" rx="10" fill={shade} />
        <rect x="13" y="13" width="37" height="37" rx="10" fill={base} />
        <path
          d="M13 30V23Q13 13 23 13H40Q49 13 50 22Z"
          fill="white"
          opacity=".12"
        />
        <Icon
          x={20}
          y={20}
          width={23}
          height={23}
          color="#fff"
          strokeWidth={1.85}
        />
      </g>
      <circle cx="13" cy="50" r="3" fill={base} />
      <circle cx="49" cy="14" r="9" fill="#cdf36b" />
      <Sparkles
        x={43}
        y={8}
        width={12}
        height={12}
        color="#122853"
        strokeWidth={2.2}
      />
    </svg>
  );
}
