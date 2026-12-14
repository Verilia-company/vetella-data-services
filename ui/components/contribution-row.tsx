"use client";

import {useRef, type ReactNode} from "react";

export function ContributionRow({children, collaborate=false}:{children:ReactNode, collaborate?:boolean}) {
  const drag = useRef<{x:number,left:number}|null>(null);
  return <div className={collaborate?"cards three contribution-row":"invite-roles contribution-row"}
    tabIndex={0} role="region" aria-label={collaborate?"Ways to collaborate":"How you can contribute"}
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
