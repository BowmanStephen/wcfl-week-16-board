// The Card tab: your picks for the week as one slip, a line each. It turns leans into picks, sizes them up to ten,
// and tracks which ones are in on Splash. The rules it follows are in rules.js, and the words are in GLOSSARY.md.
// index.html loads this before its own script, so nothing here may touch the page or the games until it is called.

// The 5 is once a season. It's gone if you say so, or if one went in in another week. Both are read from the saved weeks, so they reach your other devices.
let superUsed=false;
function readSeason(){superUsed=!!P.super;let keys=[];try{keys=Object.keys(localStorage)}catch{}
for(const k of keys)if(k.startsWith('wcfl-week-')&&k!='wcfl-week-'+WEEK.id)try{const d=JSON.parse(localStorage.getItem(k))||{};
if(d.super||Object.values(d).some(v=>v?.units==5&&v.number!=null))superUsed=true}catch{}}

let flash=null;     // the pick you tried to flip in the game list after it went in
let entered=[];     // games just marked in, while Undo is on offer
let justCopied=[];  // picks you just copied, while marking them in is on offer
let gone=null;      // the pick you just dropped, while Undo is on offer
let settled=null;   // the missed pick you just said you forgot, while Undo is on offer
let asked=null;     // the size you tapped that has no room, as [game id, size]
let saidLast='';    // what the headline said and which pick it was about
let movedAt=0;      // when a tap last moved the lines around

const byId=id=>D.games.find(g=>g.id==id),nameOf=(g,s)=>E(team(g,s).nm),list=L=>L.join(', ').replace(/, ([^,]*)$/,' and $1');
const unitsOf=n=>n+(n==1?' unit':' units');
const stageOf=g=>Rules.stage(myPick(g),{started:shutAt(g),final:!!scoreOf(g)?.end,off:!!g.off});
const mine=()=>D.games.filter(g=>myPick(g)),missed=()=>mine().filter(g=>stageOf(g)=='missed');
// A missed pick never went in, so its units are free again.
const onCard=()=>mine().filter(g=>stageOf(g)!='missed');
const contestNumber=(g,s)=>Rules.numberFor(sideOf(g,s),g.cs);
// The number a side is judged on: yours once the pick is in, and Splash's until then.
const numberOn=(g,s)=>{const p=myPick(g);return Rules.numberOf(p?.side==s?p:null,contestNumber(g,s))},yours=(g,s)=>sg(numberOn(g,s));
const isIn=g=>myPick(g)?.number!=null;
// A pick marked in after kickoff stays open to correction, because the mark is a memory of what is on Splash.
const canEdit=g=>!shutAt(g)||isIn(g)&&myPick(g).at>=Date.parse(g.t);

const sizesWithout=g=>onCard().filter(x=>x!=g).map(x=>myPick(x).units).filter(Boolean);
const openWithout=g=>D.games.filter(x=>x!=g&&!shutAt(x)&&!myPick(x)?.units).length;
const cardNow=()=>Rules.card(sizesWithout(null),openWithout(null),superUsed);
// A size fits if a legal card still has room for it. Making a pick smaller is always allowed, or a full card could never change.
function fits(g,u){const was=myPick(g)?.units;if(was&&u<=was&&stageOf(g)!='missed')return true;
return!['over','mix'].includes(Rules.card([...sizesWithout(g),u],openWithout(g),superUsed).state)}
// The size a new pick starts with: the lean's own size if there's room, then 1, then none.
const startSize=(g,s)=>[g.card&&leanOf(g)==s?g.card.u:1,1].find(u=>fits(g,u))??null;

// Room for a pick at some size, even if it's one that nothing starts with. Five 1s and a 3 only take a 2.
const roomFor=g=>Rules.SIZES.some(u=>fits(g,u));
// What else has to change before a size with no room fits, or null if nothing can.
function swapFor(g,u){const x=facts(),L=movable().filter(y=>y!=g),p=Rules.plan([...x.in,u],sizes(L),openWithout(g),superUsed);return p&&p.change.length?p.change.map(([i,v])=>[L[i],v]):null}

// A new pick on a side. If you dropped that same side earlier, it comes back with its size and reason.
function newPick(g,side){const was=dropped.get(g.id+side);return{...was,side,number:null,at:null,units:was&&(!was.units||fits(g,was.units))?was.units:startSize(g,side)}}

