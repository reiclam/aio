/* OneSignal 用 Service Worker（本実装・第2段）
 *
 * 置き場所: サイトの公開フォルダ直下（yohou/OneSignalSDKWorker.js）
 * スコープ: このファイルが置かれたフォルダ配下（/aio/yohou/）が対象になる。
 *         サイト全体（/aio/ 配下すべて）を対象にしたい場合は、統合担当が
 *         ルート側の配置を別途判断する（現行は yohou/ 配下のみ）。
 *
 * 中身は OneSignal 公式の1行のみ。自前の push / fetch ハンドラはここに書かない
 * （OneSignal の SW と競合するため。自前処理が必要になったら importScripts の
 *  後段ではなく、OneSignal のドキュメント手順に従って統合すること）。
 */
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
