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
  // ═══ 이유식 메모 — 읽기 전용 (2026-12-11) ═══
  {
    const p = await b.newPage({ viewport:{ width:390, height:900 } });
    p.on('pageerror', e => errs.push(String(e)));
    await p.addInitScript(() => { localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang','ko'); });
    await p.goto(BASE + '/'); await p.waitForTimeout(2000);
    await p.click('.tab-btn[data-tab="wean"]'); await p.waitForTimeout(500);
    await p.click('#wn-tabs [data-wn="stats"]'); await p.waitForTimeout(500);
    check('메모가 없으면 빈 안내만', await p.evaluate(() => [
      document.querySelectorAll('#wn-body .wn-memo').length,
      !!document.querySelector('#wn-body .wn-memos .stat-lede')]), [0, true]);
    await p.close();
  }
  for (const e of ((await st()).entries || []).filter(e => e.type === 'wean')) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  /* 사진 넷 — 1x1 PNG를 목업 서버에 올려 둔다 */
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const pids = ['p_' + 'a'.repeat(24), 'p_' + 'b'.repeat(24), 'p_' + 'c'.repeat(24), 'p_' + 'd'.repeat(24)];
  for (const id of pids) await fetch(BASE + '/api/photo', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ id, mime:'image/png', w:1, h:1, data:PNG, thumb:PNG }) });
  for (let i = 0; i < 12; i++)
    await mut('addEntry', { type:'wean', start: at(-i, 9, 30), author:'내니 Vi', mealName:'아침', amount: 120,
      note: 'Zio rất thích ăn bí đỏ ' + i, noteTranslated: '지오는 단호박을 정말 좋아해요 ' + i,
      photos: i === 0 ? pids.map(id => ({ id, w:1, h:1 })) : (i === 1 ? [{ id: pids[0], w:1, h:1 }] : []),
      /* 2026-12-20 메모 옆에 그 끼니 식단(초록 상자) — 첫 기록만 식단을 들고 있다 */
      menu: i === 0 ? '단호박표고소고기현미죽 80g · 배 · 오이' : '' });
  await mut('addEntry', { type:'wean', start: at(0, 14, 0), author:'엄마', mealName:'점심', amount: 130 });       // 메모 없음
  await mut('addEntry', { type:'feed', start: at(0, 15, 0), author:'엄마', amount: 160, note:'분유 메모' });       // 이유식 아님
  for (const lang of ['ko', 'vi']){
    const p = await b.newPage({ viewport:{ width:390, height:900 } });
    p.on('pageerror', e => errs.push(String(e)));
    await p.addInitScript(l => { localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang', l); }, lang);
    await p.goto(BASE + '/'); await p.waitForTimeout(2200);
    await p.click('.tab-btn[data-tab="wean"]'); await p.waitForTimeout(500);
    await p.click('#wn-tabs [data-wn="stats"]'); await p.waitForTimeout(600);
    const m = () => p.evaluate(() => [...document.querySelectorAll('#wn-body .wn-memo')].map(x => ({
      meta: x.querySelector('.wn-memo-meta').textContent.trim(),
      note: x.querySelector('.e-note').textContent.trim(),
      tr: (x.querySelector('.e-note-trans') || {}).textContent || '' })));
    let rows = await m();
    check(lang + ' · 메모 그래프 밑에 선다', await p.evaluate(() => {
      const g = document.getElementById('wean-week7'), c = document.querySelector('#wn-body .wn-memos');
      return !!(g && c && (g.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); }), true);
    check(lang + ' · 처음엔 열 개, 최신부터', [rows.length, rows[0].note, rows[9].note], [10, 'Zio rất thích ăn bí đỏ 0', 'Zio rất thích ăn bí đỏ 9']);
    check(lang + ' · 이유식 메모만 (메모 없는 기록·분유 메모는 빠짐)', await p.evaluate(() =>
      (document.querySelector('#wn-body .wn-memos .stat-badge') || {}).textContent), '12');
    check(lang + ' · 원문과 번역이 같이', rows[0].tr, '지오는 단호박을 정말 좋아해요 0');
    check(lang + ' · 날짜·시각·끼니·누가', lang === 'ko' ? /^\d\d\/\d\d \(.+\) · .+ · 아침 · /.test(rows[0].meta)
      : /^\d\d\/\d\d \(.+\) · .+ · Sáng · /.test(rows[0].meta), true);
    const meal = await p.evaluate(() => [...document.querySelectorAll('#wn-body .wn-memo')].slice(0, 2).map(x => {
      const b = x.querySelector('.e-meal-summary');
      if (!b) return null;
      const n = x.querySelector('.e-note');
      return { main: (b.querySelector('.e-meal-main') || {}).textContent, items: (b.querySelector('.e-meal-items') || {}).textContent,
        before: !!(b.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING),
        bg: getComputedStyle(b).backgroundColor };
    }));
    const recBg = await p.evaluate(() => { const d = document.createElement('div'); d.className = 'e-meal-summary';
      document.getElementById('timeline').appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    check(lang + ' · 메모에 그 끼니 식단 — 초록 상자(죽 + 토핑)', meal[0] && [meal[0].main, meal[0].items, meal[0].before], ['단호박표고소고기현미죽', '배 · 오이', true]);
    check(lang + ' · ...기록 화면 상자와 같은 색', meal[0] && meal[0].bg, recBg);
    check(lang + ' · ...식단 없는 기록엔 상자 없음', meal[1], null);
    check(lang + ' · 읽기 전용 — 메모 줄에 누를 것이 없다', await p.evaluate(() =>
      document.querySelectorAll('#wn-body .wn-memo button, #wn-body .wn-memo input, #wn-body .wn-memo textarea, #wn-body .wn-memo [contenteditable]').length), 0);
    await p.evaluate(() => document.querySelector('#wn-body .wn-memo').click()); await p.waitForTimeout(500);
    check(lang + ' · 눌러도 아무것도 안 열린다', await p.evaluate(() => document.querySelectorAll('.fullpage.show, .sheet.show, .sheet.open').length), 0);
    /* 붙은 사진도 보인다 — 넷이면 둘 + '+2', 하나면 하나, 없으면 없음 */
    check(lang + ' · 사진 섬네일 (넷→둘+2, 하나→하나, 없음→없음)', await p.evaluate(() =>
      [...document.querySelectorAll('#wn-body .wn-memo')].slice(0, 3).map(m =>
        [...m.querySelectorAll('.e-pic')].map(x => x.classList.contains('more') ? x.textContent.trim() : 'img'))),
      [['img','img','+2'], ['img'], []]);
    check(lang + ' · 섬네일 그림이 실제로 뜬다', await p.evaluate(() =>
      [...document.querySelectorAll('#wn-body .wn-memo .e-pic img')].every(i => i.complete && i.naturalWidth > 0)), true);
    await p.click('#wn-body .wn-memo .e-pic.more'); await p.waitForTimeout(700);
    check(lang + ' · 사진을 누르면 그 장부터 전체 화면 (넷 중 셋째)', await p.evaluate(() => {
      const fp = document.getElementById('fp-photo'); return [!!fp && fp.classList.contains('show'),
        document.querySelectorAll('#fp-photo-track .photo-slide').length]; }), [true, 4]);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.evaluate(() => { if (typeof closeFullpage === 'function') closeFullpage('fp-photo');
      else { const b = document.querySelector('#fp-photo .fp-back, #fp-photo [data-close]'); if (b) b.click(); } });
    await p.waitForTimeout(500);
    await p.click('#wn-body [data-wn-memo-more]'); await p.waitForTimeout(500);
    rows = await m();
    check(lang + ' · 더 보기 → 열두 개 다', rows.length, 12);
    check(lang + ' · 다 보이면 더 보기 단추가 없다', await p.evaluate(() => !!document.querySelector('#wn-body [data-wn-memo-more]')), false);
    if (lang === 'ko') await p.screenshot({ path: (process.env.SHOT || '/tmp/wn7.png').replace('.png', '_memo.png'), fullPage: true });
    await p.close();
  }
  for (const e of ((await st()).entries || []).filter(e => e.type === 'wean' || (e.type === 'feed' && e.note === '분유 메모')))
    await mut('deleteEntry', { id:e.id, actor:'엄마' });
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r => !r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
