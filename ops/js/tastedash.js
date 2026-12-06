/* 📊 케이크 맛보기 대시보드 (12/7 · 사장님 「오늘할일에 매주 케이크 맛보는거 대시보드 볼수 있게」)
   오늘 할 일 → 🎂 케이크 담당 맨 위 #tdTaste
   자료: 🏯 크로스체크 cafesui.cross.<해> (cross.js) + 🔎 맛 · 당도 기록 cafesui.qc.<해> (qc.js) — 읽기만 함(저장 안 함)
   한 주 = 월 ~ 토(일요일 휴무) */
(function () {
  var box = document.getElementById("tdTaste"); if (!box) return;
  var REQ = ["정항아", "박혜빈"], ITEMS = ["생크림", "초코 크림", "시트", "딸기", "망고", "샤인머스캣"], WIT = "케이크 · 과일 당도", NW = 8;
  var WK = ["일", "월", "화", "수", "목", "금", "토"];
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function dOf(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function md(s) { var d = dOf(s); return (d.getMonth() + 1) + "/" + d.getDate(); }
  function mdw(s) { var d = dOf(s); return (d.getMonth() + 1) + "/" + d.getDate() + "(" + WK[d.getDay()] + ")"; }
  function monOf(s) { var d = dOf(s); var w = d.getDay(); d.setDate(d.getDate() - (w === 0 ? 6 : w - 1)); return ymd(d); }
  function addDays(s, n) { var d = dOf(s); d.setDate(d.getDate() + n); return ymd(d); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function nim(n) { return n && n !== "사장님" ? n + "님" : n || ""; }
  function load(k) { try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) { return {}; } }
  function rows(pre) {
    var y = new Date().getFullYear(), L = [];
    [y - 1, y].forEach(function (yy) { var o = load(pre + yy); Object.keys(o).forEach(function (k) { var x = o[k]; if (x && x.d && !x.del) L.push(Object.assign({ id: k }, x)); }); });
    return L;
  }
  function done(x) { return !!(x.s1 && x.s2 && x.s3 && x.cx); }
  function wait(x) { return !!(x.s1 && x.s2 && x.s3 && !x.cx); }
  var sel = null;   // 고른 주(월요일) — 없으면 이번 주

  function build() {
    var today = ymd(new Date()), tm = monOf(today);
    var CR = rows("cafesui.cross."), QC = rows("cafesui.qc.");
    var weeks = []; for (var i = NW - 1; i >= 0; i--) weeks.push(addDays(tm, -7 * i));
    var W = {}; weeks.forEach(function (w) { W[w] = { cr: {}, crN: 0, wait: 0, qc: 0, it: {}, warn: 0, note: 0, who: {} }; });
    CR.forEach(function (x) {
      var w = W[monOf(x.d)]; if (!w) return;
      if (done(x)) { w.crN++; w.cr[x.who] = (w.cr[x.who] || 0) + 1; }
      else if (wait(x)) w.wait++;
    });
    QC.forEach(function (x) {
      var w = W[monOf(x.d)]; if (!w) return;
      w.qc++; w.who[x.who] = (w.who[x.who] || 0) + 1;
      if (x.it && x.it !== WIT) w.it[x.it] = (w.it[x.it] || 0) + 1;
      if (!x.ok) w.warn++; else if (x.nt) w.note++;
    });
    var st = CR.reduce(function (m, x) { return !m || x.d < m ? x.d : m; }, ""), crStart = st ? monOf(st) : tm;   /* 크로스체크는 11/16 주부터 시작 — 그 앞 주는 「시작 전」 */
    return { today: today, tm: tm, weeks: weeks, W: W, CR: CR, QC: QC, crStart: crStart };
  }

  function draw() {
    var D = build(), w0 = sel && D.W[sel] ? sel : D.tm, S = D.W[w0], isNow = w0 === D.tm;
    var dow = dOf(D.today).getDay();
    // 이번 주 한 줄 결론
    var miss = REQ.filter(function (n) { return !S.cr[n]; });
    var itDone = ITEMS.filter(function (n) { return S.it[n]; });
    var verdict, cls;
    var wn = isNow ? "이번 주" : "이 주";
    if (!miss.length && S.qc) { verdict = wn + " 크로스체크 · 맛 기록 모두 했어요"; cls = "ok"; }
    else if (!miss.length) { verdict = wn + " 크로스체크는 다 했어요 · 맛 · 당도 기록이 아직 없어요"; cls = "mid"; }
    else { verdict = wn + " 크로스체크 아직: " + miss.map(nim).join(" · ") + (isNow && dow >= 4 && dow <= 6 ? " — 토요일까지 " + (6 - dow + 1) + "일 남음" : ""); cls = isNow && dow < 4 ? "mid" : "bad"; }
    var h = '<div class="tdth"><b>📊 케이크 맛보기 대시보드</b><span>한 주(월~토)마다 크로스체크 · 맛 · 당도 기록을 한눈에 · 아래 🏯 · 🔎 상자에 적은 것이 저절로 모여요</span></div>';
    // 주 고르기
    h += '<div class="tdtwk" role="group" aria-label="주 고르기">' + D.weeks.map(function (w) {
      var x = D.W[w], ok = REQ.every(function (n) { return x.cr[n]; }), cur = w === w0, pre = w < D.crStart;
      return '<button type="button" class="tdtw' + (cur ? " on" : "") + (ok ? " ok" : (w === D.tm || pre ? "" : " no")) + '" data-w="' + w + '" aria-pressed="' + cur + '">' + md(w) + (w === D.tm ? "<small>이번 주</small>" : "<small>" + (ok ? "✔ 다 함" : pre ? "시작 전" : x.crN ? x.crN + "번" : "없음") + "</small>") + "</button>";
    }).join("") + "</div>";
    h += '<div class="tdtv ' + cls + '">' + (cls === "ok" ? "✅ " : cls === "bad" ? "⚠ " : "⏳ ") + esc(verdict) + '<span>' + md(w0) + " ~ " + md(addDays(w0, 5)) + "</span></div>";
    // 숫자 카드
    h += '<div class="tdtk">' +
      REQ.map(function (n) { var c = S.cr[n] || 0; return '<div class="tdtc ' + (c ? "ok" : "no") + '"><em>🤝 ' + esc(nim(n)) + ' 크로스체크</em><b>' + (c ? c + "번" : "아직") + "</b><small>" + (c ? "작업자로 끝낸 횟수" : "주 1번 무조건") + "</small></div>"; }).join("") +
      '<div class="tdtc ' + (S.qc ? "ok" : "no") + '"><em>🔎 맛 · 당도 기록</em><b>' + S.qc + "건</b><small>" + (Object.keys(S.who).map(function (n) { return esc(nim(n)) + " " + S.who[n]; }).join(" · ") || "기록 없음") + "</small></div>" +
      '<div class="tdtc ' + (S.warn ? "bad" : "ok") + '"><em>⚠ 이상 · 📝 특이사항</em><b>' + S.warn + " · " + S.note + "</b><small>" + (S.wait ? "확인 기다리는 크로스체크 " + S.wait + "개" : "이상 = 사장님 확인 · 조치") + "</small></div></div>";
    // 품목 체크
    h += '<div class="tdti"><span class="tdtil">이번 주 맛본 품목</span>' + ITEMS.map(function (n) { var c = S.it[n]; return '<span class="tdtit' + (c ? " on" : "") + '">' + (c ? "✔ " : "") + n + (c > 1 ? " " + c : "") + "</span>"; }).join("") + "</div>";
    // 8주 흐름 표
    h += '<div class="tdttw"><table class="tdtt"><caption>최근 ' + NW + '주 흐름 (왼쪽이 오래된 주)</caption><thead><tr><th scope="col">구분</th>' + D.weeks.map(function (w) { return '<th scope="col" class="' + (w === w0 ? "sel" : "") + '">' + md(w) + (w === D.tm ? "<br><small>이번 주</small>" : "") + "</th>"; }).join("") + "</tr></thead><tbody>" +
      REQ.map(function (n) { return '<tr><th scope="row">🤝 ' + esc(nim(n)) + "</th>" + D.weeks.map(function (w) { var c = D.W[w].cr[n] || 0, now = w === D.tm, pre = w < D.crStart; return '<td class="' + (c ? "y" : now ? "n0" : pre ? "pre" : "n") + (w === w0 ? " sel" : "") + '">' + (c ? "🍓" + (c > 1 ? "×" + c : "") : now ? "?" : pre ? "" : "✗") + "</td>"; }).join("") + "</tr>"; }).join("") +
      '<tr><th scope="row">🔎 맛 기록</th>' + D.weeks.map(function (w) { var c = D.W[w].qc; return '<td class="' + (c ? "y" : "n") + (w === w0 ? " sel" : "") + '">' + (c || "—") + "</td>"; }).join("") + "</tr>" +
      ITEMS.map(function (it) { return '<tr class="it"><th scope="row">' + it + "</th>" + D.weeks.map(function (w) { var c = D.W[w].it[it]; return '<td class="' + (c ? "y" : "") + (w === w0 ? " sel" : "") + '">' + (c ? "✔" : "") + "</td>"; }).join("") + "</tr>"; }).join("") +
      '<tr><th scope="row">⚠ 이상</th>' + D.weeks.map(function (w) { var c = D.W[w].warn; return '<td class="' + (c ? "bad" : "") + (w === w0 ? " sel" : "") + '">' + (c || "") + "</td>"; }).join("") + "</tr>" +
      "</tbody></table></div>";
    // 그 주 맛 메모 (크로스체크 크림 판단 · 과일 당도 + 맛 기록 메모)
    var notes = [];
    D.CR.forEach(function (x) { if (monOf(x.d) !== w0) return; if (x.m2) notes.push({ d: x.d, at: (x.s2 || "").slice(0, 5), who: x.who, k: "🍦 크림 판단", t: x.m2 }); if (x.m3) notes.push({ d: x.d, at: (x.s3 || "").slice(0, 5), who: x.who, k: "🍓 과일 당도", t: x.m3 }); if (done(x)) notes.push({ d: x.d, at: (x.s3 || "").slice(0, 5), who: x.who, k: "🤝 크로스체크", t: "같이 먹은 사람 " + nim(x.w) + " 확인", c: 1 }); });
    D.QC.forEach(function (x) { if (monOf(x.d) !== w0) return; var t = x.m && x.m !== "이상무" ? x.m : ""; if (!t && x.ok) return; notes.push({ d: x.d, at: x.at || "", who: x.who, k: x.ok ? (x.nt ? "📝 특이사항" : "🔎 " + (x.it === WIT ? "당도 체크" : x.it)) : "⚠ 이상 · " + x.it, t: t || "(메모 없음)", bad: !x.ok, fix: x.fix }); });
    notes.sort(function (a, b) { return (a.d + a.at) < (b.d + b.at) ? 1 : -1; });
    h += '<div class="tdtn"><div class="tdtnh">🗒 ' + md(w0) + " 주 맛 메모 " + (notes.length ? notes.length + "개" : "") + "</div>" + (notes.length ? '<ul>' + notes.map(function (n) {
      return '<li class="' + (n.bad ? "bad" : n.c ? "cx" : "") + '"><span class="tdtnd">' + mdw(n.d) + (n.at ? " " + esc(n.at) : "") + '</span><span class="tdtnk">' + esc(n.k) + '</span><span class="tdtnt">' + esc(n.t) + (n.fix ? ' <em>→ 조치: ' + esc(n.fix.m || "") + "</em>" : "") + '</span><span class="tdtnw">' + esc(nim(n.who)) + "</span></li>";
    }).join("") + "</ul>" : '<p class="tdtn0">이 주에 적힌 맛 메모가 없어요 · 크로스체크 2) 크림 판단 · 3) 과일 당도 칸에 한 줄씩 적어 주세요</p>') + "</div>";
    box.innerHTML = h;
    var wk = box.querySelector(".tdtwk"), on = box.querySelector(".tdtw.on"); if (wk && on && wk.scrollWidth > wk.clientWidth) wk.scrollLeft = on.offsetLeft - wk.clientWidth + on.offsetWidth + 8;
  }

  box.addEventListener("click", function (e) {
    var b = e.target.closest(".tdtw"); if (!b) return;
    sel = b.dataset.w === monOf(ymd(new Date())) ? null : b.dataset.w; draw();
  });
  var t = 0; function later() { clearTimeout(t); t = setTimeout(draw, 250); }
  window.addEventListener("cs:remote", later);
  window.addEventListener("storage", function (e) { if (e.key && /^cafesui\.(cross|qc)\./.test(e.key)) later(); });
  // 크로스체크 · 맛 기록을 이 화면에서 적으면(같은 창) — 두 상자가 다시 그려질 때 따라서
  ["crBox", "qcBox"].forEach(function (id) { var el = document.getElementById(id); if (el && window.MutationObserver) new MutationObserver(later).observe(el, { childList: true }); });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('#tp2 .stab[data-s="td4"], .tab[data-p="tp2"]')) setTimeout(draw, 60); });
  draw();
  window.__CS_TASTE_DASH = draw;
})();
