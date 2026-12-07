/* 📁 일지 한 달치 파일로 저장(12/1 · 사장님 「로컬파일에 일지 파일을 만들어서 매달 한달치씩 파일로 저장해줘」)
   그 달 cafesui.log.YYYY-MM-* 를 사람이 읽는 HTML 한 장으로 → 이 컴퓨터 「다운로드」 폴더에 「카페스이_일지_YYYY-MM.html」.
   매달 1~10일엔 사장님 · 정항아님 컴퓨터 일지 위에 「지난달 일지 파일로 저장」 띠(이 기기에서 저장하면 사라짐 · cafesui.ui.logfile.<달>). */
(function () {
  var btn = document.getElementById("lgFile"); if (!btn) return;
  var WDN = ["일", "월", "화", "수", "목", "금", "토"];
  var ORDER = ["lf143", "lf140", "lf141", "lf142", "lf144", "lf101", "lf102", "lf103", "lf104", "lf105", "lf106", "lf120", "lf123", "lf121", "lf122", "FRUIT", "lf124", "lf111", "lf110", "lf195", "lf196", "lf185", "lf180", "lf181", "lf190", "lf183", "lf184", "lf154", "lf150", "lf151", "lf152", "lf153", "lf197", "lf160", "lf161", "lf162", "lf163", "lf164", "lf166", "lf170", "lf171", "lf172", "lf173", "lf182"];
  var STATIC = { lf151: "손님 흐름 · 만석 · 웨이팅", lf164: "내일 예약 건", lf182: "사장님께 보고할 것" };
  function E(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function P(v) { return E(v).replace(/\r?\n/g, "<br>"); }
  function me() { try { return localStorage.getItem("cafesui.me") || ""; } catch (e) { return ""; } }
  function pad(n) { return String(n).padStart(2, "0"); }
  function ymOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
  function labels() {
    var L = {};
    document.querySelectorAll("#tp4 [data-k]").forEach(function (el) {
      var k = el.dataset.k; if (L[k]) return;
      var t = el.getAttribute("aria-label");
      if (!t) { var lb = el.closest(".mrow2, .lgnum, .lgtext, label"); var sp = lb && lb.querySelector("span"); if (sp) { var c = sp.cloneNode(true); c.querySelectorAll("small,em").forEach(function (x) { x.remove(); }); t = c.textContent.trim(); } }
      L[k] = t || k;
    });
    return L;
  }
  function fruit(f) {
    var a = [];
    for (var n = 1; n <= 8; n++) {
      var nm = String(f["fi" + n + "n"] || "").trim(), q = f["fi" + n + "q"] || "", u = f["fi" + n + "u"] || "", s = f["fi" + n + "s"] || "", p = f["fi" + n + "p"] || "";
      if (!nm && !q && !u && !s && !p) continue;
      a.push((nm || "?") + " " + q + u + " · " + (s || "어디서?") + " · " + (p ? "1개 " + p + (/원/.test(p) ? "" : "원") : "얼마?"));
    }
    return a.join("\n");
  }
  function days(ym) {
    var out = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf("cafesui.log." + ym + "-") === 0) out.push(k); }
    return out.sort();
  }
  function build(ym) {
    var L = labels(), ks = days(ym), body = "", toc = "", nDays = 0;
    ks.forEach(function (k) {
      var o = {}; try { o = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) {}
      var f = o.f || {}, d = k.slice(12), dt = new Date(d + "T00:00:00"), rows = "", seen = {};
      ORDER.concat(Object.keys(f)).forEach(function (fk) {
        if (seen[fk]) return; seen[fk] = 1;
        if (/^fi\d[nqusp]$/.test(fk)) return;
        var v = fk === "FRUIT" ? fruit(f) : f[fk];
        if (v == null || typeof v === "object" || String(v).trim() === "") return;
        var nm = fk === "FRUIT" ? "🍓 과일 입고" : (L[fk] || STATIC[fk] || fk);
        var cls = fk === "lf185" ? ' class="boss"' : (fk === "lf183" || fk === "lf184") ? ' class="red"' : "";
        rows += "<tr" + cls + "><th>" + E(nm) + "</th><td>" + P(v) + "</td></tr>";
      });
      if (!rows) return;
      nDays++;
      var lab = (+d.slice(5, 7)) + "/" + (+d.slice(8)) + " (" + WDN[dt.getDay()] + ")";
      toc += '<a href="#d' + d + '">' + lab + "</a>";
      body += '<section id="d' + d + '"><h2>' + lab + (o.who ? " · 작성 " + E(o.who) : "") + (o.savedAt ? ' <small>저장 ' + E(o.savedAt) + "</small>" : "") + '</h2><table>' + rows + "</table></section>";
    });
    var now = new Date(), when = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()) + " " + pad(now.getHours()) + ":" + pad(now.getMinutes());
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>카페스이 일지 ' + ym + "</title><style>" +
      "body{font-family:-apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif;background:#FBF7EE;color:#2B2118;margin:0;padding:24px 16px;line-height:1.55;word-break:keep-all;overflow-wrap:anywhere}" +
      "main{max-width:980px;margin:0 auto}h1{font-size:26px;margin:0 0 4px}.meta{color:#5d4f3f;font-size:14px;margin-bottom:14px}" +
      "nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 18px}nav a{padding:4px 9px;border:1px solid #d9c9ab;border-radius:999px;background:#fff;color:#8F5A22;text-decoration:none;font-size:14px;font-weight:700}" +
      "section{background:#fff;border:1px solid #e3d6bd;border-radius:12px;padding:12px 14px;margin:0 0 14px;break-inside:avoid-page}h2{font-size:19px;margin:0 0 8px;color:#8F5A22}h2 small{font-size:13px;color:#736350;font-weight:600}" +
      "table{width:100%;border-collapse:collapse;font-size:15px}th{width:190px;text-align:left;vertical-align:top;padding:6px 8px;color:#5d4f3f;background:#FBF4E6;border-bottom:1px solid #eee3cf;font-weight:700}td{padding:6px 8px;border-bottom:1px solid #eee3cf;vertical-align:top}" +
      "tr.boss th,tr.boss td{color:#2E7D32;font-weight:700}tr.red th,tr.red td{color:#9E4430;font-weight:700}" +
      "@media (max-width:640px){th{width:auto;display:block;border-bottom:0;padding-bottom:0}td{display:block}}@media print{body{background:#fff;padding:0}nav{display:none}section{border:0;border-bottom:1px solid #ccc;border-radius:0}}" +
      "</style></head><body><main><h1>카페스이 마감 일지 · " + ym.replace("-", "년 ") + "월</h1>" +
      '<div class="meta">' + nDays + "일치 · 파일 만든 때 " + when + (me() ? " · " + E(me()) : "") + " · 카페스이 직원 시스템에서 저장</div>" +
      "<nav>" + toc + "</nav>" + (body || "<p>이 달에 적힌 일지가 없어요.</p>") + "</main></body></html>";
    return { html: html, n: nDays };
  }
  function save(ym) {
    var r = build(ym);
    if (!r.n && !confirm(ym + " 일지가 이 기기에 없어요. 그래도 빈 파일을 만들까요?")) return;
    var blob = new Blob([r.html], { type: "text/html;charset=utf-8" }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "카페스이_일지_" + ym + ".html"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    try { localStorage.setItem("cafesui.ui.logfile." + ym, new Date().toISOString()); } catch (e) {}
    band();
    if (window.__CS_TOAST) window.__CS_TOAST("📁 " + ym.replace("-", "년 ") + "월 일지 " + r.n + "일치를 파일로 저장했어요 (다운로드 폴더)");
  }
  function lastYm() { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return ymOf(d); }
  btn.addEventListener("click", function () {
    var now = new Date(), def = now.getDate() <= 10 ? lastYm() : ymOf(now);
    var v = prompt("몇 월 일지를 파일로 저장할까요? (예: 2026-11)\n그 달 일지 전부가 한 파일(.html)로 「다운로드」 폴더에 저장돼요", def);
    if (v == null) return; v = String(v).trim().replace(/[./년\s]+/g, "-").replace(/월$/, "").replace(/-$/, "");
    var m = v.match(/^(\d{4})-(\d{1,2})$/); if (!m) { alert("예) 2026-11 처럼 적어 주세요"); return; }
    save(m[1] + "-" + pad(+m[2]));
  });
  // 매달 1~10일 · 컴퓨터 · 사장님 · 정항아님: 지난달 파일을 이 기기에서 아직 안 만들었으면 띠
  var bar = document.getElementById("lgFileBand");
  function band() {
    if (!bar) return;
    var ym = lastYm(), done = false; try { done = !!localStorage.getItem("cafesui.ui.logfile." + ym); } catch (e) {}
    var show = new Date().getDate() <= 10 && !done && ["사장님", "정항아"].indexOf(me()) >= 0 && !document.documentElement.classList.contains("mob");
    bar.hidden = !show; if (!show) return;
    bar.innerHTML = "📁 <b>" + (+ym.slice(5)) + "월 일지 한 달치를 파일로 저장해 두세요</b> <span>이 컴퓨터 「다운로드」 폴더에 「카페스이_일지_" + ym + ".html」</span> <button type=\"button\" class=\"lgfbgo\">지금 저장</button>";
  }
  if (bar) bar.addEventListener("click", function (e) { if (e.target.closest(".lgfbgo")) save(lastYm()); });
  band(); setTimeout(band, 3000);
  window.__CS_LOGFILE = { build: build, save: save };
})();
