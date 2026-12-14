/* 画面の動作。保存はすべてこの端末内（localStorage）。サーバー送信はしません。 */
(function(){
'use strict';
var q=new URLSearchParams(location.search);
if(q.get('test')==='1')sessionStorage.setItem('rk.mode','test'); if(q.get('test')==='0')sessionStorage.removeItem('rk.mode');
var TEST=sessionStorage.getItem('rk.mode')==='test';
var store=new RK.Store(TEST?'rk.test.v1':'rk.v1');
var body=document.body, ROOT=body.getAttribute('data-root')||'./', PAGE=body.getAttribute('data-page')||'';
var INDEX=window.RK_INDEX||[]; function itemName(id){var x=INDEX.filter(function(i){return i.id===id})[0];return x?x.name:id}
function $(s,c){return (c||document).querySelector(s)} function $$(s,c){return [].slice.call((c||document).querySelectorAll(s))}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
var tt;function toast(m){var t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';document.body.appendChild(t)}t.textContent=m;t.style.display='block';clearTimeout(tt);tt=setTimeout(function(){t.style.display='none'},3200)}
var A=RK.ACTIONS, DATEACT=['bought','used','knew','found_local','found_abroad','found_similar'];
function pageUrl(){return location.href.split('#')[0].split('?')[0]}
function rootUrl(){return new URL(ROOT,location.href).href.split('?')[0]}
if(TEST){var b=document.createElement('div');b.className='preview-bar';b.innerHTML='<b>TESTモード</b>：この画面の記録は実データではなく、テスト用の保存領域（rk.test.v1）に入ります。　<a href="?test=0" style="color:#fff">TESTモードを終える</a>';document.body.insertBefore(b,document.body.firstChild)}

/* ---- 更新停止の表示：data/update_status.json の最終成功時刻が期限を超えていたら帯を出す（期限内・ファイル無しなら何も出さない） ---- */
(function(){try{fetch(ROOT+'data/update_status.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(s){
  if(!s||!s.last_success_at)return; var age=(Date.now()-Date.parse(s.last_success_at))/3600000; if(!(age>(s.max_age_hours||26)))return;
  var b=document.createElement('div');b.className='preview-bar stale-bar';b.setAttribute('data-stale','1');
  b.innerHTML='<b>更新が止まっている可能性があります</b>：最終更新（成功）'+esc(String(s.last_success_at).slice(0,16).replace('T',' '))+'（日本時間）から '+Math.floor(age)+' 時間が経っています。表示内容が古い場合があります。';
  document.body.insertBefore(b,document.body.firstChild)}).catch(function(){})}catch(e){}})();

/* ---- 参加ボタン ---- */
function refreshActs(){
  $$('[data-act]').forEach(function(btn){
    var id=btn.getAttribute('data-item'),act=btn.getAttribute('data-act');
    var on=store.has(id,act); btn.classList.toggle('on',on); btn.setAttribute('aria-pressed',on?'true':'false');
  });
  $$('[data-local-count]').forEach(function(el){
    var id=el.getAttribute('data-local-count'),c=store.counts(id),n=0,parts=[];
    Object.keys(c).forEach(function(k){n+=c[k];parts.push((A[k]||k))});
    el.innerHTML=n?('<b>この端末のあなたの記録：'+n+'件</b>（'+esc(parts.join('・'))+'）。<a href="'+ROOT+'notebook/index.html'+(TEST?'?test=1':'')+'">私の先取り手帳で見る・直す・削除する</a>'):'<b>この端末のあなたの記録：まだありません。</b>ボタンを押すと、この端末だけに保存します。';
  });
  $$('[data-price]').forEach(function(b){var id=b.getAttribute('data-item');var r=store.get(id,'price_ok');b.classList.toggle('on',!!(r&&r.payload&&r.payload.band===b.getAttribute('data-price')))});
  $$('[data-datelist]').forEach(renderDates);
  $$('[data-leadbasis]').forEach(renderLeadBasis);
  $$('[data-ai-list]').forEach(function(el){var id=el.getAttribute('data-ai-list');var n=store.forItem(id).filter(function(r){return r.action==='ai_request'}).length;el.textContent=n?('この端末でAI依頼文をコピーした回数：'+n+'種類（購入には数えません）'):''});
  $$('[data-reviews]').forEach(renderReviews);
  $$('[data-infos]').forEach(renderInfos);
}
function renderDates(el){
  var id=el.getAttribute('data-datelist'),h='';
  DATEACT.forEach(function(a){var r=store.get(id,a);if(r){h+='<div class="two" style="align-items:end;margin-top:8px"><div><label class="f" style="margin:0">「'+A[a]+'」はいつのこと？（任意）</label><input type="date" data-dateinput="'+a+'" value="'+(r.self_date||'')+'"></div><div><button class="btn sm" data-datesave="'+a+'" data-item="'+id+'">日付を保存・訂正</button> <span class="sm">受付日 '+r.received_date+(r.revisions&&r.revisions.length?'／訂正履歴 '+r.revisions.length+'件':'')+'</span></div></div>'}});
  el.innerHTML=h?('<div class="box soft">'+h+'<p class="sm" style="margin:10px 0 0">本人申告の日付は、あなたの記録です。第三者に証明できる日時ではありません。</p></div>'):'';
}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');
  if(b){var id=b.getAttribute('data-item'),act=b.getAttribute('data-act');
    if(store.has(id,act)){store.removeAction(id,act);toast('「'+A[act]+'」を取り消しました')}
    else{store.put(id,act);toast('「'+A[act]+'」をこの端末に保存しました。手帳で確認・削除できます')}
    refreshActs();return}
  var p=e.target.closest('[data-price]');
  if(p){var id2=p.getAttribute('data-item'),band=p.getAttribute('data-price');var cur=store.get(id2,'price_ok');
    if(cur&&cur.payload&&cur.payload.band===band){store.removeAction(id2,'price_ok');toast('希望価格を取り消しました')}
    else{store.put(id2,'price_ok',{payload:{band:band,label:p.textContent.trim()}});toast('希望価格「'+p.textContent.trim()+'」をこの端末に保存しました')}
    refreshActs();return}
  var ds=e.target.closest('[data-datesave]');
  if(ds){var a=ds.getAttribute('data-datesave'),id3=ds.getAttribute('data-item');var inp=ds.closest('.two').querySelector('[data-dateinput]');
    if(inp.value&&!RK.validDate(inp.value)){toast('日付の形式が正しくありません');return}
    var r=store.put(id3,a,{self_date:inp.value||null});toast(r.changed?'日付を保存しました（訂正履歴を残しています）':'変更はありません');refreshActs();return}
  var cp=e.target.closest('[data-copy]');
  if(cp){var ta=document.getElementById(cp.getAttribute('data-copy'));copyText(ta.value);
    var pid=cp.getAttribute('data-item'),key=cp.getAttribute('data-key');if(pid&&key){store.put(pid,'ai_request',{sub:key,payload:{key:key}})}
    toast('コピーしました。使うAIに貼り付けてください');refreshActs();return}
  var ai=e.target.closest('[data-ailink]');
  if(ai){var ta2=document.getElementById(ai.getAttribute('data-ailink'));copyText(ta2.value);toast('依頼文をコピーしました。開いた画面に貼り付けてください')}
  var fl=e.target.closest('[data-flip]');
  if(fl){var tg=document.getElementById(fl.getAttribute('data-flip'));tg.style.display=tg.style.display==='none'?'':'none'}
});
function copyText(t){if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).catch(function(){fallback(t)})}else fallback(t)}
function fallback(t){var x=document.createElement('textarea');x.value=t;document.body.appendChild(x);x.select();try{document.execCommand('copy')}catch(e){}document.body.removeChild(x)}

