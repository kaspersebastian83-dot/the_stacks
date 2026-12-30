// Stars go from none to five in steps of a half. Everything that enters, compares or names them goes through here.
export const STAR_STEPS=[1,1.5,2,2.5,3,3.5,4,4.5,5];
export function clampRating(value){return Math.max(0,Math.min(5,Math.round((Number(value)||0)*2)/2));}
// The first tap on a star counts it in full, the second one makes it a half, the third one takes the stars away.
export function tapStar(value,star){const now=clampRating(value);return now===star?star-.5:now===star-.5?0:star;}
// How much of one star is filled: 'full', 'half' or 'none'.
export function starFill(value,star){const now=clampRating(value);return now>=star?'full':now===star-.5?'half':'none';}
// 3.5 is written 3½, and a half alone ½.
export function starsNumber(value){const now=clampRating(value),whole=Math.floor(now);return now===whole?String(whole):`${whole||''}½`;}
export function starsLabel(value,[one,many]=['Stern','Sterne']){const now=clampRating(value);return now?`${starsNumber(now)} ${now<=1?one:many}`:'';}
