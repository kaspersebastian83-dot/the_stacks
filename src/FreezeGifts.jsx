import React,{useCallback,useContext,useEffect,useId,useMemo,useState} from "react";
import {freezeGifts} from "./core/book-freeze.mjs";
import {Cloud,Grass,Leaf,Lying,SkyContext,Star,Stars,fill} from "./mobile/drawings.jsx";

// The surprises of the book freeze: three flowers of the coming spring for the way, four finds from the sea for the days without buying.

// Which of them this device has already unwrapped. Only that is stored; what has been earned follows from the freeze itself.
const SEEN_KEY='bookCatalog:freezeGifts:v1';
function readSeen(){try{const stored=JSON.parse(localStorage.getItem(SEEN_KEY)||'[]');return Array.isArray(stored)?stored:[];}catch{return [];}}
export function useFreezeGifts(freeze){
  const [seen,setSeen]=useState(readSeen),all=useMemo(()=>freezeGifts(freeze),[freeze]);
  const fresh=useMemo(()=>freeze.phase==='off'?[]:all.filter(gift=>gift.got&&!seen.includes(gift.key)),[all,seen,freeze.phase]);
  // The list stays short: a freeze has seven surprises, and a few more when finds come again.
  const unwrap=useCallback(()=>{if(fresh.length)setSeen(known=>[...known,...fresh.map(gift=>gift.key)].slice(-60));},[fresh]);
  useEffect(()=>{if(seen.length)try{localStorage.setItem(SEEN_KEY,JSON.stringify(seen));}catch{/* They are wrapped again next time. */}},[seen]);
  return {all,fresh,unwrap};
}

