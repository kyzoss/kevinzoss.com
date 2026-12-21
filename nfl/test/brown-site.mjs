// Weeks 13 and 15: a finished game's box score never reached the board from any
// phone, while the same read always worked here. Phones now read it from the
// app's own site first (api/brown, which fetches ESPN on the server), and every
// outcome is written to the board so a failure can be seen from the Sheet.
// Run 1: ESPN is unreachable from the phone but the site answers -> the box
// score lands via the site. Run 2: both fail -> the reason is on the board.
import { chromium, devices } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs'; import path from 'node:path';
const root='/home/user/kevinzoss.com/nfl';
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const g=(a,h,sp,k,st='pre',as=null,hs=null)=>({id:`${a}@${h}`,away:a,home:h,spread:sp,status:st,awayScore:as,homeScore:hs,kickoff:k,espnId:'401'});
const roster=[{id:'1',name:'Deshaun Watson',short:'D. Watson',pos:'QB',number:'4'},
  {id:'2',name:'Quinshon Judkins',short:'Q. Judkins',pos:'RB',number:'10'},
  {id:'3',name:'KC Concepcion',short:'K. Concepcion',pos:'WR',number:'1'},
  {id:'4',name:'Harold Fannin Jr.',short:'H. Fannin Jr.',pos:'TE',number:'44'},
  {id:'5',name:'Andre Szmyt',short:'A. Szmyt',pos:'K',number:'25'}];
const seed={v:1,season:2026,
  players:[{id:'az',name:'Andrew',short:'AZ',color:'#4CC9F0'},{id:'kz',name:'Kevin',short:'KZ',color:'#FF9F1C'},
           {id:'jv',name:'Jim',short:'JV',color:'#B388FF'},{id:'hz',name:'Howard',short:'HZ',color:'#A3E635'}],
  brownsRoster: roster,
  weeks:{2:{games:[g('PIT','CLE',-3,'2026-09-20T17:00Z','pre')],picks:{},lms:{},dupPrefs:{},brown:{},brownStats:{}},
    1:{games:[g('CLE','JAX',-6,'2026-09-13T17:00Z','post',24,17)],
    picks:{},lms:{},dupPrefs:{},brown:{kz:'2',az:'3',jv:'4',hz:'5'},brownStats:{}}},
  sideBet:{predictions:{},actual:null},adjustments:[],updatedAt:1};

// ESPN's real summary shape: machine names in keys, display labels in labels.
const summary={boxscore:{players:[{team:{abbreviation:'CLE'},statistics:[
  {name:'passing',keys:['completions/passingAttempts','passingYards','yardsPerPassAttempt','passingTouchdowns','interceptions'],
   labels:['C/ATT','YDS','AVG','TD','INT'],athletes:[{athlete:{id:'1'},stats:['22/34','249','7.3','2','1']}]},
  {name:'rushing',keys:['rushingAttempts','rushingYards','yardsPerRushAttempt','rushingTouchdowns','longRushing'],
   labels:['CAR','YDS','AVG','TD','LONG'],athletes:[{athlete:{id:'2'},stats:['18','87','4.8','1','24']}]},
  {name:'receiving',keys:['receptions','receivingYards','yardsPerReception','receivingTouchdowns','longReception'],
   labels:['REC','YDS','AVG','TD','LONG'],athletes:[{athlete:{id:'3'},stats:['4','50','12.5','0','19']},
                                                    {athlete:{id:'4'},stats:['3','31','10.3','0','14']}]},
  {name:'kicking',keys:['fieldGoalsMade/fieldGoalAttempts','fieldGoalPct','longFieldGoalMade','extraPointsMade/extraPointAttempts','totalKickingPoints'],
   labels:['FG','PCT','LONG','XP','PTS'],athletes:[{athlete:{id:'5'},stats:['1/2','50.0','41','2/2','5']}]},
]}]}};

const AT=Date.parse('2026-09-16T16:00:00Z');   // Wednesday of week 2
async function run(siteUp) {
  const posts=[];
  const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
  const c=await b.newContext({...devices['iPhone 13']});
  await c.route('**kevinzoss.com/nfl/**', async route=>{
    const u=new URL(route.request().url()); let rel=u.pathname.replace(/^\/nfl\/?/,'')||'index.html';
    if (rel.endsWith('/')) rel+='index.html'; const f=path.join(root,rel);
    try{ await route.fulfill({status:200,contentType:T[path.extname(f)]||'text/plain',body:fs.readFileSync(f)});}catch{await route.fulfill({status:404,body:'no'});}
  });
  // the server function, as Vercel would run it
  await c.route('**kevinzoss.com/nfl/api/brown**', async route=>{
    if (!siteUp) return route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:'ESPN responded 503'})});
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({boxscore:summary.boxscore,header:{competitions:[{status:{type:{completed:true}}}]}})});
  });
  await c.route('**nfl.kevinzoss.com**',r=>r.abort());
  // ESPN itself unreachable from the phone
  await c.route('**site.api.espn.com/**', async route=>{
    if (route.request().url().includes('summary')) return route.abort('connectionreset');
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({events:[]})});
  });
  await c.route(/the-odds-api\.com|a\.espncdn\.com|fonts\.g/,r=>r.abort());
  await c.route('**script.google.com/**', route => {
    if (route.request().method() === 'POST') { const body=JSON.parse(route.request().postData()); posts.push(body);
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,updatedAt:body.updatedAt,state:body.state,version:'claimed-1'})}); }
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({state:seed,updatedAt:1,version:'claimed-1'})});
  });
  await c.addInitScript(([t])=>{ localStorage.setItem('pickem:me','kz');
    const R=Date; class D extends R{constructor(...a){super(...(a.length?a:[t]));} static now(){return t;}} window.Date=D; },[AT]);
  const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('https://kevinzoss.com/nfl/'); await p.waitForTimeout(2500);
  const last = posts.at(-1)?.state?.weeks?.[1] || {};
  await b.close();
  return { stats: Object.keys(last.brownStats||{}).length, tried: last.brownTry?.what || 'nothing recorded', device: last.brownTry?.device || '', errs };
}
const a = await run(true);
console.log('site up, ESPN down  :', a.stats, 'players on the board |', a.tried, '|', a.device);
const z = await run(false);
console.log('both down           :', z.stats, 'players on the board |', z.tried);
console.log('page errors:', [...a.errs, ...z.errs].length ? [...a.errs, ...z.errs][0] : 'none');
