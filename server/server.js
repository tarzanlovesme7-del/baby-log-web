const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const crypto = require('crypto');
const express = require('express');
const db = require('./db');
const photos = require('./photos');
const { applyMutation } = require('./mutations');
const { translateText, hasGoodEngine } = require('./translate');

const app = express();
/* 256kb is generous for a nappy change and far too small for a photograph.
   This parser runs on everything, so it has to step aside for the one route
   that carries a picture — otherwise it rejects the upload at 413 before the
   route's own, larger parser is ever reached. */
const jsonSmall = express.json({ limit: '256kb' });
app.use((req, res, next) => {
  if (req.path === '/api/photo' && req.method === 'POST') return next();
  return jsonSmall(req, res, next);
});

/* ---- gzip, without pulling in a dependency ----
   The whole app is one ~170KB HTML file, and Express sends static files
   uncompressed by default — which on a phone over mobile data is most of the
   wait before anything appears. It never changes between deploys, so it is
   compressed ONCE at boot and served from memory with an ETag, making a
   repeat visit a 304 with no body at all. */
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const INDEX_PATH = path.join(PUBLIC_DIR, 'index.html');
const indexRaw = fs.readFileSync(INDEX_PATH);
const indexGz = zlib.gzipSync(indexRaw, { level: 9 });
const indexTag = '"' + crypto.createHash('sha1').update(indexRaw).digest('hex').slice(0, 16) + '"';

function sendIndex(req, res) {
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('ETag', indexTag);
  // revalidate every load: a deploy must reach the phones immediately, and
  // revalidation costs one 304 rather than the whole file
  res.set('Cache-Control', 'no-cache');
  if (req.headers['if-none-match'] === indexTag) return res.status(304).end();
  if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    res.set('Content-Encoding', 'gzip');
    res.set('Vary', 'Accept-Encoding');
    return res.end(indexGz);
  }
  res.end(indexRaw);
}

/* API responses grow with the log, so they get the same treatment — done by
   wrapping res.json rather than per-route, so nothing can be forgotten. */
app.use((req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body) => {
    const text = JSON.stringify(body);
    if (text.length < 1024 || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      return json(body);
    }
    const buf = zlib.gzipSync(Buffer.from(text, 'utf8'));
    res.set('Content-Type', 'application/json; charset=utf-8');
    res.set('Content-Encoding', 'gzip');
    res.set('Vary', 'Accept-Encoding');
    return res.end(buf);
  };
  next();
});

/* 폰이 쓰는 reducer 사본 — server/reducer-bundle.js 참고. index.html 과 같은
   방식으로 한 번 압축해 두고 ETag 로 304 를 돌려준다. */
const reducerRaw = Buffer.from(require('./reducer-bundle').build(), 'utf8');
const reducerGz = zlib.gzipSync(reducerRaw, { level: 9 });
const reducerTag = '"' + crypto.createHash('sha1').update(reducerRaw).digest('hex').slice(0, 16) + '"';
function sendReducer(req, res) {
  res.set('Content-Type', 'application/javascript; charset=utf-8');
  res.set('ETag', reducerTag);
  res.set('Cache-Control', 'no-cache');
  if (req.headers['if-none-match'] === reducerTag) return res.status(304).end();
  if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    res.set('Content-Encoding', 'gzip');
    res.set('Vary', 'Accept-Encoding');
    return res.end(reducerGz);
  }
  res.end(reducerRaw);
}

// ---- static frontend ----
app.get('/', sendIndex);
app.get('/reducer.js', sendReducer);
app.use(express.static(PUBLIC_DIR, { index: false }));

/* ── 집 비번 ────────────────────────────────────────────────────
   이 앱에는 로그인이 없다 — 주소를 아는 사람이 곧 보는 사람이었다. 한 달
   대신 오셨던 분이 그만둔 뒤 그 폰을 막을 길이 없었다(2026-11-08). 주소를
   바꾸는 건 자물쇠가 아니라 숨기기고, 렌더는 주소를 바꿔 주지도 않는다.

   열쇠는 Render 의 ZIO_PASSCODE 환경변수 하나다. 저장소에도, 사람과 주고받는
   글에도 적지 않는다. **값이 비어 있으면 잠그지 않는다** — 키를 넣기 전에
   앱이 통째로 죽으면 고칠 길까지 같이 막힌다.

   기억은 쿠키로 한다. 헤더로 하면 <img src="/api/photo/…"> 가 못 넘어간다 —
   사진은 브라우저가 알아서 가져오는 것이라 헤더를 붙일 자리가 없다.
   쿠키에는 비번이 아니라 그 해시를 담는다. */
