"use client";

import {ChevronLeft, ChevronRight} from "lucide-react";
import {useRef, type ReactNode} from "react";

export function ContributionRow({children}:{children:ReactNode}) {
  const row = useRef<HTMLDivElement>(null);
  function move(direction:number) {
    const el = row.current;
    if (!el || el.children.length < 2) return;
    const step = el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left;
    const end = el.scrollWidth - el.clientWidth;
    const target = direction > 0 && el.scrollLeft >= end - 1 ? 0 :
      direction < 0 && el.scrollLeft <= 1 ? end : el.scrollLeft + direction * step;
    el.scrollTo({left:target,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  return <>
    <div className="invite-row-title">
      <h2 id="contribution-title">How you can contribute</h2>
      <button type="button" aria-label="Previous contribution types" aria-controls="contribution-types" onClick={()=>move(-1)}><ChevronLeft/></button>
      <button type="button" aria-label="More contribution types" aria-controls="contribution-types" onClick={()=>move(1)}><ChevronRight/></button>
    </div>
    <div id="contribution-types" className="invite-roles" tabIndex={0} ref={row} role="region" aria-labelledby="contribution-title">{children}</div>
  </>;
}
