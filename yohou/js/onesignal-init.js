/* OneSignal 初期化（全ページ共通で読み込む）
 *
 * 使い方:
 *   <script src="js/onesignal-init.js" defer></script>
 *   を各ページの </body> 直前に入れる。App ID は下記の定数を
 *   OneSignal管理画面で発行された値に差し替える（setup_onesignal.md 手順4）。
 *
 * 個人情報ゼロ:
 *   - external_id（外部ID連携）は使わない。メール・電話番号の登録もしない。
 *   - 購読は OneSignal が発行する匿名の購読IDのみ。
 */
(function () {
  "use strict";

  // ▼ 本実装時に差し替える（プレースホルダのままでは購読は始まらない）
  var ONESIGNAL_APP_ID = "REPLACE_WITH_ONESIGNAL_APP_ID";

  if (!ONESIGNAL_APP_ID || ONESIGNAL_APP_ID.indexOf("REPLACE_") === 0) {
    // App ID 未設定の間は SDK を読み込まない（案内ブロック側は
    // push-subscribe.js が「準備中」表示に切り替える）。
    window.__yohouPushConfigured = false;
    return;
  }
  window.__yohouPushConfigured = true;

  window.OneSignalDeferred = window.OneSignalDeferred || [];
  var script = document.createElement("script");
  script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
  script.defer = true;
  document.head.appendChild(script);

  window.OneSignalDeferred.push(async function (OneSignal) {
    await OneSignal.init({
      appId: ONESIGNAL_APP_ID,
      // Service Worker の置き場所（yohou/ 直下）とスコープ
      serviceWorkerPath: "OneSignalSDKWorker.js",
      serviceWorkerParam: { scope: "./" },
      // 購読はサイト内のボタンからだけ始める（自動ポップアップは出さない）
      autoRegister: false,
      autoResubscribe: true,
      notifyButton: { enable: false },
      welcomeNotification: { disable: true },
      promptOptions: {
        // ブラウザ標準の許可ダイアログの前に出す説明も使わない。
        // 説明は誌面内の案内ブロック（push-guide.html）が担う。
        slidedown: { prompts: [] },
      },
    });
    // 購読状態の変化を push-subscribe.js / watch.js へ知らせる
    OneSignal.User.PushSubscription.addEventListener("change", function (event) {
      document.dispatchEvent(
        new CustomEvent("yohou:push-change", { detail: event })
      );
    });
  });
})();
