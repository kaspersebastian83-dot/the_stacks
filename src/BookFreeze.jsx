import React,{useEffect,useState} from "react";
import {freezeWords,nextGiftIn,wishDay} from "./core/book-freeze.mjs";
import {GiftArt,GiftBeach,GiftParcel,GiftReveal} from "./FreezeGifts.jsx";
import {readingDate} from "./core/reading.mjs";
import "./freeze.css";

// The parts of the book freeze that the phone view and the catalogue share. Each side hands in its own words and the class
// names of its own fields and buttons, so both keep their look.

export const FREEZE_WORDS={
  en:{title:'Book freeze',open:'Book freeze and wishlist',log:'Log a slip',today:'Slip today',undo:'Undo',slips:'Slips',wishes:'Wishlist',noWishes:'Nothing on the wishlist.',wishTitle:'Title',wishAuthor:'Author',wishNote:'Note (optional)',addWish:'Add to wishlist',remove:'Remove',move:'Move to library',start:'Start',end:'End',on:'Freeze is on',wrong:'The end cannot be before the start.',
    question:'Bought during the freeze?',tick:'Tick the ones you bought.',yes:'Yes, log a slip',gift:'No, gift',owned:'No, already owned',
    logged:'Slip logged. The freeze goes on.',undone:'Slip removed',wished:'On your wishlist',alreadyWished:'Already on your wishlist',unwished:'Removed from your wishlist',
    surprises:'Surprises',waiting:count=>count===1?'A surprise is waiting':`${count} surprises are waiting`,next:days=>`Next surprise ${days===1?'tomorrow':`in ${days} days`}`,none:'none yet',
    gifts:{snowdrop:['A snowdrop','A quarter of the freeze is done.'],crocus:['A crocus','Half of the freeze is done.'],daffodil:['A daffodil','Three quarters of the freeze are done.'],shell:['A shell','7 days without buying.'],starfish:['A starfish','14 days without buying.'],bottle:['A message in a bottle','30 days without buying.'],chest:['A treasure chest full of books','60 days without buying.']}},
  de:{title:'Kaufpause',open:'Kaufpause und Wunschliste',log:'Ausrutscher eintragen',today:'Ausrutscher heute',undo:'Rückgängig',slips:'Ausrutscher',wishes:'Wunschliste',noWishes:'Noch nichts auf der Wunschliste.',wishTitle:'Titel',wishAuthor:'Autor',wishNote:'Notiz (freiwillig)',addWish:'Auf die Wunschliste',remove:'Entfernen',move:'In die Bibliothek',start:'Beginn',end:'Ende',on:'Kaufpause ist an',wrong:'Das Ende darf nicht vor dem Beginn liegen.',
    question:'In der Kaufpause gekauft?',tick:'Hake an, was du gekauft hast.',yes:'Ja, Ausrutscher eintragen',gift:'Nein, geschenkt',owned:'Nein, hatte ich schon',
    logged:'Ausrutscher eingetragen. Die Kaufpause läuft weiter.',undone:'Ausrutscher entfernt',wished:'Auf deiner Wunschliste',alreadyWished:'Steht schon auf deiner Wunschliste',unwished:'Von der Wunschliste genommen',
    surprises:'Überraschungen',waiting:count=>count===1?'Eine Überraschung wartet':`${count} Überraschungen warten`,next:days=>`Nächste Überraschung ${days===1?'morgen':`in ${days} Tagen`}`,none:'noch keine',
    gifts:{snowdrop:['Ein Schneeglöckchen','Ein Viertel der Kaufpause ist geschafft.'],crocus:['Ein Krokus','Die Hälfte der Kaufpause ist geschafft.'],daffodil:['Eine Osterglocke','Drei Viertel der Kaufpause sind geschafft.'],shell:['Eine Muschel','7 Tage ohne Kauf.'],starfish:['Ein Seestern','14 Tage ohne Kauf.'],bottle:['Eine Flaschenpost','30 Tage ohne Kauf.'],chest:['Eine Schatzkiste voller Bücher','60 Tage ohne Kauf.']}}
};

