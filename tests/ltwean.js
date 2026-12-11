/* 후기 이유식(2027-02~) — 하루 세 끼(아침·점심·저녁) 죽만, 새 재료 그림.
   새우·오징어·문어죽은 해물 그릇이 없어 생선 그릇. 치즈·김은 죽 안 재료로 든다.
   문어는 아직 그림이 없다(그려 오기로) — 빈칸이어도 깨진 그림이 아니면 된다. */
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
  for (const [id,ko] of [['r_rice','쌀'],['r_glut','찹쌀'],['r_quinoa','퀴노아'],['beef','소고기'],['shrimp','새우'],
      ['squid','오징어'],['octopus','문어'],['fish','생선'],['cheese','치즈'],['laver','김'],['enoki','팽이버섯'],
      ['quailegg','메추리알'],['greenbean','그린빈'],['chives','부추'],['kale','케일'],['onion','양파'],['shiitake','표고버섯']])
    await mut('setWeanRaw',{ actor:'엄마', id, ko, vi:ko });
  const P = [['pc_a','표고소고기찹쌀죽(치즈)',['r_rice','r_glut','beef','shiitake','cheese']],
    ['pc_b','오징어양파퀴노아죽',['r_rice','r_quinoa','squid','onion']],
    ['pc_c','문어표고퀴노아죽',['r_rice','r_quinoa','octopus','shiitake']],
    ['pc_d','새우양파퀴노아죽',['r_rice','r_quinoa','shrimp','onion']],
    ['pc_e','양파흰살생선퀴노아죽',['r_rice','r_quinoa','fish','onion']]];
  for (const [id,ko,raw] of P) await mut('setWeanIng',{ actor:'엄마', id, ko, vi:ko, cubeG:45, isBase:true, raw });
  await mut('setWeanDay',{ date: today, actor:'엄마', meals:[
    { name:'아침', base:[{ ing:'pc_a', g:140 }], tops:[] },
    { name:'점심', base:[{ ing:'pc_b', g:140 }], tops:[] },
    { name:'저녁', base:[{ ing:'pc_c', g:140 },{ ing:'pc_d', g:0 },{ ing:'pc_e', g:0 }], tops:[] }] });
  await p.goto(BASE + '/'); await p.waitForTimeout(2300);
  const srcs = await planIcons(p);
  check('치즈 든 소고기죽은 소고기 그릇', srcs.indexOf('icons/beef-porridge.svg') >= 0, true);
  check('오징어·문어·새우·흰살생선죽 네 개 모두 생선 그릇', srcs.filter(s=>s==='icons/flounder-porridge.svg').length, 4);
  const txt = await p.evaluate(()=> (document.querySelector('#wn-body')||{}).innerText || '');
  check('저녁 끼니가 화면에 나온다', /저녁/.test(txt), true);
  const html = await (await fetch(BASE + '/')).text();
  const tbl = html.slice(html.indexOf('var WEAN_ICON_BY_NAME'), html.indexOf('};', html.indexOf('var WEAN_ICON_BY_NAME')));
  const raw = ['치즈','김','팽이버섯','메추리알','그린빈','부추','케일','찹쌀','오징어','문어']
    .map(k => [k, (tbl.match(new RegExp("'" + k + "'\\s*:\\s*'([^']+)'")) || [])[1] || '']);
  check('새 재료 이름 그림 전부 있음 (문어 포함)', raw.filter(x=>!x[1]).map(x=>x[0]), []);
  const broken = await p.evaluate(async ()=>{ const out=[];
    for (const i of [...document.querySelectorAll('img.wi')]){ const r = await fetch(i.getAttribute('src')); if (!r.ok) out.push(i.getAttribute('src')); }
    return out; });
  check('붙은 그림 파일이 전부 실제로 있다', broken, []);
  const octOk = (await fetch(BASE + '/icons/octopus.svg')).ok;
  check('문어 그림 파일이 실제로 있다', octOk, true);
  check('화면 오류 없음', errs, []);
  await b.close();
  const f = R.filter(r=>!r.ok).length; console.log('\n' + (R.length - f) + '/' + R.length + ' passed');
})();
