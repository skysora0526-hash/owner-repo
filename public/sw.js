// 最小限のサービスワーカー: ホーム画面追加(PWA)のため。
// データは常にサーバーから取得（ポイントの表示がずれないよう、ページはキャッシュしない）。
// オフライン時のみ簡単なお知らせを表示する。
const OFFLINE_HTML = `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>オフライン</title><body style="font-family:system-ui;text-align:center;padding:40px;background:#f4f5fb">
<p style="font-size:48px">📡</p><h1 style="font-size:18px">オフラインです</h1><p>電波の良い場所で再読み込みしてください。</p>
<button onclick="location.reload()" style="padding:10px 20px;border-radius:12px;border:0;background:#4f46e5;color:#fff;font-weight:bold">再読み込み</button></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } }),
    ),
  );
});
