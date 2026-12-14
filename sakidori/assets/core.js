/* もう、買ったよ。（仮称）端末内ロジック。サーバー通信なし。ここに保存した記録は「この端末のあなたの記録」であり、
   全読者の集計・第三者に証明できる日時としては使いません。 */
(function(root,factory){ if(typeof module==='object'&&module.exports){module.exports=factory()} else {root.RK=factory()} })(typeof self!=='undefined'?self:this,function(){
'use strict';
var ACTIONS={ // 参加の入口12個 + 付随行動
  want:'私も欲しい', price_ok:'この価格なら買いたい', knew:'私はもう知っていた', bought:'私はもう買った', used:'私はもう使った',
  found_local:'私の近所で見つけた', found_abroad:'海外で見つけた', found_similar:'日本で似た商品を見つけた',
  will_trend:'これは流行ると思う', wont_trend:'私は流行らないと思う', notify_me:'発売されたら教えてほしい', info:'新しい情報を提供する',
  fav:'お気に入り', skip:'購入を見送った', review:'レビュー', ai_searched:'自分のAIで探索した', jp_launch_buy:'日本で発売されたら買いたい', buy_now:'今すぐ買いたい'
};
var EXCLUSIVE=[['will_trend','wont_trend']]; // どちらか一方
function pad(n){return (n<10?'0':'')+n}
function jstDate(d){ // 日本時間のYYYY-MM-DD
  d=d||new Date(); var t=new Date(d.getTime()+9*3600*1000);
  return t.getUTCFullYear()+'-'+pad(t.getUTCMonth()+1)+'-'+pad(t.getUTCDate());
}
function dayNum(s){var p=s.split('-');return Date.UTC(+p[0],+p[1]-1,+p[2])/86400000}
function daysBetween(a,b){return Math.round(dayNum(b)-dayNum(a))}
function validDate(s){if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return false;var t=dayNum(s);return !isNaN(t)&&new Date(t*86400000).toISOString().slice(0,10)===s} /* 2026-02-30 のような存在しない日付も不可（fix_v1で修正） */

/* ---- 先取り日数の計算 ----
 media: {date:'YYYY-MM-DD'|null, same_product:'confirmed'|'different_model'|'unconfirmed', level:'L1'|'L2'|'L3', scope:'product'|'category'}
 rec:   {self_date, received_date}  self_date=本人申告の出来事日, received_date=システム受付日(JST)
 戻り値: {state, days_self, days_received, note}                                                   */
/* 掲載として数えるかの共通ゲート（受付日基準・編集部公開基準・レビュー受付基準の全てに同じものを使う）。数えない場合は {state,note}、数える場合は null */
function mediaGate(media){
  if(!media||!media.date) return {state:'observing',note:'観測中（対象の掲載をまだ確認できていません）'};
  if(media.same_product==='different_model') return {state:'not_counted',note:'型番・仕様が違うため、この商品の掲載に数えません'};
  if(media.same_product!=='confirmed') return {state:'pending',note:'同一商品かどうかの確認待ち（判定保留）'};
  if(media.scope==='category') return {state:'not_counted',note:'商品群の特集だけでは、個別商品の掲載に数えません'};
  if(media.level==='L1') return {state:'not_counted',note:'言及のみ（L1）は掲載に数えません'};
  return null;
}
function leadTime(rec,media,deadline){
  var g=mediaGate(media); if(g) return g;
  var out={state:'',days_self:null,days_received:null,note:'',late:false};
  if(deadline&&daysBetween(deadline,media.date)>0) out.late=true;
  var rc=rec.received_date, sd=rec.self_date;
  if(!rc&&!sd) return {state:'no_data',note:'記録がありません'};
  var dr=rc?daysBetween(rc,media.date):null, ds=sd?daysBetween(sd,media.date):null;
  out.days_received=dr; out.days_self=ds;
  if(dr!==null&&dr<0){ out.state='after'; out.note='掲載より後の記録です。事前記録には数えません（'+(-dr)+'日後）'; return out; }
  if(dr===0){ out.state='same_day'; out.note='同日の記録です。掲載との先後は不明です'; return out; }
  if(dr===null&&ds!==null){ out.state='self_only'; out.note='本人申告の日付のみ（受付日時の記録なし）。事前記録とは区別します'; return out; }
  out.state='before';
  out.note='受付 '+rc+' から '+dr+' 日前'+(ds!==null&&ds!==dr?'（本人申告日からは '+ds+' 日前。申告日は証明ではありません）':'');
  if(out.late) out.note+='。ただし判定期限（'+deadline+'）より後の掲載です';
  return out;
}

/* ---- 先取り日数：基準を3つ並べて個別に計算する（修正2） ----
 基準：received＝この端末の記録の受付日時／editorial＝編集部の初回公開日時／review＝この端末のレビュー受付日時
 stamp：'YYYY-MM-DD'（日付のみ。時刻は不明）または、タイムゾーン付きの日時（'2026-12-14T09:00:00+09:00' / 'Z'）。
        タイムゾーンの無い日時は端末依存で日付がずれるため受け付けない（invalid_time）。日時は日本時間の日付に直してから日数を数える。
 ルール（3基準とも同じ）：同日は先後不明／掲載より後の記録は事前記録に数えない／型番違い・商品群特集・L1・同一商品未確認は数えない */
var BASIS_LABEL={received:'あなたの記録の受付',editorial:'編集部の初回公開',review:'あなたのレビューの受付'};
function toJstDate(stamp){
  if(!stamp) return {date:null,precise:false,err:'none'};
  if(/^\d{4}-\d\d-\d\d$/.test(stamp)) return validDate(stamp)?{date:stamp,precise:false}:{date:null,err:'bad'};
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)$/.test(stamp)) return {date:null,err:'tz'};
  var t=Date.parse(stamp); if(isNaN(t)) return {date:null,err:'bad'};
  return {date:jstDate(new Date(t)),precise:true};
}
function leadFromBasis(basis,stamp,media,deadline,opt){
  opt=opt||{}; var label=BASIS_LABEL[basis]||basis;
  var out={basis:basis,label:label,base_date:null,days:null,state:'',note:'',late:false};
  var g=mediaGate(media); if(g){out.state=g.state;out.note=g.note;return out}
  if(basis==='editorial'&&opt.published===false){out.state='unpublished';out.note='編集部はまだ公開していません（プレビュー）。公開日時が決まるまで、この基準は使いません';return out}
  var b=toJstDate(stamp);
  if(b.err==='none'){out.state='no_data';out.note=label+'の記録がありません';return out}
  if(b.err==='tz'){out.state='invalid_time';out.note=label+'の日時にタイムゾーンの指定がないため、日数を数えません';return out}
  if(b.err){out.state='invalid_time';out.note=label+'の日付の形式が正しくありません';return out}
  out.base_date=b.date; out.precise=b.precise;
  var d=daysBetween(b.date,media.date); out.days=d;
  var when=label+' '+b.date+(b.precise?'':'（日付のみ。時刻の記録なし）');
  if(deadline&&daysBetween(deadline,media.date)>0) out.late=true;
  if(d<0){out.state='after';out.note=when+'は掲載より後です。事前記録には数えません（'+(-d)+'日後）';return out}
  if(d===0){out.state='same_day';out.note=when+'は掲載と同日です。掲載との先後は不明です';return out}
  out.state='before'; out.note=when+' から '+d+' 日前';
  if(out.late) out.note+='。ただし判定期限（'+deadline+'）より後の掲載です';
  return out;
}
/* ctx: {rec:{received_at,received_date}, editorial:{at|date, published}, review:{received_at|received_date}|null}  戻り値：3基準の結果 */
function leadAll(ctx,media,deadline){
  ctx=ctx||{}; var rec=ctx.rec||{}, ed=ctx.editorial||{}, rv=ctx.review||null;
  return {
    received:leadFromBasis('received',rec.received_at||rec.received_date||null,media,deadline),
    editorial:leadFromBasis('editorial',ed.at||ed.date||null,media,deadline,{published:ed.published}),
    review:leadFromBasis('review',rv?(rv.received_at||rv.received_date||null):null,media,deadline)
  };
}
/* 編集部予報の判定（規程v2.0：120日以内・L2以上・同一商品）。後から基準を変えて的中にしない */
function judgeForecast(f,media){
  if(!media||!media.date) return {result:'pending',note:'観測中'};
  if(media.same_product==='different_model') return {result:'pending',note:'型番違いのため数えない'};
  if(media.same_product!=='confirmed') return {result:'hold',note:'判定保留（同一商品の確認待ち）'};
  if(media.level==='L1') return {result:'pending',note:'L1（言及のみ）は数えない'};
  if(media.scope==='category') return {result:'pending',note:'商品群の特集は個別商品の的中にしない'};
  var d=daysBetween(f.registered,media.date);
  if(d<0) return {result:'invalid',note:'登録前の放送。的中に数えない'};
  if(d>f.window_days) return {result:'miss_late',note:'はずれ（期限後到達として別記録）。'+d+'日目'};
  return {result:'hit',note:'的中。登録から'+d+'日目'};
}

