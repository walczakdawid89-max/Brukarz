// Full playable Tetris using the user's uploaded background.
// Features: desktop + mobile controls, crush-shards effect, level, next piece, WebAudio crush sound.
const IMG_W = 1024, IMG_H = 1536;
const FIELD = { x1: 52, x2: 534, y1: 392, y2: 1200 }; // aligned to uploaded image
const COLS = 10, ROWS = 20;

const board = document.getElementById('board');
const ctx = board.getContext('2d');
const bg = document.getElementById('bg');
const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const nextCanvas = document.getElementById('next');
const nctx = nextCanvas.getContext('2d');

let scale=1, cell=0, offsetX=0, offsetY=0;
let grid, current, nextPiece, score=0, level=1, linesThisLevel=0;
let dropInterval=700, lastDrop=0, paused=false;
let shards=[];
let audioCtx=null;
function ensureAudio(){ if(!audioCtx) audioCtx = new (window.AudioContext||window.webkitAudioContext)(); }
function playCrush(){ ensureAudio(); const dur=0.18; const buf=audioCtx.createBuffer(1,Math.floor(audioCtx.sampleRate*dur),audioCtx.sampleRate); const d=buf.getChannelData(0); for(let i=0;i<d.length;i++) d[i] = (Math.random()*2-1)*(1 - i/d.length); let s=audioCtx.createBufferSource(); s.buffer=buf; let f=audioCtx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=750; let g=audioCtx.createGain(); g.gain.value=0.7; g.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+dur); s.connect(f); f.connect(g); g.connect(audioCtx.destination); s.start(); }

const SHAPES = { I:[[1,1,1,1]], J:[[1,0,0],[1,1,1]], L:[[0,0,1],[1,1,1]], O:[[1,1],[1,1]], S:[[0,1,1],[1,1,0]], T:[[0,1,0],[1,1,1]], Z:[[1,1,0],[0,1,1]]};
const TYPES = Object.keys(SHAPES);
function rand(a){return a[Math.floor(Math.random()*a.length)];}
function newPiece(){ const type=rand(TYPES); const shape=SHAPES[type].map(r=>r.slice()); return {type,shape,x:Math.floor((COLS-shape[0].length)/2),y:-2}; }

function roundRect(ctx,x,y,w,h,r,fill,stroke){ if(w<2*r) r=w/2; if(h<2*r) r=h/2; ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); if(fill)ctx.fill(); if(stroke)ctx.stroke(); }

function drawStone(g,x,y,size){ const r=size*0.18; g.fillStyle='#6d7f81'; roundRect(g,x,y,size,size,r,true,false); g.fillStyle='#8fa5a7'; roundRect(g,x+size*0.08,y+size*0.08,size*0.84,size*0.84,r*0.7,true,false); g.strokeStyle='rgba(0,0,0,0.45)'; g.lineWidth=size*0.05; roundRect(g,x,y,size,size,r,false,true); g.strokeStyle='rgba(0,0,0,0.25)'; g.lineWidth=Math.max(1,size*0.06); g.beginPath(); g.moveTo(x+size*0.12,y+size*0.65); g.quadraticCurveTo(x+size*0.45,y+size*0.48,x+size*0.82,y+size*0.7); g.stroke(); g.beginPath(); g.moveTo(x+size*0.35,y+size*0.2); g.quadraticCurveTo(x+size*0.55,y+size*0.35,x+size*0.6,y+size*0.55); g.stroke(); }

function reset(){ grid = Array.from({length:ROWS},()=>Array(COLS).fill(0)); score=0; level=1; linesThisLevel=0; dropInterval=700; shards=[]; current=newPiece(); nextPiece=newPiece(); updateHUD(); }

