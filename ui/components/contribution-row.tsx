"use client";

import {useRef, type ReactNode} from "react";

export function ContributionRow({children, partner=false}:{children:ReactNode, partner?:boolean}) {
  const drag = useRef<{x:number,left:number}|null>(null);
  return <div className={"invite-roles contribution-row"}
    tabIndex={0} role="region" aria-label={partner?"Ways to partner":"How you can contribute"}
    onPointerDown={e=>{
      if(e.pointerType!=="mouse"||e.button!==0)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={x:e.clientX,left:e.currentTarget.scrollLeft};
    }}
    onPointerMove={e=>{
      if(drag.current&&e.currentTarget.hasPointerCapture(e.pointerId))
        e.currentTarget.scrollLeft=drag.current.left+drag.current.x-e.clientX;
    }}
    onLostPointerCapture={()=>{drag.current=null}}
  >{children}</div>;
}
