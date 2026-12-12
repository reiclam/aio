(function(){
  var wd = ["日","月","火","水","木","金","土"];
  var now = new Date(new Date().toLocaleString("en-US",{timeZone:"Asia/Tokyo"}));
  var s = now.getFullYear() + "年" + (now.getMonth()+1) + "月" + now.getDate() + "日（" + wd[now.getDay()] + "）";
  document.querySelectorAll("[data-obs-date]").forEach(function(el){ el.textContent = s; });
})();
