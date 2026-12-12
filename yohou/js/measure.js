/* 行動の計測（2026-12-13 追加。命令A13：助けた人数の計測配線）
 *
 * 問題解決件数の段階定義 v1（2026-12-12確定）の L2・L3 を GA4 イベントで数える。
 *   - L2 行動のうち「公式ページへの外部クリック」: reiclam.com 以外への
 *     リンクのクリックで official_click を送る（個人は特定しない・匿名集計）。
 *   - L3 解決「結果タップ」: 答え合わせページのボタン
 *     [data-result-tap="bought"] で result_tap_bought、
 *     [data-result-tap="skipped"] で result_tap_skipped を送る。
 *     同じ端末からは1回だけ数える（localStorage で再タップを抑止する。
 *     リスト自体は端末の外へ送らない）。
 * GA4 タグが無いページでは何もしない。計測の失敗でページの動きを止めない。
 */
(function () {
  "use strict";

  var TAP_KEY = "yohou.resulttap.v1";

  function trackEvent(name, category) {
    try {
      if (typeof window.gtag === "function") {
        window.gtag("event", name, { event_category: category });
      }
    } catch (e) {
      /* 計測の失敗で利用者の動きを止めない */
    }
  }

  // 公式ページへの外部クリック（L2）
  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (!/^https?:\/\//i.test(href)) return;
    try {
      var host = new URL(href).hostname;
      if (host && host !== location.hostname && !/(^|\.)reiclam\.com$/.test(host)) {
        trackEvent("official_click", "official");
      }
    } catch (e) {
      /* URLとして読めないリンクは数えない */
    }
  });

  // 結果タップ（L3）
  function tapped() {
    try {
      return !!localStorage.getItem(TAP_KEY);
    } catch (e) {
      return false;
    }
  }
  function markTapped(value) {
    try {
      localStorage.setItem(TAP_KEY, value + ":" + new Date().toISOString());
    } catch (e) {
      /* 保存できなくてもタップ自体は数える */
    }
  }
  function renderTapState() {
    var done = tapped();
    document.querySelectorAll("[data-result-tap]").forEach(function (btn) {
      btn.disabled = done;
    });
    document.querySelectorAll("[data-result-tap-message]").forEach(function (el) {
      el.textContent = done
        ? "記録しました。ありがとうございます。"
        : "注意報を見て、結果がどうだったかを教えてください。名前は要りません。";
    });
  }
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-result-tap]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (tapped()) return;
        var kind = btn.getAttribute("data-result-tap");
        if (kind === "bought") trackEvent("result_tap_bought", "result");
        else if (kind === "skipped") trackEvent("result_tap_skipped", "result");
        else return;
        markTapped(kind);
        renderTapState();
      });
    });
    renderTapState();
  });
})();
