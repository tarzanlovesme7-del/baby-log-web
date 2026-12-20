/* 밤잠 자동판별 기준 (2026-12-20): 저녁 7시~아침 7시에 잠들면 밤잠.
   "밤잠 자동판별 기준을 저녁 7시로 바꿔줘." — 전엔 저녁 8시.
   직접 고른 낮잠/밤잠은 시각과 상관없이 그대로. 날짜 띠의 낮잠·밤잠 합에도 반영되는지. */
const { chromium } = require(process.env.PW || '/home/claude/.npm-global/lib/node_modules/playwright');
const BASE = 'http://localhost:3311';
const R = [];
function check(n, a, e) { const ok = JSON.stringify(a) === JSON.stringify(e); R.push({ n, ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        got=' + JSON.stringify(a) + '\n       want=' + JSON.stringify(e))); }
async function mut(t,p){ return fetch(BASE+'/api/mutate',{ method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({type:t,payload:p}) }); }
const st = async () => { const j = await (await fetch(BASE+'/api/state')).json(); return j.data||j; };
const at = (dd, h, m) => { const d = new Date(); d.setDate(d.getDate() + dd); d.setHours(h, m, 0, 0); return d.toISOString(); };

(async () => {
  for (const e of ((await st()).entries || [])) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  /* 시각마다 수면 기록을 하나씩 — 날짜마다 하나라 행이 섞이지 않게 */
  const cases = [
    [-9, 18, 59, null, '낮잠', '18:59 → 낮잠'],
    [-8, 19, 0, null, '밤잠', '19:00 → 밤잠 (새 기준)'],
    [-7, 19, 30, null, '밤잠', '19:30 → 밤잠 (전엔 낮잠)'],
    [-6, 23, 0, null, '밤잠', '23:00 → 밤잠'],
    [-5, 6, 59, null, '밤잠', '06:59 → 밤잠'],
    [-4, 7, 0, null, '낮잠', '07:00 → 낮잠'],
    [-3, 13, 0, null, '낮잠', '13:00 → 낮잠'],
    [-2, 21, 0, 'nap', '낮잠', '직접 고른 낮잠은 밤 9시여도 낮잠'],
    [-1, 15, 0, 'night', '밤잠', '직접 고른 밤잠은 낮 3시여도 밤잠'],
  ];
  for (const [dd, h, m, kind] of cases){
    const p = { type:'sleep', start: at(dd, h, m), end: at(dd, h, m + 20), author:'엄마' };
    if (kind) p.sleepKind = kind;
    await mut('addEntry', p);
  }
  const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--no-sandbox'] });
  const errs = [];
  const p = await b.newPage({ viewport:{ width:390, height:900 } });
  p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(() => { localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang','ko'); });
  await p.goto(BASE + '/'); await p.waitForTimeout(2400);
  /* 더 보기로 열흘치 다 펼치기 */
  for (let i = 0; i < 3; i++){ const more = await p.$('#log-more:not([hidden]) button, #log-more:not([hidden])'); if (more) { await more.click().catch(()=>{}); await p.waitForTimeout(600); } }
  const groups = await p.evaluate(() => [...document.querySelectorAll('#timeline .day-group')].map(g => ({
    head: g.querySelector('.day-head').innerText.replace(/\s+/g,' '),
    rows: [...g.querySelectorAll('.entry-row, .entry')].map(r => r.innerText.replace(/\s+/g,' ')).join(' | ') })));
  for (const [dd, h, m, kind, want, name] of cases){
    const d = new Date(); d.setDate(d.getDate() + dd);
    const label = (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    const g = groups.find(x => x.head.indexOf(label) === 0);
    const got = g ? (/밤잠 · 20분|밤잠 20분/.test(g.rows) ? '밤잠' : (/낮잠 · 20분|낮잠 20분/.test(g.rows) ? '낮잠' : '?' + g.rows.slice(0, 80))) : 'no-day';
    check(name, got, want);
    if (g) check('...날짜 띠 ' + want + ' 20분', new RegExp(want + ' 20분').test(g.head), true);
  }
  await p.close();
  for (const e of ((await st()).entries || [])) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r => !r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
