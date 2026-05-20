import { useEffect, useRef, useState, useCallback } from "react";

const W = 800, H = 320;
const GY = 248;          // ground y (feet of player)
const GRAVITY  = 0.72;
const JUMP_V   = -14.5;
const PLAYER_X = 110;    // player is fixed on x, world scrolls

/* ─── Obstacle definitions ────────────────────────────────────────────────────
   Every obstacle BLOCKS THE GROUND LANE unless the player jumps.
   y is computed so the obstacle sits exactly on the ground.
   Some are tall (must jump HIGH), some are short (can single-jump).
   Air obstacles appear at mid-air height — player must duck back down or be
   in the right arc of a jump. We introduce these later.
──────────────────────────────────────────────────────────────────────────────*/
const DEFS = {
  // Ground blockers — player must jump over
  tornado_s: { w:34, h:58,  onGround:true,  label:"🌪️ small tornado"  },
  tornado_l: { w:40, h:82,  onGround:true,  label:"🌪️ big tornado"    },
  rock_s:    { w:28, h:24,  onGround:true,  label:"🪨 rock"            },
  rock_l:    { w:38, h:36,  onGround:true,  label:"🪨 boulder"         },
  wind_wall: { w:18, h:GY,  onGround:true,  label:"💨 wind wall",  tall:true },
  hail_col:  { w:22, h:52,  onGround:true,  label:"🌨️ hail column"    },
  // Air obstacle — player must NOT be jumping (stay low)
  lightning: { w:20, h:55,  onGround:false, airY: GY-120, label:"⚡ lightning" },
};

function makeDef(kind, xExtra=0) {
  const d = DEFS[kind];
  const y = d.onGround ? GY - d.h : d.airY;
  return { kind, x: W + 20 + xExtra, y, w: d.w, h: d.h, alive: true };
}

/* ─── Wave tables ─────────────────────────────────────────────────────────────
   Waves are ordered by difficulty. Each wave is an array of obstacle specs
   { kind, gap } where gap = pixels after previous obstacle before this spawns.
   Waves loop and get progressively faster via gameSpeed.
──────────────────────────────────────────────────────────────────────────────*/
const WAVE_POOL = [
  // Level 1 — single rocks, generous gaps
  [ { kind:"rock_s",    gap:0   } ],
  [ { kind:"rock_l",    gap:0   } ],
  [ { kind:"tornado_s", gap:0   } ],
  // Level 2 — double obstacles
  [ { kind:"rock_s",    gap:0   }, { kind:"rock_s",  gap:140 } ],
  [ { kind:"tornado_s", gap:0   }, { kind:"rock_l",  gap:160 } ],
  [ { kind:"hail_col",  gap:0   } ],
  // Level 3 — bigger + air
  [ { kind:"tornado_l", gap:0   } ],
  [ { kind:"rock_s",    gap:0   }, { kind:"lightning", gap:200 } ],
  [ { kind:"tornado_s", gap:0   }, { kind:"tornado_s", gap:170 } ],
  // Level 4 — triple / fast
  [ { kind:"rock_s",    gap:0   }, { kind:"rock_l",    gap:130 }, { kind:"rock_s", gap:120 } ],
  [ { kind:"tornado_l", gap:0   }, { kind:"lightning",  gap:220 } ],
  [ { kind:"hail_col",  gap:0   }, { kind:"tornado_s",  gap:150 } ],
  // Level 5 — relentless
  [ { kind:"tornado_l", gap:0   }, { kind:"tornado_l", gap:190 } ],
  [ { kind:"rock_s",    gap:0   }, { kind:"hail_col",   gap:130 }, { kind:"lightning", gap:200 } ],
  [ { kind:"wind_wall", gap:0   } ],
];

