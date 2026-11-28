/* Display text comes from i18n.js: `name` getters and dollNames follow the current language. */
/* Rooms (buildings) on the island map; the walk-in places are `districts` (quests.js), with map pins at `walkPins`. */
const places = [
  {id:'wardrobe',icon:'hanger',color:'#e55095',x:25,y:31},
  {id:'salon',icon:'wand',color:'#a272cb',x:69,y:26},
  {id:'arcade',icon:'gamepad',color:'#548cd5',x:81,y:54},
  {id:'garden',icon:'flower',color:'#6aaf81',x:13,y:45},
  {id:'booth',icon:'camera',color:'#e3924f',x:43,y:70},
  {id:'house',icon:'home',color:'#ec6a63',x:52,y:11} // Dream House, up on the hill (decorator.js)
].map(p=>Object.defineProperty(p,'name',{get(){return t('place.'+p.id)},enumerable:true}));
const walkPins={boardwalk:{x:62,y:74},market:{x:25,y:65},pavilion:{x:49,y:41},
  beach:{x:31,y:90,side:true},park:{x:87,y:33}, // Sunny Cove on the south-west sand, Breezy Park on the green east of the salon
  icecream:{x:64,y:51},treehouse:{x:37,y:14}}; // Sundae Street on the flowery terrace west of the arcade, Treetop Hideout in the trees by the waterfall
const stampIds=[...districts.map(d=>d.id),...places.map(p=>p.id)];
const dollNames={get adult(){return t('doll.adult')},get little(){return t('doll.little')}};
const saveKey='hibiscus-club-v1';

