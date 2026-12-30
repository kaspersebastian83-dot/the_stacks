// On which days a book was read. The copy keeps it as `readDays`: {"2026-12-26":25}, the minutes of the timer on each day in
// the reader's own time zone. They are part of `readMinutes`; what was entered by hand or read before the days were kept
// has minutes but no day.
//
// A day that a correction took away stays as 0. Without that mark the sync could not tell "taken away here" from
// "never arrived there".

const whole=value=>{const number=Math.round(Number(value));return Number.isFinite(number)&&number>0?number:0;};
const sum=days=>Object.values(days).reduce((all,minutes)=>all+minutes,0);

// Every day that is noted, the oldest first, those taken away included.
export function readDaysOf(book){
  const stored=book?.readDays,out={};
  if(!stored||typeof stored!=='object'||Array.isArray(stored))return out;
  Object.keys(stored).filter(day=>/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(day)).sort().forEach(day=>{out[day]=whole(stored[day]);});
  return out;
}
export function addDayPatch(book,day,minutes){
  const days=readDaysOf(book);
  return day&&whole(minutes)?{readDays:{...days,[day]:(days[day]||0)+whole(minutes)}}:{};
}
// The total was corrected by hand. Days that no longer fit into it go from the latest back: most of the time it is the last
// round that was wrong, because the timer kept running or stood on another book.
export function fitDaysPatch(book,total){
  const days=readDaysOf(book);let over=sum(days)-whole(total);
  if(over<=0)return {};
  Object.keys(days).reverse().forEach(day=>{const less=Math.min(days[day],over);days[day]-=less;over-=less;});
  return {readDays:days};
}
// One of several times a book was read is deleted, and its minutes go with it: first those of the days it lasted, then, if the
// days still add up to more than the new total, those of the oldest ones.
export function dropDaysPatch(book,{from='',to='',minutes=0,total=0}={}){
  const days=readDaysOf(book),names=Object.keys(days);
  const take=(day,most)=>{const less=Math.min(days[day],most);days[day]-=less;return less;};
  let left=whole(minutes);
  names.filter(day=>to&&day>=from&&day<=to).forEach(day=>{left-=take(day,left);});
  let over=sum(days)-whole(total);
  names.forEach(day=>{if(over>0)over-=take(day,over);});
  return names.length?{readDays:days}:{};
}
// Two versions of one book. Every day either side knows is kept. For a day both know the later correction of the reading time
// is right; without one the higher count is, because the timer only ever adds. `least` is what the days add up to: the total of
// the book must not be less, or the next sync would come to another answer.
export function mergeReadDays(a,b){
  const corrected=copy=>String(copy?.readMinutesSetAt||''),here=readDaysOf(a),there=readDaysOf(b),same=corrected(a)===corrected(b);
  const [first,second]=corrected(a)<corrected(b)?[there,here]:[here,there],days={};
  [...new Set([...Object.keys(here),...Object.keys(there)])].sort().forEach(day=>{days[day]=same?Math.max(here[day]||0,there[day]||0):first[day]??second[day];});
  return {days,least:sum(days)};
}