export function freezeDay(day,german=false){
  const [year,month,date]=day.split('-').map(Number);
  return new Date(year,month-1,date).toLocaleDateString(german?'de-DE':'en-GB',{day:'numeric',month:german?'long':'short',year:'numeric'});
}

const NO_GIFTS={all:[],fresh:[]};
// `gifts` are the surprises, see useFreezeGifts. Unwrapped flowers stand on the bar at their quarter, the latest find lies beside
// the days without buying. With `parcel` a line says when something waits to be unwrapped.
export function FreezeSummary({freeze,gifts=NO_GIFTS,parcel=false,german=false}){
  const words=freezeWords(freeze,german),marks=freeze.marks.length,open=gifts.all.filter(gift=>gift.got&&!gifts.fresh.includes(gift));
  const flowers=open.filter(gift=>gift.kind==='flower'),find=open.filter(gift=>gift.kind==='find').pop();
  return <span className={'freeze-summary freeze-'+freeze.phase+(german?'':' freeze-art-colours')}>
    <span className="freeze-line"><span className="freeze-streak">{words.count&&<b>{words.count}</b>} {words.label}{find&&<GiftArt thing={find.thing} size={26}/>}</span><span className="freeze-place">{words.place}</span></span>
    <span className={'freeze-bar'+(flowers.length?' freeze-bar-flowers':'')} role="img" aria-label={`${words.place}${marks?german?`, ${marks} Ausrutscher`:`, ${marks} ${marks===1?'slip':'slips'}`:''}`}>
      <span className="freeze-fill" style={{width:freeze.progress+'%'}}/>
      {freeze.marks.map((place,index)=><span key={index} className="freeze-mark" style={{left:place+'%'}}/>)}
      {flowers.map(gift=><span key={gift.id} className="freeze-flower" style={{left:gift.place+'%'}}><GiftArt thing={gift.thing} size={30}/></span>)}
    </span>
    {parcel&&gifts.fresh.length>0&&<span className="freeze-waiting"><GiftParcel/><span>{FREEZE_WORDS[german?'de':'en'].waiting(gifts.fresh.length)}</span></span>}
  </span>;
}

// Opening the page of the freeze unwraps what is waiting. It stays large until the page is closed.
export function useUnwrapped(gifts=NO_GIFTS){
  const [opened,setOpened]=useState([]),{all,fresh,unwrap}=gifts;
  useEffect(()=>{if(fresh.length){setOpened(before=>[...before,...fresh.filter(gift=>!before.some(other=>other.key===gift.key))]);unwrap?.();}},[fresh,unwrap]);
  // A slip that is logged meanwhile gives the finds back to the sea.
  return [...opened,...fresh.filter(gift=>!opened.some(other=>other.key===gift.key))].filter(gift=>all.some(other=>other.key===gift.key&&other.got));
}
export function FreezeSurprises({freeze,gifts,opened,words}){
  const got=gifts.all.filter(gift=>gift.got).map(gift=>words.gifts[gift.thing][0]),next=nextGiftIn(freeze,gifts.all);
  return <div className="freeze-surprises"><GiftBeach gifts={gifts.all} fresh={opened} label={`${words.surprises}: ${got.join(', ')||words.none}`}/>{next>0&&<span className="freeze-next">{words.next(next)}</span>}</div>;
}
export {GiftReveal};

// Dates count as soon as both are complete and in order. Until then the fields keep what was typed and the freeze stays as it was.
export function FreezeDates({freeze,onChange,words,look}){
  const [draft,setDraft]=useState({start:freeze.start,end:freeze.end});
  const complete=day=>readingDate(day)&&day>='2000';
  const change=(key,value)=>{const next={...draft,[key]:value};setDraft(next);if(complete(next.start)&&complete(next.end)&&next.start<=next.end)onChange({start:next.start,end:next.end});};
  const field=(key,label)=><label className={look.wrap}><span className={look.label}>{label}</span><input className={look.input} type="date" value={draft[key]} onChange={event=>change(key,event.target.value)}/></label>;
  return <><div className="freeze-dates">{field('start',words.start)}{field('end',words.end)}</div>
    {complete(draft.start)&&complete(draft.end)&&draft.start>draft.end&&<p className={look.quiet} role="alert">{words.wrong}</p>}</>;
}

