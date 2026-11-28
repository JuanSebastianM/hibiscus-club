/* Hibiscus Club wardrobe catalog: every wearable, its art, tints and per-doll fit, plus the
   makeup/nail/hair-colour option lists and the look model (readLook, defaultLook).

   Coordinates in `fit` are doll-local pixels: positions in the cropped base picture
   CATALOG.dolls[doll].art[view]. Fit and art are keyed by view; only 'front' exists today, and a
   later 'left' / 'right' / 'back' view only needs new art + fit entries.

   Fit shapes (see portrait.js):
   - outfit: {pieces:[{part, warp:[[spriteY, dollY, spriteXa, dollXa, spriteXb, dollXb], ...],
              parts:[{poly, pivot, to, rot, scale:[kx,ky], under}], cut:[poly]}],
              skin:[{poly|rect|ellipse}] (bodysuit pixels repainted as skin there), shoesOver}
   - shoes:  {left:{x,y,w,rot}, right:{...}, collar} (sprite part top-left; collar = fraction of
              the shoe height above which the shoe is drawn behind the leg)
   - hair:   {x,y,w,h,rot} or {warp}, front:[shapes] (if set: whole style drawn behind the body and
              only these doll-local regions again in front; feather softens them), cut:[sprite polys],
              clip:{x,y,rot,scale}, scalp:{to,part} (scalp underlayer flow, from SCALP_FLOW)
   - earrings (pairs): {left:{x,y,w,rot}, right:{...}} with item.anchor = hook point (0..1) per side
   - necklace / other sprites: {x,y,w,h,rot} or {warp}, keep/cut: sprite-space polygons
   - clip sprites: item.size[doll] = width in doll px, item.anchor = [0..1, 0..1]; placed at the
              hair style's fit.clip. Procedural clips (proc 1..3) are drawn by drawCharm. */
