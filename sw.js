const CACHE_NAME = "scp-calc-auto-v1";
const CORE_ASSETS = ["./", "./index.html", "./manifest.json"];

// インストール時に即座に最新版へ切り替え準備
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
});

// 古いキャッシュを削除して即座に制御を引き継ぐ
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// オンライン時は最新版を取得（1.5秒タイムアウト）、オフライン時は即キャッシュから表示
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    const networkFetch = fetch(req, { cache: "no-cache" })
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });

    // 裏で完了・失敗しても未処理エラーにしない
    networkFetch.catch(() => {});

    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500));

    try {
      return await Promise.race([networkFetch, timeout]);
    } catch (_) {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === "navigate") {
        return (await caches.match("./index.html")) || (await caches.match("./"));
      }
      throw _;
    }
  })());
});
