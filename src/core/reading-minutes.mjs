// The way of read minutes from the timer into a book. Writing to the library can fail or be undone: another tab may have
// changed it first, or the app is closed before it is saved. So minutes are noted as owed first, and the note is only
// struck out once the saved library holds them. The note also carries the total it aims for, so nothing is added twice.
//
// The app may be open in two tabs, and both may note the same round. So a note also says up to which minute of its sitting
// it reaches, and the minutes of each sitting that are already counted are kept next to the notes. That list is only
// written under the lock: a tab that notes something at the same moment cannot undo it.
//
//   read(), write(list)     – the notes, kept on this device
//   readCounted(), writeCounted(list) – the minutes counted for the latest sittings, kept on this device
//   ready()                 – resolves true once the library shown here is the saved one
//   minutesOf(bookId)       – the minutes of the book in that library, or null when the book is gone
//   add(bookId,minutes,day) – adds them to the book, at once; day is when they were read, '' in a note of an older version
//   lock(task)              – runs a task while no other tab does the same
const TRIES=5,SITTINGS=20;
export function owedMinutes(stored){
  return (Array.isArray(stored)?stored:[]).filter(note=>note&&typeof note==='object'&&note.bookId&&Number(note.minutes)>0)
    .map(note=>({bookId:String(note.bookId),minutes:Math.round(Number(note.minutes)),target:Math.max(0,Math.round(Number(note.target)||0)),
      ...(note.day?{day:String(note.day)}:{}),...(note.sitting&&Number(note.upTo)>0?{sitting:String(note.sitting),upTo:Math.round(Number(note.upTo))}:{})}));
}
function countedMinutes(stored){
  return (Array.isArray(stored)?stored:[]).filter(entry=>entry&&typeof entry==='object'&&entry.sitting&&Number(entry.upTo)>0);
}
export function createMinutesLedger({read,write,ready,minutesOf,add,readCounted=()=>[],writeCounted=()=>{},lock=task=>task()}){
  let queue=Promise.resolve();
  function uncounted(note){
    const entry=countedMinutes(readCounted()).find(item=>item.sitting===note.sitting);
    return note.sitting&&entry?Math.max(0,Math.min(note.minutes,note.upTo-Number(entry.upTo))):note.minutes;
  }
  async function pay(){
    for(let tries=0;tries<TRIES;){
      if(!owedMinutes(read()).length)return;
      if(!await ready())return;
      // Read only now: while this tab waited, the other one may have noted something.
      const [note,...others]=owedMinutes(read());if(!note)return;
      const now=minutesOf(note.bookId);
      if(now===null||note.target&&now>=note.target){write(others);tries=0;continue;}
      // A note with a target was counted before, but its save was undone; it is added again as it is.
      const minutes=note.target?note.minutes:uncounted(note);
      if(!minutes){write(others);continue;}
      write([{...note,minutes,target:now+minutes},...others]);
      if(note.sitting&&!note.target)writeCounted([...countedMinutes(readCounted()).filter(entry=>entry.sitting!==note.sitting),{sitting:note.sitting,upTo:note.upTo}].slice(-SITTINGS));
      add(note.bookId,minutes,note.day||'');tries++;
    }
  }
  function settle(){queue=queue.then(()=>lock(pay)).catch(()=>{/* The note stays and is tried again next time. */});return queue;}
  return {settle,owe(bookId,minutes,sitting='',upTo=0,day=''){write([...owedMinutes(read()),{bookId,minutes,target:0,...(day?{day}:{}),...(sitting?{sitting,upTo}:{})}]);return settle();}};
}
