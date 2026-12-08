// The commissioner's pencil on a game row. It called a rowMenu that was never
// written, so tapping it threw and "Edit the score" and "Remove this game" --
// which the stuck-week banner sends you to -- could not be reached. Removing a
// game must also stick: it is remembered as dropped, with everyone's pick on it.
import { chromium, devices } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const srv = http.createServer((q,r)=>{ let f=path.join('/home/user/kevinzoss.com/nfl',decodeURIComponent(q.url.split('?')[0]));
  if(f.endsWith('/'))f+='index.html';
  try{const t={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png'}[path.extname(f)]||'text/plain';
    r.writeHead(200,{'Content-Type':t}); r.end(fs.readFileSync(f));}catch{r.writeHead(404);r.end('no');}}).listen(0);
const base=`http://127.0.0.1:${srv.address().port}/`;
const g=(a,h,sp,k)=>({id:`${a}@${h}`,away:a,home:h,spread:sp,status:'pre',awayScore:null,homeScore:null,kickoff:k});
const seed={v:1,season:2026,
  players:[{id:'az',name:'Andrew'},{id:'kz',name:'Kevin'},{id:'jv',name:'Jim'},{id:'hz',name:'Howard'}],
  weeks:{1:{games:[g('NYJ','BUF',-6,'2026-09-13T17:00Z'), g('KC','DEN',-3,'2026-09-13T20:25Z')],
    picks:{ az:{'NYJ@BUF':'home','KC@DEN':'away'}, kz:{'NYJ@BUF':'away'} }, lms:{}, dupPrefs:{}}},
  sideBet:{predictions:{},actual:null},adjustments:[],updatedAt:1};
const AT=Date.parse('2026-09-12T18:00:00Z');
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
const c=await b.newContext({...devices['iPhone 13']});
await c.route(/site\.api\.espn\.com|the-odds-api\.com|a\.espncdn\.com|script\.google\.com|fonts\.g/,r=>r.abort());
await c.addInitScript(([s,t])=>{ localStorage.setItem('pickem:me','kz'); localStorage.setItem('pickem:2026',s);
  const R=Date; class D extends R{constructor(...a){super(...(a.length?a:[t]));} static now(){return t;}} window.Date=D; },[JSON.stringify(seed),AT]);
const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
p.on('dialog', d => d.accept());
await p.goto(base); await p.waitForTimeout(1200);
await p.locator('[data-row="NYJ@BUF"] [data-action="row-menu"]').first().click(); await p.waitForTimeout(300);
console.log('menu options :', (await p.locator('dialog[open] button, .modal button').allInnerTexts()).map(t=>t.trim()).filter(Boolean).join(' | '));
await p.locator('[data-action="del-game"][data-game="NYJ@BUF"]').first().click(); await p.waitForTimeout(400);
const wk = await p.evaluate(() => JSON.parse(localStorage.getItem('pickem:2026')).weeks[1]);
console.log('games left   :', wk.games.map(x=>x.id).join(','));
console.log('dropped      :', JSON.stringify(wk.dropped));
console.log('picks left   :', JSON.stringify(wk.picks));
console.log('page errors:', errs.length ? errs[0] : 'none');
await b.close(); srv.close();
