// The turn of the year in the phone view: fireworks in the New Year's night, and in January a farewell to the books of the old year.
import {dayPhase} from "./daylight.mjs";

// From nightfall on 31 December until dawn on 1 January.
export function isFireworksNight(date){
  if(dayPhase(date)!=='night')return false;
  const month=date.getMonth(),day=date.getDate(),hour=date.getHours();
  return month===11&&day===31&&hour>=12||month===0&&day===1&&hour<12;
}
// The new year while it is still new (all of January), otherwise 0.
export function newYearOf(today){return today.slice(5,7)==='01'?Number(today.slice(0,4)):0;}

// Digits as lights, seven rows of five.
const DIGITS=['01110100011001110101110011000101110','00100011000010000100001000010001110','01110100010000100010001000100011111','11111000100010000010000011000101110','00010001100101010010111110001000010','11111100001111000001000011000101110','00110010001000011110100011000101110','11111000010001000100010000100001000','01110100011000101110100011000101110','01110100011000101111000010001001100'];
// The places of the lights of a digit: [column 0 to 4, row 0 to 6].
export function digitLights(digit){return [...(DIGITS[digit]||'')].flatMap((on,index)=>on==='1'?[[index%5,Math.floor(index/5)]]:[]);}