const waiting=()=>mine().filter(g=>stageOf(g)=='pick').sort((a,b)=>Date.parse(a.t)-Date.parse(b.t));
const readyToMark=()=>waiting().filter(g=>myPick(g).units);
const minutesTo=g=>Math.ceil((Date.parse(g.t)-Date.now())/6e4);
const openLeans=()=>D.games.filter(g=>g.card&&!shutAt(g)&&!myPick(g)&&startSize(g,leanOf(g))).sort((a,b)=>Date.parse(a.t)-Date.parse(b.t));

const roomyLean=()=>D.games.filter(g=>g.card&&!shutAt(g)&&!myPick(g)&&roomFor(g)).sort((a,b)=>Date.parse(a.t)-Date.parse(b.t))[0];

// Missed picks you haven't said anything about yet. One whose game was called off can't win or lose, so it isn't worth asking about.
const unanswered=()=>missed().filter(g=>!myPick(g).forgot&&!g.off);
// What the rules need to know about the card. The picks that can still change are listed with the board's biggest leans first, so those are the ones a fix makes bigger.
const byLean=(a,b)=>(b.card?.u||0)-(a.card?.u||0)||edge(b,myPick(b).side,-b.mk)-edge(a,myPick(a).side,-a.mk);
const movable=()=>readyToMark().sort(byLean);
// Picks that are in but can still come back out, because their games haven't started.
const comeBack=()=>onCard().filter(g=>isIn(g)&&!shutAt(g)&&myPick(g).units).sort(byLean);
const sizes=L=>L.map(g=>myPick(g).units);
// Picks that can still go in. One with no size and no room for one can't.
const canGoIn=()=>waiting().filter(g=>myPick(g).units||roomFor(g));
const noReason=()=>onCard().filter(g=>!shutAt(g)&&myPick(g).units&&!myPick(g).reason).sort((a,b)=>Date.parse(a.t)-Date.parse(b.t));
const inSizes=()=>onCard().filter(isIn).map(g=>myPick(g).units).filter(Boolean);
const facts=()=>({in:inSizes(),back:sizes(comeBack()),out:sizes(movable()),open:openWithout(null),superUsed,missed:unanswered().length,minutes:canGoIn()[0]?minutesTo(canGoIn()[0]):Infinity});
const unitState=()=>Rules.headline({...facts(),missed:0,minutes:Infinity});
// The changes that make the nearest legal card, and what to add after them. With `alone`, only a fix that needs no new pick.
// If nothing else works, picks that are in can come back out and change too.
function fix(alone){const x=facts(),out=movable(),back=comeBack(),open=alone?0:x.open,p=Rules.plan(x.in,x.out,open,superUsed),q=!p&&!alone&&Rules.plan(Rules.without(x.in,x.back),[...x.out,...x.back],open,superUsed),L=p?out:[...out,...back],r=p||q;
return r&&{add:r.add,change:r.change.map(([i,u])=>[L[i],u])}}
// Whether putting this pick in at its size leaves no way to a legal card, when changing it first would.
const spoils=g=>{const x=facts(),u=myPick(g).units;return!!u&&!!Rules.plan(x.in,x.out,x.open,superUsed)&&!Rules.plan([...x.in,u],Rules.without(x.out,[u]),x.open,superUsed)};
const fixText=({change,add})=>list([...change.flatMap(([g,u],i)=>{const nm=nameOf(g,myPick(g).side);return isIn(g)&&u?[`take ${nm} back out`,`make it a ${u}`]:u?`${i&&!isIn(change[i-1][0])&&change[i-1][1]?'':'make '}${nm} a ${u}`:`drop ${nm}`}),...(add.length?[`add ${sizesInWords(add)}`]:[])]);
const cap=t=>t[0].toUpperCase()+t.slice(1);

