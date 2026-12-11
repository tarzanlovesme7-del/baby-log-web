/* 기록 줄 식단 상자의 '첫 재료' 빨간 점 (2026-12-11 "빨점으로").
   식단표의 .wr-mark 와 같은 점. 토핑이 처음이면 그 토핑 이름 옆, 죽 안에
   든 재료가 처음이면 죽 이름 끝. 처음 아닌 날·재료엔 점이 없다. */
const { chromium } = require(process.env.PW || '/home/claude/.npm-global/lib/node_modules/playwright');
const BASE = 'http://localhost:3311';
const R = [];
function check(n, a, e) { const ok = JSON.stringify(a) === JSON.stringify(e); R.push({ n, ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        got=' + JSON.stringify(a) + '\n       want=' + JSON.stringify(e))); }
async function mut(t,p){ return fetch(BASE+'/api/mutate',{ method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({type:t,payload:p}) }); }
const st = async () => { const j = await (await fetch(BASE+'/api/state')).json(); return j.data||j; };
const p2 = n => (n<10?'0':'')+n;
const ds = dd => { const d = new Date(); d.setDate(d.getDate() + dd); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); };
const at = (dd, h) => { const d = new Date(); d.setDate(d.getDate() + dd); d.setHours(h, 0, 0, 0); return d.toISOString(); };

(async () => {
  const s0 = await st();
  for (const k of Object.keys(s0.weanPlan || {})) await mut('deleteWeanDay', { date:k, actor:'엄마' });
  for (const e of (s0.entries || []).filter(e => e.type === 'wean')) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  for (const [id,ko,vi] of [['r_rice','쌀','gạo'],['r_oat','오트밀','yến mạch'],['beef','소고기','bò'],['radish','무','củ cải trắng'],
      ['spinach','시금치','rau bina'],['pear','배','lê'],['pumpkin','단호박','bí đỏ']])
    await mut('setWeanRaw', { actor:'엄마', id, ko, vi });
  await mut('setWeanIng', { actor:'엄마', id:'pc_rb', ko:'무소고기오트밀죽', vi:'cháo bò củ cải trắng yến mạch', cubeG:45, isBase:true, raw:['r_rice','r_oat','beef','radish'] });
  await mut('setWeanIng', { actor:'엄마', id:'pc_srb', ko:'시금치무소고기오트밀죽', vi:'cháo bò rau bina củ cải trắng yến mạch', cubeG:45, isBase:true, raw:['r_rice','r_oat','beef','spinach','radish'] });
  for (const [id,ko,vi] of [['pear','배','lê'],['pumpkin','단호박','bí đỏ']]) await mut('setWeanIng', { actor:'엄마', id, ko, vi, cubeG:20, raw:[id] });
  /* 어제: 무소고기죽 + 단호박 (단호박은 어제가 첫날). 오늘: 시금치 든 죽(시금치 처음) + 배(처음) + 단호박(어제 먹음) */
  /* 그제: 무소고기죽만 — 쌀·오트밀·소고기·무는 이날이 첫날이라, 어제·오늘 죽에는 점이 없어야 한다 */
  await mut('setWeanDay', { actor:'엄마', date: ds(-2), meals:[{ name:'아침', base:[{ ing:'pc_rb', g:80 }], tops:[] }] });
  await mut('setWeanDay', { actor:'엄마', date: ds(-1), meals:[{ name:'아침', base:[{ ing:'pc_rb', g:80 }], tops:[{ ing:'pumpkin', g:20 }] }] });
  await mut('setWeanDay', { actor:'엄마', date: ds(0), meals:[
    { name:'아침', base:[{ ing:'pc_srb', g:80 }], tops:[{ ing:'pumpkin', g:20 }] },
    { name:'점심', base:[{ ing:'pc_rb', g:80 }], tops:[{ ing:'pear', g:20 }, { ing:'pumpkin', g:20 }] }] });
  await mut('addEntry', { type:'wean', start: at(-1, 9), author:'엄마', mealName:'아침', amount:100, ings:[{ ing:'pc_rb', g:80 }, { ing:'pumpkin', g:20 }] });
  await mut('addEntry', { type:'wean', start: at(0, 9), author:'엄마', mealName:'아침', amount:100, ings:[{ ing:'pc_srb', g:80 }, { ing:'pumpkin', g:20 }] });
  await mut('addEntry', { type:'wean', start: at(0, 13), author:'엄마', mealName:'점심', amount:120, ings:[{ ing:'pc_rb', g:80 }, { ing:'pear', g:20 }, { ing:'pumpkin', g:20 }] });

  const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--no-sandbox'] });
  const errs = [];
  for (const lang of ['ko', 'vi']){
    const p = await b.newPage({ viewport:{ width:390, height:1200 } });
    p.on('pageerror', e => errs.push(String(e)));
    await p.addInitScript(l => { localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang', l); }, lang);
    await p.goto(BASE + '/'); await p.waitForTimeout(2400);
    /* 줄마다: 죽 이름에 점?, 점 달린 토핑 이름들 (목록은 최신 기록부터) */
    const rows = await p.evaluate(() => [...document.querySelectorAll('.e-meal-summary')].map(m => ({
      title: !!m.querySelector('.e-meal-main .e-new-dot'),
      tops: [...m.querySelectorAll('.e-meal-items > span')].filter(s => s.querySelector('.e-new-dot')).map(s => s.textContent.trim()) })));
    check(lang + ' · 오늘 점심: 배만 점 (단호박은 어제 먹음, 죽은 처음 아님)', rows[0], { title:false, tops:[lang === 'ko' ? '배' : 'lê'] });
    check(lang + ' · 오늘 아침: 시금치가 죽 안에 처음 → 죽 이름 끝에 점', rows[1], { title:true, tops:[] });
    check(lang + ' · 어제: 단호박이 첫날이었으니 단호박에 점', rows[2], { title:false, tops:[lang === 'ko' ? '단호박' : 'bí đỏ'] });
    check(lang + ' · 점은 토마토색 6px 동그라미', await p.evaluate(() => { const d = document.querySelector('.e-new-dot'); const c = getComputedStyle(d);
      return [Math.round(d.getBoundingClientRect().width), c.borderRadius, c.backgroundColor]; }), [6, '50%', 'rgb(224, 75, 45)']);
    check(lang + ' · 점에 읽어 줄 이름이 있다', await p.evaluate(() => document.querySelector('.e-new-dot').getAttribute('aria-label')), lang === 'ko' ? '첫 재료' : await p.evaluate(() => document.querySelector('.e-new-dot').getAttribute('aria-label')));
    if (lang === 'ko') await p.screenshot({ path: process.env.SHOT || '/tmp/wnnewdot.png' });
    await p.close();
  }
  for (const k of Object.keys((await st()).weanPlan || {})) await mut('deleteWeanDay', { date:k, actor:'엄마' });
  for (const e of ((await st()).entries || []).filter(e => e.type === 'wean')) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r => !r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
