/* 이유식 탭 > 통계 '지난 7일' — g으로 그린다 (2026-12-11).

   "이유식 통계는 왜 맨날 빈 그래프여?" — 막대가 '먹은 정도'(다 먹음·반…)로만
   그려졌는데 집에서는 그 칸을 안 쓰고 g만 적는다. 그래서 늘 바닥의 회색이었다.
   이제 그날 g을 끼니별로 쌓고, 숫자는 그날 합, 머리에 하루 평균. */
const { chromium } = require(process.env.PW || '/home/claude/.npm-global/lib/node_modules/playwright');
const BASE = 'http://localhost:3311';
const R = [];
function check(n, a, e) { const ok = JSON.stringify(a) === JSON.stringify(e); R.push({ n, ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        got=' + JSON.stringify(a) + '\n       want=' + JSON.stringify(e))); }
async function mut(t,p){ const r = await fetch(BASE+'/api/mutate',{ method:'POST',
  headers:{'Content-Type':'application/json'}, body: JSON.stringify({type:t,payload:p}) }); return r; }
const st = async () => { const j = await (await fetch(BASE+'/api/state')).json(); return j.data||j; };
const at = (dd, h, m) => { const d = new Date(); d.setDate(d.getDate() + dd); d.setHours(h, m, 0, 0); return d.toISOString(); };

(async () => {
  for (const e of ((await st()).entries || []).filter(e => e.type === 'wean')) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  /* 집에서 실제로 적는 모양 그대로 — ate 는 비우고 g만, 끼니 이름 */
  const rows = [[-3,'아침',130],[-3,'점심',140],[-2,'아침',125],[-2,'점심',120],[-1,'아침',124],[-1,'점심',130],[0,'아침',124]];
  for (const [dd, meal, g] of rows)
    await mut('addEntry', { type:'wean', start: at(dd, meal === '아침' ? 9 : 14, 0), author:'엄마', mealName: meal, ate:'', amount: g });
  /* g 없이 먹은 정도만 적은 옛 기록 하나 — 옛 방식으로 작게라도 선다 */
  await mut('addEntry', { type:'wean', start: at(-5, 9, 0), author:'엄마', ate:'half' });

  const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--no-sandbox'] });
  const errs = [];
  for (const lang of ['ko', 'vi']){
    const p = await b.newPage({ viewport:{ width:390, height:900 } });
    p.on('pageerror', e => errs.push(String(e)));
    await p.addInitScript(l => { localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang', l); }, lang);
    await p.goto(BASE + '/'); await p.waitForTimeout(2200);
    await p.click('.tab-btn[data-tab="wean"]'); await p.waitForTimeout(600);
    await p.click('#wn-tabs [data-wn="stats"]'); await p.waitForTimeout(600);
    const w = await p.evaluate(() => [...document.querySelectorAll('#wn-body .wn-mini')].map(m => ({
      lab: m.querySelector('b').textContent.trim(),
      segs: [...m.querySelectorAll('.wn-bar i')].map(i => ({ c: i.className, h: Math.round(i.getBoundingClientRect().height) })) })));
    check(lang + ' · 막대 일곱', w.length, 7);
    check(lang + ' · 숫자는 그날 먹은 g 합', w.map(x => x.lab).slice(3), ['270', '245', '254', '124']);
    check(lang + ' · 이틀 끼니가 둘씩 쌓인다', w.slice(3, 6).map(x => x.segs.map(s => s.c)), [['m0','m1'],['m0','m1'],['m0','m1']]);
    check(lang + ' · 가장 많이 먹은 날이 꽉 찬다(72px 트랙)', w[3].segs.reduce((n, s) => n + s.h, 0) >= 70, true);
    check(lang + ' · 막대가 바닥에 붙은 회색이 아니다', w.slice(3).every(x => x.segs.reduce((n, s) => n + s.h, 0) > 20), true);
    check(lang + ' · g 없는 옛 기록은 먹은 정도로 작게', [w[1].segs.map(s => s.c), w[1].segs[0] && w[1].segs[0].h > 0], [['half'], true]);
    check(lang + ' · 기록 없는 날은 —', w[0].lab, '—');
    check(lang + ' · 하루 평균(오늘 빼고 g 있는 날)', await p.evaluate(() =>
      (document.querySelector('#wn-body .stat-badge') || {}).textContent || ''),
      lang === 'ko' ? '하루 평균 256g' : 'TB 256g/ngày');
    check(lang + ' · 범례에 끼니 둘', await p.evaluate(() =>
      [...document.querySelectorAll('#wn-body .wn-w7-legend span')].map(s => s.textContent.trim())),
      lang === 'ko' ? ['아침', '점심'] : ['Sáng', 'Trưa']);
    if (lang === 'ko') await p.screenshot({ path: process.env.SHOT || '/tmp/wn7.png' });
    await p.close();
  }
  for (const e of ((await st()).entries || []).filter(e => e.type === 'wean')) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r => !r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