const CATALOG=(()=>{
const A='assets/items/';
const art=(cat,id,parts)=>({front:{main:A+cat+'/'+id+'.webp',parts:parts?Object.fromEntries(parts.map(p=>[p,A+cat+'/'+id+'-'+p+'.webp'])):undefined}});
const original={id:'original',name:'Original'};
/* Front view of long styles: the hair is in front of the body above the shoulders and over the torso
   only; where it hangs over the arms it falls behind them (fit.front, feathered). */
const ARMS_CLEAR={adult:[{poly:[[-300,-300],[700,-300],[700,186],[300,192],[285,240],[274,280],[268,300],[263,320],[264,340],[274,360],[285,380],[293,400],[299,420],[304,440],[307,460],[306,480],[303,500],[299,520],[294,540],[290,900],[110,900],[105,540],[100,520],[96,500],[93,480],[92,460],[94,440],[100,420],[106,400],[114,380],[126,360],[136,340],[136,320],[131,300],[125,280],[114,240],[98,192],[-300,186]],feather:2.5}],
  little:[{poly:[[-300,-300],[700,-300],[700,226],[306,232],[290,280],[281,330],[281,345],[284,400],[292,420],[298,440],[304,460],[309,480],[312,500],[311,520],[308,540],[303,560],[300,900],[105,900],[101,560],[96,540],[94,520],[93,500],[95,480],[100,460],[106,440],[113,420],[120,400],[123,345],[122,330],[112,280],[97,232],[-300,226]],feather:2.5}]};
const dolls={
  adult:{name:'Grown-up',art:{front:'assets/dolls/adult-front.webp'},size:[397,873],origin:[100,145],
    skin:[226,144,92],suitLuma:146,
    face:{unit:26,
      lips:[[183,119.4],[187,117.2],[193,115.6],[200,115.3],[205,116.6],[210,115.3],[218,115.7],[226,116.8],[231.5,119],[228.5,124],[223,130],[215,134.6],[206,136],[196,134.8],[190,130],[186,124.5]],
      mouth:[[185,120.5],[194,119.4],[206,120],[218,119.4],[230,119.2],[226,124],[217,127.6],[206,128.4],[194,127.4],[187,124]],
      lipRef:120,lipBlur:1,
      lids:[{gradient:[188,80,17,6.5,1]},{gradient:[204,79,6,4,.7]},{gradient:[232,80.5,17,6.5,1]},{gradient:[247,79.5,6,4,.7]}],
      eyes:[[[175,85],[180,82],[188,80.5],[196,81.5],[202,85],[196,87.5],[186,88],[179,87]],[[219,86],[224,82.5],[232,81],[240,82],[245,85],[239,87.5],[229,88],[222,87.5]]],
      lidBlur:0,
      cheeks:[[170,107,17,11],[243,105,16,11]],cheekbones:[[171,101],[243,99]],
      gemAt:[246,103],crystals:[[244,92.5,1.6],[247.5,95.5,1.4],[249.5,99.5,1.2]],
      lobes:[[150,107],[254,105]]},
    nails:{ref:205,fingers:[[38,507.5,2.4,4.3,0],[355.5,507.5,2.4,4.3,0]],
      toes:[[118,858,2.2,1.8,0],[126,858.5,2.2,1.8,0],[133.5,859,2.4,2,0],[141.5,858.5,2.6,2.2,0],[151,857,3.4,2.6,0],
            [244,857,3.4,2.6,0],[254,858.5,2.6,2.2,0],[262,859,2.4,2,0],[269.5,858.5,2.2,1.8,0],[277,858,2.2,1.8,0]]}},
  little:{name:'Little Me',art:{front:'assets/dolls/little-front.webp'},size:[403,863],origin:[99,155],
    skin:[220,134,85],suitLuma:156,
    face:{unit:33,
      lips:[[183,176],[190,172.5],[198,170.6],[204,171],[208,172],[212,171],[218,170.6],[226,172.5],[233,176],[227,181],[218,185],[208,186.5],[197,185],[189,181]],
      lipRef:150,lipBlur:1.4,
      lids:null,
      cheeks:[[163,161,23,16],[255,159,22,16]],cheekbones:[[165,152],[253,150]],
      gemAt:[257,152],crystals:[[256,137,2],[260.5,141,1.8],[263.5,146,1.6]],
      lobes:[[139,161],[272,158]]},
    nails:null}
};
/* Tints: hue shift (deg) or hueTo (absolute), sat multiplier, light offset; `range` limits the
   source hues affected (so prints, skin-coloured trims and metals stay put). */
const T=(id,name,swatch,o)=>({id,name,swatch,...o});
/* Hue-shift tint for the source hue range [a,b] (wrapping), moving its centre to hue `to`. */
const H=(id,name,swatch,range,to,o={})=>{const [a,b]=range,span=((b-a)%360+360)%360,mid=a+span/2;
  return {id,name,swatch,range,hue:to-mid,minSat:.12,feather:14,...o}};
/* Hair styles each doll can wear (all painted on these heads: art/fit_hair_pack2.py). A style is
   offered to a doll only if it is listed here and has a fit for her (HAIR_FIT in hair-fit.js). Looks
   that name a style the doll does not have fall back to her default (readLook). A style left out of
   a list on purpose is noted in HAIR_TUNE. */
const HAIR_STYLES={adult:['long-waves','side-ponytail','half-up-curls','sleek-curtain-bangs','flip-bob','long-braids','high-bun-tendrils','space-buns','crimped-twists'],
  little:['ringlet-pigtails','curly-buns','curly-bob','tiny-pigtails','pixie-sweep','top-ponytail','chin-bob-bangs','short-braids','wavy-crop']};
const HAIR_VIEWS=['front','left','right','back'];
const items=[
  /* ----- outfits: adult ----- */
  {id:'hibiscus-flares',category:'outfit',dolls:['adult'],
    tints:[original,H('lilac','Lilac','#b98ae8',[295,15],272),H('sunset','Sunset','#ff8a5c',[295,15],12,{sat:1.05}),H('aqua','Aqua','#44c2d0',[295,15],188,{sat:.85})]},
  {id:'lilac-satin-bow-dress',category:'outfit',dolls:['adult'],
    tints:[original,H('rose','Rose','#f48cc0',[245,315],330),H('mint','Mint','#8fdcb6',[245,315],150,{sat:.8}),H('sky','Sky','#8cc4f2',[245,315],208,{sat:.9})]},
  {id:'denim-jacket-skirt',category:'outfit',dolls:['adult'],
    tints:[original,H('lilac','Lilac denim','#a993d8',[185,250],268)]},
  {id:'green-hibiscus-sundress',category:'outfit',dolls:['adult'],
    tints:[original,H('sky','Sky','#9cc9ee',[70,175],205),H('lavender','Lavender','#c3aee8',[70,175],268)]},
  {id:'black-flares-set',category:'outfit',dolls:['adult'],
    tints:[original]},
  {id:'pink-velour-cargo',category:'outfit',dolls:['adult'],
    tints:[original,H('lilac','Lilac','#b9a0dc',[295,15],278,{sat:.7,light:.04}),H('baby-blue','Baby blue','#8fc3ef',[295,15],205,{sat:.85}),H('mint','Mint','#86d9b8',[295,15],155,{sat:.75})]},
  /* ----- outfits: little ----- */
  {id:'yellow-dot-dress',category:'outfit',dolls:['little'],
    tints:[original,H('mint','Mint','#a7e3c0',[30,75],145,{sat:.5,light:.04}),H('sky','Sky','#a9d2f2',[30,75],205,{sat:.6,light:.04}),H('peach','Peach','#ffc4a0',[30,75],22,{sat:.7,light:.06})]},
  {id:'lilac-cord-pinafore',category:'outfit',dolls:['little'],
    tints:[original,H('pink','Pink','#f29ac4',[245,305],332),H('denim','Denim blue','#7fa3d6',[245,305],214),H('mint','Mint','#8fd6b2',[245,305],152,{sat:.8})]},
  {id:'pink-gingham-bow-dress',category:'outfit',dolls:['little'],
    tints:[original,H('teal','Teal','#5fc7bd',[295,15],176,{sat:.85}),H('lemon','Lemon','#f2d860',[295,15],50),H('lilac','Lilac','#b897e6',[295,15],270)]},
  {id:'denim-overalls',category:'outfit',dolls:['little'],
    tints:[original,H('lilac','Lilac denim','#a28bd6',[190,250],268)]},
  {id:'mint-cardigan-dress',category:'outfit',dolls:['little'],
    tints:[original,H('lilac','Lilac','#bba0e6',[65,125],268,{minLight:.42}),H('sky','Sky','#9cc8ee',[65,125],205,{minLight:.42})]},
  {id:'star-pajamas',category:'outfit',dolls:['little'],
    tints:[original,H('lilac','Lilac','#b48ee6',[295,15],272),H('sky','Sky','#8cc4f0',[295,15],206,{sat:.85}),H('mint','Mint','#88d8b4',[295,15],152,{sat:.75})]},
  /* ----- shoes ----- */
  {id:'black-platform-sandals',category:'shoes',dolls:['adult'],openToe:true,art:art('shoes-adult','black-platform-sandals',['left','right']),
    tints:[original],
    fit:{adult:{front:{left:{x:105,y:751,w:63},right:{x:228,y:751,w:63},collar:.3}}}},
  {id:'lilac-mary-jane-heels',category:'shoes',dolls:['adult'],art:art('shoes-adult','lilac-mary-jane-heels',['left','right']),
    tints:[original,H('pink','Pink','#f29cc8',[250,315],332),H('mint','Mint','#9ce0c0',[250,315],155,{sat:.8}),H('sky','Sky','#9ac8f0',[250,315],206)],
    fit:{adult:{front:{left:{x:106,y:757,w:61},right:{x:229,y:757,w:61},collar:.3}}}},
  {id:'pink-chunky-sneakers',category:'shoes',dolls:['adult'],art:art('shoes-adult','pink-chunky-sneakers',['left','right']),
    tints:[original,H('lilac','Lilac','#b897e6',[295,15],272),H('aqua','Aqua','#5fcfd6',[295,15],185,{sat:.85})],
    fit:{adult:{front:{left:{x:102,y:760,w:69},right:{x:225,y:760,w:69},collar:.3}}}},
  {id:'red-mary-janes',category:'shoes',dolls:['little'],art:art('shoes-little','red-mary-janes',['left','right']),
    tints:[original,H('teal','Teal','#3fb8b0',[335,25],176,{sat:.85,light:.03}),H('pink','Pink','#f07aae',[335,25],330,{light:.08}),H('navy','Navy','#3c5aa8',[335,25],225,{sat:.8})],
    fit:{little:{front:{left:{x:101,y:755,w:71},right:{x:230,y:755,w:71},collar:.32}}}},
  {id:'white-velcro-sneakers',category:'shoes',dolls:['little'],art:art('shoes-little','white-velcro-sneakers',['left','right']),
    tints:[original,H('lilac','Lilac','#b897e6',[295,15],272),H('aqua','Aqua','#5fcfd6',[295,15],185,{sat:.85})],
    fit:{little:{front:{left:{x:99,y:750,w:75},right:{x:228,y:750,w:75},collar:.3}}}},
  {id:'strawberry-rain-boots',category:'shoes',dolls:['little'],art:art('shoes-little','strawberry-rain-boots',['left','right']),
    tints:[original,H('sky','Sky','#9cd0f2',[35,75],205,{sat:.8}),H('mint','Mint','#9ce2c0',[35,75],150,{sat:.75}),H('lilac','Lilac','#c0a6ec',[35,75],270,{sat:.8,light:-.03})],
    fit:{little:{front:{left:{x:97,y:728,w:80,h:135},right:{x:225,y:728,w:80,h:135.7},collar:.12}}}},
  /* ----- hair: one sprite per view, assets/items/hair/<id>-<view>.webp; fit in the HAIR block below ----- */
  ...[...new Set([...HAIR_STYLES.adult,...HAIR_STYLES.little])].map(id=>({id,category:'hair',
    art:Object.fromEntries(HAIR_VIEWS.map(v=>[v,{main:A+'hair/'+id+'-'+v+'.webp'}])),fit:{}})),
  /* ----- earrings ----- */
  {id:'gold-hoops',category:'earrings',dolls:['adult','little'],art:art('jewelry','gold-hoops',['left','right']),anchor:{left:[.5,.04],right:[.5,.04]},
    tints:[original,T('silver','Silver','#d8dde6',{range:[20,60],sat:.08,light:.12}),T('rose-gold','Rose gold','#e9a39a',{hue:-28,range:[20,60],sat:.8,light:.04})],
    fit:{adult:{front:{left:{x:150,y:104,w:22},right:{x:254,y:102,w:22}}},little:{front:{left:{x:139,y:158,w:24},right:{x:272,y:155,w:24}}}}},
  {id:'pearl-studs',category:'earrings',dolls:['adult','little'],stud:'pearl',art:{}},
  {id:'heart-studs',category:'earrings',dolls:['adult','little'],stud:'heart',art:{}},
  {id:'star-studs',category:'earrings',dolls:['adult','little'],stud:'star',art:{}},
  /* ----- necklaces ----- */
  {id:'pearl-starfish-necklace',category:'necklace',dolls:['adult','little'],art:art('jewelry','pearl-starfish-necklace'),
    keepLower:true,
    /* worn as a choker: only the front arc of the strand, on the neck above any neckline */
    fit:{adult:{front:{x:170,y:137,w:60,keep:[[[0,138],[443,138],[443,304],[0,304]]]}},little:{front:{x:168.5,y:181.5,w:66,keep:[[[0,138],[443,138],[443,304],[0,304]]]}}}},
  {id:'butterfly-necklace',category:'necklace',dolls:['adult','little'],art:art('jewelry','butterfly-necklace'),
    fit:{adult:{front:{x:154,y:176,w:92,h:76,keep:[[[0,8],[393,8],[393,377],[0,377]]]}},little:{front:{x:159,y:209,w:84,h:64,keep:[[[0,8],[393,8],[393,377],[0,377]]]}}}},
  /* ----- hair accessories ----- */
  {id:'hibiscus-clip',category:'clip',dolls:['adult','little'],art:art('jewelry','hibiscus-clip'),anchor:[.4,.5],size:{adult:46,little:50}},
  {id:'butterfly-clip',category:'clip',dolls:['adult','little'],art:art('jewelry','butterfly-clip'),anchor:[.45,.5],size:{adult:40,little:46}},
  {id:'red-bow',category:'clip',dolls:['adult','little'],art:art('jewelry','red-bow'),anchor:[.5,.5],size:{adult:44,little:52}},
  {id:'peach-blossom',category:'clip',dolls:['adult','little'],proc:1,art:{}},
  {id:'satin-bow',category:'clip',dolls:['adult','little'],proc:2,art:{}},
  {id:'gold-star',category:'clip',dolls:['adult','little'],proc:3,art:{}}
];
for(const it of items)if(it.category==='hair')it.dolls=Object.keys(HAIR_STYLES).filter(d=>HAIR_STYLES[d].includes(it.id));
/* Display names: sprite items use the names in assets/items/manifest.json. */
const names={'hibiscus-flares':"Hibiscus Flares",'lilac-satin-bow-dress':"Lilac Satin Bow Dress",'denim-jacket-skirt':"Double Denim Darling",'green-hibiscus-sundress':"Hibiscus Sundae Sundress",'black-flares-set':"Midnight Mall Flares",'pink-velour-cargo':"Pink Velour Weekend",'long-waves':"Beach Babe Waves",'side-ponytail':"Sassy Side Pony",'half-up-curls':"Half-Up Curl Cascade",'ringlet-pigtails':"Ringlet Pigtails",'curly-buns':"Cutie Curl Buns",'curly-bob':"Bouncy Curly Bob",'sleek-curtain-bangs':"Silky Curtain Bangs",'flip-bob':"Flirty Flip Bob",'long-braids':"Twin Plait Princess",'high-bun-tendrils':"Top Knot & Tendrils",'space-buns':"Cosmic Space Buns",'crimped-twists':"Crimped Twist Crown",'tiny-pigtails':"Teeny Sprout Pigtails",'pixie-sweep':"Pixie Sweep",'top-ponytail':"Tiny Top Sprout",'chin-bob-bangs':"Bitty Bob & Bangs",'short-braids':"Mini Braid Buddies",'wavy-crop':"Wavy Baby Crop",'yellow-dot-dress':"Lemon Drop Dot Dress",'lilac-cord-pinafore':"Lilac Daisy Pinafore",'pink-gingham-bow-dress':"Pink Picnic Gingham Dress",'denim-overalls':"Peachy Heart Overalls",'mint-cardigan-dress':"Mint Blossom Cardi Dress",'star-pajamas':"Starry Sleepover PJs",'gold-hoops':"Golden Glam Hoops",'pearl-starfish-necklace':"Pearl & Starfish Necklace",'butterfly-necklace':"Butterfly Kisses Necklace",'hibiscus-clip':"Hibiscus Hair Clip",'butterfly-clip':"Flutter Butterfly Clip",'red-bow':"Cherry Red Bow",'black-platform-sandals':"Black Platform Sandals",'lilac-mary-jane-heels':"Lilac Mary Jane Heels",'pink-chunky-sneakers':"Pink Chunky Sneakers",'red-mary-janes':"Cherry Mary Janes",'white-velcro-sneakers':"Sweetheart Velcro Sneakers",'strawberry-rain-boots':"Strawberry Puddle Boots",'pearl-studs':'Pearl Studs','heart-studs':'Sweetheart Studs','star-studs':'Twinkle Star Studs','peach-blossom':'Peach Blossom Clip','satin-bow':'Satin Bow','gold-star':'Golden Star Clip'};
/* ===== side and back views =====
   Base pictures assets/dolls/<doll>-<view>.webp are cropped from the turnarounds on the front's rows
   (art/crop_dolls.py), so doll-local y is shared by all views; each view has its own origin so the
   figure's centroid lands on the front's. The right figure and the right item sprites are near-exact
   mirrors of the left ones, so right fits are generated from left fits (mirrorFit) unless an entry
   gives its own. Side/back item art lives in assets/items/views/ (see its manifest.json). */
const VIEW_DIR={shoes:d=>'shoes-'+d,hair:()=>'hair',earrings:()=>'jewelry',necklace:()=>'jewelry',clip:()=>'jewelry'};
const VS={'black-platform-sandals':{left:[312,304],right:[311,304],back:[322,312]},
  'lilac-mary-jane-heels':{left:[321,294],right:[321,294],back:[330,310]},
  'pink-chunky-sneakers':{left:[335,258],right:[333,258],back:[361,282]},
  'red-mary-janes':{left:[325,184],right:[325,184],back:[326,210]},
  'white-velcro-sneakers':{left:[335,219],right:[336,218],back:[347,253]},
  'strawberry-rain-boots':{left:[278,313],right:[277,312],back:[344,315]},
  'gold-hoops':{left:[114,185],right:[113,185],back:[326,182]},
  'pearl-starfish-necklace':{left:[99,280],right:[99,280],back:[377,280]},
  'butterfly-necklace':{left:[40,330],right:[38,330],back:[309,327]},
  'hibiscus-clip':{left:[238,309],right:[234,309],back:[363,315]},
  'butterfly-clip':{left:[213,296],right:[208,296],back:[352,290]},
  'red-bow':{left:[215,325],right:[214,325],back:[422,310]}};
/* part sprites of the side/back art: pairs are -l / -r */
const VPARTS={'gold-hoops':{left:['left','right'],right:['left','right'],back:['left','right']}};
for(const id of ['black-platform-sandals','lilac-mary-jane-heels','pink-chunky-sneakers','red-mary-janes','white-velcro-sneakers','strawberry-rain-boots'])VPARTS[id]={back:['left','right']};
const viewArt=(it,view)=>{
  const dir=A+'views/'+VIEW_DIR[it.category](it.dolls[0])+'/'+it.id+'-'+view;
  const parts=VPARTS[it.id]?.[view];
  return {main:dir+'.webp',parts:parts?Object.fromEntries(parts.map(p=>[p,dir+'-'+(p==='left'?'l':p==='right'?'r':p)+'.webp'])):undefined};
};
/* Mirror a left-view fit into the right view. M = doll-local mirror constant (x_right = M - x_left),
   size(part) = [left width, right width] of the sprite (part) the coordinates refer to. */
function mirrorFit(fit,M,size){
  const mx=x=>M-x,sp=(pts,W)=>pts.map(([x,y])=>[W-x,y]);
  const shape=s=>s.poly?{...s,poly:s.poly.map(([x,y])=>[M-x,y])}:s.rect?{...s,rect:[M-s.rect[0]-s.rect[2],s.rect[1],s.rect[2],s.rect[3]]}:s.ellipse?{...s,ellipse:[M-s.ellipse[0],s.ellipse[1],s.ellipse[2],s.ellipse[3],-(s.ellipse[4]||0)]}:s;
  const rect=(f,part)=>{const [wl,wr]=size(part),w=wr*f.w/wl;return {...f,x:M-f.x-w,w,h:f.h===undefined?undefined:f.h*wr/wl,rot:f.rot?-f.rot:undefined}};
  const piece=p=>{const [,wr]=size(p.part);const q={...(p.warp?p:rect(p,p.part))};
    if(p.warp)q.warp=p.warp.map(([sy,dy,a,da,b,db])=>[sy,dy,wr-b,M-db,wr-a,M-da]);
    if(p.parts)q.parts=p.parts.map(l=>{const w=l.srcW||wr;return {...l,poly:sp(l.poly,w),cut:l.cut&&sp(l.cut,w),pivot:[w-l.pivot[0],l.pivot[1]],to:[M-l.to[0],l.to[1]],rot:-(l.rot||0)}});
    if(p.cut)q.cut=p.cut.map(c=>sp(c,wr));if(p.keep)q.keep=p.keep.map(c=>sp(c,wr));return q};
  const out={...fit};
  for(const key of ['skin','behind','front','cutDoll','armClip','overRegion','erase'])if(fit[key])out[key]=fit[key].map(shape);
  if(fit.patch)out.patch=fit.patch.map(p=>({...p,...(p.from?{from:[-p.from[0],p.from[1]]}:{}),shape:shape(p.shape)}));
  if(fit.pieces)out.pieces=fit.pieces.map(piece);
  else if(fit.near){const fp=l=>l&&l.map(p=>p.map(([u,v])=>[1-u,v]));
    out.near={...fit.near,x:M-fit.near.x-fit.near.w,rot:fit.near.rot?-fit.near.rot:undefined,front:fp(fit.near.front&&[fit.near.front])?.[0],over:fp(fit.near.over),open:fp(fit.near.open),keep:fp(fit.near.keep)};
    if(fit.far)out.far={...fit.far,dx:-(fit.far.dx||0)}}
  if(fit.foot)out.foot={...fit.foot,bed:fit.foot.bed.map(([x,y])=>[M-x,y]).reverse(),cx:fit.foot.cx===undefined?undefined:M-fit.foot.cx};
  else if(fit.left||fit.right){delete out.left;delete out.right;
    for(const s of ['left','right'])if(fit[s])out[s]={...fit[s],x:mx(fit[s].x),rot:fit[s].rot?-fit[s].rot:undefined}}
  else if(fit.x!==undefined){const r=rect(fit,'main');Object.assign(out,{x:r.x,w:r.w,h:r.h,rot:r.rot});if(fit.cut)out.cut=fit.cut.map(c=>sp(c,size('main')[1]));if(fit.keep)out.keep=fit.keep.map(c=>sp(c,size('main')[1]))}
  if(fit.clip)out.clip={...fit.clip,x:mx(fit.clip.x),rot:-(fit.clip.rot||0),behind:!fit.clip.behind};
  if(fit.ribbons)out.ribbons=fit.ribbons.map(r=>({...r,dst:r.dst.map(([x,y])=>[M-x,y]),hand:-(r.hand??1)}));
  if(fit.pendants)out.pendants=fit.pendants.map(p=>({...p,at:[M-p.at[0],p.at[1]],flip:!p.flip,rot:p.rot&&-p.rot}));
  return out;
}

/* Base doll views. face: makeup landmarks visible from that side (lips, near cheek, near eyelid),
   lobes = visible earlobes; arm = near-arm polygon (side views) drawn over the outfit. */
const MIRROR={adult:181,little:207};
const sideDolls={
  adult:{rightOrigin:[211.3,145],left:{origin:[205.3,145],
    face:{unit:26,
      lips:[[33,114],[40,112],[48,113],[56,115],[57,119],[55,125],[48,129],[39,130],[33,127],[35,121]],
      mouth:[[37,118],[48,117],[56,118],[52,123],[43,124],[37,123]],lipRef:120,lipBlur:1,
      lids:[{gradient:[49,77,10,4.5,1]}],eyes:[[[40,82],[45,79],[52,78],[58,80],[57,85],[50,87],[43,86]]],
      cheeks:[[61,102,13,9]],cheekbones:[[61,96]],gemAt:[64,99],crystals:[[60,91,1.6],[63,94.5,1.4],[66,98,1.2]],
      lobes:[[104,108]]},
    nails:{ref:205,fingers:[[58.3,531.5,2.2,3.4,0],[65,533,2.3,3.5,0],[73,531.5,2.2,3.4,0]],toes:[[4,862,2.4,2,0],[11,863,2.2,1.8,0]]},footTop:834,
    arm:[[92,180],[110,175],[127,177],[141,188],[149,205],[150,222],[145,245],[138,275],[130,300],[124,330],[119,360],[115,390],[110,410],[104,430],[103,460],[103,495],[101,515],[93,527],[83,537],[70,542],[58,536],[52,516],[46,500],[51,480],[56,455],[60,430],[64,400],[70,370],[76,340],[79,310],[76,280],[73,255],[71,232],[75,212],[82,195]]},
    back:{origin:[100.7,145],face:{unit:26,lobes:[[153,103],[243,103]]},nails:null}},
  little:{rightOrigin:[198.5,155],left:{origin:[195.1,155],
    face:{unit:33,
      lips:[[10,159],[15,157],[20,161],[23,167],[25,174],[21,178],[14,177],[11,171],[12,165]],lipRef:150,lipBlur:1.4,
      lids:null,cheeks:[[46,155,20,14]],cheekbones:[[46,147]],gemAt:[48,150],crystals:[[36,135,2],[39.5,139,1.8],[42.5,144,1.6]],
      lobes:[[104,160]]},
    nails:null,footTop:822,
    arm:[[110,222],[130,219],[150,224],[165,238],[172,258],[168,285],[162,315],[155,345],[150,375],[148,405],[146,440],[145,470],[142,500],[135,525],[126,545],[112,553],[98,552],[86,545],[78,525],[73,505],[76,480],[88,455],[96,430],[98,400],[96,370],[92,340],[86,310],[82,285],[86,260],[96,235]]},
    back:{origin:[98.9,155],face:{unit:33,lobes:[[137,156],[266,156]]},nails:null}}
};
/* Fits per item: VF[id][doll][view]; 'right' defaults to mirrorFit(left). */
const VF={};
const vf=(id,doll,views)=>{(VF[id]??={})[doll]={...VF[id]?.[doll],...views}};

/* ----- shoes ----- */
vf('black-platform-sandals','adult',{left:{near:{x:10,y:752.8,w:127.5}},back:{left:{x:109.8,y:755.7,w:61.4},right:{x:225.7,y:755.7,w:61}}});
vf('lilac-mary-jane-heels','adult',{left:{near:{x:11,y:765,w:123}},back:{left:{x:110.3,y:764.7,w:59.7},right:{x:226.3,y:764.3,w:60.1}}});
vf('pink-chunky-sneakers','adult',{left:{near:{x:15,y:780,w:126.5}},back:{left:{x:107.6,y:776.6,w:65.8},right:{x:222.4,y:776.6,w:66.1}}});
vf('red-mary-janes','little',{left:{near:{x:19.7,y:786.3,w:140.1}},back:{left:{x:103.2,y:775.2,w:71.1},right:{x:230,y:775.2,w:70.3}}});
vf('white-velcro-sneakers','little',{left:{near:{x:24,y:776.8,w:136.3}},back:{left:{x:103.5,y:763.9,w:70.8},right:{x:229.1,y:763.9,w:71.6}}});
vf('strawberry-rain-boots','little',{left:{near:{x:20,y:706,w:140}},back:{left:{x:98.8,y:728,w:80,h:133.8},right:{x:223.9,y:728,w:80,h:133.7},collar:.06}});
/* ----- hair (side views; see the HAIR block below) ----- */
/* side views: the head region is in front of the body, hair below the neck hangs behind the back and
   shoulders (FRONT_SIDE): everything above a line from under the chin, past the ear lobe, to the back
   of the skull (feathered, so long hair passing behind the neck fades there instead of ending in a
   cut line). Left view; the right view mirrors it. */
const FRONT_SIDE={adult:[{poly:[[-300,-300],[600,-300],[600,95],[166,104],[140,127],[118,140],[60,162],[-300,162]],feather:3}],
  little:[{poly:[[-300,-300],[600,-300],[600,128],[200,138],[172,172],[142,194],[70,216],[-300,216]],feather:3}]};
/* ----- jewelry ----- */
vf('gold-hoops','adult',{left:{left:{x:104,y:107,w:8,part:'left'}},back:{left:{x:153,y:103,w:20},right:{x:243,y:103,w:20}}});
vf('gold-hoops','little',{left:{left:{x:104,y:159,w:9,part:'left'}},back:{left:{x:137,y:156,w:22},right:{x:266,y:156,w:22}}});
/* necklaces from the side and behind: the front picture's strand laid around the neck (portrait.js
   drawRibbon). From the side only the near half shows, from the clasp at the nape around the side of
   the neck to the front (the far half is behind the neck), its ends foreshortened where it turns; from
   behind, the back half across the nape between the two sides of the neck. Paths are doll-local,
   measured on the base pictures (left and back views; the right view mirrors the left). */
const arcPath=(a,b,sag,n=12)=>Array.from({length:n+1},(_,i)=>{const u=i/n;return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u+sag*Math.sin(Math.PI*u)]});
// the pearl strand (sprite px of the front picture): the near half, clasp to the middle starfish; the back half over the clasp
const PEARL_HALF=[[205,26],[160,30],[120,40],[85,55],[55,75],[32,100],[20,130],[22,160],[40,190],[75,215],[115,238],[160,252],[200,262],[221,264]];
const PEARL_TOP=[[20,140],[25,100],[45,70],[85,45],[140,28],[215,22],[290,28],[345,45],[385,70],[405,100],[423,140]];
const pearlSide=(nape,throat,k)=>({ribbons:[{art:'front',src:PEARL_HALF,dst:arcPath(nape,throat,2.5),in:30,out:40,k,ease:'ring'}]});
const pearlBack=(l,c,r,k)=>({ribbons:[{art:'front',src:PEARL_TOP,dst:[...arcPath(l,c,-1.5,8),...arcPath(c,r,-1.5,8).slice(1)],in:14,out:112,k,ease:'ring',hand:-1}]});
vf('pearl-starfish-necklace','adult',{left:pearlSide([141,151],[79,166],.135),back:pearlBack([171,158],[200,150],[229,158],.135)});
vf('pearl-starfish-necklace','little',{left:pearlSide([153,203],[85,213],.149),back:pearlBack([164,209],[203,200],[243,209],.149)});
// the butterfly chain: one side of the V from the front picture, round the neck and down the chest, the
// pendant edge-on (the side picture's) at the end; from behind, both sides meeting at the nape
const BFLY_SIDE=[[8,8],[40,58],[80,118],[120,178],[150,228],[166,256]];
const bflySide=(path,pend,k)=>({ribbons:[{art:'front',src:BFLY_SIDE,dst:path,in:12,out:12,k,ease:'in'}],pendants:[{rect:[0,250,40,78],at:pend,w:7}]});
const backArc=(a,c,n=8)=>Array.from({length:n+1},(_,i)=>{const u=i/n;return [a[0]+(c[0]-a[0])*u,c[1]+(a[1]-c[1])*(1-u)*(1-u)]}); // side to nape, level at the nape
const bflyBack=(l,c,r,k)=>({ribbons:[{art:'front',src:[[100,150],[60,90],[8,8]],dst:backArc(l,c),in:12,out:12,k,ease:'in'},
  {art:'front',src:[[385,8],[333,90],[293,150]],dst:backArc(r,c).reverse(),in:12,out:12,k,ease:'out'}]});
vf('butterfly-necklace','adult',{left:bflySide([[139,157],[123,165],[102,172],[83,178],[67,191],[55,206],[47,220]],[46,218],.22),back:bflyBack([170,164],[200,154],[229,164],.22)});
vf('butterfly-necklace','little',{left:bflySide([[150,206],[131,213],[108,220],[89,226],[73,237],[63,249],[57,257]],[56,255],.21),back:bflyBack([164,212],[203,202],[243,212],.21)});
/* ----- shoes on the foot (portrait.js shoeLayers / fitFeet) -----
   SHOE_FIT[id][doll][view]: merged into the shoe's fit (left/right/near merged one level deeper).
   foot = how the bare foot is moved into the shoe (sole onto the footbed line `bed`, doll-local, length
   scaled by sx about cx), trim = doll y below which no skin shows outside the shoe (mask); per sprite
   part (sprite fractions [u, v]): over = drawn in front of the leg above the collar (front band of an
   ankle strap), open = holes in the front layer where the foot shows (insole between straps, the throat
   of a mary jane), keep = open sides where the foot shows outside the shoe's silhouette. The right view
   is mirrored from left unless given. */
const SHOE_FIT={};
const shoeFit=(id,doll,view,extra)=>{((SHOE_FIT[id]??={})[doll]??={})[view]=extra};
/* a pair's right sprite is the mirror of its left one */
const flipU=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,['front','over','open','keep'].includes(k)?(k==='front'?v.map(([u,v])=>[1-u,v]):v.map(p=>p.map(([u,v])=>[1-u,v]))):v]));
const pair=(o,extra={})=>({left:o,right:flipU(o),...extra});
shoeFit('black-platform-sandals','adult','front',{...pair({
    over:[[[0,.12],[.35,.16],[.7,.19],[.95,.18],[1,.22],[1,.31],[0,.31]]],
    open:[[[.15,.3],[.85,.3],[.9,.58],[.1,.58]],[[.1,.705],[.9,.705],[.88,.77],[.12,.77]]]}),
  foot:{top:790,bed:[[0,848],[400,848]]},trim:796});
