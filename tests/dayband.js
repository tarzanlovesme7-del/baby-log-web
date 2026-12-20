/* 기록 탭 날짜 띠에 이유식 g (2026-12-11).

   "기록탭 날짜 띠 옆에 수유, 수면, 낮잠, 밤잠 이렇게 있잖아 여기 이유식양도
   추가해야할거 같아. 베트남어 때문에 세줄로 넘어가야 하면 그렇게 해"
   — 윗줄(수유 · 이유식 · 수면)이 칸을 넘으면 수면 합을 둘째 줄로 내려 세 줄.
   띠는 nowrap + 말줄임이라 넘쳐도 줄바꿈으로 안 보이고 숫자가 조용히 잘린다 —
   그래서 '잘린 칸이 없다'를 잰다. */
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
  /* 어제: 무거운 날 — 수유 많고, 이유식 두 끼, 낮잠·밤잠 길게 */
  for (const h of [6, 10, 14, 18, 21]) await mut('addEntry', { type:'feed', start: at(-1, h, 0), author:'엄마', amount: 190 });
  await mut('addEntry', { type:'wean', start: at(-1, 9, 30), author:'엄마', mealName:'아침', amount: 124 });
  await mut('addEntry', { type:'wean', start: at(-1, 14, 30), author:'엄마', mealName:'점심', amount: 125 });
  await mut('addEntry', { type:'sleep', start: at(-1, 11, 0), end: at(-1, 13, 25), author:'엄마' });
  await mut('addEntry', { type:'sleep', start: at(-2, 20, 10), end: at(-1, 6, 40), author:'엄마' });
  /* 그제: 이유식 없는 날 */
  await mut('addEntry', { type:'feed', start: at(-3, 9, 0), author:'엄마', amount: 160 });

  const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--no-sandbox'] });
  const errs = [];
  const look = async (lang, width) => {
    const p = await b.newPage({ viewport:{ width, height:900 } });
    p.on('pageerror', e => errs.push(String(e)));
    await p.addInitScript(l => { localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang', l); }, lang);
    await p.goto(BASE + '/'); await p.waitForTimeout(2400);
    const r = await p.evaluate(() => {
      const tl = document.getElementById('timeline');
      return {
        three: tl.classList.contains('dh-3'), four: tl.classList.contains('dh-4'),
        bands: [...tl.querySelectorAll('.day-head')].map(h => {
          const vis = [...h.children].filter(c => getComputedStyle(c).display !== 'none');
          const tops = [...new Set(vis.map(c => Math.round(c.getBoundingClientRect().top)))];
          return {
            lines: tops.length,
            text: vis.filter(c => c.classList.contains('d-total') || c.classList.contains('d-sleeps')).map(c => c.innerText.replace(/\s+/g, ' ').trim()),
            clipped: [...h.querySelectorAll('.d-total, .d-sleeps')].filter(c => {
              if (getComputedStyle(c).display === 'none' || c.offsetParent === null) return false;
              if (c.scrollWidth > c.clientWidth + 1) return true;
              /* 오른쪽 정렬 줄은 왼쪽으로 넘친다 — 칸이 띠 밖으로 나갔는지도 */
              const hr = h.getBoundingClientRect();
              const r = c.getBoundingClientRect();
              return r.left < hr.left - 1 || r.right > hr.right + 1 ||
                [...c.children].some(k => { const kr = k.getBoundingClientRect(); return kr.width && (kr.left < r.left - 1 || kr.right > r.right + 1); });
            }).length,
            h: Math.round(h.getBoundingClientRect().height) };
        }) };
    });
    if (width === 390) await p.screenshot({ path: (process.env.SHOT || '/tmp/dayband') + '_' + lang + '.png' });
    await p.close();
    return r;
  };

  for (const [lang, width] of [['ko', 390], ['vi', 390], ['ko', 320], ['vi', 320]]){
    const r = await look(lang, width);
    const tag = lang + ' ' + width + 'px';
    const heavy = r.bands[0], none = r.bands[r.bands.length - 1];
    check(tag + ' · 이유식 있는 날 띠에 그날 g', /(이유식|Ăn dặm) 249g/.test(heavy.text.join(' ')), true);
    check(tag + ' · 이유식 없는 날엔 안 적는다', /(이유식|Ăn dặm)/.test(none.text.join(' ')), false);
    check(tag + ' · 잘린 숫자가 없다', r.bands.map(x => x.clipped), r.bands.map(() => 0));
    check(tag + ' · 수면 합은 한 번만 보인다', (heavy.text.join(' ').match(/(수면|Ngủ) \d/g) || []).length, 1);
    check(tag + ' · 띠 높이가 날마다 같다', new Set(r.bands.map(x => x.h)).size, 1);
    check(tag + ' · 줄 수 ' + (2 + (r.three ? 1 : 0) + (r.four ? 1 : 0)), heavy.lines, 2 + (r.three ? 1 : 0) + (r.four ? 1 : 0));
    /* 2026-12-20 먹은 총량 = 수유 ml + 이유식 g */
    check(tag + ' · 총량 = 수유 950 + 이유식 249', /(총|Tổng) 1199g/.test(heavy.text.join(' ')), true);
    check(tag + ' · 이유식 없는 날 총량 = 수유', /(총|Tổng) 160g/.test(none.text.join(' ')), true);
    check(tag + ' · 수유·이유식은 한 번만 보인다', (heavy.text.join(' ').match(/(수유|Bú) \d/g) || []).length, 1);
    if (lang === 'ko' && width === 390){
      check('한국어 390px 은 두 줄 그대로', r.three, false);
      check('...윗줄은 먹은 것(총 · 수유 · 이유식), 아랫줄은 잔 것', [/^총 \d+g · 수유 .* · 이유식 /.test(heavy.text[0]), /^수면 .*낮잠 .*밤잠 /.test(heavy.text[1])], [true, true]);
    }
    if (lang === 'vi' && width === 390) check('베트남어 390px 은 세 줄', r.three, true);
  }
  for (const e of ((await st()).entries || [])) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r => !r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
