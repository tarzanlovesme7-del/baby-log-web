/* 밤잠 띠 버튼 둘 (2026-12-20): "잠깐 깼어요. 완전 깼어요. 이걸로 버튼 두개로 나눠줘."
   잠깐 깼어요 = 밤잠 안의 깸 하나(띠는 그대로), 완전 깼어요 = 밤잠 끝(종료 시각 = 지금, 띠 사라짐).
   완전 깼어요도 되돌리기가 된다. 320px 에서도 버튼이 잘리지 않고 손가락 크기. */
const { chromium } = require(process.env.PW || '/home/claude/.npm-global/lib/node_modules/playwright');
const BASE = 'http://localhost:3311';
const R = [];
function check(n, a, e) { const ok = JSON.stringify(a) === JSON.stringify(e); R.push({ n, ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        got=' + JSON.stringify(a) + '\n       want=' + JSON.stringify(e))); }
async function mut(t,p){ const r = await fetch(BASE+'/api/mutate',{ method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({type:t,payload:p}) }); return r.json(); }
const st = async () => { const j = await (await fetch(BASE+'/api/state')).json(); return j.data||j; };
const wipe = async () => { for (const e of ((await st()).entries || [])) await mut('deleteEntry', { id:e.id, actor:'엄마' }); };
const openNight = async () => { const s = new Date(Date.now() - 2 * 3600e3).toISOString();
  await mut('addEntry', { type:'sleep', start: s, end: s, sleepKind:'night', author:'엄마' });
  return ((await st()).entries || []).find(e => e.type === 'sleep'); };

(async () => {
  await wipe();
  const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--no-sandbox'] });
  const errs = [];
  const page = async (lang, width) => {
    const p = await b.newPage({ viewport:{ width, height:800 } });
    p.on('pageerror', e => errs.push(String(e)));
    await p.addInitScript(l => { localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang', l); }, lang);
    await p.goto(BASE + '/'); await p.waitForTimeout(2200);
    return p;
  };
  const band = p => p.evaluate(() => {
    const row = document.getElementById('sleep-row');
    const vis = row && !row.hidden && row.offsetParent !== null;
    const btns = [...document.querySelectorAll('#sleep-row .sl-wake-btn')].map(x => {
      const r = x.getBoundingClientRect();
      return { t: x.innerText.trim(), h: Math.round(r.height), clipped: x.scrollWidth > x.clientWidth + 1 || r.left < 0 || r.right > innerWidth };
    });
    const lab = document.getElementById('sl-label'), main = document.getElementById('sl-main'), sub = document.getElementById('sl-sub');
    const lr = lab.getBoundingClientRect(), mr = main.getBoundingClientRect();
    return { vis, btns, oneLine: Math.abs(lr.top - mr.top) < 4 && mr.width > 0,
      mainClipped: main.scrollWidth > main.clientWidth + 1 || mr.right > innerWidth,
      sub: sub.hidden || sub.offsetParent === null ? '' : sub.innerText.trim(),
      text: row ? row.innerText : '' };
  });

  /* 1. 버튼 모양 — 한국어·베트남어, 390·320 */
  let e = await openNight();
  for (const [lang, w] of [['ko', 390], ['ko', 320], ['vi', 390], ['vi', 320]]){
    const p = await page(lang, w);
    const r = await band(p);
    const tag = lang + ' ' + w + 'px';
    check(tag + ' · 밤잠 띠가 보인다', r.vis, true);
    check(tag + ' · 버튼 둘', r.btns.map(x => x.t), lang === 'ko' ? ['잠깐 깼어요', '완전 깼어요'] : ['Thức giấc chút', 'Dậy hẳn rồi']);
    check(tag + ' · 잘린 버튼 없음', r.btns.map(x => x.clipped), [false, false]);
    check(tag + ' · 버튼 높이 36~44px (너무 높지 않게)', r.btns.map(x => x.h >= 36 && x.h <= 44), [true, true]);
    check(tag + ' · 자는 중 · 몇 시부터 · 몇 시간째가 한 줄', r.oneLine, true);
    check(tag + ' · ...시각이 안 잘린다', r.mainClipped, false);
    check(tag + ' · 아직 안 깼으면 아무 말도 없다', [r.sub, /아직 안 깼어요|Chưa dậy/.test(r.text)], ['', false]);
    if (lang === 'ko' && w === 390) await p.screenshot({ path: (process.env.SHOT || '/tmp/sleepband') + '.png', clip: { x:0, y:0, width:390, height:330 } });
    await p.close();
  }

  /* 2. 잠깐 깼어요 → 깸 하나, 띠는 그대로 */
  let p = await page('ko', 390);
  await p.click('#sl-wake'); await p.waitForTimeout(1200);
  let s1 = ((await st()).entries || []).find(x => x.id === e.id);
  check('잠깐 깼어요 → 깸 1개 저장', (s1.wakes || []).length, 1);
  check('...밤잠은 안 끝난다', !s1.end || s1.end === s1.start, true);
  const after = await band(p);
  check('...띠는 그대로 보인다', after.vis, true);
  check('...깬 뒤엔 횟수·마지막 시각이 보인다', /밤에 1번 깸 · 마지막 /.test(after.sub), true);

  /* 3. 완전 깼어요 → 종료 시각 = 지금, 띠 사라짐 */
  const t0 = Date.now();
  await p.click('#sl-up'); await p.waitForTimeout(1200);
  check('완전 깼어요 → 띠가 사라진다', (await band(p)).vis, false);
  let s2 = ((await st()).entries || []).find(x => x.id === e.id);
  const endMs = new Date(s2.end).getTime();
  check('...종료 시각이 지금으로 저장', Math.abs(endMs - t0) < 10000, true);
  check('...깸 기록은 남아 있다', (s2.wakes || []).length, 1);
  const toastTxt = await p.$eval('#toast', x => x.innerText);
  check('...알림에 "밤잠 끝" + 되돌리기', /밤잠 끝/.test(toastTxt) && /되돌리기/.test(toastTxt), true);
  const rowTxt = await p.evaluate(id => { const r = document.querySelector('.entry-row[data-id="' + id + '"]'); return r ? r.innerText.replace(/\s+/g, ' ') : ''; }, e.id);
  check('...기록 줄이 밤잠 2시간으로', /밤잠 · 2시간/.test(rowTxt), true);

  /* 4. 되돌리기 → 다시 자는 중 */
  await p.click('#toast .toast-undo'); await p.waitForTimeout(1500);
  check('되돌리기 → 띠가 다시 보인다', (await band(p)).vis, true);
  let s3 = ((await st()).entries || []).find(x => x.id === e.id);
  check('...서버도 종료 시각 비움', !s3.end || s3.end === s3.start, true);
  await p.close();

  /* 5. 다른 폰에서도 — 새로 열면 그대로 자는 중 */
  p = await page('ko', 390);
  check('새로 열어도 자는 중', (await band(p)).vis, true);
  await p.close();

  await wipe();
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r => !r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
