/* 12/31 사장님 「이 부분 일지 위에 박아놔줄수 있니 27년도에는 · 작게 보여도 돼」
   ① 일지 맨 위 🚦 하루 매출 구간 (cafesui.bep.<일지 해>.band · 2027-01-01 일지부터 · 처음부터 펼침 · 사장님 1/1) — 접는 띠 · 그 달 최저 · 지킬 선 · 목표와 오늘 매출 구간
   ② 「금,토 반짝케이크 생산유무 체크」 — 일지 「🎂 반짝 당일 케이크」 칸(lf198 · lf199 · lf200)은 금 · 토 일지에만 보임 */
(function () {
  function $(s, r) { return (r || document).querySelector(s); }
  function dateOf() { var e = document.getElementById("lgDate"); return (e && e.value) || new Date().toISOString().slice(0, 10); }
  function M(n) { return Math.round(n / 1e4).toLocaleString("ko-KR"); }
  function W(n) { return (n < 0 ? "−" : n > 0 ? "+" : "") + M(Math.abs(n)) + "만"; }
  function num(s) { var t = String(s || "").replace(/[,\s]/g, ""), w = t.match(/(\d+(?:\.\d+)?)만/); if (w) return Math.round(+w[1] * 1e4); var m = t.match(/\d{4,}/); return m ? +m[0] : 0; }  /* 1/1 「162만」처럼 적어도 읽음 */
  function zoneOf(x) { return x.shop < 0 ? ["zr", "🔴 적자"] : x.live < 0 ? ["zy", "🟡 본전"] : ["zg", "🟢 흑자"]; } /* 1/2 사장님 「세 가지로 쉽게」 */
  /* 1/1 사장님 「입력하면 항상 적자 · 본전 · 지킬 선 색깔」 — 「💰 오늘 매출」 칸 바로 아래 색 딱지 + 칸 테두리 · 바탕색 (그날 칸에 적은 값만) */
  function inl(pill) {
    var inp = $('#tp4 [data-k="lf183"]'); if (!inp) return;
    var row = inp.parentNode, t = row.querySelector(".lzinb");
    ["zr", "zb", "zy", "zg"].forEach(function (z) { inp.classList.remove("lzi-" + z); });
    if (!pill) { if (t) t.remove(); return; }
    if (!t) { t = document.createElement("b"); t.className = "lzinb"; t.setAttribute("aria-live", "polite"); row.appendChild(t); }
    t.className = "lzinb " + pill[0]; t.textContent = pill[1]; inp.classList.add("lzi-" + pill[0]);
  }
  var OPEN = null; try { OPEN = localStorage.getItem("cafesui.ui.lgzone2"); } catch (e) {}  /* 1/1 사장님 「이거 넣으라 했잖아」 — 처음부터 펼침 · 2027-01-01 일지부터 */
  function paintZone() {
    var box = document.getElementById("lgZone"); if (!box) return;
    var ds = dateOf(), y = +ds.slice(0, 4), mo = +ds.slice(5, 7), b = null;
    try { b = JSON.parse(localStorage.getItem("cafesui.bep." + y) || "null"); } catch (e) {}
    if (ds < "2027-01-01" || !b || !b.band || !b.band.length || !b.sum) { box.hidden = true; inl(null); return; }
    var S = b.sum, D = S.d || 1, m = (b.m && b.m[mo]) || null;
    var be = m ? m.be / m.d : S.be / D, lf = m ? m.life / m.d : S.life / D, gl = m ? m.goal / m.d : S.goal / D;
    var inp = $('#tp4 [data-k="lf183"]'), sale = num(inp && inp.value), prevLab = "";
    if (!sale) {   /* 12/31 사장님 「일지에 매출 안 적혀 있는데?」 — 그날 매출 칸이 비면 지난 영업일 매출로 보여 줌 */
      var dd = new Date(ds + "T12:00:00");
      for (var k = 1; k <= 10 && !sale; k++) {
        var pd = new Date(dd.getTime() - k * 864e5), key = pd.getFullYear() + "-" + ("0" + (pd.getMonth() + 1)).slice(-2) + "-" + ("0" + pd.getDate()).slice(-2), o = null;
        try { o = JSON.parse(localStorage.getItem("cafesui.log." + key) || "null"); } catch (e) {}
        var v = o && (o.f || o).lf183; if (num(v)) { sale = num(v); prevLab = (pd.getMonth() + 1) + "/" + pd.getDate(); }
      }
    }
    /* 1/2 사장님 「세 가지로 바꾸기」 — 🔴 적자(손익분기점 아래) · 🟡 본전(지킬 선까지) · 🟢 흑자(지킬 선 넘음) · 다음 선까지 얼마 */
    var G = function (n) { n = Math.abs(n); return n < 1e4 ? Math.max(1, Math.ceil(n / 1e3)) + "천 원" : M(n) + "만"; };
    var pill = !sale ? ["zn", "일지 「매출」 칸에 적으면 구간이 나와요"]
      : sale < be ? ["zr", "🔴 적자 · " + G(be - sale) + " 더 팔면 본전"]
      : sale < lf ? ["zy", "🟡 본전 · " + G(lf - sale) + " 더 팔면 흑자"]
      : sale < gl ? ["zg", "🟢 흑자 · 목표까지 " + G(gl - sale)]
      : ["zg", "🟢 흑자 · 목표보다 +" + G(sale - gl)];
    var rows = "", near = -1, best = 1e18;
    b.band.forEach(function (x, i) { var d = Math.abs(x.pd - sale); if (sale && d < best) { best = d; near = i; } });
    b.band.forEach(function (x, i) {
      var z = zoneOf(x), tag = Math.abs(x.pd - S.goal / D) < 1.5e4 ? " · 🎯 목표" : "";
      rows += '<tr class="' + z[0] + (i === near ? " lzme" : "") + '"><th>' + (x.pd / 1e4) + "만</th><td>" + M(x.s) + "만</td><td>" + W(x.shop) + "</td><td>" + W(x.live) + '</td><td class="lzz">' + z[1] + tag + "</td></tr>";
    });
    var html = '<summary><span class="lzt">🚦 ' + y + '년 매출 구간</span><span class="lzm">' + mo + "월 🔴 " + M(be) + "만 아래 적자 · 🟡 " + M(be) + "~" + M(lf) + "만 본전 · 🟢 " + M(lf) + "만 넘으면 흑자" + (gl > lf + 5e3 ? " · 목표 " + M(gl) + "만" : "") + "</span>" +
      (sale ? '<span class="lzm">' + (prevLab ? "오늘 매출 칸 비어 있음 · 지난 영업일 " + prevLab + " " : "오늘 ") + M(sale) + "만</span>" : "") + '<span class="lzpill ' + pill[0] + '">' + pill[1] + "</span></summary>" +
      '<div class="lzw"><table><thead><tr><th>하루 매출</th><th>한 달 매출</th><th>가게 손익</th><th>생활비 · 세금까지</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<p class="lznote">한 달 평균 영업 ' + Math.round(D / 12) + "일 기준 · 월말회의 「📅 내년도 미리 보기」와 같은 표 · 테두리 = " + (prevLab ? "지난 영업일(" + prevLab + ")" : "오늘") + " 매출과 가장 가까운 줄 · 매출은 일지 「매출」 칸(마감 때 적는 하루 합계)</p>";
    var wasOpen = box.open;
    box.innerHTML = html; box.hidden = false; box.className = "lgzone csonly lzb-" + pill[0]; inl(prevLab || !sale ? null : pill);
    box.open = OPEN !== "0";
  }
  document.addEventListener("toggle", function (e) {
    if (e.target && e.target.id === "lgZone") { OPEN = e.target.open ? "1" : "0"; try { localStorage.setItem("cafesui.ui.lgzone2", OPEN); } catch (x) {} }
  }, true);
  /* ② 금 · 토 반짝 당일 케이크 칸 */
  function paintBan() {
    var row = $("#tp4 .lgban.wd56"); if (!row) return;
    var ds = dateOf(), wd = new Date(ds + "T12:00:00").getDay();
    var has = ["lf198", "lf199", "lf200"].some(function (k) { var i = $('#tp4 [data-k="' + k + '"]'); return i && i.value.trim(); });
    row.hidden = !(wd === 5 || wd === 6 || has);
    var st = $('#tp4 [data-k="lf198"]'), v = st ? st.value : "";
    row.querySelectorAll(".banb").forEach(function (b) { b.classList.toggle("on", !!v && v.indexOf(b.getAttribute("data-v")) === 0); });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#tp4 .lgban .banb"); if (!b) return;
    var st = $('#tp4 [data-k="lf198"]'); if (!st) return;
    var v = b.getAttribute("data-v"), rest = st.value.replace(/^(✅ 만들었음|❌ 안 만들었음)\s*(·\s*)?/, "");
    st.value = v + (rest ? " · " + rest : "");
    st.dispatchEvent(new Event("input", { bubbles: true }));
    paintBan(); st.focus();
  });
  /* 1/1 사장님 「숫자 넣을 때마다 천 단위로 콤마」 — 매출 칸(lf183)을 치는 동안 1,620,000 (뒤 「원」은 그대로 · 「162만」처럼 글이 섞이면 안 건드림 · 적어 둔 값은 칠 때만 바뀜) */
  document.addEventListener("input", function (e) {
    var el = e.target; if (!el || !el.getAttribute || el.getAttribute("data-k") !== "lf183" || e.isComposing) return;
    var v = el.value, m = v.match(/^\s*([\d,]+)(\s*원?)\s*$/); if (!m) return;
    var d = m[1].replace(/,/g, ""); if (!d) return;
    var f = String(+d === 0 && d.length > 1 ? d : (+d).toLocaleString("ko-KR")) + m[2]; if (f === v) return;
    var pos = el.selectionStart == null ? v.length : el.selectionStart, nd = v.slice(0, pos).replace(/\D/g, "").length;
    el.value = f;
    var i = 0, c = 0; while (i < f.length && c < nd) { if (/\d/.test(f[i])) c++; i++; }
    try { el.setSelectionRange(i, i); } catch (x) {}
  }, true);
  var tmr = 0;
  function all() { clearTimeout(tmr); tmr = setTimeout(function () { paintZone(); paintBan(); }, 250); }
  document.addEventListener("input", function (e) { var k = e.target && e.target.getAttribute && e.target.getAttribute("data-k"); if (k === "lf183" || k === "lf198" || k === "lf199" || k === "lf200") all(); });
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "lgDate") all(); });
  window.addEventListener("cs:remote", all);
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('.tab[data-p="tp4"]')) setTimeout(all, 300); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(all, 600); }); else setTimeout(all, 600);
  var SIG = "";
  setInterval(function () {
    var p = document.getElementById("tp4"); if (!p || p.hidden) return;
    var i = $('#tp4 [data-k="lf183"]'), sg = dateOf() + "|" + (i ? i.value : "") + "|" + (localStorage.getItem("cafesui.bep." + dateOf().slice(0, 4)) || "").length;
    if (sg !== SIG) { SIG = sg; paintZone(); }
    paintBan();
  }, 3000);
})();
