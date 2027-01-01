const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

(async()=>{
  const {draftChanged}=await import('../src/core/book-changes.mjs');
  const book={id:'a',title:'Momo',tags:['x'],notes:''};
  assert.equal(draftChanged(book,{...book}),false,'an untouched book asks nothing');
  assert.equal(draftChanged(book,{...book,title:'Momo!'}),true);
  assert.equal(draftChanged(book,{...book,tags:['x','y']}),true);
  assert.equal(draftChanged(book,{...book,readMinutesSetAt:'2027-01-01',privateReviewSetAt:'2027-01-01'}),false,'a time stamp alone is no change');
  assert.equal(draftChanged(book,{...book},['  ','']),false,'an empty field is no change');
  assert.equal(draftChanged(book,{...book},['Neu']),true,'a collection typed but not added yet counts');

  const app=read('src/App.jsx'),css=read('src/styles.css'),skin=read('src/storybook.css'),phone=read('src/mobile/ReadingApp.jsx');
  const part=(text,from,to)=>{const start=text.indexOf(from),end=text.indexOf(to,start+from.length);assert.ok(start>=0&&end>start,from+' is there');return text.slice(start,end);};
  // Leaving a book with changes asks, by every way out but "Cancel".
  for(const [name,next] of [['function QuickEditDrawer(','\nfunction '],['function EditModal(','function StorageModePanel(']]){
    const code=part(app,name,next);
    assert.match(code,/draftChanged\(/,name);assert.match(code,/useModalFocus\(true,leave,/,name+' Escape asks');assert.match(code,/useBackdropClose\(leave\)/,name+' a click beside it asks');
  }
  assert.ok(!/className="modal-back" onClick=\{onClose\}/.test(app),'no window closes when a text selection ends beside it');
  assert.match(part(app,'function useModalFocus(','function Sidebar('),/OPEN_DIALOGS\[OPEN_DIALOGS\.length-1\]!==mine\)return/,'only the topmost window answers the keyboard');
  // The same in the phone view, for every sheet with something to save.
  for(const name of ['ReadingFinishSheet','ReadingEditSheet','ReadingEarlierSheet','ReadingDetailsSheet']){
    const code=part(phone,`function ${name}(`,'\n}\n');
    assert.match(code,/const guard=useUnsaved\(\[/,name);assert.match(code,/<ReadingSheet [^>]*guard=\{guard\}/,name);
  }
  // Each settings section opens under its own line.
  const settings=part(app,'function SettingsView(','\nfunction ');
  assert.match(settings,/aria-expanded=/);assert.match(settings,/className="quiet-settings-open"/);
  assert.match(css,/\.quiet-settings-menu>button[,{]/,'buttons inside a section keep their own look');
  // Text that can be read.
  const light=css.match(/--muted:(#[0-9a-f]{6})/)[1],page=css.match(/--bg:(#[0-9a-f]{6})/)[1],soft=css.match(/--soft:(#[0-9a-f]{6})/)[1],warn=css.match(/--warn-ink:(#[0-9a-f]{6})/)[1];
  const lum=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05);};
  for(const ink of [light,warn])for(const back of [page,soft])assert.ok(contrast(ink,back)>=4.5,`${ink} on ${back}`);
  for(const rule of ['.label','.overline']){const size=Number(css.match(new RegExp('\\'+rule+'\\{[^}]*font-size:(\\d+)px'))[1]);assert.ok(size>=12,rule);}
  assert.ok(!/\.overline\{[^}]*font-size:(?:\d|1[01])px/.test(skin));
  // A shelf says what its books are called.
  const card=part(app,'function BookcaseBookCard(','\nfunction ');
  assert.match(card,/book-card-plate/);assert.ok(!/book-title truncate/.test(card));
  assert.match(css,/\.book-grid\{[^}]*align-items:flex-start/);
  console.log('PASS design check: unsaved changes, settings, readable text and shelves');
})().catch(error=>{console.error(error);process.exitCode=1;});