const smallInt=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:0;
const FAVORITE_ID=/^[\w-]{1,40}$/;
function readFavorites(raw,doll){
  return (Array.isArray(raw)?raw:[]).filter(f=>f&&typeof f==='object'&&typeof f.id==='string'&&FAVORITE_ID.test(f.id)).slice(0,6).map(f=>({...readLook(f,doll),id:f.id}));
}
/* {doll: {outfit: 'up'|'down'}} for hooded outfits only; anything else is dropped. */
function readHoods(raw){
  const out={};
  for(const doll of ['adult','little']){const r=raw&&typeof raw==='object'?raw[doll]:null;if(!r||typeof r!=='object')continue;
    for(const [id,v] of Object.entries(r))if(hoodDefault(doll,id)&&(v==='up'||v==='down'))(out[doll]||(out[doll]={}))[id]=v}
  return out;
}
function loadGame(){
  let raw={};
  try{raw=JSON.parse(localStorage.getItem(saveKey))||{}}catch{}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))raw={};
  const game={
    doll:raw.doll==='little'?'little':'adult',
    life:loadIslandLife(raw.life),
    looks:{adult:readLook(raw.looks?.adult,'adult'),little:readLook(raw.looks?.little,'little')},
    stars:smallInt(raw.stars,Number.MAX_SAFE_INTEGER),sound:raw.sound!==false,sparkle:raw.sparkle!==false,
    analytics:raw.analytics!==false, // anonymous play counts (analytics.js); the Privacy dialog has the switch
    notice:raw.notice===1?1:0, // 1 once the first-visit privacy notice was answered (OK, or counting turned off)
    visits:stampIds.filter(id=>Array.isArray(raw.visits)&&raw.visits.includes(id)),
    missions:smallInt(raw.missions,Number.MAX_SAFE_INTEGER),
    bouquets:smallInt(raw.bouquets,Number.MAX_SAFE_INTEGER),
    best:smallInt(raw.best,Number.MAX_SAFE_INTEGER),
    photos:(Array.isArray(raw.photos)?raw.photos:[]).filter(p=>p&&Object.hasOwn(dollNames,p.doll)&&typeof p.id==='string'&&/^[\w-]+$/.test(p.id)).slice(0,24).map(p=>({...readLook(p,p.doll),doll:p.doll,id:p.id,...houseShot(p)})),
    /* Star shop (save format additions): `stars` stays the lifetime total earned, `spent` is what the
       shop has taken, `owned` lists bought option keys, `favorites` holds up to six looks per doll. */
    spent:0,
    owned:Shop.readOwned(raw.owned),
    favorites:{adult:readFavorites(raw.favorites?.adult,'adult'),little:readFavorites(raw.favorites?.little,'little')},
    hoods:readHoods(raw.hoods), // the hood switch's choice per hooded outfit (makeover.js)
    lang:I18N.SUPPORTED.includes(raw.lang)?raw.lang:null, // only set once the player picks a language
    /* Island adventure: the first-visit tour ('done' or 'skipped' once over) and the latest day the
       daily errands were played (so turning the clock back never refills them). */
    tutorial:['done','skipped'].includes(raw.tutorial)?raw.tutorial:null,
    dayMax:typeof raw.dayMax==='string'&&DAY_RE.test(raw.dayMax)?raw.dayMax:'',
    /* Dream House rooms (decorator.js): only shape-checked here; decor-logic.js validates every room
       and piece when the house first opens. */
    house:houseSave(raw.house)
  };
  // Players who already walked the island before the tour existed don't need it.
  if(!game.tutorial&&Object.values(game.life).some(p=>p.quests.some(Boolean)||p.topics.some(Boolean)))game.tutorial='done';
  game.spent=Math.min(smallInt(raw.spent,Number.MAX_SAFE_INTEGER),game.stars);
  // Anything already in her saved wardrobe stays hers (saves from before the shop wore everything free).
  for(const doll of ['adult','little'])for(const l of [game.looks[doll],...game.favorites[doll]])
    for(const k of Shop.lookKeys(l))if(Shop.price(k)&&!game.owned.includes(k))game.owned.push(k);
  return game;
}
const state=loadGame();
/* Anonymous play counts: event and detail must be listed in analytics.js (and worker/events.js). */
const track=(e,d,band)=>{try{HibiscusAnalytics.track(e,d,band)}catch{}}; // a missing analytics.js never breaks play
const main=document.querySelector('#game');
const help=document.querySelector('#help');
const announcer=document.querySelector('#announcer');
let route='',timer,announceTimer,round=null,stems=[],gardenNote='',storageFailed=false,bouquetStarted=false;
function persist(){
  try{localStorage.setItem(saveKey,JSON.stringify(state));storageFailed=false}
  catch{storageFailed=true;}
}
function say(msg){
  announcer.textContent=storageFailed?t('say.sessionOnly',{msg}):msg;
  announcer.classList.add('shown');clearTimeout(announceTimer);
  announceTimer=setTimeout(()=>announcer.classList.remove('shown'),3200);
}
function tone(win=false){
  // Sparkle blip for ordinary clicks, fanfare with shimmer for wins. Shares music.js's AudioContext.
  if(win)try{HibiscusFx.confetti()}catch{}
  if(!state.sound)return;
  try{HibiscusMusic.effect(win)}catch{}
}
function look(){return state.looks[state.doll]}
function currentShot(){return {...look(),doll:state.doll}}
function navBar(){
  const links=[['map','map'],['wardrobe','hanger'],['scrapbook','book']];
  const current=isDistrictRoute(route)?'map':route; // walk-in places are part of the island map
  document.querySelector('#navigation').innerHTML=links.map(([id,s])=>`<a href="#${id}" ${current===id?'aria-current="page"':''}>${icon(s)}<span>${t('nav.'+id)}</span></a>`).join('');
  const wallet=document.querySelector('#wallet'),spend=t('wallet.toSpend',{count:balance()});
  wallet.innerHTML=`${icon('star',19)} <b aria-hidden="true">${I18N.num(balance())}</b> <span class="wallet-unit" aria-hidden="true">${t('wallet.unit',{count:balance()})}</span><span class="sr-only">${spend}</span>`;
  wallet.title=t('wallet.title',{spend,earned:t('wallet.earned',{count:state.stars})});
  const b=document.querySelector('.sound');b.innerHTML=icon(state.sound?'volume':'mute',18);
  b.title=b.ariaLabel=t(state.sound?'sound.off':'sound.on');b.setAttribute('aria-pressed',String(state.sound));
  document.documentElement.dataset.fx=state.sparkle?'on':'off'; // island-life.css: still markers when off
  const fx=document.querySelector('.sparkle-toggle');fx.innerHTML=icon(state.sparkle?'sparkle':'sparkle-off',18);
  fx.title=fx.ariaLabel=t(state.sparkle?'sparkle.off':'sparkle.on');fx.setAttribute('aria-pressed',String(state.sparkle));
}
function dollSwitch(){
  return `<div class="switch" role="group" aria-label="${t('common.chooseCharacter')}">${Object.entries(dollNames).map(([id,n])=>`<button data-doll="${id}" aria-pressed="${id===state.doll}">${n}</button>`).join('')}</div>`;
}
function sectionTitle(title,sub,room=false){
  return `<div class="heading"><div>${room?`<a class="back" href="#map">‹ &nbsp; ${t('common.backToMap')}</a>`:''}<h1>${title}<span class="heading-sparks" aria-hidden="true">✦<small>✧</small></span></h1><p>${sub}</p></div>${room?'':`<button class="guide" data-action="help">${icon('help',17)} ${t('common.howToPlay')}</button>`}</div>`;
}
/* The passport doubles as the list of every place on the map, grouped by kind (walk in / room). */
function passport(){
  const stamp=(p,walk)=>`<li><a href="#${p.id}" style="--ink:${p.color}" class="stamp ${walk?'stamp-walk':'stamp-room'} ${state.visits.includes(p.id)?'earned':''}" aria-label="${t(state.visits.includes(p.id)?'passport.collected':'passport.todo',{place:p.name})}"><span>${walk?`<img src="assets/scenes/${p.id}.jpg" alt="">`:icon(p.icon,21)}</span>${p.name}</a></li>`;
  return `<section class="passport"><div class="pass-title"><span class="pass-icon">${icon('book',23)}</span><div><h2>${t('passport.title')}</h2><p>${t('passport.sub')}</p></div><b>${t('common.ratio',{n:state.visits.length,total:stampIds.length})}</b></div><div class="stamp-groups"><div class="stamp-group"><h3>${icon('pin',15)} ${t('map.legendWalk')}</h3><ul class="stamps">${districts.map(d=>stamp(d,true)).join('')}</ul></div><div class="stamp-group"><h3>${icon('map',15)} ${t('map.legendRoom')}</h3><ul class="stamps">${places.map(p=>stamp(p,false)).join('')}</ul></div></div></section>`;
}
/* Style challenges: each brief names two things to wear (catalog ids, per doll where they differ).
   Every brief can be met by both dolls with free starter options. */
