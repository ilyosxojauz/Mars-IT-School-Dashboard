'use client';
import { useState } from 'react';
type Point = {name:string;amount:number;students:number;attendance:number};
const chartNumber = new Intl.NumberFormat('en-US');
const formatNumber = (value:number) => chartNumber.format(value).replace(/[,\.]/g,part=>part===','?'\u00a0':',');
export function RevenueChart({series,field}:{series:Point[];field:'amount'|'students'|'attendance'}) {
  const [active,setActive]=useState<number|null>(null);
  const max=Math.max(1,...series.map(point=>point[field]));
  const step=field==='amount'?Math.pow(10,Math.max(0,Math.floor(Math.log10(max))-1)):1;
  const bound=field==='attendance'?100:Math.ceil(max/(step*4))*step*4;
  const label=(value:number)=>field==='amount'&&value>=1e6 ? formatNumber(value/1e6)+' mln' : formatNumber(value)+(field==='attendance'?'%':'');
  return <div className="plot">
    <div className="plot-labels">{[1,.75,.5,.25,0].map(r=><span key={r}>{label(bound*r)}</span>)}</div>
    <div className="plot-body"><div className="grid-lines" aria-hidden="true"/><div className="bars">{series.map((point,i)=><button type="button" key={point.name} className={'bar-item '+(i===series.length-1?'last':'')} onFocus={()=>setActive(i)} onBlur={()=>setActive(null)} onMouseEnter={()=>setActive(i)} onMouseLeave={()=>setActive(null)} onClick={()=>setActive(i)} onKeyDown={event=>{if(event.key==='Escape')setActive(null);}} aria-label={point.name+' '+label(point[field])}><span className="bar-value" style={{height:(100*point[field]/bound)+'%'}}/>{i===active&&<span className="bar-tip">{label(point[field])}</span>}</button>)}</div><div className="plot-months">{series.map(point=><span key={point.name}>{point.name}</span>)}</div></div>
  </div>;
}