const COUNT=['no','one','two','three','four','five','six'];
const sizesInWords=r=>list([5,3,2,1].map(u=>[u,r.filter(x=>x==u).length]).filter(x=>x[1]).map(([u,n])=>n==1?`a ${u}`:`${COUNT[n]} ${u}s`));
const anyOf=L=>L.map(sizesInWords).join(', or ');
// When the games run out. A card that needs seven more is dead once fewer than seven are still to kick off.
function lastCall(c){const all=c.needs||[],plain=all.filter(m=>!m.includes(5)),n=Math.min(...(plain.length?plain:all).map(m=>m.length));if(!(n>=3&&n<99))return'';
const open=D.games.filter(g=>!shutAt(g)&&!myPick(g)?.units).sort((a,b)=>Date.parse(b.t)-Date.parse(a.t));if(open.length<n)return'';
// Said when it matters: before you start, and once the last call is within a day.
if(c.used&&Date.parse(open[n-1].t)-Date.now()>864e5)return'';
return` ${plain.length<all.length?'Without the 5, you':'You'} need ${n}${c.used?' more':''} games, and after ${short(open[n-1].t)} there won't be enough left.`}
function says(){const c=cardNow(),is=unitState(),n=openWithout(null),left=10-c.used,blank=onCard().filter(g=>!myPick(g).units).length,todo=readyToMark().length;
return{empty:'Nothing on your card yet.'+lastCall(c),done:'Ten units. Your card is legal and all in on Splash.',ten:`Ten units. Your card is legal, with ${todo} still to put in.`,under:`${unitsOf(left)} left. Finish with ${anyOf(c.needs||[])}.${lastCall(c)}`,
few:`${unitsOf(left)} left and only ${n} open game${n==1?'':'s'}. Bigger sizes still get you to ten.`,mix:`${unitsOf(c.used)}, but no legal card has these sizes.`,over:`${unitsOf(c.over)} over. Shrink or drop a pick.`,
back:`${unitsOf(c.used)} on your card, and no legal card with what's in on Splash now.`,dead:n?`${c.used?`${unitsOf(c.used)} on your card.`:'Nothing on your card.'} No legal card is left with ${n} open game${n==1?'':'s'}.`:`${c.used?`${unitsOf(left)} unused.`:'No picks went in.'} Every game has closed.`}[is]
+(blank?` ${blank} pick${blank==1?' has':'s have'} no size yet.`:'')}
const meter=()=>Parts.meter({says:says(),picks:onCard().map(g=>{const p=myPick(g);return{units:p.units,tone:tone(p.side),in:p.number!=null}})});

