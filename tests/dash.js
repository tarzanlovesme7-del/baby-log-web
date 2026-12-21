/* 기록 탭의 식사·잠 요약과 대변 알림 */
const { chromium } = require(process.env.PW || '/home/claude/.npm-global/lib/node_modules/playwright');
const BASE = 'http://localhost:3311';
const R = [];
function check(n, a, e) {
  const ok = JSON.stringify(a) === JSON.stringify(e);
  R.push({ n, ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + n +
    (ok ? '' : '\n        got=' + JSON.stringify(a) + '\n       want=' + JSON.stringify(e)));
}
async function mut(type, payload) {
  const r = await fetch(BASE + '/api/mutate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, payload }),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const st = async () => { const j = await (await fetch(BASE + '/api/state')).json(); return j.data || j; };
const iso = (minAgo) => new Date(Date.now() - minAgo * 60000).toISOString();
const D = (n) => { const d = new Date(); d.setDate(d.getDate() + n);
  const p = (x) => (x < 10 ? '0' : '') + x;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const errs = [];

  /* 깨끗한 바닥에서 시작한다 — 남의 기록이 섞이면 "2시간 전"이 누구의
     2시간인지 알 수 없다 */
  for (const e of (await st()).entries || []) await mut('deleteEntry', { id: e.id, actor: '엄마' });
  for (const k of Object.keys((await st()).weanPlan || {})) await mut('deleteWeanDay', { date: k, actor: '엄마' });
  /* 재료 사전이 비어 있으면 띠에 id가 그대로 찍힌다. 실제 앱은 첫 실행 때
     씨앗을 심어 두므로, 테스트도 같은 조건에서 본다. */
  for (const [id, ko] of Object.entries({"pgyo": "쌀오트밀죽", "pgl": "현미죽", "beef": "소고기", "zucchini": "애호박", "chicken": "닭고기", "broccoli": "브로콜리", "egg": "달걀", "carrot": "당근"})) await mut('setWeanIng', { actor: '엄마', id, ko });

  const open = async () => {
    const p = await b.newPage({ viewport: { width: 390, height: 900 } });
    p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|404/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.addInitScript(() => {
      localStorage.setItem('bbl_author', '엄마');
      localStorage.setItem('bbl_lang', 'ko');
    });
    await p.goto(BASE + '/');
    await p.waitForTimeout(2600);
    return p;
  };
  const cell = (p, k) => p.evaluate(key => {
    const el = document.querySelector('#dash4 [data-d4="' + key + '"]');
    if (!el) return null;
    const pick = s => { const x = el.querySelector(s); return x ? x.textContent.trim() : ''; };
    return { lab: pick('.d4-lab'), big: pick('.d4-big'), sub: pick('.d4-sub'),
             urgent: el.classList.contains('urgent') };
  }, k);
  let p = await open();
  check('칸이 둘이다', await p.evaluate(() => document.querySelectorAll('#dash4 .d4').length), 2);
  check('순서는 식사 · 잠',
    await p.evaluate(() => [...document.querySelectorAll('#dash4 .d4')].map(e => e.dataset.d4)),
    ['feed', 'sleep']);
  check('다음 식사와 수면 상태를 보여준다',
    await p.evaluate(() => [...document.querySelectorAll('#dash4 .d4-lab')]
      .map(e => e.textContent.replace(/[^가-힣 ]/g, '').trim())),
    ['다음 수유', '깬 지']);
  check('기록이 없으면 잠은 줄표', (await cell(p, 'sleep')).big, '—');
  check('기록이 없으면 대변 알림이 없다', await p.isHidden('#stool-notice'), true);
  await p.close();

  // ═══ 2. 잠 — 큰 글씨는 깬 뒤로, 작은 글씨는 얼마나 잤나 ═══
  await mut('addEntry', { type: 'sleep', start: iso(60), end: iso(7), by: '내니' });
  p = await open();
  let c = await cell(p, 'sleep');
  check('마지막 잠이 끝난 뒤로 센다', c.big, '7분');
  check('...작은 글씨는 그 잠의 길이', c.sub, '직전 수면 53분');
  /* 두 줄로 접히면 그 칸만 높아져서 두 칸의 밑선이 어긋난다 */
  check('...작은 글씨는 한 줄에 들어간다',
    await p.evaluate(() => [...document.querySelectorAll('#dash4 .d4-sub')]
      .map(e => Math.round(e.getBoundingClientRect().height))
      .filter(h => h > 26)), []);
  await p.close();

  /* 진행 중인 잠 = end가 start와 같은 기록 */
  const t0 = iso(32);
  await mut('addEntry', { type: 'sleep', start: t0, end: t0, by: '내니' });
  p = await open();
  c = await cell(p, 'sleep');
  check('자고 있으면 잠든 뒤로 센다', c.big, '32분째');
  check('...자는 중 라벨', c.lab, '자는 중');
  check('...잠들기 시작한 시각', /\d{1,2}:\d{2}부터$/.test(c.sub), true);
  await p.close();
  for (const e of (await st()).entries || []) {
    if (e.type === 'sleep' && e.start === t0) await mut('deleteEntry', { id: e.id, actor: '엄마' });
  }

  // ═══ 3. 소변은 대변 알림을 초기화하지 않는다 ═══
  await mut('addEntry', { type: 'diaper', diaper: 'dirty', start: iso(1500), author: '내니' });
  await mut('addEntry', { type: 'diaper', diaper: 'wet', start: iso(13), author: '내니' });
  p = await open();
  check('25시간 지난 대변 기록을 알린다', await p.isVisible('#stool-notice'), true);
  check('경과 시간', (await p.textContent('#stool-notice')).includes('25시간'), true);
  await p.close();
  await mut('addEntry', { type: 'diaper', diaper: 'both', start: iso(2), author: '내니' });
  p = await open();
  check('대소변 기록 후 알림이 사라진다', await p.isHidden('#stool-notice'), true);
  await p.close();

  // ═══ 4. 수유 — 큰 글씨는 남은 시간, 작은 글씨는 그 시각 ═══
  p = await open();
  c = await cell(p, 'feed');
  check('수유 칸이 값을 말한다', /(후|지금|지났어요|완료|ml|—)/.test(c.big), true);
  if (/후$/.test(c.big)) check('...작은 글씨는 그 시각', /\d{1,2}:\d{2}/.test(c.sub), true);

  // ═══ 5. 칸을 넘지 않는다 ═══
  const fit = await p.evaluate(() => {
    const row = document.getElementById('dash4');
    const bad = [];
    row.querySelectorAll('.d4').forEach((el, i) => {
      const r = el.getBoundingClientRect();
      el.querySelectorAll('.d4-big, .d4-sub, .d4-lab').forEach(x => {
        const bb = x.getBoundingClientRect();
        if (bb.right > r.right + 0.5 || bb.left < r.left - 0.5) bad.push(i + ':' + x.className);
      });
    });
    return { bad, overflow: row.getBoundingClientRect().width > 390.5 };
  });
  check('칸 안의 글자가 칸을 넘지 않는다', fit.bad, []);
  check('줄 전체가 화면을 넘지 않는다', fit.overflow, false);

  /* 라벨과 값은 빠른기록의 '분유'(14px)보다 작아지지 않는다 */
  check('대시보드 라벨·값은 빠른기록 라벨보다 작지 않다',
    await p.evaluate(() => {
      const base = parseFloat(getComputedStyle(document.querySelector('.qa-label')).fontSize);
      return [...document.querySelectorAll('#dash4 .d4-lab, #dash4 .d4-big')]
        .map(e => parseFloat(getComputedStyle(e).fontSize)).filter(v => v < base);
    }), []);
  /* 둘째 줄은 일부러 더 작다(회색·얇게). 대신 앱에 이미 있는 가장 작은
     크기(--fs-micro 12px)보다 더 내려가지는 않는다 — 거기부터는 이 화면에
     없던 글자 크기를 새로 만드는 일이다. */
  check('...둘째 줄은 12px보다 작지 않고 큰 글씨보다 작다',
    await p.evaluate(() => {
      const sub = [...document.querySelectorAll('#dash4 .d4-sub')]
        .map(e => parseFloat(getComputedStyle(e).fontSize));
      const big = parseFloat(getComputedStyle(document.querySelector('#dash4 .d4-big')).fontSize);
      return sub.every(v => v >= 12 && v < big);
    }), true);
  check('...둘째 줄은 회색이고 얇다', await p.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('#dash4 .d4-sub'));
    const d = document.createElement('div'); d.style.color = 'var(--muted)';
    document.body.appendChild(d); const want = getComputedStyle(d).color; d.remove();
    return cs.color === want && Number(cs.fontWeight) <= 400;
  }), true);
  check('...둘째 줄이 한 줄에 선다', await p.evaluate(() => {
    return [...document.querySelectorAll('#dash4 .d4-sub')].every(e => {
      const lh = parseFloat(getComputedStyle(e).lineHeight);
      return e.getBoundingClientRect().height < lh * 1.6;
    });
  }), true);
  /* 크기는 가장 긴 값에 맞춰 함께 줄어든다 — 둘이 언제나 같은 크기여야 하고,
     빠른기록 라벨(14px)보다 작아지면 안 된다. */
  const bigSizes = await p.evaluate(() => [...new Set([...document.querySelectorAll('#dash4 .d4-big')]
    .map(e => getComputedStyle(e).fontSize))]);
  check('두 칸의 큰 글씨는 모두 같은 크기다', bigSizes.length, 1);
  check('...그리고 15px보다 작지 않다', parseFloat(bigSizes[0]) >= 15, true);
  await p.close();

  // ═══ 6. 이유식 띠는 걷혔다 (2026-12-10) ═══
  /* 먹인 식단은 기록 줄의 상자에서 보이고(.e-meal-summary), 이유식 화면은
     아래 탭 줄의 '이유식'으로 들어간다. 띠가 다시 살아나면 안 된다. */
  for (const k of Object.keys((await st()).weanPlan || {}))
    await mut('deleteWeanDay', { date: k, actor: '엄마' });
  await mut('setWeanDay', { actor: '엄마', date: D(0), meals: [
    { name: '아침', base: [{ ing: 'pgyo', g: 40 }], tops: [{ ing: 'beef', g: 10 }] },
    { name: '점심', base: [{ ing: 'pgl', g: 60 }],
      tops: [{ ing: 'chicken', g: 15 }, { ing: 'broccoli', g: 15 }] }] });
  p = await open();
  check('식단이 있어도 기록 화면 맨 위에 이유식 띠가 없다',
    await p.evaluate(() => !document.getElementById('wean-row')), true);
  await p.click('.tab-btn[data-tab="wean"]'); await p.waitForTimeout(900);
  check('이유식은 아래 탭 줄에서 열린다',
    await p.evaluate(() => !document.getElementById('tab-wean').hidden), true);
  await p.close();

  check('콘솔 에러 없음', errs, []);
  await b.close();
  const bad = R.filter(r => !r.ok).length;
  console.log('\n' + (R.length - bad) + '/' + R.length + (bad ? '  ❌ ' + bad + ' FAIL' : '  ✅'));
  process.exit(bad ? 1 : 0);
})();