const briefs=[
  {key:'picnic',need:{outfit:{adult:'green-hibiscus-sundress',little:'pink-gingham-bow-dress'},clip:'peach-blossom'}},
  {key:'disco',need:{outfit:{adult:'pink-velour-cargo',little:'denim-overalls'},hairColor:'honey'}},
  {key:'seashell',need:{necklace:'pearl-starfish-necklace',earrings:'pearl-studs'}},
  {key:'mall',need:{shoes:{adult:'pink-chunky-sneakers',little:'white-velcro-sneakers'},hair:{adult:'side-ponytail',little:'curly-buns'}}},
  {key:'rosy',need:{blush:'rose',gem:'heart'}},
  {key:'midnight',need:{hairColor:'jet',clip:'gold-star'}},
  {key:'homecoming',need:{outfit:{adult:'hibiscus-flares',little:'yellow-dot-dress'},clip:'satin-bow'}},
  {key:'bob',need:{hair:{adult:'flip-bob',little:'curly-bob'},earrings:'heart-studs'}}, // curly-bob is Little Me's only
  // second wardrobe (free pieces); not in the play-statistics list (worker/events.js), so not counted
  {key:'splash',need:{outfit:{adult:'tankini-board-shorts',little:'ruffle-swimsuit'},shoes:{adult:'flower-flip-flops',little:'jelly-shoes'}},stat:false},
  {key:'rainy',need:{outfit:{adult:'hoodie-dress-leg-warmers',little:'raincoat-set'},shoes:{adult:'fuzzy-slippers',little:'cowboy-boots'}},stat:false},
  {key:'school',need:{outfit:{adult:'plaid-knit-vest-set',little:'dino-romper'},shoes:{adult:'ribbon-ballet-flats',little:'ballet-slippers'}},stat:false}
];
const brief=()=>briefs[state.missions%briefs.length];
const briefPlan={outfit:['wardrobe','outfits'],shoes:['wardrobe','shoes'],earrings:['wardrobe','jewelry'],necklace:['wardrobe','jewelry'],
  hair:['salon','hair'],hairColor:['salon','hair'],clip:['salon','accessories'],lips:['salon','makeup'],blush:['salon','makeup'],shadow:['salon','makeup'],gem:['salon','makeup'],nails:['salon','nails']};
function briefNeeds(b,doll){return Object.entries(b.need).map(([field,v])=>[field,typeof v==='string'?v:v[doll]])}
function needName(field,id){
  if(field==='hairColor')return t('challenge.need.hairColor',{name:hairColorOptions().find(h=>h.id===id)?.name||id});
  if(Shop.MAKEUP_FIELDS.includes(field)){const name=CATALOG.makeup[field].find(o=>o.id===id)?.name||id;return I18N.has('challenge.need.'+field)?t('challenge.need.'+field,{name}):name;}
  return itemName(id);
}
const briefMet=(b,shot)=>briefNeeds(b,shot.doll).every(([f,v])=>shot[f]===v);
function challenge(){
  const b=brief(),shot=currentShot(),needs=briefNeeds(b,state.doll);
  const todo=needs.find(([f,v])=>shot[f]!==v),plan=todo&&briefPlan[todo[0]];
  const link=todo?`<a class="challenge-link" href="#${plan[0]}" data-plan-room="${plan[0]}" data-plan-tab="${plan[1]}">${t('challenge.plan')} <span>✧</span></a>`:route==='booth'?`<p class="challenge-ready">${icon('check',16)} ${t('challenge.ready')}</p>`:`<a class="challenge-link" href="#booth">${t('challenge.takePhoto')} <span>✧</span></a>`;
  return `<aside class="challenge"><div class="eyeline">${icon('ticket',18)} ${t('challenge.eyeline')}</div><h2>${t('brief.'+b.key)}</h2><p>${t('challenge.wear')}</p><ul class="brief-list">${needs.map(([f,v])=>`<li class="${shot[f]===v?'met':''}"><span aria-hidden="true">${shot[f]===v?icon('check',14):'♡'}</span>${escapeText(needName(f,v))}<span class="sr-only">${t(shot[f]===v?'challenge.wearing':'challenge.notYet')}</span></li>`).join('')}</ul>${link}<span class="ticket-star" aria-hidden="true">☆</span></aside>`;
}
/* Map pins: rooms are round icon badges, walk-in places are photo bubbles of the scene. On narrow maps
   only the bubbles and icons show, and a label appears on hover or focus; the pin of the next step always
   shows its label and a "Next" flag. Every place is also listed, by kind, in the passport below. */