function collide(g,p){ for(let y=0;y<p.shape.length;y++) for(let x=0;x<p.shape[y].length;x++){ if(!p.shape[y][x]) continue; const nx=p.x+x, ny=p.y+y; if(ny<0) continue; if(nx<0||nx>=COLS||ny>=ROWS) return true; if(g[ny][nx]) return true; } return false; }
function merge(g,p){ for(let y=0;y<p.shape.length;y++) for(let x=0;x<p.shape[y].length;x++) if(p.shape[y][x]){ const nx=p.x+x, ny=p.y+y; if(ny>=0) g[ny][nx]=1; } }
function rotate(p){ const m=p.shape, N=m.length, M=m[0].length; const r=Array.from({length:M},(_,y)=>Array.from({length:N},(_,x)=>m[N-1-x][y])); return {...p,shape:r}; }

function spawnShards(row){ const yPix = toPixY(row); const count=18*COLS; for(let i=0;i<count;i++){ shards.push({ x: toPixX(Math.random()*COLS), y: yPix + Math.random()*cell, vx:(Math.random()-0.5)*0.6, vy:-Math.random()*0.9, life:0.8+Math.random()*0.6, r:1+Math.random()*cell*0.12 }); } playCrush(); }
function updateShards(){ const g=0.0025*cell; for(let i=shards.length-1;i>=0;i--){ const s=shards[i]; s.life -= 0.016; s.x += s.vx*cell; s.y += s.vy*cell; s.vy += g; if(s.life<=0||s.y>board.height) shards.splice(i,1); } for(const s of shards){ ctx.globalAlpha = Math.max(0,s.life); ctx.fillStyle='#6d7f81'; ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,Math.PI*2); ctx.fill(); ctx.globalAlpha=1; } }

function levelUp(){ level++; dropInterval = Math.max(120, 700 - (level-1)*60); updateHUD(); }
function clearLines(){ let cleared=0; for(let y=ROWS-1;y>=0;y--){ if(grid[y].every(v=>v)){ grid.splice(y,1); grid.unshift(Array(COLS).fill(0)); spawnShards(y); cleared++; y++; } } if(cleared){ score += [0,100,250,500,800][cleared]; linesThisLevel += cleared; while(linesThisLevel >= 10){ linesThisLevel -= 10; levelUp(); } updateHUD(); } }

function updateHUD(){ scoreEl.textContent = score; levelEl.textContent = level; nctx.clearRect(0,0,nextCanvas.width,nextCanvas.height); const np = nextPiece; const w = np.shape[0].length, h = np.shape.length; const s = Math.min((nextCanvas.width-20)/w,(nextCanvas.height-20)/h); const ox=(nextCanvas.width-w*s)/2, oy=(nextCanvas.height-h*s)/2; for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(np.shape[y][x]) drawStone(nctx, ox + x*s, oy + y*s, s-2); }

function recalc(){ const rect = bg.getBoundingClientRect(); board.width = rect.width; board.height = rect.height; scale = rect.width / IMG_W; offsetX = FIELD.x1 * scale; offsetY = FIELD.y1 * scale; const h = (FIELD.y2 - FIELD.y1) * scale; cell = Math.floor(h / ROWS); }
function toPixX(cx){ return offsetX + cx * cell; } function toPixY(cy){ return offsetY + cy * cell; }

function draw(){ ctx.clearRect(0,0,board.width,board.height); ctx.fillStyle='rgba(65,136,169,0.22)'; ctx.fillRect(offsetX, offsetY, COLS*cell, ROWS*cell); ctx.strokeStyle='rgba(0,0,0,0.08)'; ctx.lineWidth=1; for(let x=0;x<=COLS;x++){ ctx.beginPath(); ctx.moveTo(toPixX(x), offsetY); ctx.lineTo(toPixX(x), toPixY(ROWS)); ctx.stroke(); } for(let y=0;y<=ROWS;y++){ ctx.beginPath(); ctx.moveTo(offsetX, toPixY(y)); ctx.lineTo(toPixX(COLS), toPixY(y)); ctx.stroke(); } for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++) if(grid[y][x]) drawStone(ctx, toPixX(x)+1, toPixY(y)+1, cell-2); const p=current; for(let y=0;y<p.shape.length;y++) for(let x=0;x<p.shape[y].length;x++) if(p.shape[y][x]) drawStone(ctx, toPixX(p.x+x)+1, toPixY(p.y+y)+1, cell-2); updateShards(); }

