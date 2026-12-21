/* 날짜 띠를 접고 펼쳤을 때 두 언어에서 합계와 상세 수치를 확인한다. */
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
      const heads = [...document.querySelectorAll('#timeline button.day-head')];
      const folded = heads.every(h => h.getAttribute('aria-expanded') === 'false' &&
        h.querySelector('.day-details').offsetHeight === 0 && h.querySelector('.day-brief').offsetHeight > 0);
      return { folded, bands: heads.map(h => {
        h.click();
        const details = [...h.querySelectorAll('.day-details')];
        return {
          lines: [...h.children].filter(el => el.offsetHeight > 0).length,
          text: details.map(el => el.textContent.replace(/\s+/g, ' ').trim()),
          clipped: [h, ...details].filter(el => el.scrollWidth > el.clientWidth + 1).length,
          expanded: h.getAttribute('aria-expanded') === 'true' && details.every(el => el.offsetHeight > 0)
        };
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
    check(tag + ' · 이전 날짜는 합계만 보인다', r.folded, true);
    check(tag + ' · 탭하면 날짜·식사·수면을 표시한다', r.bands.every(x => x.expanded && x.lines === 3), true);
    /* 2026-12-20 먹은 총량 = 수유 ml + 이유식 g */
    check(tag + ' · 총량 = 수유 950 + 이유식 249', /(총|Tổng) 1199g/.test(heavy.text.join(' ')), true);
    check(tag + ' · 이유식 없는 날 총량 = 수유', /(총|Tổng) 160g/.test(none.text.join(' ')), true);
    check(tag + ' · 수유·이유식은 한 번만 보인다', (heavy.text.join(' ').match(/(수유|Bú) \d/g) || []).length, 1);
    if (lang === 'ko') check('한국어 식사·수면 상세 순서',
      [/^총 \d+g 수유 .* · 이유식 /.test(heavy.text[0]), /^수면 .*낮잠 .*밤잠 /.test(heavy.text[1])], [true, true]);
  }
  for (const e of ((await st()).entries || [])) await mut('deleteEntry', { id:e.id, actor:'엄마' });
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r => !r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
  process.exitCode = f ? 1 : 0;
})();