/* ---- 保存 ---- */
function mem(){var m={};return {getItem:function(k){return k in m?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]}}}
function Store(ns,storage,clock){
  this.ns=ns||'rk.v1'; this.st=storage||(typeof localStorage!=='undefined'?localStorage:mem()); this.clock=clock||function(){return new Date()};
}
Store.prototype._load=function(){try{return JSON.parse(this.st.getItem(this.ns+'.records')||'[]')}catch(e){return []}};
Store.prototype._save=function(a){this.st.setItem(this.ns+'.records',JSON.stringify(a))};
Store.prototype.all=function(){return this._load()};
Store.prototype.forItem=function(id){return this._load().filter(function(r){return r.item_id===id})};
Store.prototype.get=function(id,action,sub){return this._load().filter(function(r){return r.item_id===id&&r.action===action&&(r.sub||'')===(sub||'')})[0]||null};
Store.prototype.has=function(id,action,sub){return !!this.get(id,action,sub)};
Store.prototype.settings=function(){try{return Object.assign({public_review:false,aggregate:false,notify:false},JSON.parse(this.st.getItem(this.ns+'.settings')||'{}'))}catch(e){return {public_review:false,aggregate:false,notify:false}}};
Store.prototype.setSettings=function(s){this.st.setItem(this.ns+'.settings',JSON.stringify(Object.assign(this.settings(),s)))};
/* 同じ商品への同じ行動は1つだけ（重複登録しない）。同じ行動の2回目は「更新」として扱う（人数を水増ししない）。 */
Store.prototype.put=function(id,action,opt){
  opt=opt||{}; var a=this._load(), sub=opt.sub||''; var now=this.clock();
  var ex=a.filter(function(r){return r.item_id===id&&r.action===action&&(r.sub||'')===sub})[0];
  if(opt.self_date&&!validDate(opt.self_date)) throw new Error('日付の形式が正しくありません');
  if(ex){
    var ch={}; var changed=false;
    if(opt.self_date!==undefined&&opt.self_date!==ex.self_date){ if(ex.self_date){ch.self_date=[ex.self_date,opt.self_date]} /* 初回の日付入力は訂正ではない */ ex.self_date=opt.self_date;changed=true; if(!ex.self_date||!ch.self_date){ex._first=true} }
    if(opt.payload){var p0=JSON.stringify(ex.payload||{}),p1=JSON.stringify(opt.payload);if(p0!==p1){ch.payload=[ex.payload,opt.payload];ex.payload=opt.payload;changed=true}}
    if(changed){delete ex._first; if(Object.keys(ch).length){ex.revisions=(ex.revisions||[]);ex.revisions.push({at:now.toISOString(),changes:ch})}}
    this._save(a); return {rec:ex,created:false,changed:changed,duplicate:!changed};
  }
  if(EXCLUSIVE.some(function(p){return p.indexOf(action)>=0})){ // 流行る/流行らないは排他
    EXCLUSIVE.forEach(function(p){ if(p.indexOf(action)>=0){ p.forEach(function(o){ if(o!==action){ a=a.filter(function(r){return !(r.item_id===id&&r.action===o)}) } }) } });
  }
  var rec={rid:'r'+now.getTime().toString(36)+Math.random().toString(36).slice(2,6),item_id:id,action:action,sub:sub,
    self_date:opt.self_date||null, received_at:now.toISOString(), received_date:jstDate(now), payload:opt.payload||null, revisions:[], visibility:'private'};
  a.push(rec); this._save(a); return {rec:rec,created:true,changed:true,duplicate:false};
};
Store.prototype.remove=function(rid){var a=this._load();var n=a.length;a=a.filter(function(r){return r.rid!==rid});this._save(a);return n-a.length};
Store.prototype.removeAction=function(id,action,sub){var a=this._load();var n=a.length;a=a.filter(function(r){return !(r.item_id===id&&r.action===action&&(r.sub||'')===(sub||''))});this._save(a);return n-a.length};
Store.prototype.clearAll=function(){this.st.removeItem(this.ns+'.records');this.st.removeItem(this.ns+'.settings')};
Store.prototype.exportJSON=function(){return JSON.stringify({format:'rk-notebook-v1',ns:this.ns,exported_at:this.clock().toISOString(),note:'この端末内の自己記録です。第三者に証明できる日時ではありません。',records:this._load()},null,1)};
Store.prototype.counts=function(id){var c={};this.forItem(id).forEach(function(r){c[r.action]=(c[r.action]||0)+1});return c};

