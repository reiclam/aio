/* OneSignal 初期化（「買い物の予報」本番用）
 *
 * 配置先: https://reiclam.com/aio/yohou/js/onesignal-init.js
 * 読み込み方: snippets/head-onesignal.html を全ページの <head> に1回だけ入れる。
 *
 * 確定仕様:
 *   - App: 買い物の予報
 *   - App ID: 01f97f4b-c608-41b5-b72e-6941bdddb678
 *   - OneSignal の Site URL / 購読オリジン: https://reiclam.com
 *   - Service Worker: /aio/yohou/OneSignalSDKWorker.js
 *   - Service Worker scope: /aio/yohou/
 *
 * serviceWorkerPath は OneSignal 公式 Custom Code の指定どおり、
 * サイトルートからの相対パスで、先頭スラッシュを付けない。
 *
 * 個人情報ゼロ:
 *   - external_id / login() は使わない。
 *   - メール、電話番号、氏名は SDK に渡さない。
 *   - 購読は OneSignal が発行する匿名の購読IDだけを使う。
 */
(function () {
  "use strict";

  var ONESIGNAL_APP_ID = "01f97f4b-c608-41b5-b72e-6941bdddb678";
  var ONESIGNAL_SDK_URL =
    "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
  var SERVICE_WORKER_PATH = "aio/yohou/OneSignalSDKWorker.js";
  var SERVICE_WORKER_SCOPE = "/aio/yohou/";

  window.__yohouPushConfigured = true;
  window.__yohouOneSignalAppId = ONESIGNAL_APP_ID;
  window.__yohouOneSignalReady = false;
  window.__yohouOneSignalFailed = false;
  window.OneSignalDeferred = window.OneSignalDeferred || [];

  function notifyState(name) {
    document.dispatchEvent(new CustomEvent(name));
  }

  function markFailed() {
    if (window.__yohouOneSignalReady) return;
    window.__yohouOneSignalFailed = true;
    notifyState("yohou:onesignal-failed");
    notifyState("yohou:push-change");
  }

  // head のスニペットで SDK 本体が既に入っている場合は追加しない。
  // テンプレート側で init だけが入った場合の保険として、無い場合だけ読み込む。
  if (!document.querySelector('script[src*="OneSignalSDK.page.js"]')) {
    var sdk = document.createElement("script");
    sdk.src = ONESIGNAL_SDK_URL;
    sdk.defer = true;
    (document.head || document.documentElement).appendChild(sdk);
  }

  var failTimer = window.setTimeout(markFailed, 20000);

  // 二重に読み込まれても OneSignal.init() はページ内で1回だけ実行する。
  if (window.__yohouOneSignalInitQueued) return;
  window.__yohouOneSignalInitQueued = true;

  window.OneSignalDeferred.push(async function (OneSignal) {
    try {
      if (!window.__yohouOneSignalInitStarted) {
        window.__yohouOneSignalInitStarted = true;
        await OneSignal.init({
          appId: ONESIGNAL_APP_ID,

          // reiclam.com 直下はコーポレートサイトの領域なので使わない。
          // Worker 本体は /aio/yohou/ に置き、その配下だけを scope にする。
          serviceWorkerPath: SERVICE_WORKER_PATH,
          serviceWorkerParam: { scope: SERVICE_WORKER_SCOPE },

          // 購読開始はサイト内の明示ボタンだけ。自動ポップアップは出さない。
          autoRegister: false,
          autoResubscribe: true,
          notifyButton: { enable: false },
          welcomeNotification: { disable: true },
          // Slidedown の文面はここで日本語に固定する。
          // prompts を空にすると OneSignal 側の既定文面（英語:
          // "Subscribe to our notifications..." / Later / Subscribe）が
          // 出てしまうため、必ず text を指定する（2026-12-07 修正）。
          // autoPrompt: false で自動表示はせず、サイトのボタンから
          // Slidedown.promptPush() で手動表示する時だけこの文面が出る。
          promptOptions: {
            slidedown: {
              prompts: [
                {
                  type: "push",
                  autoPrompt: false,
                  text: {
                    actionMessage:
                      "テレビで紹介される前に、お知らせします。売り切れそうな時だけ、静かにお伝えします。",
                    acceptButton: "登録する",
                    cancelButton: "あとで",
                  },
                },
              ],
            },
          },
        });
      }

      window.clearTimeout(failTimer);
      window.__yohouOneSignalReady = true;
      window.__yohouOneSignalFailed = false;
      notifyState("yohou:onesignal-ready");
      notifyState("yohou:push-change");

      if (!window.__yohouPushChangeListenerAdded) {
        window.__yohouPushChangeListenerAdded = true;
        OneSignal.User.PushSubscription.addEventListener(
          "change",
          function (event) {
            document.dispatchEvent(
              new CustomEvent("yohou:push-change", { detail: event })
            );
          }
        );
      }
    } catch (error) {
      window.clearTimeout(failTimer);
      markFailed();
      if (window.console && console.error) {
        console.error("OneSignal initialization failed", error);
      }
    }
  });
})();