/* ---- AI依頼文の差し込み ---- */
$$('textarea.prompt').forEach(function(t){t.value=t.value.split('{{PAGE_URL_ROOT}}').join(rootUrl()).split('{{PAGE_URL}}').join(pageUrl())});

/* ---- レビュー ---- */
var rating='';
$$('[data-rate]').forEach(function(b){b.addEventListener('click',function(){rating=b.getAttribute('data-rate');$$('[data-rate]').forEach(function(x){x.classList.toggle('on',x===b)})})});
var rkind='experience';
$$('[data-rkind]').forEach(function(b){b.addEventListener('click',function(){rkind=b.getAttribute('data-rkind');$$('[data-rkind]').forEach(function(x){x.classList.toggle('on',x===b)})})});
var rs=$('#review-save');
if(rs){rs.addEventListener('click',function(){
  var id=rs.getAttribute('data-item');var txt=$('#review-text').value.trim(),place=$('#review-place').value.trim(),price=$('#review-price').value.trim(),sd=$('#review-date').value;
  if(!txt&&!rating){toast('ひとことか、5段階のどちらかを入れてください');return}
  if(sd&&!RK.validDate(sd)){toast('日付の形式が正しくありません');return}
  var sub=rkind; var r=store.put(id,'review',{sub:sub,self_date:sd||null,payload:{kind:rkind,rating:rating,text:txt,place:place,price:price,confirmed_by:'本人の体験として記入（購入の証明なし）'}});
  toast(r.created?'レビューをこの端末に保存しました（まだ公開されていません）':'レビューを更新しました');refreshActs()})}