function mapPins(o){
  const room=p=>`<a class="pin pin-room" style="--x:${p.x}%;--y:${p.y}%;--ink:${p.color}" href="#${p.id}" aria-label="${escapeText(t('map.pinRoom',{place:p.name}))}"><i>${icon(p.icon,20)}</i><strong>${p.name}</strong></a>`;
  const walk=d=>{const next=o.at===d.id,at=walkPins[d.id];
    return `<a class="pin pin-walk ${next?'is-next':''} ${at.side?'pin-label-side':''}" style="--x:${at.x}%;--y:${at.y}%;--ink:${d.color}" href="#${d.id}" aria-label="${escapeText(t(next?'map.pinWalkNext':'map.pinWalk',{place:d.name}))}"><i style="background-image:url('assets/scenes/${d.id}.jpg')"></i><strong>${d.name}</strong>${next?`<span class="pin-next" aria-hidden="true">★ ${t('life.markerNext')}</span>`:''}</a>`};
  return places.map(room).join('')+districts.map(walk).join('');
}
function mapQuest(o){
  const go=o.at?`<a class="primary map-quest-go" href="#${o.at}">${t('quest.go',{place:districtOf(o.at).name})} ›</a>`:'';
  return `<div class="map-quest"><span class="hud-badge" aria-hidden="true">${o.kind==='rest'?icon('check',16):'★'}</span><div class="hud-text"><span class="hud-label">${t(o.kind==='rest'?'quest.restLabel':'quest.labelFor',{name:playerLabel()})}</span><strong>${escapeText(o.text)}</strong>${o.at?`<span class="hud-where">${icon('pin',13)} ${escapeText(objectiveWhere(o))}</span>`:''}</div>${go}</div>`;
}
function playerCard(o){
  const p=lifePlayer(),where=districts[p.scene],been=state.visits.includes(where.id);
  const target=o.at||where.id,started=state.visits.some(v=>DISTRICT_IDS.includes(v));
  return `<section class="player"><header>${icon('id',20)} <h2>${t('card.title')}</h2><span aria-hidden="true">✦</span></header><div class="player-body"><div class="portrait-print"><div class="card-portrait"><canvas id="card-preview" aria-label="${escapeText(t('common.dollIn',{doll:dollNames[state.doll],outfit:itemName(look().outfit)}))}"></canvas></div><span class="tape" aria-hidden="true"></span><img class="flower-sticker" src="assets/flower.svg" alt=""><span class="caption">${escapeText(playerLabel())} <i>♡</i></span></div><div class="card-name"><span>${p.name?escapeText(dollNames[state.doll]):t('card.noName')}</span><button class="name-change" data-life-action="name">${icon('id',16)} ${t(p.name?'life.changeName':'life.nameHer')}</button></div>${dollSwitch()}<p class="card-where">${icon('pin',15)} ${escapeText(been?t('card.where',{name:playerLabel(),place:where.name}):t('card.whereNew',{name:playerLabel()}))}</p><a class="primary wide" href="#${target}">${icon('compass',17)} ${t(started?'card.continue':'card.start')}</a><a class="sub-link" href="#wardrobe">${t('card.dressMe')}</a></div></section>`;
}
function mapScreen(){
  const o=objective();
  return sectionTitle(t('map.title'),t('map.sub'))+`<div class="map-layout"><div class="map-column"><section class="map-case" aria-label="${t('map.label')}"><div class="map-bar"><span>${icon('compass',16)} ${t('map.explorer')}</span><span class="map-legend" aria-hidden="true"><span class="legend-walk"><i style="background-image:url('assets/scenes/boardwalk.jpg')"></i>${t('map.legendWalk')}</span><span class="legend-room"><i></i>${t('map.legendRoom')}</span></span></div><div class="map-art">${mapPins(o)}<span class="compass" role="img" aria-label="${t('map.north')}">N<span>✥</span></span></div>${mapQuest(o)}</section>${passport()}</div><div class="rail">${playerCard(o)}${challenge()}</div></div>`;
}
function group(label,body){return `<section class="option-group"><h3>${label}</h3>${body}</section>`}
/* `names` is a function so the option labels are read in the current language on every render. */
function options(field,names){
  return `<div class="choices">${names().map((name,i)=>{const locked=field==='frame'&&i===3&&state.stars<10;
    return `<button data-field="${field}" data-value="${i}" aria-pressed="${look()[field]===i}" ${locked?'disabled':''}>${field==='frame'?`<span class="swatch" style="background:${frameColors[i][1]}"></span>`:''}${locked?t('booth.goldenLocked',{name}):name}</button>`}).join('')}</div>`;
}
/* Photo Booth. The Dress-Up Studio and Beauty Salon are built by makeover.js. */
function studio(){
  const p=places.find(p=>p.id==='booth');
  const stand=`<canvas id="preview" role="img" aria-label="${escapeText(t('common.dollIn',{doll:dollNames[state.doll],outfit:itemName(look().outfit)}))}"></canvas>`;
  const controls=group(t('common.character'),dollSwitch())+group(t('booth.frame'),options('frame',frameNames))+group(t('booth.sticker'),options('sticker',stickerNames))+group(t('booth.scenery'),options('backdrop',sceneryNames));
  return sectionTitle(p.name,t('booth.sub'),true)+`<div class="workbench"><section class="display"><div class="map-bar"><span>${icon(p.icon,16)} ${dollNames[state.doll]}</span><span>✧</span></div><div class="doll-stage photo-stage">${stand}</div></section><div class="controls"><div class="panel">${controls}<button class="primary wide" data-action="snap">${icon('camera')} ${t('booth.snap')}</button><a class="sub-link" href="#scrapbook">${t('booth.openScrapbook')}</a><p class="booth-more">${t('booth.more',{studio:`<a href="#wardrobe">${t('place.wardrobe')}</a>`,salon:`<a href="#salon">${t('place.salon')}</a>`})}</p></div>${challenge()}</div></div>`;
}