shoeFit('black-platform-sandals','adult','left',{near:{
    keep:[[[0,.45],[.16,.42],[.16,.75],[0,.75]],[[.42,-.1],[.9,-.1],[.9,.47],[.6,.55],[.42,.68]]]},
  foot:{top:772,bed:[[0,840],[50,839],[70,834],[100,808],[140,805]],sx:.93,cx:128,ramp:40},trim:772});
shoeFit('black-platform-sandals','adult','back',{collar:.12,...pair({keep:[[[.15,.05],[.85,.05],[.85,.4],[.15,.4]]]}),trim:790});
/* the leg channel above a closed shoe's opening (keep), from the top of the sprite part */
const channel=(u0,u1,v,v1=v)=>[[[u0,-1.5],[u1,-1.5],[u1,v1],[u0,v]]];
shoeFit('lilac-mary-jane-heels','adult','front',{...pair({over:[[[0,.29],[1,.29],[1,.42],[0,.42]]],open:[[[.2,.41],[.8,.41],[.8,.55],[.65,.6],[.35,.6],[.2,.55]]]}),
  foot:{top:790,bed:[[0,848],[400,848]]}});
shoeFit('lilac-mary-jane-heels','adult','left',{near:{open:[[[.25,.475],[.42,.43],[.6,.43],[.6,.49],[.3,.53]]],keep:[[[.28,.1],[.6,-.6],[.97,-.6],[.97,.1],[.75,.45],[.28,.52]]]},
  foot:{top:777,bed:[[0,846],[55,843],[75,833],[95,810],[140,803]],sx:.9,cx:130,ramp:40},trim:785});
shoeFit('lilac-mary-jane-heels','adult','back',{...pair({keep:channel(.08,.92,.24)}),trim:769});
shoeFit('pink-chunky-sneakers','adult','left',{near:{keep:channel(.42,.97,.28,.2)},trim:790});
shoeFit('pink-chunky-sneakers','adult','back',{...pair({keep:channel(.08,.92,.22)}),trim:794});
shoeFit('red-mary-janes','little','front',{...pair({over:[[[0,.18],[1,.18],[1,.34],[0,.34]]],open:[[[.12,.34],[.88,.34],[.86,.57],[.5,.61],[.14,.57]]]})});
shoeFit('red-mary-janes','little','left',{near:{keep:channel(.38,1.15,.3,.2)},trim:803});
shoeFit('red-mary-janes','little','back',{...pair({keep:channel(.12,.88,.2)}),trim:802});
shoeFit('white-velcro-sneakers','little','left',{near:{keep:channel(.4,.97,.3,.25)},trim:800});
shoeFit('white-velcro-sneakers','little','back',{...pair({keep:channel(.1,.9,.2)}),trim:799});
shoeFit('strawberry-rain-boots','little','front',{...pair({keep:channel(.05,.95,.1)}),trim:745});
shoeFit('strawberry-rain-boots','little','left',{collar:.045,near:{keep:channel(.05,.95,.1)},trim:735});
shoeFit('strawberry-rain-boots','little','back',{...pair({keep:channel(.05,.95,.1)}),trim:745});

for(const it of items){
  if(!VS[it.id])continue;
  for(const view of ['left','right','back'])it.art[view]=viewArt(it,view);
  for(const doll of it.dolls){
    const f=VF[it.id]?.[doll];if(!f)continue;
    const size=()=>[VS[it.id].left[0],VS[it.id].right[0]];
    const fit=it.fit[doll]??={};
    fit.left=f.left;fit.back=f.back;fit.right=f.right||(f.left&&mirrorFit(f.left,MIRROR[doll],size));
    for(const v of ['left','right','back'])if(!fit[v])delete fit[v];
  }
}
for(const it of items)if(SHOE_FIT[it.id])for(const [doll,views] of Object.entries(SHOE_FIT[it.id])){
  const fit=it.fit[doll];
  for(const [view,extra] of Object.entries(views)){
    const f=fit[view];
    for(const [k,v] of Object.entries(extra))f[k]=['left','right','near'].includes(k)?{...f[k],...v}:v;
    if(view==='left'&&!views.right)fit.right=mirrorFit(f,MIRROR[doll],()=>[1,1]);
  }
}
/* clips: side/back sprites; clips at the far side of the head are drawn behind it (hair fit .clip.behind) */
for(const it of items)if(it.category==='clip'&&VS[it.id])for(const view of ['left','right','back'])it.art[view]=viewArt(it,view);
for(const doll of ['adult','little']){
  const d=dolls[doll],s=sideDolls[doll],M=MIRROR[doll];
  d.art.left='assets/dolls/'+doll+'-left.webp';d.art.right='assets/dolls/'+doll+'-right.webp';d.art.back='assets/dolls/'+doll+'-back.webp';
  const mp=pts=>pts.map(([x,y])=>[M-x,y]),me=list=>list.map(([x,y,...r])=>[M-x,y,...r]);
  const lf=s.left.face,rf={...lf,lips:mp(lf.lips),mouth:lf.mouth&&mp(lf.mouth),lids:lf.lids&&lf.lids.map(g=>({gradient:[M-g.gradient[0],...g.gradient.slice(1)]})),
    eyes:lf.eyes&&lf.eyes.map(mp),cheeks:me(lf.cheeks),cheekbones:me(lf.cheekbones),gemAt:[M-lf.gemAt[0],lf.gemAt[1]],crystals:me(lf.crystals),lobes:me(lf.lobes)};
  const rightOrigin=s.rightOrigin;
  d.views={front:{art:d.art.front,origin:d.origin,face:d.face,nails:d.nails},
    left:{...s.left,art:d.art.left},
    right:{...s.left,art:d.art.right,origin:rightOrigin,face:rf,arm:s.left.arm&&mp(s.left.arm),
      nails:s.left.nails&&{...s.left.nails,fingers:me(s.left.nails.fingers),toes:me(s.left.nails.toes)}},
    back:{...s.back,art:d.art.back}};
}
/* ===== hair =====
   Every style was painted on these very heads, so its place comes from the art: HAIR_FIT
   (hair-fit.js, generated by art/fit_hair_pack2.py) registers each worn proof to the base doll and
   gives the sprite's rect {x, y, w, h, rot} per doll and view. HAIR_TUNE[id][doll][view] holds what
   registration cannot know, judged by eye against the proofs (art/lab.html?sheet=proofs):
   - dx, dy: shift (doll px); kx, ky: scale about `at` (doll px, default the head's centre) where her
     head is shaped differently from the proof's;
   - layer: 'arms' = in front of the body except where it hangs over the arms (front view, ARMS_CLEAR),
     'side' = in front of head, neck and back but behind the near arm and shoulder (side views, the
     view's arm polygon), 'neck' = only the head region in front, lengths behind the neck and back
     (FRONT_SIDE, mirrored for the right view), 'top' = all in front, or a list of doll-local shapes
     drawn in front. The sprites only hold what shows on the proof, so the head never needs masking;
   - earsUnder: the style covers her ears (earrings drawn under it);
   - clip {x, y, rot, scale, behind, hide}: where a hair accessory sits (on the hair, per view);
   - soften / shade / scalp / cut / cutDoll as in portrait.js hairLayers;
   - k / kx / ky with at: see above.
   Defaults: front 'arms' when the style reaches below her shoulders, else 'top'; side
   views 'side'; back 'top'; clips at the head's default spot of the view. */
/* the face kept clear of front hair (portrait.js openFace), [y, xl, xr] rows in the front view: from the
   brows past the outer eye corners and the cheekbones, along the jaw to the chin. Also what the
   face-open check (art/lab.html?sheet=faceopen, test/face-open.test.mjs) measures. */
const FACE_OPEN={adult:[[66,168,249],[86,166,248],[100,163,247],[120,166,241],[140,177,233],[157,196,222]],
  little:[[97,150,264],[122,152,262],[150,150,263],[170,158,256],[190,170,244],[205,190,222]]};
const UNDER_ROWS={adult:{y0:28,y1:200,gap:24,dark:.68},little:{y0:60,y1:250,gap:28,dark:.68}};
/* styles that show the ears: the same fill only in the temple band, from the hairline to the top of the
   ear, so the hair meets her temple there while the ear and earring stay fully visible */
const TEMPLE_ROWS={adult:{y0:28,y1:82,gap:16,dark:.68},little:{y0:60,y1:110,gap:18,dark:.68}};
const HEAD_C={adult:{front:[200,62],back:[200,62],left:[90,62],right:[91,62]},little:{front:[203,105],back:[203,105],left:[110,105],right:[99,105]}};
const SHOULDER_Y={adult:178,little:236};
const CLIP_AT={adult:{front:{x:162,y:32,rot:-25},left:{x:122,y:24,behind:true},right:{x:59,y:24},back:{x:238,y:34,rot:20,scale:.85}},
  little:{front:{x:138,y:58,rot:-20},left:{x:140,y:50,behind:true},right:{x:67,y:50},back:{x:264,y:58,rot:15,scale:.85}}};
/* HAIR_TUNE[id][doll] = {all: tune for every view, front|left|right|back: per view (wins)} */
const UNDER={all:{earsUnder:true}};
const HAIR_TUNE={
  'long-waves':{adult:UNDER},'half-up-curls':{adult:UNDER},'sleek-curtain-bangs':{adult:UNDER},'flip-bob':{adult:UNDER},
  'space-buns':{adult:UNDER},
  /* round 2 redraw: a small gap the proof's head left at her right temple is backed with hair, and the
     gaps between the curls are background, not scalp */
  'crimped-twists':{adult:{all:{earsUnder:true},front:{scalp:false,holeFill:[{ellipse:[262,86,6,8]}]}}},
  /* round 2 redraw: the hair tucked behind her right ear lies a little outside her narrower head, so the
     strip between them is filled from behind (underHair) down past the jaw, and the gap the proof's ear
     left in the hair at her temple is backed with hair (holeFill); the gap between the ponytail and its
     loose strand is background, not scalp */
  'side-ponytail':{adult:{front:{under:{y0:28,y1:150},scalp:false,holeFill:[{ellipse:[260,93,7,14]}]}}},
  /* round 2 redraw: a fine flyaway strand runs just outside the crown; the gap under it is background,
     not scalp (scalpShow would paint it as a bald rim) */
  'curly-bob':{little:{all:{scalp:false}}},
  /* its baby curls cross the brows on purpose (as on the proof): the face is not opened through them */
  'ringlet-pigtails':{little:{front:{open:false}}},
  /* her skull is a little rounder at the back than the toddler proofs': in profile these short styles
     grow 2-2.5% about the forehead so no scalp peeks out behind them */
  'pixie-sweep':{little:{left:{k:1.025,at:[40,130]},right:{k:1.025,at:[167,130]}}},
  'chin-bob-bangs':{little:{all:{earsUnder:true},left:{k:1.02,at:[40,130]},right:{k:1.02,at:[167,130]}}},
  'wavy-crop':{little:{all:{earsUnder:true},left:{k:1.02,at:[40,130]},right:{k:1.02,at:[167,130]}}}
};
const mirrorShapes=(list,M)=>list.map(s=>s.poly?{...s,poly:s.poly.map(([x,y])=>[M-x,y])}:s);
for(const it of items)if(it.category==='hair'){
  it.lum=HAIR_LUM[it.id];
  for(const doll of it.dolls){
    const fits=HAIR_FIT[it.id]?.[doll];if(!fits)continue;
    for(const view of HAIR_VIEWS){
      const f=fits[view],tn=HAIR_TUNE[it.id]?.[doll]||{},t={...tn.all,...tn[view]};if(!f||t.skip)continue;
      const [ax,ay]=t.at||HEAD_C[doll][view],kx=t.kx??t.k??1,ky=t.ky??t.k??1;
      const fit={x:ax+(f.x-ax)*kx+(t.dx||0),y:ay+(f.y-ay)*ky+(t.dy||0),w:f.w*kx,h:f.h*ky};
      if(f.rot||t.rot)fit.rot=(f.rot||0)+(t.rot||0);
      const layer=t.layer||(view==='front'?(f.y+f.h>SHOULDER_Y[doll]+20?'arms':'top'):view==='back'?'top':'side');
      if(layer==='arms')fit.front=ARMS_CLEAR[doll];
      else if(layer==='side')fit.behind=[{poly:dolls[doll].views[view].arm,feather:2}];
      else if(layer==='neck')fit.front=view==='right'?mirrorShapes(FRONT_SIDE[doll],MIRROR[doll]):FRONT_SIDE[doll];
      else if(Array.isArray(layer))fit.front=layer;
      fit.clip={...CLIP_AT[doll][view],...t.clip};
      if(view==='front'&&t.open!==false)fit.open={rows:FACE_OPEN[doll],...t.open};
      for(const k of ['earsUnder','soften','shade','scalp','scalpFill','holeFill','cut','cutDoll'])if(t[k]!==undefined)fit[k]=t[k];
      // ears covered: hair behind the head fills the strip between skin and hair (portrait.js underHair)
      if(view==='front'&&t.under!==false)fit.under={...(fit.earsUnder?UNDER_ROWS:TEMPLE_ROWS)[doll],...t.under};
      (it.fit[doll]??={})[view]=fit;
    }
  }
}

