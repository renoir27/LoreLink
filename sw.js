/* LoreLink Optional Offline App-Shell Service Worker (LL-39 + Fix 5 + Online Cache Sync)
 * - 버전별 앱 셸 캐시만 관리하며 사용자 데이터(IndexedDB / localStorage)는 절대 삭제하지 않습니다.
 * - 필수 앱 셸 캐시 실패 시 설치를 실패시켜 불완전한 오프라인 상태를 방지합니다.
 * - HTML 탐색은 Network-First(정상 앱 HTML 캐시 쓰기 완료까지 대기 + 오류/오프라인 시 유효 캐시 폴백 + 캐시 부재 시 명시적 오프라인 응답).
 * - 동일 오리진 정적 자산은 Cache-First + 백그라운드 갱신(단일 fetch + waitUntil로 캐시 쓰기 완료까지 추적).
 */
const CACHE_PREFIX = 'lorelink-shell-';
const CACHE_NAME = 'lorelink-shell-v9';
const REQUIRED_SHELL_ASSETS = ['./', './index.html'];
const OPTIONAL_ASSETS = ['./manifest.json'];

async function isValidAppHtmlResponse(res) {
  if (!res || !res.ok) return false;
  if (res.type === 'error' || res.type === 'opaque') return false;
  const ct = (res.headers && res.headers.get('content-type')) ? res.headers.get('content-type').toLowerCase() : '';
  if (ct && !ct.includes('text/html') && !ct.includes('application/xhtml+xml')) {
    return false;
  }
  try {
    const text = await res.clone().text();
    if (!text || text.length < 100) return false;
    const lower = text.toLowerCase();
    return (lower.includes('<!doctype html') || lower.includes('<html')) && lower.includes('lorelink');
  } catch (_) {
    return false;
  }
}

async function matchValidCachedShell() {
  try {
    const cache = await caches.open(CACHE_NAME);
    for (const key of ['./index.html', './']) {
      const hit = await cache.match(key);
      if (hit && hit.ok) return hit;
    }
    // 현재 버전 캐시에 없으면 이전 앱 셸 캐시에서라도 유효한 HTML 확인
    const allKeys = await caches.keys();
    for (const k of allKeys) {
      if (!k.startsWith(CACHE_PREFIX) || k === CACHE_NAME) continue;
      const prevCache = await caches.open(k);
      const hit = (await prevCache.match('./index.html')) || (await prevCache.match('./'));
      if (hit && hit.ok) return hit;
    }
  } catch (_) {}
  return null;
}