const deckIcons=['flower','star','heart','camera','music','hanger'];
function startRound(){
  const cards=[...deckIcons,...deckIcons];
  for(let i=cards.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]]}
  round={cards,up:[],matched:[],turns:0,done:false};
}
function arcade(){
  if(!round)startRound();
  const r=round;
  return sectionTitle(t('place.arcade'),t('arcade.sub'),true)+`<div class="workbench"><section class="panel arcade"><div class="score"><b>${icon('gamepad')} ${t('arcade.game')}</b><span>${t('arcade.pairs',{found:r.matched.length/2})}</span></div><div class="memory-grid">${r.cards.map((name,i)=>{
    const shown=r.up.includes(i)||r.matched.includes(i);
    return `<button class="memory ${shown?'up':''} ${r.matched.includes(i)?'matched':''}" data-card="${i}" aria-label="${t('arcade.card',{n:i+1,face:shown?t('arcade.face.'+name):t('arcade.faceDown')})}" ${shown||r.up.length===2?'disabled':''}>${shown?icon(name,39):'<span>✧</span>'}</button>`;
  }).join('')}</div></section><div class="panel game-details"><div class="eyeline">${icon('star')} ${t('arcade.scorecard')}</div><h2>${t(r.done?'arcade.done':'arcade.game')}</h2><p>${t(r.done?'arcade.doneText':'arcade.intro')}</p><dl><div><dt>${t('arcade.turns')}</dt><dd>${I18N.num(r.turns)}</dd></div><div><dt>${t('arcade.best')}</dt><dd>${state.best?t('arcade.bestTurns',{count:state.best}):'—'}</dd></div><div><dt>${t('arcade.reward')}</dt><dd>${t('arcade.rewardValue')}</dd></div></dl><button class="primary wide" data-action="restart">${t('arcade.newGame')}</button></div></div>`;
}
const flowerKeys=['rose','daisy','hibiscus','tulip'];
const flowerName=i=>t('flower.'+flowerKeys[i]);
const flowerGlyph=['🌹','🌼','🌺','🌷'];
const orders=[[0,1,2],[3,2,2],[1,0,3],[0,0,2]];
function garden(){
  const order=orders[state.bouquets%orders.length];
  return sectionTitle(t('place.garden'),t('garden.sub'),true)+`<div class="workbench"><section class="panel garden"><div class="eyeline">${icon('flower')} ${t('garden.table')}</div><div class="bouquet" role="img" aria-label="${t('garden.preview')}">${[0,1,2].map(i=>`<span class="stem stem-${i} ${stems[i]===undefined?'empty':''}">${stems[i]===undefined?'✧':flowerGlyph[stems[i]]}</span>`).join('')}<div class="vase"></div></div><div class="flower-picks">${flowerKeys.map((_,i)=>`<button data-flower="${i}" ${stems.length===3?'disabled':''}><span>${flowerGlyph[i]}</span>${flowerName(i)}</button>`).join('')}</div></section><div class="panel game-details"><div class="eyeline">${icon('ticket')} ${t('garden.orderEyeline')}</div><h2>${t('garden.orderTitle')}</h2><p>${t('garden.orderText')}</p><ul class="order">${order.map(i=>`<li>${flowerGlyph[i]} ${flowerName(i)}</li>`).join('')}</ul><p class="garden-note" role="status">${gardenNote?t(gardenNote):t('garden.progress',{n:stems.length})}</p><button class="primary wide" data-action="wrap" ${stems.length!==3?'disabled':''}>${t('garden.wrap')}</button><button class="sub-link" data-action="undo" ${!stems.length?'disabled':''}>${t('garden.undo')}</button></div></div>`;
}
function scrapbook(){
  return sectionTitle(t('page.scrapbook'),t('scrapbook.sub'),true)+`<div class="album-head"><b>${t('scrapbook.count',{n:state.photos.length})}</b><a class="primary" href="#booth">${icon('camera',17)} ${t('scrapbook.booth')}</a></div>`+(state.photos.length?`<div class="album-grid">${state.photos.map((s,i)=>`<article class="album-card"><canvas data-photo="${s.id}" role="img" aria-label="${escapeText(s.kind==='room'?t('scrapbook.roomPhoto',{n:i+1,room:t('house.the.'+s.room.r)}):t('scrapbook.photo',{n:i+1,doll:dollNames[s.doll],outfit:itemName(s.outfit)}))}"></canvas><div><button data-download="${s.id}" aria-label="${t('scrapbook.download',{n:i+1})}">${icon('download',17)} ${t('scrapbook.png')}</button><button data-remove="${s.id}" aria-label="${t('scrapbook.removeLabel',{n:i+1})}">${t('scrapbook.remove')}</button></div></article>`).join('')}</div>`:`<section class="album-empty"><span>${icon('book',48)}</span><h2>${t('scrapbook.emptyTitle')}</h2><p>${t('scrapbook.emptyText')}</p><a class="primary" href="#booth">${t('scrapbook.first')}</a></section>`);
}
/* ---------- Dream House: decorator.js and its data load only when the house (or a room photo in the
   scrapbook) is shown. These few functions are all game.js knows about it. ---------- */