/* ===== the second wardrobe =====
   Shoes from the pack2 sheets (and the round 2 redraws): placed by registration in all four views and
   written by art/fit_wear.py with their game-size sprites (assets/wear/<id>-<view>[-part].webp, scale `s`
   of the full-resolution slices, and a 160 px card picture in assets/wear/thumbs/). The fit format is the
   same as above. The second wardrobe's outfits (WORN_OUTFITS) are dressed-doll art only (worn.js), like
   every outfit. WEAR_INFO adds names, colourways and open toes. */
/* @generated wear (art/fit_wear.py) */
const WEAR={
"jelly-sandals":{"cat":"shoes-adult","doll":"adult","s":0.265,"files":{"front":{"under-left":[70,89],"under-right":[69,89],"over-left":[70,130],"over-right":[69,131]},"left":{"under":[140,33],"over":[136,82]},"right":{"under":[140,34],"over":[136,82]},"back":{"under-left":[69,37],"under-right":[69,37],"over-left":[67,72],"over-right":[68,73]}},"fit":{"front":{"left":{"x":102.3,"y":777.8,"w":70.0,"part":"under-left","over":{"part":"over-left","x":102.3,"y":736.2,"w":70.0}},"right":{"x":223.8,"y":777.8,"w":69.4,"part":"under-right","over":{"part":"over-right","x":224.1,"y":736.2,"w":69.2}},"foot":{"top":800,"bed":[[0,859],[400,859]]}},"left":{"near":{"x":3.9,"y":833.7,"w":140.5,"part":"under","over":{"part":"over","x":4.2,"y":784.9,"w":136.5}},"foot":{"top":780,"bed":[[9.9,847.1],[15.9,846.3],[21.9,846.1],[27.9,845.8],[33.9,845.8],[39.9,845.8],[45.9,845.8],[51.9,846.1],[57.9,846.1],[63.9,846.1],[69.9,845.3],[75.9,844.5],[81.9,843.2],[87.9,841.8],[93.9,840.5],[99.9,839.2],[105.9,838.4],[111.9,837.3],[117.9,836.8],[123.9,836.3],[129.9,836.3],[135.9,836.8],[141.9,838.9]],"ramp":40,"cx":134,"sx":1.0},"trim":816},"right":{"near":{"x":36.1,"y":833.4,"w":140.5,"part":"under","over":{"part":"over","x":40.3,"y":784.6,"w":136.5}},"foot":{"top":780,"bed":[[42.1,837.3],[48.1,836.2],[54.1,836.0],[60.1,836.2],[66.1,836.8],[72.1,837.6],[78.1,838.3],[84.1,839.7],[90.1,840.7],[96.1,842.1],[102.1,843.4],[108.1,844.7],[114.1,845.5],[120.1,845.8],[126.1,845.8],[132.1,845.8],[138.1,845.5],[144.1,845.5],[150.1,845.5],[156.1,845.5],[162.1,845.8],[168.1,846.6],[174.1,848.2]],"ramp":40,"cx":47,"sx":1.0},"trim":816},"back":{"left":{"x":106.0,"y":830.0,"w":69.4,"part":"under-left","over":{"part":"over-left","x":107.3,"y":773.8,"w":67.3}},"right":{"x":220.1,"y":830.0,"w":69.4,"part":"under-right","over":{"part":"over-right","x":220.6,"y":773.8,"w":67.6}},"foot":{"top":751,"bed":[[0,840.8],[400,840.8]]}}}},
"flower-flip-flops":{"cat":"shoes-adult","doll":"adult","s":0.265,"files":{"front":{"under-left":[70,102],"under-right":[69,102],"over-left":[60,52],"over-right":[60,52]},"left":{"under":[141,30],"over":[78,44]},"right":{"under":[140,30],"over":[78,45]},"back":{"under-left":[69,48],"under-right":[69,48],"over-left":[61,52],"over-right":[61,52]}},"fit":{"front":{"left":{"x":102.5,"y":765.3,"w":70.0,"part":"under-left","over":{"part":"over-left","x":110.5,"y":788.4,"w":59.6}},"right":{"x":223.9,"y":764.8,"w":69.2,"part":"under-right","over":{"part":"over-right","x":226.0,"y":788.1,"w":59.9}},"foot":{"top":800,"bed":[[0,859],[400,859]]}},"left":{"near":{"x":4.2,"y":836.9,"w":140.7,"part":"under","over":{"part":"over","x":27.8,"y":806.2,"w":77.6}},"foot":{"top":780,"bed":[[10.2,841.0],[16.2,840.0],[22.2,839.7],[28.2,839.7],[34.2,840.0],[40.2,840.0],[46.2,840.3],[52.2,840.8],[58.2,841.0],[64.2,841.6],[70.2,841.8],[76.2,841.8],[82.2,841.8],[88.2,841.6],[94.2,841.0],[100.2,840.5],[106.2,840.3],[112.2,839.7],[118.2,839.5],[124.2,839.2],[130.2,839.5],[136.2,840.3],[142.2,842.6]],"ramp":40,"cx":134,"sx":1.0},"trim":844},"right":{"near":{"x":36.6,"y":837.1,"w":140.2,"part":"under","over":{"part":"over","x":75.6,"y":806.1,"w":77.9}},"foot":{"top":780,"bed":[[42.6,841.0],[48.6,839.7],[54.6,839.4],[60.6,839.7],[66.6,839.9],[72.6,840.2],[78.6,840.7],[84.6,841.2],[90.6,841.5],[96.6,841.8],[102.6,842.0],[108.6,842.0],[114.6,841.8],[120.6,841.2],[126.6,841.0],[132.6,840.5],[138.6,840.2],[144.6,839.9],[150.6,839.9],[156.6,839.9],[162.6,840.2],[168.6,840.7],[174.6,842.8]],"ramp":40,"cx":47,"sx":1.0},"trim":844},"back":{"left":{"x":106.5,"y":819.1,"w":69.2,"part":"under-left","over":{"part":"over-left","x":111.0,"y":790.7,"w":61.5}},"right":{"x":220.1,"y":819.1,"w":68.6,"part":"under-right","over":{"part":"over-right","x":223.5,"y":791.0,"w":60.7}},"foot":{"top":753,"bed":[[0,843.3],[400,843.3]]}}}},
"wedge-sandals":{"cat":"shoes-adult","doll":"adult","s":0.265,"files":{"front":{"under-left":[66,102],"under-right":[67,102],"over-left":[68,115],"over-right":[67,115]},"left":{"under":[141,69],"over":[106,92]},"right":{"under":[140,69],"over":[107,92]},"back":{"under-left":[67,70],"under-right":[67,70],"over-left":[68,87],"over-right":[68,87]}},"fit":{"front":{"left":{"x":104.4,"y":765.0,"w":66.2,"part":"under-left","over":{"part":"over-left","x":102.8,"y":733.7,"w":68.1}},"right":{"x":225.2,"y":765.0,"w":66.8,"part":"under-right","over":{"part":"over-right","x":225.2,"y":734.0,"w":67.3}},"foot":{"top":800,"bed":[[0,852],[400,852]]}},"left":{"near":{"x":4.2,"y":797.6,"w":141.0,"part":"under","over":{"part":"over","x":27.8,"y":759.7,"w":105.7}},"foot":{"top":780,"bed":[[10.2,835.9],[16.2,834.9],[22.2,834.9],[28.2,835.1],[34.2,835.4],[40.2,835.7],[46.2,835.9],[52.2,835.7],[58.2,834.9],[64.2,833.0],[70.2,830.1],[76.2,826.1],[82.2,821.6],[88.2,817.4],[94.2,813.4],[100.2,810.0],[106.2,807.3],[112.2,804.9],[118.2,803.1],[124.2,801.5],[130.2,800.4],[136.2,800.2],[142.2,802.8]],"ramp":40,"cx":134,"sx":1.0},"trim":816},"right":{"near":{"x":36.1,"y":797.4,"w":140.5,"part":"under","over":{"part":"over","x":46.7,"y":759.5,"w":106.8}},"foot":{"top":780,"bed":[[42.1,800.5],[48.1,800.0],[54.1,800.8],[60.1,802.1],[66.1,803.9],[72.1,806.1],[78.1,808.7],[84.1,811.6],[90.1,815.1],[96.1,819.3],[102.1,824.1],[108.1,828.3],[114.1,831.8],[120.1,833.9],[126.1,835.2],[132.1,835.5],[138.1,835.5],[144.1,835.2],[150.1,834.9],[156.1,834.7],[162.1,834.7],[168.1,835.2],[174.1,836.8]],"ramp":40,"cx":47,"sx":1.0},"trim":816},"back":{"left":{"x":107.6,"y":796.6,"w":66.8,"part":"under-left","over":{"part":"over-left","x":106.8,"y":748.4,"w":68.1}},"right":{"x":220.8,"y":796.3,"w":66.8,"part":"under-right","over":{"part":"over-right","x":220.3,"y":748.3,"w":68.1}},"foot":{"top":720,"bed":[[0,810.3],[400,810.3]]}}}},
"platform-boots":{"cat":"shoes-adult","doll":"adult","s":0.31,"files":{"front":{"left":[61,165],"right":[60,165]},"left":{"main":[137,163]},"right":{"main":[138,163]},"back":{"left":[61,166],"right":[60,166]}},"fit":{"front":{"left":{"x":107.3,"y":702.6,"w":60.8,"part":"left"},"right":{"x":228.0,"y":702.6,"w":60.5,"part":"right"}},"left":{"near":{"x":4.4,"y":703.6,"w":137.0,"part":"main"}},"right":{"near":{"x":39.0,"y":703.9,"w":137.6,"part":"main"}},"back":{"left":{"x":110.9,"y":701.4,"w":60.8,"part":"left"},"right":{"x":224.1,"y":701.4,"w":60.5,"part":"right"}}}},
"fuzzy-slippers":{"cat":"shoes-adult","doll":"adult","s":0.265,"files":{"front":{"left":[70,93],"right":[69,93]},"left":{"main":[140,76]},"right":{"main":[140,76]},"back":{"left":[69,84],"right":[70,85]}},"fit":{"front":{"left":{"x":102.8,"y":774.0,"w":69.7,"part":"left"},"right":{"x":223.5,"y":774.0,"w":69.4,"part":"right"}},"left":{"near":{"x":3.9,"y":791.3,"w":139.9,"part":"main"}},"right":{"near":{"x":37.1,"y":791.3,"w":139.7,"part":"main"}},"back":{"left":{"x":106.5,"y":782.8,"w":69.2,"part":"left"},"right":{"x":219.8,"y":782.5,"w":69.7,"part":"right"}}}},
"ribbon-ballet-flats":{"cat":"shoes-adult","doll":"adult","s":0.265,"files":{"front":{"left":[61,133],"right":[62,132]},"left":{"main":[140,107]},"right":{"main":[140,108]},"back":{"left":[60,109],"right":[59,109]}},"fit":{"front":{"left":{"x":106.9,"y":734.0,"w":61.2,"part":"left"},"right":{"x":227.6,"y":734.0,"w":61.7,"part":"right"}},"left":{"near":{"x":4.2,"y":759.2,"w":140.2,"part":"main"}},"right":{"near":{"x":36.6,"y":759.2,"w":140.5,"part":"main"}},"back":{"left":{"x":110.8,"y":757.6,"w":59.9,"part":"left"},"right":{"x":225.0,"y":757.9,"w":59.1,"part":"right"}}}},
"toddler-sandals":{"cat":"shoes-little","doll":"little","s":0.265,"files":{"front":{"under-left":[76,105],"under-right":[76,105],"over-left":[74,118],"over-right":[74,117]},"left":{"under":[153,38],"over":[148,81]},"right":{"under":[153,38],"over":[148,81]},"back":{"under-left":[75,45],"under-right":[75,45],"over-left":[75,67],"over-right":[74,67]}},"fit":{"front":{"left":{"x":97.5,"y":751.1,"w":76.1,"part":"under-left","over":{"part":"over-left","x":98.3,"y":733.9,"w":73.7}},"right":{"x":227.9,"y":751.1,"w":75.5,"part":"under-right","over":{"part":"over-right","x":227.9,"y":734.1,"w":74.2}},"foot":{"top":790,"bed":[[0,845],[400,845]]}},"left":{"near":{"x":13.2,"y":818.6,"w":153.2,"part":"under","over":{"part":"over","x":13.5,"y":770.9,"w":148.1}},"foot":{"top":770,"bed":[[19.2,840.7],[25.2,838.1],[31.2,836.8],[37.2,836.2],[43.2,835.7],[49.2,835.4],[55.2,835.4],[61.2,835.7],[67.2,836.0],[73.2,836.5],[79.2,836.8],[85.2,836.8],[91.2,836.5],[97.2,835.7],[103.2,834.9],[109.2,833.8],[115.2,833.0],[121.2,832.2],[127.2,831.2],[133.2,830.7],[139.2,830.4],[145.2,830.4],[151.2,830.9],[157.2,832.2],[163.2,835.7]],"ramp":40,"cx":157,"sx":0.94},"trim":806},"right":{"near":{"x":40.6,"y":818.4,"w":153.2,"part":"under","over":{"part":"over","x":45.1,"y":771.0,"w":148.4}},"foot":{"top":770,"bed":[[46.6,833.9],[52.6,831.5],[58.6,830.5],[64.6,830.5],[70.6,830.5],[76.6,831.3],[82.6,831.8],[88.6,832.8],[94.6,833.6],[100.6,834.4],[106.6,835.5],[112.6,836.3],[118.6,836.8],[124.6,836.8],[130.6,836.6],[136.6,836.3],[142.6,835.8],[148.6,835.5],[154.6,835.5],[160.6,835.8],[166.6,836.0],[172.6,836.6],[178.6,837.6],[184.6,839.2],[190.6,842.6]],"ramp":40,"cx":50,"sx":0.94},"trim":806},"back":{"left":{"x":96.1,"y":812.3,"w":75.3,"part":"under-left","over":{"part":"over-left","x":96.4,"y":771.5,"w":74.7}},"right":{"x":229.5,"y":812.3,"w":75.0,"part":"under-right","over":{"part":"over-right","x":229.5,"y":771.5,"w":74.5}},"foot":{"top":744,"bed":[[0,834.0],[400,834.0]]}}}},
"jelly-shoes":{"cat":"shoes-little","doll":"little","s":0.265,"files":{"front":{"under-left":[75,110],"under-right":[75,110],"over-left":[76,114],"over-right":[76,114]},"left":{"under":[153,38],"over":[152,79]},"right":{"under":[153,38],"over":[152,79]},"back":{"under-left":[75,54],"under-right":[74,54],"over-left":[75,77],"over-right":[74,77]}},"fit":{"front":{"left":{"x":97.7,"y":746.6,"w":75.0,"part":"under-left","over":{"part":"over-left","x":98.0,"y":733.6,"w":75.8}},"right":{"x":228.0,"y":746.6,"w":74.7,"part":"under-right","over":{"part":"over-right","x":226.9,"y":733.6,"w":75.5}},"foot":{"top":790,"bed":[[0,845],[400,845]]}},"left":{"near":{"x":13.2,"y":819.2,"w":152.9,"part":"under","over":{"part":"over","x":11.9,"y":771.0,"w":151.6}},"foot":{"top":770,"bed":[[19.2,841.3],[25.2,839.2],[31.2,838.2],[37.2,837.4],[43.2,836.8],[49.2,836.6],[55.2,836.6],[61.2,836.8],[67.2,837.1],[73.2,837.6],[79.2,837.9],[85.2,837.9],[91.2,837.4],[97.2,836.8],[103.2,835.8],[109.2,835.0],[115.2,833.9],[121.2,832.8],[127.2,832.1],[133.2,831.5],[139.2,831.0],[145.2,831.0],[151.2,831.3],[157.2,832.6],[163.2,836.0]],"ramp":40,"cx":157,"sx":0.94},"trim":806},"right":{"near":{"x":40.9,"y":818.9,"w":152.9,"part":"under","over":{"part":"over","x":43.5,"y":770.7,"w":151.6}},"foot":{"top":770,"bed":[[46.9,833.6],[52.9,831.8],[58.9,831.0],[64.9,831.0],[70.9,831.2],[76.9,831.8],[82.9,832.6],[88.9,833.3],[94.9,834.1],[100.9,835.2],[106.9,836.3],[112.9,837.1],[118.9,837.6],[124.9,837.8],[130.9,837.8],[136.9,837.3],[142.9,837.1],[148.9,836.5],[154.9,836.5],[160.9,836.5],[166.9,836.8],[172.9,837.6],[178.9,838.6],[184.9,840.2],[190.9,843.2]],"ramp":40,"cx":50,"sx":0.94},"trim":806},"back":{"left":{"x":96.5,"y":803.0,"w":74.7,"part":"under-left","over":{"part":"over-left","x":96.5,"y":763.5,"w":75.0}},"right":{"x":229.8,"y":803.5,"w":74.5,"part":"under-right","over":{"part":"over-right","x":229.3,"y":763.2,"w":74.5}},"foot":{"top":745,"bed":[[0,834.8],[400,834.8]]}}}},
"bunny-slippers":{"cat":"shoes-little","doll":"little","s":0.3,"files":{"front":{"left":[76,108],"right":[76,108]},"left":{"main":[150,107]},"right":{"main":[150,107]},"back":{"left":[75,112],"right":[76,112]}},"fit":{"front":{"left":{"x":97.6,"y":748.9,"w":76.2,"part":"left"},"right":{"x":227.6,"y":748.9,"w":75.9,"part":"right"}},"left":{"near":{"x":19.1,"y":749.2,"w":150.3,"part":"main"}},"right":{"near":{"x":37.9,"y":749.2,"w":150.0,"part":"main"}},"back":{"left":{"x":96.7,"y":744.7,"w":75.0,"part":"left"},"right":{"x":228.8,"y":744.7,"w":75.9,"part":"right"}}}},
"light-up-sneakers":{"cat":"shoes-little","doll":"little","s":0.295,"files":{"front":{"left":[73,120],"right":[73,120]},"left":{"main":[153,92]},"right":{"main":[153,93]},"back":{"left":[73,96],"right":[73,96]}},"fit":{"front":{"left":{"x":99.2,"y":736.2,"w":72.6,"part":"left"},"right":{"x":229.1,"y":737.1,"w":72.9,"part":"right"}},"left":{"near":{"x":12.8,"y":764.8,"w":152.8,"part":"main"}},"right":{"near":{"x":40.8,"y":764.3,"w":153.1,"part":"main"}},"back":{"left":{"x":97.7,"y":760.4,"w":72.6,"part":"left"},"right":{"x":230.4,"y":760.4,"w":73.2,"part":"right"}}}},
"cowboy-boots":{"cat":"shoes-little","doll":"little","s":0.3,"files":{"front":{"left":[72,136],"right":[72,136]},"left":{"main":[148,136]},"right":{"main":[148,136]},"back":{"left":[71,135],"right":[71,135]}},"fit":{"front":{"left":{"x":99.3,"y":721.9,"w":71.7,"part":"left"},"right":{"x":229.7,"y":721.6,"w":72.3,"part":"right"}},"left":{"near":{"x":13.1,"y":721.3,"w":147.9,"part":"main"}},"right":{"near":{"x":46.0,"y":721.3,"w":147.9,"part":"main"}},"back":{"left":{"x":98.6,"y":722.5,"w":70.8,"part":"left"},"right":{"x":231.3,"y":722.2,"w":71.1,"part":"right"}}}},
"ballet-slippers":{"cat":"shoes-little","doll":"little","s":0.295,"files":{"front":{"left":[71,105],"right":[71,104]},"left":{"main":[151,72]},"right":{"main":[151,73]},"back":{"left":[70,80],"right":[70,80]}},"fit":{"front":{"left":{"x":99.8,"y":752.2,"w":71.1,"part":"left"},"right":{"x":230.0,"y":752.2,"w":70.5,"part":"right"}},"left":{"near":{"x":13.1,"y":784.9,"w":150.7,"part":"main"}},"right":{"near":{"x":43.1,"y":784.6,"w":150.7,"part":"main"}},"back":{"left":{"x":98.9,"y":777.2,"w":69.9,"part":"left"},"right":{"x":231.9,"y":776.9,"w":69.6,"part":"right"}}}}
};
/* @end wear */
const PINK='#f29ac4',LILAC='#b89ae6',MINT='#8fdcb6',SKY='#9cc8ee',AQUA='#5fcfd6';
const WEAR_INFO={
  'sarong-swimsuit':{name:'Lilac Lagoon Swim & Sarong'},
  'tankini-board-shorts':{name:'Plumeria Tankini Splash'},
  'crochet-cover-up':{name:'Seashell Crochet Cover-Up'},
  'aqua-velour-tracksuit':{name:'Aqua Velour Lounge Set',tints:[original,H('pink','Pink',PINK,[160,215],330),H('lilac','Lilac',LILAC,[160,215],272)]},
  'tennis-dress':{name:'Lilac Match Point Dress',tints:[original,H('mint','Mint',MINT,[250,300],150,{sat:.8}),H('sky','Sky',SKY,[250,300],205)]},
  'baby-tee-cargo':{name:'Strawberry Baby Tee & Cargos'},
  'sequin-halter-dress':{name:'Coral Sparkle Halter Dress',tints:[original,H('lilac','Lilac',LILAC,[330,25],275),H('aqua','Aqua',AQUA,[330,25],185,{sat:.85})]},
  'butterfly-satin-skirt':{name:'Butterfly Top & Satin Swirl',tints:[original,H('pink','Pink',PINK,[205,255],330),H('mint','Mint',MINT,[205,255],150,{sat:.8})]},
  'puffer-vest-slip-dress':{name:'Rosy Puffer & Satin Slip'},
  'plaid-knit-vest-set':{name:'Prep School Plaid'},
  'hoodie-dress-leg-warmers':{name:'Cozy Hoodie Dress & Leg Warmers',tints:[original,H('sky','Sky',SKY,[285,335],205,{sat:.85}),H('mint','Mint',MINT,[285,335],150,{sat:.75})]},
  'denim-overall-dress':{name:'Sunny Stripe Overall Dress'},
  'ruffle-swimsuit':{name:'Polka Ruffle Swimsuit'},
  'rash-guard-set':{name:'Ocean Pals Rash Guard'},
  'beach-poncho':{name:'Bear-Ear Beach Poncho'},
  'rainbow-tutu-tee':{name:'Rainbow Tutu Twirl'},
  'dino-romper':{name:'Dino Stomp Romper',tints:[original,H('sky','Sky',SKY,[135,175],205),H('lilac','Lilac',LILAC,[135,175],272,{sat:.85})]},
  'raincoat-set':{name:'Sunny Puddle Raincoat',tints:[original,H('sky','Sky','#9cd0f2',[20,62],205,{sat:.8}),H('pink','Pink',PINK,[20,62],330,{sat:.8})]},
  'tulle-party-dress':{name:'Pink Party Tulle Dress',tints:[original,H('lilac','Lilac',LILAC,[335,25],275),H('sky','Sky',SKY,[335,25],205,{sat:.9})]},
  'bear-onesie':{name:'Teddy Cuddle Onesie'},
  'ballet-wrap-set':{name:'Little Ballerina Set'},
  'jelly-sandals':{name:'Glitter Jelly Sandals',openToe:true,tints:[original,H('pink','Pink',PINK,[165,210],330),H('lilac','Lilac',LILAC,[165,210],272)]},
  'flower-flip-flops':{name:'Plumeria Flip-Flops',openToe:true},
  'wedge-sandals':{name:'Lilac Cork Wedges',openToe:true},
  'platform-boots':{name:'Hot Pink Platform Boots',tints:[original,H('lilac','Lilac',LILAC,[312,352],275),H('aqua','Aqua',AQUA,[312,352],185,{sat:.85})]},
  'fuzzy-slippers':{name:'Minty Fuzzy Slippers'},
  'ribbon-ballet-flats':{name:'Ribbon Ballet Flats'},
  'toddler-sandals':{name:'Little Explorer Sandals'},
  'jelly-shoes':{name:'Pink Glitter Jellies',tints:[original,H('aqua','Aqua',AQUA,[318,358],185,{sat:.85}),H('lilac','Lilac',LILAC,[318,358],272)]},
  'bunny-slippers':{name:'Bunny Hop Slippers'},
  'light-up-sneakers':{name:'Twinkle Light-Up Sneakers'},
  'cowboy-boots':{name:'Little Star Cowgirl Boots'},
  'ballet-slippers':{name:'Peachy Ballet Slippers'}
};
const WORN_OUTFITS=[['sarong-swimsuit','adult'],['tankini-board-shorts','adult'],['crochet-cover-up','adult'],['aqua-velour-tracksuit','adult'],['tennis-dress','adult'],['baby-tee-cargo','adult'],['sequin-halter-dress','adult'],['butterfly-satin-skirt','adult'],['puffer-vest-slip-dress','adult'],['plaid-knit-vest-set','adult'],['hoodie-dress-leg-warmers','adult'],['denim-overall-dress','adult'],['ruffle-swimsuit','little'],['rash-guard-set','little'],['beach-poncho','little'],['rainbow-tutu-tee','little'],['dino-romper','little'],['tulle-party-dress','little'],['raincoat-set','little'],['bear-onesie','little'],['ballet-wrap-set','little']];
for(const [id,doll] of WORN_OUTFITS){const info=WEAR_INFO[id]||{};items.push({id,name:info.name,category:'outfit',dolls:[doll],tints:info.tints||[original]})}
for(const [id,w] of Object.entries(WEAR)){
  const W='assets/wear/',info=WEAR_INFO[id]||{};
  const art=Object.fromEntries(Object.entries(w.files).map(([view,parts])=>[view,{
    main:parts.main?W+id+'-'+view+'.webp':undefined,
    parts:Object.fromEntries(Object.keys(parts).filter(p=>p!=='main').map(p=>[p,W+id+'-'+view+'-'+p+'.webp']))}]));
  items.push({id,name:info.name,category:'shoes',dolls:[w.doll],art,thumb:W+'thumbs/'+id+'.webp',
    tints:info.tints||[original],...(info.openToe?{openToe:true}:{}),fit:{[w.doll]:w.fit}});
}
/* ===== accessories: hats, glasses, bags (Grown-up), toys (Little Me) =====
   Written by art/fit_acc.py with their game-size sprites (assets/acc/<id>-<view>.webp, a 160 px card
   picture in assets/acc/thumbs/). The round 2 hat redraws are placed by registering their worn proofs
   to the doll's head; the rest by anchors on the art (eyes and ears, the hand). Per view the fit is a
   drawFitted rect {x, y, w, h, rot} plus (portrait.js accLayers):
   - hats: cut = doll-local polygon above the hat's lower edge where hair is erased (nothing pokes
     through the crown); clip:false = hair clips hidden under it;
   - glasses: lens = the frame front (side views), drawn over the hair while the arms stay under it;
     no back fit (hidden behind her head);
   - held (bags, toys): hand = 0 (her right hand; the near hand from the side), grip = the fingers
     redrawn over the handle;
   - pack (backpack): front = straps over the outfit, side and back = on her back. */