export default function StormRunner() {
  const cvs = useRef(null);
  const G   = useRef(null);   // full mutable game state

  const [screen,  setScreen]  = useState("title");
  const [uiScore, setUiScore] = useState(0);
  const [uiLives, setUiLives] = useState(3);
  const [uiLevel, setUiLevel] = useState(1);
  const [uiBest,  setUiBest]  = useState(0);
  const [uiAlert, setUiAlert] = useState("");
  const [goInfo,  setGoInfo]  = useState({});

  // ── Build fresh state ──────────────────────────────────────────────────────
  function fresh() {
    return {
      screen: "playing",
      frame:  0,
      score:  0,
      lives:  3,
      level:  1,

      // speed in px/frame that obstacles move left
      speed:  4.2,

      // player
      P: { y: GY, vy: 0, jumps: 2, onGround: true, runTick: 0, runFrame: 0 },

      // obstacle queue
      obs:        [],
      waveIndex:  0,   // which wave pattern we pick next
      nextSpawnX: W + 40,  // x at which next obstacle's leading edge appears

      // particles
      parts: [],

      // background
      clouds: Array.from({length:7}, (_,i)=>({
        x: i*130, y:12+Math.random()*65,
        w: 70+Math.random()*90, h:25+Math.random()*22,
        spd: 0.28+Math.random()*0.4,
      })),
      grassOff: 0,

      // feedback
      invTimer:   0,
      flashTimer: 0,
      flashColor: [255,60,60],
      alertMsg:   "",
      alertTimer: 0,

      // keys
      keys: {},

      best: G.current?.best ?? 0,
    };
  }

  // ── Start / restart ────────────────────────────────────────────────────────
  const startGame = useCallback(() => {
    const prev = G.current;
    G.current = fresh();
    if (prev) G.current.best = prev.best;
    setScreen("playing");
    setUiScore(0); setUiLives(3); setUiLevel(1);
    setUiAlert("⚠ STORM INCOMING! JUMP TO SURVIVE! ⚠");
    setUiBest(G.current.best);
  }, []);

  // ── Input ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    function doJump() {
      const g = G.current;
      if (!g || g.screen !== "playing") return;
      if (g.P.jumps > 0) {
        g.P.vy = JUMP_V;
        g.P.jumps--;
        g.P.onGround = false;
      }
    }
    const dn = e => {
      if (!G.current) return;
      G.current.keys[e.code] = true;
      if (e.code === "ArrowUp" || e.code === "Space") { e.preventDefault(); doJump(); }
      if (e.code === "Space" && G.current.screen === "title") startGame();
    };
    const up = e => { if (G.current) G.current.keys[e.code] = false; };
    window.addEventListener("keydown", dn);
    window.addEventListener("keyup",   up);
    return () => { window.removeEventListener("keydown",dn); window.removeEventListener("keyup",up); };
  }, [startGame]);

  function mobileJump() {
    const g = G.current;
    if (!g || g.screen !== "playing") return;
    if (g.P.jumps > 0) { g.P.vy = JUMP_V; g.P.jumps--; g.P.onGround = false; }
  }

  // ── Particles ──────────────────────────────────────────────────────────────
  function burst(g, x, y, col, n=10, spd=5) {
    for (let i=0;i<n;i++) {
      const a=Math.random()*Math.PI*2, s=1+Math.random()*spd;
      g.parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-3,life:1,col,r:2+Math.random()*5});
    }
  }

  // ── Spawn next wave ────────────────────────────────────────────────────────
  function spawnWave(g) {
    // pick wave — bias toward harder ones as level increases
    const maxWave = Math.min(WAVE_POOL.length-1, 3 + (g.level-1)*2);
    const minWave = Math.max(0, (g.level-1)*2 - 2);
    const wIdx = minWave + Math.floor(Math.random()*(maxWave-minWave+1));
    const wave  = WAVE_POOL[wIdx];

    let curX = W + 30;
    wave.forEach(spec => {
      curX += spec.gap;
      const o = makeDef(spec.kind, curX - W - 20);
      g.obs.push(o);
      curX += o.w;
    });

    // next spawn gap — shrinks with level but never too short
    const gap = Math.max(160, 340 - (g.level-1)*28);
    g.nextSpawnX = curX + gap;
  }

  // ── Game loop ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = cvs.current;
    const ctx    = canvas.getContext("2d");
    let raf;

    function update() {
      const g = G.current;
      if (!g || g.screen !== "playing") return;

      g.frame++;
      g.score++;

      // level progression — every 600 score points
      const newLv = Math.floor(g.score / 600) + 1;
      if (newLv > g.level) {
        g.level = newLv;
        g.speed = 4.2 + (g.level-1)*0.7;
        g.flashColor = [255,200,0];
        g.flashTimer = 14;
        g.alertMsg   = `⚡ LEVEL ${g.level} — STORM GETS WORSE!`;
        g.alertTimer = 140;
        setUiLevel(g.level);
        setUiAlert(`⚡ LEVEL ${g.level} — STORM GETS WORSE!`);
      }

      // gravity + land
      g.P.vy += GRAVITY;
      g.P.y  += g.P.vy;
      if (g.P.y >= GY) { g.P.y=GY; g.P.vy=0; g.P.onGround=true; g.P.jumps=2; }
      else              { g.P.onGround=false; }

      // run animation
      if (g.P.onGround) { g.P.runTick++; if(g.P.runTick>6){g.P.runFrame=(g.P.runFrame+1)%4;g.P.runTick=0;} }

      // clouds + grass
      g.clouds.forEach(c=>{ c.x-=c.spd*(g.speed/4.2); if(c.x+c.w<0)c.x=W+10; });
      g.grassOff=(g.grassOff+g.speed*0.55)%80;

      // spawn
      // track rightmost obstacle x
      let rightmostX = g.obs.length>0 ? Math.max(...g.obs.map(o=>o.x+o.w)) : 0;
      if (rightmostX < g.nextSpawnX - W) {
        // time to spawn next wave — leading edge of wave should appear at W+30
        spawnWave(g);
      }

      // move obstacles left
      if (g.invTimer>0) g.invTimer--;
      if (g.flashTimer>0) g.flashTimer--;
      if (g.alertTimer>0) g.alertTimer--;

      for (let i=g.obs.length-1;i>=0;i--) {
        const o=g.obs[i];
        o.x -= g.speed;
        if (o.x+o.w < 0) { g.obs.splice(i,1); continue; }

        // collision (shrink hitbox a little for fairness)
        const m = 6;
        const hit =
          PLAYER_X+m     < o.x+o.w-m  &&
          PLAYER_X+24-m  > o.x+m      &&
          g.P.y-36+m     < o.y+o.h-m  &&
          g.P.y+2-m      > o.y+m;

        if (hit && g.invTimer===0) {
          g.obs.splice(i,1);
          g.lives--;
          g.invTimer=90; g.flashTimer=22;
          g.flashColor=[255,40,40];
          burst(g,PLAYER_X+14,g.P.y-18,"#ff4444",16);
          const msgs={tornado_s:"🌪️ TORNADO GOT YOU — JUMP OVER THEM!",tornado_l:"🌪️ BIG TORNADO — JUMP HIGHER!",
            rock_s:"🪨 ROCK — JUMP EVEN SMALL OBSTACLES!",rock_l:"🪨 BOULDER — COULDN'T MISS THAT ONE!",
            wind_wall:"💨 WIND WALL — JUMP THE WHOLE THING!",hail_col:"🌨️ HAIL — JUMP THROUGH IT!",
            lightning:"⚡ LIGHTNING — STAY LOW UNDER THIS ONE!"};
          g.alertMsg=msgs[o.kind]||"💥 HIT!";
          g.alertTimer=160;
          setUiLives(g.lives);
          setUiAlert(g.alertMsg);
          if(g.lives<=0){
            g.screen="gameover";
            if(g.score>g.best) g.best=g.score;
            setUiBest(g.best);
            setGoInfo({score:Math.floor(g.score/10)*10,best:Math.floor(g.best/10)*10,kind:o.kind,level:g.level});
            setScreen("gameover");
            return;
          }
        }
      }

      // particles
      for(let i=g.parts.length-1;i>=0;i--){
        const p=g.parts[i];
        p.x+=p.vx; p.y+=p.vy; p.vy+=0.18; p.life-=0.03; p.r*=0.96;
        if(p.life<=0)g.parts.splice(i,1);
      }

      setUiScore(Math.floor(g.score/10)*10);
    }

    // ── DRAW ──────────────────────────────────────────────────────────────────
    function draw() {
      const g = G.current;
      if (!g) return;

      // Sky
      const sky=ctx.createLinearGradient(0,0,0,H);
      sky.addColorStop(0, g.flashTimer>0&&g.flashColor[0]>200&&g.flashColor[2]<100 ? "#1a0a0a" : "#060c1f");
      sky.addColorStop(0.65,"#0a1228"); sky.addColorStop(1,"#0d1a0d");
      ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);

      // Flash
      if(g.flashTimer>0){
        const [r,gr,b]=g.flashColor;
        ctx.fillStyle=`rgba(${r},${gr},${b},${(g.flashTimer/22)*0.32})`;
        ctx.fillRect(0,0,W,H);
      }

      // Rain
      ctx.save(); ctx.strokeStyle="rgba(120,170,255,0.12)"; ctx.lineWidth=1;
      for(let i=0;i<55;i++){
        const rx=((i*43+g.frame*5)%(W+40))-20, ry=((i*67+g.frame*4)%H);
        ctx.beginPath(); ctx.moveTo(rx,ry); ctx.lineTo(rx-7,ry+20); ctx.stroke();
      }
      ctx.restore();

      // Clouds
      g.clouds.forEach(c=>{
        ctx.fillStyle="rgba(28,48,88,0.5)";
        ctx.beginPath();
        ctx.ellipse(c.x+c.w*.5,c.y+c.h*.55,c.w*.5,c.h*.45,0,0,Math.PI*2);
        ctx.ellipse(c.x+c.w*.3,c.y+c.h*.4,c.w*.32,c.h*.42,0,0,Math.PI*2);
        ctx.ellipse(c.x+c.w*.72,c.y+c.h*.42,c.w*.3,c.h*.38,0,0,Math.PI*2);
        ctx.fill();
      });

      // Ground
      const gg=ctx.createLinearGradient(0,GY,0,H);
      gg.addColorStop(0,"#1c3010"); gg.addColorStop(1,"#0a1208");
      ctx.fillStyle=gg; ctx.fillRect(0,GY,W,H-GY);
      ctx.strokeStyle="#2a4a18"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(0,GY); ctx.lineTo(W,GY); ctx.stroke();

      // Scrolling grass
      for(let i=0;i<40;i++){
        const gx=((i*22+g.grassOff)%(W+22))-11;
        ctx.fillStyle="#2a4a18";
        ctx.fillRect(gx,GY-1,2,5); ctx.fillRect(gx+5,GY-3,2,7); ctx.fillRect(gx+9,GY-1,2,4);
      }

      // ── Obstacles ──
      g.obs.forEach(o=>drawObs(ctx,o,g.frame));

      // ── Particles ──
      g.parts.forEach(p=>{
        ctx.save(); ctx.globalAlpha=p.life; ctx.fillStyle=p.col;
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.fill(); ctx.restore();
      });

      // ── Player ──
      drawPlayer(ctx, g);

      // Vignette
      const vig=ctx.createRadialGradient(W/2,H/2,H*.22,W/2,H/2,H*.8);
      vig.addColorStop(0,"transparent"); vig.addColorStop(1,"rgba(0,0,0,0.52)");
      ctx.fillStyle=vig; ctx.fillRect(0,0,W,H);
    }

    function loop() { update(); draw(); raf=requestAnimationFrame(loop); }
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── Obstacle renderer ──────────────────────────────────────────────────────
  function drawObs(ctx, o, fr) {
    ctx.save();
    const {x,y,w,h,kind}=o;

    if (kind==="tornado_s"||kind==="tornado_l") {
      const sz = kind==="tornado_l" ? 1 : 0.68;
      const spin=fr*.11;
      for(let i=0;i<10;i++){
        const t=i/10;
        const cx2=x+w/2+Math.sin(spin+t*Math.PI*2.2)*w*(1-t)*.42;
        const cy=y+t*h;
        const rw=Math.max(w*(1-t*.88)*.58,2);
        ctx.fillStyle=`rgba(70,130,215,${.25+t*.52})`;
        ctx.beginPath(); ctx.ellipse(cx2,cy,rw,Math.max(5*(1-t)+2,2),0,0,Math.PI*2); ctx.fill();
      }
      ctx.fillStyle="rgba(50,100,190,.9)";
      ctx.beginPath(); ctx.arc(x+w/2,y+h-2,3*sz,0,Math.PI*2); ctx.fill();
      // ground dust
      for(let i=0;i<5;i++){
        const a=spin*2+i*Math.PI*.4, r=w*.8+Math.sin(spin*3+i)*8;
        ctx.fillStyle=`rgba(110,85,55,${.3-i*.04})`;
        ctx.beginPath(); ctx.ellipse(x+w/2+Math.cos(a)*r,y+h+4,16,6,0,0,Math.PI*2); ctx.fill();
      }

    } else if (kind==="lightning") {
      const flk=Math.sin(fr*.4)>.2;
      ctx.strokeStyle=flk?"#ffff99":"#ffcc00"; ctx.lineWidth=3;
      ctx.shadowColor="#ffff00"; ctx.shadowBlur=14;
      ctx.beginPath();
      ctx.moveTo(x+w*.65,y); ctx.lineTo(x+w*.28,y+h*.44);
      ctx.lineTo(x+w*.6,y+h*.44); ctx.lineTo(x+w*.16,y+h);
      ctx.stroke(); ctx.shadowBlur=0;
      ctx.strokeStyle="rgba(255,255,80,.18)"; ctx.lineWidth=10; ctx.stroke();
      // danger zone below
      ctx.fillStyle="rgba(255,240,60,0.07)";
      ctx.fillRect(x-10,y+h,w+20,GY-(y+h));

    } else if (kind==="rock_s"||kind==="rock_l") {
      ctx.fillStyle="#6a5a4a";
      ctx.beginPath();
      ctx.moveTo(x+w*.1,y+h); ctx.lineTo(x,y+h*.5);
      ctx.lineTo(x+w*.18,y+h*.08); ctx.lineTo(x+w*.6,y);
      ctx.lineTo(x+w,y+h*.28); ctx.lineTo(x+w*.9,y+h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle="#8a7a6a";
      ctx.beginPath();
      ctx.moveTo(x+w*.18,y+h*.08); ctx.lineTo(x+w*.6,y);
      ctx.lineTo(x+w*.52,y+h*.35); ctx.lineTo(x+w*.14,y+h*.48);
      ctx.closePath(); ctx.fill();

    } else if (kind==="wind_wall") {
      // Full-height wind wall — player must jump it entirely
      ctx.save();
      for(let row=0;row<6;row++){
        const wy=y+row*(h/6);
        const wave=Math.sin(fr*.13+row*.8)*6;
        ctx.globalAlpha=.55-.07*row;
        ctx.strokeStyle=row%2===0?"#6699cc":"#88bbee"; ctx.lineWidth=3;
        ctx.lineCap="round";
        ctx.beginPath();
        ctx.moveTo(x,wy+wave);
        ctx.bezierCurveTo(x+w*.3,wy+wave-12,x+w*.7,wy+wave+12,x+w,wy+wave);
        ctx.stroke();
      }
      ctx.globalAlpha=1;
      // warning label
      ctx.fillStyle="rgba(100,160,255,0.18)";
      ctx.fillRect(x-4,0,w+8,GY);
      ctx.restore();

    } else if (kind==="hail_col") {
      // column of hailstones player must jump over
      const cols=[[0,0],[10,14],[4,28],[12,40],[-2,54]];
      cols.forEach(([dx,dy])=>{
        if(y+dy<GY){
          ctx.fillStyle="rgba(180,225,255,.9)";
          ctx.beginPath(); ctx.arc(x+w/2+dx,y+dy+6,7,0,Math.PI*2); ctx.fill();
          ctx.strokeStyle="rgba(255,255,255,.5)"; ctx.lineWidth=1.5; ctx.stroke();
        }
      });
    }
    ctx.restore();
  }

  // ── Player renderer ────────────────────────────────────────────────────────
  function drawPlayer(ctx, g) {
    if (g.invTimer>0 && Math.floor(g.invTimer/6)%2===0) return;
    const px=PLAYER_X, py=Math.round(g.P.y), pw=26, ph=38;

    // shadow
    ctx.fillStyle="rgba(0,0,0,.2)";
    ctx.beginPath(); ctx.ellipse(px+pw/2,GY+3,pw*.5,5,0,0,Math.PI*2); ctx.fill();

    // legs
    const legA=g.P.onGround?Math.sin(g.P.runFrame/4*Math.PI*2)*9:0;
    ctx.fillStyle="#1a3a6a";
    ctx.fillRect(px+4, py+ph-14,8,16+Math.max(0,legA));
    ctx.fillRect(px+14,py+ph-14,8,16-Math.min(0,legA));
    ctx.fillStyle="#0a1a3a";
    ctx.fillRect(px+2, py+ph+1,10,5);
    ctx.fillRect(px+14,py+ph+1,10,5);

    // body
    const bg=ctx.createLinearGradient(px,py,px+pw,py+ph);
    bg.addColorStop(0,"#2255aa"); bg.addColorStop(1,"#112255");
    ctx.fillStyle=bg; ctx.fillRect(px+2,py+ph*.28,pw-4,ph*.58);

    // stripe
    ctx.fillStyle="#00e5ff"; ctx.fillRect(px+2,py+ph*.34,pw-4,3);

    // cape
    const cw=g.P.onGround?Math.sin(g.frame*.14)*4:-10;
    ctx.fillStyle="#003388";
    ctx.beginPath();
    ctx.moveTo(px+2,py+ph*.32);
    ctx.lineTo(px-10+cw,py+ph*.52+cw);
    ctx.lineTo(px-6+cw,py+ph*.7);
    ctx.lineTo(px+2,py+ph*.6);
    ctx.closePath(); ctx.fill();

    // head
    ctx.fillStyle="#f4c08a";
    ctx.beginPath(); ctx.arc(px+pw/2,py+ph*.18,pw*.42,0,Math.PI*2); ctx.fill();

    // helmet
    ctx.fillStyle="#1a3a6a";
    ctx.beginPath(); ctx.ellipse(px+pw/2,py+ph*.1,pw*.48,pw*.24,0,0,Math.PI*2); ctx.fill();
    ctx.fillRect(px+1,py+ph*.13,pw-2,5);

    // visor
    ctx.fillStyle="rgba(0,229,255,.52)";
    ctx.beginPath(); ctx.ellipse(px+pw/2,py+ph*.19,pw*.3,pw*.13,0,0,Math.PI*2); ctx.fill();

    // eyes
    ctx.fillStyle="#001133";
    ctx.beginPath();
    ctx.arc(px+pw*.33,py+ph*.2,2.2,0,Math.PI*2);
    ctx.arc(px+pw*.67,py+ph*.2,2.2,0,Math.PI*2);
    ctx.fill();
  }

  // ── UI ─────────────────────────────────────────────────────────────────────
  const kindTips = {
    tornado_s:"🌪️ Tornadoes fill the ground — you MUST jump!",
    tornado_l:"🌪️ Big tornadoes need a HIGH jump — double jump helps!",
    rock_s:"🪨 Even small rocks block your path — always jump!",
    rock_l:"🪨 That boulder left no room — jump early!",
    wind_wall:"💨 Wind walls span the whole screen — JUMP OVER!",
    hail_col:"🌨️ Hail pillars — jump before they reach you!",
    lightning:"⚡ Lightning hangs in the air — stay low or jump over it!",
  };

  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
                 minHeight:"100vh",background:"#020510",fontFamily:"'Oswald',sans-serif",
                 color:"#e0eeff",userSelect:"none"}}>
      <link href="https://fonts.googleapis.com/css2?family=Creepster&family=Oswald:wght@400;600;700&display=swap" rel="stylesheet"/>

      <div style={{position:"relative",width:"min(800px,100vw)"}}>

        {/* HUD */}
        {screen==="playing" && <>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                       padding:"7px 16px",background:"rgba(0,0,0,0.72)",
                       borderBottom:"1px solid rgba(0,229,255,0.18)"}}>
            {[["SCORE",uiScore],["BEST",uiBest],["LEVEL",uiLevel]].map(([l,v])=>(
              <div key={l} style={{textAlign:"center"}}>
                <div style={{fontSize:"0.62rem",letterSpacing:"2px",color:"rgba(200,220,255,0.42)"}}>{l}</div>
                <div style={{fontSize:"1.25rem",fontWeight:700,color:"#00e5ff",textShadow:"0 0 10px rgba(0,229,255,0.55)"}}>{v}</div>
              </div>
            ))}
            <div style={{textAlign:"center"}}>
              <div style={{fontSize:"0.62rem",letterSpacing:"2px",color:"rgba(200,220,255,0.42)"}}>LIVES</div>
              <div style={{display:"flex",gap:"3px",justifyContent:"center",fontSize:"1.1rem"}}>
                {Array.from({length:3},(_,i)=><span key={i}>{i<uiLives?"⚡":"🩶"}</span>)}
              </div>
            </div>
          </div>
          <div style={{textAlign:"center",padding:"4px",fontSize:"0.73rem",letterSpacing:"2px",
                       fontWeight:600,color:"#ffaa00",background:"rgba(255,170,0,0.07)",
                       borderBottom:"1px solid rgba(255,170,0,0.14)",minHeight:"22px"}}>
            {uiAlert}
          </div>
        </>}

        {/* Canvas */}
        <canvas ref={cvs} width={W} height={H} style={{display:"block",width:"100%"}}/>

        {/* Mobile jump */}
        {screen==="playing" && (
          <div style={{display:"flex",padding:"10px 12px",gap:"10px",
                       background:"rgba(0,0,0,0.62)",borderTop:"1px solid rgba(0,229,255,0.1)"}}>
            <button onPointerDown={mobileJump}
              style={{flex:1,padding:"20px 8px",background:"rgba(0,229,255,0.08)",
                      border:"2px solid rgba(0,229,255,0.35)",borderRadius:"12px",
                      color:"#00e5ff",fontFamily:"'Oswald',sans-serif",
                      fontSize:"1.3rem",fontWeight:700,letterSpacing:"1px",cursor:"pointer"}}>
              ▲ JUMP &nbsp; (tap or SPACE / ↑)
            </button>
          </div>
        )}

        {/* Title */}
        {screen==="title" && (
          <div style={OVR}>
            <div style={BIG}>STORM<br/>RUNNER</div>
            <div style={SUB}>🌪️ MADE BY ROWAN 🌪️</div>
            <div style={HOWBOX}>
              <div style={{fontSize:"0.78rem",letterSpacing:"3px",color:"#ffaa00",textAlign:"center",marginBottom:"12px"}}>— HOW TO PLAY —</div>
              <div style={{fontSize:"0.88rem",color:"rgba(200,220,255,0.78)",lineHeight:1.9,textAlign:"center"}}>
                Storms block your entire path — <b style={{color:"#00e5ff"}}>you MUST jump to survive!</b><br/>
                Standing still means getting hit every time!<br/><br/>
                <b style={{color:"#e0eeff"}}>↑ or SPACE</b> — Jump<br/>
                <b style={{color:"#e0eeff"}}>↑ again mid-air</b> — Double Jump!<br/><br/>
                🌪️ Tornadoes &nbsp; 🪨 Rocks &nbsp; 💨 Wind Walls<br/>
                🌨️ Hail &nbsp; ⚡ Lightning — all blocking your lane!<br/><br/>
                Starts easy — gets brutal fast. Good luck! 💀
              </div>
            </div>
            <button onClick={startGame} style={PLAYBTN}>⚡ START GAME ⚡</button>
            <div style={{fontSize:"0.7rem",color:"rgba(200,220,255,0.22)",letterSpacing:"2px",marginTop:"8px"}}>
              STORM RUNNER • CREATED BY ROWAN
            </div>
          </div>
        )}

        {/* Game Over */}
        {screen==="gameover" && (
          <div style={OVR}>
            <div style={{...BIG,fontSize:"clamp(1.8rem,5.5vw,3rem)"}}>
              {goInfo.score>=3000?"🏆 STORM LEGEND!":goInfo.score>=1200?"⚡ STORM CHASER!":goInfo.score>=400?"🌪️ STORM RUNNER!":"WIPED OUT!"}
            </div>
            <div style={{display:"inline-block",padding:"3px 14px",borderRadius:"20px",fontSize:"0.75rem",
                         fontWeight:700,letterSpacing:"2px",marginBottom:"12px",marginTop:"6px",
                         border:"1px solid rgba(0,229,255,0.45)",color:"#88ccff",background:"rgba(0,229,255,0.08)"}}>
              Made it to Level {goInfo.level}
            </div>
            <div style={{fontFamily:"'Creepster',cursive",fontSize:"3rem",color:"#ffaa00",
                         textShadow:"0 0 20px rgba(255,170,0,0.5)",margin:"6px 0"}}>{goInfo.score}</div>
            <div style={{fontSize:"0.9rem",color:"rgba(200,220,255,0.45)",letterSpacing:"2px",marginBottom:"8px"}}>
              BEST: {goInfo.best}
            </div>
            <div style={{fontSize:"0.95rem",color:"rgba(200,220,255,0.72)",maxWidth:"360px",
                         textAlign:"center",lineHeight:1.65,marginBottom:"22px"}}>
              {kindTips[goInfo.kind]||"The storm was too powerful! Try again!"}
            </div>
            <button onClick={startGame} style={PLAYBTN}>⚡ TRY AGAIN ⚡</button>
            <div style={{fontSize:"0.7rem",color:"rgba(200,220,255,0.22)",letterSpacing:"2px",marginTop:"8px"}}>
              STORM RUNNER • MADE BY ROWAN
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const OVR={position:"absolute",inset:0,display:"flex",flexDirection:"column",
           alignItems:"center",justifyContent:"center",background:"rgba(2,5,16,0.93)",zIndex:20,padding:"20px"};
const BIG={fontFamily:"'Creepster',cursive",fontSize:"clamp(2.5rem,8vw,4.5rem)",
           color:"#00e5ff",textShadow:"0 0 30px rgba(0,229,255,0.6)",
           letterSpacing:"3px",textAlign:"center",lineHeight:1.05,marginBottom:"4px"};
const SUB={fontSize:"clamp(0.85rem,2.5vw,1.1rem)",color:"rgba(200,220,255,0.58)",
           letterSpacing:"2px",marginBottom:"20px",textAlign:"center"};
const HOWBOX={background:"rgba(0,229,255,0.04)",border:"1px solid rgba(0,229,255,0.18)",
              borderRadius:"12px",padding:"16px 22px",marginBottom:"22px",maxWidth:"420px",width:"100%"};
const PLAYBTN={fontFamily:"'Creepster',cursive",fontSize:"1.6rem",letterSpacing:"3px",
               padding:"13px 44px",background:"linear-gradient(135deg,#003a50,#005570)",
               border:"2px solid #00e5ff",borderRadius:"10px",color:"#00e5ff",cursor:"pointer",
               textShadow:"0 0 10px rgba(0,229,255,0.7)",boxShadow:"0 0 30px rgba(0,229,255,0.2)",marginBottom:"10px"};