export function WishForm({onAdd,words,look}){
  const empty={title:'',author:'',note:''};
  const [wish,setWish]=useState(empty);
  const field=(key,label)=><label className={look.wrap}><span className={look.label}>{label}</span><input className={look.input} type="text" value={wish[key]} autoComplete="off" onChange={event=>{const {value}=event.target;setWish(current=>({...current,[key]:value}));}}/></label>;
  return <form className="freeze-form" onSubmit={event=>{event.preventDefault();if(!wish.title.trim())return;onAdd(wish);setWish(empty);}}>
    {field('title',words.wishTitle)}{field('author',words.wishAuthor)}{field('note',words.wishNote)}
    <button type="submit" className={look.primary} disabled={!wish.title.trim()}>{words.addWish}</button>
  </form>;
}

export function WishRows({wishes,canMove,onMove,onRemove,words,look,german=false}){
  if(!wishes.length)return <p className={look.quiet}>{words.noWishes}</p>;
  return <ul className="freeze-rows">{wishes.map(wish=><li key={wish.id}>
    <span className="freeze-row-text"><b>{wish.title}</b>{wish.author&&<span className={look.quiet}>{wish.author}</span>}{wish.note&&<span className="freeze-note">{wish.note}</span>}{wishDay(wish)&&<span className={look.quiet}>{freezeDay(wishDay(wish),german)}</span>}</span>
    <span className="freeze-row-actions">{canMove&&<button type="button" className={look.link} onClick={()=>onMove(wish)} aria-label={`${words.move}: ${wish.title}`}>{words.move}</button>}<button type="button" className={look.link} onClick={()=>onRemove(wish)} aria-label={`${words.remove}: ${wish.title}`}>{words.remove}</button></span>
  </li>)}</ul>;
}

export function SlipRows({freeze,onUndo,words,look,german=false}){
  const today=new Set(freeze.today.map(slip=>slip.id)),earlier=freeze.slips.filter(slip=>!today.has(slip.id)).reverse();
  return <>
    {freeze.today.length>0&&<ul className="freeze-rows">{freeze.today.map(slip=><li key={slip.id}><span className="freeze-row-text"><b>{words.today}</b>{slip.title&&<span className={look.quiet}>{slip.title}</span>}</span><button type="button" className={look.link} onClick={()=>onUndo(slip)}>{words.undo}</button></li>)}</ul>}
    {earlier.length>0&&<details className="freeze-earlier"><summary>{words.slips} ({earlier.length})</summary><ul className="freeze-rows">{earlier.map(slip=><li key={slip.id}><span className="freeze-row-text"><b>{freezeDay(slip.date,german)}</b>{slip.title&&<span className={look.quiet}>{slip.title}</span>}</span></li>)}</ul></details>}
  </>;
}

// One question for everything that was added in one go. With several books only the ticked ones become slips.
export function PurchaseQuestion({books,onSlip,onNo,words,look}){
  const single=books.length===1;
  const [ticked,setTicked]=useState([]);
  const bought=single?books:books.filter(book=>ticked.includes(book.id));
  return <div className="freeze-question">
    {single?<p>{books[0].title}</p>:<><p className={look.quiet}>{words.tick}</p>
      <div className="freeze-ticks">{books.map(book=><label key={book.id}><input type="checkbox" checked={ticked.includes(book.id)} onChange={()=>setTicked(current=>current.includes(book.id)?current.filter(id=>id!==book.id):[...current,book.id])}/><span>{book.title}</span></label>)}</div></>}
    <button type="button" className={look.primary} disabled={!bought.length} onClick={()=>onSlip(bought)}>{words.yes}</button>
    <button type="button" className={look.secondary} onClick={onNo}>{words.gift}</button>
    <button type="button" className={look.secondary} onClick={onNo}>{words.owned}</button>
  </div>;
}
