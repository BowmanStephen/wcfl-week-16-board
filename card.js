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
let movedAt=0;      // when a tap last moved the lines around

const byId=id=>D.games.find(g=>g.id==id),nameOf=(g,s)=>E(team(g,s).nm),list=L=>L.join(', ').replace(/, ([^,]*)$/,' and $1');
const unitsOf=n=>n+(n==1?' unit':' units');
const stageOf=g=>Rules.stage(myPick(g),{started:shutAt(g),final:!!scoreOf(g)?.end});
const mine=()=>D.games.filter(g=>myPick(g)),missed=()=>mine().filter(g=>stageOf(g)=='missed');
// A missed pick never went in, so its units are free again.
const onCard=()=>mine().filter(g=>stageOf(g)!='missed');
const contestNumber=(g,s)=>Rules.numberFor(sideOf(g,s),g.cs);
// The number a side is judged on: yours once the pick is in, and Splash's until then.
const numberOn=(g,s)=>{const p=myPick(g);return p?.side==s&&p.number!=null?p.number:contestNumber(g,s)},yours=(g,s)=>sg(numberOn(g,s));
const isIn=g=>myPick(g)?.number!=null;
// A pick marked in after kickoff stays open to correction, because the mark is a memory of what is on Splash.
const canEdit=g=>!shutAt(g)||isIn(g)&&myPick(g).at>=new Date(g.t);

const sizesWithout=g=>onCard().filter(x=>x!=g).map(x=>myPick(x).units).filter(Boolean);
const openWithout=g=>D.games.filter(x=>x!=g&&!shutAt(x)&&!myPick(x)?.units).length;
const cardNow=()=>Rules.card(sizesWithout(null),openWithout(null),superUsed);
// A size fits if a legal card still has room for it. Making a pick smaller is always allowed, or a full card could never change.
function fits(g,u){const was=myPick(g)?.units;if(was&&u<=was&&stageOf(g)!='missed')return true;
return!['over','mix'].includes(Rules.card([...sizesWithout(g),u],openWithout(g),superUsed).state)}
// The size a new pick starts with: the lean's own size if there's room, then 1, then none.
const startSize=(g,s)=>[g.card?.s==s?g.card.u:1,1].find(u=>fits(g,u))??null;

// A new pick on a side. If you dropped that same side earlier, it comes back with its size and reason.
function newPick(g,side){const was=dropped.get(g.id+side);return{...was,side,number:null,at:null,units:was&&(!was.units||fits(g,was.units))?was.units:startSize(g,side)}}