/* @generated acc (art/fit_acc.py) */
const ACC={
"bucket-hat":{"cat":"hats-adult","doll":"adult","kind":"hat","files":{"front":[167,130],"left":[172,132],"right":[170,132],"back":[163,130]},"fit":{"front":{"x":120.45,"y":-14.9,"w":166.75,"h":130.11,"rot":2,"cut":[[-277.2,-400],[683.6,-400],[683.6,77.8],[309.6,77.8],[291.6,85.8],[283.6,91.8],[279.6,99.2],[275.7,102.8],[271.8,105.7],[268.0,107.8],[264.2,109.9],[260.4,111.2],[257.9,77.5],[254.4,70.6],[250.7,69.0],[247.0,68.1],[243.3,67.2],[239.5,66.4],[235.8,65.5],[232.1,64.6],[228.4,63.7],[224.7,63.6],[221.0,62.7],[217.3,61.8],[213.5,61.7],[209.8,61.6],[206.1,60.7],[202.3,60.6],[198.6,60.4],[194.9,60.3],[191.1,60.9],[187.4,60.8],[183.6,61.4],[179.8,62.0],[176.1,62.7],[172.3,63.3],[168.6,63.9],[164.8,64.5],[161.0,65.1],[157.3,65.7],[153.5,66.4],[149.6,72.2],[145.6,79.5],[140.9,105.6],[137.3,103.2],[133.6,100.8],[129.9,98.5],[126.3,95.3],[122.8,89.2],[114.8,83.2],[96.8,75.2],[-277.2,75.2]],"clip":false},"left":{"x":-0.85,"y":-13.16,"w":171.63,"h":131.86,"rot":-1,"cut":[[-397.0,-400],[566.0,-400],[566.0,100.3],[192.0,100.3],[174.0,108.3],[166.0,114.3],[162.3,115.1],[157.6,57.0],[154.9,114.5],[151.2,113.9],[147.5,113.9],[143.9,113.3],[140.2,112.6],[136.3,100.9],[132.5,98.7],[128.8,97.3],[125.1,95.9],[121.4,94.5],[117.7,93.1],[114.0,91.7],[110.3,90.3],[106.6,88.9],[102.9,87.5],[99.2,86.8],[95.5,85.4],[91.8,84.7],[88.1,84.0],[84.4,82.6],[80.7,81.9],[77.0,80.5],[73.3,79.1],[69.6,78.5],[65.9,77.0],[62.2,75.6],[58.4,74.2],[54.7,72.8],[51.0,71.4],[47.3,70.7],[43.6,69.3],[39.9,68.7],[36.2,67.3],[32.5,66.6],[29.0,77.7],[25.3,76.3],[21.6,74.9],[17.9,72.7],[14.2,70.6],[10.5,68.4],[6.7,65.6],[3.0,62.7],[-5.0,56.7],[-23.0,48.7],[-397.0,48.7]],"clip":false},"right":{"x":12.65,"y":-13.3,"w":170.16,"h":131.86,"rot":1,"cut":[[-384.7,-400],[578.2,-400],[578.2,48.5],[204.2,48.5],[186.2,56.5],[178.2,62.5],[174.5,66.1],[170.8,68.3],[167.0,71.2],[163.3,73.3],[159.6,74.7],[155.9,76.9],[152.2,78.3],[148.7,66.4],[145.0,67.1],[141.3,68.5],[137.6,69.2],[133.9,70.6],[130.2,72.0],[126.5,72.7],[122.8,74.1],[119.1,75.5],[115.4,76.9],[111.7,77.6],[108.0,79.0],[104.2,80.4],[100.5,81.8],[96.8,82.5],[93.1,83.9],[89.4,84.5],[85.7,85.9],[82.0,86.6],[78.3,88.0],[74.6,88.7],[70.9,90.1],[67.2,91.5],[63.5,93.7],[59.8,95.1],[56.1,96.5],[52.4,97.1],[48.7,98.6],[45.0,100.7],[41.1,112.4],[37.4,113.1],[33.7,113.8],[30.0,114.4],[26.3,114.4],[23.8,47.3],[18.9,114.2],[15.3,113.4],[7.300000000000001,107.4],[-10.7,99.4],[-384.7,99.4]],"clip":false},"back":{"x":117.52,"y":-15.49,"w":162.79,"h":130.38,"cut":[[-278.8,-400],[675.9,-400],[675.9,75.8],[301.9,75.8],[283.9,83.8],[275.9,89.8],[272.2,94.3],[268.5,97.9],[264.8,100.2],[261.2,101.6],[257.5,103.1],[253.8,104.6],[250.1,106.1],[246.4,106.8],[242.7,107.5],[239.1,108.3],[235.4,109.0],[231.7,109.7],[228.0,110.5],[224.3,110.5],[220.6,111.2],[217.0,111.2],[213.3,111.9],[209.6,111.9],[205.9,111.9],[202.2,111.9],[198.5,111.9],[194.9,111.9],[191.2,111.9],[187.5,111.9],[183.8,111.2],[180.1,111.2],[176.4,110.5],[172.8,110.5],[169.1,109.7],[165.4,109.7],[161.7,109.0],[158.0,108.3],[154.4,107.5],[150.7,106.8],[147.0,106.1],[143.3,104.6],[139.6,103.8],[135.9,102.4],[132.3,100.2],[128.6,97.9],[124.9,95.0],[121.2,90.6],[113.2,84.6],[95.2,76.6],[-278.8,76.6]],"clip":false}}},
"sun-hat":{"cat":"hats-adult","doll":"adult","kind":"hat","files":{"front":[253,147],"left":[234,149],"right":[236,147],"back":[254,150]},"fit":{"front":{"x":81.1,"y":-4.12,"w":252.61,"h":146.99,"rot":2,"cut":[[-313.9,-400],[728.3,-400],[728.3,85.1],[354.3,85.1],[336.3,93.1],[328.3,99.1],[322.1,108.5],[315.9,114.9],[309.9,119.9],[303.8,123.4],[297.8,126.9],[291.8,128.9],[285.8,131.6],[279.8,133.6],[273.8,135.6],[267.9,136.9],[263.9,81.3],[258.5,67.8],[252.7,63.9],[246.8,63.7],[240.9,63.5],[234.9,64.1],[229.0,63.8],[223.1,63.6],[217.2,64.2],[211.3,64.0],[205.4,63.8],[199.5,62.8],[193.6,62.6],[187.7,62.4],[181.8,61.5],[175.9,61.3],[170.0,61.0],[164.1,60.8],[158.1,63.6],[151.7,76.7],[143.9,132.6],[138.0,130.9],[132.2,128.5],[126.3,126.8],[120.5,123.6],[114.7,120.5],[108.9,117.3],[103.1,113.4],[97.4,108.8],[91.7,101.9],[86.1,92.9],[78.1,86.9],[60.099999999999994,78.9],[-313.9,78.9]],"clip":false},"left":{"x":-31.92,"y":-3.79,"w":233.94,"h":148.8,"rot":1,"cut":[[-426.5,-400],[594.9,-400],[594.9,128.5],[220.9,128.5],[202.9,136.5],[194.9,142.5],[189.7,143.1],[184.5,142.3],[179.3,141.5],[174.2,140.7],[169.8,95.4],[163.8,137.5],[158.7,135.9],[153.5,134.4],[148.4,132.8],[143.2,130.5],[138.1,128.9],[133.4,102.2],[128.3,98.4],[123.1,95.3],[118.0,93.0],[112.8,90.0],[107.7,86.9],[102.6,83.9],[97.5,80.8],[92.3,79.3],[87.2,76.2],[82.0,74.6],[76.9,72.3],[71.7,70.7],[66.6,69.2],[61.4,67.6],[56.2,66.8],[51.1,65.2],[45.9,64.4],[40.7,63.5],[35.6,64.2],[30.0,84.1],[24.9,81.8],[19.7,80.2],[14.6,77.2],[9.4,75.6],[4.3,73.3],[-0.8,71.0],[-6.0,67.9],[-11.1,65.6],[-16.2,62.5],[-21.4,58.8],[-26.5,55.0],[-34.5,49.0],[-52.5,41.0],[-426.5,41.0]],"clip":false},"right":{"x":-21.7,"y":-4.14,"w":236.16,"h":147.32,"rot":-1,"cut":[[-415.3,-400],[611.2,-400],[611.2,35.4],[237.2,35.4],[219.2,43.4],[211.2,49.4],[206.1,55.4],[201.0,59.2],[195.9,63.0],[190.7,66.0],[185.6,69.1],[180.5,71.4],[175.3,73.7],[170.2,76.0],[165.0,78.3],[159.9,80.6],[154.7,82.9],[149.6,85.3],[144.0,62.4],[138.8,63.2],[133.7,64.1],[128.5,65.6],[123.4,66.5],[118.2,68.0],[113.0,69.6],[107.9,71.2],[102.7,72.7],[97.6,75.1],[92.4,76.6],[87.3,78.9],[82.1,81.2],[77.0,84.3],[71.9,87.3],[66.8,90.4],[61.6,92.7],[56.5,96.5],[51.4,99.6],[46.2,102.6],[41.5,129.3],[36.4,130.9],[31.2,132.5],[26.1,134.8],[19.7,68.3],[15.8,137.9],[9.6,83.3],[5.4,140.3],[0.3,141.2],[-4.9,142.0],[-10.1,142.1],[-15.3,141.4],[-23.3,135.4],[-41.3,127.4],[-415.3,127.4]],"clip":false},"back":{"x":72.41,"y":-6.68,"w":253.93,"h":150.29,"cut":[[-321.7,-400],[721.2,-400],[721.2,78.5],[347.2,78.5],[329.2,86.5],[321.2,92.5],[315.2,104.4],[309.3,111.0],[303.4,116.2],[297.5,120.7],[291.5,123.6],[285.6,126.6],[279.7,128.8],[273.8,131.0],[267.9,132.5],[261.9,134.7],[256.0,135.5],[250.1,136.9],[244.2,137.7],[238.2,138.4],[232.3,139.2],[226.4,139.9],[220.5,140.6],[214.6,140.6],[208.6,141.4],[202.7,141.4],[196.8,140.6],[190.9,141.4],[184.9,140.6],[179.0,140.6],[173.1,139.9],[167.2,139.2],[161.2,139.2],[155.3,137.7],[149.4,137.7],[143.5,136.2],[137.6,134.7],[131.6,133.2],[125.7,131.0],[119.8,128.8],[113.9,126.6],[107.9,123.6],[102.0,120.7],[96.1,117.0],[90.2,112.5],[84.3,105.9],[78.3,97.0],[70.3,91.0],[52.3,83.0],[-321.7,83.0]],"clip":false}}},
"baseball-cap":{"cat":"hats-adult","doll":"adult","kind":"hat","files":{"front":[118,84],"left":[187,99],"right":[191,100],"back":[121,96]},"fit":{"front":{"x":145.28,"y":-3.33,"w":117.85,"h":84.48,"rot":2,"cut":[[-253.0,-400],[657.5,-400],[657.5,64.8],[283.5,64.8],[265.5,72.8],[257.5,78.8],[254.6,80.1],[251.8,80.0],[249.0,79.2],[246.2,77.7],[243.4,75.4],[240.6,73.9],[237.9,71.7],[235.1,70.2],[232.3,68.0],[229.5,66.4],[226.7,64.9],[223.9,64.1],[221.1,63.3],[218.3,61.8],[215.5,61.7],[212.7,60.9],[209.9,60.1],[207.0,60.0],[204.2,59.9],[201.3,59.8],[198.5,59.7],[195.7,59.6],[192.8,60.2],[189.9,60.8],[187.1,61.4],[184.2,62.0],[181.3,63.3],[178.5,63.9],[175.6,66.0],[172.7,67.3],[169.8,68.6],[166.9,70.6],[164.0,72.7],[161.1,74.0],[158.2,76.0],[155.3,76.6],[152.5,76.5],[149.7,75.0],[147.0,70.7],[139.0,64.7],[121.0,56.7],[-253.0,56.7]],"clip":false},"left":{"x":-18.99,"y":-10.38,"w":187.3,"h":99.2,"rot":1,"cut":[[-414.9,-400],[562.8,-400],[562.8,46.7],[188.8,46.7],[170.8,54.7],[162.8,60.7],[157.9,87.3],[153.4,86.5],[149.0,84.9],[144.6,82.6],[140.2,81.8],[135.8,80.3],[131.4,78.7],[126.9,77.2],[122.5,75.6],[118.1,74.0],[113.7,73.2],[109.3,71.7],[104.8,70.1],[100.4,69.3],[96.0,67.7],[91.6,66.2],[87.2,64.6],[82.8,63.1],[78.3,61.5],[73.9,63.6],[69.4,64.3],[64.9,65.7],[60.5,67.1],[56.0,67.8],[51.6,69.2],[47.1,69.8],[42.6,71.2],[38.2,72.6],[33.7,74.0],[29.2,74.7],[25.4,41.3],[20.3,76.0],[15.9,76.0],[11.5,75.1],[7.0,74.3],[2.6,73.5],[-1.8,71.2],[-6.2,68.2],[-10.6,64.4],[-14.9,59.1],[-22.9,53.1],[-40.9,45.1],[-414.9,45.1]],"clip":false},"right":{"x":15.1,"y":-12.83,"w":190.88,"h":99.95,"rot":1,"cut":[[-380.7,-400],[599.5,-400],[599.5,48.4],[225.5,48.4],[207.5,56.4],[199.5,62.4],[195.0,66.8],[190.4,70.5],[185.8,72.7],[181.3,74.8],[176.8,76.3],[172.2,76.2],[167.7,76.1],[163.2,76.0],[158.7,75.2],[154.2,74.4],[149.7,73.5],[145.3,71.9],[140.8,71.1],[136.3,69.5],[131.8,68.0],[127.3,67.1],[122.8,65.5],[118.3,64.0],[113.8,63.1],[109.4,61.6],[104.9,60.7],[100.3,62.1],[95.8,63.6],[91.3,64.2],[86.7,65.7],[82.2,67.1],[77.7,68.5],[73.2,69.2],[68.6,70.6],[64.1,72.0],[59.6,72.7],[55.0,74.1],[50.5,75.6],[46.0,77.0],[41.4,78.4],[36.9,79.1],[32.4,81.3],[27.8,82.7],[23.3,81.1],[19.3,54.7],[11.3,48.7],[-6.699999999999999,40.7],[-380.7,40.7]],"clip":false},"back":{"x":137.68,"y":-12.43,"w":120.67,"h":96.24,"cut":[[-259.4,-400],[653.2,-400],[653.2,57.2],[279.2,57.2],[261.2,65.2],[253.2,71.2],[250.2,74.2],[247.2,75.7],[244.3,76.4],[241.3,77.1],[238.4,77.9],[235.4,78.6],[232.4,78.6],[229.5,79.4],[226.5,79.4],[223.6,78.6],[220.6,55.7],[217.6,51.2],[214.7,48.3],[211.7,46.8],[208.7,45.3],[205.8,44.6],[202.8,43.8],[199.9,43.8],[196.9,43.8],[193.9,43.8],[191.0,43.8],[188.0,44.6],[185.1,45.3],[182.1,46.8],[179.1,49.0],[176.2,52.0],[173.2,57.9],[170.3,78.6],[167.3,79.4],[164.3,79.4],[161.4,78.6],[158.4,77.9],[155.4,77.9],[152.5,77.1],[149.5,76.4],[146.6,74.9],[143.6,73.4],[140.6,69.7],[132.6,63.7],[114.6,55.7],[-259.4,55.7]],"clip":false}}},
"tiara":{"cat":"hats-adult","doll":"adult","kind":"hat","files":{"front":[112,101],"left":[107,119],"back":[112,100],"right":[107,119]},"fit":{"front":{"x":144.0,"y":-42,"w":112,"h":100.71},"left":{"x":32.63,"y":-37.92,"w":107.27,"h":118.94,"rot":15.51},"right":{"x":41.1,"y":-37.92,"w":107.27,"h":118.94,"rot":-15.51},"back":{"x":143.0,"y":-30,"w":112,"h":100.31}}},
"bow-headband":{"cat":"hats-adult","doll":"adult","kind":"hat","files":{"front":[128,122],"left":[76,132],"back":[128,122],"right":[76,132]},"fit":{"front":{"x":137.0,"y":-26,"w":128,"h":122.09,"clip":false},"left":{"x":31.1,"y":-21.8,"w":75.9,"h":131.82,"rot":-11.57,"clip":false},"right":{"x":74.0,"y":-21.8,"w":75.9,"h":131.82,"rot":11.57,"clip":false},"back":{"x":135.0,"y":-24,"w":128,"h":122.33,"clip":false}}},
"sun-bonnet":{"cat":"hats-little","doll":"little","kind":"hat","files":{"front":[249,341],"left":[251,358],"right":[251,360],"back":[261,261]},"fit":{"front":{"x":80.78,"y":-48.4,"w":249.02,"h":341.16,"rot":-2,"cut":[[-312.7,-400],[723.7,-400],[723.7,110.3],[349.7,110.3],[331.7,118.3],[323.7,124.3],[317.8,134.4],[310.0,87.4],[306.6,168.5],[300.5,172.4],[294.3,175.1],[288.2,177.8],[278.4,76.0],[271.8,63.8],[265.3,57.8],[258.9,50.5],[252.3,42.0],[246.0,39.8],[239.8,41.2],[233.6,40.2],[227.3,39.2],[220.9,34.4],[214.6,30.9],[208.3,31.1],[202.1,31.3],[195.9,31.6],[189.7,33.0],[183.6,37.0],[177.5,40.9],[171.4,42.4],[165.1,42.6],[158.9,42.8],[152.8,46.8],[146.9,55.7],[140.9,62.1],[134.9,69.8],[129.1,81.2],[126.4,182.2],[120.1,181.2],[113.8,177.7],[107.4,174.2],[98.3,92.3],[93.8,141.0],[87.3,131.3],[79.3,125.30000000000001],[61.3,117.30000000000001],[-312.7,117.30000000000001]],"clip":false},"left":{"x":-25.39,"y":-62.64,"w":251.33,"h":357.91,"rot":1,"cut":[[-418.5,-400],[616.8,-400],[616.8,96.5],[242.8,96.5],[224.8,104.5],[216.8,110.5],[211.3,126.1],[205.9,135.3],[200.5,143.1],[195.1,148.2],[189.8,152.1],[183.8,194.1],[178.6,192.7],[173.4,188.7],[168.1,187.2],[162.9,187.2],[157.6,188.4],[152.3,188.3],[147.1,184.3],[142.0,176.3],[136.8,173.5],[131.5,172.1],[126.3,170.7],[121.1,169.3],[115.8,169.2],[110.5,170.5],[105.1,178.3],[100.2,161.1],[95.0,154.4],[90.1,131.9],[85.0,123.9],[79.8,121.2],[74.6,118.5],[69.3,117.1],[64.1,115.7],[58.9,109.0],[54.0,91.8],[49.1,70.7],[43.9,66.6],[38.7,63.9],[33.5,59.9],[28.2,59.8],[23.0,58.4],[17.8,55.7],[12.1,76.6],[6.9,75.2],[1.7,71.2],[-3.4,64.5],[-8.3,40.7],[-13.5,35.4],[-18.5,22.1],[-26.5,16.1],[-44.5,8.100000000000001],[-418.5,8.100000000000001]],"clip":false},"right":{"x":-17.39,"y":-63.93,"w":251.26,"h":359.7,"rot":-1,"cut":[[-412.5,-400],[624.5,-400],[624.5,16.6],[250.5,16.6],[232.5,24.6],[224.5,30.6],[219.3,37.3],[214.3,53.2],[209.2,66.5],[204.0,73.2],[198.8,77.3],[193.4,69.5],[187.9,57.7],[182.6,59.1],[177.3,59.2],[172.1,60.6],[166.8,63.3],[161.6,67.4],[156.5,76.7],[151.6,100.6],[146.5,111.3],[141.3,115.3],[136.1,118.1],[130.8,119.5],[125.5,122.2],[120.3,126.3],[115.4,144.9],[110.3,155.6],[105.5,183.4],[100.0,175.6],[94.6,167.7],[89.3,169.2],[84.1,170.6],[78.8,172.0],[73.5,172.1],[68.3,174.8],[63.0,177.6],[57.9,184.3],[52.6,188.3],[47.3,188.4],[42.0,187.2],[36.7,185.9],[31.5,191.3],[26.3,194.1],[21.0,194.2],[14.9,150.6],[9.6,146.7],[4.2,140.2],[-1.3,131.1],[-6.8,119.3],[-12.5,96.9],[-20.5,90.9],[-38.5,82.9],[-412.5,82.9]],"clip":false},"back":{"x":70.55,"y":-59.51,"w":260.54,"h":260.54,"cut":[[-324.2,-400],[723.2,-400],[723.2,117.30000000000001],[349.2,117.30000000000001],[331.2,125.30000000000001],[323.2,131.3],[317.9,74.7],[312.7,91.8],[307.4,170.8],[302.1,174.7],[296.9,178.7],[291.6,181.3],[286.4,181.3],[281.1,183.9],[275.8,187.9],[270.6,189.2],[265.3,190.5],[260.0,190.5],[254.8,190.5],[249.5,189.2],[244.2,189.2],[239.0,189.2],[233.7,191.8],[228.5,193.1],[223.2,194.5],[217.9,194.5],[212.7,193.1],[207.4,193.1],[202.1,191.8],[196.9,191.8],[191.6,193.1],[186.3,194.5],[181.1,194.5],[175.8,195.8],[170.6,194.5],[165.3,191.8],[160.0,190.5],[154.8,189.2],[149.5,189.2],[144.2,189.2],[139.0,190.5],[133.7,190.5],[128.4,189.2],[123.2,186.6],[117.9,183.9],[112.7,181.3],[107.4,180.0],[102.1,177.3],[96.9,173.4],[91.6,148.4],[86.3,82.6],[81.1,135.2],[75.8,123.4],[67.8,117.4],[49.8,109.4],[-324.2,109.4]],"clip":false}}},
"bear-beanie":{"cat":"hats-little","doll":"little","kind":"hat","files":{"front":[226,194],"left":[224,226],"right":[222,223],"back":[239,223]},"fit":{"front":{"x":91.65,"y":-32.89,"w":226.37,"h":193.68,"rot":-2,"cut":[[-304.9,-400],[706.5,-400],[706.5,7.399999999999999],[332.5,7.399999999999999],[314.5,15.399999999999999],[306.5,21.4],[301.7,27.8],[296.8,31.8],[291.9,35.7],[290.8,146.5],[284.8,119.0],[279.4,109.2],[274.1,101.8],[268.9,96.9],[263.7,90.8],[258.5,88.5],[253.4,84.9],[248.3,82.6],[243.2,80.2],[238.1,79.1],[233.0,76.8],[227.9,77.0],[222.9,75.9],[217.8,74.8],[212.8,75.0],[207.7,75.2],[202.7,75.3],[197.7,75.5],[192.7,75.7],[187.7,77.1],[182.7,78.6],[177.7,80.0],[172.7,81.4],[167.7,82.9],[162.8,85.6],[157.9,88.2],[152.9,90.9],[148.0,94.9],[143.2,100.1],[138.3,105.3],[133.6,113.0],[128.8,122.0],[125.0,154.8],[116.0,41.9],[110.9,39.5],[105.7,37.2],[100.5,29.8],[95.1,20.0],[87.1,14.0],[69.1,6.0],[-304.9,6.0]],"clip":false},"left":{"x":-3.44,"y":-50.25,"w":223.61,"h":226.3,"rot":1,"cut":[[-398.0,-400],[611.4,-400],[611.4,87.1],[237.4,87.1],[219.4,95.1],[211.4,101.1],[205.7,118.5],[199.8,149.4],[194.3,158.7],[188.7,168.0],[183.3,170.6],[177.9,171.9],[172.5,170.5],[167.2,166.3],[161.8,163.5],[156.5,159.4],[151.2,155.3],[145.9,152.5],[140.6,148.3],[135.2,145.5],[129.9,141.4],[124.6,137.3],[119.3,133.1],[113.9,130.4],[108.6,126.2],[103.3,123.4],[97.9,119.3],[92.6,115.2],[87.3,112.4],[82.0,108.2],[76.7,104.1],[71.3,101.3],[66.0,97.2],[60.7,93.1],[55.3,90.3],[50.0,87.5],[44.7,83.3],[39.3,80.6],[34.0,77.8],[28.7,75.0],[23.3,70.8],[18.0,68.1],[12.6,70.7],[7.2,69.2],[2.0,61.0],[-6.0,55.0],[-24.0,47.0],[-398.0,47.0]],"clip":false},"right":{"x":-9.36,"y":-46.86,"w":221.6,"h":222.93,"rot":-1,"cut":[[-403.6,-400],[603.0,-400],[603.0,52.8],[229.0,52.8],[211.0,60.8],[203.0,66.8],[197.8,73.5],[192.4,68.3],[187.2,72.4],[181.9,73.8],[176.6,76.6],[171.4,79.3],[166.1,83.4],[160.9,86.1],[155.6,90.2],[150.4,92.9],[145.1,95.7],[139.9,99.8],[134.6,103.8],[129.4,106.6],[124.1,110.7],[118.9,114.7],[113.6,117.5],[108.4,121.6],[103.2,125.6],[97.9,129.7],[92.7,132.4],[87.4,135.2],[82.2,139.3],[76.9,143.3],[71.7,146.1],[66.4,150.2],[61.2,154.2],[55.9,157.0],[50.7,161.0],[45.5,165.1],[40.2,167.9],[34.9,170.6],[29.6,170.7],[24.3,169.5],[18.9,164.3],[13.4,155.1],[8.0,145.9],[2.1,112.8],[-3.6,90.3],[-11.6,84.3],[-29.6,76.3],[-403.6,76.3]],"clip":false},"back":{"x":84.33,"y":-40.63,"w":238.85,"h":222.93,"cut":[[-310.4,-400],[712.6,-400],[712.6,6.399999999999999],[338.6,6.399999999999999],[320.6,14.399999999999999],[312.6,20.4],[307.3,27.0],[301.9,32.4],[296.6,35.0],[291.3,153.1],[286.0,158.4],[280.7,161.1],[275.4,163.7],[270.1,166.4],[264.8,169.0],[259.5,170.4],[254.2,171.7],[248.9,173.0],[243.6,174.3],[238.3,175.7],[232.9,175.7],[227.6,177.0],[222.3,177.0],[217.0,177.0],[211.7,177.0],[206.4,177.0],[201.1,177.0],[195.8,177.0],[190.5,177.0],[185.2,177.0],[179.9,175.7],[174.6,175.7],[169.3,174.3],[163.9,174.3],[158.6,173.0],[153.3,173.0],[148.0,171.7],[142.7,170.4],[137.4,166.4],[132.1,165.0],[126.8,163.7],[121.5,161.1],[116.2,155.8],[110.9,35.0],[105.6,33.7],[100.3,29.7],[94.9,23.1],[89.6,11.1],[81.6,5.1],[63.599999999999994,-2.9000000000000004],[-310.4,-2.9000000000000004]],"clip":false}}},
"party-crown":{"cat":"hats-little","doll":"little","kind":"hat","files":{"front":[211,146],"left":[231,171],"right":[229,171],"back":[218,167]},"fit":{"front":{"x":101.19,"y":-43.16,"w":211.37,"h":146.03,"rot":-1,"clip":false},"left":{"x":10.17,"y":-46.99,"w":231.26,"h":171.45,"rot":1,"clip":false},"right":{"x":-30.58,"y":-45.59,"w":228.96,"h":171.06,"rot":-1,"clip":false},"back":{"x":93.26,"y":-46.09,"w":218.43,"h":167.11,"clip":false}}},
"heart-sunglasses":{"cat":"glasses-adult","doll":"adult","kind":"glasses","files":{"front":[112,46],"left":[94,47],"right":[94,47]},"fit":{"front":{"x":154.5,"y":62.7,"w":112.0,"h":46.31},"left":{"x":31.66,"y":60.82,"w":93.74,"h":46.87,"rot":-1.2,"lens":[[31.2,61.8],[50.0,61.4],[51.0,108.3],[32.2,108.7]]},"right":{"x":55.6,"y":60.82,"w":93.74,"h":46.87,"rot":1.2,"lens":[[148.8,108.7],[130.0,108.3],[131.0,61.4],[149.8,61.8]]}}},
"round-tinted-glasses":{"cat":"glasses-adult","doll":"adult","kind":"glasses","files":{"front":[110,46],"left":[91,47],"right":[91,47]},"fit":{"front":{"x":155.5,"y":60.81,"w":110.0,"h":46.38},"left":{"x":32.51,"y":59.2,"w":91.48,"h":46.57,"rot":-0.62,"lens":[[32.3,59.7],[49.9,59.5],[50.4,106.1],[32.8,106.3]]},"right":{"x":57.01,"y":59.2,"w":91.48,"h":46.57,"rot":0.62,"lens":[[148.2,106.3],[130.6,106.1],[131.1,59.5],[148.7,59.7]]}}},
"cat-eye-glasses":{"cat":"glasses-adult","doll":"adult","kind":"glasses","files":{"front":[114,42],"left":[90,42],"right":[90,42]},"fit":{"front":{"x":153.5,"y":63.0,"w":114.0,"h":41.99},"left":{"x":31.29,"y":64.69,"w":90.06,"h":41.62,"rot":1.65,"lens":[[31.9,63.4],[50.3,63.9],[49.1,105.5],[30.7,105.0]]},"right":{"x":59.65,"y":64.69,"w":90.06,"h":41.62,"rot":-1.65,"lens":[[150.3,105.0],[131.9,105.5],[130.7,63.9],[149.1,63.4]]}}},
"star-sunglasses":{"cat":"glasses-little","doll":"little","kind":"glasses","files":{"front":[150,72],"left":[128,71],"right":[128,71]},"fit":{"front":{"x":132.0,"y":86.6,"w":150.0,"h":71.67},"left":{"x":7.71,"y":83.89,"w":128.5,"h":71.42,"rot":0.73,"lens":[[8.2,83.1],[34.8,83.4],[33.9,154.8],[7.3,154.5]]},"right":{"x":70.79,"y":83.89,"w":128.5,"h":71.42,"rot":-0.73,"lens":[[199.7,154.5],[173.1,154.8],[172.2,83.4],[198.8,83.1]]}}},
"round-play-glasses":{"cat":"glasses-little","doll":"little","kind":"glasses","files":{"front":[146,62],"left":[126,62],"right":[126,62]},"fit":{"front":{"x":134.0,"y":89.93,"w":146.0,"h":62.15},"left":{"x":9.14,"y":86.58,"w":126.02,"h":61.66,"rot":-0.36,"lens":[[8.9,87.0],[33.6,86.8],[34.0,148.5],[9.3,148.6]]},"right":{"x":71.84,"y":86.58,"w":126.02,"h":61.66,"rot":0.36,"lens":[[197.7,148.6],[173.0,148.5],[173.4,86.8],[198.1,87.0]]}}},
"beaded-tote":{"cat":"bags-adult","doll":"adult","kind":"held","files":{"front":[58,178],"left":[135,178],"back":[58,178],"right":[135,178]},"fit":{"front":{"x":5.1,"y":516.67,"w":57.87,"h":178.0,"hand":0,"grip":[[16,506],[50,500],[52,552],[16,552]]},"left":{"x":4.52,"y":516.67,"w":134.87,"h":178.0,"hand":0,"grip":[[46,500],[102,500],[102,548],[46,548]]},"right":{"x":41.61,"y":516.67,"w":134.87,"h":178.0,"hand":0,"grip":[[135,548],[79,548],[79,500],[135,500]]},"back":{"x":335.31,"y":516.67,"w":57.5,"h":178.0,"hand":0,"grip":[[346,500],[382,506],[398,552],[346,552]]}}},
"heart-purse":{"cat":"bags-adult","doll":"adult","kind":"held","files":{"front":[75,168],"left":[100,168],"back":[75,168],"right":[100,168]},"fit":{"front":{"x":-4.33,"y":517.13,"w":75.11,"h":168.0,"hand":0,"grip":[[16,506],[50,500],[52,552],[16,552]]},"left":{"x":22.07,"y":517.14,"w":100.21,"h":168.0,"hand":0,"grip":[[46,500],[102,500],[102,548],[46,548]]},"right":{"x":58.72,"y":517.14,"w":100.21,"h":168.0,"hand":0,"grip":[[135,548],[79,548],[79,500],[135,500]]},"back":{"x":327.26,"y":516.8,"w":75.29,"h":168.0,"hand":0,"grip":[[346,500],[382,506],[398,552],[346,552]]}}},
"beach-tote":{"cat":"bags-adult","doll":"adult","kind":"held","files":{"front":[89,212],"left":[169,212],"back":[89,212],"right":[169,212]},"fit":{"front":{"x":-11.53,"y":514.91,"w":88.89,"h":212.0,"hand":0,"grip":[[16,506],[50,500],[52,552],[16,552]]},"left":{"x":-14.28,"y":515.33,"w":169.35,"h":212.0,"hand":0,"grip":[[46,500],[102,500],[102,548],[46,548]]},"right":{"x":25.93,"y":515.33,"w":169.35,"h":212.0,"hand":0,"grip":[[135,548],[79,548],[79,500],[135,500]]},"back":{"x":320.89,"y":515.33,"w":88.72,"h":212.0,"hand":0,"grip":[[346,500],[382,506],[398,552],[346,552]]}}},
"mini-backpack":{"cat":"bags-adult","doll":"adult","kind":"pack","files":{"front":[134,144],"left":[166,199],"back":[168,200],"right":[166,199]},"fit":{"front":{"x":133.0,"y":170,"w":134,"h":144.35,"layer":"pack"},"left":{"x":29.0,"y":166,"w":166,"h":199.07,"layer":"pack"},"right":{"x":-14.0,"y":166,"w":166,"h":199.07,"layer":"pack"},"back":{"x":115.0,"y":166,"w":168,"h":200.03,"layer":"pack"}}},
"plush-bunny":{"cat":"toys-little","doll":"little","kind":"held","files":{"front":[160,196],"left":[160,196],"back":[159,196],"right":[160,196]},"fit":{"front":{"x":11.51,"y":494.04,"w":159.66,"h":196.0,"rot":6,"hand":0,"grip":[[10,512],[58,508],[58,562],[10,562]]},"left":{"x":-42.35,"y":489.89,"w":159.66,"h":196.0,"rot":4,"hand":0,"grip":[[70,508],[134,508],[134,562],[70,562]]},"right":{"x":89.69,"y":489.89,"w":159.66,"h":196.0,"rot":-4,"hand":0,"grip":[[137,562],[73,562],[73,508],[137,508]]},"back":{"x":232.08,"y":493.49,"w":159.22,"h":196.0,"rot":-6,"hand":0,"grip":[[344,508],[392,512],[396,562],[344,562]]}}},
"teddy-bear":{"cat":"toys-little","doll":"little","kind":"held","files":{"front":[149,196],"left":[149,196],"back":[149,196],"right":[149,196]},"fit":{"front":{"x":8.64,"y":485.22,"w":148.88,"h":196.0,"rot":6,"hand":0,"grip":[[10,512],[58,508],[58,562],[10,562]]},"left":{"x":-27.31,"y":482.64,"w":148.88,"h":196.0,"rot":4,"hand":0,"grip":[[70,508],[134,508],[134,562],[70,562]]},"right":{"x":85.43,"y":482.64,"w":148.88,"h":196.0,"rot":-4,"hand":0,"grip":[[137,562],[73,562],[73,508],[137,508]]},"back":{"x":244.73,"y":485.0,"w":149.09,"h":196.0,"rot":-6,"hand":0,"grip":[[344,508],[392,512],[396,562],[344,562]]}}},
"kitten-plush":{"cat":"toys-little","doll":"little","kind":"held","files":{"front":[147,196],"left":[147,196],"back":[147,196],"right":[147,196]},"fit":{"front":{"x":8.84,"y":482.93,"w":146.69,"h":196.0,"rot":6,"hand":0,"grip":[[10,512],[58,508],[58,562],[10,562]]},"left":{"x":-24.94,"y":480.55,"w":146.69,"h":196.0,"rot":4,"hand":0,"grip":[[70,508],[134,508],[134,562],[70,562]]},"right":{"x":85.25,"y":480.55,"w":146.69,"h":196.0,"rot":-4,"hand":0,"grip":[[137,562],[73,562],[73,508],[137,508]]},"back":{"x":246.76,"y":482.99,"w":146.79,"h":196.0,"rot":-6,"hand":0,"grip":[[344,508],[392,512],[396,562],[344,562]]}}},
"sand-bucket":{"cat":"toys-little","doll":"little","kind":"held","files":{"front":[114,150],"left":[101,150],"back":[114,150],"right":[101,150]},"fit":{"front":{"x":-18.89,"y":525.59,"w":113.58,"h":150.0,"hand":0,"grip":[[10,512],[58,508],[58,562],[10,562]]},"left":{"x":22.09,"y":531.87,"w":101.17,"h":150.0,"hand":0,"grip":[[70,508],[134,508],[134,562],[70,562]]},"right":{"x":83.74,"y":531.87,"w":101.17,"h":150.0,"hand":0,"grip":[[137,562],[73,562],[73,508],[137,508]]},"back":{"x":307.39,"y":525.88,"w":113.58,"h":150.0,"hand":0,"grip":[[344,508],[392,512],[396,562],[344,562]]}}},
};
/* @end acc */
const ACC_INFO={
  'bucket-hat':{name:'Butter Bucket Hat'},
  'sun-hat':{name:'Straw Sun Hat'},
  'baseball-cap':{name:'Coral Ball Cap'},
  'tiara':{name:'Pink Princess Tiara'},
  'bow-headband':{name:'Big Bow Headband'},
  'sun-bonnet':{name:'Lilac Ruffle Bonnet'},
  'bear-beanie':{name:'Bear-Ear Beanie'},
  'party-crown':{name:'Little Gold Crown'},
  'heart-sunglasses':{name:'Heartbreaker Shades'},
  'round-tinted-glasses':{name:'Peach Sunset Rounds'},
  'cat-eye-glasses':{name:'Cherry Cat-Eye Glasses'},
  'star-sunglasses':{name:'Superstar Shades'},
  'round-play-glasses':{name:'Bubble Play Glasses'},
  'beaded-tote':{name:'Bead Bag'},
  'heart-purse':{name:'Fluffy Heart Purse'},
  'beach-tote':{name:'Striped Beach Tote'},
  'mini-backpack':{name:'Coral Mini Backpack'},
  'plush-bunny':{name:'Cuddle Bunny'},
  'teddy-bear':{name:'Honey Teddy'},
  'kitten-plush':{name:'Snuggle Kitten'},
  'sand-bucket':{name:'Sunny Sand Pail'}
};
const ACC_CATEGORY={hats:'hat',glasses:'glasses',bags:'bag',toys:'toy'};
for(const [id,a] of Object.entries(ACC)){
  if(!ACC_INFO[id])continue; // only items with a name ship
  const art=Object.fromEntries(Object.keys(a.files).map(view=>[view,{main:'assets/acc/'+id+'-'+view+'.webp'}]));
  items.push({id,name:ACC_INFO[id].name,category:ACC_CATEGORY[a.cat.split('-')[0]],kind:a.kind,dolls:[a.doll],art,thumb:'assets/acc/thumbs/'+id+'.webp',
    tints:[original],fit:{[a.doll]:a.fit}});
}
const byId={};
/* Outfit themes: the studio's rack filters (makeover.js) and nothing else; i18n keys rack.<theme>. */
const THEMES=['beach','sporty','party','cozy','everyday'];
const THEME_OF={'hibiscus-flares':'everyday','lilac-satin-bow-dress':'party','denim-jacket-skirt':'everyday','green-hibiscus-sundress':'beach',
  'black-flares-set':'party','pink-velour-cargo':'cozy','yellow-dot-dress':'everyday','lilac-cord-pinafore':'everyday',
  'pink-gingham-bow-dress':'everyday','denim-overalls':'everyday','mint-cardigan-dress':'everyday','star-pajamas':'cozy',
  'sarong-swimsuit':'beach','tankini-board-shorts':'beach','crochet-cover-up':'beach','aqua-velour-tracksuit':'sporty',
  'tennis-dress':'sporty','baby-tee-cargo':'everyday','sequin-halter-dress':'party','butterfly-satin-skirt':'party',
  'puffer-vest-slip-dress':'cozy','plaid-knit-vest-set':'everyday','hoodie-dress-leg-warmers':'cozy','denim-overall-dress':'everyday',
  'ruffle-swimsuit':'beach','rash-guard-set':'beach','beach-poncho':'beach','rainbow-tutu-tee':'party','dino-romper':'everyday',
  'raincoat-set':'everyday','tulle-party-dress':'party','bear-onesie':'cozy','ballet-wrap-set':'sporty'};
