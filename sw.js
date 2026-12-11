/* LoreLink Release-Isolated Offline App-Shell Service Worker (r11-20261211)
 * - 릴리스별 전용 캐시(lorelink-shell-r11-20261211)만 사용하며 사용자 데이터(IndexedDB / localStorage)는 절대 삭제하지 않습니다.
 * - 앱 셸(./index.html)과 명시된 선택 자산은 배포 시 확정된 릴리스 ID와 SHA-256 해시로 검증하고 설치 단계에서만 기록합니다.
 * - 탐색 중 캐시 쓰기와 정적 자산 백그라운드 덮어쓰기를 제거하여 지연된 이전 응답이 최신 캐시를 오염시키는 경로를 차단합니다.
 */
const RELEASE_NUM = 11;
const RELEASE_ID = 'r11-20261211';
const CACHE_PREFIX = 'lorelink-shell-';
const CACHE_NAME = 'lorelink-shell-r11-20261211';
const SHELL_CACHE_KEY = './index.html';
const EXPECTED_SHELL_SHA256 = 'd646662469bba6d74f302b8bdd562b32bcc66e5cf143f36990d13b0f8fcf64fb';

const OPTIONAL_ASSETS = Object.freeze({
  './manifest.r11-20261211.json': Object.freeze({
    sha256: '57d53b7ba8a84dd563efc0b274b107ce5d8d211e54cc39ba9198b90be50d8f7f',
    contentTypes: Object.freeze(['application/manifest+json', 'application/json'])
  }),
  './icon-180.png': Object.freeze({
    sha256: 'b5e1ae0b77aebf3ead044e6fe58a2597c1e834fb49cf94b5727e9233a1069a92',
    contentTypes: Object.freeze(['image/png'])
  }),
  './icon-192.png': Object.freeze({
    sha256: '63f62038deb2ea04a8b7502ed2be60c1eb62d7296ef95f560983b5e34dddc651',
    contentTypes: Object.freeze(['image/png'])
  }),
  './icon-512.png': Object.freeze({
    sha256: '834a81b5a4ded8b3e45810495b8c79c850a9be7f4905063ae9dd9c4925ce45f0',
    contentTypes: Object.freeze(['image/png'])
  })
});

function getScopeUrl() {
  const raw = (self.registration && self.registration.scope)
    ? self.registration.scope
    : new URL('./', self.location.href).href;
  return new URL(raw.endsWith('/') ? raw : `${raw}/`);
}

function isAllowedShellPathname(pathname, scopeUrl) {
  const rootPath = scopeUrl.pathname;
  const indexPath = new URL('index.html', scopeUrl).pathname;
  if (pathname === rootPath || pathname === indexPath) return true;
  if (rootPath.length > 1 && rootPath.endsWith('/') && pathname === rootPath.slice(0, -1)) return true;
  return false;
}

function matchOptionalAssetKey(reqUrl, scopeUrl) {
  for (const assetKey of Object.keys(OPTIONAL_ASSETS)) {
    const assetUrl = new URL(assetKey, scopeUrl);
    if (reqUrl.origin === assetUrl.origin && reqUrl.pathname === assetUrl.pathname) {
      return assetKey;
    }
  }
  return null;
}

function parseLoreLinkReleaseNumber(cacheKey) {
  if (typeof cacheKey !== 'string' || !cacheKey.startsWith(CACHE_PREFIX)) return null;
  const legacyMatch = /^lorelink-shell-v(\d+)$/.exec(cacheKey);
  if (legacyMatch) return parseInt(legacyMatch[1], 10);
  const releaseMatch = /^lorelink-shell-r(\d+)(?:-[a-z0-9._-]+)?$/.exec(cacheKey);
  if (releaseMatch) return parseInt(releaseMatch[1], 10);
  return null;
}

