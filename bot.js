// ===== Arvendel bot (disisipkan ke dalam game.js, akun __ACC__) =====
;(()=>{const ACC=__ACC__,KEY='arv_bot_'+ACC,PRICE=50;
const C={fishing:false,city:false,autobuy:true,min:5,qty:30,spot:null,catches:0};
try{Object.assign(C,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(C))}catch(e){}window.__botOn=C.fishing||C.city};
let status='Memuat / belum login',note='';
const S={buying:false,pending:0,wait:0,buyBlock:0,cross:false,zone:-1,key:'',nudge:0,nx:0,ny:0,last:null,still:0,bite:-1,fail:0,dead:0};
const log=t=>{note=new Date().toTimeString().slice(0,5)+' '+t};
const ready=()=>MAIN&&MAIN.started&&MAIN.player&&G&&G.s&&!G.s.$is_empty()&&!MAIN.zone.$is_empty()&&NetLink.ok()&&NetLink.net&&NetLink.net.mode==='join';
const bait=()=>G.$count(G.BAIT);
const silver=()=>G.s.$get('silver',0)|0;
const zid=()=>MAIN.zone.$get('id')|0;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function walk(t,d){const p=MAIN.player,key=Math.round(t.x/20)+','+Math.round(t.y/20)+','+zid();
 if(key!==S.key){S.key=key;MAIN.auto_path=[];MAIN.auto_t=0;MAIN.auto_stuck=0;S.still=0;S.last=null}
 if(!S.last||dist(S.last,p.position)>25){S.last={x:p.position.x,y:p.position.y};S.still=0}else S.still+=d;
 if(S.still>3){S.still=0;S.nudge=.7;const a=Math.random()*Math.PI*2;S.nx=Math.cos(a);S.ny=Math.sin(a);MAIN.nav_id=-1;MAIN.auto_path=[]}
 if(S.nudge>0){S.nudge-=d;p.$step_move(new Vector2(S.nx,S.ny),d);MAIN.$after_move(d);return}
 let ok=false;try{ok=MAIN.$auto_go(new Vector2(t.x,t.y),d)}catch(e){MAIN.nav_id=-1}
 if(!ok){MAIN.auto_path=[];p.$step_move(new Vector2(t.x-p.position.x,t.y-p.position.y),d);MAIN.$after_move(d)}}

// true kalau sudah sampai di zona z, posisi t
function travel(z,t,near,d){const p=MAIN.player,cur=zid();
 if(cur!==S.zone){S.zone=cur;S.cross=false;S.key=''}
 if(cur!==z){const hop=MAIN.$next_hop(cur,z);let ex=null;for(const e of MAIN.exits)if(e.m.get('to')===hop)ex=e;
  if(!ex){status='Jalan ke peta tujuan tidak ditemukan';return false}
  const inn=ex.m.get('pos'),out=ex.m.get('out');
  if(S.cross&&dist(p.position,inn)>450)S.cross=false;
  if(S.cross||dist(p.position,inn)<90){S.cross=true;p.$step_move(new Vector2(out.x-p.position.x,out.y-p.position.y),d);MAIN.$after_move(d)}else walk(inn,d);
  return false}
 if(dist(p.position,t)<=near)return true;
 walk(t,d);return false}

function buy(d){const home=G.$home();status='Ke kota beli umpan';
 let npc=null;if(zid()===home){for(const n of MAIN.npcs){const a=n.m.get('act');if(a==='fish'){npc=n;break}if(a==='market')npc=n}}
 if(zid()!==home){travel(home,{x:2200,y:1810},60,d);return}
 const at=npc?{x:npc.m.get('pos').x,y:npc.m.get('pos').y+34}:{x:2200,y:1810};
 if(!travel(home,at,70,d))return;
 status='Membeli umpan';
 if(S.pending){if(Date.now()-S.pending>8000)S.pending=0;return}
 if((S.wait-=d)>0)return;
 const need=C.qty-bait(),n=Math.min(need>=10?10:1,Math.floor(silver()/PRICE),need);
 if(n<=0){S.buying=false;if(need>0){S.buyBlock=Date.now()+60000;log('Silver kurang untuk umpan')}return}
 S.wait=1.2;S.pending=Date.now();
 if(!NetLink.$op('buy',[G.BAIT,n],r=>{S.pending=0;const e=String(r.$get('e',''));if(e){S.buying=false;S.buyBlock=Date.now()+60000;log('Gagal beli: '+e)}}))S.pending=0}

function fishStep(d){const f=MAIN.fish,st=f.m.get('st');
 if(st==='bite'){if(S.bite<0)S.bite=.3+Math.random()*.6;if((S.bite-=d)<=0){S.bite=-1;MAIN.$fish_press()}status='Ikan menggigit!'}
 else{S.bite=-1;
  if(st==='reel'){MAIN.atk_held=(f.m.get('x')+f.m.get('v')*.3)<.5;status='Menarik ikan '+Math.round(f.m.get('prog')*100)+'%'}
  else{status='Menunggu gigitan';if(st==='wait'&&f.m.get('loot')==null&&f.m.get('t')>20){MAIN.$end_fish('');log('Server tidak membalas, lempar ulang')}}}}

function step(d){
 if(!ready()){status=ACCT.dead?'Sesi berakhir, muat ulang':'Menyambung ke server';return}
 const p=MAIN.player;
 if(p.dead){status='Tumbang';if(C.fishing||C.city){S.dead+=d;if(S.dead>5){S.dead=0;MAIN.hud.$revive(-1);log('Hidup lagi di kota')}}return}
 S.dead=0;
 if(!C.fishing&&!C.city){status='Siap (bot mati)';return}
 if(MAIN.run!=null&&!MAIN.run.$has('temple')){status='Di dalam gua, keluar dulu';return}
 if(MAIN.joy.$length()>.15||!MAIN.goal.$is_empty()){status='Dikendalikan manual';return}
 if(!MAIN.fish.$is_empty()){if(C.city){MAIN.$end_fish('');return}fishStep(d);return}
 if(C.city){status='Jalan ke kota';if(travel(G.$home(),{x:2200,y:1810},80,d)){C.city=false;save();log('Sudah sampai kota')}return}
 const b=bait();
 if(C.autobuy){if(b<=C.min&&silver()>=PRICE&&Date.now()>S.buyBlock)S.buying=true;if(b>=C.qty)S.buying=false;if(S.buying){buy(d);return}}
 else S.buying=false;
 if(b<1){status=silver()<PRICE?'Umpan habis, silver kurang':'Umpan habis';return}
 const s=C.spot;if(!s){status='Belum set titik mancing';return}
 status='Jalan ke titik mancing';
 if(!travel(s.z,s,30,d))return;
 if((S.wait-=d)>0){status='Jeda';return}
 if(p.busy>0)return;
 S.wait=1.5+Math.random()*2;
 MAIN.$start_fish(new Vector2(s.wx,s.wy));
 if(MAIN.fish.$is_empty()){if(++S.fail>=3){S.fail=0;C.fishing=false;save();log('Tidak bisa melempar, set ulang titik')}}else S.fail=0}

function hook(){if(!MAIN||MAIN.__hooked)return;MAIN.__hooked=true;
 const proc=MAIN.$_process.bind(MAIN);
 MAIN.$_process=d=>{try{step(Math.min(d,.05))}catch(e){log('Error: '+e.message)}proc(d)};
 const got=MAIN.$catch_fish.bind(MAIN);
 MAIN.$catch_fish=()=>{C.catches++;save();got()}}

window.__bot={cmd(c,v){
 if(c==='fish'){C.fishing=!C.fishing;C.city=false;S.buying=false;S.buyBlock=0;S.wait=0;if(!C.fishing&&ready()&&!MAIN.fish.$is_empty())MAIN.$end_fish('')}
 else if(c==='city'){C.city=!C.city;if(C.city)C.fishing=false;S.buying=false}
 else if(c==='spot'){if(!ready())return log('Belum masuk game');const w=MAIN.$near_water();
  if(!w)return log('Tidak ada air dekat sini, maju ke tepi sungai');
  if(MAIN.run!=null)return log('Tidak bisa set titik di dalam gua');
  const p=MAIN.player.position;C.spot={z:zid(),x:p.x,y:p.y,wx:w.x,wy:w.y};log('Titik mancing disimpan')}
 else if(c==='autobuy'){C.autobuy=!C.autobuy;S.buying=false}
 else if(c==='min')C.min=Math.max(0,parseInt(v)||0);
 else if(c==='qty')C.qty=Math.max(1,Math.min(200,parseInt(v)||1));
 save()}};
save();
setInterval(()=>{try{
 window.__nodraw=window.AndroidBot?AndroidBot.nodraw():false;
 hook();
 const r={status,note,fishing:C.fishing,city:C.city,autobuy:C.autobuy,min:C.min,qty:C.qty,catches:C.catches,spot:!!C.spot,nick:ACCT.nick||''};
 if(ready()){r.zone=String(MAIN.zone.$get('name'));r.silver=silver();r.bait=bait();let n=0;for(const it of G.s.$get('bag')){const k=G.$kind(it[0]);if(k==='ikan'||k==='ikan_emas')n+=it[1]}r.fish=n}
 else r.status=ACCT.dead?'Sesi berakhir, muat ulang':'Memuat / belum login';
 window.AndroidBot&&AndroidBot.report(JSON.stringify(r))}catch(e){}},700);
})();
