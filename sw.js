const CACHE_PREFIX = "scp-calc-auto-";
const CACHE_NAME = "scp-calc-auto-v3";
const CORE_ASSETS = ["./", "./index.html", "./manifest.json"];

// インストール時に即座に最新版へ切り替え準備
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        CORE_ASSETS.map((asset) =>
          fetch(asset, { cache: "no-cache" })
            .then((res) => (res && res.ok ? cache.put(asset, res) : null))
            .catch(() => {})
        )
      ))
      .catch(() => {})
  );
});

// このアプリの古いキャッシュだけを削除して即座に制御を引き継ぐ
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// 常にキャッシュから即表示し、裏で最新版を取得してキャッシュを更新（Stale-While-Revalidate）
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const networkPromise = fetch(req, { cache: "no-cache" }).then(async (res) => {
    if (res && res.ok) {
      const cache = await caches.open(CACHE_NAME);
      if (req.mode === "navigate" && (url.pathname.endsWith("/") || url.pathname.endsWith("/index.html"))) {
        await cache.put("./", res.clone()).catch(() => {});
        await cache.put("./index.html", res.clone()).catch(() => {});
      } else {
        await cache.put(req, res.clone());
      }
    }
    return res;
  });

  // 裏でのキャッシュ更新完了までSWを生かし、失敗時も未処理エラーにしない
  e.waitUntil(networkPromise.catch(() => {}));

  e.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached =
      (await cache.match(req, { ignoreSearch: true })) ||
      (req.mode === "navigate"
        ? (await cache.match("./index.html")) || (await cache.match("./"))
        : undefined);

    if (cached) return cached;
    return networkPromise;
  })());
});