const HOUSE_FILES=['decor-data.js','decor-logic.js','decor-paint.js','decorator.js'];
let houseFiles=null;
function houseReady(){
  if(!houseFiles)houseFiles=new Promise((ok,no)=>{
    const css=document.createElement('link');css.rel='stylesheet';css.href='decorator.css';document.head.appendChild(css);
    const done=[new Promise(r=>{css.onload=r;css.onerror=r})];
    for(const f of HOUSE_FILES){const s=document.createElement('script');s.src=f;s.async=false;done.push(new Promise((r,x)=>{s.onload=r;s.onerror=x}));document.head.appendChild(s)}
    Promise.all(done).then(ok,no);
  }).catch(e=>{houseFiles=null;throw e});
  return houseFiles;
}
function houseRoom(){
  if(typeof Decorator!=='undefined')return Decorator.html();
  houseReady().then(()=>{if(route==='house')draw()}).catch(()=>{const m=main.querySelector('.house-loading');if(m)m.textContent=t('house.loadError')});
  return sectionTitle(places.find(p=>p.id==='house').name,t('house.sub'),true)+`<div class="house-loading" role="status"><span aria-hidden="true">✦</span> ${t('house.loading')}</div>`;
}
function leaveHouse(){try{return typeof Decorator!=='undefined'?Decorator.leave():''}catch{return ''}}
function houseSave(raw){
  try{return raw&&typeof raw==='object'&&!Array.isArray(raw)&&JSON.stringify(raw).length<64000?raw:null}catch{return null}
}
/* A scrapbook page is a doll postcard, or a room photo (kind 'room' with a small snapshot of the room). */
function houseShot(p){
  try{return p.kind==='room'&&p.room&&typeof p.room==='object'&&!Array.isArray(p.room)&&typeof p.room.r==='string'&&I18N.has('house.the.'+p.room.r)&&JSON.stringify(p.room).length<8000?{kind:'room',room:p.room}:{}}catch{return {}}
}
function paintPhoto(canvas,shot){
  if(shot?.kind==='room')return houseReady().then(()=>Decorator.paintRoomPhoto(canvas,shot));
  return paintPortrait(canvas,shot,true);
}
function draw(){
  const focused=document.activeElement;
  const key=focused?.dataset&&Object.keys(focused.dataset)[0];
  const val=key?focused.dataset[key]:null;
  detachWorld();
  navBar();
  main.innerHTML=isDistrictRoute(route)?lifeScene():route==='map'?mapScreen():route==='arcade'?arcade():route==='garden'?garden():route==='scrapbook'?scrapbook():route==='runway'?runway():route==='house'?houseRoom():isMakeoverRoute()?makeoverRoom():studio();
  if(isDistrictRoute(route))attachWorld();
  if(route==='map')try{HibiscusScenes.mount(main.querySelector('.map-art'),'island')}catch{} // living scene; plain picture if unavailable
  if(isMakeoverRoute())paintStage();
  else{const c=document.querySelector('#preview, #card-preview');if(c)paintDoll(c);}
  main.querySelectorAll('[data-photo]').forEach(el=>paintPhoto(el,state.photos.find(s=>s.id===el.dataset.photo)).catch(()=>say(t('scrapbook.loadError'))));
  if(key&&val!==null){
    const buttons=Array.from(main.querySelectorAll('button'));
    buttons.find(b=>b.dataset[key]===val&&(!focused.hasAttribute('data-value')||b.dataset.value===focused.dataset.value))?.focus({preventScroll:true});
  }
}
/* The doll on the player card (a subtle idle), the booth preview and the runway: the still picture,
   then, when puppets are on (puppet.js), the same picture moving. Saved postcards and their PNGs stay
   still pictures from composeDoll. The runway keeps one puppet across its redraws. */
let dollPuppet=null;
function paintDoll(c){
  const shot=currentShot(),postcard=route==='booth';
  const p=dollPuppet;
  if(route==='runway'&&p&&!p.dead&&p.active&&p.opts.role==='runway'&&p.doll===shot.doll){p.retarget(c);runwayMotion(p);return}
  paintCanvas(c,shot,postcard).then(()=>{
    if(!c.isConnected)return;
    try{dollPuppet?.destroy()}catch{}
    try{
      const q=dollPuppet=HibiscusPuppet.portrait(c,{shot,postcard,role:route,energy:route==='map'?.55:1,onActive:on=>{if(!on&&c.isConnected)paintCanvas(c,currentShot(),postcard).catch(()=>{})}});
      if(q&&route==='runway'){q.prefetch(['left','right']);q.ready.then(ok=>{if(ok)runwayMotion(q)})}
    }catch{dollPuppet=null}
  }).catch(()=>say(t('common.portraitError')));
}
/* Sparkles back on: the dolls on screen start moving again (they stopped and showed the still). */
function restartPuppets(){
  try{
    if(isMakeoverRoute())paintStage();
    else if(isDistrictRoute(route)){if(worldView&&!worldView.puppet?.active)attachPuppets(worldView,currentShot())}
    else{const c=document.querySelector('#preview, #card-preview');if(c&&!(dollPuppet?.active&&dollPuppet.canvas===c))paintDoll(c)}
  }catch{}
}
function setPageTitle(){
  document.title=t('meta.title',{page:places.find(p=>p.id===route)?.name||districtOf(route)?.name||t('page.'+route)});
}
/* After every room change the play area is brought into view: the scene of a walk-in place, the map, or a
   room's stage or main panel. It is centred in the window when it fits, else its top sits just under the top
   edge. Going from place to place keeps the scene exactly where it was on screen, so it simply swaps. Only
   navigation moves the page, never the player's own scrolling, and the jump is always instant. On the very
   first load with the privacy notice showing, the page stays at the top so the notice is seen. */