function step(ts){ if(!paused){ if(!lastDrop) lastDrop = ts; const delta = ts - lastDrop; if(delta > dropInterval){ lastDrop = ts; current.y++; if(collide(grid,current)){ current.y--; merge(grid,current); clearLines(); current = nextPiece; nextPiece = newPiece(); updateHUD(); if(collide(grid,current)){ reset(); } } } } draw(); requestAnimationFrame(step); }

document.addEventListener('keydown', (e)=>{ if(e.repeat) return; switch(e.key){ case 'ArrowLeft':{ const p={...current,x:current.x-1}; if(!collide(grid,p)) current=p; break; } case 'ArrowRight':{ const p={...current,x:current.x+1}; if(!collide(grid,p)) current=p; break; } case 'ArrowDown':{ const p={...current,y:current.y+1}; if(!collide(grid,p)) current=p; break; } case ' ': while(!collide(grid,{...current,y:current.y+1})) current.y++; break; case 'z': case 'Z':{ const r=rotate(current); if(!collide(grid,r)) current=r; else if(!collide(grid,{...r,x:r.x-1})) current={...r,x:r.x-1}; else if(!collide(grid,{...r,x:r.x+1})) current={...r,x:r.x+1}; break; } case 'p': case 'P': paused=!paused; break; } });

const touch = document.getElementById('touch');
function doAct(a){ switch(a){ case 'left':{ const p={...current,x:current.x-1}; if(!collide(grid,p)) current=p; break; } case 'right':{ const p={...current,x:current.x+1}; if(!collide(grid,p)) current=p; break; } case 'drop': while(!collide(grid,{...current,y:current.y+1})) current.y++; break; case 'rotate':{ const r=rotate(current); if(!collide(grid,r)) current=r; else if(!collide(grid,{...r,x:r.x-1})) current={...r,x:r.x-1}; else if(!collide(grid,{...r,x:r.x+1})) current={...r,x:r.x+1}; break; } } }
let hold=null;
touch.addEventListener('touchstart', e=>{ const btn = e.target.closest('button'); if(!btn) return; const act = btn.dataset.act; doAct(act); clearInterval(hold); if(act==='left' || act==='right') hold=setInterval(()=>doAct(act),110); if(act==='drop') hold=setInterval(()=>doAct('drop'),50); });
touch.addEventListener('touchend', ()=>clearInterval(hold));
touch.addEventListener('touchcancel', ()=>clearInterval(hold));

// Gestures on the canvas
let sx=0, sy=0, st=0;
board.addEventListener('touchstart', e=>{ const t=e.changedTouches[0]; sx=t.clientX; sy=t.clientY; st=Date.now(); }, {passive:true});
board.addEventListener('touchend', e=>{ const t=e.changedTouches[0]; const dx=t.clientX-sx, dy=t.clientY-sy, dt=Date.now()-st; const adx=Math.abs(dx), ady=Math.abs(dy); if(adx<8 && ady<8 && dt<250){ doAct('rotate'); return; } if(ady>adx && dy>20){ if(dt<220) doAct('drop'); else { const p={...current,y:current.y+1}; if(!collide(grid,p)) current=p; } } else if(adx>20){ if(dx>0) doAct('right'); else doAct('left'); } }, {passive:true});

window.addEventListener('resize', recalc);
function start(){ recalc(); reset(); requestAnimationFrame(step); }
function unlockAudio(){ ensureAudio(); document.removeEventListener('pointerdown', unlockAudio); }
document.addEventListener('pointerdown', unlockAudio);
if(bg.complete) start(); else bg.onload = start;
