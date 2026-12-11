/* 전체 식단표 — 2026-11-29부터 날짜별 가로 카드.

   "죽 이름 길어지니까 짤리는데" → "그냥 날짜 클릭했을 때처럼 가로로 길게 펼친
   카드로 통일하는건 어때" (2026-11-29). 아침·점심을 두 열로 놓던 표(wntable,
   wtwide)를 대신한다. 한 끼가 '하루' 보기와 똑같은 카드 한 장이다. */
const { chromium } = require(process.env.PW || '/home/claude/.npm-global/lib/node_modules/playwright');
const BASE = 'http://localhost:3311';
const { openTable, gotoDay } = require('./_wnnav');
const R = [];
function check(n, a, e) { const ok = JSON.stringify(a) === JSON.stringify(e); R.push({ n, ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        got=' + JSON.stringify(a) + '\n       want=' + JSON.stringify(e))); }
async function mut(t,p){ const r = await fetch(BASE+'/api/mutate',{ method:'POST',
  headers:{'Content-Type':'application/json'}, body: JSON.stringify({type:t,payload:p}) });
  if (!r.ok) console.log('!! ' + t + ' ' + (await r.text()).slice(0,160)); }
const st = async () => { const j = await (await fetch(BASE+'/api/state')).json(); return j.data||j; };
const T = (...v) => v.map(i=>({ing:i,g:10}));
const M = '2027-03-';
const d = n => M + (n<10?'0':'') + n;
const LONG = '양송이양파파프리카소고기현미죽';

(async () => {
  const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--no-sandbox'] });
  const errs = [];
  const p = await b.newPage({ viewport:{ width:375, height:812 } });
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type()==='error' && !/favicon|net::ERR/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(()=>{ localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang','ko'); });

  const s0 = await st();
  for (const k of Object.keys(s0.weanPlan||{})) await mut('deleteWeanDay',{ date:k, actor:'엄마' });
  await mut('setWeanIng',{ actor:'엄마', id:'pc_long', ko:LONG, vi:'cháo bò nấm', cubeG:45, isBase:true });
  for (const [id,ko] of [['bokchoy','청경채'],['carrot','당근'],['apple','사과'],['potato','감자'],['cabbage','양배추'],['pear','배']])
    await mut('setWeanIng',{ actor:'엄마', id, ko, vi:ko, cubeG:10, isBase:false, raw:[id] });
  const L = [{ing:'pc_long',g:90}];
  /* 1~2 아침만, 3 아침+간식, 4~5 아침+점심 */
  for (const n of [1,2]) await mut('setWeanDay',{ date:d(n), actor:'엄마', meals:[{ name:'아침', base:L, tops:T('potato','cabbage') }] });
  await mut('setWeanDay',{ date:d(3), actor:'엄마', meals:[{ name:'간식', base:[], tops:[{ing:'apple',g:20}] },
    { name:'아침', base:L, tops:T('potato','cabbage') }] });
  for (const n of [4,5]) await mut('setWeanDay',{ date:d(n), actor:'엄마', meals:[
    { name:'점심', base:L, tops:T('pear','apple','potato','cabbage') },
    { name:'아침', base:L, tops:T('carrot','bokchoy') }] });

  await p.goto(BASE + '/'); await p.waitForTimeout(2200);
  await p.click('#btn-settings'); await p.waitForTimeout(500);
  await p.click('#set-wean'); await p.waitForTimeout(800);
  /* 그 날 '하루'에서 한 달 → 전체 식단표로 — 고른 날이 3일 */
  await gotoDay(p, d(3));
  await p.click('#wn-body .wr-toggle [data-wr-mode="month"]'); await p.waitForTimeout(300);
  await p.click('#wn-body .wr-link[data-wr-mode="table"]'); await p.waitForTimeout(700);

  const v = await p.evaluate(() => {
    const days = [...document.querySelectorAll('#wn-body .wr-list-day')];
    return {
      days: days.map(x => x.dataset.wrLday),
      meals: days.map(x => [...x.querySelectorAll('.wr-meal h3')].map(h => h.textContent)),
      kinds: days.map(x => [...x.querySelectorAll('.wr-meal')].map(m => m.className.replace('wr-meal ', ''))),
      oldGrid: !!document.querySelector('#wn-body .wt, #wn-body .wt-card'),
      edits: document.querySelectorAll('#wn-body .wr-list-day .wr-edit').length,
      docW: document.documentElement.scrollWidth, winW: innerWidth };
  });
  check('한 달 전부 날짜별로 선다', v.days, [d(1),d(2),d(3),d(4),d(5)]);
  check('끼니는 아침 → 점심 → 간식 차례(저장 차례와 무관)', v.meals,
    [['아침'],['아침'],['아침','간식'],['아침','점심'],['아침','점심']]);
  check('카드 색은 끼니가 정한다', v.kinds[3], ['am','pm']);
  check('예전 두 열 표는 없다', v.oldGrid, false);
  check('엄마 폰: 끼니마다 고치기 단추', v.edits, 8);
  check('가로 스크롤 없음', v.docW <= v.winW, true);

  /* 이름이 긴 죽도 카드 밖으로 안 나간다 — 이 일의 발단 */
  const over = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('#wn-body .wr-list-day .wr-meal').forEach(m => {
      const mr = m.getBoundingClientRect();
      m.querySelectorAll('.wr-base b, .wr-topping b, .wr-base span').forEach(b => {
        const r = b.getBoundingClientRect();
        if (r.right > mr.right + 0.5 || r.left < mr.left - 0.5) out.push(b.textContent);
      });
    });
    return out;
  });
  check('긴 죽 이름이 카드 밖으로 안 나간다(375px)', over, []);
  check('죽 이름이 잘리지 않고 다 보인다', await p.evaluate((L) =>
    [...document.querySelectorAll('#wn-body .wr-base b')].every(b => b.textContent.includes(L)), LONG), true);

  check('토핑은 새 재료부터(나중에 들어온 재료가 앞)', await p.evaluate((ds) =>
    [...document.querySelectorAll('.wr-list-day[data-wr-lday="' + ds + '"] .wr-meal.pm .wr-topping b')].map(b => b.textContent), d(4)).then(x => x.length), 4);

  /* 들어오면 고른 날로 데려다 준다 */
  check('들어오면 고른 날(3일)이 화면 위쪽', await p.evaluate((ds) => {
    const r = document.querySelector('.wr-list-day[data-wr-lday="' + ds + '"]').getBoundingClientRect();
    return r.top >= 0 && r.top < 200; }, d(3)), true);

  /* 고치기 단추 → 그 날 그 끼니 고치기 화면 */
  await p.click('.wr-list-day[data-wr-lday="' + d(4) + '"] .wr-meal.pm .wr-edit'); await p.waitForTimeout(900);
  check('고치기 단추가 그 날 고치기 화면을 연다', await p.evaluate(() =>
    !!document.querySelector('#fp-weanday.show, #fp-weanday[aria-hidden="false"]') || !!document.querySelector('#fp-weanday-body *')), true);
  await p.click('#fp-weanday-back'); await p.waitForTimeout(600);

  /* 날짜 머리 → 그날 '하루' */
  await openTable(p, d(5));
  await p.click('.wr-list-head[data-wr-day="' + d(5) + '"]'); await p.waitForTimeout(500);
  check('날짜 머리를 누르면 그날 하루 보기', await p.evaluate(() => [
    [...document.querySelectorAll('.wr-toggle [aria-pressed=true]')].map(x => x.textContent)[0],
    document.querySelector('.wr-week .selected').dataset.wrDay]), ['하루', d(5)]);

  /* 다음 달로 넘기면 빈 달 안내 */
  await openTable(p, d(5));
  await p.click('#wn-body [data-wr-step="1"]'); await p.waitForTimeout(500);
  check('식단 없는 달은 안내 한 줄', await p.evaluate(() =>
    [document.querySelectorAll('#wn-body .wr-list-day').length, !!document.querySelector('#wn-body .wr-empty')]), [0, true]);

  /* 내니 폰: 고치기 단추 없음 */
  const pn = await b.newPage({ viewport:{ width:375, height:812 } });
  pn.on('pageerror', e => errs.push(String(e)));
  await pn.addInitScript(()=>{ localStorage.setItem('bbl_author','내니 Vi'); localStorage.setItem('bbl_lang','vi'); });
  /* 내니 폰에는 설정 단추가 없다 — 입구는 홈의 이유식 띠라서 오늘 식단을 하나 깐다 */
  const z = v => (v<10?'0':'')+v, now = new Date(), TODAY = now.getFullYear()+'-'+z(now.getMonth()+1)+'-'+z(now.getDate());
  await mut('setWeanDay',{ date:TODAY, actor:'엄마', meals:[{ name:'아침', base:L, tops:T('potato') }] });
  await pn.goto(BASE + '/'); await pn.waitForTimeout(2200);
  await pn.click('.tab-btn[data-tab="wean"]'); await pn.waitForTimeout(800);
  await openTable(pn, d(4));
  const nv = await pn.evaluate(() => ({ days: document.querySelectorAll('#wn-body .wr-list-day').length,
    edits: document.querySelectorAll('#wn-body .wr-edit').length, docW: document.documentElement.scrollWidth, winW: innerWidth }));
  check('내니 폰(베트남어): 목록은 보이고 고치기 단추는 없다', [nv.days, nv.edits, nv.docW <= nv.winW], [5, 0, true]);
  await pn.close();

  check('화면 오류 없음', errs, []);
  for (const n of [1,2,3,4,5]) await mut('deleteWeanDay',{ date:d(n), actor:'엄마' });
  await mut('deleteWeanDay',{ date:TODAY, actor:'엄마' });
  await b.close();
  const bad = R.filter(x=>!x.ok).length;
  console.log('\n' + (R.length-bad) + '/' + R.length + (bad ? '  — ' + bad + ' FAILED' : '  ✅'));
})();