const PASSCODE = String(process.env.ZIO_PASSCODE || '').trim();
const GATE_COOKIE = 'zio_gate';
function gateToken(pass){
  return crypto.createHash('sha256').update('zio-gate:' + pass).digest('hex').slice(0, 32);
}
const GATE_TOKEN = PASSCODE ? gateToken(PASSCODE) : '';
function sameSecret(a, b){
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  if (x.length !== y.length || !x.length) return false;
  return crypto.timingSafeEqual(x, y);
}
function cookieOf(req, name){
  const raw = req.headers.cookie || '';
  const parts = raw.split(';');
  for (let i = 0; i < parts.length; i++){
    const k = parts[i].indexOf('=');
    if (k < 0) continue;
    if (parts[i].slice(0, k).trim() === name){
      try { return decodeURIComponent(parts[i].slice(k + 1).trim()); }
      catch (e) { return parts[i].slice(k + 1).trim(); }
    }
  }
  return '';
}
function gateOpen(req){
  if (!PASSCODE) return true;
  return sameSecret(cookieOf(req, GATE_COOKIE), GATE_TOKEN);
}
app.get('/api/gate', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ locked: !!PASSCODE, open: gateOpen(req) });
});
app.post('/api/gate', jsonSmall, (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!PASSCODE) return res.json({ open: true });
  const given = String((req.body && req.body.pass) || '').trim();
  if (!given || !sameSecret(gateToken(given), GATE_TOKEN)){
    return res.status(401).json({ open: false });
  }
  /* 10년 — 가족 폰은 한 번 열면 다시 묻지 않는다 */
  const https = req.secure || req.get('x-forwarded-proto') === 'https';
  res.set('Set-Cookie', GATE_COOKIE + '=' + GATE_TOKEN +
    '; Path=/; Max-Age=315360000; HttpOnly; SameSite=Lax' + (https ? '; Secure' : ''));
  res.json({ open: true });
});
/* 이 아래로는 전부 잠긴다. /healthz 는 /api 바깥이라 그대로 열려 있다 —
   렌더가 서비스가 살아 있는지 물어보는 길이다. */
app.use('/api', (req, res, next) => {
  if (gateOpen(req)) return next();
  res.set('Cache-Control', 'no-store');
  res.status(401).json({ error: 'locked' });
});

// ---- API ----
app.get('/healthz', (req, res) => res.json({ ok: true }));

/* THE POLL ASKS THIS, NOT /api/state.
   Every open phone checks for other people's writes every few seconds. It
   used to do that by downloading the entire document — 234KB of records,
   ~23KB gzipped, every tick, or about 21MB an hour on a phone left open,
   growing as the log grows. The version counter answers the same question
   in a few bytes, and the whole document is fetched only when it moved. */
/* 이 서버가 지금 내주고 있는 화면의 지문. index.html의 내용 해시라서
   배포할 때마다 바뀌고, 같은 배포에서는 절대 안 바뀐다.

   왜 필요한가: 이 앱은 홈 화면에 얹은 PWA로 쓰인다. 켜둔 채 며칠이 지나도
   탭이 살아 있고, 폴링은 '데이터'만 새로 받아온다 — 코드(index.html)는 그
   탭이 처음 열렸을 때 것 그대로다. 그래서 우리가 새 기능을 배포해도 그 폰은
   영영 모른다. 실제로 9/17 아침, 내니 폰은 정상으로 기록을 올리고 있었는데
   전날 배포한 아침 출근 도장 띠는 나오지 않았다. 데이터는 최신인데 화면만
   옛날인 상태가 눈에 안 띄는 게 이 버그의 성질이다. */
let BUILD_ID = 'dev';
try {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'));
  BUILD_ID = crypto.createHash('sha256').update(html).digest('hex').slice(0, 12);
} catch (e) { /* 파일이 없으면 'dev' 그대로 — 버전 비교를 막지는 않는다 */ }

app.get('/api/version', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ version: await db.getVersion(), build: BUILD_ID });
  } catch (err) { next(err); }
});

app.get('/api/state', async (req, res, next) => {
  try {
    const { data, version } = await db.getState();
    /* goodTranslator: a DeepL key is configured, so the SERVER now gives a
       better translation than the free endpoint a phone can reach on its
       own — the phones read this flag and put the server first. Rides the
       state response because every phone already fetches it at boot. */
    res.json({ data, version, goodTranslator: hasGoodEngine() });
  } catch (err) { next(err); }
});