function renderReviews(el){
  var id=el.getAttribute('data-reviews'),rs=store.forItem(id).filter(function(r){return r.action==='review'}),h='';
  var KL={experience:'使った・食べた感想',disappoint:'期待外れだったところ',skip:'購入を見送った理由'};
  rs.forEach(function(r){var p=r.payload||{};h+='<li><span class="chip rd">'+esc(KL[p.kind]||'')+'</span>'+(p.rating?'★'+esc(p.rating)+'　':'')+esc(p.text||'')+'<div class="sm">受付 '+r.received_date+(r.self_date?'／本人申告日 '+r.self_date:'')+'　<button class="btn sm" data-delrid="'+r.rid+'">削除</button></div></li>'});
  el.innerHTML=h?('<h3>あなたの下書き（この端末内・非公開）</h3><ul class="plain">'+h+'</ul>'):''}
document.addEventListener('click',function(e){var d=e.target.closest('[data-delrid]');if(d){store.remove(d.getAttribute('data-delrid'));toast('削除しました');refreshActs();if(PAGE==='notebook')renderNotebook()}});

/* ---- 情報提供 ---- */
var ikind='',iconf='';
$$('[data-ikind]').forEach(function(b){b.addEventListener('click',function(){ikind=b.getAttribute('data-ikind');$$('[data-ikind]').forEach(function(x){x.classList.toggle('on',x===b)})})});
$$('[data-iconf]').forEach(function(b){b.addEventListener('click',function(){iconf=b.getAttribute('data-iconf');$$('[data-iconf]').forEach(function(x){x.classList.toggle('on',x===b)})})});
function hash(s){var h=0;for(var i=0;i<s.length;i++){h=((h<<5)-h+s.charCodeAt(i))|0}return 'h'+(h>>>0).toString(36)}
var isv=$('#info-save');
function infoPayload(){return {kind:ikind,what:$('#info-what').value.trim(),place:$('#info-place').value.trim(),found_at:$('#info-when').value,price:$('#info-price').value.trim(),url:$('#info-url').value.trim(),confirmed:iconf,raw:$('#info-paste').value.trim()}}
if(isv){
  $('#info-parse').addEventListener('click',function(){
    var t=$('#info-paste').value;function g(label){var m=t.match(new RegExp('[・\\-\\*]?\\s*'+label+'[^：:\\n]*[：:]\\s*([^\\n]*)'));return m?m[1].trim():''}
    var w=g('見つけたこと'),pl=g('見つけた場所'),pr=g('価格'),u=g('出典URL'),dt=g('日時');
    if(w)$('#info-what').value=w;if(pl)$('#info-place').value=pl;if(pr)$('#info-price').value=pr;if(u)$('#info-url').value=u;
    var m=dt.match(/(\d{4})[-\/年](\d{1,2})[-\/月](\d{1,2})/);if(m)$('#info-when').value=m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);
    /* 確認区分は自動で「確認済み」にしない：本人が選ぶ */
    toast('欄に反映しました。確認の区分は、あなたが選んでください（自動では「確認した」にしません）')});
  isv.addEventListener('click',function(){
    var id=isv.getAttribute('data-item'),p=infoPayload();
    if(!p.what&&!p.raw){toast('「見つけたこと」か、AIの回答の貼り付けのどちらかを入れてください');return}
    if(!p.confirmed){toast('「私が実際に確認した」か「AIの検索結果」のどちらかを選んでください。AIの回答をそのまま確認済みにはしません');return}
    var r=store.put(id,'info',{sub:hash(JSON.stringify(p)),payload:p});
    toast(r.duplicate?'同じ内容はすでに保存されています（重複して数えません）':'この端末に保存しました。まだレイクラムには送られていません');refreshActs()});
  $('#info-mail').addEventListener('click',function(){
    var p=infoPayload();var t='【レイクラムへの情報提供】\n商品：'+itemName(isv.getAttribute('data-item'))+'\n見つけたこと：'+p.what+'\n場所：'+p.place+'\n日時：'+p.found_at+'\n価格：'+p.price+'\n出典URL：'+p.url+'\n確認の区分：'+(p.confirmed==='self'?'私が実際に確認した':p.confirmed==='ai'?'AIの検索結果（私は未確認）':'未選択')+'\n\n'+p.raw;
    copyText(t);toast('提供文をコピーしました。メールに貼って info@reiclam.com へ送れます（送信先の仕組みは未整備のため手動です）')})}
