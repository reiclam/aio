/* プッシュ購読ボタンの制御（OneSignal 本番用）
 *
 * 対になる案内ブロック: components/push-guide.html
 *
 * 方針:
 *   - 購読は利用者がボタンを押したときだけ開始する。
 *   - iPhone / iPad では、通常の Safari タブで通知許可を求めない。
 *     ホーム画面に追加した Web アプリとして開いた場合だけ案内する。
 *   - 拒否された利用者に、許可を迫る再表示はしない。
 *   - SDK の読み込み中・失敗を「準備中」とは表示しない。状態をそのまま書く。
 *   - 計測（2026-12-07 追加）: ボタン押下で GA4 イベント push_subscribe_click、
 *     購読成立で push_subscribed を送る（gtag がある場合のみ）。
 *     購読者数の正本は OneSignal 側であり、このイベントは押下の観測用。
 */
(function () {
  "use strict";

  var cachedOptedIn = null;

  // 自動表示ポップアップの抑止ガード（2026-12-07 追加）:
  // このアプリは OneSignal のサーバー側設定が優先される「typical」統合で、
  // サーバー側の自動表示（autoPrompt）が英語の既定文面のまま有効になっている。
  // init の promptOptions では止められないことを本番で実測したため、
  // Slidedown の入れ物は標準で不可視にし、サイトのボタンから開いた時だけ
  // 表示する。文面自体は promptPush 呼び出し時の text 指定で日本語にする。
  var guardStyle = document.createElement("style");
  guardStyle.textContent =
    "#onesignal-slidedown-container{visibility:hidden !important;}" +
    "html.yohou-prompt-open #onesignal-slidedown-container{visibility:visible !important;}";
  (document.head || document.documentElement).appendChild(guardStyle);

  // 文面の最終ガード（2026-12-07 追加）: サーバー側の自動表示が先に
  // 描画されると promptPush の text 指定が競合で負ける場合があるため、
  // Slidedown が描画されたら英語の既定文面を日本語へ書き換える。
  // 書き換え後は英語パターンに一致しなくなるため、監視は収束する。
  var JP_SLIDEDOWN_TEXT = {
    "Subscribe to our notifications for the latest news and updates. You can disable anytime.":
      "テレビで紹介される前に、お知らせします。売り切れそうな時だけ、静かにお伝えします。",
    Subscribe: "登録する",
    Later: "あとで",
  };
  function localizeSlidedown() {
    var container = document.querySelector("#onesignal-slidedown-container");
    if (!container) return;
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var key = node.nodeValue.trim();
      if (Object.prototype.hasOwnProperty.call(JP_SLIDEDOWN_TEXT, key)) {
        node.nodeValue = JP_SLIDEDOWN_TEXT[key];
      }
    });
  }
  var slidedownObserver = new MutationObserver(localizeSlidedown);
  slidedownObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  // GA4 イベント計測（タグが無いページでは何もしない）
  function trackEvent(name) {
    try {
      if (typeof window.gtag === "function") {
        window.gtag("event", name, { event_category: "push" });
      }
    } catch (e) {
      /* 計測の失敗で購読の動きを止めない */
    }
  }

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

  // 状態:
  // unavailable / loading / need_home / unsupported /
  // default（未購読） / granted（購読中） / denied（ブラウザで拒否）
  function detectState() {
    if (window.__yohouPushConfigured === false) return "unavailable";
    if (window.__yohouOneSignalFailed) return "unavailable";
    if (!pushSupported()) {
      if (isIOS() && !isStandalone()) return "need_home";
      return "unsupported";
    }
    if (isIOS() && !isStandalone()) return "need_home";
    if (Notification.permission === "denied") return "denied";
    if (Notification.permission === "granted" && cachedOptedIn === false) {
      return "default";
    }
    if (Notification.permission === "granted") return "granted";
    if (!window.__yohouOneSignalReady) return "loading";
    return "default";
  }

  function withOneSignal(fn) {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(fn);
  }

  async function subscribe() {
    trackEvent("push_subscribe_click");
    var state = detectState();

    if (state === "need_home") {
      showMessage(
        "iPhoneでは、ホーム画面に追加したアイコンから開いたときだけ通知が届きます。手順1〜2のあと、もう一度このボタンを押してください。"
      );
      return;
    }
    if (state === "loading") {
      showMessage("通知の設定を確認しています。少し待ってから、もう一度押してください。");
      return;
    }
    if (state === "unavailable") {
      showMessage("通知サービスへ接続できませんでした。通信状態を確認して、ページを開き直してください。");
      return;
    }
    if (state === "unsupported") {
      showMessage("このブラウザでは通知を受け取れません。新しい注意報はこのサイトで確認できます。");
      return;
    }
    if (state === "denied") {
      showMessage("通知はブラウザの設定で止まっています。再開するときは、端末の設定でこのサイトの通知を許可してください。");
      return;
    }

    withOneSignal(async function (OneSignal) {
      // 日本語文面を指定した Slidedown（onesignal-init.js の promptOptions）を
      // 明示的に表示する。optIn() を直接呼ぶと OneSignal 側の既定文面が
      // 出る場合があるため、Slidedown が使える時はそちらを優先する
      // （2026-12-07 修正）。「登録する」を押した先のブラウザ許可画面は
      // ブラウザ標準の表示で、サイト側では変えられない。
      if (
        OneSignal.Slidedown &&
        typeof OneSignal.Slidedown.promptPush === "function"
      ) {
        // 文面は呼び出し時に渡して固定する。このアプリは OneSignal の
        // サーバー側設定（英語の既定文面）が init の promptOptions より
        // 優先されるため、promptPush の slidedownPromptOptions.text で
        // 上書きしないと英語が出る（2026-12-07 本番で実測して特定）。
        // force: true は、サーバー側の自動表示が先に出ていた場合でも
        // サイトのボタンから日本語文面で出し直すため。
        document.documentElement.classList.add("yohou-prompt-open");
        await OneSignal.Slidedown.promptPush({
          force: true,
          slidedownPromptOptions: {
            text: {
              actionMessage:
                "テレビで紹介される前に、お知らせします。売り切れそうな時だけ、静かにお伝えします。",
              acceptButton: "登録する",
              cancelButton: "あとで",
            },
          },
        });
      } else {
        await OneSignal.User.PushSubscription.optIn();
      }
      cachedOptedIn = OneSignal.User.PushSubscription.optedIn;
      if (cachedOptedIn) trackEvent("push_subscribed");
      render();
    });
  }

  async function unsubscribe() {
    withOneSignal(async function (OneSignal) {
      await OneSignal.User.PushSubscription.optOut();
      cachedOptedIn = OneSignal.User.PushSubscription.optedIn;
      render();
    });
  }

  var MESSAGES = {
    unavailable:
      "通知サービスへ接続できませんでした。通信状態を確認して、ページを開き直してください。",
    loading: "通知の設定を確認しています。",
    unsupported:
      "このブラウザでは通知を受け取れません。新しい注意報はこのサイトで確認できます。",
    denied:
      "通知は止まっています。再開したいときは、端末の設定でこのサイトの通知を許可してください。",
    granted:
      "通知を受け取っています。新しい注意報・警報・答え合わせを、サイトへの公開と同時に送ります。",
    default:
      "まだ通知は送っていません。下のボタンを押すと、ブラウザの許可画面が出ます。",
  };

  function showMessage(text) {
    document.querySelectorAll("[data-push-message]").forEach(function (el) {
      el.textContent = text;
    });
  }

  function render() {
    var state = detectState();

    document.querySelectorAll("[data-push-subscribe]").forEach(function (btn) {
      btn.hidden = !(
        state === "default" ||
        state === "need_home" ||
        state === "loading" ||
        state === "unavailable"
      );
      btn.disabled = state === "loading";
      btn.textContent = "通知を受け取る";
    });

    document.querySelectorAll("[data-push-unsubscribe]").forEach(function (btn) {
      btn.hidden = state !== "granted";
      btn.textContent = "通知を止める";
    });

    if (state === "need_home") {
      showMessage(
        "iPhoneでは、ホーム画面に追加したアイコンから開いたときだけ通知が届きます。"
      );
    } else if (MESSAGES[state]) {
      showMessage(MESSAGES[state]);
    } else {
      showMessage("");
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-push-subscribe]").forEach(function (btn) {
      btn.addEventListener("click", subscribe);
    });
    document.querySelectorAll("[data-push-unsubscribe]").forEach(function (btn) {
      btn.addEventListener("click", unsubscribe);
    });

    // ポップアップが閉じたらガードを戻し、以後そのページで自動表示が
    // 描画されても見えない状態を保つ。
    withOneSignal(function (OneSignal) {
      if (OneSignal.Slidedown && OneSignal.Slidedown.addEventListener) {
        OneSignal.Slidedown.addEventListener("slidedownClosed", function () {
          document.documentElement.classList.remove("yohou-prompt-open");
        });
      }
    });

    // SDK の実際の購読状態を読み、ブラウザ許可だけで「購読中」と誤表示しない。
    withOneSignal(function (OneSignal) {
      cachedOptedIn = OneSignal.User.PushSubscription.optedIn;
      OneSignal.User.PushSubscription.addEventListener("change", function () {
        cachedOptedIn = OneSignal.User.PushSubscription.optedIn;
        render();
      });
      render();
    });

    render();
  });

  document.addEventListener("yohou:onesignal-ready", render);
  document.addEventListener("yohou:onesignal-failed", render);
  document.addEventListener("yohou:push-change", render);

  window.YohouPush = {
    detectState: detectState,
    subscribe: subscribe,
    unsubscribe: unsubscribe,
  };
})();