const PLAY_AREAS=['.scene-case','.map-case','.workbench .display','.workbench','.album-head'];
if('scrollRestoration' in history)history.scrollRestoration='manual'; // back and forward land like any navigation
function playArea(){for(const s of PLAY_AREAS){const el=main.querySelector(s);if(el)return el}return null}
function sceneTop(){
  const el=main.querySelector('.scene-case');if(!el)return null;
  const r=el.getBoundingClientRect();
  return r.bottom>40&&r.top<innerHeight-40?r.top:null; // only when the scene was (partly) on screen
}
function placeView(keepTop,stayTop){
  const go=()=>{
    const el=playArea();
    if(stayTop||!el){window.scrollTo({left:0,top:0,behavior:'instant'});return 0}
    const r=el.getBoundingClientRect(),vh=innerHeight,top=scrollY+r.top;
    const y=keepTop!=null?top-keepTop:r.height<=vh-24?top-(vh-r.height)/2:top-8;
    const to=Math.max(0,Math.min(Math.round(y),document.documentElement.scrollHeight-vh));
    window.scrollTo({left:0,top:to,behavior:'instant'});
    return scrollY;
  };
  const at=go();
  // once more after the next frame, in case late layout moved things, unless the player already scrolled
  requestAnimationFrame(()=>{if(Math.abs(scrollY-at)<2)go()});
}
function navigate(){
  detachWorld();
  document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
  let id=location.hash.slice(1);const leaving=route;
  // Old links: #life (the former Island Life tab) opens the place where she last was, with no extra history entry.
  if(id==='life'){id=districts[lifePlayer().scene].id;history.replaceState(null,'','#'+id);}
  const dropped=leaving&&leaving!==id&&dropTrial();
  const houseLeft=leaving==='house'&&id!=='house'?leaveHouse():'';
  route=[...places.map(p=>p.id),...DISTRICT_IDS,'scrapbook','runway'].includes(id)?id:'map';
  const walking=isDistrictRoute(route);
  document.documentElement.dataset.room=walking?'life':route; // style.css: each room's pastel theme; walk-in places share "life"
  setAmbience();
  if(route!==leaving){
    if(!(walking&&isDistrictRoute(leaving)))track('room',walking?'life':route);
    if(walking)track('district',route);
  }
  clearTimeout(timer);if(round)round.up=[];resetRunway();
  if(stampIds.includes(route)&&!state.visits.includes(route)){state.visits.push(route);persist();}
  setPageTitle();
  const keepTop=walking&&isDistrictRoute(leaving)?sceneTop():null; // place to place: the scene swaps in place
  draw();
  placeView(keepTop,!leaving&&!notice.hidden);
  if(dropped)say(t('shop.droppedLeave'));
  else if(houseLeft)say(houseLeft);
  else if(walking&&route!==leaving)sceneSay(t('life.arrive',{place:districtOf(route).name,next:objective().text}));
}
function takePhoto(){
  if(state.photos.length>=24){say(t('booth.full'));return;}
  dropTrial('shop.droppedPhoto'); // try-ons never reach a postcard
  const shot=currentShot();
  shot.id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  state.photos.unshift(shot);
  const b=brief(),won=briefMet(b,shot);
  if(won){state.missions++;state.stars+=10;if(b.stat!==false)track('challenge',b.key);}
  track('photo',['studio',...districts.map(d=>d.id)][shot.backdrop]||'studio');
  persist();draw();tone(true);say(t(won?'booth.savedWon':'booth.saved'));
}
function flipCard(i){
  if(round.done||round.up.length===2||round.up.includes(i)||round.matched.includes(i))return;
  if(!round.turns&&!round.up.length)track('game-start','memory'); // first card of a round
  round.up.push(i);
  if(round.up.length===2){
    round.turns++;const [a,b]=round.up;
    if(round.cards[a]===round.cards[b]){
      round.matched.push(a,b);round.up=[];tone(true);
      if(round.matched.length===12){
        round.done=true;state.stars+=8;state.best=state.best?Math.min(state.best,round.turns):round.turns;
        persist();say(t('arcade.won'));track('game-done','memory');
      }
    }else timer=setTimeout(()=>{round.up=[];draw()},850);
  }
  draw();
}
function wrapBouquet(){
  if(stems.length!==3)return;
  const order=orders[state.bouquets%orders.length];
  if([...stems].sort().join()!==[...order].sort().join()){
    gardenNote='garden.wrong';draw();return; // gardenNote holds a key, so it follows the language
  }
  state.bouquets++;state.stars+=5;stems=[];gardenNote='garden.next';bouquetStarted=false;track('game-done','bouquet');
  persist();draw();tone(true);say(t('garden.delivered'));
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button,a');if(!b||b.disabled)return;
  if(!b.classList.contains('sound'))tone();
  if(b.classList.contains('sound')){state.sound=!state.sound;persist();HibiscusMusic.setEnabled(state.sound);setAmbience();navBar();tone();track('sound',state.sound?'on':'off');return;}
  if(b.classList.contains('sparkle-toggle')){state.sparkle=!state.sparkle;persist();track('sparkle',state.sparkle?'on':'off');try{HibiscusFx.setEnabled(state.sparkle);if(state.sparkle){const r=b.getBoundingClientRect();HibiscusFx.burst(r.left+r.width/2,r.top+r.height/2)}}catch{}navBar();if(state.sparkle)restartPuppets();return;}
  const d=b.dataset;
  if(d.notice){noticeAction(d.notice);return;}
  if(d.lang){setLanguage(d.lang);return;}
  if(makeoverClick(b,d))return;
  if(d.pose!==undefined){performPose(Number(d.pose));return;}
  if((d.lifeAction||d.taskStep!==undefined||d.dailyStep!==undefined)&&handleLifeAction(b))return;
  if(d.doll){detachWorld();if(d.doll!==state.doll)track('character',d.doll);state.doll=d.doll;persist();draw();return;}
  if(d.field){const v=['frame','sticker','backdrop'].includes(d.field)?Number(d.value):d.value;state.looks[state.doll]=readLook({...look(),[d.field]:v},state.doll);persist();draw();return;}
  if(d.card!==undefined){flipCard(Number(d.card));return;}
  if(d.flower!==undefined){if(!bouquetStarted){bouquetStarted=true;track('game-start','bouquet')}if(stems.length<3)stems.push(Number(d.flower));gardenNote='';draw();return;}
  if(d.download){
    try{
      const canvas=document.createElement('canvas');await paintPhoto(canvas,state.photos.find(p=>p.id===d.download));
      const link=document.createElement('a');link.download='hibiscus-postcard-'+d.download+'.png';
      link.href=canvas.toDataURL('image/png');link.click();track('postcard','png');
    }catch{say(t('scrapbook.downloadError'));}
    return;
  }
  if(d.remove){
    const dialog=document.querySelector('#remove-photo');dialog.dataset.id=d.remove;dialog.showModal();return;
  }
  switch(d.action){
    case 'help':help.showModal();break;
    case 'privacy':syncPrivacy();privacyDialog.showModal();break;
    case 'snap':takePhoto();break;
    case 'rehearse':startRunway();break;
    case 'restart':clearTimeout(timer);startRound();draw();break;
    case 'wrap':wrapBouquet();break;
    case 'undo':stems.pop();gardenNote='';draw();break;
    case 'confirm-remove':{
      const dialog=document.querySelector('#remove-photo');
      state.photos=state.photos.filter(p=>p.id!==dialog.dataset.id);dialog.close();persist();draw();say(t('scrapbook.removed'));break;
    }
  }
});
window.addEventListener('hashchange',()=>{navigate();main.focus({preventScroll:true})});
/* Language switch: saved with the game, then every visible string is rebuilt in place. The room,
   try-on, open game round, scroll position and keyboard focus (on the EN | ES button) all stay. */
