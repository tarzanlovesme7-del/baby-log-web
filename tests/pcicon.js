/* 단백질 베이스죽 그림 — 그녀가 그려 온 죽 일곱 장을 **먼저** 쓴다 (2026-11-29).
   이름이 '토마토감자소고기현미죽'처럼 늘어나서 이름 표로는 못 맞추니, 죽에 든
   재료(raw) 중 단백질로 그릇을 고른다. 두부달걀죽은 두부. 옛 소고기 베이스죽
   (pgbeef)도 새 소고기죽 그림. 110 포스터 그림은 이름으로 붙는다. */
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
const today = (()=>{ const d=new Date(); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); })();

/* 이유식 띠는 걷혔다(2026-12-10). 죽 그릇 그림은 이제 식단표 끼니 고치기 화면
   (베이스·토핑 줄)에서 본다 — 끼니마다 열어 그림을 모은다. */
async function planIcons(p){
  await p.click('.tab-btn[data-tab="wean"]'); await p.waitForTimeout(800);
  const n = await p.evaluate(()=>document.querySelectorAll('#wn-body .wr-edit').length);
  let out = [];
  for (let i = 0; i < n; i++){
    await p.evaluate(i=>document.querySelectorAll('#wn-body .wr-edit')[i].click(), i); await p.waitForTimeout(700);
    out = out.concat(await p.evaluate(()=>[...document.querySelectorAll('#fp-weanday-body img.wi')].map(x=>x.getAttribute('src'))));
    await p.click('#fp-weanday-back'); await p.waitForTimeout(500);
  }
  return out;
}

(async () => {
  const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--no-sandbox'] });
  const errs = [];
  const p = await b.newPage({ viewport:{ width:390, height:900 } });
  p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(()=>{ localStorage.setItem('bbl_author','엄마'); localStorage.setItem('bbl_lang','ko'); });
  const s0 = await st();
  for (const k of Object.keys(s0.weanPlan||{})) await mut('deleteWeanDay',{ date:k, actor:'엄마' });
  for (const [id,ko] of [['r_rice','쌀'],['r_oat','오트밀'],['beef','소고기'],['chicken','닭고기'],['tofu','두부'],
      ['egg','달걀'],['flounder','가자미'],['salmon','연어'],['pork','돼지고기'],['radish','무'],['onion','양파'],['cod','대구'],['halibut','광어']])
    await mut('setWeanRaw',{ actor:'엄마', id, ko, vi:ko });
  const P = [['pc_b','양파소고기오트밀죽',['r_rice','r_oat','beef','onion']],
    ['pc_c','무닭고기오트밀죽',['r_rice','r_oat','chicken','radish']],
    ['pc_t','두부달걀오트밀죽',['r_rice','r_oat','tofu','egg']],
    ['pc_e','달걀오트밀죽',['r_rice','r_oat','egg']],
    ['pc_f','가자미무오트밀죽',['r_rice','r_oat','flounder','radish']],
    ['pc_s','양파무연어오트밀죽',['r_rice','r_oat','onion','radish','salmon']],
    ['pc_p','무돼지고기오트밀죽',['r_rice','r_oat','pork','radish']],
    /* 한국에서 먹일 대구죽 (2026-12-10) — 생선 그릇 */
    ['pc_d','대구양파오트밀죽',['r_rice','r_oat','cod','onion']],
    ['pc_h','시금치감자광어흑미죽',['r_rice','r_oat','halibut','onion']],
    ['pgbeef','무양파소고기오트밀죽',['r_rice','r_oat','beef','radish','onion']]];
  for (const [id,ko,raw] of P) await mut('setWeanIng',{ actor:'엄마', id, ko, vi:ko, cubeG:45, isBase:true, raw });
  await mut('setWeanIng',{ actor:'엄마', ko:'아몬드', vi:'hạnh nhân', cubeG:10 });
  await mut('setWeanIng',{ actor:'엄마', ko:'들기름', vi:'dầu tía tô', cubeG:10 });
  const ings = (await st()).weanIngs, idOf = ko => (ings.filter(x=>x.ko===ko)[0]||{}).id;
  await mut('setWeanDay',{ date: today, actor:'엄마', meals:[{ name:'아침',
    base: P.map(([id])=>({ ing:id, g:10 })), tops:[{ ing:idOf('아몬드'), g:5 },{ ing:idOf('들기름'), g:1 }] }] });
  await p.goto(BASE + '/'); await p.waitForTimeout(2300);
  const srcs = await planIcons(p);
  for (const f of ['beef-porridge','chicken-porridge','tofu-porridge','egg-porridge','flounder-porridge',
                   'salmon-porridge','pork-porridge','almond','perilla-oil'])
    check(f + ' 그림이 붙는다', srcs.indexOf('icons/' + f + '.svg') >= 0, true);
  check('대구죽·광어죽도 생선 그릇 (가자미죽과 합쳐 세 장)', srcs.filter(s=>s==='icons/flounder-porridge.svg').length, 3);
  check('양파무연어죽은 앞의 양파·무가 아니라 연어 그릇', srcs.filter(s=>/onion|radish/.test(s)).length, 0);
  const broken = await p.evaluate(async ()=>{ const out=[];
    for (const i of [...document.querySelectorAll('img.wi')]){ const r = await fetch(i.getAttribute('src')); if (!r.ok) out.push(i.getAttribute('src')); }
    return out; });
  check('붙은 그림 파일이 전부 실제로 있다', broken, []);
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r=>!r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