// Every drawing stands with its foot at 0,0 and is about 40 high.
const petal=(length,width)=>`M0 0 C${width} ${-length*.3} ${width*.8} ${-length*.85} 0 ${-length} C${-width*.8} ${-length*.85} ${-width} ${-length*.3} 0 0Z`;
const DRAWINGS={
  snowdrop:<g>
    <Leaf x={-2} y={0} length={25} width={4} turn={-20} colour="teal" rib={false}/><Leaf x={2} y={0} length={21} width={4} turn={24} colour="teal2" rib={false}/>
    <path strokeWidth="1.8" d="M0 0 C-1 -16 -2 -30 4 -36 C8 -40 13 -38 13 -32"/>
    <g transform="translate(13 -31) rotate(180)"><path d={petal(15,5)} transform="rotate(34)" style={fill('cloud')}/><path d={petal(15,5)} transform="rotate(-34)" style={fill('cloud')}/><path d={petal(16,5.4)} style={fill('cloud')}/></g>
    <ellipse cx="13" cy="-31.5" rx="3.4" ry="2.8" style={fill('teal')}/>
  </g>,
  crocus:<g>
    {[-34,-14,16,36].map((turn,index)=><Leaf key={turn} x={0} y={0} length={index%3?25:20} width={2.6} turn={turn} colour={index%2?'teal2':'teal'} rib={false}/>)}
    <path strokeWidth="3.4" d="M0 0 V-17"/><path strokeWidth="1.2" d="M0 0 V-17" style={{stroke:'var(--rd-cloud)'}}/>
    <g transform="translate(0 -15)"><path d={petal(23,7)} transform="rotate(26)" style={fill('blue2')}/><path d={petal(23,7)} transform="rotate(-26)" style={fill('blue2')}/>
      <path strokeWidth="2.6" d="M0 -8 L-2.2 -22.5 M0 -8 L2.4 -23" style={{stroke:'var(--rd-must)'}}/><path d={petal(21,7.4)} style={fill('blue2')}/><path strokeWidth=".8" d="M0 -3 V-15 M-9 -9 l-4 -7 M9 -9 l4 -7"/></g>
  </g>,
  daffodil:<g>
    <Leaf x={-3} y={0} length={31} width={3.4} turn={-17} colour="teal" rib={false}/><Leaf x={3} y={0} length={27} width={3.4} turn={20} colour="teal2" rib={false}/><path strokeWidth="1.8" d="M0 0 C-1 -10 1 -20 0 -27"/>
    <g transform="translate(0 -31)">{[0,60,120,180,240,300].map(turn=><path key={turn} d={petal(13.5,5)} transform={`rotate(${turn+30})`} style={fill('must')}/>)}
      <circle r="5.6" style={fill('coral')}/><circle r="3" strokeWidth=".9" style={fill('must')}/></g>
  </g>,
  shell:<g transform="translate(0 -1) rotate(-6)">
    <path d="M-5 0 L-7 -5 C-17 -9 -19 -19 -13 -24 C-10 -30 -4 -31 0 -29 C4 -31 10 -30 13 -24 C19 -19 17 -9 7 -5 L5 0Z" style={fill('coral')}/>
    <path strokeWidth=".9" d="M-2 -4 L-12 -20 M-1 -4 L-6 -26 M0 -4 V-27 M1 -4 L6 -26 M2 -4 L12 -20 M-7 -5 H7"/>
  </g>,
  starfish:<g transform="translate(0 -16) rotate(12)">
    <path strokeWidth="1.3" d={[0,1,2,3,4].map(arm=>{const at=(turn,r)=>{const angle=(turn-90)*Math.PI/180;return `${Math.round(Math.cos(angle)*r*10)/10} ${Math.round(Math.sin(angle)*r*10)/10}`;},turn=arm*72;return `${arm?'L':'M'}${at(turn-36,6.4)} Q${at(turn-13,11)} ${at(turn-10,16.5)} Q${at(turn,20.5)} ${at(turn+10,16.5)} Q${at(turn+13,11)} ${at(turn+36,6.4)}`;}).join(' ')+'Z'} style={fill('must')}/>
    {[0,72,144,216,288].flatMap(turn=>[5,9.5,14].map(r=><circle key={turn+' '+r} cx="0" cy={-r} r={r>12?.8:1.1} strokeWidth=".7" transform={`rotate(${turn})`} style={fill('cloud')}/>))}
  </g>,
  bottle:<g transform="translate(-3 -9) rotate(-16)">
    <path d="M-20 -8 H6 C11 -8 12 -4 17 -4 H22 V4 H17 C12 4 11 8 6 8 H-20 C-24 8 -24 -8 -20 -8Z" style={fill('mint')}/>
    <rect x="-16" y="-4.6" width="18" height="9.2" rx="1.6" strokeWidth="1" style={fill('cloud')}/><path strokeWidth=".9" d="M-12 -1.6 h9 M-12 1.4 h6"/><path strokeWidth="2.4" d="M-6.5 -4.4 v8.8" style={{stroke:'var(--rd-coral)'}}/>
    <rect x="22" y="-3.2" width="6" height="6.4" rx="1.4" style={fill('must')}/><path strokeWidth="1.1" d="M-19 -5 H4" style={{stroke:'var(--rd-cloud)'}}/>
  </g>,
  // The treasure is what the reader already has: books.
  chest:<g>
    <path d="M-19 -17 L-17 -33 C-16 -39 16 -39 17 -33 L19 -17Z" style={fill('rock')}/><path strokeWidth=".9" d="M-12 -18 L-11 -36 M12 -18 L11 -36"/>
    <Lying x={-15} y={-20} width={17} height={5} colour="var(--rd-coral)"/><Lying x={-13} y={-25} width={16} height={5} colour="var(--rd-mint)" flip/>
    <g transform="translate(9 -15) rotate(12)"><rect x="-4.5" y="-14" width="5" height="14" style={fill('blue2')}/><rect x=".5" y="-12" width="4.5" height="12" style={fill('cloud')}/></g>
    <rect x="-19" y="-16" width="38" height="16" rx="1.5" style={fill('must')}/><path strokeWidth=".9" d="M-19 -8 H19"/><path d="M-14 -16 h4 v16 h-4Z M10 -16 h4 v16 h-4Z" style={fill('rock')}/>
    <rect x="-3.6" y="-13" width="7.2" height="8" rx="1.4" style={fill('cloud')}/><path strokeWidth="1.4" d="M0 -10 v2.4"/>
  </g>
};

export function GiftArt({thing,size=30}){return <svg className="rd-draw freeze-art" width={size} height={size} viewBox="-22 -42 44 44" aria-hidden="true" focusable="false">{DRAWINGS[thing]}</svg>;}
export function GiftParcel(){
  return <svg className="rd-draw freeze-parcel" width="26" height="28" viewBox="-14 -28 28 29" aria-hidden="true" focusable="false">
    <rect x="-11" y="-16" width="22" height="16" rx="1.5" style={fill('blue2')}/><rect x="-2.2" y="-16" width="4.4" height="16" strokeWidth=".9" style={fill('must')}/>
    <g className="freeze-parcel-lid"><rect x="-13" y="-19.5" width="26" height="5" rx="1.5" style={fill('blue2')}/><path strokeWidth="1" d="M0 -19.5 c-9 -1 -10 -8 -5 -8 c3 0 5 4 5 8 c0 -4 2 -8 5 -8 c5 0 4 7 -5 8Z" style={fill('must')}/></g>
  </svg>;
}