function renderInfos(el){var id=el.getAttribute('data-infos'),rs=store.forItem(id).filter(function(r){return r.action==='info'}),h='';
  rs.forEach(function(r){var p=r.payload||{};h+='<li><span class="chip '+(p.confirmed==='self'?'fact':'none')+'">'+(p.confirmed==='self'?'本人が確認':'AIの検索結果・未確認')+'</span>'+esc(p.what||p.raw.slice(0,60))+(p.place?'（'+esc(p.place)+'）':'')+'<div class="sm">受付 '+r.received_date+'　<button class="btn sm" data-delrid="'+r.rid+'">削除</button></div></li>'});
  el.innerHTML=h?('<h3>あなたの提供下書き（この端末内・まだ送信されていません）</h3><ul class="plain">'+h+'</ul>'):''}

/* ---- 探索（find） ---- */
if(PAGE==='find'){
  var st={genre:'',kind:'',stage:''};
  function applyFilter(){var shown=0;$$('.find-row').forEach(function(r){var ok=(!st.genre||r.getAttribute('data-genre').indexOf(st.genre)>=0)&&(!st.kind||r.getAttribute('data-kind')===st.kind)&&(!st.price||r.getAttribute('data-price')==='1');r.style.display=ok?'':'none';if(ok)shown++});$('#find-count').textContent=shown+'件';$('#find-empty').style.display=shown?'none':''}
  $$('[data-f]').forEach(function(b){b.addEventListener('click',function(){var k=b.getAttribute('data-f'),v=b.getAttribute('data-v');var on=b.classList.contains('on');$$('[data-f="'+k+'"]').forEach(function(x){x.classList.remove('on')});if(!on){b.classList.add('on');st[k]=v}else st[k]='';applyFilter()})});
  $('#off-taste').addEventListener('click',function(){
    var seen={};store.all().forEach(function(r){var x=INDEX.filter(function(i){return i.id===r.item_id})[0];if(x)seen[x.genre0]=1});
    var keys=Object.keys(seen);var box=$('#off-taste-out');var cand=INDEX.filter(function(i){return !seen[i.genre0]});
    if(!keys.length){box.innerHTML='<p class="sm">あなたの記録がまだないので、好みを知りません。かわりに、ジャンルがふだん目に入りにくい順に出します。</p>'}
    else box.innerHTML='<p class="sm">あなたがまだ何も記録していないジャンル：'+cand.length+'件（この端末内の記録だけで判断。外には送りません）</p>';
    var list=(cand.length?cand:INDEX).slice().sort(function(a,b){return a.genre0<b.genre0?1:-1}).slice(0,4);
    box.innerHTML+='<ul class="plain">'+list.map(function(i){return '<li><a href="'+ROOT+'items/'+i.slug+'/index.html"><b>'+esc(i.name)+'</b></a><span class="sm">　'+esc(i.genre)+'</span></li>'}).join('')+'</ul>'});
  applyFilter();
}

