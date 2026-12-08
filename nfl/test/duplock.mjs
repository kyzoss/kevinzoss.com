// A dup ranking cannot be rearranged around a game that has already been
// played. Howard (seat 4, four ranks) ranked BAL on Sunday first and NYG on
// Thursday second. It is Saturday: NYG has won outright. He must not be able
// to move NYG up, push it down, or drop the dog above it to let NYG rise -- but
// adding a Sunday dog below it is fine.
import { chromium, devices } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const srv = http.createServer((q,r)=>{ let f=path.join('/home/user/kevinzoss.com/nfl',decodeURIComponent(q.url.split('?')[0]));
  if(f.endsWith('/'))f+='index.html';
  try{const t={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png'}[path.extname(f)]||'text/plain';
    r.writeHead(200,{'Content-Type':t}); r.end(fs.readFileSync(f));}catch{r.writeHead(404);r.end('no');}}).listen(0);
const base=`http://127.0.0.1:${srv.address().port}/`;
const g=(a,h,sp,k,as,hs)=>({id:`${a}@${h}`,away:a,home:h,spread:sp,status:as==null?'pre':'post',awayScore:as??null,homeScore:hs??null,kickoff:k});
const seed={v:1,season:2026,
  players:[{id:'az',name:'Andrew'},{id:'kz',name:'Kevin'},{id:'jv',name:'Jim'},{id:'hz',name:'Howard'}],
  weeks:{1:{games:[g('NYG','DAL',-7,'2026-09-11T00:15Z',24,20), g('BAL','KC',-6,'2026-09-13T20:25Z'),
                   g('TEN','HOU',-8,'2026-09-13T17:00Z'), g('ARI','SF',-9,'2026-09-14T00:20Z')],
    picks:{}, lms:{}, dupPrefs:{ hz:['BAL','NYG'] }}},
  sideBet:{predictions:{},actual:null},adjustments:[],updatedAt:1};
const SAT=Date.parse('2026-09-12T18:00:00Z');
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
const c=await b.newContext({...devices['iPhone 13']});
await c.route(/site\.api\.espn\.com|the-odds-api\.com|a\.espncdn\.com|script\.google\.com|fonts\.g/,r=>r.abort());
await c.addInitScript(([s,t])=>{ localStorage.setItem('pickem:me','hz'); localStorage.setItem('pickem:2026',s);
  const R=Date; class D extends R{constructor(...a){super(...(a.length?a:[t]));} static now(){return t;}} window.Date=D; },[JSON.stringify(seed),SAT]);
const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto(base); await p.waitForTimeout(1200);
const prefs = () => p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('pickem:2026')).weeks[1].dupPrefs.hz));
const choose = async (team, rank) => { await p.evaluate(([t, r]) => { const s=document.querySelector(`select[data-action="dup-rank"][data-team="${t}"]`); s.disabled=false; s.value=String(r); s.dispatchEvent(new Event('change',{bubbles:true})); }, [team, rank]); await p.waitForTimeout(250); };
console.log('NYG select disabled  :', await p.locator('select[data-action="dup-rank"][data-team="NYG"]').isDisabled());
await choose('NYG', 1); console.log('move NYG to 1        :', await prefs());
await choose('NYG', 0); console.log('drop NYG             :', await prefs());
await choose('BAL', 0); console.log('drop BAL above it    :', await prefs());
await choose('TEN', 1); console.log('insert TEN above it  :', await prefs());
await choose('TEN', 3); console.log('add TEN below it     :', await prefs());
console.log('page errors:', errs.length ? errs[0] : 'none');
await b.close(); srv.close();