function setLanguage(code){
  if(!I18N.SUPPORTED.includes(code))return;
  state.lang=code;persist();
  if(I18N.setLang(code))track('lang',code);
}
/* Privacy dialog (footer link on every page): the switch is saved with the game; off stops all counting at once. */
const privacyDialog=document.querySelector('#privacy');
function syncPrivacy(){
  const box=document.querySelector('#analytics-switch'),optOut=(()=>{try{return HibiscusAnalytics.browserOptOut}catch{return false}})();
  box.checked=state.analytics;box.disabled=optOut;
  document.querySelector('.privacy-browser').hidden=!optOut;
}
document.addEventListener('change',e=>{
  if(e.target.id!=='analytics-switch')return;
  state.analytics=e.target.checked;persist();
  try{HibiscusAnalytics.setEnabled(state.analytics);if(state.analytics)HibiscusAnalytics.release()}catch{} // switching it on is a choice too
  renderNotice();
});
/* First-visit privacy notice: a small card under the top bar (in the page flow, never over the game) until
   it is answered once. While it shows for the first time with counting on, analytics.js keeps events back
   (nothing is sent, Web Analytics is not loaded) until OK or "Turn off counting". */
const notice=document.querySelector('#privacy-notice');
let noticeMode='on',noticeTurnedOff=false;
function noticeInfo(){try{return HibiscusAnalytics.noticeState(state)}catch{return {show:!state.notice,mode:state.analytics?'on':'off',hold:false}}}
function renderNotice(){
  if(notice.hidden)return;
  noticeMode=noticeInfo().mode;
  notice.querySelector('.notice-text').textContent=t(noticeTurnedOff?'notice.turnedOff':'notice.'+noticeMode);
  notice.querySelector('[data-notice="off"]').hidden=noticeMode!=='on';
}
function noticeAction(what){
  if(what==='off'){
    state.analytics=false;state.notice=1;persist();noticeTurnedOff=true;
    try{HibiscusAnalytics.setEnabled(false);HibiscusAnalytics.release()}catch{}
    syncPrivacy();renderNotice();notice.querySelector('[data-notice="ok"]').focus();
    return;
  }
  state.notice=1;persist(); // OK (or Escape)
  try{HibiscusAnalytics.release()}catch{}
  const had=notice.contains(document.activeElement);
  notice.hidden=true;
  if(had)main.focus({preventScroll:true});
}
notice.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();noticeAction('ok')}});
window.addEventListener('langchange',renderNotice);
/* Place sounds (ambience.js) follow the room: the map is the island, walk-in places their own, rooms silent. */
function setAmbience(){try{HibiscusAmbience.setPlace(isDistrictRoute(route)?route:route==='map'?'island':route);HibiscusAmbience.setEnabled(state.sound)}catch{}}
/* Focus goes back to the footer link, unless something else (a room change) already took it. */
privacyDialog.addEventListener('close',()=>{
  const a=document.activeElement;
  if(!a||a===document.body||privacyDialog.contains(a))document.querySelector('.footer-link').focus({preventScroll:true});
});
window.addEventListener('langchange',()=>{
  const y=window.scrollY,x=window.scrollX;
  setPageTitle();
  if(isMakeoverRoute()&&document.querySelector('#stage')){navBar();relocalizeRoom();}
  else if(route==='house'&&typeof Decorator!=='undefined'&&Decorator.relocalize())navBar();
  else{holdEncounter();draw();} // an in-scene conversation is drawn again by relocalizeEncounter
  relocalizeBuyDialog();relocalizeEncounter();
  if(nameDialog.open)fillNameDialog();
  if(coach>=0)showCoach();
  const nameInput=document.querySelector('#character-name');
  if(nameInput.validationMessage)nameInput.setCustomValidity(t('name.empty'));
  window.scrollTo(x,y);
  say(t('lang.changed'));
});
HibiscusMusic.setEnabled(state.sound);
try{HibiscusFx.setEnabled(state.sparkle)}catch{}
I18N.applyStatic(); // i18n.js picked the language: the saved choice, else the browser's
const firstNotice=noticeInfo();
try{HibiscusAnalytics.init(state.analytics,()=>({c:state.doll,l:I18N.lang}),{hold:firstNotice.hold})}catch{}
syncPrivacy();
if(firstNotice.show){notice.hidden=false;renderNotice();}
navigate();
track('visit',isDistrictRoute(route)?'life':route);
/* Daily errands refresh at local midnight: redraw what shows them when the day changes. */
let shownDay=dayKey();
setInterval(()=>{
  const now=dayKey();if(now===shownDay)return;
  shownDay=now;
  if(isDistrictRoute(route))refreshQuestUI();else if(route==='map')draw();
},30000);