const waiting=()=>mine().filter(g=>stageOf(g)=='pick').sort((a,b)=>new Date(a.t)-new Date(b.t));
const readyToMark=()=>waiting().filter(g=>myPick(g).units);
const minutesTo=g=>Math.ceil((new Date(g.t)-Date.now())/6e4);
const openLeans=()=>D.games.filter(g=>g.card&&!shutAt(g)&&!myPick(g)&&startSize(g,g.card.s));
const COUNT=['no','one','two','three','four','five','six'];
const sizesInWords=r=>list([5,3,2,1].map(u=>[u,r.filter(x=>x==u).length]).filter(x=>x[1]).map(([u,n])=>n==1?`a ${u}`:`${COUNT[n]} ${u}s`));
const anyOf=L=>L.map(sizesInWords).join(', or ');
// Making a lock smaller can leave sizes no legal card has. This finds one change that puts it right, on a pick that isn't in if it can.
function wayOut(){for(const L of [waiting(),onCard().filter(g=>isIn(g)&&canEdit(g))])for(const g of L){const a=myPick(g).units;if(!a)continue;
const b=[...Rules.SIZES.filter(u=>u>a),...Rules.SIZES.filter(u=>u<a).reverse()].find(u=>['complete','under'].includes(Rules.card([...sizesWithout(g),u],openWithout(g),superUsed).state));
if(b)return` Make ${onCard().filter(x=>myPick(x).units==a).length>1?`one of the ${a}s`:`the ${a}`} a ${b}.${isIn(g)?' Take it back out first.':''}`}
return` It takes ${anyOf(Rules.MIXES.filter(m=>!(superUsed&&m[0]==5)))}.`}
// Not enough games at these sizes, but a bigger size on a pick that isn't in can still make ten.
function bigger(){const free=waiting(),p=Rules.plan(onCard().filter(isIn).map(g=>myPick(g).units).filter(Boolean),free.map(g=>myPick(g).units),D.games.filter(g=>!shutAt(g)&&!myPick(g)).length,superUsed);if(!p)return'';
const steps=[...p.change.map(([i,u])=>{const nm=nameOf(free[i],myPick(free[i]).side);return u?`make ${nm} a ${u}`:`drop ${nm}`}),...(p.add.length?[`add ${sizesInWords(p.add)}`]:[])];return`Bigger sizes still get there: ${list(steps)}.`}
// When the games run out. A card that needs seven more is dead once fewer than seven are still to kick off.
function lastCall(c){const all=c.needs||[],plain=all.filter(m=>!m.includes(5)),n=Math.min(...(plain.length?plain:all).map(m=>m.length));if(!(n>=3&&n<99))return'';
const open=D.games.filter(g=>!shutAt(g)&&!myPick(g)?.units).sort((a,b)=>new Date(b.t)-new Date(a.t));if(open.length<n)return'';
// Said when it matters: before you start, and once the last call is within a day.
if(c.used&&new Date(open[n-1].t)-Date.now()>864e5)return'';
return` ${plain.length<all.length?'Without the 5, you':'You'} need ${n}${c.used?' more':''} games, and after ${short(open[n-1].t)} there won't be enough left.`}
function says(){const left=waiting().length;const c=cardNow(),n=openWithout(null),blank=onCard().filter(g=>!myPick(g).units).length;
return{empty:'Nothing on your card yet.'+lastCall(c),complete:`Ten units. Your card is legal${left?`, with ${left} still to put in`:' and all in on Splash'}.`,under:`${unitsOf(c.left)} left. Finish with ${anyOf(c.needs||[])}.${lastCall(c)}`,
short:n?`${unitsOf(c.left)} left, but only ${n} open game${n==1?'':'s'}. ${bigger()||"This card can't reach ten."}`:`${c.used?unitsOf(c.left)+' unused.':'No picks went in.'} Every game has closed.`,
mix:`${unitsOf(c.used)}, but no legal card has these sizes.${c.state=='mix'?wayOut():''}`,over:`${unitsOf(c.over)} over. Shrink or drop a pick.`}[c.state]
+(blank?` ${blank} pick${blank==1?' has':'s have'} no size yet.`:'')}
function meter(){const c=cardNow(),L=onCard().map(g=>{const p=myPick(g);return `<i style="${tone(p.side)}" class="${p.number!=null?'in':''}"></i>`.repeat(p.units||0)}).join('');
return `<div class="meter" data-d="meter"><p class="wide">${c.used}<small> of 10</small></p><div class="ten" aria-hidden="true">${L}${'<i class="no"></i>'.repeat(Math.max(0,10-c.used))}</div><p class="ms" role="status">${says()}</p></div>`}

