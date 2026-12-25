// The way of read minutes from the timer into a book. Writing to the library can fail or be undone: another tab may have
// changed it first, or the app is closed before it is saved. So minutes are noted as owed first, and the note is only
// struck out once the saved library holds them. The note also carries the total it aims for, so nothing is added twice.
//
//   read(), write(list)     – the notes, kept on this device
//   ready()                 – resolves true once the library shown here is the saved one
//   minutesOf(bookId)       – the minutes of the book in that library, or null when the book is gone
//   add(bookId,minutes)     – adds them to the book, at once
//   lock(task)              – runs a task while no other tab does the same
const TRIES=5;
export function owedMinutes(stored){
  return (Array.isArray(stored)?stored:[]).filter(note=>note&&typeof note==='object'&&note.bookId&&Number(note.minutes)>0)
    .map(note=>({bookId:String(note.bookId),minutes:Math.round(Number(note.minutes)),target:Math.max(0,Math.round(Number(note.target)||0))}));
}
export function createMinutesLedger({read,write,ready,minutesOf,add,lock=task=>task()}){
  let queue=Promise.resolve();
  async function pay(){
    for(let tries=0;tries<TRIES;){
      const notes=owedMinutes(read());if(!notes.length)return;
      if(!await ready())return;
      const [note,...others]=notes,now=minutesOf(note.bookId);
      if(now===null||note.target&&now>=note.target){write(others.concat(owedMinutes(read()).slice(notes.length)));tries=0;continue;}
      write([{...note,target:now+note.minutes},...owedMinutes(read()).slice(1)]);
      add(note.bookId,note.minutes);tries++;
    }
  }
  function settle(){queue=queue.then(()=>lock(pay)).catch(()=>{/* The note stays and is tried again next time. */});return queue;}
  return {settle,owe(bookId,minutes){write([...owedMinutes(read()),{bookId,minutes,target:0}]);return settle();}};
}
