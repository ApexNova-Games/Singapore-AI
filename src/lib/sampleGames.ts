export interface BuiltInGame {
  id: string;
  title: string;
  genre: string;
  controls: string;
  description: string;
  html: string;
}

export const BUILT_IN_GAMES: BuiltInGame[] = [
  {
    id: 'merlion-bay-dash',
    title: 'Merlion Bay Dash',
    genre: 'Cyber Arcade Runner',
    controls: 'Space / Up / Tap to Jump (Double Jump!) · Collect Stars for Combo',
    description: 'Pilot a neon hover-pod across Marina Bay with parallax skyline, double-jump thrust, combos, particle bursts, and Web Audio SFX.',
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  *{box-sizing:border-box;margin:0;padding:0;user-select:none}
  body{background:#030612;color:#f8fafc;font-family:Inter,system-ui,sans-serif;overflow:hidden;height:100vh}
  canvas{display:block;width:100%;height:100%}
  .hud{position:fixed;top:14px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;font-variant-numeric:tabular-nums;gap:8px;flex-wrap:wrap}
  .pill{background:rgba(4,10,24,.78);backdrop-filter:blur(8px);border:1px solid rgba(56,189,248,.35);padding:7px 14px;border-radius:12px;font-size:13px;font-weight:700;letter-spacing:.03em;box-shadow:0 4px 16px rgba(0,0,0,.4)}
  .pill b{color:#38bdf8}
  .pill.combo{border-color:rgba(251,191,36,.6);color:#fde68a}
  .overlay{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 40%,rgba(14,35,76,.72),rgba(3,6,18,.9));backdrop-filter:blur(4px);gap:14px;text-align:center;padding:24px}
  .badge{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#38bdf8;font-weight:700}
  h1{font-size:clamp(28px,5vw,42px);letter-spacing:-.02em;background:linear-gradient(90deg,#fff,#38bdf8,#f43f5e);-webkit-background-clip:text;color:transparent}
  button{background:linear-gradient(135deg,#2e7bff,#0ea5e9);color:#fff;border:none;padding:13px 32px;border-radius:12px;font-size:15px;font-weight:800;cursor:pointer;box-shadow:0 8px 28px rgba(46,123,255,.45);transition:transform .12s}
  button:hover{transform:translateY(-2px)}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="hud">
  <div style="display:flex;gap:8px">
    <div class="pill">SCORE <b id="sc">0</b></div>
    <div class="pill combo" id="cmbWrap" style="display:none">×<span id="cmb">1</span> COMBO</div>
  </div>
  <div class="pill">BEST <b id="bs">0</b></div>
</div>
<div class="overlay" id="ov">
  <div class="badge">ApexNova Games · Marina Bay</div>
  <h1>Merlion Bay Dash</h1>
  <p style="color:#cbd5e1;max-width:360px;font-size:14px;line-height:1.5">Tap or press <b>Space / Up</b> to leap (double-jump enabled!). Dodge crimson harbor pylons and chain golden stars for huge combos.</p>
  <button id="go">Launch Hover-Pod</button>
</div>
<script>
const c=document.getElementById('c'),x=c.getContext('2d');
let W=800,H=440;function resize(){W=c.width=innerWidth;H=c.height=innerHeight}resize();addEventListener('resize',resize);
let actx;
function tone(f,f2,d,type='triangle',v=0.07){try{actx=actx||new AudioContext();const o=actx.createOscillator(),g=actx.createGain();o.type=type;o.frequency.setValueAtTime(f,actx.currentTime);o.frequency.exponentialRampToValueAtTime(f2,actx.currentTime+d);g.gain.setValueAtTime(v,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+d);o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+d)}catch{}}
function readBest(){try{return Number(localStorage.getItem('mbd-v2-best')||0)}catch{return 0}}
function writeBest(v){try{localStorage.setItem('mbd-v2-best',String(v))}catch{}}
let running=false,score=0,best=readBest(),speed=6.5,t=0,combo=1,comboTimer=0,shake=0;
document.getElementById('bs').textContent=best;
const pyBase=()=>H*0.74;
const player={x:120,y:0,vy:0,r:16,jumps:0,maxJumps:2};
let obs=[],stars=[],parts=[],trail=[];
function burst(px,py,col,n=12){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,sp=1.5+Math.random()*5;parts.push({x:px,y:py,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-1,life:1,col,r:2+Math.random()*3})}}
function reset(){score=0;speed=6.5;t=0;combo=1;comboTimer=0;shake=0;obs=[];stars=[];parts=[];trail=[];player.y=pyBase()-player.r;player.vy=0;player.jumps=0;document.getElementById('sc').textContent=0;document.getElementById('cmbWrap').style.display='none'}
function jump(){if(!running)return;if(player.jumps<player.maxJumps){player.vy=player.jumps===0?-13.8:-12.2;player.jumps++;tone(player.jumps===1?420:640,player.jumps===1?760:980,.11,'triangle',.08);burst(player.x-4,player.y+12,'#38bdf8',8)}}
addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='ArrowUp'||e.code==='KeyW'){e.preventDefault();if(!running)start();else jump()}});
c.addEventListener('pointerdown',()=>{if(running)jump()});
document.getElementById('go').onclick=start;
function start(){reset();running=true;document.getElementById('ov').style.display='none'}
function loop(){
  x.save();
  if(shake>0.2){x.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake*=0.88}
  const hY=pyBase();
  const sky=x.createLinearGradient(0,0,0,hY);sky.addColorStop(0,'#030612');sky.addColorStop(0.55,'#091d42');sky.addColorStop(1,'#163a70');x.fillStyle=sky;x.fillRect(0,0,W,hY);
  // Stars
  for(let i=0;i<36;i++){const sx=((i*197-t*0.18)%W+W)%W,sy=(i*61)%(hY*0.65);x.fillStyle='rgba(224,242,254,'+(0.35+0.4*Math.sin(t*0.04+i))+')';x.fillRect(sx,sy,2,2)}
  // Light beams
  x.save();x.globalCompositeOperation='screen';
  [0.25,0.52,0.78].forEach((p,idx)=>{const bx=W*p,ang=-Math.PI/2+Math.sin(t*0.015+idx*2)*0.45;const g=x.createLinearGradient(bx,hY,bx+Math.cos(ang)*H,hY+Math.sin(ang)*H);g.addColorStop(0,idx%2===0?'rgba(56,189,248,.16)':'rgba(244,63,94,.14)');g.addColorStop(1,'transparent');x.fillStyle=g;x.beginPath();x.moveTo(bx,hY);x.lineTo(bx+Math.cos(ang-.07)*H,hY+Math.sin(ang-.07)*H);x.lineTo(bx+Math.cos(ang+.07)*H,hY+Math.sin(ang+.07)*H);x.closePath();x.fill()});
  x.restore();
  // Distant skyline
  for(let i=0;i<22;i++){const bw=48+(i%3)*18,bx=((i*86-t*0.7)%(W+120)+W+120)%(W+120)-60,bh=55+((i*41)%125);x.fillStyle='#0a1936';x.fillRect(bx,hY-bh,bw,bh);x.fillStyle=i%3===0?'rgba(56,189,248,.45)':'rgba(253,230,138,.3)';for(let wy=hY-bh+10;wy<hY-12;wy+=14)x.fillRect(bx+8,wy,bw-16,3)}
  // Iconic MBS
  const msx=((W*0.62-t*0.42)%(W+360)+W+360)%(W+360)-140;
  x.fillStyle='#0e2247';
  [0,44,88].forEach(ox=>{x.fillRect(msx+ox,hY-148,26,148);x.fillStyle='rgba(56,189,248,.4)';for(let fy=hY-136;fy<hY-10;fy+=12)x.fillRect(msx+ox+5,fy,16,2.5);x.fillStyle='#0e2247'});
  x.fillStyle='#0f172a';x.beginPath();x.roundRect(msx-24,hY-164,162,18,12);x.fill();
  x.strokeStyle='#f43f5e';x.lineWidth=2.5;x.stroke();
  x.fillStyle='#38bdf8';x.fillRect(msx-10,hY-155,134,3);
  // Water
  const wg=x.createLinearGradient(0,hY,0,H);wg.addColorStop(0,'#0c2a54');wg.addColorStop(1,'#020612');x.fillStyle=wg;x.fillRect(0,hY,W,H-hY);
  x.fillStyle='#38bdf8';x.fillRect(0,hY-1,W,2.5);
  for(let i=0;i<7;i++){const y=hY+16+i*18;x.strokeStyle='rgba(56,189,248,'+(0.28-i*0.03)+')';x.lineWidth=2;x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke()}
  if(running){
    t++;speed=Math.min(14,6.5+score/550);
    if(comboTimer>0){comboTimer--;if(comboTimer===0){combo=1;document.getElementById('cmbWrap').style.display='none'}}
    if(t%Math.max(44,Math.floor(86-speed*3))===0){obs.push({x:W+40,w:24,h:36+Math.random()*38,pass:false})}
    if(t%46===0){stars.push({x:W+40,y:hY-90-Math.random()*115,ang:0})}
    player.vy+=0.68;player.y+=player.vy;
    if(player.y>=hY-player.r){player.y=hY-player.r;player.vy=0;player.jumps=0}
    trail.push({x:player.x-10,y:player.y,life:1});if(trail.length>18)trail.shift();
    for(let i=obs.length-1;i>=0;i--){
      const o=obs[i];o.x-=speed;
      if(!o.pass && o.x+o.w<player.x){o.pass=true;score+=15}
      if(o.x<-60){obs.splice(i,1);continue}
      if(player.x+player.r-5>o.x && player.x-player.r+5<o.x+o.w && player.y+player.r-4>hY-o.h){
        running=false;shake=18;burst(player.x,player.y,'#f43f5e',28);tone(190,48,.38,'sawtooth',.14);
        if(score>best){best=score;writeBest(best);document.getElementById('bs').textContent=best}
        document.getElementById('ov').innerHTML='<div class="badge">Run Complete</div><h1>Splashdown!</h1><p style="color:#cbd5e1;font-size:15px">Score: <b style="color:#38bdf8">'+score+'</b> · Best: <b style="color:#fde68a">'+best+'</b></p><button id="go">Play Again</button>';
        document.getElementById('ov').style.display='flex';document.getElementById('go').onclick=start;
      }
    }
    for(let i=stars.length-1;i>=0;i--){
      const s=stars[i];s.x-=speed;s.ang+=0.08;
      if(Math.hypot(player.x-s.x,player.y-s.y)<player.r+18){
        combo=Math.min(8,combo+1);comboTimer=140;score+=50*combo;
        document.getElementById('cmb').textContent=combo;document.getElementById('cmbWrap').style.display='block';
        tone(680+combo*55,1040+combo*60,.12,'sine',.09);burst(s.x,s.y,'#fbbf24',14);stars.splice(i,1);
      } else if(s.x<-40)stars.splice(i,1);
    }
    document.getElementById('sc').textContent=score;
  }
  // Trail
  trail.forEach((tr,idx)=>{tr.life-=0.06;x.fillStyle='rgba(56,189,248,'+Math.max(0,tr.life*0.55)+')';x.beginPath();x.arc(tr.x-(trail.length-idx)*3,tr.y,Math.max(2,player.r*0.5*tr.life),0,Math.PI*2);x.fill()});
  // Obstacles
  obs.forEach(o=>{
    const og=x.createLinearGradient(o.x,hY-o.h,o.x+o.w,hY);og.addColorStop(0,'#fb7185');og.addColorStop(1,'#be123c');
    x.shadowColor='#f43f5e';x.shadowBlur=14;x.fillStyle=og;x.beginPath();x.roundRect(o.x,hY-o.h,o.w,o.h,6);x.fill();x.shadowBlur=0;
    x.fillStyle='#ffe4e6';x.fillRect(o.x+4,hY-o.h+6,o.w-8,5);
  });
  // Stars
  stars.forEach(s=>{
    x.save();x.translate(s.x,s.y);x.rotate(s.ang);x.shadowColor='#fbbf24';x.shadowBlur=16;x.fillStyle='#fbbf24';
    x.beginPath();for(let k=0;k<8;k++){const r=k%2===0?13:5,a=(k/8)*Math.PI*2;k===0?x.moveTo(Math.cos(a)*r,Math.sin(a)*r):x.lineTo(Math.cos(a)*r,Math.sin(a)*r)}x.closePath();x.fill();x.shadowBlur=0;x.restore();
  });
  // Player Hover-Pod
  const py=running?player.y:hY-player.r;
  x.shadowColor='#38bdf8';x.shadowBlur=18;
  x.fillStyle='#f8fafc';x.beginPath();x.ellipse(player.x,py,player.r+4,player.r-2,0,0,Math.PI*2);x.fill();
  x.fillStyle='#2e7bff';x.beginPath();x.ellipse(player.x+6,py-3,8,5,0,0,Math.PI*2);x.fill();
  x.shadowBlur=0;
  // Particles
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx;p.y+=p.vy;p.vy+=0.15;p.life-=0.035;if(p.life<=0){parts.splice(i,1);continue}x.globalAlpha=p.life;x.fillStyle=p.col;x.beginPath();x.arc(p.x,p.y,p.r,0,Math.PI*2);x.fill()}x.globalAlpha=1;
  x.restore();
  requestAnimationFrame(loop);
}
loop();
</script>
</body>
</html>`,
  },
  {
    id: 'supertree-sky-defender',
    title: 'Supertree Sky Defender',
    genre: 'Neon Reflex Arcade',
    controls: 'Pointer / Touch / A-D · Harvest Solar Orbs, Dodge Crimson Bolts',
    description: 'Defend Gardens by the Bay with glowing Supertree beams, shield ripples, combo energy streaks, particle sparks, and synth sound effects.',
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  *{box-sizing:border-box;margin:0;padding:0;user-select:none}
  body{background:#030816;color:#fff;font-family:Inter,system-ui,sans-serif;overflow:hidden}
  canvas{display:block;width:100vw;height:100vh}
  .hud{position:fixed;top:12px;left:14px;right:14px;display:flex;justify-content:space-between;pointer-events:none;font-weight:700;font-variant-numeric:tabular-nums;gap:8px}
  .pill{background:rgba(4,12,28,.8);backdrop-filter:blur(8px);border:1px solid rgba(52,211,153,.4);padding:7px 14px;border-radius:12px;font-size:13px}
  .ov{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle,rgba(6,28,46,.78),rgba(3,8,22,.94));gap:14px;text-align:center;padding:24px}
  h1{font-size:clamp(26px,5vw,40px);background:linear-gradient(90deg,#34d399,#38bdf8);-webkit-background-clip:text;color:transparent}
  button{background:linear-gradient(135deg,#10b981,#06b6d4);color:#031b17;border:none;padding:13px 32px;border-radius:12px;font-weight:800;font-size:15px;cursor:pointer;box-shadow:0 8px 26px rgba(16,185,129,.4)}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="hud"><div class="pill">ENERGY <b style="color:#34d399" id="sc">0</b></div><div class="pill">SHIELDS <b style="color:#fb7185" id="lv">3</b></div></div>
<div class="ov" id="ov"><h1>Supertree Sky Defender</h1><p style="color:#cbd5e1;max-width:340px;font-size:14px">Move pointer, touch, or A/D keys. Catch glowing emerald solar orbs and dodge crimson storm bolts.</p><button onclick="start()">Activate Grove</button></div>
<script>
const c=document.getElementById('c'),x=c.getContext('2d');
let W=800,H=440;function rs(){W=c.width=innerWidth;H=c.height=innerHeight}rs();addEventListener('resize',rs);
let actx;function sfx(f,d=0.1,v=0.07){try{actx=actx||new AudioContext();const o=actx.createOscillator(),g=actx.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(v,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+d);o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+d)}catch{}}
let run=false,score=0,lives=3,px=W/2,drops=[],parts=[],t=0,keys={},shake=0;
addEventListener('pointermove',e=>{px=e.clientX});
addEventListener('keydown',e=>{keys[e.code]=true});
addEventListener('keyup',e=>{keys[e.code]=false});
function burst(bx,by,col){for(let i=0;i<14;i++){const a=Math.random()*Math.PI*2,sp=2+Math.random()*4;parts.push({x:bx,y:by,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:1,col})}}
function start(){score=0;lives=3;drops=[];parts=[];t=0;px=W/2;run=true;document.getElementById('ov').style.display='none';document.getElementById('sc').textContent=0;document.getElementById('lv').textContent=3}
function loop(){
  x.save();if(shake>0.2){x.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake*=.85}
  const bg=x.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#030816');bg.addColorStop(1,'#092338');x.fillStyle=bg;x.fillRect(0,0,W,H);
  // Glowing Supertrees
  [W*0.16,W*0.5,W*0.84].forEach((tx,i)=>{
    const ty=H*0.55;
    const beam=x.createLinearGradient(tx,ty,tx,0);beam.addColorStop(0,'rgba(52,211,153,.14)');beam.addColorStop(1,'transparent');x.fillStyle=beam;x.fillRect(tx-38,0,76,ty);
    x.fillStyle='#081e30';x.fillRect(tx-11,ty,22,H-ty);
    x.strokeStyle=i===1?'#f43f5e':'#34d399';x.lineWidth=2.5;x.beginPath();x.ellipse(tx,ty,74,20,0,0,Math.PI*2);x.fill();x.stroke();
  });
  if(run){
    t++;
    if(keys.ArrowLeft||keys.KeyA)px-=10;
    if(keys.ArrowRight||keys.KeyD)px+=10;
    px=Math.max(48,Math.min(W-48,px));
    if(t%Math.max(14,28-Math.floor(score/300))===0){
      const bad=Math.random()<0.34;
      drops.push({x:32+Math.random()*(W-64),y:-24,vy:4+Math.random()*3.2+score/850,bad});
    }
    const py=H-54;
    for(let i=drops.length-1;i>=0;i--){
      const d=drops[i];d.y+=d.vy;
      if(Math.abs(d.x-px)<52&&Math.abs(d.y-py)<24){
        if(d.bad){lives--;shake=14;sfx(140,.24,.12);burst(d.x,d.y,'#f43f5e');document.getElementById('lv').textContent=lives;if(lives<=0){run=false;document.getElementById('ov').innerHTML='<h1>Grid Overloaded</h1><p style="color:#cbd5e1">Final Energy: <b style="color:#34d399">'+score+'</b></p><button onclick="start()">Retry</button>';document.getElementById('ov').style.display='flex'}}
        else{score+=25;sfx(720,.08,.06);burst(d.x,d.y,'#34d399');document.getElementById('sc').textContent=score}
        drops.splice(i,1);
      } else if(d.y>H+28)drops.splice(i,1);
    }
  }
  drops.forEach(d=>{
    x.shadowColor=d.bad?'#f43f5e':'#34d399';x.shadowBlur=18;
    x.fillStyle=d.bad?'#fb7185':'#34d399';
    x.beginPath();x.arc(d.x,d.y,d.bad?11:13,0,Math.PI*2);x.fill();x.shadowBlur=0;
  });
  x.shadowColor='#38bdf8';x.shadowBlur=16;
  x.fillStyle='#38bdf8';x.beginPath();x.roundRect(px-48,H-62,96,16,999);x.fill();
  x.fillStyle='#e0f2fe';x.beginPath();x.roundRect(px-34,H-66,68,6,999);x.fill();x.shadowBlur=0;
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx;p.y+=p.vy;p.life-=.04;if(p.life<=0){parts.splice(i,1);continue}x.globalAlpha=p.life;x.fillStyle=p.col;x.beginPath();x.arc(p.x,p.y,3,0,Math.PI*2);x.fill()}x.globalAlpha=1;
  x.restore();
  requestAnimationFrame(loop);
}
loop();
</script>
</body>
</html>`,
  },
  {
    id: 'mrt-signal-match',
    title: 'MRT Signal Match',
    genre: 'Puzzle Strategy',
    controls: 'Match all 6 Singapore MRT lines as fast as possible',
    description: 'Sleek glassmorphic memory puzzle with timer, combo sounds, color-coded MRT emblems, and win feedback.',
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  *{box-sizing:border-box;margin:0;padding:0;user-select:none}
  body{background:radial-gradient(circle at 50% 0%,#0f2754,#040814);color:#f8fafc;font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;padding:16px;gap:16px}
  .top{display:flex;gap:10px;font-weight:700;font-variant-numeric:tabular-nums;align-items:center;flex-wrap:wrap;justify-content:center}
  .stat{background:rgba(15,23,42,.8);border:1px solid rgba(56,189,248,.35);padding:7px 14px;border-radius:10px;font-size:13px}
  .grid{display:grid;grid-template-columns:repeat(4,minmax(68px,112px));gap:10px}
  .card{height:82px;border-radius:14px;border:1px solid rgba(148,163,184,.28);background:linear-gradient(145deg,#132342,#0b152a);color:#94a3b8;font-weight:800;font-size:13px;cursor:pointer;transition:transform .16s,background .2s,box-shadow .2s;box-shadow:0 6px 16px rgba(0,0,0,.35)}
  .card:hover{transform:translateY(-2px);border-color:#38bdf8}
  .card.open{color:#fff;transform:scale(1.04);box-shadow:0 0 22px rgba(56,189,248,.35)}
  .btn{background:linear-gradient(135deg,#2e7bff,#0ea5e9);color:#fff;border:none;padding:8px 18px;border-radius:10px;font-weight:700;cursor:pointer}
</style>
</head>
<body>
  <div class="top">
    <div class="stat">MATCHES <b id="m" style="color:#38bdf8">0</b>/6</div>
    <div class="stat">MOVES <b id="mv">0</b></div>
    <div class="stat">TIME <b id="tm">0</b>s</div>
    <button class="btn" onclick="init()">New Grid</button>
  </div>
  <div class="grid" id="g"></div>
  <p id="msg" style="color:#cbd5e1;font-size:13px;text-align:center">Match all 6 Singapore MRT lines!</p>
<script>
const lines=[
  {k:'NSL',n:'NSL Red',c:'#d42e12'},
  {k:'EWL',n:'EWL Green',c:'#009645'},
  {k:'NEL',n:'NEL Purple',c:'#9900aa'},
  {k:'CCL',n:'CCL Gold',c:'#d97706'},
  {k:'DTL',n:'DTL Blue',c:'#005ec4'},
  {k:'TEL',n:'TEL Brown',c:'#9d5b25'}
];
let actx;function beep(f,d=0.1){try{actx=actx||new AudioContext();const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=f;g.gain.setValueAtTime(.07,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+d);o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+d)}catch{}}
let deck=[],open=[],matched=0,moves=0,lock=false,sec=0,timer=null;
function init(){
  clearInterval(timer);sec=0;document.getElementById('tm').textContent=0;
  timer=setInterval(()=>{sec++;document.getElementById('tm').textContent=sec},1000);
  deck=[...lines,...lines].sort(()=>Math.random()-0.5);
  open=[];matched=0;moves=0;lock=false;
  document.getElementById('m').textContent=0;document.getElementById('mv').textContent=0;
  document.getElementById('msg').textContent='Match all 6 Singapore MRT lines!';
  const g=document.getElementById('g');g.innerHTML='';
  deck.forEach((item,idx)=>{const b=document.createElement('button');b.className='card';b.textContent='MRT';b.onclick=()=>flip(idx,b);g.appendChild(b)});
}
function flip(idx,el){
  if(lock||el.dataset.done||open.some(o=>o.idx===idx))return;
  const item=deck[idx];el.classList.add('open');el.style.background=item.c;el.textContent=item.n;beep(520,.06);
  open.push({idx,el,item});
  if(open.length===2){
    moves++;document.getElementById('mv').textContent=moves;
    if(open[0].item.k===open[1].item.k){
      open.forEach(o=>{o.el.dataset.done='1'});open=[];matched++;beep(840,.14);
      document.getElementById('m').textContent=matched;
      if(matched===6){clearInterval(timer);document.getElementById('msg').innerHTML='<b style="color:#34d399">Network Synced in '+moves+' moves · '+sec+'s!</b>'}
    } else {
      lock=true;setTimeout(()=>{open.forEach(o=>{o.el.classList.remove('open');o.el.style.background='';o.el.textContent='MRT'});open=[];lock=false},620);
    }
  }
}
init();
</script>
</body>
</html>`,
  },
];