// Undo outlives kickoff for ten minutes, so a slip of the finger at 12:59 isn't stuck. The pick goes back to Missed.
const undoable=()=>entered.map(byId).filter(g=>isIn(g)&&(canEdit(g)||Date.now()-myPick(g).at<6e5));
// What the top of the card can say, most urgent first. Whatever comes first and is true is the headline, and the rest go quiet under it.
const HEADLINES=['kickoff','missed','units'];
const SAY={
kickoff(){const w=waiting(),same=w.filter(g=>g.t==w[0].t),M1=w[0]?minutesTo(w[0]):99;
return M1>60?'':`<p class="al hot" data-d="hot"><b>${list(same.map(g=>nameOf(g,myPick(g).side)))} ${same.length>1?"aren't":"isn't"} in on Splash.</b> ${same.length>1?'They kick':'It kicks'} off in ${M1} minute${M1==1?'':'s'}.</p>`},
missed:()=>missed().filter(g=>!myPick(g).forgot).map(g=>{const p=myPick(g),room=!p.units||fits(g,p.units);return `<p class="al" data-d="m${g.id}" tabindex="-1"><span><b>Missed: ${nameOf(g,p.side)} ${line(g,p.side)}.</b> ${room?'You never marked it in.':`Its ${unitsOf(p.units)} don't fit your card now. If it was in, shrink or drop another pick first.`}</span><span class="acts">${room?`<button data-x="was" data-i="${g.id}">It was in</button>`:''}<button class="gh" data-x="forgot" data-i="${g.id}">I forgot it</button></span></p>`}).join(''),
units:meter};
function headlines(){const L=HEADLINES.map(k=>SAY[k]()).filter(Boolean);return L[0]+L.slice(1).join('').replace(/class="(al|meter)/g,'class="$1 q')}
function notices(){let h='';
if(gone&&!myPick(gone.g))h+=`<p class="al" data-d="gone" role="status"><b>Dropped ${nameOf(gone.g,gone.side)}.</b><button data-x="back" data-i="${gone.g.id}">Undo</button></p>`;
const S=settled&&byId(settled);if(S&&myPick(S)?.forgot)h+=`<p class="al" data-d="settled" role="status"><b>${nameOf(S,myPick(S).side)} settled as forgotten.</b><button data-x="unforget" data-i="${S.id}">Undo</button></p>`;
const E2=undoable();
return h+(E2.length?`<p class="al" data-d="undo" role="status"><b>${E2.length==1?`${nameOf(E2[0],myPick(E2[0]).side)} ${yours(E2[0],myPick(E2[0]).side)} is in.`:`${E2.length} picks are in.`}</b><button data-x="unmark">Undo</button></p>`:'')}

const sizer=(g,p)=>`<div class="sz" role="group" aria-label="Units on ${nameOf(g,p.side)}">${Rules.SIZES.map(u=>`<button data-x="size" data-i="${g.id}" data-u="${u}" aria-pressed="${p.units==u}" ${p.units!=u&&!fits(g,u)?'disabled':''}>${u}</button>`).join('')}</div>`;
// Splash can show a number the board hasn't caught up with, so yours can be moved once the pick is in.
const nudge=(g,p)=>`<div class="nu" role="group" aria-label="Your number on ${nameOf(g,p.side)}"><button data-x="num" data-i="${g.id}" data-u="-0.5" aria-label="Half a point lower">−½</button><button data-x="num" data-i="${g.id}" data-u="0.5" aria-label="Half a point higher">+½</button><span>${p.units?unitsOf(p.units):'No size'}</span></div>`;
// Lines cluster around 3 and 7. This is the one your number is past and the market's isn't.
const keyWon=(g,s)=>{const n=contestNumber(g,s),m=s==g.h.ab?g.mk:-g.mk;return n*m>0&&[3,7].find(k=>[k,-k].some(v=>n>v&&m<=v))};
const why=(g,s)=>{const x=edge(g,s,-g.mk);return x>0?`${points(x)[0].toUpperCase()+points(x).slice(1)} better than the market${keyWon(g,s)?`, right side of the ${keyWon(g,s)}`:''}`:s==g.side?`${pc(bookCover(g,s))} to cover at the books`:'Going against the board'};
const reason=(g,p)=>shutAt(g)?p.reason?`<p class="rs">${E(p.reason)}</p>`:'':`<div class="rs"><label class="vh" for="r${g.id}${p.side}">Why ${nameOf(g,p.side)}, if you want to say</label><input id="r${g.id}${p.side}" data-r="${g.id}" maxlength="140" autocomplete="off" value="${E(p.reason)}" placeholder="${E(why(g,p.side))}?">${p.reason?'':`<button data-x="why" data-i="${g.id}" aria-label="Use the board's reason: ${E(why(g,p.side))}">Use it</button>`}</div>`;

// One line of the slip. It takes a size and a reason until it's in, then holds your number, then shows the score.
function slipLine(g){const p=myPick(g),went=isIn(g),shut=shutAt(g),edit=canEdit(g),s=shut&&standing(g,p.side,p.number),nm=nameOf(g,p.side);
const button=edit?`<button class="inb${went?' on':''}" data-x="${went?'out':'in'}" data-i="${g.id}" aria-label="${went?`In. Take ${nm} back out`:p.units?`It's in: mark ${nm} in on Splash`:startSize(g,p.side)?`Pick a size for ${nm} first`:`No room for ${nm}`}" ${went||p.units?'':'disabled'}>${went?'✓ In':p.units?"It's in":startSize(g,p.side)?'Pick a size':'No room'}</button>`:'';
return `<li class="li${flash==g.id?' flash':''}${shut?' sh':''}" data-d="s${g.id}" style="${tone(p.side)}"><button class="who2" data-jump="${g.id}">${disc(team(g,p.side))}<span><b>${nm} <span class="wide">${yours(g,p.side)}</span></b><small>${E(where(g,p.side))}, ${shut?s?`${s.a}\u2011${s.h}, ${clock(s)}`:'started':short(g.t)}${g.card&&g.card.s!=p.side?`. The board leans ${g.card.s}`:''}</small></span></button>
${shut?resultMark(g,s):''}${edit?went?p.units?nudge(g,p):sizer(g,p):sizer(g,p):`<span class="lu">${p.units?unitsOf(p.units):'No size'}</span>`}${button}${reason(g,p)}${edit&&!went?`<button class="dx" data-x="drop" data-i="${g.id}" aria-label="Drop ${nm}">×</button>`:''}</li>`}
function leanLine(g){const s=g.card.s,o=opp(g,s).ab,n=startSize(g,s);return `<li class="li le" data-d="n${g.id}" style="${tone(s)}"><button class="who2" data-jump="${g.id}">${disc(team(g,s))}<span><b>${nameOf(g,s)} <span class="wide">${line(g,s)}</span></b><small>${E(where(g,s))}, ${short(g.t)}. ${E(why(g,s))}</small></span></button><span class="lu">${unitsOf(g.card.u)}</span><button class="inb" data-x="take" data-i="${g.id}" data-t="${s}" aria-label="Take ${nameOf(g,s)}" ${n?'':'disabled'}>${n?'Take it':'No room'}</button><button class="inb gh" data-x="take" data-i="${g.id}" data-t="${o}" aria-label="Take ${nameOf(g,o)} instead">${o} ${line(g,o)}</button></li>`}

// Only a pick that is still exactly what you copied can be marked in with the rest.
const asCopied=g=>{const p=myPick(g);return[g.id,p.side,p.units,contestNumber(g,p.side)].join()};
const offerMark=()=>readyToMark().filter(g=>justCopied.includes(asCopied(g)));
function tools(){const w=readyToMark().length,n=offerMark().length;
const h=(n?`<button data-x="mark">Mark ${n==1?'it':`all ${n}`} in</button>`:'')+(w?`<button class="ghost" data-x="copy">Copy ${w} for Splash</button>`:'');return h&&`<div class="tools">${h}</div>`}
// Only worth asking while a 5 could still go on this card.
const superNote=()=>onCard().some(g=>myPick(g).units==5)||!openWithout(null)?'':`<button class="lk" data-x="super" aria-pressed="${superUsed}" ${superUsed&&!P.super?'disabled':''}>${superUsed?'✓ ':''}I've used my 5 this season</button>`;

function myCard(){readSeason();const at=g=>new Date(g.t),L=onCard(),todo=L.filter(g=>!isIn(g)).sort((a,b)=>at(a)-at(b)),done=L.filter(isIn).sort((a,b)=>at(a)-at(b));
const leans=D.games.filter(g=>g.card&&!(L.includes(g)&&myPick(g).side==g.card.s)),open=leans.filter(g=>!shutAt(g)&&!myPick(g)),closed=leans.filter(shutAt),c=cardNow();
const slip=(title,G,f)=>G.length?`<h2>${title}</h2><ul class="sl">${G.map(f).join('')}</ul>`:'';
return `${tally()}${headlines()}${notices()}${tools()}${slip('Not in yet',todo,slipLine)}${slip('In on Splash',done,slipLine)}
${open.length?`<h2>The board leans</h2>${take()}<ul class="sl">${open.map(leanLine).join('')}</ul>`:take()}
<p class="more">${['empty','under'].includes(c.state)&&openWithout(null)?'<button class="lk" data-f="all">Take a side in any other game</button>':''}${superNote()}</p>
${closed.length?`<h2>How the board's leans did</h2><div class="units">${closed.map((g,i)=>tile(g,i)).join('')}</div>`:''}<p class="mu sm" style="margin-top:12px">Splash lines from ${E(WEEK.splashAt)}, cover chances from the sportsbooks, ${booksNow()}.</p>`}

// Taking a side anywhere on the board. A pick that's in has to come back out first, so the slip shows it instead of flipping it.
function tapTeam(g,side){if(myPick(g)?.number!=null){flash=g.id;return false}
pi.state.change(d=>{P=d;if(d['pick:'+g.id]==side)return dropPick(d,g);
if(readPick(d,g))setPick(d,g,{side});else setPick(d,g,newPick(g,side))});return true}
function markIn(L){pi.state.change(d=>{for(const g of L){const p=readPick(d,g);if(p)setPick(d,g,{number:contestNumber(g,p.side),at:Date.now(),forgot:undefined})}});entered=L.map(g=>g.id)}
const takeOut=L=>pi.state.change(d=>{for(const g of L)if(readPick(d,g))setPick(d,g,{number:null,at:null})});
async function copyPicks(){const L=readyToMark();if(!L.length)return false;const ok=await copyText(L.map(g=>{const p=myPick(g);return `${g.a.nm} at ${g.h.nm}: ${p.side} ${line(g,p.side)}, ${unitsOf(p.units)}`}).join('\n'));if(ok)justCopied=L.map(asCopied);return ok}

const ACTIONS={
take(g,b){if(!myPick(g))pi.state.change(d=>setPick(d,g,newPick(g,b.t)))},
drop(g){gone={g,side:myPick(g).side};pi.state.change(d=>dropPick(d,g))},
back(g){if(gone&&!myPick(g))pi.state.change(d=>setPick(d,g,shutAt(g)?{...dropped.get(g.id+gone.side),number:null,at:null}:newPick(g,gone.side)));gone=null},
size(g,b){const u=+b.u,p=myPick(g);if(!p||p.units!=u&&!fits(g,u))return;pi.state.change(d=>setPick(d,g,{units:u}))},
in(g){if(myPick(g)?.units)markIn([g])},
out(g){if(canEdit(g))takeOut([g])},
was(g){markIn([g])},
forgot(g){settled=g.id;pi.state.change(d=>setPick(d,g,{forgot:true}))},
unforget(g){settled=null;pi.state.change(d=>setPick(d,g,{forgot:undefined}))},
unmark(){const L=undoable();entered=[];takeOut(L)},
mark(){markIn(offerMark());justCopied=[]},
num(g,b){pi.state.change(d=>{const p=readPick(d,g);if(p?.number!=null)setPick(d,g,{number:p.number+ +b.u})})},
why(g){const p=myPick(g),t=why(g,p.side),i=$(`#r${g.id}${p.side}`);i.value=t;pi.state.change(d=>setPick(d,g,{reason:t}));i.focus({preventScroll:true})},
super(){pi.state.change(d=>{if(d.super)delete d.super;else d.super=1})},
};
const MOVES=['take','drop','back','in','out','was','mark','forgot','unforget'];
// Lines move when a pick is taken, dropped or marked, so a second tap this soon was meant for what used to be here.
const bounced=()=>Date.now()-movedAt<400;
async function cardTap(b){const {x,i}=b.dataset,g=i&&byId(i);if(MOVES.includes(x))movedAt=Date.now();
if(g&&shutAt(g)&&!(['was','forgot','unforget'].includes(x)?stageOf(g)=='missed':x=='back'||canEdit(g)))return draw();
if(x=='copy'){const ok=await copyPicks();draw();const c=$('[data-x=copy]');if(c){c.textContent=ok?'Copied':"Couldn't copy";setTimeout(draw,1500)}return}
took=null;flash=null;if(x!='back')gone=null;if(x!='forgot')settled=null;if(!['in','was','mark','num','unmark'].includes(x))entered=[];
const next=b.closest('li')?.nextElementSibling?.dataset.d;ACTIONS[x](g,b.dataset);draw();
// The button you pressed may be gone. Put the keyboard on the line that comes next, not back at the top of the page.
if(document.activeElement==document.body)($(`[data-d="${next}"] .inb:not(:disabled)`)||$('#list .inb:not(:disabled)')||$('#list button:not(:disabled)'))?.focus({preventScroll:true})}
document.addEventListener('input',e=>{const g=byId(e.target.dataset?.r);if(g&&!shutAt(g)&&myPick(g))pi.state.change(d=>setPick(d,g,{reason:e.target.value}))});
