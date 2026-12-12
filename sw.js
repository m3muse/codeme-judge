// 파이썬(pyodide/ 폴더) 파일만 브라우저 저장소에 따로 넣어 두는 서비스 워커.
// GitHub Pages는 배포할 때마다 모든 파일의 ETag·수정 시각을 새로 만들어서, 내용이 그대로인 파이썬(약 6MB)도
// 배포 뒤 첫 방문에 다시 받게 된다. 파이썬 파일은 버전(0.27.7)이 고정이라 한 번 받은 것을 계속 써도 된다.
// 파이썬 버전을 올리면 아래 이름의 버전도 바꾼다. 그러면 예전 저장본은 지워지고 새로 받는다.
const CACHE = 'codeme-pyodide-0.27.7';
const PYODIDE = new URL('./pyodide/', self.location).href;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('codeme-pyodide-') && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(PYODIDE)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved) return saved;
    const response = await fetch(request);
    // 온전히 받은 응답만 저장한다(실패·일부 응답은 저장하지 않고 다음에 다시 받는다).
    if (response.ok && response.status === 200 && response.type === 'basic') {
      await cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  })());
});