// The picture of all surprises: the flowers stand on the dune, the finds lie on the sand. What has not come yet is an empty place
// with its interval in it and does not say what it will be. A find that a slip has given back to the sea stays there as a pale memory.
const PLACES={quarter:[34,96],half:[74,87],threequarters:[116,94],streak7:[160,137],streak14:[205,142],streak30:[254,138],streak60:[306,143]};
const SIGNS={quarter:'¼',half:'½',threequarters:'¾',streak7:'7',streak14:'14',streak30:'30',streak60:'60'};
export function GiftBeach({gifts,fresh,label}){
  const sky=useContext(SkyContext),clip='freeze-beach-'+useId().replace(/[^a-zA-Z0-9]/g,'');
  return <svg className="rd-draw freeze-beach" viewBox="0 0 340 156" role="img" aria-label={label}>
    <defs><clipPath id={clip}><rect x="2" y="2" width="336" height="152" rx="11"/></clipPath></defs>
    <g className={'rd-world rd-world-'+sky.phase} clipPath={`url(#${clip})`}>
      <rect width="340" height="156" stroke="none" style={fill('sky')}/>
      {sky.phase==='night'?<Stars list={[[150,20,.8],[186,34,.6],[222,16,1],[318,40,.7],[60,22,.7],[24,40,.6]]}/>:null}
      <circle cx="286" cy="30" r="13" style={fill('sun')}/>
      <Cloud x={214} y={66} size={.62}/><Cloud x={300} y={66} size={.42}/>
      <path d="M0 66 H340 V156 H0Z" style={fill('sea')}/>
      <path strokeWidth="1" opacity=".6" style={{stroke:'var(--rd-foam)'}} d="M170 76 h16 M236 74 h22 M206 86 h12 M296 82 h18"/>
      <path strokeWidth="2.2" className="freeze-foam" style={{...fill('sand'),stroke:'var(--rd-foam)'}} d="M120 112 Q160 94 200 101 T270 99 T346 104 V160 H120Z"/>
      <path stroke="none" style={fill('sand')} d="M-4 104 Q30 82 74 86 Q126 88 150 112 L190 160 H-4Z"/><path d="M-4 104 Q30 82 74 86 Q126 88 150 112"/>
      <Grass x={10} y={110} blades={5} length={24} spread={46}/><Grass x={136} y={106} blades={4} length={17} spread={44}/>
      <path strokeWidth=".9" opacity=".5" d="M20 128 h6 M58 118 h5 M92 134 h7 M124 124 h4 M180 126 h5 M228 122 h4 M280 124 h6 M44 146 h5 M150 150 h7 M232 150 h5"/>
      {gifts.map(gift=>{
        const [x,y]=PLACES[gift.id],isNew=fresh.some(other=>other.key===gift.key),lost=!gift.got&&gift.times>0;
        return <g key={gift.id} transform={`translate(${x} ${y})`} data-gift={gift.id}>
          {gift.got?<g className={isNew?`freeze-arrive freeze-arrive-${gift.kind}`:undefined}>{DRAWINGS[gift.thing]}</g>
            :lost?<><g className="freeze-lost">{DRAWINGS[gift.thing]}</g><g transform="translate(15 -31)"><circle r="9" strokeWidth="1.1" className="freeze-place-ring"/><text y="3.6" textAnchor="middle" stroke="none" className="freeze-sign freeze-sign-small">{SIGNS[gift.id]}</text></g></>
            :<g transform="translate(0 -15)"><circle r="13" strokeDasharray="3.5 3" className="freeze-place-ring"/><text y="4.6" textAnchor="middle" stroke="none" className="freeze-sign">{SIGNS[gift.id]}</text></g>}
        </g>;})}
    </g>
    <rect x="2" y="2" width="336" height="152" rx="11" style={{stroke:'var(--rd-line,var(--sb-ink))'}}/>
  </svg>;
}

// What has just been unwrapped, large, with its name and what it is for.
export function GiftReveal({gifts,words}){
  if(!gifts.length)return null;
  const size=gifts.length>2?62:84;
  return <ul className="freeze-reveal" role="status">{gifts.map((gift,index)=><li key={gift.key} style={{'--freeze-wait':`${200+index*260}ms`}}>
    <svg className="rd-draw" width={size} height={size} viewBox="-30 -48 60 56" aria-hidden="true" focusable="false">
      <ellipse cx="0" cy="1" rx="22" ry="4.5" strokeWidth="1" style={fill('sand')}/>
      <g className={`freeze-arrive freeze-arrive-${gift.kind}`}>{DRAWINGS[gift.thing]}</g>
      {[[-25,-34,4],[25,-40,3.4],[26,-12,3],[-27,-10,2.8]].map(([x,y,size])=><g key={x+' '+y} className="freeze-spark" style={{transformOrigin:`${x}px ${y}px`}}><Star x={x} y={y} size={size}/></g>)}
    </svg>
    <span className="freeze-row-text"><b>{words.gifts[gift.thing][0]}</b><span>{words.gifts[gift.thing][1]}</span></span>
  </li>)}</ul>;
}
