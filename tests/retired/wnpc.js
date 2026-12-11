/* 단백질 베이스죽 — '첫 재료'는 죽 속까지 센다 (2026-11-29).

   베이스죽이 '무애호박닭고기오트밀죽' 같은 단백질 죽이 되면서 새 단백질·잡곡이
   죽 안에 들어간다. 죽 이름 하나를 재료로 세면 (1) 새 죽마다 '첫 재료'가 뜨고
   (2) 정작 처음인 닭고기는 안 뜬다. 그리고 그녀가 원한 띠 모양:
       아침  콜라비 첫 재료
             브로콜리감자닭고기수수죽 아보카도 토마토 양파 파프리카
   — 죽은 이름 그대로(든 재료가 다 보이게), 처음인 것은 위 줄에. */
const { chromium } = require(process.env.PW || '/home/claude/.npm-global/lib/node_modules/playwright');
const BASE = 'http://localhost:3311';
const R = [];
function check(n, a, e) { const ok = JSON.stringify(a) === JSON.stringify(e); R.push({ n, ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        got=' + JSON.stringify(a) + '\n       want=' + JSON.stringify(e))); }
async function mut(t,p){ const r = await fetch(BASE+'/api/mutate',{ method:'POST',
  headers:{'Content-Type':'application/json'}, body: JSON.stringify({type:t,payload:p}) });
  if (!r.ok) console.log('!! ' + t + ' ' + (await r.text()).slice(0,160)); }
const st = async () => { const j = await (await fetch(BASE+'/api/state')).json(); return j.data||j; };
const p2 = n => (n<10?'0':'')+n;
const ds = d => d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const add = n => { const d=new Date(); d.setDate(d.getDate()+n); return ds(d); };
const T = (...v) => v.map(i=>({ing:i,g:10}));

(async () => {
  const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--no-sandbox'] });
  const errs = [];
  const p = await b.newPage({ viewport:{ width:390, height:900 } });
  p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(()=>{ localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang','ko'); });

  const s0 = await st();
  for (const k of Object.keys(s0.weanPlan||{})) await mut('deleteWeanDay',{ date:k, actor:'엄마' });
  for (const [id,ko,vi] of [['r_rice','쌀','gạo'],['r_oat','오트밀','yến mạch'],['r_millet','차조','kê nếp'],
      ['beef','소고기','thịt bò'],['chicken','닭고기','thịt gà'],['onion','양파','hành tây'],['radish','무','củ cải'],
      ['zucchini','애호박','bí ngòi'],['carrot','당근','cà rốt'],['kohlrabi','콜라비','su hào'],['egg','달걀','trứng']])
    await mut('setWeanRaw',{ actor:'엄마', id, ko, vi });
  await mut('setWeanIng',{ actor:'엄마', id:'pc_beef', ko:'양파소고기오트밀죽', vi:'cháo bò', cubeG:45, isBase:true, raw:['r_rice','r_oat','beef','onion'] });
  await mut('setWeanIng',{ actor:'엄마', id:'pc_beef_j', ko:'양파소고기차조죽', vi:'cháo bò kê', cubeG:45, isBase:true, raw:['r_rice','r_millet','beef','onion'] });
  await mut('setWeanIng',{ actor:'엄마', id:'pc_chk', ko:'무애호박닭고기오트밀죽', vi:'cháo gà', cubeG:45, isBase:true, raw:['r_rice','r_oat','chicken','radish','zucchini'] });
  await mut('setWeanIng',{ actor:'엄마', id:'pc_egg', ko:'달걀오트밀죽', vi:'cháo trứng', cubeG:45, isBase:true, raw:['r_rice','r_oat','egg'] });
  await mut('setWeanIng',{ actor:'엄마', id:'egg_whole', ko:'달걀 (전란)', vi:'trứng', cubeG:10, isBase:false, raw:['egg'] });
  for (const [id,ko] of [['zucchini','애호박'],['carrot','당근'],['kohlrabi','콜라비']])
    await mut('setWeanIng',{ actor:'엄마', id, ko, vi:ko, cubeG:10, isBase:false, raw:[id] });

  /* 어제: 소고기죽 + 애호박 / 오늘: 닭고기죽(닭고기·무 처음) + 애호박·당근(당근 처음),
     점심 소고기죽 + 콜라비(처음)·애호박 / 내일: 잡곡만 바뀐 소고기죽(차조 처음) */
  await mut('setWeanDay',{ date:add(-1), actor:'엄마', meals:[{ name:'아침', base:[{ing:'pc_beef',g:90}], tops:T('zucchini','egg_whole') }] });
  await mut('setWeanDay',{ date:add(0), actor:'엄마', meals:[
    { name:'아침', base:[{ing:'pc_chk',g:90}], tops:T('zucchini','carrot') },
    { name:'점심', base:[{ing:'pc_beef',g:90}], tops:T('kohlrabi','zucchini') },
    { name:'저녁', base:[{ing:'pc_egg',g:90}], tops:T('zucchini') }] });
  await mut('setWeanDay',{ date:add(1), actor:'엄마', meals:[{ name:'아침', base:[{ing:'pc_beef_j',g:90}], tops:T('carrot') }] });

  await p.goto(BASE + '/'); await p.waitForTimeout(2500);
  const band = await p.evaluate(() => [...document.querySelectorAll('#wn-meals .wn-meal-content')].map(c => ({
    first: [...c.querySelectorAll('.wn-first > span:not(.wn-new)')].map(x => x.textContent.trim()),
    rest: [...c.querySelectorAll('.wn-ingredient')].map(x => x.textContent.replace('·','').trim()) })));
  check('아침: 죽 속 처음 재료(닭고기·무)와 처음 토핑(당근)이 첫 재료 줄에', band[0] && band[0].first.sort(), ['닭고기','당근','무'].sort());
  check('아침: 죽은 이름 그대로, 처음인 토핑은 아랫줄에서 빠짐', band[0] && band[0].rest, ['무애호박닭고기오트밀죽','애호박']);
  check('점심: 콜라비만 첫 재료 — 어제 먹은 소고기죽은 첫 재료 아님', band[1] && band[1].first, ['콜라비']);
  check('점심: 소고기죽 이름 + 애호박', band[1] && band[1].rest, ['양파소고기오트밀죽','애호박']);

  check('저녁: 어제 전란(=달걀)을 먹었으니 달걀죽 속 달걀은 첫 재료 아님', band[2] && band[2].first, []);
  check('저녁: 달걀죽 이름 + 애호박', band[2] && band[2].rest, ['달걀오트밀죽','애호박']);
  /* 내일로 넘겨 본다 — 잡곡만 바뀐 소고기죽은 차조만 첫 재료 */
  const firsts = await p.evaluate((d) => (typeof weanNewOn === 'function') ? weanNewOn(d) : null, add(1));
  if (firsts !== null) check('내일: 잡곡만 바뀐 소고기죽은 차조만 첫 재료', firsts.sort(), ['r_millet']);
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r=>!r.ok).length;
  console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