// Undo outlives kickoff for ten minutes, so a slip of the finger at 12:59 isn't stuck. The pick goes back to Missed.
const undoable=()=>entered.map(byId).filter(g=>isIn(g)&&(canEdit(g)||Date.now()-Date.parse(g.t)<6e5));
// The headline: the one thing to do next, in the order of docs/flows/card.md, with one main button.
const pickTile=(g,s,units)=>Parts.tile({name:team(g,s).nm,number:yours(g,s),note:`${where(g,s)}, ${short(g.t)}`,units,tone:tone(s),logo:disc(team(g,s))});
// What a fix changes, written down on its button, so a tap can't do anything but what it said.
const sign=change=>change.map(([g,u])=>g.id+':'+u).join();
const act=(x,label,g,o='')=>`<button data-x="${x}" ${g?`data-i="${g.id}"`:''} ${o}>${label}</button>`;
const inOne=(id,title,text,body='',hot)=>`<section class="hl${hot?' hot':''}" data-d="hl-${id}" tabindex="-1" aria-label="Next"><div class="ht" role="status"><h2>${title}</h2>${text?`<p>${text}</p>`:''}</div>${body}</section>`;
// The next pick to put in. One with no size asks for that first.
const putIn=(g,p=myPick(g),ask)=>pickTile(g,p.side,p.units)+(ask&&p.units?reason(g,p,'h'):'')+(p.units?act('in',"It's in",g,`class="go" data-t="${p.side}" aria-label="It's in: mark ${nameOf(g,p.side)} in on Splash"`):`<p>${roomFor(g)?'Pick a size first.':'No room for it. Shrink or drop another pick.'}</p>${sizer(g,p)}${noRoom(g)}`);
// The board's copy of a Splash number doesn't update, so say how old it is wherever you're about to lock one.
const numberAge=()=>`Splash number from ${E(WEEK.splashAt)}.`;
function headline(){const is=Rules.headline(facts()),w=canGoIn(),first=w[0],blank=w.find(g=>!myPick(g).units),lean=openLeans()[0]||roomyLean(),n=nm=>nameOf(nm,myPick(nm).side);
if(is=='hour'&&spoils(first)){const p=fix(),m=minutesTo(first);return inOne('hour',`${n(first)} isn't in on Splash`,`It kicks off in ${m} minute${m==1?'':'s'}, and the card can't reach ten with it as a ${myPick(first).units}.`,pickTile(first,myPick(first).side,myPick(first).units)+act('fix',cap(fixText({...p,add:[]})),null,`class="go" data-p="${sign(p.change)}"`),true)}
if(is=='hour'){const same=w.filter(g=>g.t==first.t),many=same.length>1,m=minutesTo(first);
return inOne('hour',`${list(same.map(n))} ${many?"aren't":"isn't"} in on Splash`,`${many?'They kick':'It kicks'} off in ${m} minute${m==1?'':'s'}. Put ${many?'them':'it'} in, then mark ${many?'each one':'it'} here. ${numberAge()}`,putIn(first),true)}
if(is=='missed'){const L=unanswered(),g=L[0],p=myPick(g),room=canBeIn(g);
return inOne('missed',`Missed: ${n(g)} ${line(g,p.side)}`,`${room?"You never marked it in. Did you put it in on Splash?":`Its ${unitsOf(p.units)} don't fit your card now. If it was in, shrink or drop another pick first.`}${L.length>1?` ${L.length-1} more after this.`:''}`,pickTile(g,p.side,p.units)+missButtons(g,room))}
if(blank&&['empty','under'].includes(is))return inOne('size',`${n(blank)} needs a size`,'',pickTile(blank,myPick(blank).side)+sizer(blank,myPick(blank))+noRoom(blank));
if(is=='empty')return inOne('empty','Start with the board\'s leans','',(lean?take():'')+anyGame());
if(is=='ten')return inOne('ten','Next to put in',(first.t==w.at(-1).t?'':'Soonest kickoff first. ')+numberAge(),putIn(first,myPick(first),true));
if(is=='done'){const soon=onCard().filter(g=>!shutAt(g)).sort((a,b)=>Date.parse(a.t)-Date.parse(b.t))[0];const bare=noReason().length,next=soon?`${n(soon)} kicks off ${short(soon.t)}.`:'';
return bare?inOne('done','All in',`${next} ${bare} pick${bare==1?' has':'s have'} no reason yet. You can add one until kickoff.`,act('reasons','Add a reason',null,'class="go"')):inOne('done','All in',`Nothing to do. ${next}`)}
if(is=='dead')return w.length?inOne('dead',"This card can't reach ten","If Splash took the picks you have, mark them in.",putIn(first)):openWithout(null)?inOne('dead',"This card can't reach ten",''):'';
if(is=='under'){if(lean)return inOne('lean','Next lean','',leanPanel(lean));
const p=fix(true),one=p&&!p.add.length&&p.change.length==1&&p.change[0][1]&&p.change[0][1]!=5;return inOne('finish','Finish your card','',(one?act('fix',cap(fixText(p)),null,`class="go" data-alone="1" data-p="${sign(p.change)}"`):'')+anyGame(!one))}
const p=fix();if(!p)return'';const outs=p.change.some(([g])=>isIn(g));return inOne('fix',`${cap(fixText(p))}`,outs?p.change.some(([g,u])=>isIn(g)&&u)?'Change it on Splash too, then mark it in again.':'Drop it on Splash too.':p.add.length?`Then take ${p.add.length==1?'one more game':`${COUNT[p.add.length]||p.add.length} more games`} and the card is legal.`:'That makes the card legal again.',p.change.length?act('fix',outs?p.change.some(([g,u])=>isIn(g)&&u)?'Take it out':'Drop it':p.change.length>1?'Change them':'Change it',null,`class="go" data-p="${sign(p.change)}"`):anyGame(true))}
const anyGame=main=>`<button class="${main?'go':'lk'}" data-f="all">Take a side in any ${main?'':'other '}game</button>`;
// Enough to say yes or no to a lean: your number, how it compares, and what the prices say.
function leanPanel(g){const s=leanOf(g),o=opp(g,s).ab;return `${pickTile(g,s,startSize(g,s))}<div class="hw" style="${tone(s)}">${Parts.gap({label:'Market',points:edge(g,s,-g.mk)})}<div class="cov">${prices(g,s)}</div></div>
${act('take','Take it',g,`class="go" data-t="${s}" aria-label="Take it: ${nameOf(g,s)}"`)}${act('take',`${nameOf(g,o)} ${line(g,o)} instead`,g,`class="gh" data-t="${o}"`)}${take()}`}
const canBeIn=g=>{const p=myPick(g);return!p.units||fits(g,p.units)};
const missButtons=(g,room)=>act('was','It was in',g,`class="go" ${room?'':'disabled'}`)+(!myPick(g).forgot?act('forgot','I forgot it',g,'class="gh"'):'');

function notices(){let h='';
if(gone&&!myPick(gone.g)&&!gone.before?.some(([g])=>shutAt(g)))h+=`<p class="al" data-d="gone" role="status"><b>Dropped ${nameOf(gone.g,gone.side)}.</b><button data-x="back" data-i="${gone.g.id}">Undo</button></p>`;
const S=settled&&byId(settled);if(S&&myPick(S)?.forgot)h+=`<p class="al" data-d="settled" role="status"><b>${nameOf(S,myPick(S).side)} settled as forgotten.</b><button data-x="unforget" data-i="${S.id}">Undo</button></p>`;
const E2=undoable();
return h+(E2.length?`<div class="al" data-d="undo" role="status"><b>${E2.length==1?`${nameOf(E2[0],myPick(E2[0]).side)} ${yours(E2[0],myPick(E2[0]).side)} is in.`:`${E2.length} picks are in.`}</b>${E2.length==1&&canEdit(E2[0])?halves(E2[0],'Different on Splash?',1):''}<button data-x="unmark">Undo</button></div>`:'')}

const sizer=(g,p)=>`<div class="sz" role="group" aria-label="Units on ${nameOf(g,p.side)}">${Rules.SIZES.map(u=>`<button data-x="size" data-i="${g.id}" data-u="${u}" aria-pressed="${p.units==u}" ${p.units!=u&&!fits(g,u)?'aria-disabled="true"':''}>${u}</button>`).join('')}</div>`;
// You tapped a size with no room. Say what would make room, and offer to do both at once.
function noRoom(g){if(asked?.[0]!=g.id||fits(g,asked[1]))return'';const u=asked[1],L=swapFor(g,u),nm=nameOf(g,myPick(g).side);
return `<p class="nr" data-d="nr${g.id}" role="status"><span>${L?`A ${u} on ${nm} fits if you ${fixText({change:L,add:[]})}.`:`No legal card has room for a ${u} here.`}</span>${L?act('swap',L.length>1?'Do it all':'Do both',g,`data-u="${u}" data-p="${sign(L)}"`):''}</p>`}
// Splash can show a number the board hasn't caught up with, so yours can be moved once the pick is in.
const halves=(g,says,after)=>{const b=`<button data-x="num" data-i="${g.id}" data-u="-0.5" aria-label="Half a point lower">−½</button><button data-x="num" data-i="${g.id}" data-u="0.5" aria-label="Half a point higher">+½</button>`,t=`<span>${says}</span>`;return `<div class="nu" role="group" aria-label="Your number on ${nameOf(g,myPick(g).side)}">${after?t+b:b+t}</div>`};
const nudge=(g,p)=>halves(g,p.units?unitsOf(p.units):'No size');
// Lines cluster around 3 and 7. This is the one your number is past and the market's isn't.
const keyWon=(g,s)=>{const n=contestNumber(g,s),m=s==g.h.ab?g.mk:-g.mk;return n*m>0&&[3,7].find(k=>[k,-k].some(v=>n>v&&m<=v))};
const why=(g,s)=>{const x=edge(g,s,-g.mk);return x>0?`${points(x)[0].toUpperCase()+points(x).slice(1)} better than the market${keyWon(g,s)?`, right side of the ${keyWon(g,s)}`:''}`:s==g.side?`${pc(bookCover(g,s))} to cover at the books`:'Going against the board'};
// The headline and the slip can both show the same pick's reason, so each field has its own id.
const reason=(g,p,at='r')=>shutAt(g)?p.reason?`<p class="rs">${E(p.reason)}</p>`:'':`<div class="rs"><label class="vh" for="${at}${g.id}${p.side}">Why ${nameOf(g,p.side)}, if you want to say</label><input id="${at}${g.id}${p.side}" data-r="${g.id}" maxlength="140" autocomplete="off" value="${E(p.reason)}" placeholder="${E(why(g,p.side))}?">${p.reason?'':`<button data-x="why" data-i="${g.id}" data-at="${at}" aria-label="Use the board's reason: ${E(why(g,p.side))}">Use it</button>`}</div>`;

// One line of the slip. It takes a size and a reason until it's in, then holds your number, then shows the score.
function slipLine(g){const p=myPick(g),went=isIn(g),shut=shutAt(g),edit=canEdit(g),s=shut&&standing(g,p.side,p.number),nm=nameOf(g,p.side);
const button=edit?`<button class="inb${went?' on':''}" data-x="${went?'out':'in'}" data-i="${g.id}" data-t="${p.side}" aria-label="${went?`In. Take ${nm} back out`:p.units?`It's in: mark ${nm} in on Splash`:roomFor(g)?`Pick a size for ${nm} first`:`No room for ${nm}`}" ${went||p.units?'':'disabled'}>${went?'✓ In':p.units?"It's in":roomFor(g)?'Pick a size':'No room'}</button>`:'';
return `<li class="li${flash==g.id?' flash':''}${shut?' sh':''}" data-d="s${g.id}" tabindex="-1" style="${tone(p.side)}"><button class="who2" data-jump="${g.id}">${disc(team(g,p.side))}<span><b>${nm} <span class="wide">${yours(g,p.side)}</span></b><small>${E(where(g,p.side))}, ${g.off?'units stay used':shut?s?`${s.a}\u2011${s.h}, ${clock(s)}`:'started':short(g.t)}${g.card&&leanOf(g)!=p.side?`. The board leans ${leanOf(g)}`:''}</small></span></button>
${shut?resultMark(g,s):''}${edit?went?p.units?nudge(g,p):sizer(g,p):sizer(g,p):`<span class="lu">${p.units?unitsOf(p.units):'No size'}</span>`}${button}${reason(g,p)}${edit&&!went?`<button class="dx" data-x="drop" data-i="${g.id}" aria-label="Drop ${nm}">×</button>`:''}${edit&&!went?noRoom(g):''}</li>`}
function missLine(g){const p=myPick(g),nm=nameOf(g,p.side),room=canBeIn(g);return `<li class="li ms1" data-d="m${g.id}" tabindex="-1" style="${tone(p.side)}"><button class="who2" data-jump="${g.id}">${disc(team(g,p.side))}<span><b>${nm} <span class="wide">${line(g,p.side)}</span></b><small>${E(where(g,p.side))}. ${g.off?`${OFF[g.off]} before it was marked in`:myPick(g).forgot?'You forgot it':'Not marked in at kickoff'}${p.units?`, ${unitsOf(p.units)} back`:''}</small></span></button>${act('was','It was in',g,`class="inb gh" aria-label="It was in: ${nm}" ${room?'':'disabled'}`)}</li>`}
function leanLine(g){const s=leanOf(g),o=opp(g,s).ab,n=roomFor(g);return `<li class="li le" data-d="n${g.id}" tabindex="-1" style="${tone(s)}"><button class="who2" data-jump="${g.id}">${disc(team(g,s))}<span><b>${nameOf(g,s)} <span class="wide">${line(g,s)}</span></b><small>${E(where(g,s))}, ${short(g.t)}. ${switched(g)?`Switched ${switched(g)}. `:''}${E(why(g,s))}</small></span></button><span class="lu">${unitsOf(g.card.u)}</span><button class="inb" data-x="take" data-i="${g.id}" data-t="${s}" aria-label="Take ${nameOf(g,s)}" ${n?'':'disabled'}>${n?'Take it':'No room'}</button><button class="inb gh" data-x="take" data-i="${g.id}" data-t="${o}" aria-label="Take ${nameOf(g,o)} instead">${o} ${line(g,o)}</button></li>`}

// Only a pick that is still exactly what you copied can be marked in with the rest.
const asCopied=g=>{const p=myPick(g);return[g.id,p.side,p.units,contestNumber(g,p.side)].join()};
const offerMark=()=>readyToMark().filter(g=>justCopied.includes(asCopied(g)));
function tools(){const w=readyToMark().length,n=offerMark().length;
const h=(n?`<button data-x="mark">Mark ${n==1?'it':`all ${n}`} in</button>`:'')+(w?`<button class="ghost" data-x="copy">Copy ${w} for Splash</button>`:'');return h&&`<div class="tools" data-d="tools">${h}</div>`}
// Only worth asking while a 5 could still go on this card.
const superNote=()=>onCard().some(g=>myPick(g).units==5)||!openWithout(null)?'':`<button class="lk" data-x="super" aria-pressed="${superUsed}" ${superUsed&&!P.super?'disabled':''}>${superUsed?'✓ ':''}I've used my 5 this season</button>`;

function myCard(){readSeason();const at=g=>Date.parse(g.t),L=onCard(),todo=L.filter(g=>!isIn(g)).sort((a,b)=>at(a)-at(b)),done=L.filter(isIn).sort((a,b)=>at(a)-at(b));
const leans=D.games.filter(g=>g.card&&!(L.includes(g)&&myPick(g).side==leanOf(g))),open=leans.filter(g=>!shutAt(g)&&!myPick(g)),closed=leans.filter(shutAt);
const slip=(title,G,f)=>G.length?`<h2 data-d="h-${title}">${title}</h2><ul class="sl" data-d="ul-${title}">${G.map(f).join('')}</ul>`:'';
const head=headline(),lost=mine().filter(g=>stageOf(g)=='missed');
// A headline that has just changed puts a new button under your finger, whatever changed it.
const says=(head.match(/<h2>.*?<\/h2>/)?.[0]||'')+(head.match(/data-i="\d+"/)?.[0]||'')+(head.match(/data-x="\w+"[^>]*class="go"[^>]*/)?.[0]||'');if(shown=='card'&&says!=saidLast)movedAt=Date.now();saidLast=says;
return `${tally()}${meter()}${head}${notices()}${head.includes('class="take"')?'':take()}${tools()}${slip('Not in yet',todo,slipLine)}${slip('In on Splash',done,slipLine)}${slip('Missed',lost,missLine)}
${slip('The board leans',open,leanLine)}
<p class="more" data-d="more">${['empty','under'].includes(unitState())&&openWithout(null)&&!head.includes('data-f="all"')?anyGame():''}${superNote()}</p>
${closed.length?`<h2>How the board's leans did</h2><div class="units">${closed.map((g,i)=>tile(g,i)).join('')}</div>`:''}<p class="mu sm" style="margin-top:12px">Splash lines from ${E(WEEK.splashAt)}, cover chances from the sportsbooks, ${booksNow()}.</p>`}

// Taking a side anywhere on the board. A pick that's in has to come back out first, so the slip shows it instead of flipping it.
function tapTeam(g,side){if(myPick(g)?.number!=null){flash=g.id;return false}
pi.state.change(d=>{P=d;if(readPick(d,g)?.side==side)return dropPick(d,g);
if(readPick(d,g))setPick(d,g,{side});else setPick(d,g,newPick(g,side))});return true}
function markIn(L){pi.state.change(d=>{for(const g of L){const p=readPick(d,g);if(p)setPick(d,g,{number:contestNumber(g,p.side),at:Date.now(),forgot:undefined})}});entered=L.map(g=>g.id)}
const takeOut=L=>pi.state.change(d=>{for(const g of L)if(readPick(d,g))setPick(d,g,{number:null,at:null})});
async function copyPicks(){const L=readyToMark();if(!L.length)return false;const ok=await copyText(L.map(g=>{const p=myPick(g);return `${g.a.nm} at ${g.h.nm}: ${p.side} ${line(g,p.side)}, ${unitsOf(p.units)}`}).join('\n'));if(ok)justCopied=L.map(asCopied);return ok}

// A change that drops a pick can be undone whole: every pick it touched goes back to how it was.
function undoDrop(L){const g=L.findLast(x=>x[1]===null)?.[0];if(g)gone={g,side:myPick(g).side,before:L.map(([x])=>[x,{...myPick(x)}])}}

const ACTIONS={
take(g,b){if(!myPick(g))pi.state.change(d=>setPick(d,g,newPick(g,b.t)))},
drop(g){gone={g,side:myPick(g).side};pi.state.change(d=>dropPick(d,g))},
back(g){if(gone?.before)pi.state.change(d=>gone.before.forEach(([x,p])=>setPick(d,x,p)));else if(gone&&!myPick(g))pi.state.change(d=>setPick(d,g,shutAt(g)?{...dropped.get(g.id+gone.side),number:null,at:null}:newPick(g,gone.side)));gone=null},
size(g,b){const u=+b.u,p=myPick(g);if(!p)return;if(p.units!=u&&!fits(g,u)){asked=[g.id,u];return}pi.state.change(d=>setPick(d,g,{units:u}))},
in(g,b){const p=myPick(g);if(p?.units&&(!b?.t||b.t==p.side))markIn([g])},
swap(g,b){const L=swapFor(g,+b.u);if(!L||sign(L)!=b.p)return;undoDrop([[g],...L]);
pi.state.change(d=>{for(const[x,u]of L)if(u)setPick(d,x,{units:u});else dropPick(d,x);setPick(d,g,{units:+b.u})})},
out(g){if(canEdit(g))takeOut([g])},
was(g){markIn([g])},
forgot(g){settled=g.id;pi.state.change(d=>setPick(d,g,{forgot:true}))},
fix(g,b){const p=fix(b.alone);if(!p||sign(p.change)!=b.p)return;undoDrop(p.change);
pi.state.change(d=>{for(const[g,u]of p.change){if(isIn(g))setPick(d,g,{number:null,at:null});if(u)setPick(d,g,{units:u});else dropPick(d,g)}})},
unforget(g){settled=null;pi.state.change(d=>setPick(d,g,{forgot:undefined}))},
unmark(){const L=undoable();entered=[];takeOut(L)},
mark(){markIn(offerMark());justCopied=[]},
num(g,b){pi.state.change(d=>{const p=readPick(d,g);if(p?.number!=null)setPick(d,g,{number:p.number+ +b.u})})},
why(g,b){const p=myPick(g),t=why(g,p.side);sameReason(g,t);pi.state.change(d=>setPick(d,g,{reason:t}));$(`#${b.at}${g.id}${p.side}`).focus({preventScroll:true})},
reasons(){const g=noReason()[0],i=g&&$(`#r${g.id}${myPick(g).side}`);i?.scrollIntoView({block:'center'});i?.focus({preventScroll:true})},
super(){pi.state.change(d=>{if(d.super)delete d.super;else d.super=1})},
};
const sameReason=(g,t,from)=>document.querySelectorAll(`[data-r="${g.id}"]`).forEach(i=>{if(i!=from)i.value=t});
const MOVES=['take','drop','back','in','out','was','mark','forgot','unforget','fix','swap'];
// Lines move when a pick is taken, dropped or marked, so a second tap this soon was meant for what used to be here.
const bounced=()=>Date.now()-movedAt<400;
async function cardTap(b){const {x,i}=b.dataset,g=i&&byId(i);if(MOVES.includes(x))movedAt=Date.now();
if(g&&shutAt(g)&&!(['was','forgot','unforget'].includes(x)?stageOf(g)=='missed':x=='back'||canEdit(g)))return draw();
if(x=='copy'){const ok=await copyPicks();movedAt=Date.now();draw();const c=$('[data-x=copy]');if(c){c.textContent=ok?'Copied':"Couldn't copy";setTimeout(draw,1500);if(document.activeElement==document.body)($('[data-x=mark]')||c).focus({preventScroll:true})}return}
took=null;flash=null;asked=null;if(x!='back')gone=null;if(x!='forgot')settled=null;if(!['in','was','mark','num','unmark','reasons','why'].includes(x))entered=[];
const keyed=b.matches(':focus-visible'),inHead=!!b.closest('.hl'),li=b.closest('li')?.dataset.d,next=b.closest('li')?.nextElementSibling?.dataset.d;ACTIONS[x](g,b.dataset);draw();
// The button you pressed may be gone. From the headline, the keyboard stays on the headline. From a line, it goes to that line or the next one,
// and never to a button there, so pressing Enter again can't change a pick you didn't choose.
if(document.activeElement==document.body||inHead&&document.activeElement.matches('.hl'))(inHead&&($('.hl :is(.go,[data-x=size]):not(:disabled)')||$('.hl'))||x=='size'&&$(`[data-d="${li}"] [data-u="${b.dataset.u}"]:not(:disabled)`)||x=='swap'&&$(`[data-d="${li}"]`)||$(`[data-d="${next}"]`)||$('.hl')||$('#nav [aria-current]'))?.focus({preventScroll:true});
// By keyboard, the next pick starts at its reason if it has none, so Enter alone can't skip them all.
const ask=keyed&&inHead&&x=='in'&&$('.hl input[value=""]');if(ask)ask.focus();
if(keyed&&document.activeElement!=document.body)document.activeElement.scrollIntoView({block:'nearest'})}
document.addEventListener('input',e=>{const g=byId(e.target.dataset?.r);if(g&&!shutAt(g)&&myPick(g)){sameReason(g,e.target.value,e.target);pi.state.change(d=>setPick(d,g,{reason:e.target.value}))}});
// Coming up to the headline by keyboard, show the pick its button is about, not just the button under the top bar.
document.addEventListener('focusin',e=>{const h=e.target.closest?.('.hl');if(h&&e.target.matches(':focus-visible')&&h.getBoundingClientRect().top<under())h.scrollIntoView({block:'start'})});