// Optimistic-concurrency mutation: read -> apply -> save-if-version-matches.
// On a version conflict (another client mutated first) it retries against
// the fresh state instead of clobbering that other write.
app.post('/api/mutate', async (req, res, next) => {
  const { type, payload } = req.body || {};
  if (!type) return res.status(400).json({ error: 'missing mutation type' });

  /* THE SAME WRITE, TWICE. The phone keeps every write in a list until the
     server confirms it, and replays that list after a reload or when the
     signal comes back — so a write whose ANSWER was lost (it landed; the
     reply did not) arrives here a second time. Each one carries an id the
     phone made up; the document remembers the last few dozen, and a repeat
     is answered with what the first one answered instead of being applied
     again. Without this the phone's own safety net would double records. */
  const mid = payload && typeof payload.mid === 'string' ? payload.mid : '';
  const APPLIED_KEEP = 60;

  const MAX_RETRIES = 6;
  try {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const { data, version } = await db.getState();
      if (mid) {
        const prior = (data.applied || []).find((r) => r && r.mid === mid);
        if (prior) return res.json({ data, version, result: prior.result, duplicate: true });
      }
      const { state: nextState, result } = applyMutation(data, type, payload);
      if (mid) {
        nextState.applied = (nextState.applied || [])
          .concat([{ mid, result: result || null }])
          .slice(-APPLIED_KEEP);
      }
      const saved = await db.saveState(nextState, version);
      if (saved) {
        /* the bytes go only once the write that orphaned them has actually
           landed — deleting them first would lose the pictures to a version
           conflict that then retries and keeps the memo */
        if (result && result.removedPhotos && result.removedPhotos.length) {
          photos.deletePhotos(result.removedPhotos)
            .catch((e) => console.error('[baby-log] photo cleanup', e));
        }
        return res.json({ data: saved.data, version: saved.version, result });
      }
      // version conflict — someone else wrote in between; retry
    }
    /* THE ONLY 409 WORTH RETRYING. 이 한 줄만 "잠시 뒤 다시 보내면 되는" 충돌이고,
       mutations.js가 던지는 다른 409들(이미 도장 찍음, 진행 중인 게 없음 …)은
       몇 번을 다시 보내도 같은 답이 온다. 폰이 둘을 구분할 수 있도록 이쪽에만
       표식을 단다 — 없으면 폰의 아웃박스가 영영 이 쓰기를 붙들고 재시도하면서
       뒤에 줄 선 모든 기록을 같이 막는다. */
    return res.status(409).json({ error: 'too many concurrent writes, please retry', retryable: true });
  } catch (err) { next(err); }
});

/* ---- PHOTOS ----
   The bytes never go near /api/state: see server/photos.js for why. These
   two routes are the whole of it — one to put a picture up, one to get it
   back — and the state document only ever holds the id.

   The body limit here is its own: the app-wide one is 256kb, which is
   generous for a nappy change and far too small for a photograph. The phone
   has already shrunk the picture before it arrives (a 4MB iPhone photo lands
   at ~200KB); this ceiling is the guard against something that has not. */
const photoBody = express.json({ limit: '5mb' });

app.post('/api/photo', photoBody, async (req, res, next) => {
  try {
    const { id, mime, w, h, data, thumb } = req.body || {};
    if (!data || !thumb) return res.status(400).json({ error: 'data and thumb are required' });
    const saved = await photos.putPhoto({
      id, mime, w, h,
      bytes: Buffer.from(String(data), 'base64'),
      thumb: Buffer.from(String(thumb), 'base64'),
    });
    res.json(saved);
  } catch (err) { next(err); }
});

app.get('/api/photo/:id', async (req, res, next) => {
  try {
    const wantThumb = req.query.t === '1';
    const found = await photos.getPhoto(req.params.id, wantThumb);
    if (!found) return res.status(404).json({ error: 'photo not found' });
    /* A photo is written once and never changed, so its id IS its version:
       the phone that has it never needs to ask about it again. */
    res.set('Content-Type', found.mime);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.set('ETag', '"' + req.params.id + (wantThumb ? 't' : 'f') + '"');
    if (req.headers['if-none-match'] === res.get('ETag')) return res.status(304).end();
    res.end(found.data);
  } catch (err) { next(err); }
});

/* A PICTURE TAKEN BACK OUT OF THE COMPOSE STRIP.
   The phone now starts the upload the moment a picture is chosen, so one she
   then removes before posting is already here, referenced by nothing. The
   six-hourly sweep would collect it eventually; this collects it at once, on
   a 0.5GB disk. It can ONLY ever remove a photo that no memo and no diary
   page points at — a referenced id is refused rather than deleted. */