for(const it of items){it.name=it.name||names[it.id]||'';it.price=0;it.tints=it.tints||[original];
  if(it.category==='outfit'){it.theme=THEME_OF[it.id]||'everyday';it.art={};it.thumb='assets/worn/thumbs/'+it.dolls[0]+'-'+it.id+'.webp'} // worn.js: dressed-doll art, art/build_worn.py card pictures
  byId[it.id]=it;}
const makeup={
  lips:[{id:'none',name:'Natural',dolls:['adult','little']},
    {id:'rose-nude',name:'Rose Nude',color:'#c9787a',strength:.55,dolls:['adult']},
    {id:'bubblegum',name:'Bubblegum Gloss',color:'#f56aa6',strength:.5,contrast:1.25,gloss:170,dolls:['adult']},
    {id:'cherry',name:'Cherry Red',color:'#cf2340',strength:.68,contrast:1.2,dolls:['adult']},
    {id:'berry',name:'Berry Crush',color:'#a03566',strength:.62,contrast:1.2,dolls:['adult']},
    {id:'peach-gloss',name:'Peach Gloss',color:'#f59a7c',strength:.55,gloss:165,dolls:['adult']},
    {id:'strawberry-tint',name:'Strawberry Tint',color:'#f0697e',strength:.32,gloss:185,dolls:['little']},
    {id:'cherry-gloss',name:'Cherry Gloss',color:'#e9415f',strength:.28,gloss:180,dolls:['little']}],
  blush:[{id:'none',name:'No blush',dolls:['adult','little']},
    {id:'peach',name:'Peach',color:'#ffa98a',strength:.32,dolls:['adult','little']},
    {id:'rose',name:'Rose',color:'#f58aa6',strength:.36,dolls:['adult','little']},
    {id:'berry',name:'Berry',color:'#d45d8d',strength:.3,dolls:['adult']}],
  shadow:[{id:'none',name:'No shadow',dolls:['adult','little']},
    {id:'pink',name:'Pink Frost',color:'#f19ac8',strength:.55,shimmer:'#ffd9ef',dolls:['adult']},
    {id:'lilac',name:'Lilac Dream',color:'#b58ae6',strength:.6,shimmer:'#eedcff',dolls:['adult']},
    {id:'gold',name:'Gold Shimmer',color:'#e8b860',strength:.5,shimmer:'#fff0b8',dolls:['adult']},
    {id:'aqua',name:'Aqua Splash',color:'#5ec9d6',strength:.5,shimmer:'#d9fbff',dolls:['adult']},
    {id:'bronze',name:'Bronze',color:'#9c5a3c',strength:.55,dolls:['adult']}],
  gem:[{id:'none',name:'Bare cheeks',dolls:['adult','little']},
    {id:'heart',name:'Rose heart',dolls:['adult','little']},
    {id:'star-freckles',name:'Star freckles',dolls:['adult','little']},
    {id:'glitter',name:'Glitter glow',dolls:['adult','little']},
    {id:'crystals',name:'Crystal tears',dolls:['adult','little']},
    {id:'butterfly',name:'Butterfly gem',dolls:['adult','little']}],
  nails:[{id:'none',name:'Bare nails',dolls:['adult','little']},
    {id:'bubblegum',name:'Bubblegum',color:'#ff5fa8',dolls:['adult']},
    {id:'cherry',name:'Cherry',color:'#d61f3c',dolls:['adult']},
    {id:'lilac',name:'Lilac',color:'#b48be8',dolls:['adult']},
    {id:'coral',name:'Coral',color:'#ff7a5c',dolls:['adult']},
    {id:'pearl',name:'Pearl White',color:'#fbeef0',dolls:['adult']}]
};
const hairColors=[
  /* espresso = the plum brown the first hair sprites were painted in (measured from them), so every
     style, whatever brown it was painted in, shows the same default colour */
  {id:'espresso',name:'Espresso',swatch:'#3b2524',stops:[[0,'#100807'],[.04,'#160c0b'],[.1,'#1e1312'],[.18,'#2a1b1c'],[.28,'#382728'],[.4,'#493538'],[.55,'#5d474a'],[.75,'#795e5f'],[1,'#9c7d7c']]},
  {id:'jet',name:'Jet Black',swatch:'#1d1a22',stops:[[0,'#050407'],[.45,'#17141c'],[.8,'#3c3646'],[1,'#8c86a0']]},
  {id:'chestnut',name:'Chestnut',swatch:'#8a4a2c',stops:[[0,'#1f0d08'],[.4,'#5b2a17'],[.75,'#9a5531'],[1,'#e2a676']]},
  {id:'honey',name:'Honey Blonde',swatch:'#d9a45a',gamma:.62,stops:[[0,'#4a2e14'],[.4,'#a8733a'],[.75,'#ddb06a'],[1,'#fff2cc']]},
  {id:'strawberry',name:'Strawberry Blonde',swatch:'#e08a5e',gamma:.75,stops:[[0,'#4f1f12'],[.38,'#a84f30'],[.72,'#e5946a'],[1,'#ffdcc0']]},
  {id:'bubblegum',name:'Bubblegum Pink',swatch:'#f27ab6',gamma:.66,stops:[[0,'#6a1a46'],[.4,'#c9549a'],[.75,'#f792c6'],[1,'#ffe3f2']]},
  {id:'lilac',name:'Lilac',swatch:'#b79ae8',gamma:.66,stops:[[0,'#3e2e66'],[.4,'#8c76c6'],[.75,'#c6b2f0'],[1,'#f6f0ff']]}
];
const defaults={
  adult:{outfit:'hibiscus-flares',outfitTint:'original',shoes:'black-platform-sandals',shoesTint:'original',hair:'long-waves',hairColor:'espresso',earrings:'gold-hoops',earringsTint:'original',necklace:'pearl-starfish-necklace',clip:'hibiscus-clip',lips:'rose-nude',blush:'peach',shadow:'none',gem:'none',nails:'none',frame:0,sticker:0,backdrop:0},
  little:{outfit:'yellow-dot-dress',outfitTint:'original',shoes:'red-mary-janes',shoesTint:'original',hair:'ringlet-pigtails',hairColor:'espresso',earrings:'none',earringsTint:'original',necklace:'none',clip:'red-bow',lips:'none',blush:'rose',shadow:'none',gem:'none',nails:'none',frame:0,sticker:0,backdrop:0}
};
/* accessories: none by default, so every look saved before them (and every postcard) stays as it was */
for(const d of ['adult','little'])Object.assign(defaults[d],{hat:'none',glasses:'none',bag:'none',toy:'none'});
/* Old saves stored integer indexes into three baked pictures per doll. */
const legacy={
  outfit:{adult:[{outfit:'hibiscus-flares',shoes:'black-platform-sandals'},{outfit:'green-hibiscus-sundress',shoes:'lilac-mary-jane-heels'},{outfit:'pink-velour-cargo',outfitTint:'lilac',shoes:'pink-chunky-sneakers'}],
          little:[{outfit:'yellow-dot-dress',shoes:'red-mary-janes'},{outfit:'pink-gingham-bow-dress',shoes:'red-mary-janes'},{outfit:'denim-overalls',shoes:'white-velcro-sneakers'}]},
  clip:{adult:['hibiscus-clip','peach-blossom','satin-bow','gold-star'],little:['red-bow','peach-blossom','satin-bow','gold-star']},
  gem:['none','heart','star-freckles']
};
return {version:2,faceOpen:FACE_OPEN,views:['front','left','right','back'],dolls,items:byId,itemList:items,hairStyles:HAIR_STYLES,makeup,hairColors,defaults,legacy,
  categories:['outfit','shoes','hair','earrings','necklace','clip','hat','glasses','bag','toy'],themes:THEMES,
  optional:['shoes','earrings','necklace','clip','hat','glasses','bag','toy'],accessories:['hat','glasses','bag','toy']};
})();