/* ---- テスト実演（TEST名前空間・仮想時計）: 予想→再訪→購入申告→レビュー→後日の掲載→先取り日数→訂正→削除 ---- */
function runScenario(storage){
  var T=0; var base=Date.parse('2026-12-14T09:00:00+09:00');
  var clock=function(){return new Date(base+T)};
  var day=86400000, log=[]; function L(s){log.push(s)}
  var s=new Store('rk.test.v1',storage,clock); s.clearAll();
  var ITEM='TEST-0001', f={registered:'2026-12-14',window_days:120};
  L('［TEST］テスト用の商品「TEST-0001（実在しない商品）」。実データには混ざりません。');
  var r1=s.put(ITEM,'will_trend'); L('1 予想登録：「流行ると思う」を受付 '+r1.rec.received_date+'（作成='+r1.created+'）');
  var r1b=s.put(ITEM,'will_trend'); L('2 同じ行動をもう一度押した：重複='+r1b.duplicate+'／件数='+s.forItem(ITEM).filter(function(r){return r.action==='will_trend'}).length+'（水増しなし）');
  T+=2*day; L('3 再訪（+2日、'+jstDate(clock())+'）：保存された記録='+s.forItem(ITEM).length+'件を再表示');
  T+=1*day; var b=s.put(ITEM,'bought',{self_date:'2026-12-16'}); L('4 購入申告：本人申告日 2026-12-16／受付 '+b.rec.received_date);
  T+=7*day; var rv=s.put(ITEM,'review',{payload:{rating:'4',text:'（テスト用レビュー）',kind:'experience'}}); L('5 レビュー保存：受付 '+rv.rec.received_date);
  var media={date:'2027-01-23',same_product:'confirmed',level:'L2',scope:'product'};
  var lt=leadTime(b.rec,media,'2027-04-13'); L('6 後日の掲載（2027-01-23、同一商品・L2）を確認 → '+lt.note);
  L('   予報の判定：'+judgeForecast(Object.assign({},f),media).note);
  var wrong=s.put(ITEM,'bought',{self_date:'2026-12-17'}); var lt2=leadTime(wrong.rec,media,'2027-04-13');
  L('7 訂正：購入申告日を 2026-12-16 → 2026-12-17 に修正（訂正履歴 '+wrong.rec.revisions.length+'件を保持）。本人申告日からの日数 '+lt.days_self+' → '+lt2.days_self+'。受付日基準は '+lt2.days_received+' 日のまま（受付日は訂正できない）');
  L('8 ケース検証');
  var e1=leadTime({received_date:'2026-12-14',self_date:'2026-12-14'},{date:'2027-05-01',same_product:'confirmed',level:'L2',scope:'product'},'2027-04-13'); L('   期限切れ：'+e1.note);
  L('   期限切れの予報判定：'+judgeForecast(f,{date:'2027-05-01',same_product:'confirmed',level:'L2',scope:'product'}).note);
  var e2=leadTime({received_date:'2027-01-23',self_date:'2027-01-20'},media,'2027-04-13'); L('   同日（受付が掲載当日）：'+e2.note);
  var e2b=leadTime({received_date:'2027-01-25',self_date:'2027-01-01'},media,'2027-04-13'); L('   放送後に過去日付を入力：'+e2b.note);
  var e3=leadTime(b.rec,{date:'2027-01-23',same_product:'different_model',level:'L2',scope:'product'},'2027-04-13'); L('   型番違い：'+e3.note);
  var e4=leadTime(b.rec,null,'2027-04-13'); L('   データなし（掲載の確認なし）：'+e4.note);
  var e5=leadTime(b.rec,{date:'2027-01-23',same_product:'confirmed',level:'L2',scope:'category'},'2027-04-13'); L('   商品群の特集のみ：'+e5.note);
  L('   記録ゼロの商品：'+s.forItem('TEST-0002').length+'件 → 「まだ記録がありません」と表示');
  var n=s.removeAction(ITEM,'review'); L('9 削除：レビューを削除（'+n+'件）。残り '+s.forItem(ITEM).length+'件');
  s.clearAll(); L('10 全削除：TEST名前空間を空にした（残り '+s.all().length+'件）。実データの名前空間 rk.v1 には触れていない。');
  return {log:log,checks:{dup:r1b.duplicate,lead:lt.days_received,lead_after_fix:lt2.days_self,lead_self:lt.days_self,expired_note:e1.note,same_day:e2.state,after:e2b.state,model:e3.state,none:e4.state,category:e5.state}};
}
return {ACTIONS:ACTIONS,jstDate:jstDate,daysBetween:daysBetween,validDate:validDate,leadTime:leadTime,mediaGate:mediaGate,toJstDate:toJstDate,leadFromBasis:leadFromBasis,leadAll:leadAll,BASIS_LABEL:BASIS_LABEL,judgeForecast:judgeForecast,Store:Store,runScenario:runScenario,mem:mem};
});