app.delete('/api/photo/:id', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!photos.isPhotoId(id)) return res.status(400).json({ error: 'bad photo id' });
    const { data } = await db.getState();
    const referenced = [];
    (data.memos || []).forEach((m) => (m.photos || []).forEach((ph) => referenced.push(ph.id)));
    (data.diaries || []).forEach((d) => (d.photos || []).forEach((ph) => referenced.push(ph.id)));
    if (referenced.indexOf(id) >= 0) return res.status(409).json({ error: 'photo in use' });
    await photos.deletePhotos([id]);
    /* deleting one that is already gone is not a failure — it is the state
       the caller asked for */
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* how much room is left, for the settings screen to show before it runs out
   rather than after */
app.get('/api/photo-usage', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ used: await photos.usedBytes(), budget: photos.BUDGET_BYTES });
  } catch (err) { next(err); }
});

// Translation is a pure read — it touches no stored data — so it answers to
// GET as well as POST. That makes it checkable from a browser or any plain
// HTTP client, which is the only way to confirm the upstream providers are
// actually returning Korean<->Vietnamese rather than trusting a local stub.
async function handleTranslate(req, res, next) {
  try {
    const src = req.method === 'GET' ? req.query : (req.body || {});
    const text = src.text || src.q;
    const target = src.target || src.tl;
    if (!text || !target) return res.status(400).json({ error: 'text and target are required' });
    if (target !== 'ko' && target !== 'vi') {
      return res.status(400).json({ error: 'target must be ko or vi' });
    }
    const translated = await translateText(String(text), String(target));
    res.json({ translated });
  } catch (err) { next(err); }
}
app.post('/api/translate', handleTranslate);
app.get('/api/translate', handleTranslate);

// fall through to the SPA for any non-API route
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  sendIndex(req, res);
});

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('[baby-log]', err);
  res.status(err.status || 500).json({ error: err.message || 'internal error' });
});

const PORT = process.env.PORT || 3000;

/* Pictures that went up but whose memo never landed — the app was closed
   between the two writes, or the memo write failed after the upload. Nothing
   references them and nothing ever will, so they are swept an hour later,
   when whatever went wrong is long over. */
async function sweepOrphanPhotos() {
  try {
    const { data } = await db.getState();
    const referenced = [];
    (data.memos || []).forEach((m) => (m.photos || []).forEach((p) => referenced.push(p.id)));
    /* diary pages carry photos through the same store — anything the sweep
       does not know about, it deletes, so this list must name them too */
    (data.diaries || []).forEach((d) => (d.photos || []).forEach((p) => referenced.push(p.id)));
    /* 기록(entry)도 사진을 든다. 이 줄이 없으면 기록에 붙인 사진은 올린 지
       하루 만에 청소기가 지운다 — 참조를 모르는 사진은 고아로 센다. */
    (data.entries || []).forEach((e) => (e.photos || []).forEach((p) => referenced.push(p.id)));
    /* 휴지통에 들어간 기록의 사진도 아직 살아 있어야 한다 — 되살리면
       사진까지 돌아와야 '되살렸다'가 참이 된다. */
    (data.trash || []).forEach((e) => (e.photos || []).forEach((p) => referenced.push(p.id)));
    /* 24시간. 한 시간이었을 때의 구멍: 사진은 올라갔는데 그걸 참조하는 글이
       아직 폰의 outbox에 묶여 있으면(신호 없는 곳에 하루 있었다면) 청소기가
       그 사진을 먼저 지워버리고, 나중에 글이 도착해 깨진 네모만 남았다.
       한 장 며칠 더 두는 값이 사진 한 장 잃는 값보다 싸다. */
    const gone = await photos.sweepOrphans(referenced, 24 * 60);
    if (gone) console.log('[baby-log] swept ' + gone + ' orphaned photo(s)');
  } catch (err) { console.error('[baby-log] orphan sweep', err); }
}

db.init()
  .then(() => photos.initPhotos())
  .then(() => {
    app.listen(PORT, () => console.log('baby-log listening on :' + PORT));
    require('./meal-plan-dec29').run(db).catch(() => console.error('[meal-plan] Dec 29 correction failed'));
    sweepOrphanPhotos();
    setInterval(sweepOrphanPhotos, 6 * 60 * 60 * 1000).unref();
  })
  .catch((err) => {
    console.error('[baby-log] failed to init database', err);
    process.exit(1);
  });