async function sha256Hex(buffer) {
  if (!self.crypto || !self.crypto.subtle || typeof self.crypto.subtle.digest !== 'function') {
    throw new Error('WEB_CRYPTO_UNAVAILABLE');
  }
  const hashBuf = await self.crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(hashBuf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function extractReleaseIdFromHtml(htmlText) {
  if (typeof htmlText !== 'string') return null;
  const tagRegex = /<meta\b[^>]*>/gi;
  let match;
  while ((match = tagRegex.exec(htmlText)) !== null) {
    const tag = match[0];
    if (!/\bname\s*=\s*(?:"lorelink-release"|'lorelink-release')/i.test(tag)) continue;
    const contentMatch = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (contentMatch) return (contentMatch[1] ?? contentMatch[2] ?? '').trim();
  }
  return null;
}

async function isValidReleaseHtmlResponse(res) {
  if (!res || res.status !== 200 || !res.ok) return false;
  if (res.type === 'error' || res.type === 'opaque' || res.type === 'opaqueredirect') return false;

  const ct = (res.headers && res.headers.get('content-type'))
    ? res.headers.get('content-type').toLowerCase()
    : '';
  if (!ct.includes('text/html') && !ct.includes('application/xhtml+xml')) {
    return false;
  }

  const scopeUrl = getScopeUrl();
  if (res.url) {
    let finalUrl;
    try {
      finalUrl = new URL(res.url);
    } catch (_) {
      return false;
    }
    if (finalUrl.origin !== scopeUrl.origin) return false;
    const rootPath = scopeUrl.pathname;
    const indexPath = new URL('index.html', scopeUrl).pathname;
    if (finalUrl.pathname !== rootPath && finalUrl.pathname !== indexPath) {
      return false;
    }
  } else if (res.redirected) {
    return false;
  }

  try {
    const buf = await res.clone().arrayBuffer();
    if (!buf || buf.byteLength < 100) return false;
    const digest = await sha256Hex(buf);
    if (digest !== EXPECTED_SHELL_SHA256) return false;

    const text = new TextDecoder('utf-8').decode(buf);
    const metaRelease = extractReleaseIdFromHtml(text);
    if (metaRelease !== RELEASE_ID) return false;

    const lower = text.toLowerCase();
    return (lower.includes('<!doctype html') || lower.includes('<html')) && lower.includes('lorelink');
  } catch (_) {
    return false;
  }
}

async function isValidOptionalAssetResponse(assetKey, res) {
  const spec = OPTIONAL_ASSETS[assetKey];
  if (!spec || !res || res.status !== 200 || !res.ok) return false;
  if (res.type === 'error' || res.type === 'opaque' || res.type === 'opaqueredirect') return false;

  const ct = (res.headers && res.headers.get('content-type'))
    ? res.headers.get('content-type').toLowerCase()
    : '';
  if (ct && !spec.contentTypes.some((allowed) => ct.includes(allowed))) {
    return false;
  }

  const scopeUrl = getScopeUrl();
  if (res.url) {
    let finalUrl;
    try {
      finalUrl = new URL(res.url);
    } catch (_) {
      return false;
    }
    const expectedUrl = new URL(assetKey, scopeUrl);
    if (finalUrl.origin !== expectedUrl.origin || finalUrl.pathname !== expectedUrl.pathname) {
      return false;
    }
  } else if (res.redirected) {
    return false;
  }

  try {
    const buf = await res.clone().arrayBuffer();
    if (!buf || buf.byteLength === 0) return false;
    const digest = await sha256Hex(buf);
    return digest === spec.sha256;
  } catch (_) {
    return false;
  }
}

async function matchCurrentReleaseShell() {
  try {
    if (typeof caches.has === 'function' && !(await caches.has(CACHE_NAME))) {
      return null;
    }
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(SHELL_CACHE_KEY);
    if (hit && (await isValidReleaseHtmlResponse(hit))) {
      return hit;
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
    const scopeUrl = getScopeUrl();
    const shellFetchUrl = new URL('index.html', scopeUrl).href;
    let cache = null;

    try {
      // 등록 범위 기준 ./index.html을 1회 가져와 상태·유형·URL·릴리스 ID·SHA-256 해시 검증 후 정규 키에만 저장
      const res = await fetch(new Request(shellFetchUrl, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        redirect: 'follow'
      }));
      if (!(await isValidReleaseHtmlResponse(res))) {
        throw new Error(`REQUIRED_SHELL_INVALID: ${RELEASE_ID}`);
      }
      cache = await caches.open(CACHE_NAME);
      await cache.put(SHELL_CACHE_KEY, res.clone());
    } catch (err) {
      // 필수 읽기·검증·저장 실패 시 이번 릴리스의 전용 캐시만 정리하고 설치를 실패 처리
      try { await caches.delete(CACHE_NAME); } catch (_) {}
      throw err;
    }

    // 선택 자산: 명시된 목록과 확정 해시가 일치할 때만 현재 릴리스 캐시에 저장 (실패해도 앱 셸 설치 유지)
    await Promise.all(
      Object.keys(OPTIONAL_ASSETS).map(async (assetKey) => {
        try {
          const assetUrl = new URL(assetKey, scopeUrl).href;
          const res = await fetch(new Request(assetUrl, {
            method: 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
            redirect: 'follow'
          }));
          if (await isValidOptionalAssetResponse(assetKey, res)) {
            await cache.put(assetKey, res.clone());
          }
        } catch (_) {}
      })
    );
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // 새 릴리스 캐시의 정규 키와 릴리스 검증이 통과한 뒤에만 구 캐시 정리 및 clients.claim() 수행
    const validShell = await matchCurrentReleaseShell();
    if (!validShell) return;

    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => {
          if (k === CACHE_NAME) return false;
          const num = parseLoreLinkReleaseNumber(k);
          // 자신보다 앞선 LoreLink 전용 캐시만 삭제 (준비 중인 다음 릴리스 및 다른 앱 캐시는 보존)
          return num !== null && num < RELEASE_NUM;
        })
        .map((k) => caches.delete(k))
    );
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

  const reqUrl = new URL(req.url);
  const scopeUrl = getScopeUrl();
  // 외부 오리진(표지 검색 API, 원격 이미지, 외부 폰트 CDN 등)은 캐시 간섭 없이 통과
  if (reqUrl.origin !== scopeUrl.origin) return;

  // 1) 등록 범위의 루트 및 index.html 탐색: 현재 릴리스 검증 통과 시 온라인 응답 전달, 아니면 현재 릴리스 캐시 폴백 (탐색 중 캐시 쓰기 없음)
  if (isAllowedShellPathname(reqUrl.pathname, scopeUrl)) {
    event.respondWith((async () => {
      try {
        const netReq = new Request(req.url, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          redirect: 'follow',
          headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
        });
        const res = await fetch(netReq);
        if (await isValidReleaseHtmlResponse(res)) {
          return res;
        }
      } catch (_) {}

      const cached = await matchCurrentReleaseShell();
      if (cached) return cached;

      return createOfflineFallbackResponse();
    })());
    return;
  }

  // 2) 명시된 선택 정적 자산: 현재 릴리스 캐시에서만 조회, 부재 시 네트워크 조회 후 해시 일치 시에만 반환 (백그라운드 덮어쓰기 제거)
  const optionalAssetKey = matchOptionalAssetKey(reqUrl, scopeUrl);
  if (optionalAssetKey) {
    event.respondWith((async () => {
      try {
        if (typeof caches.has !== 'function' || (await caches.has(CACHE_NAME))) {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(optionalAssetKey);
          if (cached && (await isValidOptionalAssetResponse(optionalAssetKey, cached))) {
            return cached;
          }
        }
      } catch (_) {}

      try {
        const assetUrl = new URL(optionalAssetKey, scopeUrl).href;
        const res = await fetch(new Request(assetUrl, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          redirect: 'follow'
        }));
        if (await isValidOptionalAssetResponse(optionalAssetKey, res)) {
          return res;
        }
        return new Response('', { status: 502, statusText: 'Asset Integrity Mismatch' });
      } catch (_) {
        return new Response('', { status: 503, statusText: 'Service Unavailable (Offline)' });
      }
    })());
    return;
  }

  // 목록 외 동일 오리진 경로는 캐시 간섭 없이 통과
});
