/* 見張り機能（端末内だけで完結する／OneSignal 本番パッケージ用）
 *
 * 設計（個人情報ゼロ）:
 *   - 見張りリストは localStorage（キー: yohou.watch.v1）にだけ保存する。
 *     サーバーへは送らない。レイクラムが持つのは OneSignal の
 *     タグ別購読数の集計だけ。
 *   - 見張りを付けると OneSignal タグ `watch_{項目ID}` = "1" を付ける
 *     （状態変化のプッシュをその項目の見張り手だけに届けるため）。
 *     外すとタグも外す。
 *   - 状態の照合: サイトを開いたとき data/watch-feed.json を読み、
 *     前回見た状態（localStorage: yohou.watch.seen.v1）と比べて
 *     変わった項目を「変わったお知らせ」として誌面内に表示する。
 *
 * 項目IDの形式: {種類}-{連番} 例: urikire-24
 * 状態遷移と通知の原則は DESIGN.md「3. 見張りの状態機械」を参照。
 */
(function () {
  "use strict";

  var LIST_KEY = "yohou.watch.v1"; // [{id, title, addedAt}]
  var SEEN_KEY = "yohou.watch.seen.v1"; // {id: state}
  // トップ／個別ページ／バックナンバーでも同じフィードを指すよう絶対パスにする。
  var FEED_URL = "/aio/yohou/data/watch-feed.json";
  // プッシュ対象の状態（フィード側の state と一致させる）
  var NOTIFY_STATES = ["broadcast_set", "soldout_measured", "judged_hit", "judged_miss", "judged_leak"];

  function loadList() {
    try {
      return JSON.parse(localStorage.getItem(LIST_KEY) || "[]");
    } catch (e) {
      return [];
    }
  }
  function saveList(list) {
    localStorage.setItem(LIST_KEY, JSON.stringify(list));
  }
  function loadSeen() {
    try {
      return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}");
    } catch (e) {
      return {};
    }
  }
  function saveSeen(seen) {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  }
  function isWatching(id) {
    return loadList().some(function (w) {
      return w.id === id;
    });
  }

  function setTag(id, on) {
    if (window.__yohouPushConfigured === false) return;
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async function (OneSignal) {
      if (on) {
        OneSignal.User.addTag("watch_" + id.replace(/-/g, "_"), "1");
      } else {
        OneSignal.User.removeTag("watch_" + id.replace(/-/g, "_"));
      }
    });
  }

  // GA4 イベント計測（2026-12-13 追加。命令A13：L2行動「見張り登録」の計測。
  // タグが無いページでは何もしない。端末内のリスト自体は従来どおり送らない）
  function trackEvent(name) {
    try {
      if (typeof window.gtag === "function") {
        window.gtag("event", name, { event_category: "watch" });
      }
    } catch (e) {
      /* 計測の失敗で見張りの動きを止めない */
    }
  }

  function addWatch(id, title) {
    var list = loadList();
    if (!list.some(function (w) { return w.id === id; })) {
      list.push({ id: id, title: title || id, addedAt: new Date().toISOString() });
      saveList(list);
      trackEvent("watch_added");
    }
    setTag(id, true);
    renderButtons();
  }

  function removeWatch(id) {
    saveList(
      loadList().filter(function (w) {
        return w.id !== id;
      })
    );
    setTag(id, false);
    renderButtons();
  }

  /* ---- 見張るボタンの表示（components/watch-button.html と対） ---- */
  function renderButtons() {
    document.querySelectorAll("[data-watch-button]").forEach(function (btn) {
      var id = btn.getAttribute("data-watch-button");
      var on = isWatching(id);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("is-watching", on);
      var label = btn.querySelector("[data-watch-label]");
      if (label) label.textContent = on ? "見張っています" : "見張る";
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-watch-button]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-watch-button");
        var title = btn.getAttribute("data-watch-title") || id;
        if (isWatching(id)) removeWatch(id);
        else addWatch(id, title);
      });
    });
    renderButtons();
    checkChanges();
    renderWatchList();
  });

  /* ---- 状態照合：前回見た状態からの変化を誌面内に知らせる ---- */
  async function checkChanges() {
    var box = document.querySelector("[data-watch-changes]");
    if (!box) return;
    var list = loadList();
    if (list.length === 0) return;

    var feed;
    try {
      var res = await fetch(FEED_URL, { cache: "no-cache" });
      if (!res.ok) return;
      feed = await res.json();
    } catch (e) {
      return; // フィードが無い間は静かに何もしない
    }
    var items = {};
    (feed.items || []).forEach(function (it) {
      items[it.id] = it;
    });

    var seen = loadSeen();
    var changes = [];
    list.forEach(function (w) {
      var it = items[w.id];
      if (!it) return;
      var prev = seen[w.id];
      if (prev === undefined) {
        // 初回は「今の状態」を覚えるだけ（過去分を変化として出さない）
        seen[w.id] = it.state;
        return;
      }
      if (prev !== it.state) {
        changes.push({ watch: w, item: it, prev: prev });
        seen[w.id] = it.state;
      }
    });
    saveSeen(seen);

    if (changes.length === 0) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    var ul = box.querySelector("[data-watch-changes-list]");
    if (!ul) return;
    ul.innerHTML = "";
    changes.forEach(function (c) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = c.item.url || "#";
      a.textContent = c.item.title + "：" + (c.item.state_label || c.item.state);
      li.appendChild(a);
      if (c.item.source_name && c.item.updated_at) {
        var small = document.createElement("small");
        small.textContent = "（根拠：" + c.item.source_name + "／" + c.item.updated_at + "）";
        li.appendChild(small);
      }
      ul.appendChild(li);
    });
  }

  /* ---- 見張りリストの表示（トップ等の [data-watch-list] 置き場用） ---- */
  function renderWatchList() {
    var box = document.querySelector("[data-watch-list]");
    if (!box) return;
    var list = loadList();
    if (list.length === 0) {
      box.innerHTML = "<p>まだ見張っている物はありません。気になる注意報で「見張る」を押すと、ここに並びます。見張りリストはこの端末の中だけに保存されます。</p>";
      return;
    }
    var ul = document.createElement("ul");
    list.forEach(function (w) {
      var li = document.createElement("li");
      li.textContent = w.title + " ";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "見張りをやめる";
      btn.addEventListener("click", function () {
        removeWatch(w.id);
        renderWatchList();
      });
      li.appendChild(btn);
      ul.appendChild(li);
    });
    box.innerHTML = "";
    box.appendChild(ul);
  }

  window.YohouWatch = {
    add: addWatch,
    remove: removeWatch,
    isWatching: isWatching,
    list: loadList,
    NOTIFY_STATES: NOTIFY_STATES,
  };
})();