function createOfflineFallbackResponse() {
  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>LoreLink — 오프라인 상태</title>
  <style>
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #0B0F19; color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif; padding: 24px; }
    .card { max-width: 380px; padding: 24px; border-radius: 20px; background: #141B29; border: 1px solid rgba(255,255,255,0.12); text-align: center; }
    h1 { font-size: 18px; margin: 0 0 10px; }
    p { font-size: 13px; line-height: 1.6; color: #94A3B8; margin: 0 0 18px; }
    button { height: 40px; padding: 0 18px; border-radius: 9999px; border: 0; background: #F8FAFC; color: #0B0F19; font-weight: 700; font-size: 13px; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>오프라인 캐시가 아직 준비되지 않았습니다</h1>
    <p>네트워크에 연결된 상태에서 LoreLink를 한 번 열면 앱 셸이 저장되어 이후 오프라인에서도 사용할 수 있습니다. 기존 브라우저 기록은 삭제되지 않았습니다.</p>
    <button type="button" onclick="location.reload()">다시 시도</button>
  </div>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    statusText: 'Service Unavailable (Offline)',
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      // 필수 앱 셸 자산: 하나라도 실패하거나 유효한 앱 HTML이 아니면 설치 실패 처리 (이전 캐시는 삭제하지 않음)
      for (const asset of REQUIRED_SHELL_ASSETS) {
        const res = await fetch(new Request(asset, { cache: 'reload' }));
        if (!(await isValidAppHtmlResponse(res))) {
          throw new Error(`REQUIRED_SHELL_INVALID: ${asset}`);
        }
        await cache.put(asset, res.clone());
      }
    } catch (err) {
      try { await caches.delete(CACHE_NAME); } catch (_) {}
      throw err;
    }

    // 선택 자산(manifest.json 등): 실패해도 앱 셸 설치를 막지 않음
    await Promise.all(
      OPTIONAL_ASSETS.map(async (asset) => {
        try {
          const res = await fetch(new Request(asset, { cache: 'reload' }));
          if (res && res.ok) await cache.put(asset, res.clone());
        } catch (_) {}
      })
    );
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const curCache = await caches.open(CACHE_NAME);
    const hasShell = Boolean((await curCache.match('./index.html')) || (await curCache.match('./')));
    // 새 릴리스 캐시에 유효한 앱 셸이 확인된 경우에만 구 버전 캐시 정리 (사용자 저장소는 절대 건드리지 않음)
    if (hasShell) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 외부 오리진(표지 검색 API, 원격 이미지, 외부 폰트 CDN 등)은 캐시 간섭 없이 통과
  if (url.origin !== self.location.origin) return;

  // HTML 페이지 탐색: Network-First (유효 앱 HTML 캐시 쓰기 완료까지 대기, 서버 오류/오프라인 시 유효 캐시 폴백)
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (await isValidAppHtmlResponse(res)) {
          const cacheKeys = url.pathname.endsWith('/') ? ['./index.html', './'] : ['./index.html'];
          try {
            const cache = await caches.open(CACHE_NAME);
            for (const key of cacheKeys) {
              try {
                await cache.put(key, res.clone());
              } catch (putErr) {
                console.error(`[LoreLink SW] HTML cache.put failed for "${key}":`, putErr);
              }
            }
          } catch (openErr) {
            console.error(`[LoreLink SW] HTML caches.open failed for "${cacheKeys.join(', ')}":`, openErr);
          }
          return res;
        }
        // 서버가 4xx/5xx 또는 오류 페이지를 반환한 경우 캐시하지 않고 유효 캐시로 폴백
        const cached = await matchValidCachedShell();
        if (cached) return cached;
        return res;
      } catch (_) {
        const cached = await matchValidCachedShell();
        if (cached) return cached;
        return createOfflineFallbackResponse();
      }
    })());
    return;
  }

  // 기타 동일 오리진 정적 자산(manifest.json 등): Cache-First + 백그라운드 갱신 (단일 fetch + waitUntil 추적)
  const assetCacheKey = req.url;
  const networkFetchPromise = fetch(req)
    .then((res) => {
      if (!res) return { response: null, cacheCopy: null };
      if (res.ok && res.type !== 'error' && res.type !== 'opaque') {
        // 응답 본문을 브라우저에 전달하기 전에 캐시용 복제본을 먼저 확보
        let cacheCopy = null;
        try {
          cacheCopy = res.clone();
        } catch (cloneErr) {
          console.error(`[LoreLink SW] Static asset res.clone failed for "${assetCacheKey}":`, cloneErr);
        }
        return { response: res, cacheCopy };
      }
      return { response: res, cacheCopy: null };
    })
    .catch(() => ({ response: null, cacheCopy: null }));

  const networkResponsePromise = networkFetchPromise.then(({ response }) => response);

  const cacheUpdatePromise = networkFetchPromise.then(async ({ cacheCopy }) => {
    if (!cacheCopy) return;
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(req, cacheCopy);
    } catch (err) {
      console.error(`[LoreLink SW] Static asset cache write failed for "${assetCacheKey}":`, err);
    }
  });

  // fetch 핸들러의 동기 실행 구간에서 캐시 쓰기 완료까지 워커 수명 연결
  event.waitUntil(cacheUpdatePromise);

  event.respondWith((async () => {
    let cached = null;
    try {
      cached = await caches.match(req);
    } catch (_) {}
    if (cached) return cached;

    const netRes = await networkResponsePromise;
    if (netRes) return netRes;
    return new Response('', { status: 503, statusText: 'Service Unavailable (Offline)' });
  })());
});