/* ---- 予想ページ：この端末の予想 ---- */
if(PAGE==='forecast'){var f=$('#my-fc');var rs2=store.all().filter(function(r){return r.action==='will_trend'||r.action==='wont_trend'});
  f.innerHTML=rs2.length?('<table class="t"><tr><th>商品</th><th>あなたの予想</th><th>受付日</th></tr>'+rs2.map(function(r){return '<tr><td><a href="'+ROOT+'items/'+(INDEX.filter(function(i){return i.id===r.item_id})[0]||{slug:'#'}).slug+'/index.html">'+esc(itemName(r.item_id))+'</a></td><td>'+A[r.action]+'</td><td>'+r.received_date+'</td></tr>'}).join('')+'</table><p class="sm">この端末のあなたの予想です。全読者の集計ではありません。</p>'):'<div class="empty"><b>この端末のあなたの予想は、まだありません。</b>商品ページで「これは流行ると思う」「私は流行らないと思う」を押すと、日付つきで残ります。</div>'}

/* ---- 手帳 ---- */
var FIX_MEDIA=null; if(TEST&&q.get('media')){FIX_MEDIA={date:q.get('media'),same_product:q.get('same')||'confirmed',level:q.get('level')||'L2',scope:q.get('scope')||'product'}}
function mediaFor(id){return FIX_MEDIA&&id==='ITM-0027'?FIX_MEDIA:((window.RK_MEDIA||{})[id]||null)}
function deadlineFor(id){var x=INDEX.filter(function(i){return i.id===id})[0];return x?x.deadline:null}
/* ---- 先取り日数の表示（3基準：受付日／編集部の初回公開／レビュー受付）。計算は core.js の leadAll ---- */
function indexFor(id){return INDEX.filter(function(i){return i.id===id})[0]||{}}
function leadCtx(id,rec){var ix=indexFor(id);var rv=(rec&&rec.action==='review')?rec:(store.forItem(id).filter(function(r){return r.action==='review'})[0]||null);
  return {rec:rec||{},editorial:{date:ix.first_published||null,published:ix.published===true},review:rv}}
function fmtLead(l,big){var n=l.note; if(n.indexOf(l.label+' ')===0) n=n.slice(l.label.length+1); /* 基準名は太字で先に出すので、文の頭の重複を除く */
  return '<div class="sm"><b>'+esc(l.label)+'</b>：'+(l.state==='before'&&big?'<b style="font-size:22px">'+l.days+'日前</b> ':'')+esc(n)+'</div>'}
function renderLeadBasis(el){
  var id=el.getAttribute('data-leadbasis'),m=mediaFor(id),dl=deadlineFor(id);
  var recs=store.forItem(id).filter(function(r){return r.action!=='review'&&r.action!=='ai_request'}).sort(function(a,b){return a.received_at<b.received_at?-1:1});
  var all=RK.leadAll(leadCtx(id,recs[0]||null),m,dl);
  var h='<div class="box soft"><b>先取り日数の基準</b><span class="sm">（日本時間の日付で、掲載日までを数えます）</span>';
  h+=recs[0]?fmtLead(all.received,true):'<div class="sm"><b>'+esc(RK.BASIS_LABEL.received)+'</b>：まだこの商品への記録がありません</div>';
  h+=fmtLead(all.editorial,true);
  h+=all.review.state==='no_data'?'<div class="sm"><b>'+esc(RK.BASIS_LABEL.review)+'</b>：まだこの端末にレビューがありません</div>':fmtLead(all.review,true);
  el.innerHTML=h+'<p class="sm" style="margin:8px 0 0">同じ日は先後不明、掲載より後の記録は事前記録に数えません。編集部の初回公開は、本番公開までは基準にしません。</p></div>';
}
function renderNotebook(){
  var box=$('#nb-table'),all=store.all();
  var setn=store.settings();$$('[data-set]').forEach(function(c){c.checked=!!setn[c.getAttribute('data-set')]});
  if(!all.length){box.innerHTML='<div class="empty"><b>まだ記録がありません。</b>商品ページのボタンを押すと、ここに日付つきで並びます。</div>';$('#nb-share-sel').innerHTML='';return}
  var h='<ul class="plain nbl">';
  all.sort(function(a,b){return a.received_at<b.received_at?-1:1}).forEach(function(r){
    var m=mediaFor(r.item_id);var cell;
    if(r.action==='ai_request'){cell='<span class="sm">先取り日数：購入ではありません</span>'}
    else{var la=RK.leadAll(leadCtx(r.item_id,r),m,deadlineFor(r.item_id));
      cell=(r.action==='review'?'':fmtLead(la.received,true))+fmtLead(la.editorial,true)+(la.review.state==='no_data'?'':fmtLead(la.review,true))}
    var lab=A[r.action]||r.action; if(r.action==='ai_request')lab='AIに依頼文をコピー（購入ではない）';
    if(r.action==='review'&&r.payload)lab='レビュー（'+esc(r.payload.kind||'')+'）';
    h+='<li><div class="sm">'+esc(itemName(r.item_id))+'</div><b>'+esc(lab)+'</b>'+(r.revisions&&r.revisions.length?' <span class="chip rd">訂正履歴 '+r.revisions.length+'件</span>':'')+'<div class="sm">受付日 '+r.received_date+'／本人申告日 '+(r.self_date||'—')+'</div><div>'+cell+'</div><div class="cta" style="margin-top:8px">'+(DATEACT.indexOf(r.action)>=0||r.action==='review'?'<button class="btn sm" data-fix="'+r.rid+'">日付を訂正</button>':'')+'<button class="btn sm" data-delrid="'+r.rid+'">削除</button></div></li>'});
  box.innerHTML=h+'</ul>';
  $('#nb-share-sel').innerHTML=all.filter(function(r){return r.action!=='ai_request'}).map(function(r){return '<option value="'+r.rid+'">'+esc(itemName(r.item_id))+'／'+esc(A[r.action]||r.action)+'／'+r.received_date+'</option>'}).join('')}
