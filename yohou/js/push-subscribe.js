/* プッシュ購読のボタン制御（案内ブロック push-guide.html と対で使う）
 *
 * 担うこと:
 *   - 端末・開き方の判定（iPhoneで通常タブのときは「ホーム画面に追加」が
 *     先に必要だと正直に案内する。隠さない）
 *   - 購読の開始（通知許可の請求）／解除
 *   - 許可状態に合わせたボタンの表示切り替え
 *
 * 担わないこと:
 *   - 許可を迫る再表示。断られたらそのままにし、解除・再開は利用者の操作だけ。
 */
(function () {
  "use strict";

  function isIOS() {
    return (
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  }
  function isStandalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }
  function pushSupported() {
    return "Notification" in window && "serviceWorker" in navigator;
  }

  // 状態: unconfigured / need_home (iOS通常タブ) / unsupported /
  //       default（未許可） / granted / denied
  function detectState() {
    if (window.__yohouPushConfigured === false) return "unconfigured";
    if (!pushSupported()) {
      if (isIOS() && !isStandalone()) return "need_home";
      return "unsupported";
    }
    if (isIOS() && !isStandalone()) return "need_home";
    if (Notification.permission === "granted") return "granted";
    if (Notification.permission === "denied") return "denied";
    return "default";
  }

  function withOneSignal(fn) {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(fn);
  }

  async function subscribe() {
    // iOS通常タブでは許可ダイアログ自体が出ないので、先に案内へ戻す
    if (detectState() === "need_home") {
      showMessage(
        "iPhoneでは、ホーム画面に追加したアイコンから開いたときだけ通知が届きます。上の手順1〜2のあと、もう一度このボタンを押してください。"
      );
      return;
    }
    withOneSignal(async function (OneSignal) {
      await OneSignal.User.PushSubscription.optIn();
      render();
    });
  }

  async function unsubscribe() {
    withOneSignal(async function (OneSignal) {
      await OneSignal.User.PushSubscription.optOut();
      render();
    });
  }

  var MESSAGES = {
    unconfigured: "通知の準備をしています。始まったらここでお知らせします。",
    unsupported:
      "このブラウザでは通知を受け取れません。新しい注意報はこのサイトで確認できます。",
    denied:
      "通知は止まっています。再開したいときは、端末の設定でこのサイトの通知を許可してください。",
    granted: "通知を受け取っています。止めたいときは下のボタンからいつでも止められます。",
  };

  function showMessage(text) {
    var el = document.querySelector("[data-push-message]");
    if (el) el.textContent = text;
  }

  function render() {
    var state = detectState();
    document
      .querySelectorAll("[data-push-subscribe]")
      .forEach(function (btn) {
        btn.hidden = !(state === "default" || state === "need_home");
      });
    document
      .querySelectorAll("[data-push-unsubscribe]")
      .forEach(function (btn) {
        btn.hidden = state !== "granted";
      });
    if (MESSAGES[state]) showMessage(MESSAGES[state]);
    else if (state === "need_home")
      showMessage(
        "iPhoneでは、ホーム画面に追加したアイコンから開いたときだけ通知が届きます。"
      );
    else showMessage("");
  }

  document.addEventListener("DOMContentLoaded", function () {
    document
      .querySelectorAll("[data-push-subscribe]")
      .forEach(function (btn) {
        btn.addEventListener("click", subscribe);
      });
    document
      .querySelectorAll("[data-push-unsubscribe]")
      .forEach(function (btn) {
        btn.addEventListener("click", unsubscribe);
      });
    render();
  });
  document.addEventListener("yohou:push-change", render);

  // watch.js から状態判定を再利用できるように公開
  window.YohouPush = { detectState: detectState, subscribe: subscribe, unsubscribe: unsubscribe };
})();