/* ---------- display names in the current language ----------
   The English names written above are registered as i18n keys and every `name` becomes a getter, so
   all screens (and cached option lists) read the current language: catalog.item.<id>,
   catalog.tint.<slug of the English name> (one id can carry different names, e.g. "Lilac" and
   "Lilac denim"), catalog.hairColor.<id>, catalog.<lips|blush|shadow|gem|nails>.<id>. */
(function localizeCatalog(){
  const done=new WeakSet(),en={};
  const slug=s=>s.toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const named=(obj,key)=>{
    if(done.has(obj))return;done.add(obj);
    en[key]=obj.name;
    Object.defineProperty(obj,'name',{get:()=>t(key),enumerable:true,configurable:true});
  };
  for(const it of CATALOG.itemList){
    named(it,'catalog.item.'+it.id);
    for(const tn of it.tints)if(!done.has(tn))named(tn,'catalog.tint.'+slug(tn.name));
  }
  for(const h of CATALOG.hairColors)named(h,'catalog.hairColor.'+h.id);
  for(const [field,list] of Object.entries(CATALOG.makeup))for(const o of list)named(o,`catalog.${field}.${o.id}`);
  for(const [id,d] of Object.entries(CATALOG.dolls))Object.defineProperty(d,'name',{get:()=>t('doll.'+id),enumerable:true,configurable:true});
  I18N.add('en',en);
})();

