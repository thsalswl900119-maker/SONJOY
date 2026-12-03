/* 🍓 일지 과일 입고 줄(12/1) — 무엇 · 몇 개 · 단위 · 어디서 · 1개 값
   칸은 일지 칸(.lgin data-k fi<n>n/q/u/s/p)이라 저장은 일지 그대로. 여기선 보이기 · 빠진 칸 알림 · 보고서 글만. */
(function () {
  var box = document.querySelector(".fibox"); if (!box) return;
  var N = 8, NAMES = { n: "과일", q: "수량", u: "단위", s: "어디서", p: "얼마(원)" };
  function v(n, f) { var el = box.querySelector('[data-k="fi' + n + f + '"]'); return el ? el.value.trim() : ""; }
  function rowOf(n) { return box.querySelector('.firow[data-n="' + n + '"]'); }
  function filled(n) { return ["n", "q", "u", "s", "p"].some(function (f) { return v(n, f); }); }
  var extra = 0, lastP = 0;   // 「한 줄 더」로 연 빈 줄 수(이 화면에서만)
  function miss(n) {
    var m = ["n", "q", "u", "s", "p"].filter(function (f) { return !v(n, f); }).map(function (f) { return NAMES[f]; });
    var nm = v(n, "n"), un = v(n, "u");
    if (/딸기/.test(nm) && un && !/500|1\s*kg|kg/i.test(un)) m.push("딸기 500g / 1kg");
    return m;
  }
  function day() { var d = document.getElementById("lgDate"); return (d && d.value) || ""; }
  // 이번 주 한도선(지난주 평균)보다 비싸면 (fruitcap.js __CS_FCAP_WEEK)
  function over(n) {
    var p = parseFloat(v(n, "p").replace(/[^0-9.]/g, "")); if (!p || !window.__CS_FCAP_WEEK) return null;
    var ci = window.__CS_FCAP_WEEK(v(n, "n"), v(n, "u"), day()); if (!ci || !ci.v || p <= ci.v) return null;
    return { cap: ci.v, d: p - ci.v, lab: ci.lab };
  }
  function won(x) { return Math.round(x).toLocaleString("ko-KR") + "원"; }
  function line(n) {
    var nm = v(n, "n"), q = v(n, "q"), u = v(n, "u"), s = v(n, "s"), p = v(n, "p");
    var t = (nm || "(과일?)") + " " + (q || "?") + (u || "");
    t += " · " + (s || "어디서?") + " · " + (p ? "1개 " + p + (/원/.test(p) ? "" : "원") : "얼마?");
    var m = miss(n); if (m.length) t += " ⚠ 빠짐: " + m.join(" · ");
    var ov = over(n); if (ov) t += " 🚫 한도선 " + won(ov.cap) + " 넘음";
    return t;
  }
  function paint() {
    var last = 0;
    for (var n = 1; n <= N; n++) if (filled(n)) last = n;
    if (last > lastP) extra = 0; lastP = last;
    var show = Math.min(N, Math.max(1, last + 1 + extra));
    var bad = 0, cnt = 0;
    for (n = 1; n <= N; n++) {
      var r = rowOf(n); if (!r) continue;
      r.hidden = n > show && !filled(n);
      var w = r.querySelector(".fiwarn"), m = filled(n) ? miss(n) : [];
      if (filled(n)) cnt++;
      r.classList.toggle("miss", m.length > 0); r.classList.toggle("ok", filled(n) && !m.length);
      if (m.length) bad++;
      var ov = filled(n) ? over(n) : null; r.classList.toggle("over", !!ov);
      if (w) w.textContent = !filled(n) ? "" : (m.length ? "⚠ 빠진 칸: " + m.join(" · ") : "✔ 다 적음") + (ov ? "  ·  🚫 이번 주 한도선 " + won(ov.cap) + "보다 " + won(ov.d) + " 비싸요 (" + ov.lab + ") — 사장님께 먼저 확인" : "");
    }
    var more = document.getElementById("fiMore"); if (more) more.hidden = show >= N;
    var all = document.getElementById("fiAll"), c = document.querySelector('.lgin[data-k="lf122"]'), cv = c ? c.value.trim() : "";
    if (all) {
      var t = "", cls = "";
      if (!cnt && cv && cv !== "0") { t = "⚠ 과일 " + cv + "이(가) 들어왔다고 적혔는데 과일 입고 줄이 비어 있어요 — 무엇 · 어디서 · 얼마(원)를 적어 주세요"; cls = "bad"; }
      else if (bad) { t = "⚠ 빠진 칸이 있는 줄 " + bad + "개 — 빨간 줄을 채워 주세요"; cls = "bad"; }
      else if (cnt) { t = "✔ 과일 " + cnt + "줄 다 적었어요"; cls = "ok"; }
      all.textContent = t; all.className = "fiall " + cls; all.hidden = !t;
    }
  }
  window.__CS_FIN = function () { extra = 0; lastP = 0; paint(); };
  window.__CS_FI_LINES = function () { var a = []; for (var n = 1; n <= N; n++) if (filled(n)) a.push(line(n)); return a; };
  box.addEventListener("input", paint);
  box.addEventListener("change", paint);
  var c = document.querySelector('.lgin[data-k="lf122"]'); if (c) c.addEventListener("input", paint);
  var more = document.getElementById("fiMore");
  if (more) more.addEventListener("click", function () {
    extra++; paint();
    for (var n = 1; n <= N; n++) { var r = rowOf(n); if (r && !r.hidden && !filled(n)) { var i = r.querySelector("input"); if (i) i.focus(); break; } }
  });
  paint();
})();