if(PAGE==='notebook'){
  renderNotebook();
  document.addEventListener('click',function(e){var f=e.target.closest('[data-fix]');if(!f)return;var rid=f.getAttribute('data-fix');var r=store.all().filter(function(x){return x.rid===rid})[0];var v=window.prompt('本人申告日を YYYY-MM-DD で入力（空欄で日付なし）。受付日は訂正できません。',r.self_date||'');if(v===null)return;if(v&&!RK.validDate(v)){toast('日付の形式が正しくありません');return}store.put(r.item_id,r.action,{sub:r.sub,self_date:v||null});toast('訂正しました（訂正履歴を残しています）');renderNotebook()});
  $$('[data-set]').forEach(function(c){c.addEventListener('change',function(){var o={};o[c.getAttribute('data-set')]=c.checked;store.setSettings(o);toast('設定を保存しました（この端末内。送信する仕組みはまだありません）')})});
  $('#nb-share-make').addEventListener('click',function(){var rid=$('#nb-share-sel').value;var r=store.all().filter(function(x){return x.rid===rid})[0];if(!r){toast('記録がありません');return}
    var m=mediaFor(r.item_id),lt=RK.leadTime({self_date:r.self_date,received_date:r.received_date},m,deadlineFor(r.item_id));
    var t='「'+itemName(r.item_id)+'」を、'+r.received_date+'に「'+(A[r.action]||r.action)+'」として記録しました。'+(lt.state==='before'?('その後、テレビ・雑誌での掲載を確認：'+lt.days_received+'日前の記録でした。'):'テレビ・雑誌での掲載は、まだ確認できていません（観測中）。')+'\n（自分の端末内の記録です。第三者が日時を証明するものではありません）\n#もう買ったよ（仮称）';
    $('#nb-share-out').value=t});
  $('#nb-share-copy').addEventListener('click',function(){copyText($('#nb-share-out').value);toast('コピーしました')});
  $('#nb-export').addEventListener('click',function(){var blob=new Blob([store.exportJSON()],{type:'application/json'});var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='sakidori-notebook.json';a.click()});
  $('#nb-clear').addEventListener('click',function(){if(window.confirm('この端末の記録を、すべて削除します。元に戻せません。')){store.clearAll();renderNotebook();toast('すべて削除しました')}});
  var run=$('#test-run');if(run)run.addEventListener('click',function(){var r=RK.runScenario(localStorage);$('#test-out').textContent=r.log.join('\n');toast('テスト実演を実行しました（TEST領域のみ使用。終了時に消去）')})
}
refreshActs();
})();