/* ---------- catalog helpers ---------- */
function catalogItem(id){return Object.hasOwn(CATALOG.items,id)?CATALOG.items[id]:null}
function itemName(id){return catalogItem(id)?.name||(id==='none'?t('none.item'):'')}
/* Items of a category the doll can wear (and that have art + fit for the view; every outfit is dressed-doll
   art in all four views, worn.js). */
function catalogOptions(category,doll,view='front'){
  return CATALOG.itemList.filter(it=>it.category===category&&it.dolls.includes(doll)&&(it.proc||it.stud||it.category==='clip'||it.category==='outfit'||it.fit?.[doll]?.[view]));
}
function makeupOptions(field,doll){return CATALOG.makeup[field].filter(o=>o.dolls.includes(doll))}
function hairColorOptions(){return CATALOG.hairColors}
function tintOptions(id){return catalogItem(id)?.tints||[]}
function defaultLook(doll){return {...CATALOG.defaults[doll==='little'?'little':'adult']}}
/* Validate any stored look (new string-id shape or the old integer shape) against the catalog.
   Unknown or unwearable values fall back to the doll's default, field by field. */
/* Hooded outfits (Little Me): the hood worn up or down by default; a look's `hood` ('up' | 'down') overrides
   it (the studio's hood switch, worn.js draws it; a hat always puts the hood down). */
const HOOD_DEFAULT={little:{'beach-poncho':'up','raincoat-set':'down','bear-onesie':'down'}};
function hoodDefault(doll,outfit){return HOOD_DEFAULT[doll]?.[outfit]||null}
/* The hood as she wears it: down under a hat, else the look's choice or the outfit's default; null when
   the outfit has no hood. */
function hoodState(look,doll){const d=hoodDefault(doll,look.outfit);if(!d)return null;return look.hat&&look.hat!=='none'?'down':look.hood==='up'||look.hood==='down'?look.hood:d}
function readLook(raw,doll){
  doll=doll==='little'?'little':'adult';
  const v=raw&&typeof raw==='object'?{...raw}:{};
  const def=defaultLook(doll),out={};
  const int=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:0;
  if(typeof v.outfit==='number'){ // legacy save: outfit 0-2, clip 0-3, gem 0-2
    const o=CATALOG.legacy.outfit[doll][int(v.outfit,2)];
    Object.assign(v,{outfitTint:'original',shoesTint:'original'},o,{
      clip:CATALOG.legacy.clip[doll][int(v.clip,3)],gem:CATALOG.legacy.gem[int(v.gem,2)]});
  }
  const wearable=(cat,id)=>{const it=catalogItem(id);return !!it&&it.category===cat&&catalogOptions(cat,doll).includes(it)};
  for(const cat of CATALOG.categories){
    const id=v[cat];
    out[cat]=id==='none'&&CATALOG.optional.includes(cat)?'none':wearable(cat,id)?id:def[cat];
  }
  for(const [field,item] of [['outfitTint','outfit'],['shoesTint','shoes'],['earringsTint','earrings']]){
    const tints=tintOptions(out[item]);out[field]=tints.some(t=>t.id===v[field])?v[field]:'original';
  }
  out.hairColor=CATALOG.hairColors.some(h=>h.id===v.hairColor)?v.hairColor:def.hairColor;
  for(const field of ['lips','blush','shadow','gem','nails'])
    out[field]=makeupOptions(field,doll).some(o=>o.id===v[field])?v[field]:(makeupOptions(field,doll).some(o=>o.id===def[field])?def[field]:'none');
  if(hoodDefault(doll,out.outfit)&&(v.hood==='up'||v.hood==='down'))out.hood=v.hood; // (anything else, or no hood: dropped)
  out.frame=int(v.frame,3);out.sticker=int(v.sticker,3);out.backdrop=int(v.backdrop,7); // the studio or one of the seven walk-in places (quests.js districts)
  return out;
}
