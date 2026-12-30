(function () {
  // 체크는 쓰임새마다 따로 담는다. 날이 바뀌면 오늘 할 일이 저절로 비고,
  // 주가 바뀌면 요일 청소가, 달이 바뀌면 월 청소가 새로 시작한다.
  function now() { return new Date(); }
  function dayKey() {
    var d = now();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
           "-" + String(d.getDate()).padStart(2, "0");
  }
  function monKey() {
    var d = now();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }
  function weekKey() {
    var d = now();
    var mon = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));   // 그 주 월요일
    return mon.getFullYear() + "-" + String(mon.getMonth() + 1).padStart(2, "0") +
           "-" + String(mon.getDate()).padStart(2, "0");
  }
  var KEYS = {
    t: "cafesui.todo." + dayKey(),     // 오늘 할 일 — 하루
    p: "cafesui.todo." + dayKey(),
    w: "cafesui.week." + weekKey(),    // 요일 고정 청소 — 한 주
    z: "cafesui.clean." + monKey(),    // 월 1회 청소 — 한 달
    m: "cafesui.maint"                 // 주기 정비 — 계속 쌓는다
  };
  function bucket(k) { return KEYS[String(k).charAt(0)] || KEYS.m; }

  function read(key) {
    try {
      var raw = localStorage.getItem(key);
      var p = raw ? JSON.parse(raw) : null;
      return (p && typeof p === "object") ? p : {};
    } catch (e) { return {}; }
  }
  function write(key, o) {
    try {
      if (Object.keys(o).length) localStorage.setItem(key, JSON.stringify(o));
      else localStorage.removeItem(key);
    } catch (e) {}
  }

  // 담당자와 정비 날짜는 달이 바뀌어도 그대로 둔다
  var OWNER_KEY = "cafesui.cleanowner";
  var state = { owner: read(OWNER_KEY), done: {}, dates: read("cafesui.maintdate") };
  ["t", "w", "z", "m"].forEach(function (pre) {
    var o = read(KEYS[pre]);
    Object.keys(o).forEach(function (k) { state.done[k] = o[k]; });
  });
  // 지난 날짜 · 지난 주 체크 기록은 지우지 않고 그대로 둔다 (누가 뭘 했는지 남기려고)

  // 체크 하나만 저장 — 저장된 최신 목록을 다시 읽어 그 칸만 바꾼다 (다른 기기가 한 체크를 옛 화면으로 지우지 않게).
  // 날짜 키도 누를 때마다 새로 계산 (자정 넘겨 켜 둔 화면이 어제 칸에 쓰지 않게)
  function saveOne(k) {
    var pre = String(k).charAt(0), key = pre === "t" || pre === "p" ? "cafesui.todo." + dayKey() : pre === "w" ? "cafesui.week." + weekKey() : pre === "z" ? "cafesui.clean." + monKey() : KEYS.m;
    var cur = read(key);
    if (state.done[k]) cur[k] = state.done[k]; else delete cur[k];
    write(key, cur);
    Object.keys(cur).forEach(function (x) { state.done[x] = cur[x]; });
  }
  function save() {
    var by = {};
    Object.keys(state.done).forEach(function (k) {
      var b = bucket(k);
      (by[b] || (by[b] = {}))[k] = state.done[k];
    });
    ["t", "w", "z", "m"].forEach(function (pre) {
      write(KEYS[pre], by[KEYS[pre]] || {});
    });
    write(OWNER_KEY, state.owner);
    write("cafesui.maintdate", state.dates);
  }

  // ── 업무 편집 — 직원이 할 일의 문구 · 순서 · 색 · 위치를 바꾸거나 추가 · 삭제한다.
  //    바뀐 내용은 cafesui.todo.custom 에 쌓이고(서버 동기화), 원래 HTML은 그대로 둔 채 화면에서 덮어쓴다.
  var TC_KEY = "cafesui.todo.custom";
  // 색은 다섯 가지로 통일(10/14) — 예전 색(imp · orange · purple)은 저장된 그대로 두고 화면에서만 같은 단계로 보인다
  var COLORS = ["", "big", "blue", "green", "yellow"];
  var COLOR_LABEL = { "": "⚪ 기본", imp: "⚪ 기본", big: "🔴 꼭", blue: "🔵 확인", green: "🟢 재고·발주", yellow: "🟡 요일", orange: "🔴 꼭", purple: "🔵 확인" };
  function tcRead() { var o = read(TC_KEY); o.items = o.items || {}; o.order = o.order || {}; o.added = o.added || {}; return o; }
  function tcWrite(o) { o.t = new Date().toISOString(); write(TC_KEY, o); }
  function panelOf(el) { var p = el.closest(".spanel"); return p ? p.id : ""; }
  function blockOf(el) { return el.closest(".tblock, .onlbox"); }
  function blockId(blk) {
    if (!blk) return "";
    var h = blk.querySelector(".tbhead, .onlh b");
    var txt = h ? (h.childNodes[0] ? h.childNodes[0].textContent : h.textContent) : "";
    return panelOf(blk) + "|" + txt.trim();
  }
  function allBlocks() { return Array.prototype.slice.call(document.querySelectorAll("#tp2 .tblock, #tp2 .onlbox")).filter(function (b) { return b.querySelector(".titems"); }); }
  function blockById(id) { return allBlocks().filter(function (b) { return blockId(b) === id; })[0] || null; }
  function colorOf(el) { for (var i = COLORS.length - 1; i > 0; i--) if (el.classList.contains(COLORS[i])) return COLORS[i]; return ""; }
  function setColor(el, c) {
    el.className = "titem" + (c ? " imp" + (c !== "imp" ? " " + c : "") : "");
  }
  function makeItem(k, d) {
    var lab = document.createElement("label");
    lab.innerHTML = '<button type="button" class="box" aria-pressed="false"></button><span class="tbody"><span class="ttop"><span class="ttitle"></span></span></span>';
    lab.querySelector(".box").dataset.k = k;
    setColor(lab, d.color || "");
    setText(lab, d.title || "", d.note || "");
    return lab;
  }
  function setText(lab, title, note) {
    var tt = lab.querySelector(".ttitle"); tt.textContent = title;
    lab.querySelector(".box").setAttribute("aria-label", title);
    var tn = lab.querySelector(".tnote");
    if (note) { if (!tn) { tn = document.createElement("span"); tn.className = "tnote"; lab.querySelector(".tbody").appendChild(tn); } tn.textContent = note; }
    else if (tn) tn.remove();
  }
  function recount(blk) {
    var c = blk.querySelector(".tbcnt"); if (c) c.textContent = blk.querySelectorAll(".titem").length;
  }
  function itemEl(k) { var b = document.querySelector('#tp2 .box[data-k="' + k + '"]'); return b ? b.closest(".titem") : null; }
  // 저장된 편집 내용을 화면에 적용
  function tcApply() {
    var o = tcRead();
    Object.keys(o.added).forEach(function (k) {
      var d = o.added[k]; if (d.del || itemEl(k)) return;
      var blk = blockById(d.block); if (!blk) return;
      blk.querySelector(".titems").appendChild(makeItem(k, d));
    });
    Object.keys(o.items).forEach(function (k) {
      var d = o.items[k], el = itemEl(k); if (!el) return;
      if (d.del) { el.remove(); return; }
      if (d.title != null || d.note != null) {
        var tt = el.querySelector(".ttitle"), tn = el.querySelector(".tnote");
        setText(el, d.title != null ? d.title : tt.textContent, d.note != null ? d.note : (tn ? tn.textContent : ""));
      }
      if (d.color != null) setColor(el, d.color);
      if (d.block) { var blk = blockById(d.block); if (blk && blockOf(el) !== blk) blk.querySelector(".titems").appendChild(el); }
    });
    Object.keys(o.order).forEach(function (bid) {
      var blk = blockById(bid); if (!blk) return;
      var wrap = blk.querySelector(".titems");
      o.order[bid].forEach(function (k) { var el = itemEl(k); if (el && blockOf(el) === blk) wrap.appendChild(el); });
    });
    allBlocks().forEach(recount);
  }
  tcApply();
  window.__CS_TODO_CUSTOM = tcRead;

  // 편집 모드
  (function () {
    var tog = document.getElementById("tedToggle"); if (!tog) return;
    var on = false;
    function who() { var m = null; try { m = localStorage.getItem("cafesui.me"); } catch (e) {} return m || ""; }
    function saveOrder(blk) {
      var o = tcRead(); var bid = blockId(blk);
      o.order[bid] = Array.prototype.map.call(blk.querySelectorAll(".titem .box"), function (b) { return b.dataset.k; });
      tcWrite(o); recount(blk);
    }
    function upd(k, patch) {
      var o = tcRead(); var tgt = o.added[k] ? o.added : o.items; var d = tgt[k] || (tgt[k] = {});
      Object.keys(patch).forEach(function (p) { d[p] = patch[p]; }); d.by = who(); d.t = new Date().toISOString();
      tcWrite(o);
    }
    function bar(el) {
      if (el.querySelector(".tedbar")) return;
      var b = document.createElement("span"); b.className = "tedbar";
      b.innerHTML = '<button type="button" data-a="up" title="위로">▲</button><button type="button" data-a="down" title="아래로">▼</button>' +
        '<button type="button" data-a="move">⇄ 다른 묶음으로</button><button type="button" data-a="edit">✎ 글 고치기</button>' +
        '<button type="button" data-a="color">🎨 색</button><button type="button" data-a="del">✕ 삭제</button>';
      el.appendChild(b);
      b.addEventListener("click", function (e) {
        var btn = e.target.closest("button"); if (!btn) return;
        e.preventDefault(); e.stopPropagation();
        var a = btn.dataset.a, k = el.querySelector(".box").dataset.k, blk = blockOf(el), wrap = blk.querySelector(".titems");
        if (a === "up" && el.previousElementSibling && el.previousElementSibling.classList.contains("titem")) { wrap.insertBefore(el, el.previousElementSibling); saveOrder(blk); }
        else if (a === "down" && el.nextElementSibling && el.nextElementSibling.classList.contains("titem")) { wrap.insertBefore(el.nextElementSibling, el); saveOrder(blk); }
        else if (a === "color") { var c = COLORS[(COLORS.indexOf(colorOf(el)) + 1) % COLORS.length]; setColor(el, c); upd(k, { color: c }); btn.textContent = "🎨 " + COLOR_LABEL[c]; }
        else if (a === "del") {
          if (!confirm('"' + el.querySelector(".ttitle").textContent + '" 을(를) 목록에서 지울까요?')) return;
          upd(k, { del: true }); var old = blk; el.remove(); saveOrder(old);
        }
        else if (a === "edit") editForm(el, k);
        else if (a === "move") moveForm(el, k);
      });
    }
    function editForm(el, k) {
      if (el.querySelector(".tedform")) return;
      var tt = el.querySelector(".ttitle").textContent, tn = el.querySelector(".tnote"); var note = tn ? tn.textContent : "";
      var f = document.createElement("span"); f.className = "tedform";
      f.innerHTML = '<label>제목<input type="text"></label><label>설명 (없으면 비워두기)<textarea rows="2"></textarea></label><span class="tedrow"><button type="button" class="ok">저장</button><button type="button" class="no">취소</button></span>';
      f.querySelector("input").value = tt; f.querySelector("textarea").value = note;
      el.appendChild(f); f.querySelector("input").focus();
      f.addEventListener("click", function (e) { e.stopPropagation(); if (e.target.tagName === "BUTTON") e.preventDefault(); });
      f.querySelector(".no").addEventListener("click", function () { f.remove(); });
      f.querySelector(".ok").addEventListener("click", function () {
        var t2 = f.querySelector("input").value.trim(), n2 = f.querySelector("textarea").value.trim();
        if (!t2) { alert("제목을 적어주세요"); return; }
        setText(el, t2, n2); upd(k, { title: t2, note: n2 }); f.remove();
      });
    }
    function moveForm(el, k) {
      if (el.querySelector(".tedform")) return;
      var f = document.createElement("span"); f.className = "tedform";
      var cur = blockId(blockOf(el));
      var opts = allBlocks().map(function (b) { var id = blockId(b); return '<option value="' + id.replace(/"/g, "&quot;") + '"' + (id === cur ? " selected" : "") + ">" + id.replace(/^td0\|/, "[오픈] ").replace(/^td1\|/, "[미들] ").replace(/^td4\|/, "[케이크 담당] ").replace(/^td2\|/, "[마감] ") + "</option>"; }).join("");
      f.innerHTML = '<label>옮길 묶음<select>' + opts + '</select></label><span class="tedrow"><button type="button" class="ok">옮기기</button><button type="button" class="no">취소</button></span>';
      el.appendChild(f);
      f.addEventListener("click", function (e) { e.stopPropagation(); if (e.target.tagName === "BUTTON") e.preventDefault(); });
      f.querySelector(".no").addEventListener("click", function () { f.remove(); });
      f.querySelector(".ok").addEventListener("click", function () {
        var id = f.querySelector("select").value, blk = blockById(id), old = blockOf(el); f.remove();
        if (!blk || blk === old) return;
        blk.querySelector(".titems").appendChild(el); upd(k, { block: id }); saveOrder(old); saveOrder(blk);
        var s = blk.closest(".spanel"); if (s && s.hidden) alert("「" + id.split("|")[1] + "」 묶음 맨 아래로 옮겼습니다");
      });
    }
    function addBtn(blk) {
      if (blk.querySelector(".tedadd")) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "tedadd"; b.textContent = "＋ 업무 추가";
      blk.appendChild(b);
      b.addEventListener("click", function () {
        var t2 = prompt("새 업무 제목"); if (!t2 || !t2.trim()) return;
        var n2 = prompt("설명 (없으면 그냥 확인)") || "";
        var k = "tn" + Date.now().toString(36);
        var o = tcRead(); o.added[k] = { title: t2.trim(), note: n2.trim(), color: "", block: blockId(blk), by: who(), t: new Date().toISOString() }; tcWrite(o);
        var el = makeItem(k, o.added[k]); blk.querySelector(".titems").appendChild(el);
        if (window.__CS_BIND_BOX) window.__CS_BIND_BOX(el.querySelector(".box"));
        bar(el); saveOrder(blk);
      });
    }
    function enter() {
      on = true; document.body.classList.add("tedit"); tog.setAttribute("aria-pressed", "true"); tog.textContent = "✔ 편집 끝내기";
      allBlocks().forEach(function (blk) { addBtn(blk); Array.prototype.forEach.call(blk.querySelectorAll(".titem"), bar); });
    }
    function leave() {
      on = false; document.body.classList.remove("tedit"); tog.setAttribute("aria-pressed", "false"); tog.textContent = "✏ 업무 편집";
      document.querySelectorAll(".tedform").forEach(function (f) { f.remove(); });
    }
    tog.addEventListener("click", function () {
      if (on) { leave(); return; }
      if (!who()) { alert("먼저 위에서 이름을 고르세요 (누가 고쳤는지 남깁니다)"); return; }
      enter();
    });
    // 편집 중에는 글자를 눌러도 체크되지 않게
    document.addEventListener("click", function (e) {
      if (!on) return;
      var it = e.target.closest("#tp2 .titem"); if (!it) return;
      if (e.target.closest(".tedbar, .tedform")) return;
      e.preventDefault();
    }, true);
  })();

  // 미리 짠 달 담당(12/30 · 사장님 「이달청소 2027년 월별로」) — cafesui.cleanowner.<달>에 _plan이 있으면 그 달이 되었을 때 한 번 지금 담당으로 옮긴다
  (function () {
    var mk = OWNER_KEY + "." + monKey(), plan = read(mk);
    if (!plan._plan || state.owner._pm === monKey()) return;
    var o = {}; Object.keys(plan).forEach(function (k) { if (k.charAt(0) !== "_") o[k] = plan[k]; });
    o._pm = monKey(); state.owner = o; write(OWNER_KEY, o);
  })();
  var chips = document.querySelectorAll(".chip");
  var boxes = document.querySelectorAll(".box");

  // 담당은 여러 명 고를 수 있다 — "정항아,박혜빈" 처럼 쉼표로 저장
  function owners(k) { var v = state.owner[k]; return v ? String(v).split(",").filter(Boolean) : []; }
  chips.forEach(function (c) {
    if (owners(c.dataset.k).indexOf(c.dataset.v) >= 0) c.setAttribute("aria-pressed", "true");
    c.addEventListener("click", function () {
      var k = c.dataset.k, v = c.dataset.v, list = owners(k);
      var i = list.indexOf(v);
      if (i >= 0) list.splice(i, 1); else list.push(v);
      if (list.length) state.owner[k] = list.join(","); else delete state.owner[k];
      document.querySelectorAll('.chip[data-k="' + k + '"]').forEach(function (s) {
        s.setAttribute("aria-pressed", String(list.indexOf(s.dataset.v) >= 0));
      });
      var ow = read(OWNER_KEY); if (state.owner[k]) ow[k] = state.owner[k]; else delete ow[k]; write(OWNER_KEY, ow);
      // 달마다 누가 맡았는지도 따로 남긴다 (지난달 배정표를 그대로 다시 볼 수 있게)
      var mk = OWNER_KEY + "." + monKey(), om = read(mk);
      if (state.owner[k]) om[k] = state.owner[k]; else delete om[k];
      if (!Object.keys(om).length) om._ = 1;
      write(mk, om);
    });
  });
  // 이번 달 배정 기록이 아직 없으면 지금 배정을 이번 달 것으로 남긴다 (있으면 건드리지 않음)
  (function () {
    var mk = OWNER_KEY + "." + monKey();
    try { if (localStorage.getItem(mk) == null && Object.keys(state.owner).length) write(mk, state.owner); } catch (e) {}
  })();

  // 누가 체크했는지 — 이름을 고르면 그 사람 색으로 칠해진다
  var WHOC = { "정항아": "p1", "박혜빈": "p2", "이해선": "p3", "사장님": "p4", "스텝 1": "p5" };
  var whoBtns = Array.prototype.slice.call(document.querySelectorAll(".wbtn"));
  var whoMsg = document.getElementById("whoMsg");
  var meKey = "cafesui.me";
  var me = null;
  try { me = localStorage.getItem(meKey); } catch (e) {}

  // 지난 날 오늘 할 일 보기 — VIEW = { d: 날짜, rec: 그날 체크 } (보기만 · 고칠 수 없음)
  var VIEW = null;
  function pastBox(b) { return !!(VIEW && /^[tp]/.test(b.dataset.k || "") && b.closest && b.closest("#tp2")); }
  function doneOf(b) { return pastBox(b) ? VIEW.rec[b.dataset.k] : state.done[b.dataset.k]; }
  function paint(b) {
    var v = doneOf(b);
    ["p1", "p2", "p3", "p4", "p5"].forEach(function (c) { b.classList.remove(c); });
    if (!v) { b.setAttribute("aria-pressed", "false"); return; }
    b.setAttribute("aria-pressed", "true");
    var name = (typeof v === "string") ? v : "";
    // 이름은 띄우지 않는다 — 색깔로만 누가 했는지 구분한다
    if (name && WHOC[name]) {
      b.classList.add(WHOC[name]);
      b.title = name;
    } else { b.removeAttribute("title"); }
  }
  function setMe(n) {
    me = n;
    try { n ? localStorage.setItem(meKey, n) : localStorage.removeItem(meKey); }
    catch (e) {}
    whoBtns.forEach(function (w) {
      w.setAttribute("aria-pressed", String(w.dataset.n === me));
    });
    if (whoMsg) {
      whoMsg.textContent = me
        ? me + (me === "사장님" ? "으로 체크됩니다" : "님으로 체크됩니다")
        : "이름을 고르면 체크가 그 사람 색으로 표시됩니다";
    }
  }
  whoBtns.forEach(function (w) {
    w.addEventListener("click", function () {
      setMe(me === w.dataset.n ? null : w.dataset.n);
    });
  });
  setMe(me);

  function bindBox(b) {
    paint(b);
    b.addEventListener("click", function (e) {
      var k = b.dataset.k;
      if (pastBox(b)) { if (e) e.preventDefault(); var w = document.getElementById("tdPastMsg"); if (w) { w.classList.remove("flash"); void w.offsetWidth; w.classList.add("flash"); } return; }
      if (state.done[k]) delete state.done[k];
      else state.done[k] = me || 1;
      paint(b);
      saveOne(k);
      linkSync(k);
    });
  }
  // 오늘 할 일의 요일 청소 ↔ 청소·정비 「매주 청소」 표 같이 체크 (10/22 사장님 「청소 파트에 같이 체크될 수 있게」)
  // 체크는 언제 눌러도 같이 · 풀기는 그 요일에만 같이 (다른 날 실수로 푼 게 이번 주 기록을 지우지 않게)
  var LINK = { t202: "w32", t204: "w33", t200: "w30", t203: "w34", t201: "w31", t205: "w35" }, LWD = { w32: 1, w33: 2, w30: 3, w34: 4, w31: 5, w35: 5 }, RLINK = {};
  Object.keys(LINK).forEach(function (t) { RLINK[LINK[t]] = t; });
  function linkSync(k) {
    var o = LINK[k] || RLINK[k]; if (!o) return;
    var w = LINK[k] ? o : k, today = new Date().getDay() === LWD[w];
    if (!!state.done[o] === !!state.done[k]) return;
    if (state.done[k]) { if (RLINK[k] && !today) return; state.done[o] = state.done[k]; }
    else { if (!today) return; delete state.done[o]; }
    saveOne(o);
    Array.prototype.forEach.call(document.querySelectorAll('.box[data-k="' + o + '"]'), function (x) { if (!pastBox(x)) paint(x); });
  }
  // 이번 주(월~오늘) 오늘 할 일에서 체크한 요일 청소를 매주 청소 표의 빈 칸에 채움 — 이 기능 전에 한 체크 · 다른 기기(옛 버전)에서 한 체크도 (빈 칸만 · 지우지 않음)
  function linkFill() {
    var wk = weekKey(), p = wk.split("-"), d0 = new Date(+p[0], +p[1] - 1, +p[2]), dn = dayKey(), ch = 0;
    for (var i = 0; i < 6; i++) {
      var d = new Date(d0); d.setDate(d0.getDate() + i);
      var dk = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      if (dk > dn) break;
      var rec = read("cafesui.todo." + dk) || {};
      Object.keys(LINK).forEach(function (t) { var w = LINK[t]; if (rec[t] && !state.done[w]) { state.done[w] = rec[t]; saveOne(w); ch = 1; } });
    }
    if (ch) Object.keys(RLINK).forEach(function (w) { Array.prototype.forEach.call(document.querySelectorAll('.box[data-k="' + w + '"]'), paint); });
  }
  window.addEventListener("cs:remote", function (e) { var ks = (e.detail && e.detail.keys) || []; if (ks.some(function (k) { return k.indexOf("cafesui.todo.") === 0 || k.indexOf("cafesui.week.") === 0; })) setTimeout(linkFill, 300); });
  setTimeout(linkFill, 1500);
  boxes.forEach(bindBox);
  window.__CS_BIND_BOX = bindBox;
  // 다른 기기에서 체크하면 이 화면에도 바로 (새로고침 없이)
  window.addEventListener("cs:remote", function (e) {
    var ks = (e.detail && e.detail.keys) || [];
    var keys = ["cafesui.todo." + dayKey(), "cafesui.week." + weekKey(), "cafesui.clean." + monKey(), KEYS.m];
    if (!ks.some(function (k) { return keys.indexOf(k) >= 0; })) return;
    var fresh = {}; keys.forEach(function (key) { var o = read(key); Object.keys(o).forEach(function (x) { fresh[x] = o[x]; }); });
    state.done = fresh;
    document.querySelectorAll(".box[data-k]").forEach(function (b) { try { paint(b); } catch (er) {} });
  });
  window.addEventListener("cs:remote", function (e) {
    var ks = (e.detail && e.detail.keys) || [];
    if (VIEW && ks.indexOf("cafesui.todo." + VIEW.d) >= 0) { VIEW.rec = read("cafesui.todo." + VIEW.d); document.querySelectorAll("#tp2 .box[data-k]").forEach(function (b) { try { paint(b); } catch (er) {} }); if (window.__CS_TD_DRAW) window.__CS_TD_DRAW(); }
  });

  // 오늘 날짜 표시 + 오늘 할 일 결과 보고서 (마감 맨 아래) — 화면에 있는 체크 상태만 읽어서 그리므로 서버 통신은 없다
  (function () {
    var WDK = ["일", "월", "화", "수", "목", "금", "토"];
    var dEl = document.getElementById("tdDate");
    function viewKey() { return VIEW ? VIEW.d : dayKey(); }
    function ymdD(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
    function recDates() {
      var out = [];
      try { for (var i = 0; i < localStorage.length; i++) { var m = /^cafesui\.todo\.(\d{4}-\d{2}-\d{2})$/.exec(localStorage.key(i) || ""); if (m && m[1] < dayKey()) out.push(m[1]); } } catch (e) {}
      return out.sort();
    }
    function head() {
      if (!dEl) return;
      var k = viewKey(), d = ymdD(k), hol = (window.__CS_HOL || {})[k], past = !!VIEW, ds = recDates();
      var prev = ds.filter(function (x) { return x < k; }).pop();
      dEl.innerHTML = '<button type="button" class="daynav" id="tdPrev"' + (prev ? "" : " disabled") + '>◀ 지난 기록</button>' +
        "<b>" + (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + WDK[d.getDay()] + ")</b>" + (hol ? '<i class="lghol">🇰🇷 ' + hol + "</i>" : "") +
        (past ? '<button type="button" class="daynav" id="tdNext">다음 ▶</button><button type="button" class="daynav today" id="tdToday">오늘로</button>' : "") +
        '<input type="date" class="dinp tdpick" id="tdPick" value="' + k + '" max="' + dayKey() + '" aria-label="날짜 골라 보기">' +
        (past ? '<span class="tdpastmsg" id="tdPastMsg">📅 지난 기록 — 보기만 됩니다 (체크는 오늘 화면에서)</span>' : "<span>오늘 체크는 오늘 칸에 · 지난 날 기록은 「◀ 지난 기록」으로 다시 볼 수 있습니다</span>");
      var pb = document.getElementById("tdPrev"); if (pb && prev) pb.onclick = function () { setView(prev); };
      var nb = document.getElementById("tdNext"); if (nb) nb.onclick = function () { var nx = ds.filter(function (x) { return x > k; })[0]; setView(nx || dayKey()); };
      var tb = document.getElementById("tdToday"); if (tb) tb.onclick = function () { setView(dayKey()); };
      var pk = document.getElementById("tdPick"); if (pk) pk.onchange = function () { if (pk.value) setView(pk.value > dayKey() ? dayKey() : pk.value); };
    }
    function setView(d) {
      VIEW = (!d || d >= dayKey()) ? null : { d: d, rec: read("cafesui.todo." + d) };
      var tp = document.getElementById("tp2"); if (tp) tp.classList.toggle("tdpast", !!VIEW);
      document.querySelectorAll("#tp2 .box[data-k]").forEach(function (b) { try { paint(b); } catch (er) {} });
      head(); if (window.__CS_TD_DRAW) window.__CS_TD_DRAW();
    }
    head();
    var body = document.getElementById("tdRepBody"); if (!body) return;
    function esc(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function nim(n) { return n === "사장님" ? n : n + "님"; }
    var SH = [["td0", "오픈"], ["td1", "미들"], ["td4", "케이크 담당"], ["td2", "마감"]];
    var lastText = "";
    // 빙수 시즌 묶음(data-season="4-9") — 보는 날짜의 달이 시즌 밖이면 접고 체크 · 「안 한 것」에서 뺀다
    function seasonPaint() {
      var mo = ymdD(viewKey()).getMonth() + 1, wd = String(ymdD(viewKey()).getDay());
      // 매주 정한 요일에만 보이는 줄(data-wd="3" = 수요일 · 10/23 망고 계산) — 다른 요일엔 숨기고 보고서에도 안 넣음
      document.querySelectorAll("#tp2 .titem[data-wd]").forEach(function (el) { el.hidden = String(el.dataset.wd).split(",").indexOf(wd) < 0; });
      document.querySelectorAll("#tp2 .tblock.tbwdblk").forEach(function (b) { b.hidden = !b.querySelector(".titem:not([hidden])"); });   /* 정한 요일 줄만 있는 묶음(12/7 목 · 금 · 토 반짝 t515)은 그 요일이 아니면 묶음째 숨김 */
      document.querySelectorAll("#tp2 .tblock[data-season]").forEach(function (b) {
        var r = String(b.dataset.season).split("-"), a = +r[0], z = +r[1];
        var on = a <= z ? (mo >= a && mo <= z) : (mo >= a || mo <= z);
        b.classList.toggle("offseason", !on);
      });
    }
    function draw() {
      seasonPaint();
      var html = "", text = ["[오늘 할 일 결과] " + viewKey() + " (" + WDK[ymdD(viewKey()).getDay()] + ")"];
      SH.forEach(function (s) {
        var panel = document.getElementById(s[0]); if (!panel) return;
        // 묶음(시간대)별로 나눠서 한 줄에 하나씩
        var groups = [], doneAll = [], tot = 0, doneN = 0;
        Array.prototype.forEach.call(panel.querySelectorAll(".tblock, .onlbox"), function (blk) {
          var head = blk.querySelector(".tbhead, .onlh b"); var gname = head ? (head.childNodes[0] ? head.childNodes[0].textContent : head.textContent).trim() : "";
          if (blk.classList.contains("offseason")) return;   // 시즌 아닌 달은 아예 안 셈
          var un = [], opt = blk.classList.contains("tbopt");   // 눈에 보일 때 챙기기 — 한 것만 남기고 「안 한 것」 · 비율에는 안 넣음
          Array.prototype.forEach.call(blk.querySelectorAll(".titem .box"), function (b) {
            var lab = b.closest(".titem"); if (!lab || lab.hidden) return;
            var title = (lab.querySelector(".ttitle") || {}).textContent || "";
            var v = doneOf(b);
            if (opt || lab.classList.contains("topt")) { if (v) doneAll.push({ t: title, w: typeof v === "string" ? v : "" }); return; }   // 줄 하나만 「한 날만」(topt · 10/21 맛 점검 합침)
            tot += 1;
            if (v) { doneN += 1; doneAll.push({ t: title, w: typeof v === "string" ? v : "" }); } else un.push(title);
          });
          if (un.length) groups.push({ g: gname, un: un });
        });
        if (!tot) return;
        var pct = Math.round(doneN / tot * 100), lv = pct === 100 ? "ok" : pct >= 70 ? "mid" : "low";
        html += '<div class="tdrs ' + lv + '"><div class="tdrsh"><b>' + s[1] + '</b><span class="pct">' + doneN + " / " + tot + '</span><i class="bar"><u style="width:' + pct + '%"></u></i><em>' + pct + "%</em></div>";
        if (!groups.length) html += '<div class="tdall">✔ 전부 완료</div>';
        else {
          html += '<div class="tdun"><div class="tdunh">✗ 안 한 것 ' + (tot - doneN) + "</div>";
          groups.forEach(function (g) { html += '<div class="tdg">' + esc(g.g) + "</div>" + g.un.map(function (x) { return '<div class="tdl no">' + esc(x) + "</div>"; }).join(""); });
          html += "</div>";
        }
        if (doneAll.length) html += '<details class="tddn"><summary>✔ 한 것 ' + doneAll.length + "개 보기</summary>" + doneAll.map(function (x) { return '<div class="tdl yes ' + (WHOC[x.w] ? WHOC[x.w] : "") + '">' + esc(x.t) + (x.w ? " <em>" + esc(nim(x.w)) + "</em>" : "") + "</div>"; }).join("") + "</details>";
        html += "</div>";
        text.push("", "■ " + s[1] + " " + doneN + "/" + tot + " (" + pct + "%)");
        groups.forEach(function (g) { text.push("[" + g.g + "] 안 한 것: " + g.un.join(" / ")); });
        if (doneAll.length) text.push("✔ 한 것: " + doneAll.map(function (x) { return x.t + (x.w ? "(" + x.w + ")" : ""); }).join(" / "));
      });
      body.innerHTML = html || '<div class="tdl">' + (VIEW ? "이 날 체크한 기록이 없습니다" : "오늘 체크한 항목이 아직 없습니다") + "</div>";
      lastText = text.join(String.fromCharCode(10));
    }
    window.__CS_TD_DRAW = draw;
    window.__CS_TD_TEXT = function () { draw(); return lastText; };   // 📨 텔레그램 (tg.js)
    window.__CS_TODO_REPORT = draw;
    draw();
    document.addEventListener("click", function (e) { if (e.target.closest("#tp2 .box, #tp2 .tedbar, #tp2 .tedadd, .stab.prog")) setTimeout(draw, 50); }, true);
    window.addEventListener("cs:remote", function () { setTimeout(draw, 300); });
    var cp = document.getElementById("tdRepCopy");
    if (cp) cp.addEventListener("click", function () {
      draw();
      var ok = function () { cp.textContent = "복사됐습니다"; setTimeout(function () { cp.textContent = "복사하기"; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastText).then(ok, function () { alert(lastText); });
      else alert(lastText);
    });
  })();

  // 이달 청소 배정표 — 담당 지정과 완료 확인은 매니저 · 사장님만
  (function () {
    var ALLOW = ["정항아", "사장님"];
    var who = null;
    try { who = localStorage.getItem("cafesui.me"); } catch (e) {}
    if (who && ALLOW.indexOf(who) >= 0) return;
    var wrap = document.querySelector(".ztable-wrap");
    if (!wrap) return;
    wrap.querySelectorAll(".chip").forEach(function (c) {
      c.disabled = true;
      c.classList.add("locked");
      c.title = "매니저와 사장님만 배정할 수 있습니다";
    });
    wrap.querySelectorAll('.box[data-k^="z"]').forEach(function (b) {
      b.disabled = true;
      b.classList.add("locked");
      b.title = "매니저와 사장님만 확인할 수 있습니다";
    });
    var foot = wrap.querySelector(".zfoot .lock");
    if (foot) {
      foot.textContent = "담당 배정과 완료 확인은 매니저 · 사장님만 누릅니다 · " +
                         "청소를 마치면 매니저에게 말씀해 주세요";
    }
  })();

  // 제빙기 = 2주차 토요일 · 그라인더 = 4주차 토요일 (10/27 사장님 「무조건 기본값」) — 이번 달 그 날짜를 칸 옆 · 맨 위 상자에
  (function () {
    var WD = "일월화수목금토";
    function nthSat(y, m, n) { var d = new Date(y, m, 1); var first = (6 - d.getDay() + 7) % 7 + 1; return new Date(y, m, first + (n - 1) * 7); }
    function paint() {
      var now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), parts = [];
      document.querySelectorAll("#tp3 em.zsat[data-nth]").forEach(function (el) {
        var d = nthSat(now.getFullYear(), now.getMonth(), +el.dataset.nth), past = d < t0, same = +d === +t0;
        el.textContent = (same ? "오늘 " : "이번 달 ") + (d.getMonth() + 1) + "/" + d.getDate() + "(" + WD[d.getDay()] + ")" + (past ? " 지남" : "");
        el.classList.toggle("past", past);
      });
      var a = nthSat(now.getFullYear(), now.getMonth(), 2), b = nthSat(now.getFullYear(), now.getMonth(), 4), note = document.getElementById("zSatNote");
      if (note) note.textContent = "이번 달: 제빙기 " + (a.getMonth() + 1) + "/" + a.getDate() + "(토) · 그라인더 " + (b.getMonth() + 1) + "/" + b.getDate() + "(토)";
    }
    paint(); setInterval(paint, 3600000);
    window.__CS_ZSAT = paint;
    window.__CS_ZSATOF = function (ym) {
      var y = +ym.slice(0, 4), m = +ym.slice(5) - 1;
      document.querySelectorAll("#tp3 em.zsat[data-nth]").forEach(function (el) {
        var d = nthSat(y, m, +el.dataset.nth);
        el.textContent = (m + 1) + "월 " + (m + 1) + "/" + d.getDate() + "(토)"; el.classList.remove("past");
      });
      var a = nthSat(y, m, 2), b = nthSat(y, m, 4);
      return "제빙기 " + (m + 1) + "/" + a.getDate() + "(토) · 그라인더 " + (m + 1) + "/" + b.getDate() + "(토)";
    };
  })();

  // 청소 배정표 달 넘겨 보기 — 지난달은 그 달 담당 · 완료 체크를 그대로 보여 준다 (보기만 · 고칠 수 없음)
  (function () {
    var first = document.querySelector('.ztable-wrap:not(.weekly) .box[data-k^="z"]');
    var wrap = first && first.closest(".ztable-wrap"); if (!wrap) return;
    var chipsZ = wrap.querySelectorAll(".chip"), boxesZ = wrap.querySelectorAll('.box[data-k^="z"]');
    var zones = []; boxesZ.forEach(function (b) { if (zones.indexOf(b.dataset.k) < 0) zones.push(b.dataset.k); });
    function zname(k) {
      var b = wrap.querySelector('.box[data-k="' + k + '"]'), tr = b && b.closest("tr"), zn = tr && tr.querySelector(".zn");
      if (!zn) return k;
      var c = zn.cloneNode(true); c.querySelectorAll(".zd,.keymark").forEach(function (x) { x.remove(); });
      return c.textContent.trim();
    }
    chipsZ.forEach(function (c) { c.dataset.lk = c.disabled ? "1" : ""; });
    boxesZ.forEach(function (b) { b.dataset.lk = b.disabled ? "1" : ""; });
    var bar = document.createElement("div"); bar.className = "zmon";
    var sum = document.createElement("div"); sum.className = "zsum";
    wrap.parentNode.insertBefore(bar, wrap);
    wrap.parentNode.insertBefore(sum, wrap);
    var view = monKey();
    function months() {
      var set = {}; set[monKey()] = 1;
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var m = /^cafesui\.(?:clean|cleanowner)\.(\d{4}-\d{2})$/.exec(localStorage.key(i) || "");
          if (m && m[1] <= monKey()) set[m[1]] = 1;
        }
      } catch (e) {}
      return Object.keys(set).sort().slice(-6);
    }
    // 미리 짠 달(다음 달부터) — 보기만
    function future() {
      var set = {};
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var m = /^cafesui\.cleanowner\.(\d{4}-\d{2})$/.exec(localStorage.key(i) || "");
          if (m && m[1] > monKey() && read(localStorage.key(i))._plan) set[m[1]] = 1;
        }
      } catch (e) {}
      return Object.keys(set).sort();
    }
    function ylab(ym) { return (ym.slice(0, 4) !== monKey().slice(0, 4) ? ym.slice(2, 4) + "년 " : "") + lab(ym); }
    function lab(ym) { return +ym.slice(5) + "월"; }
    function draw() {
      var cur = monKey(), past = view !== cur, fut = view > cur, fl = future();
      bar.innerHTML = '<span class="zmlab">달 고르기</span>' + months().map(function (ym) {
        return '<button type="button" class="zmb" data-ym="' + ym + '" aria-pressed="' + (ym === view) + '">' +
               lab(ym) + (ym === cur ? " · 이번 달" : "") + "</button>";
      }).join("") + (fl.length ? '<span class="zmlab zmfut">📅 미리 짠 달</span>' + fl.map(function (ym) {
        return '<button type="button" class="zmb zmbf" data-ym="' + ym + '" aria-pressed="' + (ym === view) + '">' + ylab(ym) + "</button>";
      }).join("") : "");
      var done = fut ? {} : past ? read("cafesui.clean." + view) : state.done;
      var om = past ? read(OWNER_KEY + "." + view) : state.owner;
      var ownOf = function (k) { var v = om[k]; return v ? String(v).split(",").filter(Boolean) : []; };
      chipsZ.forEach(function (c) {
        c.setAttribute("aria-pressed", String(ownOf(c.dataset.k).indexOf(c.dataset.v) >= 0));
        c.disabled = past || !!c.dataset.lk;
      });
      boxesZ.forEach(function (b) {
        var v = done[b.dataset.k];
        ["p1", "p2", "p3", "p4", "p5"].forEach(function (x) { b.classList.remove(x); });
        b.setAttribute("aria-pressed", String(!!v));
        if (v && typeof v === "string" && WHOC[v]) { b.classList.add(WHOC[v]); b.title = v; } else b.removeAttribute("title");
        b.disabled = past || !!b.dataset.lk;
      });
      wrap.classList.toggle("zpast", past);
      var satTxt = "";
      if (past && window.__CS_ZSATOF) satTxt = window.__CS_ZSATOF(view); else if (window.__CS_ZSAT) window.__CS_ZSAT();
      if (fut) {
        var cnt = {}; Object.keys(om).forEach(function (k) { if (k.charAt(0) === "_" || zones.indexOf(k) < 0) return; ownOf(k).forEach(function (n) { cnt[n] = (cnt[n] || 0) + 1; }); });
        var nobody = zones.filter(function (k) { return !ownOf(k).length; });
        sum.className = "zsum past plan";
        sum.innerHTML = "<b>" + ylab(view) + " 미리 짠 담당 (보기만 · 그 달 1일에 저절로 이번 달 담당이 돼요)</b> " +
          "<span><mark>" + satTxt + "</mark></span>" +
          '<span class="zleft">사람마다: ' + Object.keys(cnt).map(function (n) { return n + (n === "사장님" ? "" : "님") + " " + cnt[n] + "구역"; }).join(" · ") +
          (nobody.length ? " · 담당 없음: " + nobody.map(zname).join(" · ") : "") + "</span>" +
          (om._note ? '<span class="zleft">' + String(om._note).replace(/[<>&]/g, "") + "</span>" : "");
        return;
      }
      var ok = zones.filter(function (k) { return done[k]; }), left = zones.filter(function (k) { return !done[k]; });
      var noOwn = past && !Object.keys(om).filter(function (k) { return k !== "_"; }).length;
      sum.className = "zsum" + (past ? " past" : "") + (left.length ? "" : " all");
      sum.innerHTML = "<b>" + lab(view) + (past ? " 기록 (보기만)" : " 진행") + "</b> " +
        "<span>" + zones.length + "구역 중 <mark>" + ok.length + "구역 완료</mark>" + (left.length ? " · 남은 것 " + left.length + "구역" : " · 전부 끝 ✔") + "</span>" +
        (left.length ? '<span class="zleft">안 한 곳: ' + left.map(zname).join(" · ") + "</span>" : "") +
        (noOwn ? '<span class="zleft">이 달은 담당 기록이 따로 남지 않았습니다 (완료 체크만)</span>' : "");
    }
    bar.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".zmb"); if (!b) return;
      view = b.dataset.ym; draw();
    });
    wrap.addEventListener("click", function () { if (view === monKey()) setTimeout(draw, 0); });
    window.addEventListener("cs:remote", function (e) {
      var ks = (e.detail && e.detail.keys) || [];
      if (ks.some(function (k) { return /^cafesui\.clean/.test(k); })) setTimeout(draw, 50);
    });
    draw();
  })();

  // 연간 표 / 과일 달력 — 누르면 그 아래로 상세가 펼쳐진다
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest(".ybtn, .fbtn"); if (!btn) return;
    var row = document.getElementById(btn.getAttribute("aria-controls"));
    if (!row) return;
    var open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!open));
    row.hidden = open;
  });

  // 글자 색으로 누가 썼는지 — 정항아 주황 · 박혜빈 파랑 · 이해선 보라 · 사장님 초록
  var WCLR = { "정항아": "p1", "박혜빈": "p2", "이해선": "p3", "사장님": "p4", "스텝 1": "p5" };
  function meNow() {
    try { return localStorage.getItem("cafesui.me") || ""; } catch (e) { return ""; }
  }
  function paintBy(el, name) {
    ["wp1", "wp2", "wp3", "wp4", "wp5"].forEach(function (c) { el.classList.remove(c); });
    if (name && WCLR[name]) {
      el.classList.add("w" + WCLR[name]);
      el.title = name + (name === "사장님" ? "이 쓴 내용" : "님이 쓴 내용");
    } else { el.removeAttribute("title"); }
  }
  // 칸에 글을 쓰면 그 사람 색으로 물든다
  function bindBy(els, getBy, setBy) {
    els.forEach(function (el) { paintBy(el, getBy()[el.dataset.k]); });
    els.forEach(function (el) {
      el.addEventListener("input", function () {
        var by = getBy();
        var v = (el.type === "checkbox") ? el.checked : (el.value || "").trim();
        if (v) by[el.dataset.k] = meNow() || by[el.dataset.k] || "";
        else delete by[el.dataset.k];
        setBy(by);
        paintBy(el, by[el.dataset.k]);
      });
    });
  }

  // 묶음별 백업 — 일지 · 월말회의 · 평가 · 워크샵 · 근무표를 따로 복사
  (function () {
    document.querySelectorAll(".bkmini").forEach(function (b) {
      b.addEventListener("click", function () {
        var pres = b.dataset.pre.split(",").map(function (x) {
          return "cafesui." + x;
        });
        var o = {}, n = 0;
        try {
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            for (var j = 0; j < pres.length; j++) {
              if (k.indexOf(pres[j]) === 0) { o[k] = localStorage.getItem(k); n += 1; break; }
            }
          }
        } catch (e) {}
        var lab = b.querySelector("span");
        var back = b.dataset.label + "만 글로 복사";
        var timer = null;
        function say(t) {
          if (!lab) return;
          lab.textContent = t;
          b.classList.add("hit");
          if (timer) clearTimeout(timer);
          timer = setTimeout(function () {
            lab.textContent = back; b.classList.remove("hit");
          }, 2600);
        }
        if (!n) { say("아직 저장된 게 없어요"); return; }
        var text = "CAFESUI-BACKUP " + new Date().toISOString().slice(0, 10) + " " +
                   JSON.stringify(o);
        var done = function () { say(n + "건 복사됨 — 톡에 붙여넣기"); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, fb);
        } else { fb(); }
        function fb() {
          var ta = document.createElement("textarea");
          ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.select();
          try { document.execCommand("copy"); done(); }
          catch (e) { say("복사가 안 됩니다"); }
          ta.remove();
        }
      });
    });
  })();

  // 자료 보관 — 용량 보여주고, 백업을 복사해서 옮길 수 있게
  (function () {
    var sizeEl = document.getElementById("bkSize");
    var msg = document.getElementById("bkMsg");
    if (!sizeEl) return;
    function keys() {
      var out = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k.indexOf("cafesui.") === 0 && !/^cafesui\.(me|unlocked|device|syncstate|ui\..*|presence\..*)$/.test(k)) out.push(k);   // 기기 번호 · 로그인 상태 · 접속 표시는 빼고 전부
        }
      } catch (e) {}
      return out.sort();
    }
    function bytes() {
      var n = 0;
      keys().forEach(function (k) {
        try { n += k.length + (localStorage.getItem(k) || "").length; } catch (e) {}
      });
      return n;
    }
    function showSize() {
      var n = bytes();
      var txt = n < 1024 ? n + "B"
              : n < 1048576 ? (n / 1024).toFixed(0) + "KB"
              : (n / 1048576).toFixed(2) + "MB";
      sizeEl.textContent = txt + " 사용 중";
      if (n > 4 * 1048576) {
        sizeEl.textContent = txt + " — 곧 가득 찹니다. 파일로 저장해 두고 정리하세요";
        sizeEl.style.color = "var(--off)";
      }
    }
    showSize();

    // 쓰기로 한 기간 — 2026년 10월부터 3년
    (function () {
      var el = document.getElementById("bkPeriod");
      if (!el) return;
      var start = new Date(2026, 9, 1), end = new Date(2029, 8, 30);
      var now = new Date();
      var left = Math.round((end - now) / 2592000000);   // 남은 달 수
      if (now < start) {
        el.textContent = "이 프로그램은 2026년 10월부터 2029년 9월까지 3년치로 " +
          "만들어 두었습니다. 본격 사용은 10월부터입니다.";
      } else if (left > 6) {
        el.innerHTML = "쓰기로 한 기간 <b>2026년 10월 ~ 2029년 9월</b> · 남은 기간 <b>" +
          Math.floor(left / 12) + "년 " + (left % 12) + "개월</b>";
      } else if (left > 0) {
        el.className = "period warn";
        el.innerHTML = "<b>3년이 다 되어갑니다 — 남은 기간 " + left + "개월.</b> " +
          "전체 내용을 파일로 저장해 두고, 이어서 쓸지 새로 만들지 정하실 때입니다.";
      } else {
        el.className = "period warn";
        el.innerHTML = "<b>쓰기로 한 3년이 지났습니다.</b> 전체 내용을 파일로 저장해 두세요. " +
          "이어서 쓰셔도 기록은 그대로 쌓입니다.";
      }
    })();

    document.getElementById("bkCopy").addEventListener("click", function () {
      var o = {};
      keys().forEach(function (k) {
        try { o[k] = localStorage.getItem(k); } catch (e) {}
      });
      var text = "CAFESUI-BACKUP " + new Date().toISOString().slice(0, 10) + " " +
                 JSON.stringify(o);
      var done = function () {
        msg.textContent = "복사됐습니다 — 텔레그램이나 메모장에 붙여넣어 두세요";
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fb);
      } else { fb(); }
      function fb() {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); }
        catch (e) { msg.textContent = "복사가 안 됩니다"; }
        ta.remove();
      }
    });

    var paste = document.getElementById("bkPaste");
    document.getElementById("bkOpen").addEventListener("click", function () {
      paste.hidden = !paste.hidden;
      msg.textContent = paste.hidden ? "" : "복사해 둔 글을 붙여넣고 「불러오기」를 누르세요";
    });
    // ── 읽기용 문서 — 사람이 읽는 HTML 한 장. 날짜별 일지 · 출퇴근 · 근무표 · 재고 · 메모 · 휴가 · 독서 · 워크샵 · 평가 · 회의
    function readableHTML() {
      var E = function (v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
      var NLr = /\r?\n/g;
      var P = function (v) { return E(v).replace(NLr, "<br>"); };
      var J = function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
      var all = keys().sort();
      var by = function (pre) { return all.filter(function (k) { return k.indexOf(pre) === 0; }); };
      var WDN = ["일", "월", "화", "수", "목", "금", "토"];
      var dlab = function (d) { var t = new Date(d + "T00:00:00"); return isNaN(t) ? d : d + " (" + WDN[t.getDay()] + ")"; };
      // 화면에서 칸 이름을 모은다 (저장 키 → 사람이 읽는 이름)
      var LBL = {};
      document.querySelectorAll("[data-k]").forEach(function (el) {
        var k = el.dataset.k; if (LBL[k]) return;
        var t = el.getAttribute("aria-label");
        if (!t) { var lb = el.closest(".mrow2, .frow, .lgnum, .lgtext, label"); var sp = lb && lb.querySelector("span"); if (sp) { var c = sp.cloneNode(true); c.querySelectorAll("small,em").forEach(function (x) { x.remove(); }); t = c.textContent.trim(); } }
        if (!t) { var tr = el.closest("tr"); var th = tr && tr.querySelector("th, .rq"); if (th) t = th.textContent.trim(); }
        LBL[k] = t || k;
      });
      var STATIC = { lf151: "손님 흐름 · 만석 · 웨이팅", lf164: "내일 예약 건", lf182: "사장님께 보고할 것" };
      var L = function (k) { return LBL[k] || STATIC[k] || k; };
      var rows = function (obj, skip) {
        var h = "";
        Object.keys(obj || {}).forEach(function (k) {
          if (skip && skip.test(k)) return;
          var v = obj[k]; if (v == null || v === "" || (typeof v === "object")) return;
          h += "<tr><th>" + E(L(k)) + "</th><td>" + P(v) + "</td></tr>";
        });
        return h ? '<table class="kv">' + h + "</table>" : "";
      };
      var out = [];
      var sec = function (t, body) { if (body) out.push('<section><h2>' + E(t) + "</h2>" + body + "</section>"); };
      // 일지
      var lg = by("cafesui.log.").sort().reverse(), h = "";
      lg.forEach(function (k) {
        var o = J(k) || {}, f = o.f || {}, d = k.slice(12);
        var ORDER = ["lf143", "lf140", "lf141", "lf142", "lf144", "lf101", "lf102", "lf103", "lf104", "lf105", "lf106", "lf120", "lf123", "lf121", "lf122", "lf124", "fi1n", "fi1q", "fi1u", "fi1s", "fi1p", "fi2n", "fi2q", "fi2u", "fi2s", "fi2p", "fi3n", "fi3q", "fi3u", "fi3s", "fi3p", "fi4n", "fi4q", "fi4u", "fi4s", "fi4p", "fi5n", "fi5q", "fi5u", "fi5s", "fi5p", "fi6n", "fi6q", "fi6u", "fi6s", "fi6p", "fi7n", "fi7q", "fi7u", "fi7s", "fi7p", "fi8n", "fi8q", "fi8u", "fi8s", "fi8p", "lf111", "lf110", "lf195", "lf196", "lf185", "lf180", "lf181", "lf190", "lf183", "lf184", "lf154", "lf150", "lf151", "lf152", "lf153", "lf197", "lf160", "lf161", "lf162", "lf163", "lf164", "lf170", "lf171", "lf172", "lf182"];
        var seen = {}, b = "";
        ORDER.concat(Object.keys(f)).forEach(function (fk) {
          if (seen[fk]) return; seen[fk] = 1;
          var v = f[fk]; if (v == null || String(v).trim() === "") return;
          var cls = fk === "lf185" ? ' class="boss"' : (fk === "lf183" || fk === "lf184") ? ' class="red"' : "";
          b += "<tr" + cls + "><th>" + E(L(fk)) + "</th><td>" + P(v) + "</td></tr>";
        });
        if (!b) return;
        h += "<h3>" + dlab(d) + (o.who ? " · 작성 " + E(o.who) : "") + (o.savedAt ? " · 저장 " + E(o.savedAt) : " · 작성 중") + '</h3><table class="kv">' + b + "</table>";
      });
      sec("마감 일지", h);
      // 출퇴근
      h = "";
      by("cafesui.att.").sort().reverse().forEach(function (k) {
        var o = J(k) || {}, d = k.slice(12), b = "";
        Object.keys(o).forEach(function (nm) { var r = o[nm] || {}; if (!r.role && !r.out) return; b += "<tr><th>" + E(nm) + "</th><td>" + E(r.role || "") + "</td><td>" + E(r.out ? "퇴근 " + r.out : "") + "</td></tr>"; });
        if (b) h += "<h3>" + dlab(d) + '</h3><table class="kv">' + b + "</table>";
      });
      sec("출퇴근", h);
      // 근무표 + 휴무 신청
      h = "";
      by("cafesui.sched.").sort().forEach(function (k) {
        var o = J(k) || {}, ym = k.slice(14), names = {}, days = [];
        Object.keys(o).forEach(function (dk) { var m = dk.match(/^(\d+)-(\d+)$/); if (!m) return; days.push(dk); Object.keys(o[dk] || {}).forEach(function (nm) { names[nm] = 1; }); });
        if (!days.length) return;
        days.sort(function (a, b2) { return +a.split("-")[1] - +b2.split("-")[1]; });
        var nl = Object.keys(names).filter(function (n) { return n !== "공지"; });
        var b = "<tr><th>날짜</th>" + nl.map(function (n) { return "<th>" + E(n) + "</th>"; }).join("") + "<th>공지</th></tr>";
        days.forEach(function (dk) { var r = o[dk] || {}; var dd = ym.slice(0, 4) + "-" + String(dk.split("-")[0]).padStart(2, "0") + "-" + String(dk.split("-")[1]).padStart(2, "0"); b += "<tr><th>" + dlab(dd).slice(5) + "</th>" + nl.map(function (n) { return "<td>" + E(r[n] || "") + "</td>"; }).join("") + "<td>" + E(r["공지"] || "") + "</td></tr>"; });
        h += "<h3>" + ym.replace("-", "년 ") + '월 근무표</h3><table class="grid">' + b + "</table>";
        var off = J("cafesui.off." + ym);
        if (off && off.days && off.days.length) h += "<p><b>휴무 신청</b> · " + E(off.who || "") + " — " + off.days.map(function (d) { return E(d) + (off.why && off.why[d] ? " (" + E(off.why[d]) + ")" : ""); }).join(", ") + "</p>";
      });
      sec("근무표", h);
      // 재고 · 발주
      h = "";
      by("cafesui.stock.").sort().reverse().forEach(function (k) {
        var o = J(k) || {}, d = k.slice(14), b = "";
        [["orders", "발주 넣을 것"], ["report", "총괄 보고 · 특이사항"], ["prod", "조각케이크 생산"], ["fruitUseA", "과일 사용 (알)"], ["fruitUseB", "과일 사용 (병)"], ["fruitUseC", "과일 사용 (통)"], ["fu1n", "과일 1"], ["fu1q", "과일 1 수량"], ["fu1u", "과일 1 단위"], ["fu2n", "과일 2"], ["fu2q", "과일 2 수량"], ["fu2u", "과일 2 단위"], ["fu3n", "과일 3"], ["fu3q", "과일 3 수량"], ["fu3u", "과일 3 단위"], ["fu4n", "과일 4"], ["fu4q", "과일 4 수량"], ["fu4u", "과일 4 단위"], ["creamUse", "생크림 사용 (통)"], ["fruitOrder", "과일 주문 · 입고"], ["creamPlan", "생크림 주문 계획"]].forEach(function (f) { if (o[f[0]] && String(o[f[0]]).trim()) b += "<tr><th>" + f[1] + "</th><td>" + P(o[f[0]]) + "</td></tr>"; });
        var st = o.stock || {}, sb = "";
        Object.keys(st).forEach(function (nm) { if (st[nm] != null && String(st[nm]).trim() !== "") sb += "<tr><th>" + E(nm) + "</th><td>" + P(st[nm]) + "</td></tr>"; });
        if (!b && !sb) return;
        h += "<h3>" + dlab(d) + (o.by ? " · " + E(o.by) : "") + "</h3>" + (b ? '<table class="kv">' + b + "</table>" : "") + (sb ? '<p class="sub">재고</p><table class="kv two">' + sb + "</table>" : "");
      });
      sec("재고 · 발주", h);
      // 메모 달력 · 휴가
      h = "";
      var dn = J("cafesui.daynotes") || {};
      Object.keys(dn).sort().forEach(function (d) { var a = dn[d] || []; if (!a.length) return; h += "<p><b>" + dlab(d) + "</b> — " + a.map(function (n) { return (n.imp ? "⭐ " : "") + E(n.t) + (n.by ? " <i>(" + E(n.by) + ")</i>" : ""); }).join(" · ") + "</p>"; });
      var vc = J("cafesui.vacations") || [];
      if (vc.length) h += "<h3>일정 · 직원 휴가</h3>" + vc.map(function (v) { var sc = v.kind === "sched"; return "<p>" + (sc ? "[일정] " + E(v.title || "") + (v.who ? " · " + E(v.who) : "") : "[휴가] " + E(v.who)) + " · " + E(v.from) + " ~ " + E(v.to) + (v.memo ? " · " + E(v.memo) : "") + "</p>"; }).join("");
      sec("메모 달력 · 일정 · 휴가", h);
      // 매니저 주간 보고
      h = "";
      var WRL = { sum: "이번 주 매출 · 흐름 요약", good: "잘된 점", bad: "문제점 · 개선할 점", stock: "재고 · 발주 이슈", staff: "직원 · 근무 이슈", next: "다음 주 계획 · 준비할 것", ask: "사장님께 요청 · 건의" };
      var meR = ""; try { meR = localStorage.getItem("cafesui.me") || ""; } catch (e) {}
      if (meR === "사장님" || meR === "정항아") by("cafesui.weekrep.").sort().reverse().forEach(function (k) {
        var o = J(k) || {}, f = o.f || {}, b = "";
        Object.keys(WRL).forEach(function (fk) { if (f[fk] && String(f[fk]).trim()) b += "<tr><th>" + WRL[fk] + "</th><td>" + P(f[fk]) + "</td></tr>"; });
        if (b) h += "<h3>" + E(k.slice(16)) + " 주" + (o.who ? " · " + E(o.who) : "") + '</h3><table class="kv">' + b + "</table>";
      });
      sec("매니저 주간 보고", h);
      // 독서나눔
      h = "";
      var bk = J("cafesui.books"); (bk && bk.items || []).forEach(function (it) {
        h += "<h3>" + E(it.title || "제목 없음") + (it.author ? " · " + E(it.author) : "") + "</h3>" + (it.summary ? '<p class="box">' + P(it.summary) + "</p>" : "");
        Object.keys(it.resp || {}).forEach(function (nm) { var r = it.resp[nm] || {}; if (!r.feel && !r.apply && !r.rec) return; h += "<h4>" + E(nm) + '</h4><table class="kv">' + (r.feel ? "<tr><th>느낀 점</th><td>" + P(r.feel) + "</td></tr>" : "") + (r.apply ? "<tr><th>카페에 적용해볼 것</th><td>" + P(r.apply) + "</td></tr>" : "") + (r.rec ? "<tr><th>추천 도서</th><td>" + P(r.rec) + "</td></tr>" : "") + "</table>"; });
      });
      sec("독서나눔", h);
      // 워크샵
      h = "";
      by("cafesui.ws.").sort().reverse().forEach(function (k) {
        var o = J(k) || {}, y = k.slice(11), b = "";
        ["w1", "w2", "w3", "w4", "w5", "w6"].forEach(function (f) { if (o[f]) b += "<tr><th>" + E(L(f)) + "</th><td>" + P(o[f]) + "</td></tr>"; });
        if (b) b = '<table class="kv">' + b + "</table>";
        for (var d = 1; d <= 4; d++) {
          var tb = "";
          for (var r = 1; r <= 60; r++) { var t = o["d" + d + "t" + r], pl = o["d" + d + "p" + r], m = o["d" + d + "m" + r]; if (!t && !pl && !m) continue; tb += "<tr><td>" + E(t || "") + "</td><td>" + E(pl || "") + "</td><td>" + P(m || "") + "</td></tr>"; }
          if (tb) b += "<h4>" + d + "일차" + (o["d" + d + "date"] ? " · " + E(o["d" + d + "date"]) : "") + '</h4><table class="grid"><tr><th>시간</th><th>일정</th><th>메모</th></tr>' + tb + "</table>";
        }
        [1, 2, 3].forEach(function (cd) {
          var pre = cd === 1 ? "c" : "c" + cd + "_", tb = "", sum = 0;
          for (var r = 1; r <= 60; r++) { var dd = o[pre + r + "d"], n = o[pre + r + "n"], a = o[pre + r + "a"], m = o[pre + r + "m"]; if (!dd && !n && !a && !m) continue; var num = parseFloat(String(a || "").replace(/,/g, "")); if (!isNaN(num)) sum += num; tb += "<tr><td>" + E(dd || "") + "</td><td>" + E(n || "") + "</td><td>" + E(a || "") + "</td><td>" + E(m || "") + "</td></tr>"; }
          if (tb) b += "<h4>" + cd + "일차 지출 · 합계 " + sum.toLocaleString("ko-KR") + '</h4><table class="grid"><tr><th>시간</th><th>지출</th><th>금액</th><th>메모</th></tr>' + tb + "</table>";
        });
        var rest = rows(o, /^(w\d|d\d(date|[tpm]\d+)|c\d*_?\d+[dnam]|_by)$/);
        if (rest) b += "<h4>회의 · 가고 싶은 곳 · 그 외</h4>" + rest;
        if (b) h += "<h3>" + E(y) + "년 워크샵</h3>" + b;
      });
      sec("워크샵", h);
      // 월말 평가
      h = "";
      by("cafesui.review.").sort().reverse().forEach(function (k) {
        var o = J(k) || {}, parts = k.slice(15).split("."), ym = parts[0], who = parts[1] || "";
        var checks = Object.keys(o).filter(function (x) { return /^(k\d+|p\d+[mb]?)$/.test(x) && o[x]; });
        var b = rows(o, /^(k\d+|p\d+[mb]?|_by|_rank|_level)$/);
        if (!checks.length && !b) return;
        h += "<h3>" + ym.replace("-", "년 ") + "월" + (who ? " · " + E(who) : "") + (o._level ? " · " + E(o._level) : "") + "</h3>" + b;
        if (checks.length) h += "<p><b>체크한 항목 " + checks.length + "개</b></p><ul>" + checks.map(function (x) { return "<li>" + E(L(x)) + "</li>"; }).join("") + "</ul>";
      });
      sec("월말 평가", h);
      // 월말회의
      h = "";
      by("cafesui.meeting.").sort().reverse().forEach(function (k) { var o = J(k) || {}, b = rows(o, /^_/); if (b) h += "<h3>" + k.slice(16).replace("-", "년 ") + "월 회의</h3>" + b; });
      by("cafesui.mtable.").sort().reverse().forEach(function (k) { var mb = rows(J(k) || {}); if (mb) h += "<h3>" + k.slice(15).replace("-", "년 ") + "월 채널별 · 품목별 비교표</h3>" + mb; });
      var mt = J("cafesui.mtable"); if (mt) { var mb = rows(mt); if (mb) h += "<h3>(예전 한 장짜리) 채널별 · 품목별 비교표</h3>" + mb; }
      sec("월말회의", h);
      // 제과제빵
      h = "";
      var bg = J("cafesui.baking"); (bg && bg.items || []).forEach(function (it) { if (!it.title && !it.body) return; h += "<h3>" + E(it.cat ? "[" + it.cat + "] " : "") + E(it.title || "제목 없음") + (it.by ? " · " + E(it.by) : "") + '</h3><p class="box">' + P(it.body || "") + "</p>"; });
      sec("제과제빵", h);
      // 보건증
      var hc = J("cafesui.health"); if (hc) { var hb = ""; Object.keys(hc).forEach(function (n) { if (hc[n]) hb += "<tr><th>" + E(n) + "</th><td>발급일 " + E(hc[n]) + "</td></tr>"; }); if (hb) sec("보건증", '<table class="kv">' + hb + "</table>"); }
      var now = new Date(), stamp = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0") + " " + String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
      var css = "body{font-family:'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:900px;margin:24px auto;padding:0 18px;color:#2b2620;line-height:1.6;background:#fffdf8}h1{font-size:22px;border-bottom:3px solid #8a6b3a;padding-bottom:8px}h1 small{font-size:13px;color:#8a7f6e;font-weight:400;margin-left:10px}nav{font-size:13px;margin:10px 0 24px}nav a{margin-right:12px;color:#8a6b3a}section{margin:26px 0;page-break-inside:avoid}h2{font-size:18px;color:#8a6b3a;border-left:5px solid #8a6b3a;padding-left:10px;margin:30px 0 10px}h3{font-size:15px;margin:18px 0 6px;background:#f3ede0;padding:6px 10px;border-radius:6px}h4{font-size:13.5px;margin:12px 0 4px;color:#5f5546}table{border-collapse:collapse;width:100%;font-size:13.5px;margin:4px 0 10px}table.kv th{width:160px;text-align:left;background:#f8f4ea;font-weight:700;vertical-align:top}table.kv.two th{width:220px}th,td{border:1px solid #e3dccb;padding:5px 8px;vertical-align:top}table.grid th{background:#f8f4ea}tr.boss th,tr.boss td{background:#f3eedf;font-weight:900}tr.red th,tr.red td{color:#a8402f;font-weight:700}p.box{background:#f8f4ea;padding:10px 12px;border-radius:6px;white-space:normal}p.sub{margin:8px 0 2px;font-size:12.5px;color:#8a7f6e;font-weight:700}i{color:#8a7f6e}@media print{body{margin:0}h2{page-break-after:avoid}}";
      var toc = out.map(function (x) { var m = x.match(/<h2>(.*?)<\/h2>/); return m ? m[1] : ""; }).filter(Boolean);
      return "<!doctype html><html lang=\"ko\"><head><meta charset=\"utf-8\"><title>카페스이 기록 " + E(stamp) + "</title><style>" + css + "</style></head><body>" +
        "<h1>카페스이 기록 모음<small>" + E(stamp) + " 저장 · 읽기 전용</small></h1>" +
        "<nav>" + toc.map(function (t, i) { return '<a href="#s' + i + '">' + t + "</a>"; }).join("") + "</nav>" +
        out.map(function (x, i) { return x.replace("<section>", '<section id="s' + i + '">'); }).join("") +
        (out.length ? "" : "<p>아직 적은 내용이 없습니다.</p>") + "</body></html>";
    }
    var bkReadBtn = document.getElementById("bkRead");
    if (bkReadBtn) bkReadBtn.addEventListener("click", function () {
      try { if (window.__CS_FLUSH) window.__CS_FLUSH(); } catch (e) {}
      var d = new Date(), name = "cafesui-read-" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + ".html";
      var blob = new Blob(["\ufeff" + readableHTML()], { type: "text/html;charset=utf-8" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      msg.textContent = "「" + name + "」로 저장했습니다 · 더블클릭하면 브라우저에서 읽힙니다";
    });
    function backupText() {
      var o = {};
      keys().forEach(function (k) { try { o[k] = localStorage.getItem(k); } catch (e) {} });
      return "CAFESUI-BACKUP " + new Date().toISOString().slice(0, 10) + " " + JSON.stringify(o);
    }
    // 파일로 내려받기 — 컴퓨터·휴대폰의 다운로드 폴더에 저장된다. 이 화면의 내용은 그대로 남는다 (복사본만 만든다)
    var bkFileBtn = document.getElementById("bkFile");
    if (bkFileBtn) bkFileBtn.addEventListener("click", function () {
      try { if (window.__CS_FLUSH) window.__CS_FLUSH(); } catch (e) {}
      var d = new Date(), name = "cafesui-copy-" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + ".txt";
      var blob = new Blob([backupText()], { type: "text/plain;charset=utf-8" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      msg.textContent = "「" + name + "」로 내려받았습니다 · 다운로드 폴더에 있습니다";
    });
    // 파일에서 되살리기
    var bkFileInBtn = document.getElementById("bkFileIn"), bkFileInp = document.getElementById("bkFileInp");
    if (bkFileInBtn && bkFileInp) {
      bkFileInBtn.addEventListener("click", function () { bkFileInp.value = ""; bkFileInp.click(); });
      bkFileInp.addEventListener("change", function () {
        var f = bkFileInp.files && bkFileInp.files[0]; if (!f) return;
        var r = new FileReader();
        r.onload = function () { document.getElementById("bkText").value = String(r.result || ""); restoreFromText(); };
        r.readAsText(f, "utf-8");
      });
    }
    function restoreFromText() {
      var v = (document.getElementById("bkText").value || "").trim();
      var i = v.indexOf("{");
      if (i < 0) { msg.textContent = "복사본 글이 아닙니다"; return; }
      var o;
      try { o = JSON.parse(v.slice(i)); }
      catch (e) { msg.textContent = "복사본 글이 깨졌습니다"; return; }
      var cnt = Object.keys(o).filter(function (k) { return k.indexOf("cafesui.") === 0; }).length;
      var stamp = (v.match(/CAFESUI-BACKUP\s+(\d{4}-\d{2}-\d{2})/) || [])[1] || "";
      if (!window.confirm("복사본" + (stamp ? " (" + stamp + " 것)" : "") + " " + cnt + "개 항목을 불러올까요?\n\n복사본에 들어 있는 항목은 복사본 내용으로 바뀝니다 (같은 날짜 일지 · 같은 달 근무표 등).\n복사본에 없는 항목은 그대로 남습니다.")) return;
      var n = 0;
      Object.keys(o).forEach(function (k) {
        if (k.indexOf("cafesui.") !== 0 || /^cafesui\.(me|unlocked|device|syncstate|ui\..*|presence\..*|recipe\..*)$/.test(k)) return;   // 기기 번호는 컴퓨터마다 달라야 한다
        try { localStorage.setItem(k, o[k]); n += 1; } catch (e) {}
      });
      msg.textContent = n + "개를 불러왔습니다 · 화면을 새로 엽니다";
      setTimeout(function () { if (window.__CS_RELOAD) window.__CS_RELOAD(); else location.reload(); }, 900);
    }
    document.getElementById("bkRestore").addEventListener("click", restoreFromText);

    document.getElementById("bkOld").addEventListener("click", function () {
      var cut = new Date();
      cut.setFullYear(cut.getFullYear() - 1);
      var c = cut.toISOString().slice(0, 10);
      var gone = 0;
      keys().forEach(function (k) {
        var m = k.match(/^cafesui\.(log|att)\.(\d{4}-\d{2}-\d{2})$/);
        if (m && m[2] < c) {
          try { localStorage.removeItem(k); gone += 1; } catch (e) {}
        }
      });
      msg.textContent = gone ? gone + "일치를 정리했습니다" : "정리할 것이 없습니다";
      showSize();
    });
  })();

  // 첫 화면 — 누가 쓰는지 고르고, 본인이 정한 네 자리 숫자로 들어간다.
  //           (파일 하나짜리 미리보기라 진짜 잠금은 아니다. 옆사람이 못 열게 하는 정도.)
  (function () {
    var NAMES2 = ["정항아", "박혜빈", "이해선", "스텝 1", "사장님"].filter(function (n) { return n === "스텝 1" || !window.__CS_ON || window.__CS_ON(n); });   // 11/30 이해선님은 2027-01-01부터 빠짐 · 스텝 1(알바)은 지금부터 비밀번호 정해 둘 수 있게
    var COL2 = { "정항아": "p1", "박혜빈": "p2", "이해선": "p3", "사장님": "p4", "스텝 1": "p5" };
    var BOSS = "사장님";
    var gate = document.getElementById("gate");
    var gb = document.getElementById("gateBtns");
    if (!gate || !gb) return;
    var st1 = document.getElementById("gateStep1");
    var st2 = document.getElementById("gateStep2");
    var pin1 = document.getElementById("pin1");
    var pin2 = document.getElementById("pin2");
    var pinMsg = document.getElementById("pinMsg");
    var pinAsk = document.getElementById("pinAsk");
    var pinWho = document.getElementById("pinWho");
    var pinForgot = document.getElementById("pinForgot");
    var picked = null, mode = "enter";

    function get(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
    function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    function del(k) { try { localStorage.removeItem(k); } catch (e) {} }
    function pinKey(n) { return "cafesui.pin." + n; }
    // 그대로 적어두지 않으려고 살짝 섞는다 (진짜 암호화는 아니다)
    function mix(n, v) {
      var out = "";
      for (var i = 0; i < v.length; i++) {
        out += String.fromCharCode(v.charCodeAt(i) ^ (n.charCodeAt(i % n.length) & 15));
      }
      return btoa(unescape(encodeURIComponent(out)));
    }

    gb.innerHTML = NAMES2.map(function (n) {
      return '<button type="button" class="gatebtn ' + COL2[n] + '" data-n="' + n +
             '">' + n + "</button>";
    }).join("");

    if (!get("cafesui.me")) gate.hidden = false;

    gb.addEventListener("click", function (e) {
      var b = e.target.closest(".gatebtn");
      if (!b) return;
      picked = b.dataset.n;
      mode = get(pinKey(picked)) ? "enter" : "make";
      pinWho.textContent = picked + (picked === "사장님" ? "" : "님");
      pinAsk.textContent = mode === "make" ? "쓸 비밀번호를 정하세요"
                                           : "비밀번호를 넣으세요";
      pinMsg.textContent = mode === "make" ? "숫자 네 자리 · 다른 컴퓨터에서도 같은 번호로 들어옵니다" : "";
      pinMsg.className = "pinmsg" + (mode === "make" ? " ok" : "");
      pin1.value = ""; pin2.value = "";
      pin2.hidden = true;
      pinForgot.hidden = mode === "make";
      st1.hidden = true; st2.hidden = false;
      pin1.focus();
    });

    document.getElementById("pinBack").addEventListener("click", function () {
      st2.hidden = true; st1.hidden = false; picked = null;
    });

    function go() {
      if (!picked) return;
      var v = (pin1.value || "").trim();
      if (!/^[0-9]{4}$/.test(v)) {
        pinMsg.className = "pinmsg";
        pinMsg.textContent = "숫자 네 자리를 넣어주세요";
        return;
      }
      if (mode === "make") {
        set(pinKey(picked), mix(picked, v));
        set("cafesui.me", picked);
        try { sessionStorage.setItem("cafesui.unlocked", "1"); } catch (e) {}
        location.reload();
        return;
      }
      if (get(pinKey(picked)) !== mix(picked, v)) {
        pinMsg.className = "pinmsg";
        pinMsg.textContent = "비밀번호가 다릅니다";
        pin1.value = ""; pin1.focus();
        return;
      }
      set("cafesui.me", picked);
      try { sessionStorage.setItem("cafesui.unlocked", "1"); } catch (e) {}
      location.reload();
    }
    document.getElementById("pinOk").addEventListener("click", go);
    [pin1, pin2].forEach(function (el) {
      el.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); go(); }
      });
      el.addEventListener("input", function () {
        el.value = el.value.replace(/[^0-9]/g, "").slice(0, 4);
        if (el === pin1 && el.value.length === 4) go();
      });
    });

    // 잊었을 때 — 사장님 비밀번호로 푼다
    pinForgot.addEventListener("click", function () {
      var boss = get(pinKey(BOSS));
      if (picked === BOSS) {
        if (!window.confirm("사장님 비밀번호를 지우고 새로 정할까요?")) return;
        del(pinKey(BOSS));
        pinMsg.className = "pinmsg ok";
        pinMsg.textContent = "지웠습니다. 사장님을 다시 눌러 새 네 자리를 정하세요";
        setTimeout(function () { st2.hidden = true; st1.hidden = false; }, 900);
        return;
      }
      if (!boss) {
        del(pinKey(picked));
        pinMsg.className = "pinmsg ok";
        pinMsg.textContent = "지웠습니다. 이름을 다시 골라 새로 정하세요";
        setTimeout(function () { st2.hidden = true; st1.hidden = false; }, 900);
        return;
      }
      var v = window.prompt("사장님 비밀번호를 넣어주세요 (네 자리)");
      if (v == null) return;
      if (mix(BOSS, String(v).trim()) !== boss) {
        pinMsg.className = "pinmsg";
        pinMsg.textContent = "사장님 비밀번호가 다릅니다";
        return;
      }
      del(pinKey(picked));
      pinMsg.className = "pinmsg ok";
      pinMsg.textContent = "지웠습니다. 이름을 다시 골라 새로 정하세요";
      setTimeout(function () { st2.hidden = true; st1.hidden = false; }, 900);
    });

    // 월말 평가는 대상자 본인과 사장님만 (10/27 박혜빈님 예비 매니저 평가 — 이름 고르기는 아래 rvWho에서 사람마다 줄임)
    var me = get("cafesui.me");
    if (me) {
      var allowed = [BOSS, "정항아", "박혜빈"];
      if (allowed.indexOf(me) < 0) {
        document.querySelectorAll(".tab").forEach(function (t) {
          if (t.textContent.indexOf("월말 평가") < 0) return;
          var panel = document.getElementById(t.dataset.p);
          t.remove();
          if (panel) panel.remove();
        });
      }
    }
  })();

  // 내 화면 — 고른 이름에 맞춰 화면을 맞춘다
  (function () {
    var SCHED = window.__CS_SCHED || {};
    var NAMES = ["정항아", "박혜빈", "이해선", "스텝 1", "사장님"];
    var bar = document.getElementById("myBar");
    var me = "";
    try { me = localStorage.getItem("cafesui.me") || ""; } catch (e) {}
    if (!me || NAMES.indexOf(me) < 0 || !bar) return;

    // 오늘 내 근무
    function todayStr() {
      var d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
             "-" + String(d.getDate()).padStart(2, "0");
    }
    var WDN3 = ["일", "월", "화", "수", "목", "금", "토"];
    function label(sh) {
      return "<b>" + sh.r + "</b>" +
             (sh.s ? " " + sh.s + "–" + sh.e : " · 매장 상황 보며");
    }
    function josa(w) {
      var c = w.charCodeAt(w.length - 1);
      return (c >= 44032 && c <= 55203 && (c - 44032) % 28) ? "이에요" : "예요";
    }
    function mineOn(d) {
      var p = SCHED[d];
      if (!p) return null;
      return p.filter(function (x) { return x.w === me; })[0] || null;
    }
    function nextWork() {
      var keys = Object.keys(SCHED).sort(), t = todayStr();
      for (var k = 0; k < keys.length; k++) {
        if (keys[k] <= t) continue;
        var m = mineOn(keys[k]);
        if (m) return { d: keys[k], sh: m };
      }
      return null;
    }
    var t = todayStr();
    var today = mineOn(t);
    document.getElementById("myName").textContent = me + (me === "사장님" ? "" : "님");
    var msg;
    if (today) {
      msg = "오늘은 <b>" + today.r + "</b>" + josa(today.r) +
            (today.s ? " " + today.s + "–" + today.e : " · 매장 상황 보며");
    } else {
      var head = (new Date().getDay() === 0) ? "오늘은 정기휴무예요"
                                             : "오늘은 쉬는 날이에요";
      if (t < "2026-10-01") head = "근무표는 2026년 10월부터 시작해요";
      var nx = nextWork();
      if (nx) {
        var p = nx.d.split("-");
        var wd = WDN3[new Date(+p[0], +p[1] - 1, +p[2]).getDay()];
        head += " · 다음 근무는 " + (+p[1]) + "/" + (+p[2]) + "(" + wd + ") " +
                label(nx.sh);
      }
      msg = head;
    }
    var note0 = (window.__CS_NOTES || {})[t];
    if (note0) msg += ' · <b class="mynote">📣 오늘 ' + note0 + "</b>";
    document.getElementById("myToday").innerHTML = msg;
    bar.hidden = false;

    document.getElementById("myOff").addEventListener("click", function () {
      try { localStorage.removeItem("cafesui.me"); sessionStorage.removeItem("cafesui.unlocked"); } catch (e) {}
      location.reload();
    });

    // 오늘 할 일 이름 미리 고르기
    var wb = document.querySelector('.wbtn[data-n="' + me + '"]');
    if (wb && wb.getAttribute("aria-pressed") !== "true") wb.click();
    // 휴무 신청 이름
    document.querySelectorAll('.rname[data-n="' + me + '"]').forEach(function (b) {
      if (b.getAttribute("aria-pressed") !== "true") b.click();
    });
    // 퇴근 카드 표시
    setTimeout(function () {
      document.querySelectorAll(".atcard").forEach(function (c) {
        var w = c.querySelector(".atwho");
        c.classList.toggle("mine", !!w && w.textContent.replace(/님$/, "") === String(me).replace(/님$/, ""));
      });
      var lw = document.getElementById("lgWho");
      if (lw && !lw.value) {
        lw.value = me;
        lw.dispatchEvent(new Event("change"));
      }
    }, 150);
  })();

  // 근무표 — 어느 달이든 고칠 수 있다. 고친 것은 읽기 달력에도 바로 반영된다.
  (function () {

    var TIMES = {"정항아":{"토요일":["09:00","18:00"],"오픈":["08:30","17:30"],"마감":["10:00","19:30"],"마감(둘이서)":["09:30","19:30"]},"박혜빈":{"토요일":["09:00","18:00"],"오픈":["08:30","18:00"],"마감":["10:00","19:30"],"마감(둘이서)":["09:30","19:30"]},"이해선":{"토요일":["09:00","18:00"],"미들":["09:30","16:30"],"전일":["08:30","19:30"],"마감(둘이서)":["09:30","19:30"]},"사장님":{"토요일":["09:00","18:00"],"전일(케이크+사무실근무)":["08:30","19:30"],"오픈":["08:30","17:30"],"오픈+케이크 작업":["08:30","15:30"],"마감":["10:00","19:30"],"반죽":[null,null]},"스텝 1":{"미들":["09:30","16:30"],"토요일":["09:00","18:00"]}};
    var NAMES = ["정항아", "박혜빈", "이해선", "스텝 1", "사장님"];   // 근무표 칸이 있는 사람만 그려짐(2027년부터 이해선 → 스텝 1 · sched.js staffY)
    var NL = String.fromCharCode(10);
    var RCLS = { "오픈": "open", "오픈+케이크 작업": "open", "마감": "close", "마감(둘이서)": "close", "미들": "mid",
                 "전일": "full", "토요일": "full", "전일(케이크+사무실근무)": "own", "반죽": "own",
                 "공부": "away", "출강": "away", "서울출장": "away", "출장": "away", "사무실 근무": "away", "수업 준비": "away", "해외출장": "away", "워크샵": "away", "세미나": "away" };
    var RORDER = { "오픈": 0, "오픈+케이크 작업": 0, "반죽": 1, "미들": 2, "전일": 2, "토요일": 2, "전일(케이크+사무실근무)": 3, "마감": 4, "마감(둘이서)": 4,
                   "공부": 5, "출강": 5, "서울출장": 5, "출장": 5, "사무실 근무": 5, "수업 준비": 5, "해외출장": 5, "워크샵": 5, "세미나": 5 };

    function keyOf(ym) { return "cafesui.sched." + ym; }
    function draftOf(ym) {
      return window.__CS_DRAFT ? window.__CS_DRAFT(ym) : {};
    }
    function load(ym) {
      try { var raw = localStorage.getItem(keyOf(ym)); return raw ? (JSON.parse(raw) || {}) : {}; }
      catch (e) { return {}; }
    }
    function store(ym, o) {
      try {
        if (Object.keys(o).length) localStorage.setItem(keyOf(ym), JSON.stringify(o));
        else localStorage.removeItem(keyOf(ym));
      } catch (e) {}
    }
    function esc(v) {
      return String(v == null ? "" : v).replace(/&/g, "&amp;")
        .replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    // 고친 날은 읽기 달력을 다시 그린다
    function repaint(ym) {
      var read = document.getElementById("rc" + ym);
      if (!read) return;
      var saved = load(ym);
      var isPlanPanel = !!read.closest(".mpanel.plan");
      read.querySelectorAll(".cell:not(.closed)").forEach(function (c) {
        // 읽기 달력은 "10/1", 고치기 판은 "10-1" 로 날짜를 쓴다
        var day = saved[String(c.dataset.d).replace("/", "-")];
        if (!day) {
          // 짜는 달은 저장한 날만 보여준다 (로테이션 예상은 안 보여줌)
          if (isPlanPanel) {
            var h0 = c.querySelector(".hol"), b0 = c.querySelector(".bizt");
            c.innerHTML = '<div class="dnum">' + c.querySelector(".dnum").textContent + "</div>" + (h0 ? h0.outerHTML : "") + (b0 ? b0.outerHTML : "") +
                          '<div class="offrow"><span class="offwho" style="color:var(--rule2)">아직 안 짬</span></div>';
          }
          return;
        }
        var offs = [], rows = [];
        NAMES.forEach(function (n) {
          var r = day[n];
          if (!r) return;
          if (r === "휴무" || r === "휴가" || r === "반짝휴무") { offs.push({ n: n, r: r }); return; }
          var t = (window.__CS_TFIX || function (a, b, c, t) { return t; })(n, r, ym + "-" + String(String(c.dataset.d).split("/")[1]).padStart(2, "0"), (TIMES[n] || {})[r] || [null, null]);
          rows.push({ n: n, r: r, s: t[0], e: t[1] });
        });
        // 순서: 오픈 → 미들 → 마감 → 사장님(맨 아래) — 10/15 사장님
        rows.sort(function (x, y) {
          return ((x.n === "사장님") - (y.n === "사장님")) || ((RORDER[x.r] != null ? RORDER[x.r] : 9) - (RORDER[y.r] != null ? RORDER[y.r] : 9));
        });
        var hol = c.querySelector(".hol"), bz = c.querySelector(".bizt");
        // 워크샵 가는 날은 가게 영업을 쉰다(10/15 사장님) — 공지 「워크샵」이거나 다 같이 워크샵이면 「영업 쉼」
        var wsDay = day["공지"] === "워크샵" || (NAMES.every(function (n) { return !day[n] || day[n] === "워크샵" || /휴무|휴가/.test(day[n]); }) && NAMES.some(function (n) { return day[n] === "워크샵"; }));
        c.classList.toggle("wsday", !!wsDay);
        if (wsDay) {   // 사람별 줄 대신 한 상자로 통일(10/15 사장님 「전체 워크샵이라고 · 전체 다 통일」)
          var goers = NAMES.filter(function (n) { return day[n] === "워크샵"; }).map(function (n) { return n === "사장님" ? n : n + "님"; });
          var stay = offs.length ? '<div class="wsallo">' + offs.map(function (o) { return esc(o.r) + " " + esc(o.n === "사장님" ? o.n : o.n + "님"); }).join(" · ") + "</div>" : "";
          c.innerHTML = '<div class="dnum">' + c.querySelector(".dnum").textContent + "</div>" + (hol ? hol.outerHTML : "") +
            '<div class="wsall"><b>🏕 전체 워크샵</b><span>영업 쉼</span><small>' + esc(goers.join(" · ")) + "</small></div>" + stay;
          return;
        }
        var html = '<div class="dnum">' + c.querySelector(".dnum").textContent + "</div>" +
          (hol ? hol.outerHTML : "") + (wsDay ? '<div class="bizt wsoff">🏕 워크샵 · 영업 쉼</div>' : (bz ? bz.outerHTML : "")) +
          (day["공지"] ? '<div class="allnote">📣 ' + esc(day["공지"]) + "</div>" : "") +
          offs.map(function (o) {
            return '<div class="offrow" data-n="' + esc(o.n) + '"><span class="offmark">' + esc(o.r) + "</span>" +
              '<span class="offwho">' + esc(o.n) + "</span></div>";
          }).join("") +
          rows.map(function (r) {
            var boss = r.n === "사장님", ic = boss ? bossIc(r.r) : "";
            return '<div class="sh ' + (RCLS[r.r] || "own") + (boss ? " boss" : "") + '">' +
              '<span class="who">' + esc(r.n) + "</span>" +
              '<span class="rl">' + (ic ? ic + " " : "") + esc(r.r) + "</span>" +
              (r.s ? '<span class="tm">' + r.s + '<span class="dash">–</span>' + r.e +
                     "</span>"
                   : (RCLS[r.r] === "away" ? ''
                                           : '<span class="tm free">매장 상황 보며</span>')) + "</div>";
          }).join("");
        c.innerHTML = html;
      });
      if (window.__CS_REQMARK && window.__CS_REQMARK[ym]) window.__CS_REQMARK[ym]();
      // 영업일 수에서 워크샵 날(영업 쉼)을 뺀다(10/15 사장님 「영업일이 틀렸다 · 워크샵도 쉬는 건데」)
      var mp = read.closest(".mpanel"), bn = mp && mp.querySelector(".msub .bizn"), wn = mp && mp.querySelector(".msub .wsn");
      if (bn) {
        var wsN = read.querySelectorAll(".cell.wsday:not(.closed)").length;
        bn.textContent = (parseInt(bn.dataset.n, 10) || 0) - wsN;
        if (wn) wn.textContent = wsN ? " · 🏕 워크샵 " + wsN + "일(영업 쉼)" : "";
      }
      // 짜는 달 머리 글 — 저장된 날 수로(10/15 사장님 「이것도 바뀌고」: 다 짰는데 「아직 안 짠 달」로 나오던 것)
      var pl = read.closest(".mpanel"), pb = pl && pl.querySelector(".msub .planning");
      if (pb && pl.classList.contains("plan")) {
        var bizN = read.querySelectorAll(".cell[data-d]:not(.closed)").length, sv = 0;
        read.querySelectorAll(".cell[data-d]:not(.closed)").forEach(function (c) { if (saved[String(c.dataset.d).replace("/", "-")]) sv++; });
        pb.textContent = !sv ? "아직 안 짠 달 — 매니저가 짭니다" : sv >= bizN ? "✅ 다 짠 달 · 날짜를 누르면 오른쪽에서 고칩니다" : "짜는 중 · " + sv + " / " + bizN + "일 짬";
        pb.classList.toggle("done", sv >= bizN && sv > 0);
        // 달 단추의 「짜는 중」도 같이(10/15 사장님 「이거 안 바뀌었다 · 딱 맞게」)
        var md = document.querySelector('.mtab[data-m="cm' + ym + '"] .mdot');
        if (md) { md.textContent = sv >= bizN && sv > 0 ? "✅ 다 짬" : !sv ? "짤 달" : "짜는 중 " + sv + "/" + bizN; md.classList.toggle("done", sv >= bizN && sv > 0); }
      }
      paintBoss();
    }

    // 👑 오늘 사장님 — 오늘 근무만 (근무표 저장값 → 없으면 로테이션)
    var BOSS = { "전일(케이크+사무실근무)": ["🎂", "가게 · 케이크 + 사무실"], "반죽": ["🥣", "가게 · 반죽"], "반죽 근무": ["🥣", "가게 · 반죽"],
                 "오픈": ["☀️", "가게 · 오픈"], "오픈+케이크 작업": ["🎂", "가게 · 오픈 + 케이크 작업"], "마감": ["🌙", "가게 · 마감"], "토요일": ["🏪", "가게"],
                 "사무실 근무": ["💼", "사무실"], "수업 준비": ["📚", "수업 준비"], "공부": ["📖", "공부"],
                 "출강": ["🎤", "출강"], "서울출장": ["🚄", "서울 출장"], "출장": ["🧳", "출장"],
                 "해외출장": ["✈️", "해외 출장"], "워크샵": ["🏕", "워크샵"], "세미나": ["🎓", "세미나"], "휴무": ["🌿", "휴무"], "휴가": ["🏖", "휴가"], "반짝휴무": ["🌿", "반짝휴무"] };
    function bossIc(r) { return (BOSS[r] || [""])[0]; }
    window.__CS_BOSSIC = bossIc;
    function bossOn(d) {
      var ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), md = (d.getMonth() + 1) + "-" + d.getDate();
      var day = load(ym)[md];
      if (day) return day["사장님"] || "";
      var dr = draftOf(ym)[md]; return (dr && dr["사장님"]) || "";
    }
    // 👑 사장님 — 일지 근무 묶음에만 (그 일지 날짜의 근무표 · 사장님 요청 v0924-171)
    function paintBoss() {
      var bars = document.querySelectorAll(".csboss"); if (!bars.length) return;
      var de = document.getElementById("lgDate"), v = de && de.value, d = new Date();
      if (/^\d{4}-\d{2}-\d{2}$/.test(v || "")) { var pp = v.split("-"); d = new Date(+pp[0], +pp[1] - 1, +pp[2]); }
      var n0 = new Date(), isToday = d.getFullYear() === n0.getFullYear() && d.getMonth() === n0.getMonth() && d.getDate() === n0.getDate();
      var r = d.getDay() === 0 ? null : bossOn(d), tb = r && BOSS[r], away = r && RCLS[r] === "away";
      var lab = isToday ? "👑 오늘 사장님" : "👑 이날 사장님";
      var html = r === null ? '<div class="bbtoday"><span class="bbk">👑 일요일 정기휴무</span></div>'
        : '<div class="bbtoday' + (away ? " away" : "") + '"><span class="bbk">' + lab + "</span><b>" + (r ? (tb ? tb[0] + " " : "") + esc(r) : "근무 없음") + "</b>" +
          (tb && tb[1] !== r && tb[1].replace(" ", "") !== r.replace(" ", "") ? '<span class="bbw">' + esc(tb[1]) + "</span>" : "") +
          (away && isToday ? '<span class="bbh">급한 일은 📞 전화 · 💬 텔레그램</span>' : "") + "</div>";
      Array.prototype.forEach.call(bars, function (el) { el.innerHTML = html; });
    }
    window.__CS_PAINTBOSS = paintBoss;
    document.addEventListener("change", function (e) { if (e.target && e.target.id === "lgDate") paintBoss(); });
    setTimeout(paintBoss, 0);
    window.addEventListener("cs:remote", function (e) { var ks = (e.detail && e.detail.keys) || []; if (ks.some(function (k) { return k.indexOf("cafesui.sched.") === 0; })) paintBoss(); });

    function check(panel, wrap) {
      var chk = wrap.querySelector(".pcheck");
      if (!chk) return;
      var cells = Array.prototype.slice.call(wrap.querySelectorAll(".pcell:not(.closed)"));
      var noOpen = 0, noClose = 0, dup = 0, blank = 0, count = {};
      NAMES.forEach(function (n) { count[n] = { work: 0, off: 0 }; });
      cells.forEach(function (cell) {
        var roles = {}, filled = 0, warn = [];
        cell.querySelectorAll(".pslot").forEach(function (el) {
          var v = el.value;
          if (!v) return;
          filled += 1;
          if (v === "휴무" || v === "휴가" || v === "반짝휴무") { count[el.dataset.n].off += 1; return; }
          count[el.dataset.n].work += 1;
          roles[v] = (roles[v] || 0) + 1;
        });
        var w = cell.querySelector(".pwarn");
        if (!filled) { blank += 1; if (w) w.textContent = ""; return; }
        // 토요일 근무(09:00–18:00)는 문 여는 사람 · 닫는 사람을 같이 맡는다 — 토요일에 「오픈 · 마감 없음」이 잘못 뜨던 것 고침(10/15)
        var hasOpen = roles["오픈"] || roles["오픈+케이크 작업"] || roles["전일"] || roles["전일(케이크+사무실근무)"] || roles["토요일"];
        var hasClose = roles["마감"] || roles["마감(둘이서)"] || roles["전일"] || roles["전일(케이크+사무실근무)"] || roles["토요일"];
        if (roles["워크샵"] && !hasOpen && !hasClose) { if (w) w.textContent = "워크샵"; return; }   // 다 같이 워크샵 가는 날은 오픈 · 마감 경고 안 함
        if (!hasOpen) { noOpen += 1; warn.push("오픈 없음"); }
        if (!hasClose) { noClose += 1; warn.push("마감 없음"); }
        ["오픈", "마감", "미들"].forEach(function (r) {
          if (roles[r] > 1) { dup += 1; warn.push(r + " 두 명"); }
        });
        if (w) w.textContent = warn.join(" · ");
      });
      var chips = "";
      if (blank) chips += '<span class="pchip">아직 안 채운 날 ' + blank + '일</span>';
      if (noOpen) chips += '<span class="pchip bad">오픈이 빈 날 ' + noOpen + '일</span>';
      if (noClose) chips += '<span class="pchip bad">마감이 빈 날 ' + noClose + '일</span>';
      if (dup) chips += '<span class="pchip bad">같은 자리에 두 명 ' + dup + '곳</span>';
      if (!blank && !noOpen && !noClose && !dup) {
        chips += '<span class="pchip ok">빠진 곳 없습니다</span>';
      }
      chk.innerHTML = chips;
    }

    // 달 하나를 붙인다
    function bind(ym, wrap, panel) {
      var slots = Array.prototype.slice.call(wrap.querySelectorAll(".pslot"));
      var notes = Array.prototype.slice.call(wrap.querySelectorAll(".pnote"));
      if (!slots.length) return;
      var msg = wrap.querySelector(".pmsg");

      function paint(el) {
        el.classList.toggle("off", el.value === "휴무" || el.value === "휴가" || el.value === "반짝휴무");
        el.classList.toggle("set", !!el.value && el.value !== "휴무");
      }
      // 일지처럼 「이 화면에서 바꾼 칸만」 저장한다 — 다른 컴퓨터가 고친 칸을 옛 화면 값으로 덮지 않게 (10/9 사고)
      var touched = {}, all = false;   // all: 로테이션 채우기 · 아직 저장된 적 없는 달 → 화면 전체가 내 것
      var lastSave = { t: 0, vals: {} };   // 방금 저장한 칸 — 컴퓨터를 막 켜서 서버 값이 늦게 들어와 밀리면 다시 얹는다
      function kOf(el) { return el.dataset.d + "|" + (el.classList.contains("pnote") ? "공지" : el.dataset.n); }
      function save() {
        var cur = load(ym), fresh = !Object.keys(cur).length, vals = {};
        slots.concat(notes).forEach(function (el) {
          var k = kOf(el); if (!(all || fresh || touched[k])) return;
          var d = el.dataset.d, n = el.classList.contains("pnote") ? "공지" : el.dataset.n;
          vals[k] = el.value;
          if (el.value) (cur[d] || (cur[d] = {}))[n] = el.value;
          else if (cur[d]) { delete cur[d][n]; if (!Object.keys(cur[d]).length) delete cur[d]; }
        });
        store(ym, cur);
        if (window.__CS_SCHED_REFRESH) window.__CS_SCHED_REFRESH(ym);
        lastSave = { t: Date.now(), vals: vals };
        touched = {}; all = false;
        repaint(ym);
      }
      function apply(data) {
        slots.forEach(function (el) {
          var d = data[el.dataset.d];
          el.value = (d && d[el.dataset.n]) || "";
          paint(el);
        });
        notes.forEach(function (el) {
          var d = data[el.dataset.d];
          el.value = (d && d["공지"]) || "";
          el.classList.toggle("set", !!el.value);
        });
        check(panel, wrap);
      }

      var saved = load(ym);
      // 짜는 달이 아니면 로테이션을 밑그림으로 깔아둔다
      apply(Object.keys(saved).length ? saved
            : (wrap.classList.contains("planmode") ? {} : draftOf(ym)));
      // 다른 컴퓨터에서 이 달을 고치면 — 내가 안 건드린 칸은 바로 새 값으로 바꿔 끼운다 (건드린 칸은 그대로)
      window.addEventListener("cs:remote", function (e) {
        var ks = (e.detail && e.detail.keys) || []; if (ks.indexOf(keyOf(ym)) < 0) return;
        var fr = load(ym);
        if (Date.now() - lastSave.t < 20000) {
          var lost = false;
          Object.keys(lastSave.vals).forEach(function (k) {
            var p = k.split("|"), v = lastSave.vals[k], dd = fr[p[0]];
            if (((dd && dd[p[1]]) || "") === v) return;
            lost = true;
            if (v) (fr[p[0]] || (fr[p[0]] = {}))[p[1]] = v; else if (dd) { delete dd[p[1]]; if (!Object.keys(dd).length) delete fr[p[0]]; }
          });
          if (lost) store(ym, fr);
        }
        if (!Object.keys(fr).length) { repaint(ym); return; }
        if (!all) slots.concat(notes).forEach(function (el) {
          if (touched[kOf(el)]) return;
          var dd = fr[el.dataset.d], n = el.classList.contains("pnote") ? "공지" : el.dataset.n;
          el.value = (dd && dd[n]) || "";
          if (el.classList.contains("pnote")) el.classList.toggle("set", !!el.value); else paint(el);
        });
        check(panel, wrap); repaint(ym);
      });

      // 한 칸씩 저장하지 않는다 — 다 채운 뒤 "저장"을 눌러야 달력에 들어간다
      var dirty = false;
      var saveBtn = wrap.querySelector(".psave");
      function showDirty() {
        if (saveBtn) { saveBtn.classList.toggle("dirty", dirty); saveBtn.textContent = dirty ? "저장 (아직 저장 안 됨)" : "저장"; }
        if (msg) msg.textContent = dirty ? "다 채운 뒤 저장을 누르세요 · 아직 달력에 안 들어갔습니다" : msg.textContent;
      }
      window.__CS_SCHED_DIRTY = window.__CS_SCHED_DIRTY || {};
      function mark(v) { dirty = v; window.__CS_SCHED_DIRTY[ym] = v; showDirty(); }
      function commit() {
        save(); mark(false);
        if (msg) msg.textContent = "저장했습니다 · 달력에 반영됐습니다";
        if (wrap.__csClose) wrap.__csClose();
      }
      wrap.__csCommit = commit;
      wrap.__csCheck = function () { check(panel, wrap); };
      (window.__CS_SAVERS = window.__CS_SAVERS || []).push(function () { if (dirty) commit(); });
      slots.forEach(function (el) {
        el.addEventListener("change", function () {
          touched[kOf(el)] = 1; paint(el); mark(true); check(panel, wrap);
        });
      });
      notes.forEach(function (el) {
        el.addEventListener("change", function () {
          touched[kOf(el)] = 1; el.classList.toggle("set", !!el.value); mark(true);
        });
      });
      if (saveBtn) saveBtn.addEventListener("click", commit);
      // 로테이션대로 채우기 — 다시 누를 때마다 다른 안(1~5안)으로 바뀐다
      var variant = -1;
      var fill = wrap.querySelector(".pfill");
      if (fill) fill.addEventListener("click", function () {
        var hasSaved = Object.keys(load(ym)).length;
        if (!confirm("로테이션 " + ((variant + 1) % 5 + 1) + "안으로 이 달 전체를 채울까요?" + (hasSaved ? "\n\n⚠ 이미 정해 둔 근무도 로테이션대로 바뀝니다 (📣 공지는 그대로)" : "") + "\n\n채운 뒤 날짜를 눌러 오른쪽 칸에서 하나씩 고치면 됩니다")) return;
        variant = (variant + 1) % 5;
        var keep = {}; notes.forEach(function (el) { if (el.value) keep[el.dataset.d] = el.value; });
        var dr = window.__CS_DRAFT ? window.__CS_DRAFT(ym, variant) : {};
        Object.keys(keep).forEach(function (d) { (dr[d] || (dr[d] = {}))["공지"] = keep[d]; });
        apply(dr); all = true; save(); mark(false);
        fill.textContent = "로테이션 " + (variant + 1) + "안 · 다시 누르면 다른 안";
        if (msg) msg.textContent = "로테이션 " + (variant + 1) + "안으로 채우고 저장했습니다 · 휴무 신청 보고 날짜를 눌러 오른쪽에서 고치세요";
        if (window.__CS_DAYPANEL && window.__CS_DAYPANEL[ym]) window.__CS_DAYPANEL[ym]();
      });
      var clear = wrap.querySelector(".pclear");
      if (clear) clear.addEventListener("click", function () {
        if (!confirm("이 달 근무표를 전부 지울까요?\n\n저장된 근무가 모두 지워지고 되돌릴 수 없습니다")) return;
        store(ym, {});
        apply(wrap.classList.contains("planmode") ? {} : draftOf(ym));
        location.reload();
      });
      var copy = wrap.querySelector(".pcopy");
      if (copy) copy.addEventListener("click", function () {
        var lines = ["[카페스이 근무표] " + String(ym).replace("-", "년 ") + "월"];
        wrap.querySelectorAll(".pcell:not(.closed)").forEach(function (cell) {
          var day = cell.querySelector(".dnum").textContent;
          var wd = cell.dataset.wd || "";
          var parts = [];
          cell.querySelectorAll(".pslot").forEach(function (el) {
            if (el.value) parts.push(el.dataset.n + " " + el.value);
          });
          var nt = cell.querySelector(".pnote");
          if (nt && nt.value) parts.push("📣 " + nt.value);
          if (parts.length) lines.push(day + "일(" + wd + ") " + parts.join(" · "));
        });
        if (lines.length === 1) { if (msg) msg.textContent = "아직 짠 내용이 없습니다"; return; }
        var text = lines.join(NL);
        var done = function () { if (msg) msg.textContent = "복사됐습니다"; };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, fb);
        } else { fb(); }
        function fb() {
          var ta = document.createElement("textarea");
          ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.select();
          try { document.execCommand("copy"); done(); }
          catch (e) { if (msg) msg.textContent = "복사가 안 됩니다"; }
          ta.remove();
        }
      });
    }

    // 📋 그날 근무 조정 — 달력 오른쪽 칸(10/15 · 사장님 「오른쪽에 직원들 근무 조정할 수 있게」 · 사진처럼)
    //   날짜를 누르면 그날 직원별 근무를 고르고 「이날 저장」. 그날 처음 저장이면 그날 전체, 아니면 바꾼 사람만 —
    //   다른 컴퓨터가 고친 칸을 덮지 않게(근무표 「바꾼 칸만」 저장 규칙 그대로). 고칠 수 있는 근무 종류는 「근무표 수정하기」 칸과 같다.
    var WDN0 = ["일", "월", "화", "수", "목", "금", "토"], WCOL0 = { "정항아": "p1", "박혜빈": "p2", "이해선": "p3", "사장님": "p4", "스텝 1": "p5" };
    function dayPanel(ym, panel) {
      var read = document.getElementById("rc" + ym), ew = document.getElementById("ew" + ym);
      if (!read || !ew || read.parentNode.classList.contains("calrow")) return;
      var row = document.createElement("div"); row.className = "calrow";
      read.parentNode.insertBefore(row, read); row.appendChild(read);
      row.parentNode.insertBefore(ew, row);   // 도구 줄은 달력 위에
      var ap = document.createElement("aside"); ap.className = "dpanel"; ap.setAttribute("aria-live", "polite"); row.appendChild(ap);
      var Y = +ym.slice(0, 4), M = +ym.slice(5, 7), sel = null, base = {};
      function slotOf(md, n) { return ew.querySelector((n === "공지" ? '.pnote[data-d="' + md + '"]' : '.pslot[data-d="' + md + '"][data-n="' + n + '"]')); }
      function tm(n, r) { var x = (window.__CS_TFIX || function (a, b, c, t) { return t; })(n, r, sel ? ym + "-" + String(sel.split("-")[1]).padStart(2, "0") : "", (TIMES[n] || {})[r]); return x && x[0] ? x[0] + "–" + x[1] : r && RCLS[r] === "away" ? "" : r && !/휴/.test(r) ? "매장 상황 보며" : ""; }
      function hint() {
        ap.innerHTML = '<div class="dph"><b>그날 근무 조정</b><small>달력에서 날짜를 누르면 여기서 그날만 바꿀 수 있어요</small></div>' +
          '<p class="dphint">· 휴무 · 오픈 · 마감 · 출장 등을 고르고 <b>「이날 저장」</b><br>· 한 달을 한꺼번에 짤 때는 위 「✎ 근무표 수정하기」</p>';
        ap.classList.remove("open");
      }
      function show(md) {
        var d = +md.split("-")[1], dt = new Date(Y, M - 1, d), saved = load(ym)[md];
        // 아직 저장 안 한 날은 달력에 보이는 로테이션 근무를 바탕으로(짜는 달은 빈 칸) — 저장할 때 그날 전체가 들어간다
        var src = saved || (panel.classList.contains("plan") ? {} : (draftOf(ym)[md] || {}));
        sel = md; base = {};
        read.querySelectorAll(".cell.dsel").forEach(function (c) { c.classList.remove("dsel"); });
        var cell = read.querySelector('.cell[data-d="' + M + "/" + d + '"]'); if (cell) cell.classList.add("dsel");
        var h = '<div class="dph"><button type="button" class="dpnav" data-dir="-1" aria-label="앞 날">◀</button><b>' + M + "월 " + d + "일 " + WDN0[dt.getDay()] + '</b><button type="button" class="dpnav" data-dir="1" aria-label="다음 날">▶</button><button type="button" class="dpx" aria-label="닫기">✕</button>' +
          '<small>' + (saved ? "저장된 근무표" : (panel.classList.contains("plan") ? "아직 안 짠 날" : "로테이션대로 · 아직 고친 적 없음")) + ' · 고르고 「이날 저장」</small></div>';
        NAMES.concat(["공지"]).forEach(function (n) {
          var s = slotOf(md, n); if (!s) return;
          var v = src[n] || ""; base[n] = v;
          h += '<div class="dpr' + (n === "공지" ? " note" : "") + '" data-n="' + n + '"><span class="dpn ' + (WCOL0[n] || "") + '"><i></i>' + (n === "공지" ? "📣 그날 공지" : n === "사장님" ? "사장님" : n + "님") + "</span>" +
            '<select class="dps" aria-label="' + n + ' 근무">' + s.innerHTML + "</select>" +
            (n === "공지" ? "" : '<span class="dpt">' + esc(tm(n, v)) + "</span>") + "</div>";
        });
        h += '<div class="dpwarn" hidden></div><div class="dpb"><button type="button" class="dpsave">이날 저장</button><button type="button" class="dpreset">되돌리기</button></div><p class="dpmsg"></p>';
        ap.innerHTML = h; ap.classList.add("open");
        ap.querySelectorAll(".dpr").forEach(function (r) { var s = r.querySelector(".dps"); s.value = base[r.dataset.n]; paintR(r); });
      }
      // 영업하는 날(정기휴무 칸 빼고)만 앞뒤로 넘긴다
      function openDays() { return Array.prototype.map.call(read.querySelectorAll(".cell[data-d]:not(.closed)"), function (c) { return c.dataset.d.replace("/", "-"); }); }
      function stepDay(md, dir) { var L = openDays(), i = L.indexOf(md); if (i < 0) return L[0]; return L[i + dir] || null; }
      function firstDay() {
        var now = new Date(), L = openDays(), td = M + "-" + now.getDate();
        if (now.getFullYear() === Y && now.getMonth() + 1 === M && L.indexOf(td) >= 0) return td;
        return L[0];
      }
      function paintR(r) {
        var s = r.querySelector(".dps"), n = r.dataset.n, v = s.value, t = r.querySelector(".dpt");
        r.classList.toggle("off", /휴무|휴가/.test(v)); r.classList.toggle("chg", v !== base[n]);
        if (t) t.textContent = tm(n, v);
        dayWarn();
      }
      // 그날 점검 — 저장 전에 빈 자리 · 겹침을 바로 보여 준다(저장은 막지 않음)
      function dayWarn() {
        var w = ap.querySelector(".dpwarn"); if (!w) return;
        var roles = {}, any = 0;
        ap.querySelectorAll(".dpr:not(.note)").forEach(function (r) { var v = r.querySelector(".dps").value; if (!v || /휴무|휴가/.test(v) || RCLS[v] === "away") return; any++; roles[v] = (roles[v] || 0) + 1; });
        var op = roles["오픈"] || roles["오픈+케이크 작업"] || roles["전일"] || roles["전일(케이크+사무실근무)"] || roles["토요일"];
        var cl = roles["마감"] || roles["마감(둘이서)"] || roles["전일"] || roles["전일(케이크+사무실근무)"] || roles["토요일"];
        var msg = [];
        if (roles["워크샵"] && !op && !cl) msg = [];
        else if (any) { if (!op) msg.push("오픈할 사람이 없어요"); if (!cl) msg.push("마감할 사람이 없어요"); }
        ["오픈", "마감", "미들"].forEach(function (k) { if (roles[k] > 1) msg.push(k + "이 두 명이에요"); });
        var dd = sel ? new Date(Y, M - 1, +sel.split("-")[1]).getDay() : -1;
        if (dd === 6 && (roles["오픈"] || roles["마감"] || roles["마감(둘이서)"] || roles["미들"]) && !roles["토요일"]) msg.push("토요일인데 평일 근무(오픈 · 마감 · 미들)로 되어 있어요");
        w.innerHTML = msg.length ? "⚠ " + msg.map(esc).join("<br>⚠ ") : "";
        w.hidden = !msg.length;
      }
      ap.addEventListener("change", function (e) { var r = e.target.closest(".dpr"); if (r) paintR(r); });
      var dpf = function () { if (sel) show(sel); }; dpf.open = function () { var d = sel || firstDay(); if (d) show(d); };
      (window.__CS_DAYPANEL = window.__CS_DAYPANEL || {})[ym] = dpf;
      ap.addEventListener("click", function (e) {
        var nv = e.target.closest(".dpnav");
        if (nv && sel) { var nd = stepDay(sel, +nv.dataset.dir); if (nd) show(nd); return; }
        if (e.target.closest(".dpx")) { sel = null; read.querySelectorAll(".cell.dsel").forEach(function (c) { c.classList.remove("dsel"); }); if (window.innerWidth >= 1100) show(firstDay()); else hint(); return; }
        if (e.target.closest(".dpreset")) { if (sel) show(sel); return; }
        if (!e.target.closest(".dpsave") || !sel) return;
        var cur = load(ym), fresh = !cur[sel], md = sel, n0 = 0;
        ap.querySelectorAll(".dpr").forEach(function (r) {
          var n = r.dataset.n, v = r.querySelector(".dps").value;
          if (!fresh && v === base[n]) return;
          n0++;
          if (v) (cur[md] || (cur[md] = {}))[n] = v;
          else if (cur[md]) { delete cur[md][n]; if (!Object.keys(cur[md]).length) delete cur[md]; }
          var s = slotOf(md, n); if (s) { s.value = v; if (n === "공지") s.classList.toggle("set", !!v); else { s.classList.toggle("off", /휴무|휴가/.test(v)); s.classList.toggle("set", !!v && v !== "휴무"); } }
        });
        if (!n0) { ap.querySelector(".dpmsg").textContent = "바꾼 게 없어요"; return; }
        store(ym, cur); if (window.__CS_SCHED_REFRESH) window.__CS_SCHED_REFRESH(ym); repaint(ym); show(md); if (ew.__csCheck) ew.__csCheck();
        if (window.__CS_TOAST) window.__CS_TOAST("✅ " + M + "/" + md.split("-")[1] + " 근무를 저장했어요");
        ap.querySelector(".dpmsg").textContent = "저장했습니다 · 달력에 반영됐습니다";
      });
      read.addEventListener("click", function (e) {
        var c = e.target.closest(".cell"); if (!c || c.classList.contains("closed")) return;
        var picking = c.classList.contains("pickable");   // 휴무 신청 고르는 중이면 신청은 그쪽이 받고, 오른쪽 칸도 그 날짜로(컴퓨터)
        if (picking && window.innerWidth < 1100) return;
        var p = String(c.dataset.d || "").split("/"); if (p.length < 2) return;
        show(p[0] + "-" + p[1]);
        if (window.innerWidth < 1100) ap.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
      window.addEventListener("cs:remote", function (e) { var ks = (e.detail && e.detail.keys) || []; if (ks.indexOf(keyOf(ym)) >= 0 && sel && !ap.contains(document.activeElement)) show(sel); });
      var now = new Date();
      if (window.innerWidth >= 1100 && firstDay()) show(firstDay()); else hint();
      // 다른 달 단추로 이 달을 열 때도 비어 있지 않게
      panel.addEventListener("cs:shown", function () { if (!sel && window.innerWidth >= 1100 && firstDay()) show(firstDay()); });
    }
    function bindSched(root) {
      root.querySelectorAll(".mpanel").forEach(function (panel) {
        var ym = panel.dataset.plan;
        var wrap = document.getElementById("ew" + ym);
        if (wrap) bind(ym, wrap, panel);
        repaint(ym);
        if (wrap) dayPanel(ym, panel);
      });
      root.querySelectorAll(".editbtn").forEach(function (b) {
        var ym = b.dataset.k;
        var wrap = document.getElementById("ew" + ym);
        var read = document.getElementById("rc" + ym);
        var isPlan = !!b.closest(".mpanel.plan");
        // 10/15 사장님 「이렇게(한 달 칸) 말고 오른쪽에서」 — 한 달 칸은 안 보이고 위에 도구 줄(로테이션 채우기 · 복사 · 점검)만 · 달력과 오른쪽 칸은 그대로
        function setOpen(on) {
          wrap.hidden = !on;
          b.setAttribute("aria-pressed", String(on));
          b.textContent = on ? "✓ 수정 끝" : "✏ 근무표 수정하기";
          if (on && wrap.__csCheck) wrap.__csCheck();
          // 수정하기를 누르면 오른쪽 칸도 바로 열어 둔다(컴퓨터) — 「날짜 누르면 오른쪽에서」
          if (on && window.__CS_DAYPANEL && window.__CS_DAYPANEL[ym] && window.__CS_DAYPANEL[ym].open) window.__CS_DAYPANEL[ym].open();
        }
        // 10/15 사장님 「근무표 수정하기로 해야 하는 거 아님? 저게 왜 있는지 모르겠음」 — 이름은 수정하기 · 열면 무엇을 하는 곳인지 한 줄
        b.textContent = "✏ 근무표 수정하기";
        if (wrap && !wrap.querySelector(".phelp")) {
          var hp = document.createElement("p"); hp.className = "phelp";
          hp.innerHTML = "<b>하루씩 고치기</b> = 달력에서 날짜를 누르면 오른쪽 칸에서 사람마다 근무를 바꾸고 저장 · <b>한 번에</b> = 「로테이션대로 채우기」(빈 달을 순서대로 채움) · 「근무표 복사」(단톡방에 붙여 넣기) · 아래 점검 딱지(오픈 · 마감 빠진 날)";
          wrap.insertBefore(hp, wrap.firstChild);
        }
        wrap.__csClose = function () { setOpen(false); };
        b.addEventListener("click", function () {
          var on = wrap.hidden;
          if (!on && wrap.__csCommit && (window.__CS_SCHED_DIRTY || {})[ym]) wrap.__csCommit();
          setOpen(on);
        });
        // 짜는 달인데 아직 아무것도 저장 안 했으면 바로 편집 화면으로
        if (isPlan && !Object.keys(load(ym)).length) setOpen(true);
      });
    }
    window.__CS_BINDSCHED = bindSched;
  })();

  // 📣 근무표 맨 위 공지 — 지금 받는 달 · 마감일은 날짜에 맞춰 저절로 바뀜(10/15 사장님 「담달 스케줄 신청은 전달 10일까지」)
  (function () {
    var el = document.getElementById("schDue"); if (!el) return;
    function paint() {
      var d = new Date(), add = d.getDate() <= 10 ? 1 : 2;
      var t = new Date(d.getFullYear(), d.getMonth() + add, 1), dl = new Date(t.getFullYear(), t.getMonth() - 1, 10);
      el.textContent = "👉 지금 받는 신청: " + (t.getMonth() + 1) + "월 스케줄 — " + (dl.getMonth() + 1) + "/" + dl.getDate() + "까지" + (add === 1 && d.getDate() >= 8 ? " · 마감 " + (10 - d.getDate() ? (10 - d.getDate()) + "일 전" : "오늘") : "");
    }
    paint(); document.addEventListener("visibilitychange", function () { if (!document.hidden) paint(); });
  })();

  // 📨 근무표 텔레그램 공유 — 보이는 달력(#rc<달>) 그대로 한 장 그림으로(10/15 사장님 「캘린더 전체가 캡처되어 올라가게」)
  //   칸 글은 화면에서 읽고, 사람 줄 색은 화면 띠 색(border-left) 그대로 · 아래에 휴무 신청 목록
  // 10/15 사장님 「근무표 그대로 올라가게」 — 화면에 보이는 달을 그대로 찍는다(html2canvas · js/vendor 에 둠 · 처음 쓸 때만 불러옴)
  //   찍을 땐 넓은 화면(1600px) 모양으로 · 오른쪽 칸 · 도구 줄 · 단추는 빼고 · 맨 위에 「N월 근무표」 제목. 못 찍으면 아래 그림 그리기(drawImg)로
  function loadH2C() {
    if (window.html2canvas) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = "js/vendor/html2canvas.min.js";
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error("그림 도구를 못 불러왔어요")); };
      document.head.appendChild(s);
    });
  }
  window.__CS_SCHED_IMG = function (ym) {
    var mp = document.getElementById("rc" + ym), panel = mp && mp.closest(".mpanel");
    if (!panel || !panel.offsetParent) return drawImg(ym);
    var p = ym.split("-"), title = "🗓 " + p[0] + "년 " + (+p[1]) + "월 근무표";
    return loadH2C().then(function () {
      return window.html2canvas(panel, {
        scale: 1.5, backgroundColor: "#FFFCF6", windowWidth: 1600, useCORS: true, logging: false,
        onclone: function (doc) {
          var m = doc.getElementById(panel.id); if (!m) return;
          var st = doc.createElement("style");
          st.textContent = "*{content-visibility:visible!important;animation:none!important;transition:none!important}" +
            "#" + panel.id + "{width:1560px!important;max-width:none!important;padding:22px 26px 18px!important;margin:0!important;background:#FFFCF6!important;display:block!important}" +
            "#" + panel.id + " .calrow{display:block!important}#" + panel.id + " .cal{width:100%!important}";
          doc.head.appendChild(st);
          Array.prototype.forEach.call(m.querySelectorAll(".dpanel,.editwrap,.reqbar,.editbtn,.schtg,.dpclose"), function (e) { e.remove(); });
          var pl = m.querySelector(".msub .planning"); if (pl) pl.textContent = pl.textContent.replace(/ · 날짜를 누르면 오른쪽에서 고칩니다/, "");
          var h = doc.createElement("div"); h.textContent = title;
          h.style.cssText = "font:900 34px 'Noto Sans KR',sans-serif;color:#4A3B2C;margin:0 0 8px";
          m.insertBefore(h, m.firstChild);
          var f = doc.createElement("div"); f.textContent = "카페스이 · 근무표 " + new Date().toLocaleString("ko-KR", { hour12: false });
          f.style.cssText = "font:600 15px sans-serif;color:#736350;text-align:right;margin-top:10px";
          m.appendChild(f);
        }
      });
    }).then(function (cv) {
      return new Promise(function (res, rej) {
        cv.toBlob(function (blob) { if (!blob) { rej(new Error("그림을 못 만들었습니다")); return; } drawImg(ym, true).then(function (o) { res({ blob: blob, name: o.name, cap: o.cap }); }, function () { res({ blob: blob, name: "근무표_" + ym + ".png", cap: title }); }); }, "image/png");
      });
    }).catch(function () { return drawImg(ym); });
  };
  var drawImg = function (ym, capOnly) {
    return new Promise(function (res, rej) {
      var rc = document.getElementById("rc" + ym); if (!rc) { rej(new Error("근무표가 없습니다")); return; }
      var FONT = "'Apple SD Gothic Neo','Noto Sans KR','Malgun Gothic',sans-serif";
      var kids = Array.prototype.filter.call(rc.children, function (e) { return !e.classList.contains("wd"); });
      var weeks = []; for (var i = 0; i < kids.length; i += 7) weeks.push(kids.slice(i, i + 7));
      var vis = function (e) { return e && !e.hidden && e.offsetParent !== null; };
      var tx = function (e) { return (e.textContent || "").replace(/\s+/g, " ").trim(); };
      function linesOf(c) {
        if (!c || !c.classList.contains("cell")) return null;
        var o = { d: tx(c.querySelector(".dnum")), sun: c.classList.contains("sun"), sat: c.classList.contains("sat"), L: [] };
        if (c.classList.contains("closed")) { o.closed = true; o.L.push({ t: "정기휴무", c: "#8C7B6B" }); return o; }
        Array.prototype.forEach.call(c.children, function (e) {
          var k = e.classList;
          if (k.contains("dnum") || k.contains("bizt") || !vis(e)) return;
          if (k.contains("pickmark")) o.L.push({ t: tx(e), c: "#B3261E", b: 1, bg: "#FCE6E1" });
          else if (k.contains("hol")) o.L.push({ t: tx(e), c: "#B3261E" });
          else if (k.contains("wsall")) { o.ws = true; o.L.push({ t: "🏕 전체 워크샵", c: "#fff", b: 1, bg: "#4A3B2C" }, { t: "영업 쉼", c: "#fff", b: 1, bg: "#B3261E" }); var g = e.querySelector("small"); if (g) { var gs = tx(g).split(" · "); for (var q = 0; q < gs.length; q += 2) o.L.push({ t: gs.slice(q, q + 2).join(" · "), c: "#5C4F43" }); } }
          else if (k.contains("wsallo")) o.L.push({ t: tx(e), c: "#8C7B6B" });
          else if (k.contains("allnote")) o.L.push({ t: tx(e), c: "#8A4A00", b: 1 });
          else if (k.contains("offrow")) o.L.push({ t: "휴무 " + tx(e.querySelector(".offwho") || e), c: "#9A4D35", b: 1 });
          else if (k.contains("sh")) {
            var col = getComputedStyle(e).borderLeftColor || "#8F5A22";
            var who = tx(e.querySelector(".who") || e), rl = tx(e.querySelector(".rl") || { textContent: "" }), tm = e.querySelector(".tm");
            o.L.push({ t: who + " " + rl, c: "#2A2522", b: 1, bar: col });
            if (tm && vis(tm) && /\d/.test(tx(tm))) o.L.push({ t: tx(tm), c: "#5C4F43", bar: col, sm: 1 });
          }
        });
        return o;
      }
      var W = 1800, PAD = 36, LH = 30, HEADH = 44, CW = [0.62, 1, 1, 1, 1, 1, 1], SUMW = CW.reduce(function (a, b) { return a + b; }, 0);
      var colX = [], x0 = PAD, unit = (W - PAD * 2) / SUMW;
      CW.forEach(function (w) { colX.push([x0, w * unit]); x0 += w * unit; });
      var grid = weeks.map(function (wk) { return wk.map(linesOf); });
      var rowH = grid.map(function (wk) { return 40 + Math.max(1, Math.max.apply(null, wk.map(function (o) { return o ? o.L.length : 0; }))) * LH + 10; });
      var mp = rc.closest(".mpanel"), sub = mp && mp.querySelector(".msub");
      var subT = sub ? Array.prototype.filter.call(sub.childNodes, function (n) { return !(n.tagName === "BUTTON"); }).map(function (n) { return n.textContent; }).join("").replace(/\s+/g, " ").replace(/날짜를 누르면 오른쪽에서 고칩니다/, "").replace(/[ ·]+$/, "").trim() : "";
      var rq = document.getElementById("rqt" + ym), rqL = rq && !rq.hidden ? Array.prototype.map.call(rq.querySelectorAll("li"), tx) : [];
      if (capOnly) { var p0 = ym.split("-"); res({ name: "근무표_" + ym + ".png", cap: "🗓 " + p0[0] + "년 " + (+p0[1]) + "월 근무표" + (subT ? "\n" + subT : "") + (rqL.length ? "\n🙋 휴무 신청 — " + rqL.join(" / ") : "") }); return; }
      var TOP = PAD + 60 + 40 + 16, H = TOP + HEADH + rowH.reduce(function (a, b) { return a + b; }, 0) + (rqL.length ? 30 + 40 + Math.ceil(rqL.length / 3) * 34 : 0) + PAD + 30;
      var cv = document.createElement("canvas"), S = 1.5; cv.width = W * S; cv.height = H * S;
      var cx = cv.getContext("2d"); cx.scale(S, S);
      cx.fillStyle = "#FFFCF6"; cx.fillRect(0, 0, W, H);
      var p = ym.split("-");
      cx.fillStyle = "#4A3B2C"; cx.font = "900 44px " + FONT; cx.fillText("🗓 " + p[0] + "년 " + (+p[1]) + "월 근무표", PAD, PAD + 44);
      cx.fillStyle = "#5C4F43"; cx.font = "600 24px " + FONT; cx.fillText(subT.replace(/^\d{4}년 \d{1,2}월 · /, ""), PAD, PAD + 90);
      var y = TOP;
      ["일", "월", "화", "수", "목", "금", "토"].forEach(function (d, k) {
        cx.fillStyle = "#F2E9DA"; cx.fillRect(colX[k][0], y, colX[k][1], HEADH);
        cx.fillStyle = k === 0 ? "#B3261E" : k === 6 ? "#1B5FC1" : "#4A3B2C"; cx.font = "800 24px " + FONT; cx.textAlign = "center";
        cx.fillText(d, colX[k][0] + colX[k][1] / 2, y + 31); cx.textAlign = "left";
      });
      y += HEADH;
      function fit(t, max, font) { cx.font = font; if (cx.measureText(t).width <= max) return t; while (t.length > 1 && cx.measureText(t + "…").width > max) t = t.slice(0, -1); return t + "…"; }
      grid.forEach(function (wk, r) {
        var h = rowH[r];
        wk.forEach(function (o, k) {
          var X = colX[k][0], CWk = colX[k][1];
          cx.fillStyle = !o ? "#F7F2EA" : o.closed ? "#F2ECE3" : o.ws ? "#EFE6DA" : "#FFFFFF"; cx.fillRect(X, y, CWk, h);
          cx.strokeStyle = "#D9CDB8"; cx.lineWidth = 1; cx.strokeRect(X + 0.5, y + 0.5, CWk - 1, h - 1);
          if (!o) return;
          cx.fillStyle = o.sun ? "#B3261E" : o.sat ? "#1B5FC1" : "#2A2522"; cx.font = "900 24px " + FONT; cx.fillText(o.d, X + 10, y + 30);
          var ly = y + 40;
          o.L.forEach(function (l) {
            var f = (l.b ? "800 " : "600 ") + (l.sm ? "18px " : "20px ") + FONT, ix = X + 10 + (l.bar ? 10 : 0), mx = CWk - 20 - (l.bar ? 10 : 0);
            if (l.bg) { cx.fillStyle = l.bg; cx.fillRect(X + 6, ly + 2, CWk - 12, LH - 4); }
            if (l.bar) { cx.fillStyle = l.bar; cx.fillRect(X + 8, ly + 2, 5, LH - 4); }
            cx.fillStyle = l.c; cx.fillText(fit(l.t, mx, f), ix, ly + 22);
            ly += LH;
          });
        });
        y += h;
      });
      if (rqL.length) {
        y += 30; cx.fillStyle = "#B3261E"; cx.font = "900 26px " + FONT; cx.fillText("🙋 휴무 신청 " + rqL.length + "건", PAD, y + 26); y += 40;
        cx.font = "700 21px " + FONT; cx.fillStyle = "#2A2522";
        rqL.forEach(function (t, i) { cx.fillText(fit(t, (W - PAD * 2) / 3 - 20, "700 21px " + FONT), PAD + (i % 3) * (W - PAD * 2) / 3, y + 24 + Math.floor(i / 3) * 34); });
      }
      cx.font = "600 18px " + FONT; cx.fillStyle = "#8C7B6B"; cx.textAlign = "right";
      cx.fillText("카페스이 · 근무표 " + new Date().toLocaleString("ko-KR", { hour12: false }), W - PAD, H - 18);
      cv.toBlob(function (blob) {
        if (!blob) { rej(new Error("그림을 못 만들었습니다")); return; }
        res({ blob: blob, name: "근무표_" + ym + ".png", cap: "🗓 " + p[0] + "년 " + (+p[1]) + "월 근무표" + (subT ? "\n" + subT : "") + (rqL.length ? "\n🙋 휴무 신청 — " + rqL.join(" / ") : "") });
      }, "image/png");
    });
  };

  // 퇴근 — 본인 칸의 버튼 한 번. 시각은 시스템이 넣는다.
  (function () {
    var SCHED = window.__CS_SCHED || {};
    var dateEl = document.getElementById("atDate");
    var listEl = document.getElementById("atList");
    var msgEl = document.getElementById("atMsg");
    if (!dateEl || !listEl) return;
    var COL = { "정항아": "p1", "박혜빈": "p2", "이해선": "p3", "사장님": "p4", "스텝 1": "p5" };
    var ROLES = ["오픈", "오픈+케이크 작업", "미들", "마감", "마감(둘이서)", "전일", "토요일", "전일(케이크+사무실근무)", "반죽 근무"];
    function keyOf(d) { return "cafesui.att." + d; }
    function load(d) {
      try { var raw = localStorage.getItem(keyOf(d)); return raw ? (JSON.parse(raw) || {}) : {}; }
      catch (e) { return {}; }
    }
    function store(d, o) {
      try {
        if (Object.keys(o).length) localStorage.setItem(keyOf(d), JSON.stringify(o));
        else localStorage.removeItem(keyOf(d));
      } catch (e) {}
      if (window.__CS_ATT_LOG) setTimeout(window.__CS_ATT_LOG, 50);   // 일지 「일찍 · 늦게 간 사람」도 바로
    }
    function todayStr() {
      var d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
             "-" + String(d.getDate()).padStart(2, "0");
    }

    window.__CS_ATT_RENDER = function () { render(); };   // 근무표를 고치면 출퇴근 칸도 바로(10/15)
    function render() {
      var d = dateEl.value || todayStr();
      var plan = SCHED[d];
      var wd0 = new Date(d + "T00:00:00").getDay();
      // 근무표가 없는 날(10월 전, 아직 안 짠 달)도 퇴근은 찍을 수 있게 세 명을 그대로 보여준다
      var H3 = d >= "2027-01-01" ? "스텝 1" : "이해선";   // 11/30 사장님: 2027년부터 이해선님 대신 스텝 1(알바)
      if (!plan && wd0 !== 0) plan = [{ w: "정항아", r: "", s: null, e: null }, { w: "박혜빈", r: "", s: null, e: null }, { w: H3, r: "", s: null, e: null }];
      // 퇴근 칸은 직원만 — 사장님은 빼고, 이해선은 근무표에 없는 날도 넣는다(2026년까지 · 스텝 1은 근무표에 있는 날만)
      if (plan) {
        plan = plan.filter(function (x) { return x.w !== "사장님"; });
        if (H3 === "이해선" && !plan.some(function (x) { return x.w === "이해선"; })) {
          plan = plan.concat([{ w: "이해선", r: "미들", c: "mid", s: null, e: null }]);
        }
        /* 12/19 사장님 「출퇴근에 스텝1님 꺼도 넣어줘」 — 스텝 1 칸은 근무표에 없는 날도 늘 (미들 · 토요일은 토요일 근무 예정 시간) */
        if (!plan.some(function (x) { return x.w === "스텝 1"; })) {
          var stR = wd0 === 6 ? "토요일" : "미들", stT = ((window.__CS_SHIFT_T || {})["스텝 1"] || {})[stR] || [null, null];
          plan = plan.concat([{ w: "스텝 1", r: stR, c: "mid", s: stT[0], e: stT[1] }]);
        }
      }
      var rec = load(d);
      listEl.innerHTML = "";
      if (!plan) {
        listEl.innerHTML = '<div class="atnone">일요일 정기휴무입니다</div>';
        msgEl.textContent = "";
        drawLog(); drawMonth();
        return;
      }
      plan.forEach(function (sh) {
        var mine = rec[sh.w] || {};
        var card = document.createElement("div");
        card.className = "atcard " + (COL[sh.w] || "") + (mine.out ? " finished" : "");
        var role = mine.role || sh.r;
        var opts = ROLES.map(function (r) {
          return '<option' + (r === role ? " selected" : "") + ">" + r + "</option>";
        }).join("");
        var main = mine.out
          ? '<div class="atdone"><b>' + role + '</b> · ' + mine.out + ' 퇴근' + (mine.unhide ? '<small class="atunh">🔓 숨김 해제 확인 ' + mine.unhide + '</small>' : '') + '</div>'
          : '<button type="button" class="atbig off">퇴근</button>';
        card.innerHTML =
          '<div class="ath"><span class="atwho">' + sh.w + '</span>' +
          '<span class="atplan">' + (sh.e ? "예정 " + sh.e + " 퇴근" : "매장 상황 보며") +
          '</span></div>' +
          '<div class="atbody">' +
            '<div class="atrow"><span>근무</span>' +
              '<select class="atsel">' + opts + '</select></div>' +
            main +
            /* 일찍 · 늦게 간 사유 — 직원마다 늘 보이는 칸 (11/4 사장님) · 일지 근무 묶음 ⏱ 줄 「— 사유: …」로 같이 들어감 */
            '<div class="atwhy"><div class="atwhyh"><b>📝 일찍 · 늦게 간 사유</b><span class="atdiff"></span></div>' +
              '<textarea class="atmemo" rows="2" placeholder="예) 병원 예약으로 30분 일찍 · 마감 정리 늦어져 20분 더 · 대타"></textarea></div>' +
            '<button type="button" class="atedit">고치기</button>' +
            '<div class="atfix" hidden>' +
              '<div class="atrow"><span>퇴근</span>' +
                '<input type="time" class="attime"></div>' +
            '</div>' +
          '</div>';

        var sel = card.querySelector(".atsel");
        sel.addEventListener("change", function () {
          put(sh.w, "role", sel.value, !mine.out);
        });

        var big = card.querySelector(".atbig");
        if (big) big.addEventListener("click", function () {
          var dd = dateEl.value || todayStr();
          function hm() { var n = new Date(); return String(n.getHours()).padStart(2, "0") + ":" + String(n.getMinutes()).padStart(2, "0"); }
          function doOut(ok) {
            var rec2 = load(dd);
            if (!rec2[sh.w]) rec2[sh.w] = {};
            rec2[sh.w].role = sel.value;
            rec2[sh.w].out = hm();
            if (ok) rec2[sh.w].unhide = hm();   /* 숨김 해제 했다고 답한 시각 (11/1) */
            store(dd, rec2);
            render();
          }
          /* 퇴근 전 마지막 질문(11/1 · 사장님) — 마감 근무 · 토요일 · 남은 마지막 사람 */
          /* 11/1 사장님 「퇴근하면 그 상자 안 뜨는데?」 — 누구든 퇴근 누르면 늘 묻는다 */
          unhideAsk(sh.w, wd0 === 6, function () { doOut(true); });
        });

        var fix = card.querySelector(".atfix");
        var edit = card.querySelector(".atedit");
        edit.textContent = fix.hidden ? "고치기" : "접기";
        edit.addEventListener("click", function () {
          fix.hidden = !fix.hidden;
          edit.textContent = fix.hidden ? "고치기" : "접기";
        });
        var t = card.querySelector(".attime");
        t.value = mine.out || "";
        t.addEventListener("change", function () { put(sh.w, "out", t.value); });
        var memo = card.querySelector(".atmemo"), why = card.querySelector(".atwhy"), dfEl = card.querySelector(".atdiff");
        memo.value = mine.memo || "";
        /* 예정 퇴근과 10분 넘게 차이 나면 「N분 일찍 · 늦게」를 보여 주고, 사유가 비었으면 빨간 테두리 */
        (function () {
          function mm(x) { var m = /(\d{1,2}):(\d{2})/.exec(x || ""); return m ? (+m[1]) * 60 + (+m[2]) : null; }
          var tt = (window.__CS_TFIX || function (a, b, c, t) { return t; })(sh.w, role, d, ((window.__CS_SHIFT_T || {})[sh.w] || {})[role]), pe = tt ? tt[1] : sh.e, o = mm(mine.out), e = mm(pe), off = false;
          if (o != null && e != null) {
            var df = o - e; off = Math.abs(df) >= 10;
            dfEl.textContent = off ? "예정 " + pe + " → " + Math.abs(df) + "분 " + (df < 0 ? "일찍" : "늦게") : "정시 퇴근";
            dfEl.className = "atdiff" + (off ? " off" : " ok");
          }
          function need() { why.classList.toggle("need", off && !memo.value.trim()); }
          need();
          memo.addEventListener("input", function () { put(sh.w, "memo", memo.value, true); need(); });
        })();
        listEl.appendChild(card);
      });
      var done = plan.filter(function (sh) {
        return (rec[sh.w] || {}).out; }).length;
      msgEl.textContent = done + " / " + plan.length + "명 퇴근 찍음";
      drawLog(); drawMonth();
    }

    /* 🔓 퇴근 전 마지막 질문 — 숨김 해제 (11/1 · 사장님 「체크는 하는데 실행이 안 되어 있어」 · 문구 그대로) */
    function unhideAsk(who, sat, yes) {
      var old = document.getElementById("unhAsk"); if (old) old.remove();
      var bx = document.createElement("div");
      bx.id = "unhAsk"; bx.className = "unhask" + (sat ? " sat" : "");
      bx.setAttribute("role", "dialog"); bx.setAttribute("aria-modal", "true");
      bx.innerHTML = '<div class="unhcard">' +
        '<div class="unhtop">🔓 퇴근 전 마지막 확인' + (sat ? ' · <b>토요일</b> (내일 휴무 — 안 풀면 월요일까지 주문이 막혀요)' : '') + '</div>' +
        '<div class="unhq">진짜 하나도 안빠지고<br><mark>숨김해제 확인했나요?</mark></div>' +
        '<div class="unhq2">네이버 주문,배민,쿠팡, 옵션항목까지</div>' +
        '<div class="unhq3">(설마 대충확인하고 했다고 체크한거 아니죠?)<br><b>진짜 중요한부분인데...</b></div>' +
        '<div class="unhbtns"><button type="button" class="unhno">아직이요- 한번더 확인할게요</button>' +
        '<button type="button" class="unhyes">✅ 네, 다 풀었어요 · 퇴근</button></div></div>';
      document.body.appendChild(bx);
      function close() { bx.remove(); document.removeEventListener("keydown", esc); }
      function esc(e) { if (e.key === "Escape") close(); }
      document.addEventListener("keydown", esc);
      bx.querySelector(".unhno").addEventListener("click", close);
      bx.addEventListener("click", function (e) { if (e.target === bx) close(); });
      bx.querySelector(".unhyes").addEventListener("click", function () { close(); yes(); });
      setTimeout(function () { var n = bx.querySelector(".unhno"); if (n) n.focus(); }, 30);
    }

    function put(who, field, val, quiet) {
      var d = dateEl.value || todayStr();
      var rec = load(d);
      if (!rec[who]) rec[who] = {};
      if (val) rec[who][field] = val; else delete rec[who][field];
      if (!Object.keys(rec[who]).length) delete rec[who];
      store(d, rec);
      if (quiet) return;
      render();
    }

    // 찍은 것이 날짜순으로 쌓인다
    var logEl = document.getElementById("atLog");
    var cntEl = document.getElementById("atCount");
    var PRE = "cafesui.att.";
    var WD2 = ["일", "월", "화", "수", "목", "금", "토"];
    function drawLog() {
      var rows = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k.indexOf(PRE) !== 0) continue;
          var d = k.slice(PRE.length);
          var v = JSON.parse(localStorage.getItem(k) || "{}");
          Object.keys(v).forEach(function (who) {
            if (!v[who].out) return;
            rows.push({ d: d, who: who, role: v[who].role || "",
                        out: v[who].out, memo: v[who].memo || "" });
          });
        }
      } catch (e) {}
      rows.sort(function (a, b) {
        if (a.d !== b.d) return a.d < b.d ? 1 : -1;
        return a.out < b.out ? 1 : -1;
      });
      cntEl.textContent = rows.length ? rows.length + "건" : "";
      if (!rows.length) {
        logEl.innerHTML = '<div class="lgnone">아직 찍힌 퇴근이 없습니다</div>';
        return;
      }
      logEl.innerHTML = rows.slice(0, 60).map(function (r) {
        var p = r.d.split("-");
        var wd = WD2[new Date(+p[0], +p[1] - 1, +p[2]).getDay()];
        return '<div class="lgrow' + (r.d === dateEl.value ? " on" : "") +
          '" data-d="' + r.d + '">' +
          '<span class="lgd">' + (+p[1]) + "/" + (+p[2]) + " (" + wd + ")</span>" +
          '<span class="atw ' + (COL[r.who] || "") + '">' + r.who + "</span>" +
          '<span class="lgn">' + r.role + (r.memo ? " · " + r.memo : "") + "</span>" +
          '<span class="lgd">' + r.out + "</span>" +
          '<button type="button" class="lgopen">열기</button></div>';
      }).join("");
    }
    // 한 달 퇴근 현황 — 날짜 × 직원 표. 예정보다 늦게 남은 날은 +분으로 표시
    var STAFF0 = ["정항아", "박혜빈", "이해선", "스텝 1"], STAFF = STAFF0;   // 달마다 그 달 직원만(11/30 · 2027년부터 이해선 → 스텝 1)
    var monEl = document.getElementById("atMonth"), tblEl = document.getElementById("atMon");
    function mins(t) { var p = String(t || "").split(":"); return p.length === 2 ? (+p[0]) * 60 + (+p[1]) : null; }
    function drawMonth() {
      if (!monEl || !tblEl) return;
      var ym = monEl.value || (dateEl.value || todayStr()).slice(0, 7);
      monEl.value = ym;
      var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
      var last = new Date(y, m, 0).getDate(), today = todayStr();
      var stRec = false; for (var dd = 1; dd <= last && !stRec; dd++) { var rr = load(ym + "-" + String(dd).padStart(2, "0")); if (rr["스텝 1"]) stRec = true; }   /* 12/19 · 2027년 전에도 스텝 1 퇴근 기록이 있는 달은 표에 같이 */
      STAFF = STAFF0.filter(function (w) { return w === "이해선" ? y < 2027 : w === "스텝 1" ? (y >= 2027 || stRec) : true; });
      var tot = {}; STAFF.forEach(function (w) { tot[w] = { work: 0, out: 0, late: 0 }; });
      // 기록을 시작한 날 이전은 "미기록"으로 세지 않는다
      var firstRec = null;
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k.indexOf(PRE) === 0) { var dk = k.slice(PRE.length); if (!firstRec || dk < firstRec) firstRec = dk; }
        }
      } catch (e) {}
      // 근무표처럼 달력 모양 (월~일) — 칸마다 직원별 퇴근 시각
      var cells = [], firstWd = new Date(y, m - 1, 1).getDay();   // 일요일부터(10/15)
      for (var b0 = 0; b0 < firstWd; b0++) cells.push('<td class="atc blank"></td>');
      for (var dd = 1; dd <= last; dd++) {
        var d = ym + "-" + String(dd).padStart(2, "0");
        var wd = new Date(y, m - 1, dd).getDay();
        var plan = SCHED[d] || [], rec = load(d);
        var cls = "atc" + (wd === 0 ? " sun" : "") + (d === today ? " today" : "") + (wd === 6 ? " sat" : "");
        var hol = (window.__CS_HOL || {})[d];
        var inner = '<div class="atd">' + dd + (hol ? '<em>' + hol + '</em>' : "") + "</div>";
        if (wd === 0 && !plan.length && !Object.keys(rec).length) {
          inner += '<div class="atoff">정기휴무</div>';
        } else {
          STAFF.forEach(function (w) {
            var sh = null; plan.forEach(function (x) { if (x.w === w) sh = x; });
            var r = rec[w] || {};
            var nm = '<span class="atn ' + (COL[w] || "") + '">' + w.slice(0, 3) + "</span>";
            if (r.out) {
              tot[w].work += 1; tot[w].out += 1;
              var late = "";
              var pe = sh ? mins(sh.e) : null, po = mins(r.out);
              if (pe != null && po != null && po - pe >= 20) { late = '<i class="late">+' + (po - pe) + "분</i>"; tot[w].late += (po - pe); }
              inner += '<div class="atp">' + nm + "<b>" + r.out + "</b>" + late + (r.memo ? '<small>' + esc(r.memo) + "</small>" : "") + "</div>";
            } else if (sh) {
              var counted = d <= today && firstRec && d >= firstRec;
              if (counted) tot[w].work += 1;
              inner += '<div class="atp">' + nm + (d < today ? (counted ? '<span class="miss">미기록</span>' : '<small class="dash">' + sh.r + "</small>")
                                                          : '<small>' + sh.r + (sh.e ? " " + sh.e : "") + "</small>") + "</div>";
            }
          });
        }
        cells.push('<td class="' + cls + '" data-d="' + d + '">' + inner + "</td>");
      }
      while (cells.length % 7) cells.push('<td class="atc blank"></td>');
      var body = "";
      for (var r0 = 0; r0 < cells.length; r0 += 7) body += "<tr>" + cells.slice(r0, r0 + 7).join("") + "</tr>";
      var foot = '<tr><td colspan="7" class="atsum">' + STAFF.map(function (w) {
        var tt = tot[w];
        return '<span class="atn ' + (COL[w] || "") + '">' + w + "</span> 퇴근 " + tt.out + " / 근무 " + tt.work + "일" +
               (tt.late ? ' <i class="late">늦게 남음 +' + tt.late + "분</i>" : "") +
               (tt.work - tt.out > 0 && ym <= today.slice(0, 7) ? ' <span class="miss">미기록 ' + (tt.work - tt.out) + "일</span>" : "");
      }).join(' <span class="sep">·</span> ') + "</td></tr>";
      tblEl.innerHTML = "<thead><tr>" + ["일", "월", "화", "수", "목", "금", "토"].map(function (w, i) { return "<th" + (i === 0 ? ' class="sun"' : "") + ">" + w + "</th>"; }).join("") + "</tr></thead>" +
        "<tbody>" + body + "</tbody><tfoot>" + foot + "</tfoot>";
    }
    function esc(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    if (monEl) {
      monEl.addEventListener("change", drawMonth);
      document.getElementById("atPrev").addEventListener("click", function () {
        var y = +monEl.value.slice(0, 4), m = +monEl.value.slice(5, 7) - 1; if (m < 1) { m = 12; y -= 1; }
        monEl.value = y + "-" + String(m).padStart(2, "0"); drawMonth(); });
      document.getElementById("atNext").addEventListener("click", function () {
        var y = +monEl.value.slice(0, 4), m = +monEl.value.slice(5, 7) + 1; if (m > 12) { m = 1; y += 1; }
        monEl.value = y + "-" + String(m).padStart(2, "0"); drawMonth(); });
      tblEl.addEventListener("click", function (e) {
        var row = e.target.closest("[data-d]"); if (!row) return;
        dateEl.value = row.dataset.d; render();
        listEl.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    logEl.addEventListener("click", function (e) {
      var row = e.target.closest(".lgrow");
      if (!row) return;
      dateEl.value = row.dataset.d;
      render();
      listEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    dateEl.value = todayStr();
    dateEl.addEventListener("change", render);

    render();
  })();

  // 고객 응대 — 묶음 고르기
  (function () {
    document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest(".cstab"); if (!t) return;
      Array.prototype.forEach.call(document.querySelectorAll(".cstab"), function (o) {
        var on = o === t;
        o.setAttribute("aria-selected", String(on));
        var p = document.getElementById(o.dataset.c);
        if (p) p.hidden = !on;
      });
    });
  })();

  // 워크샵 — 해마다 새로 쓴다
  // 11/9 · 워크샵 지출 줄 읽기 — 금액 · 엔/원(출발 전)/잔액 · 쓴 곳 종류 · 카드/현금 (app.js total · wscost.js 같이 씀)
  window.__CS_WSROW = function (tr) {
    var v = function (s) { var el = tr.querySelector('.wsin[data-k$="' + s + '"]'); return el ? String(el.value || "").trim() : ""; };
    var d = v("d"), n = v("n"), m = v("m"), raw = v("a").replace(/[,\s¥￥엔원₩]/g, "");
    var a = raw === "" ? null : parseFloat(raw); if (a != null && isNaN(a)) a = null;
    var nm = n + " " + m, cur = "yen", u = v("u");
    if (/잔액|남은\s*돈/.test(d + " " + n) || /^(현재\s*)?남은\s*잔액|^잔액/.test(m)) cur = "bal";
    else if (u === "원") cur = "krw";
    else if (u === "엔") cur = "yen";
    else if (/원화|₩|한국\s*돈|\d\s*원(?![가-힣])/.test(nm + " " + v("a"))) cur = "krw";
    else {
      var md = /^(\d{1,2})\s*\/\s*(\d{1,2})/.exec(d), sd = document.querySelector('.wsdin[data-k="d1date"]');
      var s0 = sd && /^(\d{4})-(\d{2})-(\d{2})/.exec(sd.value || "");
      if (md && s0) {
        var tm = +s0[2], mm = +md[1], dd = +md[2], before = mm < tm || (mm === tm && dd < +s0[3]);
        if (mm - tm > 6) before = true;
        if (tm - mm > 6) before = false;
        if (before) cur = "krw";
      }
    }
    // 11/9 사장님 「1/n 나누는 거는 2일차 지출로 그냥」 — 나눠 준 돈도 보통 지출(종류만 「1/n」)
    var cat = /1\s*\/\s*n|인당|나눠\s*주|나눠\s*줌|나눠준|분배/i.test(nm) ? "split"
      : /택시|버스|지하철|전철|기차|신칸센|교통|역에서|까지|항공|비행|공항|스이카|IC\s*카드|렌트|주유/.test(nm) ? "move"
      : /저녁|점심|아침|브런치|식사|데판|우나기|라멘|스시|초밥|정식|야키|이자카야|모츠|규카츠|돈카츠|밥/.test(nm) ? "food"
      : /오미야게|기념품|선물|쇼핑|드럭|돈키|마트|안대|잡화/.test(nm) ? "shop"
      : /커피|카페|빵|케이크|디저트|간식|껌|샌드위치|계란|아이스|음료|주스|(^|\s)물(\s|$)|편의점/.test(nm) ? "snack"
      : /보관|숙소비|호텔|에어비앤비|코인\s*락커|락커/.test(nm) ? "stay" : "etc";
    var pay = /💳|충전\s*카드|카드/.test(m) ? "card" : /💴|현금/.test(m) ? "cash" : "";
    return { a: a, cur: cur, cat: cat, pay: pay, d: d, n: n, m: m };
  };
  (function () {
    var yearEl = document.getElementById("wsYear");
    if (!yearEl) return;
    var msg = document.getElementById("wsMsg");
    var totEl = document.getElementById("wsTotal");
    // 11/9 · 지출 줄마다 엔/원 고르기 — 숨은 칸(…u = "엔" · "원" · 비면 자동) + ¥/₩ 단추 (줄 옮기기 · 지우기는 input 순서로 같이 움직임)
    function curCell(tr) {
      if (tr.querySelector(".wscur")) return;
      var a = tr.querySelector('.wsin.cost'); if (!a) return;
      var k = a.dataset.k.replace(/a$/, "u");
      var h = document.createElement("input"); h.type = "hidden"; h.className = "wsin wscur"; h.dataset.k = k;
      var b = document.createElement("button"); b.type = "button"; b.className = "wscurb"; b.title = "눌러서 엔(¥) / 원(₩) 바꾸기"; b.textContent = "¥";
      a.parentNode.insertBefore(b, a); a.parentNode.appendChild(h);
    }
    document.querySelectorAll(".wstable.cost tbody tr").forEach(curCell);
    function paintCur() {
      document.querySelectorAll(".wstable.cost tbody tr").forEach(function (tr) {
        var b = tr.querySelector(".wscurb"), h = tr.querySelector(".wscur"); if (!b || !h) return;
        var r = window.__CS_WSROW(tr), set = h.value === "엔" || h.value === "원";
        var krw = r && r.cur === "krw", bal = r && r.cur === "bal";
        b.textContent = bal ? "잔액" : (krw ? "₩" : "¥");
        b.classList.toggle("krw", !!krw); b.classList.toggle("bal", !!bal); b.classList.toggle("auto", !set);
        b.title = bal ? "잔액 줄 — 지출 합계에 안 들어가요" : (krw ? "원화(₩)" : "엔화(¥)") + (set ? " · 직접 고름" : " · 자동(날짜 · 글로 판단)") + " — 누르면 바꾸기";
      });
    }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".wscurb"); if (!b) return;
      var tr = b.closest("tr"), h = tr && tr.querySelector(".wscur"); if (!h) return;
      var r = window.__CS_WSROW(tr), cur = r && r.cur === "krw" ? "원" : "엔";
      h.value = cur === "원" ? "엔" : "원";
      h.dispatchEvent(new Event("input", { bubbles: true }));
    });
    var ins = Array.prototype.slice.call(document.querySelectorAll(".wsin"));
    function wire(el) {
      el.addEventListener(el.type === "checkbox" ? "change" : "input", function () {
        save(); total(); paintMtg();
      });
      if (el.type !== "checkbox") {
        el.addEventListener("input", timetable);
        el.addEventListener("change", timetable);
      }
      ins.push(el);
    }
    // 일정 줄 하나 만들기
    function dayRow(d, r) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        '<td><input type="text" class="wsin tin" data-k="d' + d + 't' + r +
          '" placeholder="시간"></td>' +
        '<td><input type="text" class="wsin" data-k="d' + d + 'p' + r +
          '" placeholder="어디에서 무엇을"></td>' +
        '<td><input type="text" class="wsin" data-k="d' + d + 'm' + r +
          '" placeholder="해야 할 일 · 메모"></td>';
      return tr;
    }
    function mtgRow(r) {
      var tr = document.createElement("tr");
      tr.className = "mtgrow";
      tr.innerHTML =
        '<td class="mtgc"><input type="checkbox" class="wsin mtgck" data-k="mg' + r +
          'c"></td>' +
        '<td><input type="text" class="wsin tin" data-k="mg' + r + 'w" placeholder="' +
          r + '차"></td>' +
        '<td><input type="text" class="wsin tin" data-k="mg' + r + 'd" placeholder="날짜"></td>' +
        '<td><input type="text" class="wsin" data-k="mg' + r +
          'n" placeholder="무엇을 정할지"></td>';
      return tr;
    }
    function wishRow(r) {
      var tr = document.createElement("tr");
      tr.className = "mtgrow";
      tr.innerHTML =
        '<td class="mtgc"><input type="checkbox" class="wsin mtgck" data-k="wl' + r +
          'c"></td>' +
        '<td><input type="text" class="wsin tin" data-k="wl' + r + 'p" placeholder="누가"></td>' +
        '<td><input type="text" class="wsin" data-k="wl' + r +
          'g" placeholder="가고 싶은 곳"></td>' +
        '<td><input type="text" class="wsin" data-k="wl' + r +
          'm" placeholder="영업시간 · 휴무 · 메모"></td>';
      return tr;
    }
    function addWishRow() {
      var body = document.querySelectorAll(".wstable.mtg tbody")[0];
      var r = body.querySelectorAll("tr.mtgrow").length + 1;
      var tr = wishRow(r);
      body.appendChild(tr);
      tr.querySelectorAll(".wsin").forEach(wire);
      return tr;
    }
    function addMtgRow() {
      var body = document.querySelectorAll(".wstable.mtg tbody")[1];
      var r = body.querySelectorAll("tr").length + 1;
      var tr = mtgRow(r);
      body.appendChild(tr);
      tr.querySelectorAll(".wsin").forEach(wire);
      return tr;
    }
    function paintMtg() {
      document.querySelectorAll(".mtgrow").forEach(function (tr) {
        var c = tr.querySelector(".mtgck");
        tr.classList.toggle("done", !!(c && c.checked));
      });
    }
    function costRow(r, day) {
      var pre = (day && day !== 1) ? "c" + day + "_" : "c";
      var tr = document.createElement("tr");
      tr.innerHTML =
        '<td><input type="text" class="wsin tin" data-k="' + pre + r + 'd" placeholder="시간"></td>' +
        '<td><input type="text" class="wsin" data-k="' + pre + r + 'n" placeholder="지출 목록"></td>' +
        '<td><input type="text" inputmode="numeric" class="wsin numfmt cost" data-k="' + pre + r + 'a" placeholder="금액"></td>' +
        '<td><input type="text" class="wsin" data-k="' + pre + r + 'm" placeholder="메모"></td>';
      curCell(tr);
      return tr;
    }
    function addDayRow(d) {
      var body = document.querySelector("#wsd" + d + " tbody");
      var r = body.querySelectorAll("tr").length + 1;
      var tr = dayRow(d, r);
      body.appendChild(tr);
      tr.querySelectorAll(".wsin").forEach(wire);
      return tr;
    }
    function addCostRow(day) {
      day = +day || 1;
      var body = document.querySelector('.wstable.cost[data-cd="' + day + '"] tbody');
      var r = body.querySelectorAll("tr").length + 1;
      var tr = costRow(r, day);
      body.appendChild(tr);
      tr.querySelectorAll(".wsin").forEach(wire);
      ensureDel(tr);
      return tr;
    }
    document.querySelectorAll(".wsadd").forEach(function (b) {
      b.addEventListener("click", function () {
        var tr = b.dataset.cost ? addCostRow(b.dataset.cost)
               : b.dataset.mtg ? addMtgRow()
               : b.dataset.wish ? addWishRow()
               : addDayRow(b.dataset.day);
        if (b.dataset.day && tr) ensureDel(tr);   // 새 줄에도 바로 옮기기 · 지우기 손잡이
        if (b.dataset.wish) groupWish();
        var f = tr.querySelector("input");
        if (f) f.focus();
      });
    });
    // 일정 수정하기 — 일자별 일정표는 평소엔 잠가 두고, 버튼을 눌러야 고칠 수 있다 (줄 지우기도 그때만)
    var editBtn = document.getElementById("wsEdit");
    var editHint = document.getElementById("wsEditHint");
    // 줄 옮기기 — ▲▼ 버튼이나 ☰ 손잡이를 끌어서. 값만 자리를 바꾼다 (저장 키는 그대로)
    function rowVals(tr) { return Array.prototype.map.call(tr.querySelectorAll("input"), function (i) { return i.value; }); }
    function setVals(tr, vals) { tr.querySelectorAll("input").forEach(function (i, c) { i.value = vals[c] || ""; }); }
    function flash(tr) { tr.classList.add("moved"); setTimeout(function () { tr.classList.remove("moved"); }, 700); }
    function moveRow(tr, delta) {
      var body = tr.parentElement, rows = Array.prototype.slice.call(body.querySelectorAll("tr"));
      var i = rows.indexOf(tr), j = i + delta;
      if (i < 0 || j < 0 || j >= rows.length) return;
      var a = rowVals(rows[i]), b = rowVals(rows[j]);
      setVals(rows[i], b); setVals(rows[j], a);
      save(); total(); paintMtg(); timetable(); flash(rows[j]);
    }
    function moveRowTo(tr, target) {
      var body = tr.parentElement, rows = Array.prototype.slice.call(body.querySelectorAll("tr"));
      var i = rows.indexOf(tr), j = rows.indexOf(target);
      if (i < 0 || j < 0 || i === j || target.parentElement !== body) return;
      var vals = rows.map(rowVals); var moved = vals.splice(i, 1)[0]; vals.splice(j, 0, moved);
      rows.forEach(function (r, idx) { setVals(r, vals[idx]); });
      save(); total(); paintMtg(); timetable(); flash(rows[j]);
    }
    var dragTr = null;
    function ensureDel(tr) {
      if (tr.querySelector(".wsdel")) return;
      var td = document.createElement("td");
      td.className = "wsdel";
      td.innerHTML = '<span class="wsdrag" draggable="true" title="끌어서 옮기기" aria-label="끌어서 옮기기">☰</span>' +
        '<button type="button" class="wsx mv" data-mv="-1" title="위로" aria-label="위로">▲</button>' +
        '<button type="button" class="wsx mv" data-mv="1" title="아래로" aria-label="아래로">▼</button>' +
        '<button type="button" class="wsx del" title="이 줄 지우기" aria-label="이 줄 지우기">✕</button>';
      td.querySelector(".del").addEventListener("click", function () { delRow(tr); });
      td.querySelectorAll(".mv").forEach(function (b) { b.addEventListener("click", function () { moveRow(tr, +b.dataset.mv); }); });
      var h = td.querySelector(".wsdrag");
      h.addEventListener("dragstart", function (e) { dragTr = tr; tr.classList.add("dragging"); try { e.dataTransfer.setData("text/plain", "row"); e.dataTransfer.effectAllowed = "move"; } catch (x) {} });
      h.addEventListener("dragend", function () { tr.classList.remove("dragging"); dragTr = null; document.querySelectorAll("tr.over").forEach(function (r) { r.classList.remove("over"); }); });
      tr.addEventListener("dragover", function (e) { if (!dragTr || dragTr === tr) return; e.preventDefault(); tr.classList.add("over"); });
      tr.addEventListener("dragleave", function () { tr.classList.remove("over"); });
      tr.addEventListener("drop", function (e) { if (!dragTr) return; e.preventDefault(); tr.classList.remove("over"); moveRowTo(dragTr, tr); });
      tr.appendChild(td);
    }
    function delRow(tr) {
      var body = tr.parentElement;
      var rows = Array.prototype.slice.call(body.querySelectorAll("tr"));
      var i = rows.indexOf(tr);
      if (i < 0) return;
      var cur = tr.querySelectorAll("input");
      var has = Array.prototype.some.call(cur, function (el) { return el.value.trim(); });
      if (has && !window.confirm("이 줄을 지울까요? 아래 줄들이 한 칸씩 올라옵니다.")) return;
      for (var j = i; j < rows.length; j++) {
        var a = rows[j].querySelectorAll("input");
        var b = rows[j + 1] ? rows[j + 1].querySelectorAll("input") : null;
        for (var c = 0; c < a.length; c++) a[c].value = b ? b[c].value : "";
      }
      save(); total(); paintMtg(); timetable();
    }
    function setEdit(on) {
      document.querySelectorAll(".wsday").forEach(function (day) {
        day.classList.toggle("locked", !on);
        day.querySelectorAll("input").forEach(function (el) { el.readOnly = !on; });
        if (!on) day.querySelectorAll("tbody input").forEach(function (el) {
          var ro = el.nextElementSibling;
          if (!ro || !ro.classList.contains("wsro")) { ro = document.createElement("div"); ro.className = "wsro"; el.parentNode.insertBefore(ro, el.nextSibling); }
          ro.textContent = el.value;
        });
        var th = day.querySelector("thead tr");
        if (th && !th.querySelector(".wsdel")) { var h = document.createElement("th"); h.className = "wsdel"; th.appendChild(h); }
        day.querySelectorAll("tbody tr").forEach(ensureDel);
      });
      if (editBtn) {
        editBtn.textContent = on ? "✓ 다 고쳤어요 (닫기)" : "✎ 일정 수정하기";
        editBtn.classList.toggle("on", on);
        editBtn.setAttribute("aria-pressed", String(on));
      }
      if (editHint) editHint.textContent = on ? "적는 즉시 저장됩니다 · ☰ 끌기나 ▲▼로 줄을 옮기고, ✕로 지웁니다 · 다 고쳤으면 닫아 주세요"
                                            : "잘못 눌러 바뀌는 걸 막으려고 잠겨 있어요 · 고칠 땐 「일정 수정하기」";
      if (on) {
        var day0 = document.querySelector(".wsday:not([hidden]) tbody input");
        if (day0) day0.focus();
      }
    }
    window.__CS_WS_SETEDIT = setEdit;
    if (editBtn) editBtn.addEventListener("click", function () { setEdit(!editBtn.classList.contains("on")); });
    // 가고 싶은 곳 — 사람별로 묶고, 이름 줄을 눌러 접는다 (접힘 상태는 이 기기에만)
    var WL_ORDER = ["사장님", "정항아", "박혜빈", "이해선", "다 같이"];
    var WL_COL = { "정항아": "p1", "박혜빈": "p2", "이해선": "p3", "사장님": "p4", "스텝 1": "p5" };
    var FOLD_KEY = "cafesui.ui.wlfold";
    function foldState() { try { return JSON.parse(localStorage.getItem(FOLD_KEY) || "{}") || {}; } catch (e) { return {}; } }
    function saveFold(o) { try { localStorage.setItem(FOLD_KEY, JSON.stringify(o)); } catch (e) {} }
    function wishTable() { return document.querySelectorAll(".wstable.mtg")[0]; }
    function groupWish() {
      var tb = wishTable(); if (!tb) return;
      var body = tb.querySelector("tbody");
      var rows = Array.prototype.slice.call(body.querySelectorAll("tr.mtgrow"));
      var groups = {}, order = [];
      rows.forEach(function (tr) {
        var who = (tr.querySelector(".tin") || {}).value || "";
        who = who.trim() || "(이름 없음)";
        if (!groups[who]) { groups[who] = []; order.push(who); }
        groups[who].push(tr);
        tr.dataset.g = who;
      });
      order.sort(function (a, b) {
        var ia = WL_ORDER.indexOf(a), ib = WL_ORDER.indexOf(b);
        if (a === "(이름 없음)") return 1; if (b === "(이름 없음)") return -1;
        if (ia < 0 && ib < 0) return a < b ? -1 : a > b ? 1 : 0;
        if (ia < 0) return 1; if (ib < 0) return -1;
        return ia - ib;
      });
      var fold = foldState();
      body.querySelectorAll("tr.wlgrp").forEach(function (h) { h.remove(); });
      order.forEach(function (who) {
        var list = groups[who];
        var filled = list.filter(function (tr) { var g = tr.querySelectorAll("input[type=text]")[1]; return g && g.value.trim(); }).length;
        var closed = !!fold[who];
        var h = document.createElement("tr");
        h.className = "wlgrp" + (closed ? " closed" : "");
        h.dataset.g = who;
        h.innerHTML = '<td colspan="4"><button type="button" class="wlfold" aria-expanded="' + (!closed) + '">' +
          '<span class="ar">▾</span><b class="' + (WL_COL[who] || "") + '">' + who.replace(/&/g, "&amp;").replace(/</g, "&lt;") + '</b>' +
          '<span class="n">' + filled + "곳" + (closed ? " · 접힘" : "") + "</span></button></td>";
        h.querySelector(".wlfold").addEventListener("click", function () {
          var f = foldState(); f[who] = !f[who]; if (!f[who]) delete f[who]; saveFold(f); groupWish();
        });
        body.appendChild(h);
        list.forEach(function (tr) { tr.hidden = closed; body.appendChild(tr); });
      });
    }
    (function () {
      var tb = wishTable(); if (!tb) return;
      // 이름을 다 적고 칸을 벗어나면 그 사람 묶음으로 옮긴다
      tb.addEventListener("change", function (e) { if (e.target.classList.contains("tin")) groupWish(); });
      tb.addEventListener("input", function (e) {
        // 가고 싶은 곳을 적으면 묶음 제목의 갯수도 맞춘다 (자리는 안 옮김)
        if (e.target.type === "text" && !e.target.classList.contains("tin")) {
          var tr = e.target.closest("tr"), g = tr && tr.dataset.g; if (!g) return;
          var h = tb.querySelector('tr.wlgrp[data-g="' + g.replace(/"/g, '\\"') + '"] .n'); if (!h) return;
          var n = 0; tb.querySelectorAll('tr.mtgrow[data-g="' + g.replace(/"/g, '\\"') + '"]').forEach(function (r) { var gi = r.querySelectorAll("input[type=text]")[1]; if (gi && gi.value.trim()) n++; });
          h.textContent = n + "곳";
        }
      });
      var fa = document.getElementById("wlFoldAll"), oa = document.getElementById("wlOpenAll");
      if (fa) fa.addEventListener("click", function () {
        var f = {}; tb.querySelectorAll("tr.wlgrp").forEach(function (h) { f[h.dataset.g] = true; }); saveFold(f); groupWish();
      });
      if (oa) oa.addEventListener("click", function () { saveFold({}); groupWish(); });
    })();
    window.__CS_WS_GROUP = groupWish;
    (function () {
      var oa = document.getElementById("thOpenAll"), ca = document.getElementById("thCloseAll");
      // 이론 문서는 나중에 불러오므로 버튼도 문서 전체에서 받는다
      document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("#thOpenAll, #thCloseAll"); if (!b) return;
        var on = b.id === "thOpenAll";
        document.querySelectorAll("#thDoc details").forEach(function (d) { d.open = on; });
      });
    })();
    // 저장해둔 줄이 기본 줄보다 많으면 그만큼 늘려둔다
    function grow(data) {
      for (var d = 1; d <= 4; d++) {
        var max = 0;
        var pre = "d" + d;
        Object.keys(data).forEach(function (k) {
          if (k.indexOf(pre) !== 0) return;
          var rest = k.slice(pre.length);
          if ("tpm".indexOf(rest.charAt(0)) < 0) return;
          var n = parseInt(rest.slice(1), 10);
          if (!isNaN(n)) max = Math.max(max, n);
        });
        var body = document.querySelector("#wsd" + d + " tbody");
        while (body.querySelectorAll("tr").length < max) addDayRow(d);
      }
      [1, 2, 3].forEach(function (cd) {
        var cmax = 0, re = cd === 1 ? /^c(\d+)[dnamu]$/ : new RegExp("^c" + cd + "_(\\d+)[dnamu]$");
        Object.keys(data).forEach(function (k) { var m = k.match(re); if (m) cmax = Math.max(cmax, +m[1]); });
        var cbody = document.querySelector('.wstable.cost[data-cd="' + cd + '"] tbody');
        while (cbody && cbody.querySelectorAll("tr").length < cmax) addCostRow(cd);
      });
      var gmax = 0;
      Object.keys(data).forEach(function (k) {
        if (k.indexOf("mg") !== 0) return;
        var n = parseInt(k.slice(2), 10);
        if (!isNaN(n)) gmax = Math.max(gmax, n);
      });
      var gbody = document.querySelectorAll(".wstable.mtg tbody")[1];
      while (gbody.querySelectorAll("tr").length < gmax) addMtgRow();
      var wmax = 0;
      Object.keys(data).forEach(function (k) {
        if (k.indexOf("wl") !== 0) return;
        var n = parseInt(k.slice(2), 10);
        if (!isNaN(n)) wmax = Math.max(wmax, n);
      });
      var wbody = document.querySelectorAll(".wstable.mtg tbody")[0];
      while (wbody.querySelectorAll("tr.mtgrow").length < wmax) addWishRow();
    }

    var SEED = {"2025": {"w1": "카페스이의 치즈케이크와 진정한 말차를 찾아서", "w2": "도쿄 · 25.11.10~13 (월~목) 3박 4일", "w3": "3명 / 시부야역 8분 · 2 Chome-20-5 Higashi, Shibuya, Tokyo 150-0011", "w4": "1인 100,000엔 (한국돈 100만원) · 10/27까지 이해선님께 송금", "w5": "11/10 에어부산 BX0112 08:20-10:25 (김해-나리타) / 11/13 진에어 LJ0224 16:30-18:55", "w6": "총 4번 — 일정 짜기 · 예약 확인 · 최종 점검", "w10": "사장님 · 정항아", "w11": "이해선", "w12": "사장님 · 정항아", "w13": "사장님", "w50": "마지막 밤 숙소에서 워크샵 전반 피드백 — 좋았던 것 / 아쉬웠던 점 이야기함", "d1date": "2025-11-10", "d1t1": "6:00", "d1p1": "김해공항 집결", "d1m1": "각자 짐을 들고 집결", "d1t2": "11:30", "d1p2": "나리타 공항 도착", "d1m2": "밖으로 나오는 시간까지", "d1p3": "나리타 지하 · NEX 티켓 사기", "d1m3": "교통카드 충전 + 편의점 간식 / 시부야까지 1시간 30분", "d1p4": "시부야역 코인락커에 짐 맡기기", "d1m4": "야간 티켓도 알아보기", "d1t5": "14:00", "d1p5": "스시노미도리 시부야점", "d1m5": "점심 · 시부야 마크시티 4층", "d1p6": "백화점 지하", "d1m6": "베이커리 + 케이크 구경", "d1p7": "요요기로 이동", "d1m7": "카멜백(커피) · 나타 데 크리스티아노(에타) · 365일(빵) · Equal(치즈케이크)", "d1t8": "17:00", "d1p8": "숙소 체크인", "d1m8": "에어비앤비 · 짐 정리 및 휴식", "d1p9": "벨츠", "d1m9": "케이크 전문점 (바스크)", "d1p10": "하카타 꼬치 조우몬", "d1m10": "저녁 식사", "d2date": "2025-11-11", "d2t1": "7:00", "d2p1": "기상", "d2t2": "8:30", "d2p2": "나카메구로로 이동", "d2m2": "근처에 말차 팔면 꼭 먹어보기", "d2p3": "cheese cake Johann · 마츠노스케 뉴욕", "d2m3": "오리지널 치즈케이크 · 메뉴판과 브로셔 참고", "d2p4": "다이칸야마 츠타야 서점", "d2m4": "구경", "d2t5": "15:00", "d2p5": "긴자로 이동", "d2m5": "긴자에서 만나기", "d2p6": "Lesolca", "d2m6": "고르곤졸라 치즈케이크가 유명", "d2p7": "스타벅스 긴자 마로니에토오리점", "d2m7": "말차를 맷돌로 가는 곳", "d2t8": "15:30", "d2p8": "히가시긴자 혼텐 (예약)", "d2m8": "말차 코스 · 각각 다른 걸로 · 16만원 결재", "d2t9": "19:15", "d2p9": "샤브라쿠테이 신주쿠", "d2m9": "저녁 · 알펜도쿄에서 러닝화도", "d2t10": "21:00", "d2p10": "숙소 복귀", "d3date": "2025-11-12", "d3t1": "5:30", "d3p1": "기상", "d3t2": "7:00", "d3p2": "디즈니랜드로 이동", "d3m2": "물 · 선글라스 · 운동화 / 1일패스권", "d3t3": "8:00", "d3p3": "입장", "d3m3": "푸의 허니헌트 · 몬스터주식회사(줄서기앱) / 미녀와야수 · 스플래시(DPA 유료)", "d3t4": "15:00", "d3p4": "디즈니랜드 나오기", "d3p5": "에비스역으로 이동", "d3m5": "자영업의 거리 · 근처 구경", "d3t6": "18:30", "d3p6": "라 테이블 드 조엘 로부숑", "d3m6": "미슐랭 1스타 프렌치 · 3명 13,800엔", "d3p7": "걸어서 숙소", "d3m7": "무인양품 · 칼디 구경", "d3p8": "시부야 사우나", "d3m8": "피로 풀기", "d3p9": "마지막 야식 · 워크샵 피드백", "d3m9": "좋았던 것 / 아쉬웠던 점 이야기하기", "d4date": "2025-11-13", "d4t1": "7:00", "d4p1": "기상 · 짐 정리 · 퇴실", "d4p2": "조식", "d4m2": "근처에서 커피 + 샌드위치", "d4t3": "10:00", "d4p3": "네즈 미술관 오픈런", "d4p4": "텐푸라 미야카와 (점심)", "d4m4": "오모테산도로 이동 · 오모테산도 힐즈 · 블루보틀", "d4p5": "나리타 1터미널로 이동", "d4m5": "오모테산도 - 우에노 - 스카이라이너", "d4t6": "14:30", "d4p6": "공항 도착", "d4m6": "짐 붙이고 대기", "d4t7": "20:00", "d4p7": "한국 입국", "c1d": "7/18", "c1n": "항공권 (3명)", "c1a": "943200", "c1m": "투어비스 세트 · 카페 결재", "c2d": "9/24", "c2n": "숙소 (3명)", "c2a": "834718", "c2m": "에어비앤비 · 카페 결재", "c3d": "10/21", "c3n": "디즈니랜드 티켓 (3명)", "c3a": "255000", "c3m": "클룩 · 카페 결재", "c4d": "10/21", "c4n": "샤브샤브집 예약", "c4a": "12789", "c4m": "시스템 이용료만", "c5d": "10/21", "c5n": "프렌치레스토랑 자리값", "c5a": "2000", "c5m": "자리값만", "c6d": "10/21", "c6n": "히가시긴자 혼텐 (3명)", "c6a": "160000", "c6m": "말차 코스", "c7d": "11/4", "c7n": "네즈미술관 티켓 (3명)", "c7a": "45000", "c7m": "공식홈피 결재", "c8d": "11/6", "c8n": "여행자보험 (3명)", "c8a": "19220", "c8m": "카카오페이", "mg1w": "1차", "mg1d": "9월", "mg1n": "가고 싶은 곳 · 하고 싶은 것 5개씩", "mg2w": "2차", "mg2d": "10월 초", "mg2n": "일정 짜기 · 예약할 것 정하기", "mg3w": "3차", "mg3d": "10/21 (화)", "mg3n": "디즈니랜드 정하기 · 예약 재확인 · 촬영 논의", "mg4w": "최종", "mg4d": "11/7 (금)", "mg4n": "환전 · 공금 전달 · 최종 점검", "wl1p": "다 같이", "wl1g": "스시노미도리 시부야점", "wl1m": "1일차 점심 · 마크시티 4층", "wl2p": "다 같이", "wl2g": "카멜백 — 라떼 · 커피", "wl2m": "요요기", "wl3p": "다 같이", "wl3g": "나타 데 크리스티아노 — 에그타르트", "wl3m": "요요기", "wl4p": "다 같이", "wl4g": "365일 — 빵집", "wl4m": "요요기", "wl5p": "정항아", "wl5g": "Equal — 치즈케이크", "wl5m": "강추한 곳인데 목요일부터 휴무라 못 감", "wl6p": "다 같이", "wl6g": "사보 오구노 시부야 — 복숭아 빙수", "wl6m": "예약했는데 못 감", "wl7p": "다 같이", "wl7g": "벨츠 — 케이크 전문점", "wl7m": "못 감", "wl8p": "다 같이", "wl8g": "시부야 스카이 — 야경", "wl8m": "티켓 실패해서 못 감", "wl9p": "다 같이", "wl9g": "cheese cake Johann", "wl9m": "2일차 나카메구로", "wl10p": "다 같이", "wl10g": "마츠노스케 뉴욕", "wl10m": "애플파이와 치즈케이크", "wl11p": "다 같이", "wl11g": "Lesolca — 고르곤졸라 치즈케이크", "wl11m": "긴자", "wl12p": "다 같이", "wl12g": "스타벅스 긴자 마로니에토오리점", "wl12m": "말차를 맷돌로 가는 곳", "wl13p": "다 같이", "wl13g": "히가시긴자 혼텐", "wl13m": "말차 코스 · 예약 15:30", "wl14p": "다 같이", "wl14g": "이토야 문구점", "wl14m": "대형 문구점 구경", "wl15p": "다 같이", "wl15g": "라 테이블 드 조엘 로부숑", "wl15m": "미슐랭 1스타 · 3일차 저녁", "wl16p": "다 같이", "wl16g": "네즈 미술관", "wl16m": "4일차 오픈런", "wl17p": "다 같이", "wl17g": "오모테산도 힐즈 · 블루보틀", "wl17m": "4일차"}, "2026": {"w1": "협력으로 만드는 진짜 오래 팔 수 있는 카페스이의 그것", "w2": "후쿠오카 · 26.11.9~11 (월~수) 2박 3일", "w3": "4명 / 하카타역 근처 · 1-chōme-22-6 Hakata Ekimae, Fukuoka 812-0011 (에어비앤비 예약 완료)", "w4": "아침 10만 + 점심 10만 + 저녁 10만 = 교통비 포함 총 80만원 · 회비 납부일은 2차 회의에서 정함 (엄마에게 송금)", "w5": "9월 안으로 구매 + 여행자보험 같이 등록", "w6": "총 3번 + 최종 — 1차 8/17(월) 끝 · 2차 9/24(목) · 3차 10/9(금) 퇴근 후 1시간 · 최종 11/7(토) 퇴근 후 20~30분 최종 점검", "w10": "사장님 · 정항아 · 박혜빈", "w11": "이해선", "w12": "정항아", "w13": "사장님 (+ 짐 배송 알아보기 · 델리백 문의)", "w14": "박혜빈 (타임키퍼 · 일정체크 · 길찾기 · 우버)", "d1date": "2026-11-09", "d1t1": "5:30", "d1p1": "김해공항 집결", "d1m1": "여권 · 환전 · 보험 · 보조배터리 최종확인 (수하물 대표: 사장님) · 짐 갯수 체크 · 비짓재팬", "d1p2": "체크인 + 짐 붙이기", "d1t3": "8:30", "d1p3": "후쿠오카 공항 도착", "d1m3": "입국 후 짐 찾고 택시로 하카타역 이동", "d1p4": "로손 편의점", "d1m4": "자양강장제 + 샌드위치", "d1t5": "9:30", "d1p5": "하카타역 코인락커에 짐 맡기기", "d1m5": "각자 1군데씩 찾아서 넣기", "d1t6": "10:00", "d1p6": "다코멧카", "d1m6": "아침 겸 대표 빵 구매 ⭐ 보는 순간 사고 싶게 만드는 매장 — 고객 동선 · 진열 높이·밀도 · 시즐감 · 생산 모습 노출 · 여러 개 집게 만드는 방식", "d1t7": "11:00", "d1p7": "모모토세 오픈런", "d1m7": "나폴레옹 파이 · 제철 케이크 ⭐ 카페스이와 가장 직접 비교 — 제철과일 · 생크림·시트·과일 비율 · 크기·가격 · 쇼케이스 · 계절 교체 방법", "d1t8": "12:30", "d1p8": "개별 벤치마킹 미션 · 자유시간", "d1m8": "각자 3~4곳 (점심·커피 포함) · 1인 최대 20만원 · 영수증 보관 ⭐ ①왜 골랐나 ②대표제품 ③가격 ④포장 ⑤카페스이 적용점 — 사진·메모 (모여서 발표) · 서로 다른 매장 보기", "d1t9": "18:30", "d1p9": "하카타역 집합", "d1m9": "저녁에 같이 먹을 음식·디저트 가져오기 · 영수증 + 구매제품 확인", "d1t10": "19:00", "d1p10": "숙소로 이동 · 짐 풀기", "d1m10": "가는 길에 음료·물 사가기", "d1t11": "19:30", "d1p11": "저녁 + 디저트 리뷰", "d1m11": "각자 가져온 제품 펼쳐놓고 ⭐ BEST 1~2 / 별로였던 것 1 / 카페스이에 적용하고 싶은 것 1 발표", "d1t12": "20:30", "d1p12": "돈키호테 쇼핑", "d1m12": "개인 쇼핑 · 미션 종료 후 편하게", "d1t13": "21:00", "d1p13": "숙소 근처 이자카야", "d1m13": "가볍게 한잔", "d1t14": "23:00", "d1p14": "취침", "d2date": "2026-11-10", "d2t1": "7:00", "d2p1": "기상", "d2m1": "2일차 주제 — 잘되는 가게는 어떻게 더 많이 사고, 더 오래 머물고, 다시 오게 만드는가?", "d2t2": "8:30", "d2p2": "숙소 출발", "d2t3": "9:00", "d2p3": "빵스톡 (텐진)", "d2m3": "각자 2~3개 ⭐ 많은 종류를 팔면서도 강한 가게 — 빵 차별화 · 진열 · 대표제품 · 여러 개 사게 만드는 구성 · 포장 · 직원 동선", "d2t4": "10:30", "d2p4": "하카타역 · 백화점 지하 식품관", "d2m4": "디저트·베이커리·선물코너 ⭐ 선물상품 관점 — 4·6·8·10개입 · 가격 · 박스 · 쇼핑백 · 낱개포장 · 시즌 한정 · 계산대 주변", "d2p5": "하카타역 특산물 선물샵 투어", "d2m5": "⭐ 6·8·10개입 구성 · 박스 · 쇼핑백 · 가격 · 시즌 패키지 · 답례품", "d2t6": "14:00", "d2p6": "점심식사", "d2t7": "15:00", "d2p7": "르브레통", "d2m7": "갈레트 · 버터케이크 · 구움과자 ⭐ 한 가지 정체성을 강하게 만드는 법 — 프랑스 콘셉트의 일관성 · 카페스이의 로컬·일본 감성과 비교", "d2t8": "17:00", "d2p8": "숙소 들르기", "d2m8": "구매제품 정리 · 잠깐 휴식", "d2t9": "17:30", "d2p9": "메이지공원 (피자집)", "d2m9": "4명 저녁 ⭐ 공원+식음 매장의 연결 · 공간을 목적지화하는 방법 · 로컬 식재료 활용", "d2t10": "19:30", "d2p10": "사우나", "d2m10": "2일차 공식 일정 종료", "d2t11": "21:00", "d2p11": "숙소 이동", "d2m11": "가는 길에 마실 것", "d2t12": "23:00", "d2p12": "취침", "d3date": "2026-11-11", "d3t1": "7:00", "d3p1": "기상 · 짐 최종 정리", "d3m1": "3일차 주제 — 오래 장사하면서 더 성장하기 위해 지킬 것과 바꿀 것 · 구매제품·영수증·개인 짐 확인", "d3t2": "8:00", "d3p2": "체크아웃", "d3t3": "9:00", "d3p3": "하카타역 짐 배송", "d3m3": "공항으로 바로 배송 · 항공사 말하고 대표자 사장님 · 캐리어 4개", "d3t4": "10:00", "d3p4": "쿠루미 오픈런", "d3m4": "계절 케이크 · 쇼트케이크 ⭐ 동네에서 오래 팔리는 케이크숍 — 계절/스테디 비율 · 크기·가격 · 진열량 · 포장 · 단골 반복구매 제품", "d3t5": "11:00", "d3p5": "자크오호리", "d3m5": "걸어서 이동 · 케이크 + 구움과자 ⭐ 클래식을 오래 파는 힘 — 대표상품 · 고급스러워 보이는 이유 · 마감 · 구움과자 구성 · 선물상품", "d3t6": "12:00", "d3p6": "하나노키 (오호리공원 프렌치)", "d3m6": "마지막 메인 식사 ⭐ 입장 → 응대 → 메뉴설명 → 식기 → 플레이팅 → 제공간격 → 디저트 → 계산 → 배웅까지 전체 경험 보기", "d3t7": "14:00", "d3p7": "공항으로 이동", "d3p8": "면세점 선물세트 마지막 구경", "d3m8": "⭐ 6·8·10개입 · 가격대 · 박스 · 쇼핑백 · 시즌 패키지 · 유통기한 · 개별포장", "d3p9": "공항에서 저녁", "d3t10": "16:00", "d3p10": "한국으로 이동", "d3m10": "⭐ 각자 워크샵 후기 3줄 이상 텔레그램에 (깨달은 것 + 카페스이 적용 + 개인적 변화)", "d3t11": "17:05", "d3p11": "김해공항 도착 · 워크샵 종료", "mg1c": 1, "mg1w": "1차", "mg1d": "8/17 (월) 17:30", "mg1n": "각자 가고 싶은 것 · 하고 싶은 것 5개씩 / 숏츠 3 · 롱폼 1 (엄마·사장님·항아님·혜빈님)", "mg2w": "2차", "mg2d": "9/24 (목) 17:30", "mg2n": "회비 납부일 · 비행기표 공유 · 워크샵 질문 정하기 · 식사 · 짐 배송 (항아님·사장님·혜빈님)", "mg3w": "3차", "mg3d": "10/9 (금)", "mg3n": "퇴근 후 1시간 · 항아님 · 사장님 · 혜빈님", "mg4w": "최종", "mg4d": "11/7 (토)", "mg4n": "퇴근 후 20~30분 · 최종 점검 및 체크 (엄마·사장님·항아님·혜빈님)", "wl1p": "사장님", "wl1g": "프렌치레스토랑 런치", "wl1m": "하고 싶은 것 · 사우나 · 서점 · 그릇투어도", "wl2p": "사장님", "wl2g": "아맘다코탄", "wl2m": "오전 8시~5시 · 쉬는 날 없음", "wl3p": "사장님", "wl3g": "오미야게 샵 (하카타역)", "wl3m": "답례품 구경", "wl4p": "사장님", "wl4g": "메이지공원 투어", "wl5p": "사장님", "wl5g": "테이크아웃 디저트샵", "wl5m": "뭘 많이 사가는지 보기", "wl6p": "이해선", "wl6g": "온천 · 사우나", "wl6m": "맛있는 것도", "wl7p": "정항아", "wl7g": "르브레통 — 갈레트 + 쁘티케이크", "wl7m": "1순위 · 수요일 휴무 · 11시~7시", "wl8p": "정항아", "wl8g": "모모토세 — 밀푀유", "wl8m": "1시 전 품절, 오픈런 · 월요일 휴무 · 11시~7시", "wl9p": "정항아", "wl9g": "쿠루미 — 케이크샵", "wl9m": "월요일 휴무 · 10시~7시 · 오호리 공원역 근처", "wl10p": "정항아", "wl10g": "HOC — 치즈케이크", "wl10m": "10시~5시 · 쉬는 날 없음 · 텐진에서 좀 떨어짐", "wl11p": "정항아", "wl11g": "아베키 — 치즈케이크", "wl12p": "정항아", "wl12g": "메이카페 — 특이한 빙수", "wl12m": "2순위", "wl13p": "정항아", "wl13g": "온천 · 프렌치 식사 · 사봉 바디워시 · 꼼데", "wl13m": "하고 싶은 것", "wl14p": "박혜빈", "wl14g": "빵스톡 — 바게트", "wl14m": "1순위 · 오전 8시~7시 · 월요일 휴무", "wl15p": "박혜빈", "wl15g": "파티스리 조르주 마르소 — 파르페 · 케이크", "wl15m": "10시~7시 · 월 · 화 휴무", "wl16p": "박혜빈", "wl16g": "자크오호리 — 구움과자 + 케이크", "wl16m": "10시~오후 4시 · 월 · 화 휴무", "wl17p": "박혜빈", "wl17g": "Dig inn — 베이글 샌드위치", "wl18p": "박혜빈", "wl18g": "Aimai — 힙한 커피집", "wl19p": "박혜빈", "wl19g": "브런치 · 돈키호테 · 편의점", "wl19m": "하고 싶은 것", "wl20p": "다 같이", "wl20g": "다코멧카 · 폴폴베이커리", "wl20m": "1일차 아침", "wl21p": "다 같이", "wl21g": "하나노키 — 프렌치 (오호리공원)", "wl21m": "3일차 점심 · 예약"}};
    // 노션 「전체 워크샵」에서 옮겨 온 회의 내용 · 참고 자료 (해마다 다르다)
    var MEET = {
      "2025": [
        { t: "1차 · 2차 회의", d: "9월 ~ 10월 초", h: "<p>총 4번 회의 — 항아님과 일정도 짜고, 마지막 확인도 함.</p><ul><li>가고 싶은 곳 · 하고 싶은 것 5개씩</li><li>일정 짜기 · 예약할 것 정하기</li></ul>" },
        { t: "3차 (마지막) 회의", d: "10/21 (화)", h: "<ul><li>디즈니랜드에서 뭐 할지 정확히 하기</li><li>예약한 곳 한 번 더 체크</li><li>촬영 어떻게 할 건지 논의</li><li>추가된 일정이 있으면 변경</li></ul>" },
        { t: "최종 회의", d: "11/7 (금) 오전 9시", h: "<ul><li>환전 금액 다 드리고 정산할 건 하고, 공금 받아서 이해선님께 전달 — <b>100,000엔씩</b></li><li>카페스이 정산 — 히가시긴자 혼텐 예약금 + 네즈미술관 티켓비 <b>20,500엔</b> (받아야 하는 돈)</li><li>카페스이가 먼저 결제한 것 — 항공권 · 숙박비 · 프렌치 자리값 · 샤브샤브 예약시스템비 · 디즈니랜드 티켓 · 여행자보험</li><li>11/6 온라인 셀프예약 서비스 등록 (여권 제출)</li></ul>" },
        { t: "다녀와서 피드백", d: "11/12 (수) 마지막 밤 · 숙소", h: "<p>워크샵 전반 피드백 — 좋았던 것 / 아쉬웠던 점 이야기함.</p>" }
      ],
      "2026": [
        { t: "1차 회의", d: "8/17 (월) 17:30 · 엄마 · 사장님 · 항아님 · 혜빈님 · 끝남", h:
          "<p><b>각자 가고 싶은 것 + 하고 싶은 것 5개씩</b> · 숏츠 3개 · 롱폼 1개</p>" +
          "<table class='wsref'><tr><th>누가</th><th>하고 싶은 것</th><th>가고 싶은 곳</th><th>메모</th></tr>" +
          "<tr><td>사장님</td><td>프렌치레스토랑 런치 · 사우나 · 서점 · 그릇투어 · 테이크아웃 디저트샵 (뭘 많이 사가는지)</td><td>아맘다코탄 · 오미야게 샵(하카타역) · 메이지공원 투어</td><td>아맘다코탄 오전 8~5시 · 쉬는 날 없음</td></tr>" +
          "<tr><td>엄마 (이해선)</td><td>온천 · 사우나 · 맛있는 것</td><td></td><td></td></tr>" +
          "<tr><td>항아님</td><td>온천 · 프렌치 식사 · 사봉 바디워시 · 꼼데</td><td>HOC(치즈케이크) · 아베키(치즈케이크) · <b>쿠루미(케이크샵)</b> · <b>모모토세(밀푀유, 1시 전 품절 오픈런)</b> · 메이카페(특이한 빙수, 2순위) · <b>르브레통(갈레트+쁘티케이크, 1순위)</b></td><td>HOC 10~5시 쉬는 날 없음, 텐진에서 떨어짐 / 쿠루미 월 휴무 10~7시 오호리 공원역 / 모모토세 월 휴무 11~7시 / 르브레통 수 휴무 11~7시</td></tr>" +
          "<tr><td>혜빈님</td><td>브런치 · 돈키호테 · 편의점</td><td><b>빵스톡(바게트, 1순위)</b> · Dig inn(베이글 샌드위치) · <b>파티스리 조르주 마르소(파르페·케이크)</b> · Aimai(힙한 커피) · <b>자크오호리(구움과자+케이크)</b></td><td>빵스톡 8~7시 월 휴무 / 조르주 마르소 10~7시 월·화 휴무 / 자크오호리 10~4시 월·화 휴무</td></tr></table>" },
        { t: "2차 회의", d: "9/24 (목) 17:30 · 항아님 · 사장님 · 혜빈님", h:
          "<p><b>안건</b></p><ul><li>회비 언제까지 납부할지 정하기 (엄마에게 송금)</li><li>9월까지 비행기표 끊어서 공유하기</li><li>중간중간 식사를 뭘 하면 좋을지</li><li>짐 배송 가능 여부 확인 (델리백에 문의해 둠) — 9일(월) 후쿠오카 공항 → 숙소 / 11일(수) 숙소 → 공항</li></ul>" +
          "<p><b>이번 워크샵의 질문</b></p><ul><li><b>1일차 발견</b> → 나는 무엇을 좋다고 생각하는가?</li><li><b>2일차 분석</b> → 잘되는 가게는 왜 잘되는가?</li><li><b>3일차 적용</b> → 우리는 무엇을 지키고, 무엇을 바꾸고, 나는 무엇을 할 것인가?</li></ul>" +
          "<p class='wsq'>마지막 날(한국 가는 날) 각자 작성해서 공유합니다. 3일간 보고, 먹고, 느낀 것을 바탕으로 각자의 생각을 적고 함께 나눕니다. 정답은 없습니다. 서로의 생각에서 카페스이의 다음 방향을 찾아봅니다.</p>" +
          "<table class='wsref'><tr><th>질문</th><th>보는 이유</th></tr><tr><td>① 카페스이가 앞으로도 절대 잃지 않았으면 하는 것은?</td><td>우리가 지켜야 할 정체성</td></tr><tr><td>② 이번 여행에서 보고 카페스이에 꼭 가져오고 싶은 것은?</td><td>실제 적용</td></tr><tr><td>③ 카페스이가 더 오래가기 위해 바꿨으면 하는 것은?</td><td>직원 관점의 개선점</td></tr><tr><td>④ 내가 그 변화에서 할 수 있는 역할은 무엇인가?</td><td>'사장님이 바꿔주세요'가 아니라 협력으로 연결</td></tr></table>" },
        { t: "3차 회의", d: "10/9 (금) 퇴근 후 1시간 · 항아님 · 사장님 · 혜빈님", h: "<p>예정 — 아직 회의 전입니다. 정한 것을 아래 칸에 적어 두세요.</p>" },
        { t: "최종 회의", d: "11/7 (토) 퇴근 후 20~30분 · 엄마 · 사장님 · 항아님 · 혜빈님", h: "<p>최종 점검 및 체크 — 예약 캡처 · 회비 · 환전 · 역할 · 짐 배송 확인.</p>" }
      ]
    };
    var REF = {
      "2025": "<h4>예약할 것들 · 결제 기록</h4><ul><li>숙소 (에어비앤비) · 비행기 티켓 (투어비스)</li><li>저녁 프렌치 레스토랑 — 3명 13,800엔짜리로 예약 완료 (자리값 200엔 · 민지 결제)</li><li>샤브샤브집 — 10/21 예약시스템 이용료 12,789원 (자리만 · 민지 결제)</li><li>디즈니랜드 원데이권 — 10/21 클룩 255,000원 결제 · 어플에 입장권 등록 (항아 · 엄마) · 아이디 연결</li><li>시부야 스카이 — 클룩 예약 실패 (야경) → 가서 당일 결제 해보기</li><li>여행자보험 — 카카오에서 가입 19,220원 (민지 결제)</li><li>네즈 미술관 — 11/4 티켓팅 완료 4,500엔 (45,000원 삼성카드)</li><li>히가시긴자 혼텐 — 15:30 예약 · 각각 1자리씩 다른 걸로 · 사업자카드 16만원 (받아야 하는 돈)</li><li>아이폰에 교통카드 등록 (각자)</li><li>항아님 디즈니랜드 집중 공략 — 푸의 허니헌트 · 몬스터주식회사 (줄서기 앱 무료) / 미녀와야수 · 스플래시 마운틴 (유료 DPA)</li></ul>" +
        "<h4>현지 지출 (노션 기록)</h4><table class='wsref'><tr><th>날</th><th>주요 지출</th><th>합계</th></tr>" +
        "<tr><td>회비</td><td>100,000엔 + 100,000엔 + 79,500엔</td><td>279,500엔</td></tr>" +
        "<tr><td>11/10 1일차</td><td>스이카 충전 30,000 · NEX 9,750 · 점심 스시미도리 13,970 · 카멜백 2,793 · 에타 600 · 슈퍼 1,733 · 긴급여권비+간식 10,000 등</td><td>92,100엔</td></tr>" +
        "<tr><td>11/11 2일차</td><td>고르곤졸라 치케 2,700 · 스타벅스 말차 1,453 + 3,780 · 택시 2,500 · 샤브샤브 19,900 등</td><td>31,569엔 (남은 180,091엔)</td></tr>" +
        "<tr><td>11/12 3일차</td><td>아침 카레 3,050 · DPA 6,000 + 4,500 · 간식 2,550 · 각자 환급 20,000×3 · 치즈케이크 5,913 · 테판야끼 코스 65,400 등</td><td>148,413엔 (잔액 31,678엔)</td></tr>" +
        "<tr><td>11/13 4일차</td><td>택시 900 + 800 · 모츠나베 6,235 · NEX 9,750</td><td>18,685엔 (12,993엔 남음 → 인당 4,300엔 환급)</td></tr>" +
        "<tr><td>3일간 총 경비</td><td></td><td><b>290,767엔</b></td></tr></table>",
      "2026": "<h4>예약할 것들</h4><ul><li>숙소 — 에어비앤비 예약 완료 (하카타역 근처)</li><li>비행기표 + 여행자보험 — 9월 중 같이 등록</li><li>프렌치 레스토랑 하나노키 (오호리공원) — 3일차 점심 예약</li><li>빵집 중 예약되는 곳 있으면 예약</li><li>짐 배송 — 델리백 문의 (9일 공항→숙소 / 11일 숙소→공항)</li></ul>" +
        "<h4>동선 메모</h4><ul><li>오호리 공원 쪽 — 자크 오호리점 · 쿠루미 · 아맘다코탄</li><li>모모토세 — 아베키</li><li>메이카페 — 파티스리 조르주 마르소 와타나베도리 본점 · 폴폴베이커리</li></ul>" +
        "<h4>경비 산출 (2박 3일)</h4><ul><li>아침 10만원 · 점심 10만원 · 저녁 10만원 = 교통비 포함 총 80만원</li><li>1일차 개별 미션 — 1인 최대 20만원 (점심·커피·디저트·저녁거리 포함, 영수증 보관)</li></ul>"
    };
    function renderMeet() {
      var y = String(yearEl.value || "2026");
      var list = MEET[y] || [];
      for (var i = 1; i <= 4; i++) {
        var m = list[i - 1];
        var box = document.getElementById("wsMt" + i);
        if (!box) continue;
        box.hidden = !m;
        if (!m) continue;
        // 고친 내용(mtNt · mtNd · mtNh)이 있으면 그걸 — 노션에서 옮겨 온 글은 처음 모습일 뿐
        var sv = wsStored();
        if (wsEditing !== box) {
          box.querySelector(".wsmtt").textContent = sv["mt" + i + "t"] != null ? sv["mt" + i + "t"] : m.t;
          box.querySelector(".wsmtd").textContent = sv["mt" + i + "d"] != null ? sv["mt" + i + "d"] : m.d;
          box.querySelector(".wsmtnote").innerHTML = sv["mt" + i + "h"] != null ? cleanH(sv["mt" + i + "h"]) : m.h;
        }
        edBtn(box.querySelector(".wsmtb"), box);
      }
      var ref = document.getElementById("wsRef");
      if (ref && wsEditing !== ref) { var sr = wsStored().refh; ref.innerHTML = sr != null ? cleanH(sr) : (REF[y] || "<p class='tnote'>이 해에는 옮겨 온 자료가 없습니다.</p>"); }
      if (ref) edBtn(ref.parentNode, ref);
      paintCards();
    }
    // ── 회의 내용 · 참고 자료 · 지난 워크샵 카드도 고칠 수 있게 (예전엔 코드에 박힌 글이라 안 바뀌었음)
    var wsEditing = null;
    function wsStored() { try { return JSON.parse(localStorage.getItem(key()) || "{}") || {}; } catch (e) { return {}; } }
    function cleanH(h) {   // 붙여 넣은 글의 위험한 태그 · 속성은 뺀다
      var t = document.createElement("div"); t.innerHTML = String(h || "");
      t.querySelectorAll("script,style,iframe,object,embed,link,meta").forEach(function (x) { x.remove(); });
      t.querySelectorAll("*").forEach(function (x) { Array.prototype.slice.call(x.attributes).forEach(function (a) { if (/^on|^style$|^src$|^href$/i.test(a.name) && !/^class$/i.test(a.name)) x.removeAttribute(a.name); }); });
      return t.innerHTML;
    }
    function wsPatch(vals) {
      var o = wsStored(), by = o._by || {}, who = meNow();
      Object.keys(vals).forEach(function (k) { o[k] = vals[k]; if (who) by[k] = who; });
      o._by = by;
      try { localStorage.setItem(key(), JSON.stringify(o)); } catch (e) {}
    }
    function edBtn(host, target) {
      if (!host || host.querySelector(":scope > .wsedit2")) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "wsedit2"; b.textContent = "✏ 이 내용 고치기";
      host.insertBefore(b, host.firstChild);
      b.addEventListener("click", function (e) {
        e.preventDefault();
        var parts = target.id === "wsRef" ? [target] : [target.querySelector(".wsmtt"), target.querySelector(".wsmtd"), target.querySelector(".wsmtnote")];
        if (wsEditing !== target) {
          if (wsEditing) return alert("다른 칸을 고치는 중입니다 — 먼저 「✔ 다 고침」을 눌러 주세요");
          wsEditing = target; if (target.tagName === "DETAILS") target.open = true;
          parts.forEach(function (x) { x.contentEditable = "true"; x.classList.add("wsce"); });
          b.textContent = "✔ 다 고침 (저장)"; b.classList.add("on"); parts[parts.length - 1].focus();
          return;
        }
        parts.forEach(function (x) { x.contentEditable = "false"; x.classList.remove("wsce"); });
        wsEditing = null; b.textContent = "✏ 이 내용 고치기"; b.classList.remove("on");
        if (target.id === "wsRef") wsPatch({ refh: cleanH(target.innerHTML) });
        else { var i = target.id.slice(-1); var v = {}; v["mt" + i + "t"] = parts[0].textContent.trim(); v["mt" + i + "d"] = parts[1].textContent.trim(); v["mt" + i + "h"] = cleanH(parts[2].innerHTML); wsPatch(v); }
        renderMeet();
      });
    }
    // 고치는 중엔 제목을 눌러도 접히지 않게 · 띄어쓰기도 그대로
    document.addEventListener("click", function (e) { var sm = e.target.closest && e.target.closest(".wsmt > summary"); if (sm && wsEditing === sm.parentNode) e.preventDefault(); }, true);
    document.addEventListener("keyup", function (e) { if (wsEditing && e.target.closest && e.target.closest(".wsmt > summary") && (e.key === " " || e.key === "Enter")) e.preventDefault(); }, true);
    // 지난 워크샵 카드 — 그 해에 적어 둔 「정하고 갈 것」(주제 · 가는 곳 · 인원 · 회비)을 그대로 보여준다
    function paintCards() {
      document.querySelectorAll(".wpcard[data-y]").forEach(function (c) {
        var y = c.dataset.y, sd = SEED[y] || {}, o = {};
        try { o = JSON.parse(localStorage.getItem("cafesui.ws." + y) || "{}") || {}; } catch (e) {}
        var g = function (k) { return o[k] != null ? String(o[k]) : (sd[k] != null ? String(sd[k]) : ""); };
        var w1 = g("w1").trim(), w2 = g("w2").trim(), w3 = g("w3").trim(), w4 = g("w4").trim();
        var place = w2.split(/\s*·\s*/)[0], rest = w2.split(/\s*·\s*/).slice(1).join(" · ");
        var ppl = w3.split("/")[0].trim();
        var wpt = c.querySelector(".wpt"), wpm = c.querySelector(".wpm"), wpn = c.querySelector(".wpn"), wph = c.querySelector(".wph");
        if (w1 && wpt) wpt.textContent = w1;
        if ((ppl || rest) && wpm) wpm.textContent = [ppl, rest].filter(Boolean).join(" · ");
        if (w4 && wpn) wpn.textContent = "회비 · 경비: " + w4;
        if (place && wph && wph.firstChild && wph.firstChild.nextSibling && wph.firstChild.nextSibling.nodeType === 3) wph.firstChild.nextSibling.nodeValue = place;
      });
    }
    function key() { return "cafesui.ws." + (yearEl.value || "2026"); }
    var base = {};   // 마지막으로 읽어온 값 — 저장할 때 이것과 다른 칸만 「내가 고친 것」으로 본다
    function snapBase() { ins.forEach(function (el) { base[el.dataset.k] = el.type === "checkbox" ? (el.checked ? 1 : "") : (el.value || ""); }); }
    function load() {
      var data = {};
      try {
        var raw = localStorage.getItem(key());
        if (raw) data = JSON.parse(raw) || {};
      } catch (e) {}
      // 그 해에 적어둔 게 없으면 노션에서 가져온 내용을 깔아준다
      var seed = SEED[yearEl.value] || {};
      Object.keys(seed).forEach(function (k) {
        if (data[k] === undefined) data[k] = seed[k];   // 지운 칸은 그대로 비워둔다
      });
      grow(data);
      var by = data._by || {};
      ins.forEach(function (el) {
        if (el.type === "checkbox") el.checked = !!data[el.dataset.k];
        else { el.value = data[el.dataset.k] || ""; paintBy(el, by[el.dataset.k]); }
      });
      count(); total(); paintMtg();
      if (typeof timetable === "function") timetable();
      renderMeet();
      snapBase();
      wsGrow();
    }
    // 「정하고 갈 것」 · 「역할 나누기」 칸은 글 길이만큼 늘어난다 (한 줄 칸에 잘려 안 보이던 것)
    function wsGrow(el) {
      (el ? [el] : Array.prototype.slice.call(document.querySelectorAll("textarea.wsgrow"))).forEach(function (t) {
        if (!t.offsetParent) return;   // 숨은 탭에선 높이를 못 잰다 — 탭을 열 때 다시
        t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px";
      });
    }
    document.addEventListener("input", function (e) { if (e.target.classList && e.target.classList.contains("wsgrow")) wsGrow(e.target); });
    document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest('.tab[data-p="tp9"]'); if (t) setTimeout(function () { wsGrow(); }, 30); });
    function save() {
      var o = {}, stored = {}, prev = {};
      try { stored = JSON.parse(localStorage.getItem(key()) || "{}") || {}; } catch (e) {}
      prev = stored._by || {};
      var by = {}, me2 = meNow(), changedAny = false;
      var seed0 = SEED[yearEl.value] || {};
      // 저장돼 있는 것(다른 컴퓨터가 고쳤을 수 있음)을 바탕으로, 이 화면에서 건드린 칸만 바꿔 넣는다
      Object.keys(stored).forEach(function (k) { if (k !== "_by") o[k] = stored[k]; });
      Object.keys(prev).forEach(function (k) { by[k] = prev[k]; });
      ins.forEach(function (el) {
        var k = el.dataset.k;
        var cur = el.type === "checkbox" ? (el.checked ? 1 : "") : (el.value || "");
        var touched = !(k in base) || base[k] !== cur;
        if (!touched) { if (el.type !== "checkbox") paintBy(el, by[k]); return; }
        changedAny = true; base[k] = cur;
        if (el.type === "checkbox") { if (el.checked) o[k] = 1; else delete o[k]; delete by[k]; return; }
        if (!String(cur).trim()) {
          // 원래 있던 내용을 지웠으면 「비움」으로 남긴다
          if (seed0[k] !== undefined) o[k] = ""; else delete o[k];
          delete by[k]; return;
        }
        o[k] = cur;
        by[k] = prev[k] || me2 || "";
        paintBy(el, by[k]);
      });
      o._by = by;
      if (changedAny) { try { localStorage.setItem(key(), JSON.stringify(o)); } catch (e) {} }
      count();
    }
    // 다른 컴퓨터에서 바뀐 것 — 지금 적고 있는 칸만 빼고 화면에 바로 반영한다
    window.addEventListener("cs:remote", function (e) {
      var keys = (e.detail && e.detail.keys) || [];
      if (keys.indexOf(key()) < 0) return;
      var a = document.activeElement, keep = (a && ins.indexOf(a) >= 0) ? [a, a.value, base[a.dataset.k]] : null;
      var wasEdit = !!(document.getElementById("wsEdit") && document.getElementById("wsEdit").classList.contains("on"));
      load();
      if (keep) { keep[0].value = keep[1]; base[keep[0].dataset.k] = keep[2]; save(); }
      setEdit(wasEdit);
      groupWish();
    });
    function count() {
      var n = ins.filter(function (el) {
        return el.type === "checkbox" ? el.checked : el.value.trim(); }).length;
      if (msg) msg.textContent = n ? n + "개 작성됨" : "";
    }
    function total() {
      // 11/9 · 「잔액」 줄은 지출이 아님 · 출발 전(원화) 줄은 엔과 따로 더함 (window.__CS_WSROW)
      var sum = 0, any = false, kr = 0;
      document.querySelectorAll(".wstable.cost").forEach(function (t) {
        var s2 = 0, a2 = false, k2 = 0;
        t.querySelectorAll("tbody tr").forEach(function (tr) {
          var r = window.__CS_WSROW(tr); if (!r || r.a == null || r.cur === "bal") return;
          if (r.cur === "krw") { k2 += r.a; kr += r.a; return; }
          s2 += r.a; a2 = true; sum += r.a; any = true;
        });
        var c = t.querySelector(".wstotal"); if (c) c.textContent = (a2 ? "¥" + s2.toLocaleString("ko-KR") : (k2 ? "" : "—")) + (k2 ? (a2 ? " + " : "") + "₩" + k2.toLocaleString("ko-KR") : "");
      });
      totEl.textContent = (any ? "¥" + sum.toLocaleString("ko-KR") : (kr ? "" : "—")) + (kr ? (any ? " + " : "") + "₩" + kr.toLocaleString("ko-KR") : "");
      paintCur();
      try { window.dispatchEvent(new Event("cs:wscost")); } catch (e) {}
      // 일차별 날짜를 제목 옆에
      [1, 2, 3].forEach(function (d) {
        var di = document.querySelector('.wsdin[data-k="d' + d + 'date"]'), h = document.querySelector('.wsdayd[data-cd="' + d + '"]');
        if (h) h.textContent = di && di.value ? di.value.slice(5).replace("-", "/") : "";
      });
    }

    var now = new Date();
    yearEl.value = now.getFullYear();
    load();
    document.querySelectorAll(".wstable.cost tbody tr").forEach(ensureDel);
    setEdit(false);   // 일자별 일정표는 잠근 채로 시작
    groupWish();
    fillNov();
    yearEl.addEventListener("change", function () { load(); fillNov(); });

    // 워크샵은 해마다 11월. 날짜를 안 넣었으면 11월 둘째 주 월요일부터 깔아둔다.
    function fillNov() {
      var y = parseInt(yearEl.value, 10) || now.getFullYear();
      var d = new Date(y, 10, 1);                       // 11월 1일
      d.setDate(1 + ((8 - d.getDay()) % 7) + 7);        // 둘째 주 월요일
      var dates = Array.prototype.slice.call(document.querySelectorAll(".wsdin"));
      var filled = false;
      dates.forEach(function (el, i) {
        if (el.value) return;
        var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
        el.value = x.getFullYear() + "-" +
          String(x.getMonth() + 1).padStart(2, "0") + "-" +
          String(x.getDate()).padStart(2, "0");
        filled = true;
      });
      if (filled) save();   // 열 때마다 통째로 다시 저장하지 않는다 (다른 컴퓨터가 고친 걸 덮어쓰는 사고 방지)
      timetable(); total();
    }
    // 1일차 날짜를 바꾸면 나머지 날도 따라 움직인다
    var firstDate = document.querySelector('.wsdin[data-k="d1date"]');
    if (firstDate) {
      firstDate.addEventListener("change", function () {
        if (!firstDate.value) return;
        var p = firstDate.value.split("-");
        document.querySelectorAll(".wsdin").forEach(function (el, i) {
          if (i === 0) return;
          var x = new Date(+p[0], +p[1] - 1, +p[2] + i);
          el.value = x.getFullYear() + "-" +
            String(x.getMonth() + 1).padStart(2, "0") + "-" +
            String(x.getDate()).padStart(2, "0");
        });
        save();
        timetable();
      });
    }
    ins.forEach(function (el) {
      el.addEventListener(el.type === "checkbox" ? "change" : "input", function () {
        save(); total(); paintMtg();
      });
    });

    // 적는 대로 오른쪽에 타임테이블이 생긴다
    var ttEl = document.getElementById("wsTime");
    var WDN2 = ["일", "월", "화", "수", "목", "금", "토"];
    function esc2(v) {
      return String(v == null ? "" : v).replace(/&/g, "&amp;")
        .replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function pad2(t) {
      var m = String(t).match(/^\s*(\d{1,2})\s*[:.시]?\s*(\d{2})?/);
      if (!m) return null;
      return String(+m[1]).padStart(2, "0") + ":" + (m[2] || "00");
    }
    function timetable() {
      if (!ttEl) return;
      var day = document.querySelector(".wsday:not([hidden])");
      if (!day) return;
      var d = day.dataset.day;
      var dateEl = day.querySelector(".wsdin");
      var head = '<div class="ttday">' + d + "일차</div>";
      if (dateEl && dateEl.value) {
        var p = dateEl.value.split("-");
        var wd = WDN2[new Date(+p[0], +p[1] - 1, +p[2]).getDay()];
        head += '<div class="ttmeta">' + (+p[1]) + "월 " + (+p[2]) + "일 (" + wd + ")</div>";
      } else {
        head += '<div class="ttmeta">날짜를 넣으면 여기 나옵니다</div>';
      }

      var rows = [], last = "", i = 0;
      day.querySelectorAll("tbody tr").forEach(function (tr) {
        var cells = tr.querySelectorAll("input");
        var t = cells[0].value.trim();
        var plan = cells[1].value.trim();
        var memo = cells[2].value.trim();
        if (!plan && !memo) return;
        var key = pad2(t);
        // 「12:30」 다음 줄에 「2:00」처럼 적으면 오후 2시로 본다 (표 순서가 곧 하루 순서)
        if (key && last && key < last) { var hh = +key.slice(0, 2); if (hh < 12) key = String(hh + 12).padStart(2, "0") + key.slice(2); }
        if (key) last = key;
        rows.push({ raw: t, key: key || last || "99:99", i: i++, plan: plan, memo: memo,
                    shown: !!key });
      });
      rows.sort(function (a, b) {
        return a.key < b.key ? -1 : a.key > b.key ? 1 : a.i - b.i;
      });
      if (!rows.length) {
        ttEl.innerHTML = head + '<div class="rpempty">왼쪽에 일정을 적으면' +
          '<br>여기에 시간순으로 정리됩니다</div>';
        return;
      }
      ttEl.innerHTML = head + rows.map(function (r) {
        return '<div class="ttrow"><span class="tttime' + (r.shown ? "" : " none") +
          '">' + (r.shown ? esc2(r.raw) : "·") + "</span>" +
          '<span class="ttbody">' + (r.plan ? "<b>" + esc2(r.plan) + "</b>" : "") +
          (r.memo ? "<span>" + esc2(r.memo) + "</span>" : "") + "</span></div>";
      }).join("");
    }
    ins.forEach(function (el) {
      el.addEventListener("input", timetable);
      el.addEventListener("change", timetable);
    });
    timetable();

    var dtabs = Array.prototype.slice.call(document.querySelectorAll(".wsdtab"));
    // 지난 워크샵 카드를 누르면 그 해로 넘어간다
    document.querySelectorAll(".wpcard").forEach(function (c) {
      c.addEventListener("click", function () {
        yearEl.value = c.dataset.y;
        load(); fillNov(); timetable(); setEdit(false); groupWish();
        document.querySelectorAll(".wpcard").forEach(function (o) {
          o.setAttribute("aria-pressed", String(o === c));
        });
        if (msg) msg.textContent = c.dataset.y + "년 워크샵을 열었습니다";
        var head = yearEl.closest(".lgbar");
        if (head) head.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    dtabs.forEach(function (t) {
      t.addEventListener("click", function () {
        dtabs.forEach(function (o) {
          var on = o === t;
          o.setAttribute("aria-selected", String(on));
          var p = document.getElementById(o.dataset.d);
          if (p) p.hidden = !on;
        });
        timetable();
      });
    });
  })();

  // 일하는 자세 — 기본은 간략, 눌러서 전체
  (function () {
    var grid = document.getElementById("prinGrid");
    var btn = document.getElementById("prinMore");
    if (!grid || !btn) return;
    grid.querySelectorAll(".pcard").forEach(function (c) {
      if (c.querySelectorAll("li:nth-child(n+3):not(.pk)").length) c.classList.add("more");
    });
    btn.addEventListener("click", function () {
      var brief = grid.classList.toggle("brief");
      btn.textContent = brief ? "자세히 보기" : "간략히";
    });
  })();

  // 연간 캘린더 — 해마다 요일이 바뀌니 열 때마다 다시 그린다.
  //                일정도 그 자리에서 고칠 수 있다.
  (function () {
    var grid = document.getElementById("yyGrid");
    var tabsEl = document.getElementById("ycTabs");
    var wrap = document.getElementById("ycWrap");
    if (!grid || !tabsEl || !wrap) return;

    var BASE = [{"id":20,"m":1,"d":10,"t":"겨울 감귤류 라인","a":"천혜향·한라봉·귤 요거트 케이크 구간. 딸기와 함께 겨울 주력.","c":"fruit"},{"id":60,"m":1,"d":25,"t":"발렌타인데이 준비 회의","a":"컨셉·케이크 디자인 회의. 딸기 생크림 하트 사진 촬영. 이름텍 제작.","c":"event"},{"id":61,"m":2,"d":14,"t":"발렌타인데이","a":"네이버 플레이스 발렌타인 노출. 케이크 이름텍 세팅.","c":"event"},{"id":1,"m":3,"d":1,"t":"빙수 개발 시작","a":"올해 빙수 라인업 정하기. 작년 판매량(토마토>옥수수>우유 순) 보고 뺄 것/넣을 것 결정. 제빙기 청소·점검.","c":"bingsu"},{"id":21,"m":3,"d":1,"t":"딸기 마무리 준비","a":"딸기 시즌 후반. 공판장 상황 보며 입고량 조절. 딸기 케이크 예약 마감 시점 정하기.","c":"fruit"},{"id":62,"m":3,"d":1,"t":"화이트데이 준비","a":"컨셉 회의 → 세트 구성 → 프린트해서 매장 게시.","c":"event"},{"id":63,"m":3,"d":14,"t":"화이트데이","a":"세트 판매. 딸기·꽃 픽업 일정 확인.","c":"event"},{"id":2,"m":4,"d":1,"t":"빙수 세미 테스트","a":"레시피 1차 테스트. 맛 잡기.","c":"bingsu"},{"id":3,"m":4,"d":4,"t":"빙수 최종 테스트","a":"레시피·디자인·사진 전부 확정. 이날 사진까지 다 찍어야 메뉴판 작업이 5월 전에 끝난다.","c":"bingsu"},{"id":4,"m":4,"d":20,"t":"빙수 메뉴판·가격표·포스터 준비","a":"아이패드 메뉴판, 프린트 메뉴판, 가격표, 포스터, 배민·쿠팡 상품등록까지 미리. 1인용/2인용 구분해서 작업.","c":"bingsu"},{"id":80,"m":4,"d":25,"t":"망고꽃다발 준비 — 자재 작업","a":"프릴 재단(한판 사이즈 + 반짝 사이즈), PET 띠지 작업. 꽃다발은 만드는 데 시간이 오래 걸리니 자재를 미리 다 잘라둬야 당일 작업이 밀리지 않는다.","c":"menu"},{"id":5,"m":5,"d":1,"t":"빙수 판매 시작","a":"영업시간 11:00-18:30 로 전환. 우유베이스·토마토소스 프렙 시작. 빙수 나오는 시간 SNS 업로드.","c":"bingsu"},{"id":81,"m":5,"d":1,"t":"망고꽃다발 판매 시작 · 전사 목표","a":"전사 목표를 잡고 시작한다. 기준: 한판 80개 + 미니 50개 = 총 130개.\n인스타그램에 계속 올린다(될 때까지). 어버이날·스승의날 수요와 겹친다.","c":"menu"},{"id":64,"m":5,"d":5,"t":"어린이날","a":"케이크 주문 소폭 발생. 가족 단위 방문 대비.","c":"event"},{"id":65,"m":5,"d":8,"t":"어버이날","a":"카네이션 픽·선물세트 수요. 꽃다발 케이크 준비.","c":"event"},{"id":22,"m":5,"d":15,"t":"멜론(허니듀) 시작","a":"멜론 케이크 출시. 거래처가 허니듀로 바꿔서 나올 수 있으니 입고 시 품종 확인.","c":"fruit"},{"id":6,"m":6,"d":1,"t":"빙수 성수기 진입","a":"판매량 피크 구간. 매일 6~10개. 재료 재고 넉넉히. 3인 체제 유지.","c":"bingsu"},{"id":23,"m":6,"d":1,"t":"초당옥수수 시작","a":"초당옥수수 케이크 시작. 삶고 알 떼는 작업 시간을 미리 잡아둘 것.","c":"fruit"},{"id":82,"m":6,"d":30,"t":"망고꽃다발 마무리 · 다음 과일 판단","a":"꽃다발 끝나갈 때 복숭아를 당길지 멜론을 당길지 결정한다.","c":"menu"},{"id":24,"m":7,"d":1,"t":"복숭아 시작","a":"복숭아 조림 작업 시간이 길어서 케이크 작업이 밀린다. 작업 순서 미리 조정할 것.","c":"fruit"},{"id":25,"m":8,"d":1,"t":"무화과·샤인머스캣 시작","a":"무화과는 일 6개로 고정 생산. 나머지는 잘 나가는 것 추가생산.","c":"fruit"},{"id":28,"m":8,"d":15,"t":"초당옥수수 종료 · 밤 준비","a":"초당옥수수는 8월 중순에 끝난다. 이때부터 밤타르트 필링을 미리 만들어 두고 9월 밤 라인으로 넘어간다.","c":"fruit"},{"id":26,"m":9,"d":15,"t":"복숭아 종료","a":"복숭아는 9월 중순까지. 이후 재고 남기지 말 것.","c":"fruit"},{"id":90,"m":9,"d":15,"t":"⚠ 무화과 9월에 끝내지 말기","a":"거래처에서 끝났다고 해도 쿠팡에 있으면 계속 팔기. 10월 중순까지 이어 간다 (26년엔 10월 중후반까지 갈 수 있었음).","c":"fruit"},{"id":27,"m":10,"d":15,"t":"무화과 마무리 (10월 중순)","a":"⚠ 거래처에서 끝났다고 해도 쿠팡에 있으면 계속 판다 — 9월 중순에 끝내지 말기 (26년엔 10월 중후반까지 갔음). 쿠팡에도 없을 때 소진하고 메뉴에서 내리기. 샤인머스캣은 12월까지 이어간다.","c":"fruit"},{"id":66,"m":11,"d":1,"t":"수능 선물 준비","a":"수능 선물 문의가 들어온다. 딸기 미리 수량 확보. 인스타에 안내.","c":"event"},{"id":29,"m":11,"d":10,"t":"첫딸기 시즌 시작","a":"11월 10~20일 사이에 첫 딸기가 들어온다. 공판장 상황 보며 수량 확보. 수능 선물 수요와 크리스마스 예약이 겹치는 시기.","c":"fruit"},{"id":67,"m":11,"d":25,"t":"크리스마스 케이크 예약 오픈","a":"12/1 네이버 마케팅 메시지 발송(크리스마스 케이크 안내). 예약 디데이 마감일 정해서 공지.","c":"event"},{"id":68,"m":12,"d":22,"t":"크리스마스 피크 주간 (12/22~25)","a":"1년 중 가장 바쁜 나흘. 예약 픽업을 시간대별로 쪼개서 정리하고 인력을 추가 배치한다. 딸기·생크림·시트를 넉넉히 확보하고, 당일 현장 판매분도 남겨둘 것.","c":"event"},{"id":69,"m":12,"d":26,"t":"망년회 · 신년회 주간 (12/26~31)","a":"단체 예약과 모임용 케이크 주문이 들어오는 구간. 단체 문의를 미리 받아두고 생산량을 잡는다. 직원 회식·휴무 일정도 이 주에 정한다.","c":"event"}];
    var WEA = {"1":["한파","가장 추운 달. 매장 방문이 줄고 배달·택배 비중이 올라간다. 딸기·감귤류가 주력."],"2":["늦추위","아직 춥다. 설날·발렌타인으로 예약이 몰리는 달."],"3":["풀리기 시작","★ 딸기가 마무리로 가고 빙수 개발을 시작하는 기점. 제빙기 점검도 지금."],"4":["따뜻해짐","손님이 늘기 시작. 빙수 테스트·메뉴판·사진 작업하기 좋은 시기."],"5":["더워지기 시작","★ 빙수를 여는 기점. 영업시간을 11:00–18:30 으로 바꾼다."],"6":["장마","★ 비 오는 날은 빙수가 뚝 떨어진다. 날씨 보고 망고·재료 발주량을 줄일 것."],"7":["본격 더위","빙수 성수기. 매일 6~10개씩 나간다. 재료가 끊기지 않게."],"8":["폭염","★ 더위에 체리가 물러 못 쓴다. 8/10 전후로 체리를 내린다. 샤인머스캣·무화과 시작."],"9":["한풀 꺾임","★ 낮엔 아직 덥지만 빙수가 떨어진다. 추석 지나면 급감 — 재료 소진 맞춰 마무리."],"10":["선선함","케이크 판매가 회복된다. 밤 라인으로 넘어가되 샤인머스캣은 계속."],"11":["쌀쌀해짐","★ 첫딸기가 10~20일 사이에 들어온다. 수능·크리스마스 예약이 겹치니 수량을 미리 확보."],"12":["추위","★ 1년 중 가장 바쁜 달. 12/22~25 크리스마스 피크, 12/26~31 망년회·신년회. 배달이 늘고 매장은 예약 위주로 돌아간다."]};
    var SEA = {"1":"겨울","2":"겨울","3":"봄","4":"봄","5":"봄","6":"여름","7":"여름","8":"여름","9":"가을","10":"가을","11":"겨울","12":"겨울"};
    var HOL = {"1":"설날","2":"설날","9":"추석","10":"추석"};
    var CATS = {"bingsu":["c-bing","빙수"],"fruit":["c-fruit","과일"],"holiday":["c-hol","명절"],"giftset":["c-gift","선물세트"],"event":["c-ev","기념일"],"order":["c-ord","발주·관리"],"menu":["c-menu","메뉴"],"memo":["c-memo","메모·예약"],"log":["c-log","마감 일지"]};
    var ORDER = ["bingsu", "fruit", "menu", "event", "giftset", "order", "holiday"];
    var WDN = ["일", "월", "화", "수", "목", "금", "토"];
    var KEY = "cafesui.annual";
    var st = { edits: {}, adds: [] };
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var p = JSON.parse(raw) || {};
        st.edits = p.edits || {}; st.adds = p.adds || [];
      }
    } catch (e) {}
    function save() {
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
    }
    function esc(v) {
      return String(v == null ? "" : v).replace(/&/g, "&amp;")
        .replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    var now = new Date();
    var TM = now.getMonth() + 1, TY = now.getFullYear();
    function yearOf(m) { return m >= TM ? TY : TY + 1; }
    var cur = TM;

    // 기본 일정 + 고친 것 + 새로 넣은 것
    function list() {
      var out = [];
      BASE.forEach(function (e) {
        var ed = st.edits[e.id];
        if (ed && ed.del) return;
        out.push(ed ? { id: e.id, m: ed.m || e.m, d: ed.d || e.d,
                        t: ed.t != null ? ed.t : e.t,
                        a: ed.a != null ? ed.a : e.a,
                        c: ed.c || e.c, edited: true }
                    : { id: e.id, m: e.m, d: e.d, t: e.t, a: e.a, c: e.c });
      });
      st.adds.forEach(function (e) {
        out.push({ id: e.id, m: e.m, d: e.d, t: e.t, a: e.a, c: e.c,
                   edited: true, mine: true });
      });
      out.sort(function (x, y) { return x.m - y.m || x.d - y.d; });
      return out;
    }
    // 일지 탭 「이달 메모 달력」에 적은 것도 같이 보여준다 (그 해 그 달만)
    function noteItems(m) {
      var out = [], yr = yearOf(m), all = {};
      try { all = JSON.parse(localStorage.getItem("cafesui.daynotes") || "{}"); } catch (e) {}
      Object.keys(all).forEach(function (date) {
        if (date.slice(0, 4) != yr || +date.slice(5, 7) !== m) return;
        (all[date] || []).forEach(function (n, i) {
          out.push({ id: "n:" + date + ":" + i, m: m, d: +date.slice(8, 10), t: (n.imp ? "⭐ " : "") + n.t,
                     a: "일지 메모 달력 · " + (n.by || "") + (n.at ? " " + n.at : ""), c: "memo", note: true });
        });
      });
      // 저장한 마감 일지도 그 날짜에 쌓인다 (📝 · 작성자 · 컴플레인/인계 있으면 표시)
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k.indexOf("cafesui.log.") !== 0) continue;
          var date = k.slice(12);
          if (date.slice(0, 4) != yr || +date.slice(5, 7) !== m) continue;
          var v = JSON.parse(localStorage.getItem(k) || "{}"), f = v.f || {};
          if (!Object.keys(f).length && !v.who) continue;
          var flags = [];
          if (f.lf170) flags.push("컴플레인"); if (f.lf180) flags.push("인계"); if (f.lf162) flags.push("폐기"); if (f.lf164) flags.push("예약");
          var brief = [f.lf170 ? "컴플레인: " + f.lf170 : "", f.lf180 ? "인계: " + f.lf180 : "", f.lf164 ? "내일 예약: " + f.lf164 : "", f.lf151 ? "손님: " + f.lf151 : ""].filter(Boolean).join(" · ");
          out.push({ id: "l:" + date, m: m, d: +date.slice(8, 10), t: "📝 " + (v.who || "일지") + (flags.length ? " · " + flags.join("·") : ""),
                     a: brief || "마감 일지 " + (v.savedAt ? "저장 " + v.savedAt : "작성 중"), c: "log", log: true });
        }
      } catch (e) {}
      return out;
    }
    function ofMonth(m) {
      return list().concat(noteItems(m)).filter(function (e) { return e.m === m; })
        .sort(function (x, y) { return x.d - y.d; });
    }
    function cls(c) { return (CATS[c] || CATS.event)[0]; }
    function kname(c) { return (CATS[c] || CATS.event)[1]; }

    // 1년 한눈에
    function drawYear() {
      var html = "";
      for (var m = 1; m <= 12; m++) {
        var all0 = ofMonth(m);
        var logs = all0.filter(function (e) { return e.log; });
        var items = all0.filter(function (e) { return !e.log; });
        var w = WEA[m] || ["", ""];
        var chips = items.map(function (e) {
          return '<span class="yychip ' + cls(e.c) + (e.edited ? " edited" : "") +
            '"><b>' + e.d + '일</b>' + esc(e.t) + "</span>";
        }).join("") + (logs.length ? '<span class="yychip c-log"><b>📝</b>마감 일지 ' + logs.length + "일</span>" : "");
        html += '<button type="button" class="yycard' + (m === TM ? " now" : "") +
          (w[1].indexOf("★") === 0 ? " key" : "") + '" data-m="' + m + '">' +
          '<span class="yyh"><b>' + m + '월</b><i>' + SEA[m] + "</i>" +
          (HOL[m] ? '<em class="yyhol">' + HOL[m] + "</em>" : "") +
          (m === TM ? '<em class="yynow">이번 달</em>' : "") + "</span>" +
          '<span class="yyw">' + esc(w[0]) + "</span>" +
          (chips ? '<span class="yychips">' + chips + "</span>"
                 : '<span class="yynone">미리 챙길 일 없음</span>') + "</button>";
      }
      grid.innerHTML = html;
      grid.querySelectorAll(".yycard").forEach(function (c) {
        c.addEventListener("click", function () {
          cur = +c.dataset.m; drawTabs(); drawMonth();
          document.getElementById("ycalHead")
            .scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
    }

    function drawTabs() {
      var html = "";
      for (var m = 1; m <= 12; m++) {
        var n = ofMonth(m).filter(function (e) { return !e.log; }).length;
        html += '<button type="button" class="yctab" role="tab" data-m="' + m +
          '" aria-selected="' + (m === cur) + '">' + m + "월<i>" +
          (n || "—") + "</i></button>";
      }
      tabsEl.innerHTML = html;
      tabsEl.querySelectorAll(".yctab").forEach(function (t) {
        t.addEventListener("click", function () {
          cur = +t.dataset.m; drawTabs(); drawMonth(); closeEdit();
        });
      });
    }

    function drawMonth() {
      var m = cur, yr = yearOf(m);
      var items = ofMonth(m);
      var byDay = {};
      items.forEach(function (e) { (byDay[e.d] || (byDay[e.d] = [])).push(e); });

      var first = new Date(yr, m - 1, 1);
      var lead = first.getDay();          // 일요일 시작(10/15 사장님)
      var ndays = new Date(yr, m, 0).getDate();
      var cells = "";
      for (var i = 0; i < lead; i++) cells += '<div class="ycpad"></div>';
      for (var d = 1; d <= ndays; d++) {
        var wd = (new Date(yr, m - 1, d).getDay() + 6) % 7;
        var evs = byDay[d] || [];
        cells += '<div class="yccell' + (wd === 6 ? " sun" : wd === 5 ? " sat" : "") +
          (evs.length ? " has" : "") + '" data-d="' + d + '">' +
          '<span class="ycd">' + d + "</span>" +
          evs.map(function (e) {
            return '<span class="ycev ' + cls(e.c) + (e.edited ? " edited" : "") +
              '" data-id="' + e.id + '">' + esc(e.t) + "</span>";
          }).join("") +
          (evs.length ? "" : '<span class="ycadd">+</span>') + "</div>";
      }

      var w = WEA[m] || ["", ""];
      var star = w[1].indexOf("★") === 0 ? " wkey" : "";
      var items2 = items.filter(function (e) { return !e.log; });
      var detail = items2.length ? items2.map(function (e) {
        return '<div class="item ' + cls(e.c) + '" data-id="' + e.id + '">' +
          '<span class="idate">' + e.m + "/" + e.d + "</span>" +
          '<span class="itop"><span class="ittl">' + esc(e.t) + "</span>" +
          '<span class="itag">' + kname(e.c) + "</span></span>" +
          '<span class="iact">' + esc(e.a) + "</span></div>";
      }).join("") : '<p class="none">이 달에는 미리 챙길 일이 없습니다.</p>';

      wrap.innerHTML =
        '<div class="ycsub">' + yr + "년 " + m + "월 · " + SEA[m] +
          (m === TM ? " · <b>이번 달</b>" : "") + "</div>" +
        '<div class="ycal">' +
          WDN.map(function (x, k) {
            return '<div class="ycw' + (k === 0 || k === 6 ? " s" : "") + '">' + x + "</div>";
          }).join("") + cells + "</div>" +
        (HOL[m] ? '<div class="ycnote hol"><b>' + HOL[m] +
          "</b>음력이라 해마다 날짜가 다릅니다. 그 해 날짜를 확인해서 표시하세요.</div>" : "") +
        '<div class="ycnote' + star + '"><b>' + esc(w[0]) + "</b>" +
          esc(String(w[1]).replace(/^★\s*/, "")) + "</div>" +
        '<div class="ycdetail">' + detail + "</div>";

      wrap.querySelectorAll(".ycev").forEach(function (el) {
        el.addEventListener("click", function (ev) {
          ev.stopPropagation();
          if (String(el.dataset.id).indexOf("n:") === 0) { eMsg.textContent = ""; alert("일지 탭의 「이달 메모 달력」에서 고치거나 지웁니다"); return; }
          if (String(el.dataset.id).indexOf("l:") === 0) {
            var d0 = el.dataset.id.slice(2);
            if (window.__CS_OPEN_LOG) window.__CS_OPEN_LOG(d0);
            var tb = document.querySelector('.tab[data-p="tp4"]'); if (tb) tb.click();
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
          }
          openEdit(el.dataset.id, null);
        });
      });
      wrap.querySelectorAll(".item[data-id]").forEach(function (el) {
        el.addEventListener("click", function () {
          if (String(el.dataset.id).indexOf("n:") === 0) { alert("일지 탭의 「이달 메모 달력」에서 고치거나 지웁니다"); return; }
          openEdit(el.dataset.id, null);
        });
      });
      wrap.querySelectorAll(".yccell").forEach(function (c) {
        c.addEventListener("click", function () { openEdit(null, +c.dataset.d); });
      });
    }

    // ── 고치기 ─────────────────────────────────────────────────
    var box = document.getElementById("yEdit");
    var fTitle = document.getElementById("yeTitle");
    var fDay = document.getElementById("yeDay");
    var fCat = document.getElementById("yeCat");
    var fName = document.getElementById("yeName");
    var fAct = document.getElementById("yeAct");
    var bSave = document.getElementById("yeSave");
    var bDel = document.getElementById("yeDel");
    var bReset = document.getElementById("yeReset");
    var eMsg = document.getElementById("yeMsg");
    var editing = null;

    fCat.innerHTML = ORDER.map(function (k) {
      return '<option value="' + k + '">' + CATS[k][1] + "</option>";
    }).join("");

    function closeEdit() { box.hidden = true; editing = null; }
    function openEdit(id, day) {
      var e = id ? list().filter(function (x) { return String(x.id) === String(id); })[0]
                 : null;
      editing = e ? e.id : null;
      fTitle.textContent = e ? cur + "월 " + e.d + "일 · 일정 고치기"
                             : cur + "월 " + day + "일 · 일정 넣기";
      fDay.value = e ? e.d : day;
      fCat.value = e ? e.c : "event";
      fName.value = e ? e.t : "";
      fAct.value = e ? e.a : "";
      bDel.hidden = !e;
      bReset.hidden = !(e && e.edited && !e.mine);
      eMsg.textContent = "";
      box.hidden = false;
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
      fName.focus();
    }
    document.getElementById("yeClose").addEventListener("click", closeEdit);

    bSave.addEventListener("click", function () {
      var t = fName.value.trim();
      if (!t) { eMsg.textContent = "제목을 적어주세요"; return; }
      var d = Math.max(1, Math.min(31, parseInt(fDay.value, 10) || 1));
      var rec = { m: cur, d: d, t: t, a: fAct.value.trim(), c: fCat.value };
      if (editing == null) {
        rec.id = "u" + Date.now();
        st.adds.push(rec);
      } else if (String(editing).indexOf("u") === 0) {
        st.adds = st.adds.map(function (x) {
          return String(x.id) === String(editing) ?
            { id: x.id, m: rec.m, d: rec.d, t: rec.t, a: rec.a, c: rec.c } : x;
        });
      } else {
        st.edits[editing] = rec;
      }
      save(); drawYear(); drawTabs(); drawMonth();
      eMsg.textContent = "저장했습니다";
      closeEdit();
    });
    bDel.addEventListener("click", function () {
      if (editing == null) return;
      if (String(editing).indexOf("u") === 0) {
        st.adds = st.adds.filter(function (x) {
          return String(x.id) !== String(editing); });
      } else {
        st.edits[editing] = { del: true };
      }
      save(); drawYear(); drawTabs(); drawMonth(); closeEdit();
    });
    bReset.addEventListener("click", function () {
      if (editing == null) return;
      delete st.edits[editing];
      save(); drawYear(); drawTabs(); drawMonth(); closeEdit();
    });

    // 끌어서 다른 날로 옮기기(10/15 · js/drag.js) — 같은 달 안에서. 일지 메모(n:)는 메모 달력 날짜도 같이 옮김 · 마감 일지(l:)는 못 옮김
    if (window.__CS_DRAG) window.__CS_DRAG(wrap, { chip: ".ycev:not(.c-log)", cell: ".yccell", key: function (c) { return c.dataset.d; },
      drop: function (chip, from, to) {
        var id = String(chip.dataset.id), d = +to, m = cur, yr = yearOf(m);
        if (id.indexOf("l:") === 0) return;
        if (id.indexOf("n:") === 0) {
          var pp = id.split(":"), fd = pp[1], i = +pp[2], all = {};
          try { all = JSON.parse(localStorage.getItem("cafesui.daynotes") || "{}") || {}; } catch (e) {}
          var lst = all[fd] || [], nn = lst[i]; if (!nn) return;
          var td = yr + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
          lst.splice(i, 1); if (!lst.length) delete all[fd];
          nn.moved = (nn.moved ? nn.moved + "→" : "") + fd.slice(5); nn.edit = (localStorage.getItem("cafesui.me") || "") + " " + td.slice(5);
          (all[td] || (all[td] = [])).push(nn);
          try { localStorage.setItem("cafesui.daynotes", JSON.stringify(all)); } catch (e) {}
          if (window.__CS_MC_RENDER) window.__CS_MC_RENDER();
        } else {
          var e = list().filter(function (x) { return String(x.id) === id; })[0]; if (!e) return;
          if (id.indexOf("u") === 0) st.adds = st.adds.map(function (x) { return String(x.id) === id ? { id: x.id, m: x.m, d: d, t: x.t, a: x.a, c: x.c } : x; });
          else st.edits[id] = { m: e.m, d: d, t: e.t, a: e.a, c: e.c };
          save();
        }
        drawYear(); drawTabs(); drawMonth();
        if (window.__CS_TOAST) window.__CS_TOAST("✅ " + m + "/" + d + "로 옮겼어요");
      } });
    drawYear(); drawTabs(); drawMonth();
    window.__CS_ANNUAL_REFRESH = function () { drawYear(); drawTabs(); drawMonth(); };
  })();

  // 숫자는 천 단위로 끊어서 보여준다 (1000 -> 1,000)
  (function () {
    function group(v) {
      // 글이 섞인 값(「9건 (배민 6 · 현장 2)」 · 「500원 (9/5) + …」)은 숫자만 뽑아 붙이지 않고 그대로 (10/22 — 9건이 9,621로 바뀐 사고)
      if (/[^0-9.,\s원건개명일-]/.test(String(v)) || /\d\D+\d/.test(String(v).replace(/,/g, "").trim())) return String(v);
      var raw = String(v).replace(/[^0-9.-]/g, "");
      if (raw === "" || raw === "-" || isNaN(parseFloat(raw))) return raw;
      var p = raw.split(".");
      return (+p[0]).toLocaleString("ko-KR") + (p.length > 1 ? "." + p[1] : "");
    }
    function bind(el) {
      if (el.dataset.cf) return;
      el.dataset.cf = "1";
      var run = function () {
        var g = group(el.value);
        if (g !== el.value) el.value = g;
      };
      el.addEventListener("blur", run);
      el.addEventListener("change", run);
      if (el.value) run();
    }
    document.querySelectorAll(".numfmt").forEach(bind);
    // 나중에 그려지는 칸도 잡는다
    var moT = null;
    var mo = new MutationObserver(function () {
      if (moT) return;
      moT = setTimeout(function () { moT = null; document.querySelectorAll(".numfmt:not([data-cf])").forEach(bind); }, 400);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  })();

  // 월말회의 비교표 — 차이와 총합계를 자동으로 계산한다
  (function () {
    var cins = Array.prototype.slice.call(document.querySelectorAll(".cin"));
    if (!cins.length) return;
    // 달마다 따로 (10/22 사장님 「10월인데 9월 매출이 그대로 · 가져오기 전에 값이 비워져 있게」) — cafesui.mtable.<YYYY-MM> · 위 「달」(#mtMonth)을 따라감.
    // 예전 한 장짜리 cafesui.mtable(9월 회의 때 표)은 지우지 않고 그대로 둠 — 9월 몫은 cafesui.mtable.2026-09 로 옮겨 놓음.
    var mEl = document.getElementById("mtMonth");
    function ymNow() { if (mEl && mEl.value) return mEl.value; var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
    var KEY = "cafesui.mtable." + ymNow();

    function num(v) {
      var n = parseFloat(String(v).replace(/,/g, ""));
      return isNaN(n) ? null : n;
    }
    function fmt(n) { return (n > 0 ? "+" : "") + n.toLocaleString("ko-KR"); }
    var PERDAY = ["1", "2", "7", "3", "4", "5", "10", "11", "12", "13", "14"];   // 하루 평균으로 비교할 줄 (금액 · 개수)

    function recalc() {
      setTimeout(function () { if (window.__CS_MTREP) window.__CS_MTREP(); }, 0);   /* 11/25 표 숫자가 바뀌면 회의록 미리보기 「한눈에」 카드도 */
      // 합계행 채우기
      ["sales"].forEach(function (t) {
        ["prev", "now"].forEach(function (col) {
          var sum = 0, any = false;
          document.querySelectorAll('.cin[data-t="' + t + '"][data-col="' + col + '"]')
            .forEach(function (el) {
              if (el.dataset.total) return;
              var row = el.closest("tr");
              if (row && row.querySelector("th").textContent.indexOf("일 매출") === 0) return;
              var v = num(el.value);
              if (v !== null) { sum += v; any = true; }
            });
          var tot = document.querySelector(
            '.cin[data-t="' + t + '"][data-col="' + col + '"][data-total]');
          if (!tot) return;
          tot.value = any ? sum.toLocaleString("ko-KR") : "";
          tot.title = "";
          // 채널별(포스 · 배민 …)을 아직 안 적었으면 메모의 「일지 합계」로 총합계를 채운다
          var memo = document.querySelector('.cin[data-k="cm5"]');
          var lg = !any && col === "now" && memo && /일지 합계 ([\d,]+)원/.exec(memo.value);
          if (lg) { tot.value = lg[1]; tot.title = "채널별 금액이 없어 일지 매출 합계로 넣었습니다"; }
          tot.classList.toggle("fromlog", !!lg);
        });
      });
      // 일 매출 = 총합계 ÷ 총 영업일 (영업일은 유입 표에 있다)
      ["prev", "now"].forEach(function (col) {
        var tot = document.querySelector('.cin[data-k="c' +
          (col === "prev" ? "y" : "n") + '5"]');
        var days = document.querySelector('.cin[data-k="c' +
          (col === "prev" ? "y" : "n") + '25"]');
        var per = document.querySelector('.cin[data-k="c' +
          (col === "prev" ? "y" : "n") + '6"]');
        if (!per) return;
        var t = tot ? num(tot.value) : null, d = days ? num(days.value) : null;
        per.value = (t !== null && d)
          ? Math.round(t / d).toLocaleString("ko-KR") : "";
        per.readOnly = true;
        // 직원당 일 매출 = 일 매출(총합계 ÷ 영업일수) ÷ 직원 수
        var c = col === "prev" ? "y" : "n";
        var staff = document.querySelector('.cin[data-k="c' + c + '8"]'), pst = document.querySelector('.cin[data-k="c' + c + '9"]');
        if (pst) { var sn = staff ? num(staff.value) : null; pst.value = (t !== null && d && sn) ? Math.round(t / d / sn).toLocaleString("ko-KR") : ""; pst.readOnly = true; }
      });
      // 차이
      document.querySelectorAll(".cdiff").forEach(function (td) {
        var id = td.dataset.for;
        var a = num((document.querySelector('.cin[data-k="cy' + id + '"]') || {}).value);
        var b = num((document.querySelector('.cin[data-k="cn' + id + '"]') || {}).value);
        // 작년에 쿠팡 칸이 없으면(배달이 배민+쿠팡 한 칸이던 달) 배민 줄은 이번 달도 배민+쿠팡으로 비교 (10/29 · 배민만 빼서 −로 보이던 것)
        var merged = false;
        if (id === "2" && b !== null) {
          var cy7 = num((document.querySelector('.cin[data-k="cy7"]') || {}).value), cn7 = num((document.querySelector('.cin[data-k="cn7"]') || {}).value);
          if ((cy7 === null || cy7 === 0) && cn7) { b += cn7; merged = true; }   /* 11/25 작년 쿠팡 0 으로 채워도 같게 */
        }
        if (a === null || b === null) { td.textContent = "—"; td.className = "cdiff"; td.title = ""; return; }
        var d = b - a;
        // 10/29 사장님 「숫자가 반대 · 돈이 다 틀렸어」: 달이 안 끝나 영업일수가 다르면(예: 이번 달 19일 vs 작년 26일) 합계끼리 빼면 늘 「−」로 보임
        //  → 금액 · 개수 줄은 하루 평균끼리 비교 (일 매출 · 직원당 · 영업일수 · 직원 수 · 유입 줄은 그대로)
        var dy = num((document.querySelector('.cin[data-k="cy25"]') || {}).value), dn = num((document.querySelector('.cin[data-k="cn25"]') || {}).value);
        if (dy && dn && dy !== dn && PERDAY.indexOf(id) >= 0) {
          var pa = a / dy, pb = b / dn, pd = pb - pa, prod = +id >= 10;
          var pr = prod ? Math.round(pd * 10) / 10 : Math.round(pd);
          td.textContent = "하루 " + (pr === 0 ? "0" : (pr > 0 ? "+" : "") + pr.toLocaleString("ko-KR")) + (pa ? " (" + (pd >= 0 ? "+" : "") + Math.round(pd / pa * 1000) / 10 + "%)" : "");
          td.title = "영업일수가 달라(작년 " + dy + "일 · 이번 달 " + dn + "일) 하루 평균으로 비교 — 작년 하루 " + (prod ? Math.round(pa * 10) / 10 : Math.round(pa)).toLocaleString("ko-KR") + " · 이번 달 하루 " + (prod ? Math.round(pb * 10) / 10 : Math.round(pb)).toLocaleString("ko-KR");
          td.className = "cdiff perday" + (pr === 0 ? "" : pd > 0 ? " up" : " down");
          if (merged) { td.textContent += " · 쿠팡 합침"; td.title += " · 작년 배민 칸에 쿠팡이 합쳐져 있어 이번 달도 배민+쿠팡으로 비교"; }
          return;
        }
        td.title = "";
        td.textContent = (d === 0 ? "0" : fmt(d)) + (merged ? " · 쿠팡 합침" : "");
        if (merged) td.title = "작년 배민 칸에 쿠팡이 합쳐져 있어 이번 달도 배민+쿠팡으로 비교";
        var good = td.dataset.inv ? d < 0 : d > 0;   // 순위처럼 작을수록 좋은 줄은 색을 반대로
        td.className = "cdiff" + (d === 0 ? "" : good ? " up" : " down");
      });
      // 영업일수가 다르면 표 위에 한 줄 안내
      (function () {
        var w = document.querySelector("#tp5 .cmpwrap"); if (!w) return;
        var nt = document.getElementById("mtPerDay");
        if (!nt) { nt = document.createElement("p"); nt.id = "mtPerDay"; nt.className = "mtperday"; w.parentNode.insertBefore(nt, w); }
        var dy = num((document.querySelector('.cin[data-k="cy25"]') || {}).value), dn = num((document.querySelector('.cin[data-k="cn25"]') || {}).value);
        nt.hidden = !(dy && dn && dy !== dn);
        if (!nt.hidden) nt.textContent = "⚠ 영업일수가 달라요 (작년 " + dy + "일 · 이번 달 " + dn + "일) → 「차이」는 합계가 아니라 하루 평균으로 비교했어요";
      })();
    }
    // 저장은 이 화면에서 고친 칸만 최신 저장값에 얹음 (다른 기기가 넣은 칸 · _fix 같은 기록은 그대로)
    var touched = {};
    function save() {
      var o = {};
      try { o = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { o = {}; }
      cins.forEach(function (el) {
        var k = el.dataset.k, auto = el.readOnly || el.dataset.total;
        if (!touched[k] && !auto) return;
        if (el.value !== "") o[k] = el.value; else if (touched[k]) delete o[k];
      });
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
    }
    function load() {
      KEY = "cafesui.mtable." + ymNow(); touched = {};
      var st = {};
      try { st = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
      cins.forEach(function (el) { el.value = st[el.dataset.k] !== undefined ? st[el.dataset.k] : ""; el.classList.remove("filled"); });
      recalc();
      var fx = document.getElementById("mtFix");
      if (fx) { fx.hidden = !st._fix; fx.textContent = st._fix ? "📝 " + st._fix : ""; }
    }
    cins.forEach(function (el) {
      el.addEventListener("input", function () { touched[el.dataset.k] = true; recalc(); save(); });
    });
    if (mEl) mEl.addEventListener("change", function () { setTimeout(load, 0); });
    window.addEventListener("cs:remote", function (e) {
      var ks = (e.detail && e.detail.keys) || [];
      if (ks.indexOf(KEY) < 0) return;
      var a = document.activeElement; if (a && a.classList && a.classList.contains("cin")) return;
      load();
    });
    setTimeout(load, 0);
  })();

  // 월말회의 · 매니저 평가 서식 — 저장하고 복사
  function bindForm(monthId, formId, msgId, copyId, clearId, keyBase, title, whoId,
                    reportId, tableSel, checkId, countId, rankId) {
    var mEl = document.getElementById(monthId);
    var form = document.getElementById(formId);
    if (!mEl || !form) return;
    var msg = document.getElementById(msgId);
    var whoEl = whoId ? document.getElementById(whoId) : null;
    var ins = Array.prototype.slice.call(form.querySelectorAll(".fin"));
    var box = checkId ? document.getElementById(checkId) : null;
    var cks = box ? Array.prototype.slice.call(box.querySelectorAll(".rck")) : [];
    var cntEl = countId ? document.getElementById(countId) : null;
    var rankEl = rankId ? document.getElementById(rankId) : null;
    // 이번에 사람이 직접 만진 칸만 기억한다 — 안 만진 칸은 저장할 때 절대 비우지 않는다 (예전 화면이 새 글을 덮는 사고 방지)
    var touched = {};
    ins.forEach(function (el) { el.addEventListener("input", function () { touched[el.dataset.k] = true; }); });
    cks.forEach(function (el) { el.addEventListener("change", function () { touched[el.dataset.k] = true; }); });
    // 성과급 등급 (월말 평가만) — 항목별 체크 비율의 평균 → S/A/B/C/D
    var gradeBox = (checkId === "rvChecks") ? document.getElementById("rvGrade") : null;
    var baseEl = null;
    var GRADES = [["S", 90, 20], ["A", 80, 15], ["B", 70, 10], ["C", 60, 5], ["D", 0, 0]];
    // 매니저급 / 점장급 — 점장급만 9번(점장 역할)을 보고 등급에 넣는다
    var levelBox = gradeBox ? rankEl : null;
    var level = "매니저";
    function applyLevel() {
      if (!levelBox || !box) return;
      if (rankEl && rankEl.value !== level) rankEl.value = level;
      var pre = level === "예비매니저";
      box.querySelectorAll(".rvsec").forEach(function (sec) {
        var c = sec.classList;
        sec.hidden = c.contains("lv-pre") ? !pre : c.contains("lv-jj") ? level !== "점장" : c.contains("lv-mg") ? level !== "매니저" : pre;
      });
      form.querySelectorAll(".fsec.lv-pre").forEach(function (sec) { sec.hidden = !pre; });
      form.querySelectorAll(".fsec.boss").forEach(function (sec) { sec.hidden = pre; });   /* 예비 매니저는 매니저 확인까지만 (10/27 사장님 「사장님은 빼줘」) */
      var note = document.getElementById("rvLevelNote");
      if (note) note.textContent = level === "점장" ? "점장: 공통 1~7번 + 점장 항목 9~15번(손익 · 인력 · 매장 점검 · 청소 정비 · CS · 제품 · 청결)으로 평가합니다"
                                 : pre ? "예비 매니저: 짧은 평가표 6묶음 21개 · 본인이 체크하고 매니저(정항아님)가 확인합니다 (등급은 매니저 확인 기준 · 확인 전엔 본인 체크)"
                                 : "매니저: 공통 1~7번 + 8번 「매니저 역할」로 평가합니다 · 직급을 점장으로 고르면 9~15번 점장 항목으로 바뀝니다";
      lockCols();
      paintLast();
    }
    // 예비 매니저 평가표 — 본인 · 매니저 · 사장님 칸을 각자만 체크 (사장님은 모든 칸)
    function canCol(col) {
      var me = meNow();
      if (me === "사장님") return true;
      if (col === "s") return !!me && !!whoEl && me === whoEl.value;
      if (col === "m") return me === "정항아" && (!whoEl || whoEl.value !== "정항아");
      return false;
    }
    function lockCols() {
      cks.forEach(function (c) {
        if (!c.dataset.col) return;
        var ok = canCol(c.dataset.col);
        c.disabled = !ok;
        c.title = ok ? "" : ({ s: "본인만 체크합니다", m: "매니저(정항아님)가 확인합니다" })[c.dataset.col];
      });
    }
    var COLN = { s: "본인", m: "매니저 확인" };
    function colPct(secs, col) {   // secs: [{ks:[base keys]}] · data 또는 화면 체크
      var sum = 0, any = 0;
      secs.forEach(function (o) { var hit = o.hit[col]; any += hit; sum += hit / o.n; });
      return any ? Math.round(sum / secs.length * 100) : null;
    }
    function finalCol(pcts) { return pcts.m != null ? "m" : pcts.s != null ? "s" : null; }
    // 지난달에 적은 「아쉬웠던 것 · 다음 달 기대 · 사장님 피드백」을 위에 띄운다 — 달라졌는지 보면서 체크하라고
    function paintLast() {
      var el = document.getElementById("rvLast"); if (!el || !gradeBox) return;
      if (!whoEl || !whoEl.value) { el.hidden = true; return; }
      var cur = mEl.value || thisMonth();
      var d = new Date(+cur.slice(0, 4), +cur.slice(5, 7) - 2, 1);
      var prevYm = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
      var data = loadMonth(prevYm);
      var items = data ? [["내가 아쉬웠던 행동", data.rv301], ["다음 달 기대했던 모습", data.rv302], ["사장님 · 아쉬웠던 것", data.rv311], ["사장님 · 개선하면 좋은 것", data.rv312]]
                         .filter(function (x) { return x[1] && String(x[1]).trim(); }) : [];
      if (!items.length) { el.hidden = true; return; }
      var g = gradeOfData(data);
      el.innerHTML = "<h4>🔁 지난달(" + (+prevYm.slice(5, 7)) + "월) 약속<small>" + (g ? g.letter + "등급 · " + g.pct + "%" : "") + "</small></h4>" +
        items.map(function (x) { return '<div class="li"><b>' + x[0] + "</b><span>" + esc(String(x[1]).trim()) + "</span></div>"; }).join("") +
        '<div class="ask">이번 달에 이게 실제로 달라졌나요? → 7번 「지난달 평가에서 아쉬웠던 것을 이번 달에 실제로 고쳤나요?」에서 솔직하게 체크</div>';
      el.hidden = false;
    }
    function secOn(sec) { return !sec.hidden; }
    function cksOn() { return cks.filter(function (c) { var sec = c.closest(".rvsec"); return !sec || !sec.hidden; }); }
    function letterOf(pct) { var g = GRADES[GRADES.length - 1]; for (var i = 0; i < GRADES.length; i++) if (pct >= GRADES[i][1]) { g = GRADES[i]; break; } return g; }
    // 저장된 어느 달이든 등급을 계산한다 (항목별 체크 비율 평균)
    var SECMAP = null;
    function secMap() {
      if (SECMAP || !box) return SECMAP;
      SECMAP = [];
      box.querySelectorAll(".rvsec").forEach(function (sec) {
        var ks = Array.prototype.map.call(sec.querySelectorAll(".rck"), function (c) { return c.dataset.k; });
        if (sec.classList.contains("lv-pre")) ks = Array.prototype.filter.call(sec.querySelectorAll('.rck[data-col="s"]'), function () { return true; }).map(function (c) { return c.dataset.k; });
        if (ks.length) SECMAP.push({ ks: ks, jj: sec.classList.contains("lv-jj"), mg: sec.classList.contains("lv-mg"), pre: sec.classList.contains("lv-pre") });
      });
      return SECMAP;
    }
    function gradeOfData(data) {
      var m = secMap(); if (!m || !data) return null;
      var lv = data._level || "매니저", jj = lv === "점장";
      if (lv === "예비매니저") {
        var ps = m.filter(function (o) { return o.pre; }).map(function (o) {
          return { n: o.ks.length, hit: { s: o.ks.filter(function (k) { return data[k]; }).length, m: o.ks.filter(function (k) { return data[k + "m"]; }).length, b: o.ks.filter(function (k) { return data[k + "b"]; }).length } };
        });
        var pc = { s: colPct(ps, "s"), m: colPct(ps, "m"), b: colPct(ps, "b") }, fc = finalCol(pc);
        if (!fc) return null;
        var gp = letterOf(pc[fc]);
        return { pct: pc[fc], letter: gp[0], rate: 0, pre: true, cols: pc, fc: fc };
      }
      var on = 0, sum = 0, n = 0;
      m.forEach(function (o) {
        if (o.pre) return;
        if (o.jj && !jj) return;
        if (o.mg && lv !== "매니저") return;
        var hit = o.ks.filter(function (k) { return data[k]; }).length; on += hit; sum += hit / o.ks.length; n++;
      });
      if (!on) return null;
      var pct = Math.round(sum / n * 100), g = letterOf(pct);
      return { pct: pct, letter: g[0], rate: g[2] };
    }
    function loadMonth(ym) {
      try { var raw = localStorage.getItem(keyBase + "." + ym + (whoEl && whoEl.value ? "." + whoEl.value : "")); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
    }
    // 설날·추석 상여 — 3~8월 평가는 추석에, 9~2월 평가는 설날에 모아서
    function periodOf(ym) {
      var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
      if (m >= 3 && m <= 8) return { name: "추석", year: y, months: [[y, 3], [y, 4], [y, 5], [y, 6], [y, 7], [y, 8]] };
      var sy = m >= 9 ? y : y - 1;
      return { name: "설날", year: sy + 1, months: [[sy, 9], [sy, 10], [sy, 11], [sy, 12], [sy + 1, 1], [sy + 1, 2]] };
    }
    function prevPeriod(pd) {
      var f = pd.months[0]; var d = new Date(f[0], f[1] - 2, 1);
      return periodOf(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
    }
    function periodCard(pd, curYm, isNow) {
      var rows = "", pcts = [], done = 0;
      pd.months.forEach(function (ym) {
        var key = ym[0] + "-" + String(ym[1]).padStart(2, "0");
        var g = gradeOfData(loadMonth(key));
        if (g) { pcts.push(g.pct); done++; }
        rows += '<tr' + (key === curYm ? ' class="cur"' : "") + "><td>" + ym[1] + "월</td>" +
          (g ? '<td class="g g' + g.letter + '">' + g.letter + '</td><td class="r">' + g.pct + "% · " + (g.rate ? g.rate + "%" : "없음") + "</td>"
             : '<td class="g none">–</td><td class="r none">' + (key < curYm ? "평가 없음" : "아직") + "</td>") + "</tr>";
      });
      var f = pd.months[0], l = pd.months[5];
      var span = f[0] + "년 " + f[1] + "월 ~ " + (l[0] !== f[0] ? l[0] + "년 " : "") + l[1] + "월 평가";
      var sumHtml;
      if (pcts.length) {
        var avg = Math.round(pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length), g2 = letterOf(avg);
        sumHtml = '<div class="rvbsum"><b class="g' + g2[0] + '">' + g2[0] + "</b><span>" + pd.name + " 상여 " + (g2[2] ? "기본급의 " + g2[2] + "%" : "없음") + "</span>" +
                  "<em>" + done + "개월 평균 " + avg + "% · 달마다 비율이 다르면 달별 비율로 정산해도 됩니다 · 최종은 사장님 확정</em></div>";
      } else sumHtml = '<div class="rvbsum"><b class="gD">–</b><span>아직 평가한 달이 없습니다</span></div>';
      return '<div class="rvbcard' + (isNow ? " now" : "") + '"><h5>' + (pd.name === "설날" ? "🧧" : "🌕") + " " + pd.name + " " + pd.year + " 지급분" +
             (isNow ? "<small>지금 모으는 중</small>" : "<small>지난 기간</small>") + "</h5>" +
             '<div class="rvbsub">' + span + "</div><table>" + rows + "</table>" + sumHtml + "</div>";
    }
    function paintPeriods() {
      var el = document.getElementById("rvPeriods"); if (!el || !gradeBox) return;
      if (!whoEl || !whoEl.value) { el.innerHTML = '<div class="rvbcard"><div class="rvbsub">이름을 고르면 설날·추석 상여 등급이 달별로 모여 보입니다</div></div>'; return; }
      if (level === "예비매니저") { el.innerHTML = '<div class="rvbcard"><div class="rvbsub">예비 매니저는 상여 모아보기 대신 달마다 본인 체크와 매니저 확인을 비교해 봅니다</div></div>'; return; }
      var cur = mEl.value || thisMonth();
      var now = periodOf(cur), prev = prevPeriod(now);
      var FROM = 2027;   // 상여 모아보기는 2027년 설날 지급분부터
      var html = "";
      if (prev.year >= FROM) html += periodCard(prev, cur, false);
      if (now.year >= FROM) html += periodCard(now, cur, true);
      if (!html) html = '<div class="rvbcard"><div class="rvbsub">상여 모아보기는 2027년 설날 지급분(2026년 9월 평가)부터 시작합니다</div></div>';
      el.innerHTML = html;
    }
    function gradeInfo() {
      if (!box) return null;
      if (level === "예비매니저") {
        var ps = [];
        box.querySelectorAll(".rvsec.lv-pre").forEach(function (sec) {
          var h = { s: 0, m: 0, b: 0 }, n = sec.querySelectorAll('.rck[data-col="s"]').length;
          sec.querySelectorAll(".rck[data-col]").forEach(function (c) { if (c.checked) h[c.dataset.col]++; });
          var ttl = (sec.querySelector(".rvsh").childNodes[1] || {}).textContent || "";
          ps.push({ t: ttl, n: n, hit: h });
        });
        var pc = { s: colPct(ps, "s"), m: colPct(ps, "m"), b: colPct(ps, "b") }, fc = finalCol(pc);
        var secs2 = ps.map(function (x) { var c = fc || "s"; return { t: x.t, hit: x.hit[c], all: x.n, pct: Math.round(x.hit[c] / x.n * 100) }; });
        var tot = ps.reduce(function (a, x) { return a + x.n; }, 0), on2 = fc ? ps.reduce(function (a, x) { return a + x.hit[fc]; }, 0) : 0;
        if (!fc) return { on: 0, total: tot, pct: 0, letter: null, rate: 0, secs: secs2, pre: true, cols: pc, fc: null };
        var g0 = letterOf(pc[fc]);
        return { on: on2, total: tot, pct: pc[fc], letter: g0[0], rate: 0, secs: secs2, pre: true, cols: pc, fc: fc };
      }
      var secs = [], total = 0, on = 0;
      box.querySelectorAll(".rvsec").forEach(function (sec) {
        if (sec.hidden) return;
        var all = Array.prototype.slice.call(sec.querySelectorAll(".rck"));
        if (!all.length) return;
        var hit = all.filter(function (c) { return c.checked; }).length;
        var ttl = sec.querySelector(".rvsh").textContent.replace(/^\s*\d+\s*/, "").replace(/\s*\d+ \/ \d+\s*$/, "").trim();
        secs.push({ t: ttl, hit: hit, all: all.length, pct: Math.round(hit / all.length * 100) });
        total += all.length; on += hit;
      });
      if (!on) return { on: 0, total: total, pct: 0, letter: null, rate: 0, secs: secs };
      var avg = secs.reduce(function (a, x) { return a + x.hit / x.all; }, 0) / secs.length;
      var pct = Math.round(avg * 100), g = letterOf(pct);
      return { on: on, total: total, pct: pct, letter: g[0], rate: g[2], secs: secs };
    }
    function won(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
    function paintGrade() {
      if (!gradeBox) return;
      var g = gradeInfo(); if (!g) return;
      var L = document.getElementById("rvGLetter"), P = document.getElementById("rvGPct");
      var R = document.getElementById("rvGRate"), B = document.getElementById("rvGBars");
      L.className = "rvgletter" + (g.letter ? " g" + g.letter : "");
      L.textContent = g.letter || "–";
      P.innerHTML = g.letter ? "체크 비율 평균 <b>" + g.pct + "%</b><br>" + g.on + " / " + g.total + " 체크" : "아래를 체크하면<br>등급이 매겨집니다";
      R.textContent = g.letter ? (g.rate ? "기본급의 " + g.rate + "%" : "없음 (D등급)") : "–";
      if (g.pre) {
        P.innerHTML = (g.letter ? "<b>" + COLN[g.fc] + " 기준 " + g.pct + "%</b><br>" : "아래를 체크하면 등급이 매겨집니다<br>") +
          ["s", "m"].map(function (c) { return COLN[c] + " " + (g.cols[c] == null ? "–" : g.cols[c] + "%"); }).join(" · ");
        R.textContent = "예비 매니저 · 지급은 사장님이 정합니다";
      }
      paintPeriods();
      B.innerHTML = g.secs.map(function (x) {
        return '<div class="rvgbar"><span>' + esc(x.t) + "</span><em>" + x.pct + "%</em><i><b style=\"width:" + x.pct + '%"></b></i></div>';
      }).join("");
    }

    function thisMonth() {
      var d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    }
    function key() {
      return keyBase + "." + (mEl.value || thisMonth()) +
             (whoEl && whoEl.value ? "." + whoEl.value : "");
    }
    function readKey(k) {
      try { var raw = localStorage.getItem(k); return raw ? (JSON.parse(raw) || {}) : {}; } catch (e) { return {}; }
    }
    function applyData(data) {
      var by = data._by || {};
      ins.forEach(function (el) {
        el.value = data[el.dataset.k] || "";
        el.classList.toggle("filled", !!el.value.trim());
        paintBy(el, by[el.dataset.k]);
      });
      cks.forEach(function (el) {
        el.checked = !!data[el.dataset.k];
        el.closest("tr").classList.toggle("done", el.checked);
      });
      if (levelBox) { level = data._level || ((data._rank || "").indexOf("점장") >= 0 ? "점장" : (whoEl && whoEl.value === "박혜빈") ? "예비매니저" : "매니저"); applyLevel(); }
      else if (rankEl) rankEl.value = data._rank || "";
      count();
    }
    function load() { touched = {}; applyData(readKey(key())); if (gradeBox) paintRecover(); growAll(); }
    // 월말회의 글 칸은 글 길이만큼 늘어난다 (잘려서 안 보이는 글이 없게)
    var GROW = formId === "mtForm" && !(window.CSS && CSS.supports && CSS.supports("field-sizing", "content"));
    function grow(el) {
      if (!GROW || el.tagName !== "TEXTAREA") return;
      el.style.height = "auto";
      var h = el.scrollHeight;
      el.style.height = h > 10 ? Math.min(h + 2, 480) + "px" : "";
    }
    function growAll() { if (GROW) form.querySelectorAll("textarea.fin").forEach(grow); }
    if (GROW) form.addEventListener("input", function (e) { grow(e.target); });
    // 이 컴퓨터에 이전 저장본을 남긴다 (공유 안 함) — 다른 컴퓨터가 덮어써도 되살릴 수 있게
    var HIST_KEY = "cafesui.ui.hist." + keyBase;
    function histAll() { try { return JSON.parse(localStorage.getItem(HIST_KEY) || "{}") || {}; } catch (e) { return {}; } }
    function histPush(k, o) {
      try {
        var all = histAll(), list = all[k] || [];
        var js = JSON.stringify(o);
        if (list.length && list[list.length - 1].j === js) return;
        list.push({ t: Date.now(), j: js });
        if (list.length > 12) list = list.slice(list.length - 12);
        all[k] = list;
        var keys = Object.keys(all); if (keys.length > 40) { keys.sort(); delete all[keys[0]]; }
        localStorage.setItem(HIST_KEY, JSON.stringify(all));
      } catch (e) {}
    }
    function summarize(o) {
      var c = 0, mine = 0, boss = 0;
      Object.keys(o).forEach(function (k) {
        if (/^k\d+$/.test(k) && o[k]) c++;
        else if (/^rv30\d$/.test(k) && String(o[k]).trim()) mine++;
        else if (/^rv31\d$/.test(k) && String(o[k]).trim()) boss++;
      });
      return "체크 " + c + " · 본인 칸 " + mine + " · 사장님 칸 " + boss;
    }
    function whenStr(t) { var d = new Date(t); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
    function paintRecover() {
      var el = document.getElementById("rvRecList"); if (!el) return;
      var cur = key(), html = "";
      // 1) 다른 이름·달에 적힌 사장님 피드백 (이름을 안 고르고 적은 경우가 많다)
      var others = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k.indexOf(keyBase + ".") !== 0 || k === cur) continue;
          var o = readKey(k);
          var boss = [o.rv310, o.rv311, o.rv312].filter(function (v) { return v && String(v).trim(); });
          if (!boss.length) continue;
          var parts = k.slice(keyBase.length + 1).split(".");
          others.push({ k: k, label: parts[0] + (parts[1] ? " · " + parts[1] : " · (이름 안 고름)"), boss: boss });
        }
      } catch (e) {}
      others.sort(function (a, b) { return a.k < b.k ? 1 : -1; });
      html += '<div class="rvrh">다른 이름 · 달에 저장된 사장님 피드백</div>';
      html += others.length ? others.map(function (x, i) {
        return '<div class="rvri"><b>' + esc(x.label) + '</b><span>' + esc(x.boss.join(" / ")).slice(0, 160) + '</span><button type="button" class="wsmini" data-from="' + esc(x.k) + '">이 평가지로 가져오기</button></div>';
      }).join("") : '<div class="rvri none">없음</div>';
      // 2) 이 컴퓨터의 이전 저장본
      var list = (histAll()[cur] || []).slice().reverse();
      html += '<div class="rvrh">이 컴퓨터의 이전 저장본 (지금 이름 · 달)</div>';
      html += list.length ? list.map(function (h, i) {
        var o = {}; try { o = JSON.parse(h.j) || {}; } catch (e) {}
        return '<div class="rvri"><b>' + whenStr(h.t) + '</b><span>' + summarize(o) + '</span><button type="button" class="wsmini" data-hist="' + i + '">이 버전으로 되돌리기</button></div>';
      }).join("") : '<div class="rvri none">아직 없음 (이 컴퓨터에서 저장할 때마다 쌓입니다)</div>';
      el.innerHTML = html;
      el.querySelectorAll("[data-from]").forEach(function (b) {
        b.addEventListener("click", function () {
          var src = readKey(b.dataset.from), o = readKey(cur);
          var has = [o.rv310, o.rv311, o.rv312].some(function (v) { return v && String(v).trim(); });
          if (has && !window.confirm("지금 평가지의 사장님 피드백을 덮어씁니다. 가져올까요?")) return;
          ["rv310", "rv311", "rv312"].forEach(function (f) { if (src[f]) o[f] = src[f]; });
          o._by = o._by || {}; ["rv310", "rv311", "rv312"].forEach(function (f) { if (src._by && src._by[f]) o._by[f] = src._by[f]; });
          try { localStorage.setItem(cur, JSON.stringify(o)); } catch (e) {}
          load(); report();
          if (msg) msg.textContent = "가져왔습니다";
        });
      });
      el.querySelectorAll("[data-hist]").forEach(function (b) {
        b.addEventListener("click", function () {
          var h = list[+b.dataset.hist]; if (!h) return;
          if (!window.confirm("지금 내용을 " + whenStr(h.t) + " 저장본으로 되돌릴까요? (되돌리기 전 내용도 저장본에 남습니다)")) return;
          histPush(cur, readKey(cur));
          try { localStorage.setItem(cur, h.j); } catch (e) {}
          load(); report();
          if (msg) msg.textContent = "되돌렸습니다";
        });
      });
    }
    // 다른 컴퓨터에서 이 평가지가 바뀌면, 지금 쓰는 칸만 빼고 새 내용으로 바꿔 끼운다
    window.addEventListener("cs:remote", function (e) {
      var keys = (e.detail && e.detail.keys) || [];
      if (keys.indexOf(key()) < 0) return;
      var a = document.activeElement, keep = (a && ins.indexOf(a) >= 0) ? [a, a.value] : null;
      load();
      if (keep) { keep[0].value = keep[1]; keep[0].classList.toggle("filled", !!keep[1].trim()); touched[keep[0].dataset.k] = true; }
      report();
    });
    function count() {
      var n = ins.filter(function (el) { return el.value.trim(); }).length;
      if (msg) msg.textContent = n ? n + "개 작성됨" : "";
      if (!cks.length) return;
      var vis = cksOn();
      var on = vis.filter(function (el) { return el.checked; }).length;
      if (cntEl) cntEl.textContent = on + " / " + vis.length;
      if (level === "예비매니저" && cntEl) {
        var cc = { s: 0, m: 0, b: 0 }, nn = 0;
        vis.forEach(function (c) { if (c.dataset.col === "s") nn++; if (c.checked && c.dataset.col) cc[c.dataset.col]++; });
        cntEl.textContent = "본인 " + cc.s + " · 매니저 확인 " + cc.m + " / " + nn;
      }
      if (box) box.querySelectorAll(".rvcnt").forEach(function (e) {
        var sec = e.dataset.s;
        var preS = cks.filter(function (c) { return c.dataset.s === sec && c.dataset.col; });
        if (preS.length) {
          var h3 = { s: 0, m: 0, b: 0 }; preS.forEach(function (c) { if (c.checked) h3[c.dataset.col]++; });
          var n3 = preS.length / 2;
          e.textContent = "본인 " + h3.s + " · 매니저 확인 " + h3.m + " / " + n3;
          e.classList.toggle("full", h3.m === n3);
          return;
        }
        var all = cks.filter(function (c) { return c.dataset.s === sec; });
        var hit = all.filter(function (c) { return c.checked; }).length;
        e.textContent = hit + " / " + all.length;
        e.classList.toggle("full", hit === all.length);
      });
      paintGrade();
    }
    function save() {
      var o = {}, stored = readKey(key()), prev = stored._by || {};
      var by = {}, me2 = meNow();
      ins.forEach(function (el) {
        var k = el.dataset.k;
        // 화면이 비어 있어도 직접 지운 게 아니면 저장돼 있던 글은 그대로 둔다
        if (!el.value.trim() && !touched[k] && stored[k] && String(stored[k]).trim()) {
          el.value = String(stored[k]); el.classList.add("filled");
        }
        if (!el.value.trim()) return;
        o[k] = el.value;
        by[k] = prev[k] || me2 || "";
        paintBy(el, by[k]);
      });
      cks.forEach(function (el) {
        var k = el.dataset.k;
        if (!el.checked && !touched[k] && stored[k]) { el.checked = true; el.closest("tr").classList.add("done"); }
        if (el.checked) o[k] = 1;
      });
      o._by = by;
      if (rankEl && rankEl.value.trim()) o._rank = rankEl.value.trim();
      if (levelBox) o._level = level;
      try { localStorage.setItem(key(), JSON.stringify(o)); } catch (e) {}
      if (gradeBox) histPush(key(), o);
      count();
    }

    // 쓰는 대로 오른쪽에 한 장짜리 보고서로 정리한다
    var repEl = reportId ? document.getElementById(reportId) : null;
    var NL = String.fromCharCode(10);
    function esc(v) {
      return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
                      .replace(/>/g, "&gt;");
    }
    function oneLine(v) {
      return v.split(NL).map(function (x) { return x.trim(); })
              .filter(Boolean).join(" / ");
    }
    // 회의록 미리보기: 줄마다 나눠 보이게 (예전에 한 줄 칸에 붙어 버린 글도 날짜 · 괄호 뒤에서 끊어 준다 — 보기만, 저장 글은 그대로)
    function splitLines(v) {
      if (formId !== "mtForm") return [v];
      return String(v)
        .replace(/\)(?=[가-힣])(?![이가은는을를의에와과도로만랑])/g, ")\n")
        .replace(/([가-힣)])(?=\d{1,2}\/\d{1,2}[\s(])/g, "$1\n")
        .replace(/ · (?=요일 평균|\d위 )/g, "\n")
        .split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    }
    // 중요 표시(월말회의): 줄 앞 ★ → ⭐ 노란 바탕 · 줄 앞 ! 또는 **글** → 빨간 굵은 글씨 · __글__ → 밑줄 (여러 줄에 걸쳐도 이어짐)
    function markHtml(ls) {
      if (formId !== "mtForm") return ls.map(esc);
      var all = ls.join("\n"), uLeft = (all.match(/__/g) || []).length, bLeft = (all.match(/\*\*/g) || []).length;
      uLeft -= uLeft % 2; bLeft -= bLeft % 2;
      var uOpen = false, bOpen = false;
      return ls.map(function (ln) {
        var star = /^\s*[★⭐]/.test(ln), imp = !star && /^\s*[!！]/.test(ln);
        var t = esc(ln.replace(/^\s*[★⭐!！]\s*/, star || imp ? "" : "$&"));
        var pre = (bOpen ? '<b class="imp">' : "") + (uOpen ? "<u>" : "");
        t = t.replace(/\*\*|__/g, function (m) {
          if (m === "**") { if (!bLeft) return m; bLeft--; bOpen = !bOpen; return bOpen ? '<b class="imp">' : "</b>"; }
          if (!uLeft) return m; uLeft--; uOpen = !uOpen; return uOpen ? "<u>" : "</u>";
        });
        t = pre + t + (uOpen ? "</u>" : "") + (bOpen ? "</b>" : "");
        return star ? '<b class="imp vimp">⭐ ' + t + "</b>" : imp ? '<b class="imp">❗ ' + t + "</b>" : t;
      });
    }
    function markPlain(v) {
      if (formId !== "mtForm") return v;
      return String(v).replace(/\*\*([\s\S]+?)\*\*/g, "【$1】").replace(/__([\s\S]+?)__/g, "$1").split("\n")
        .map(function (ln) { return ln.replace(/^\s*[★⭐]\s*/, "⭐ ").replace(/^\s*[!！]\s*/, "❗ "); }).join("\n");
    }
    // 11/25 사장님 「전체를 좀 눈에 들어오게 · 딱 보고 가독성 있게」 — 월말회의 미리보기만: 한눈에 카드 · 줄 앞 「· 」 정리 · 숫자 굵게 · ± 색 · (제안) 상자 · 【소제목】
    function mtNumHtml(h) {
      return h.split(/(<[^>]+>)/).map(function (seg) {
        if (!seg || seg.charAt(0) === "<") return seg;
        return seg
          .replace(/([+＋])(\d[\d,.]*%?)/g, '<em class="mtup">$1$2</em>')
          .replace(/(^|[\s(])([−\-])(\d[\d,.]*%?)/g, '$1<em class="mtdn">$2$3</em>')
          .replace(/(\d{1,3}(?:,\d{3})+원?|\d+(?:\.\d+)?만(?:원)?|\d+(?:\.\d+)?%)(?![^<]*<\/em>)/g, '<strong class="mtn">$1</strong>');
      }).join("");
    }
    /* 11/25 사장님 「보고서 내용이 눈에 더 들어오게 · 밑에 글 많은 거는 눈에 안 들어온다」
       → 줄마다 앞머리(「 — 」 · 「:」 앞)는 굵게 · 날짜는 작은 딱지 · (제안)은 카드 맨 아래 초록 상자로 모음
       · 줄이 많으면 앞 3줄만 보이고 나머지는 「▼ N줄 더 보기」(펼친 것은 다시 그려도 그대로 · __CS_MTOPEN) */
    function mtLead(h) {
      h = h.replace(/^((?:<[^>]+>)*)(\d{1,2}\/\d{1,2}(?:\s*[~·\-]\s*\d{1,2}(?:\/\d{1,2})?)?(?:\([월화수목금토일]\))?)(\s)/, '$1<em class="mtdt">$2</em>$3');
      var m = h.match(/^(.{2,60}?)(\s[—–]\s|:\s)/);
      if (m && !/<(?!\/?(em|mark|b|strong)\b)/.test(m[1]) && (m[1].match(/<[a-z]/g) || []).length === (m[1].match(/<\//g) || []).length && m[1].replace(/<[^>]+>/g, "").length <= 34)
        h = '<b class="mtld">' + m[1] + "</b>" + m[2] + h.slice(m[0].length);
      return h;
    }
    /* 12/30 사장님 「이것도 다 읽기 쉽게」 — 줄마다 오르내린 %는 오른쪽 색 딱지 · 끝 괄호(근거)는 아래 작은 글씨 */
    function mtRow(h, r) {
      var pm = r.match(/(^|[\s(])([+＋−\-])(\d+(?:\.\d+)?)(%p?)/), det = "";
      var m2 = h.match(/^(.*\S)\s*\(([^()]{4,})\)\s*$/);
      if (m2 && m2[1].replace(/<[^>]+>/g, "").length > 8 && (m2[1].match(/<[a-z]/g) || []).length === (m2[1].match(/<\//g) || []).length) { h = m2[1]; det = m2[2]; }
      var badge = pm ? '<em class="mtbadge ' + (/[+＋]/.test(pm[2]) ? "up" : "dn") + '">' + (/[+＋]/.test(pm[2]) ? "▲ +" : "▼ −") + pm[3] + pm[4] + "</em>" : "";
      return '<i class="rpl' + (badge ? " mtrow" : "") + '"><span class="mtrt">' + mtLead(mtNumHtml(h)) + (det ? '<small class="mtrd">' + mtNumHtml(det) + "</small>" : "") + "</span>" + badge + "</i>";
    }
    function mtLines(ls, key) {
      var raw = ls.map(function (l) { return l.replace(/^\s*[·•\-–]\s+/, ""); });
      var hs = markHtml(raw), body = [], sug = [];
      hs.forEach(function (h, i) {
        var r = raw[i];
        var rest = r.replace(/^\(제안\)\s*/, "");
        if (/^\(제안\)/.test(r) && rest.length <= 25 && raw[i + 1] && !/^\(제안\)/.test(raw[i + 1])) { body.push('<i class="rpl mtsub mtsubg"><em class="mtsugt">제안</em><em class="mtsubt">' + esc(rest) + "</em></i>"); return; }   /* 「(제안) 일지에서 보이는 것」처럼 아래 줄의 제목이면 그 자리에 */
        if (/^\(제안\)/.test(r)) { sug.push('<i class="rpl mtsug"><em class="mtsugt">제안</em>' + mtNumHtml(h.replace(/^\(제안\)\s*/, "")) + "</i>"); return; }
        var m = r.match(/^【([^】]+)】\s*(.*)$/);
        if (m) { body.push('<i class="rpl mtsub"><em class="mtsubt">' + esc(m[1]) + "</em>" + (m[2] ? " " + mtNumHtml(esc(m[2])) : "") + "</i>"); return; }
        if (/^※/.test(r)) { body.push('<i class="rpl mtnote">' + mtNumHtml(h) + "</i>"); return; }
        body.push(mtRow(h, r));
      });
      var SHOW = 3, out;
      if (body.length > SHOW + 1) {
        var op = (window.__CS_MTOPEN || {})[key];
        out = body.slice(0, SHOW).join("") + '<details class="mtmore" data-key="' + esc(key || "") + '"' + (op ? " open" : "") + '><summary><span class="mtmo">▼ 나머지 ' + (body.length - SHOW) +
              '줄 더 보기</span><span class="mtmc">▲ 접기</span></summary>' + body.slice(SHOW).join("") + "</details>";
      } else out = body.join("");
      if (sug.length) out += '<div class="mtsugs">' + sug.join("") + "</div>";
      return out;
    }
    if (!window.__CS_MTOPEN) {
      window.__CS_MTOPEN = {};
      document.addEventListener("toggle", function (e) { var d = e.target; if (d && d.classList && d.classList.contains("mtmore")) window.__CS_MTOPEN[d.dataset.key] = d.open; }, true);
      document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest(".mtallbtn"); if (!b) return;
        var box = b.closest(".rppane") || document, ds = box.querySelectorAll("details.mtmore"), open = b.dataset.open !== "1";
        ds.forEach(function (d) { d.open = open; window.__CS_MTOPEN[d.dataset.key] = open; });
        b.dataset.open = open ? "1" : ""; b.textContent = open ? "▲ 모두 접기" : "▼ 모두 펼치기";
      });
    }
    function mtKpi() {
      function v(k) { var el = document.querySelector('.cin[data-k="' + k + '"]') || form.querySelector('[data-k="' + k + '"]'); return el ? String(el.value || "").trim() : ""; }
      function d(id) { var td = document.querySelector('.cdiff[data-for="' + id + '"]'); if (!td) return { t: "", c: "" }; var t = td.textContent.trim(); return { t: t === "—" ? "" : t, c: /\bup\b/.test(td.className) ? "up" : /\bdown\b/.test(td.className) ? "down" : "" }; }
      var cards = [];
      function card(lab, val, unit, sub, cls) { if (!val) return; cards.push('<div class="mtk ' + (cls || "") + '"><span class="mtkl">' + esc(lab) + '</span><b class="mtkv">' + esc(val) + '<small>' + esc(unit || "") + '</small></b>' + (sub ? '<span class="mtks">' + esc(sub) + "</span>" : "") + "</div>"); }
      var t5 = v("cn5"), dd = v("cn25"), d6 = d("6");
      card("매출 합계", t5, "원", dd ? "영업 " + dd + "일" : "", "wide");
      /* 11/25 사장님 「손익분기점 어디에 있어?」 — 손익분기점 칸(ag307) 숫자를 맨 위 카드로 · 지금 매출이 몇 %인지 */
      var bepT = v("ag307"), bm = /손익분기 매출 약 ([\d,]+)만/.exec(bepT), bb = /평달 기준[^\n]*?약 ([\d,]+)만/.exec(bepT);
      var bdoc = null; try { bdoc = JSON.parse(localStorage.getItem("cafesui.bep." + ((mEl && mEl.value) || "")) || "null"); } catch (e) {}
      if (bdoc && bdoc.be) {   /* 매달 넣는 손익분기 숫자(cafesui.bep.<달>)가 있으면 그걸로 — 칸 글보다 먼저 */
        var mn = function (n) { return Math.round(n / 1e4).toLocaleString("ko-KR"); };
        bm = [0, mn(bdoc.be)]; bb = bdoc.baseBe ? [0, mn(bdoc.baseBe)] : null;
      }
      if (bm) {
        var bv = +bm[1].replace(/,/g, "") * 1e4, gv = +String(t5).replace(/[^\d]/g, "") || 0, pc = gv ? Math.round(gv / bv * 100) : 0;
        var bbv = bb ? +bb[1].replace(/,/g, "") * 1e4 : 0, pc2 = gv && bbv ? Math.round(gv / bbv * 100) : 0;
        card("💰 손익분기점", bm[1] + "만", "원", (pc ? "지금 " + pc + "%" + (pc >= 100 ? " ✔ 넘음" : " · " + Math.round((bv - gv) / 1e4).toLocaleString("ko-KR") + "만 남음") : "") + (bb ? " · 평달 기준 " + bb[1] + "만" + (pc2 ? " (" + pc2 + "%)" : "") : ""), "wide " + (pc >= 100 ? "up" : "warn"));
      }
      card("하루 매출", v("cn6"), "원", d6.t ? "작년보다 " + d6.t : "", d6.c);
      /* 11/25 사장님 「영업일수가 안 적혀 있는 것 같다」 · 「지난달이랑 비교」 → 영업일수 카드 · 유입(지난달 대비) 카드 */
      card("영업일수", dd, "일", v("cy25") ? "작년 " + v("cy25") + "일" : "", "");
      var d20 = d("20"), d23 = d("23");
      card("플레이스 유입", v("cn20"), "회", d20.t ? "지난달 " + d20.t : "", d20.c);
      card("재방문율", v("cn23").replace(/%$/, ""), "%", d23.t ? "지난달 " + d23.t + "%p" : "", d23.c);
      [["10", "에그타르트"], ["11", "조각케이크"], ["12", "홀케이크"], ["13", "별조각"]].forEach(function (x) {
        var dx = d(x[0]); card(x[1], v("cn" + x[0]), "개", dx.t ? "작년 " + dx.t : "", dx.c);
      });
      var w = v("ag344"), c = v("ag320"), r = v("ag324");
      if (w) card("폐기 · 서비스", w.replace(/\B(?=(\d{3})+(?!\d))/g, ","), "원", "판매가 기준", "warn");
      if (c) card("컴플레인", c, "건", r ? "환불 " + r.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "원" : "", "warn");
      return cards.length ? '<div class="mtkpi"><div class="mtkh">📊 이 달 한눈에</div><div class="mtkg">' + cards.join("") + "</div></div>" : "";
    }
    /* 내년도 미리 보기 카드 — cafesui.bep.<내년> (Claude가 경영노트 공식으로 넣는 매출 숫자만 · 비용 금액 없음) */
    function nyCards(when) {
      var y = +String(when).slice(0, 4) + 1, b = null;
      try { b = JSON.parse(localStorage.getItem("cafesui.bep." + y) || "null"); } catch (e) {}
      if (!b || !b.m || !b.sum) return "";
      var M = function (n) { return Math.round(n / 1e4).toLocaleString("ko-KR"); };
      var EOK = function (n) { var e = Math.floor(n / 1e8), r = Math.round((n - e * 1e8) / 1e4); return (e ? e + "억 " : "") + (r ? r.toLocaleString("ko-KR") + "만" : ""); };
      var S = b.sum, D = S.d || 1, pd26 = S.s26 / (S.d26 || 1), g = (S.goal / S.s26 - 1) * 100;
      var k = function (lab, val, unit, sub, cls) { return '<div class="mtk ' + (cls || "") + '"><span class="mtkl">' + esc(lab) + '</span><b class="mtkv">' + esc(val) + "<small>" + esc(unit) + '</small></b><span class="mtks">' + esc(sub) + "</span></div>"; };
      var h = '<div class="mtkpi mtny"><div class="mtkh">📅 ' + y + "년 한눈에 · 최저 매출 · 지킬 선 · 목표</div><div class=\"mtkg\">" +
        k("🚨 최저 매출 (손익분기점) · 한 달", M(S.be / 12), "만 원", "하루 " + M(S.be / D) + "만 · 이 아래면 적자", "down") +
        k("🛡 지킬 선 · 한 달", M(S.life / 12), "만 원", "하루 " + M(S.life / D) + "만 · 생활비 · 세금까지", "warn") +
        k("🎯 목표 · 한 달 평균", M(S.goal / 12), "만 원", "하루 " + M(S.goal / D) + "만 · 1년 " + EOK(S.goal) + " · 올해 +" + Math.round(g) + "%", "up") +
        k("📊 올해 (" + (y - 1) + ") · 한 달 평균", M(S.s26 / 12), "만 원", "하루 " + M(pd26) + "만 · 1년 " + EOK(S.s26) + (pd26 >= S.life / D ? " · 지킬 선 넘음" : " · 지킬 선까지 하루 " + M(S.life / D - pd26) + "만 모자람"), pd26 >= S.life / D ? "up" : "") +
        "</div>";
      var c = "";
      for (var i = 1; i <= 12; i++) {
        var x = b.m[i]; if (!x) continue;
        var gp = x.goal / x.d, p26 = x.s26 / (x.d26 || 1), up = Math.round((gp / p26 - 1) * 100);
        c += '<div class="mtk mtym' + (x.up ? " warn" : " up") + '"><span class="mtkl">' + i + "월" + (x.up ? " ⚠" : "") + '</span><b class="mtkv">' + M(x.goal) + '<small>만</small></b><span class="mtks">하루 ' + M(gp) + "만 · 올해 +" + up + '%</span><span class="mtks mtymb">최저 ' + M(x.be / x.d) + "만 · 지킬 " + M(x.life / x.d) + "만</span></div>";
      }
      h += '<div class="mtkh mtkh2">🗓 달마다 목표 매출 <small>⚠ = 올해 +10%로는 지킬 선에 못 미쳐 지킬 선까지 올린 달</small></div><div class="mtyg">' + c + "</div>";
      /* 12/30 사장님 「적자 · 손익분기점 · 흑자 구간 분석해서 표로」 */
      var W = function (n) { return (n < 0 ? "−" : n > 0 ? "+" : "") + M(Math.abs(n)) + "만"; };
      if (b.band && b.band.length) {
        var zt = '<div class="mtkh mtkh2">🚦 하루 매출이 이러면 <small>한 달 평균 영업 26일 기준</small></div><div class="mtzw"><table class="mtz"><thead><tr><th>하루 매출</th><th>한 달 매출</th><th>가게 손익</th><th>생활비 · 세금까지 내면</th><th>구간</th></tr></thead><tbody>';
        b.band.forEach(function (x) {
          var p = x.pd / 1e4, z = x.shop < -5e4 ? ["zr", "🔴 적자"] : x.live < -5e4 ? (Math.abs(x.shop) <= 5e4 ? ["zb", "⚖ 손익분기점"] : ["zy", "🟡 본전 구간 (생활비 모자람)"]) : (Math.abs(x.live) <= 5e4 ? ["zg", "🛡 지킬 선"] : ["zg", "🟢 흑자"]);
          var tag = Math.abs(x.pd - S.goal / D) < 1.5e4 ? " · 🎯 목표" : Math.abs(x.pd - pd26) < 1.5e4 ? " · 📊 올해" : "";
          zt += '<tr class="' + z[0] + (tag ? " ztag" : "") + '"><th>' + p + "만</th><td>" + M(x.s) + "만</td><td>" + W(x.shop) + "</td><td>" + W(x.live) + "</td><td>" + z[1] + tag + "</td></tr>";
        });
        h += zt + "</tbody></table></div>";
      }
      var mt = '<div class="mtkh mtkh2">📅 달마다 구간 <small>그 달 하루 매출이 어디에 들면 · 오른쪽 = 올해 하루 매출이면</small></div><div class="mtzw"><table class="mtz mtzm"><thead><tr><th>달</th><th>🔴 적자</th><th>🟡 본전 구간</th><th>🟢 흑자</th><th>🎯 목표</th><th>올해 하루면</th></tr></thead><tbody>';
      var cnt = { zr: 0, zy: 0, zg: 0 };
      for (var j = 1; j <= 12; j++) {
        var q = b.m[j]; if (!q) continue;
        var be = q.be / q.d, lf = q.life / q.d, p6 = q.s26 / (q.d26 || 1), zz = p6 < be ? ["zr", "🔴 적자"] : p6 < lf ? ["zy", "🟡 본전"] : ["zg", "🟢 흑자"]; cnt[zz[0]]++;
        mt += "<tr><th>" + j + "월</th><td>" + M(be) + "만 아래</td><td>" + M(be) + "~" + M(lf) + "만</td><td>" + M(lf) + "만 이상</td><td><b>" + M(q.goal / q.d) + "만</b></td><td class=\"" + zz[0] + '">' + (p6 / 1e4).toFixed(1) + "만 " + zz[1] + "</td></tr>";
      }
      h += mt + '</tbody></table></div><p class="mtzsum">올해 매출 그대로면 🔴 적자 ' + cnt.zr + "달 · 🟡 본전 " + cnt.zy + "달 · 🟢 흑자 " + cnt.zg + "달 → 목표대로 팔면 12달 모두 🟢</p>";
      return h + "</div>";
    }
    function report() {
      var when = mEl.value || thisMonth();
      var head = when.replace("-", "년 ") + "월";
      var html = '<div class="rptitle">' + esc(title) + '</div>' +
                 '<div class="rpmeta">' + head +
                 (whoEl && whoEl.value ? " · " + esc(whoEl.value) : "") +
                 esc(rankEl && rankEl.value.trim() ? " · " + rankEl.value.trim() : "") +
                 '</div>';
      if (formId === "mtForm") html += mtKpi() + '<div class="mtallrow"><span>📝 회의 내용 — 줄이 많은 칸은 앞 3줄만 보여요</span><button type="button" class="mtallbtn">▼ 모두 펼치기</button></div>';
      var rank = rankEl && rankEl.value.trim() ? " · " + rankEl.value.trim() : "";
      var text = ["[" + title + "] " + head +
                  (whoEl && whoEl.value ? " · " + whoEl.value : "") + rank];
      var any = false;

      if (tableSel) {
        document.querySelectorAll(tableSel).forEach(function (wrap) {
          var rows = "", lines = [];
          wrap.querySelectorAll("tbody tr").forEach(function (tr) {
            var a = tr.querySelector('[data-col="prev"]');
            var b = tr.querySelector('[data-col="now"]');
            var m = tr.querySelector(".memo");
            var av = a ? a.value.trim() : "", bv = b ? b.value.trim() : "";
            var mv = m ? m.value.trim() : "";
            if (!av && !bv && !mv) return;
            var name = tr.querySelector("th").firstChild.textContent.trim();
            var diff = tr.querySelector(".cdiff").textContent.trim();
            var val = (av || "—") + " → " + (bv || "—") +
                      (diff && diff !== "—" ? " (" + diff + ")" : "");
            var dcls = /\bup\b/.test(tr.querySelector(".cdiff").className) ? " up" : /\bdown\b/.test(tr.querySelector(".cdiff").className) ? " down" : "";
            if (formId === "mtForm") {   /* 11/25 비교표 줄 카드: 이름 · 차이 딱지 / 이번 달 큰 숫자 · 작년 · 값이 없으면 메모 */
              var emp = !av && !bv, key = /총합계|일 매출/.test(name);
              rows += '<tr class="rpr' + dcls + (key ? " rpkey" : "") + (emp ? " rpempty" : "") + '"><th>' + esc(name) + "</th><td>" + esc(av || "—") + "</td><td>" + esc(bv || "—") +
                      '</td><td class="rpdiff' + dcls + '">' + (emp ? "✏ 아직 안 적음" : esc(diff && diff !== "—" ? diff : "")) + "</td>" +
                      (emp && mv ? '<td class="rpmemo">' + esc(mv) + "</td>" : "") + "</tr>";
            } else
            rows += "<tr><th>" + esc(name) + "</th><td>" + esc(av || "—") + "</td><td>" + esc(bv || "—") +
                    '</td><td class="rpdiff' + dcls + '">' + esc(diff && diff !== "—" ? diff : "") + "</td></tr>";
            lines.push(name + " " + val + (mv ? " — " + mv : ""));
          });
          if (!rows) return;
          any = true;
          var ttl = wrap.querySelector(".cmph").firstChild.textContent.trim() + (wrap.dataset.prev ? " (" + wrap.dataset.prev + " → 이번 달)" : "");
          html += '<div class="rpsec rpsecT"><h4>' + esc(ttl) + "</h4>" +
                  '<table class="rpnums rpcmp' + (wrap.dataset.prev ? " rpmo" : "") + '"><tr class="rpch"><th></th><td>' + esc(wrap.dataset.prev || "작년") + '</td><td>이번 달</td><td>차이</td></tr>' + rows + "</table></div>";   /* 11/25 유입 표는 지난달과 비교 */
          text.push("");
          text.push("[" + ttl + "]");
          text.push(lines.join(NL));
        });
      }

      if (box) {
        var rows = "", sum = [], miss = [];
        box.querySelectorAll(".rvsec").forEach(function (sec) {
          if (sec.hidden) return;
          if (sec.classList.contains("lv-pre")) {
            var h4 = { s: 0, m: 0, b: 0 }, n4 = 0, gi = gradeInfo(), fc4 = (gi && gi.fc) || "s";
            sec.querySelectorAll("tbody tr").forEach(function (tr) {
              n4++;
              tr.querySelectorAll(".rck").forEach(function (c) { if (c.checked) h4[c.dataset.col]++; });
              var f = tr.querySelector('.rck[data-col="' + fc4 + '"]'); if (f && !f.checked) miss.push(tr.querySelector(".rq").textContent);
            });
            if (!h4.s && !h4.m) return;
            any = true;
            var t4 = sec.querySelector(".rvsh").firstChild.nextSibling.textContent.trim();
            var v4 = "본인 " + h4.s + " · 매니저 확인 " + h4.m + " / " + n4;
            rows += "<tr><th>" + esc(t4) + "</th><td>" + v4 + "</td></tr>";
            sum.push(t4 + " " + v4);
            return;
          }
          var all = Array.prototype.slice.call(sec.querySelectorAll(".rck"));
          var hit = all.filter(function (c) { return c.checked; }).length;
          if (!hit) return;
          any = true;
          var ttl = sec.querySelector(".rvsh").firstChild.nextSibling.textContent ||
                    sec.querySelector(".rvsh").textContent;
          ttl = ttl.replace(/\s*\d+ \/ \d+\s*$/, "").trim();
          rows += "<tr><th>" + esc(ttl) + "</th><td>" + hit + " / " + all.length +
                  "</td></tr>";
          sum.push(ttl + " " + hit + "/" + all.length);
          all.forEach(function (c) {
            if (!c.checked) miss.push(c.closest("tr").querySelector(".rq").textContent);
          });
        });
        if (rows) {
          var vis2 = cksOn();
          if (level === "예비매니저") vis2 = vis2.filter(function (c) { var gi2 = gradeInfo(); return c.dataset.col === ((gi2 && gi2.fc) || "s"); });
          var on = vis2.filter(function (c) { return c.checked; }).length;
          html += '<div class="rpsec"><h4>체크 결과' + (levelBox ? " (" + (level === "예비매니저" ? "예비 매니저" : level + "급") + ")" : "") + " · " + on + " / " + vis2.length +
                  '</h4><table class="rpnums">' + rows + "</table>";
          if (miss.length) {
            html += '<div class="rpitem"><b>아직 못 지킨 것 ' + miss.length + '가지</b>' +
                    "<span>" + esc(miss.join(" / ")) + "</span></div>";
          }
          html += "</div>";
          text.push("");
          text.push("[체크 결과" + (levelBox ? " · " + (level === "예비매니저" ? "예비 매니저" : level + "급") : "") + "] " + on + " / " + vis2.length);
          text.push(sum.join(" · "));
          if (miss.length) {
            text.push("못 지킨 것: " + miss.join(" / "));
          }
          var g = gradeBox ? gradeInfo() : null;
          if (g && g.letter) {
            var gl = g.letter + "등급 (체크 비율 평균 " + g.pct + "%) → 성과급 " + (g.rate ? "기본급의 " + g.rate + "%" : "없음");
            var pdn = periodOf(when); gl += " · " + pdn.name + " " + pdn.year + " 지급분에 포함";
            if (g.pre) gl = g.letter + "등급 (" + COLN[g.fc] + " 기준 " + g.pct + "%) · " + ["s", "m"].map(function (c) { return COLN[c] + " " + (g.cols[c] == null ? "–" : g.cols[c] + "%"); }).join(" · ") + " · 지급은 사장님이 정함";
            html += '<div class="rpsec"><h4>' + (g.pre ? "등급 (본인 · 매니저 확인)" : "성과급 등급") + '</h4><div class="rpitem"><b>' + esc(gl) + "</b>" +
                    "<span>자동 계산 · 최종 등급은 월말 면담에서 사장님이 확정</span></div></div>";
            text.push("[성과급 등급] " + gl + " (자동 계산 · 면담에서 확정)");
          }
        }
      }

      var secN = 0, nySeen = false;
      form.querySelectorAll(".fsec").forEach(function (sec) {
        var items = "", lines = [];
        sec.querySelectorAll(".frow").forEach(function (row) {
          var el = row.querySelector(".fin");
          var v = (el.value || "").trim();
          if (!v) return;
          var name = row.querySelector(".flab span").textContent;
          var ls = splitLines(v), hs = markHtml(ls);
          if (formId === "mtForm") items += '<div class="rpitem mtcard"><b>' + esc(name) + '<small class="mtcnt">' + ls.length + "줄</small></b><span>" + mtLines(ls, (el.dataset.k || name)) + "</span></div>";
          else
          items += '<div class="rpitem"><b>' + esc(name) + "</b><span>" +
                   (ls.length > 1 ? hs.map(function (l) { return '<i class="rpl">' + l + "</i>"; }).join("") : hs[0]) +
                   "</span></div>";
          lines.push("· " + name + ": " + oneLine(markPlain(v)));
        });
        if (!items) return;
        any = true;
        var ttl = sec.querySelector(".fsh").textContent;
        secN++;
        var tone = "", ico = "";
        if (formId === "mtForm") {
          var TN = [[/내년/, "goal", "📅"], [/매출/, "money", "💰"], [/유입/, "flow", "🔍"], [/컴플레인/, "warn", "⚠️"], [/응대/, "care", "🙋"], [/시스템/, "sys", "⚙️"], [/맛/, "taste", "🍓"], [/잘한/, "good", "👍"], [/개선/, "fix", "🛠"], [/전략/, "goal", "🧭"], [/목표/, "goal", "🎯"], [/준비/, "prep", "📦"]];
          TN.some(function (t) { if (t[0].test(ttl)) { tone = " mt-" + t[1]; ico = /^\W/.test(ttl.trim()) && !/^[가-힣]/.test(ttl.trim()) ? "" : t[2] + " "; return true; } });
        }
        if (formId === "mtForm" && /내년/.test(ttl)) items = nyCards(mEl.value || thisMonth()) + items;   /* 12/30 사장님 「이런 느낌으로」 — 내년 최저 매출 · 지킬 선 · 목표 · 달마다 목표를 카드로 */
        var isNy = formId === "mtForm" && /내년/.test(ttl); if (isNy) nySeen = true;
        html += '<div class="rpsec' + tone + (isNy ? " mtnextsec" : "") + '"><h4>' + (formId === "mtForm" ? '<em class="mtno">' + secN + "</em>" : "") + esc(ico + ttl) + "</h4>" + items + "</div>";
        text.push("");
        text.push("[" + ttl + "]");
        text.push(lines.join(NL));
      });

      if (formId === "mtForm" && !nySeen) {   /* 「📅 내년도 미리 보기」 단추를 눌렀는데 이 달엔 그 묶음이 비었을 때 */
        var nyc = nyCards(mEl.value || thisMonth());
        html += '<div class="rpsec mt-goal mtnextsec' + (/-12$/.test(mEl.value || thisMonth()) && nyc ? "" : " mtnextonly") + '"><h4>📅 내년도 미리 보기</h4>' + (nyc || '<div class="rpitem"><b>아직 없어요</b><span>12월 회의에서 「내용 쓰기 → 📅 내년도 미리 보기」 칸을 채우면 여기에 나와요</span></div>') + "</div>";
      }
      if (!any) html += '<div class="rpempty">오른쪽에 쓰기 시작하면' +
                        '<br>여기에 정리됩니다</div>';
      if (repEl) repEl.innerHTML = html;
      return any ? text.join(NL) : "";
    }
    mEl.value = thisMonth();
    load();
    report();
    if (formId === "mtForm") { var mtRepT = 0; window.__CS_MTREP = function () { clearTimeout(mtRepT); mtRepT = setTimeout(report, 250); }; }
    mEl.addEventListener("change", function () { load(); report(); });
    if (whoEl) whoEl.addEventListener("change", function () { load(); report(); });
    ins.forEach(function (el) {
      el.addEventListener("input", function () {
        el.classList.toggle("filled", !!el.value.trim());
        save();
        report();
      });
    });
    if (tableSel) {
      document.querySelectorAll(tableSel + " .cin").forEach(function (el) {
        el.addEventListener("input", report);
      });
    }
    cks.forEach(function (el) {
      el.addEventListener("change", function () {
        el.closest("tr").classList.toggle("done", el.checked);
        save();
        report();
      });
    });
    if (rankEl) rankEl.addEventListener("input", function () { save(); report(); });
    if (levelBox) rankEl.addEventListener("change", function () { level = rankEl.value === "점장" || rankEl.value === "예비매니저" ? rankEl.value : "매니저"; applyLevel(); save(); report(); });

    document.getElementById(clearId).addEventListener("click", function () {
      if (!window.confirm("이 평가지의 체크와 글을 전부 지웁니다. 정말 지울까요?")) return;
      ins.forEach(function (el) { el.value = ""; el.classList.remove("filled"); touched[el.dataset.k] = true; });
      cks.forEach(function (el) {
        el.checked = false; el.closest("tr").classList.remove("done"); touched[el.dataset.k] = true;
      });
      save();
      report();
      if (msg) msg.textContent = "지웠습니다";
    });
    document.getElementById(copyId).addEventListener("click", function () {
      var text = report();
      if (!text) { if (msg) msg.textContent = "아직 쓴 내용이 없습니다"; return; }
      var done = function () { if (msg) msg.textContent = "복사됐습니다"; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fb);
      } else { fb(); }
      function fb() {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); }
        catch (e) { if (msg) msg.textContent = "복사가 안 됩니다"; }
        ta.remove();
      }
    });
  }
  bindForm("mtMonth", "mtForm", "mtMsg", "mtCopy", "mtClear",
           "cafesui.meeting", "카페스이 월말회의", null, "mtReport", ".cmpwrap");
  bindForm("rvMonth", "rvForm", "rvMsg", "rvCopy", "rvClear",
           "cafesui.review", "월말 성과 체크", "rvWho", "rvReport", null,
           "rvChecks", "rvCount", "rvRank");
  // 📸 제품 사진 공유(t509 · 주 1~2번 · 각자) — 이번 주(월~토) 누가 몇 번 체크했는지 줄 아래에 (10/27 사장님)
  (function () {
    var els = [document.getElementById("phWeek"), document.getElementById("phWeek2")].filter(Boolean); if (!els.length) return;
    var PEOPLE = window.__CS_STAFF ? window.__CS_STAFF() : ["정항아", "박혜빈", "이해선"];
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function paint() {
      var now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)), cnt = {};
      for (var i = 0; i < 6; i++) {
        var d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i); if (d > now) break;
        var o = {}; try { o = JSON.parse(localStorage.getItem("cafesui.todo." + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())) || "{}") || {}; } catch (e) {}
        ["t509", "t514"].forEach(function (k) { var v = o[k]; if (!v) return; var n = typeof v === "string" ? v : "이름 없음"; cnt[n] = (cnt[n] || 0) + 1; });   /* 11/20 미들 t509 + 케이크 담당 t514 같이 셈 */
      }
      var names = PEOPLE.slice(); Object.keys(cnt).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
      var hh = "이번 주 " + names.map(function (n) { var c = cnt[n] || 0; return '<b class="' + (c ? "ok" : "") + '">' + n + (n === "사장님" || n === "이름 없음" ? "" : "님") + " " + c + "번</b>"; }).join(""); els.forEach(function (el) { el.innerHTML = hh; });
    }
    paint();
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('#tp2 .box, .tab[data-p="tp2"]')) setTimeout(paint, 300); }, true);
    window.addEventListener("cs:remote", function () { setTimeout(paint, 400); });
  })();
  // 월말 평가는 본인 · 평가하는 매니저 · 사장님만 (10/27 사장님 「그 직원만 볼 수 있게」)
  //   사장님 = 모두 · 정항아님 = 본인 + 박혜빈님(예비 매니저 평가) · 박혜빈님 = 본인만 · 그 밖의 사람은 탭을 숨김
  (function () {
    var who = document.getElementById("rvWho"); if (!who) return;
    var me = meNow(), SEE = { "사장님": null, "정항아": ["정항아", "박혜빈"], "박혜빈": ["박혜빈"] };
    if (!(me in SEE)) { document.querySelectorAll('.tab[data-p="tp8"]').forEach(function (b) { b.hidden = true; }); return; }
    var allow = SEE[me]; if (!allow) return;
    Array.prototype.slice.call(who.options).forEach(function (o) { if (o.value && allow.indexOf(o.value) < 0) o.remove(); });
    if (!who.value) { who.value = me; who.dispatchEvent(new Event("change")); }
  })();

  // 마감 일지 — 채우고 복사해서 텔레그램으로
  (function () {
    var dateEl = document.getElementById("lgDate");
    var whoEl = document.getElementById("lgWho");
    var msgEl = document.getElementById("lgMsg");
    var copyEl = document.getElementById("lgCopy");
    var clearEl = document.getElementById("lgClear");
    if (!dateEl) return;
    var inputs = Array.prototype.slice.call(document.querySelectorAll(".lgin[data-k]"));

    function today() {
      var d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
             "-" + String(d.getDate()).padStart(2, "0");
    }
    function keyFor() { return "cafesui.log." + (dateEl.value || today()); }
    window.__CS_OPEN_LOG = function (d) { dateEl.value = d; load(); report(); drawList(); };

    // base: 이 화면이 마지막으로 읽거나 저장한 값. 저장할 때 이 화면에서 바꾼 칸만 쓰고,
    // 안 건드린 칸은 서버(다른 기기)의 최신 내용을 그대로 둔다 — 옛 화면으로 남의 글을 덮어쓰는 사고 방지
    var base = {};
    // 「서비스 나간 것」은 폐기 칸으로 합쳤다 — 예전에 적어 둔 날만 그 칸을 보여준다 (기록은 그대로)
    function legacy163() {
      // 「사장님 업무」(lf141)도 근무표 자동 띠로 바꿨다 — 예전에 적어 둔 날만 그 칸을 보여준다 (기록은 그대로)
      // 12/7 사장님 「과일 메모 이건 빼죠」 — lf124도 예전에 적어 둔 날만 보임 (기록은 그대로)
      ["lf163", "lf141", "lf124"].forEach(function (k) {
        var el = document.querySelector('.lgin[data-k="' + k + '"]'); if (!el) return;
        var row = el.closest(".mrow2, .lginrow"); if (row) row.style.display = el.value.trim() ? "" : "none";
      });
      if (window.__CS_PAINTBOSS) window.__CS_PAINTBOSS();
      if (window.__CS_FIN) window.__CS_FIN();   // 🍓 과일 입고 줄 (js/fruitin.js)
    }
    function load() {
      var data = {};
      try {
        var raw = localStorage.getItem(keyFor());
        if (raw) data = JSON.parse(raw) || {};
      } catch (e) {}
      var hb = document.getElementById("lgHol");
      if (hb) { var hv = (window.__CS_HOL || {})[dateEl.value || today()]; hb.textContent = hv ? "🇰🇷 " + hv : ""; hb.hidden = !hv; }
      whoEl.value = data.who || "";
      var by = data.by || {}, bl0 = data.bl || {}, ow0 = data.ow || {};
      base = {};
      inputs.forEach(function (el) {
        el.value = (data.f && data.f[el.dataset.k]) || "";
        base[el.dataset.k] = el.value;
        el.classList.toggle("filled", !!el.value.trim());
        paintLines(el, bl0[el.dataset.k], by[el.dataset.k], ow0[el.dataset.k]);
        tagAuthors(el, bl0[el.dataset.k], ow0[el.dataset.k], by[el.dataset.k]);
      });
      legacy163();
      undoBtnPaint(); mePaint();
      var n = inputs.filter(function (el) { return el.value.trim(); }).length;
      msgEl.textContent = n ? n + "개 항목 작성됨" : "";
    }
    // 지금 이 이름으로 저장된다는 걸 버튼 옆에 크게 — 공용 컴퓨터에 남은 다른 사람 이름으로 쓰는 사고 방지
    function mePaint() {
      var el = document.getElementById("lgMe"); if (!el) return;
      var n = meNow(); if (!n) { el.hidden = true; return; }
      el.hidden = false; el.className = "lgme " + (WCLR[n] ? "w" + WCLR[n] : "");
      el.innerHTML = "✍️ 지금 " + esc(n === "사장님" ? n : n + "님") + " 이름으로 저장 <button type=\"button\">내가 아니에요</button>";
      el.querySelector("button").onclick = function () { var b = document.getElementById("myOff"); if (b) b.click(); };
    }
    // ↩ 되돌리기 — 저장하기 바로 전 모습을 이 기기에 남겨 두고(글 쓰는 한 묶음마다 1개 · 날짜별 최대 30개), 누르면 한 단계씩 되돌린다
    var UNDO_PRE = "cafesui.ui.undo.", undoLast = {};
    // 10/23 19:21 사고: 예전 판에서 담긴 「시각 없는 옛 모습」(17:35)이 기록에 남아 있다가, v255에서 단추가 다시 보이자 누른 순간 일지가 또 17:35로 돌아감
    // → 시각(_at)이 없거나 5분 넘은 모습은 버린다 (되돌리기는 정말 몇 분 안 것만)
    function undoList(k) {
      var a = []; try { a = JSON.parse(localStorage.getItem(UNDO_PRE + k.slice(12)) || "[]") || []; } catch (e) { return []; }
      var lim = Date.now() - 300000, b = a.filter(function (j) { try { var o = JSON.parse(j) || {}; return o._at && o._at > lim; } catch (e) { return false; } });
      if (b.length !== a.length) try { localStorage.setItem(UNDO_PRE + k.slice(12), JSON.stringify(b)); } catch (e) {}
      return b;
    }
    // 10/23 고침: 예전엔 6초 안에 이어 쓰면 기다리는 시계를 계속 늦춰서, 쉬지 않고 쓰면 「바로 전 모습」이 수십 분 전 모습이 됐음
    // (18:37 그걸 되돌려 그 뒤 쓴 칸 7개가 지워짐) → 이제 마지막으로 담은 때부터 6초가 지나면 무조건 새로 담는다 (되돌려도 몇 초 전으로만)
    function undoPush(k, old) {
      var now = Date.now(); if (undoLast[k] && now - undoLast[k] < 6000) return;
      undoLast[k] = now;
      old = Object.assign({}, old || {}); old._at = now;
      var ls = undoList(k), snap = JSON.stringify(old);
      if (ls.length && ls[ls.length - 1] === snap) return;
      ls.push(snap); if (ls.length > 30) ls.shift();
      try { localStorage.setItem(UNDO_PRE + k.slice(12), JSON.stringify(ls)); } catch (e) {}
      undoBtnPaint();
    }
    function undoBtnPaint() {
      var b = document.getElementById("lgUndo"); if (!b || b.hidden) return;
      var n = undoList(keyFor()).length; b.disabled = !n; b.textContent = n ? "↩ 되돌리기 (" + n + ")" : "↩ 되돌리기";
    }
    (function () {
      var b = document.getElementById("lgUndo"); if (!b) return;
      b.addEventListener("click", function () {
        // 10/23 사고: 쉬지 않고 이어 쓰면 「바로 전 모습」이 수십 분 전 모습이라, 누르면 그 뒤에 쓴 칸이 통째로 지워졌음(18:37 혜빈님 글 7칸).
        // 단추는 숨기고(되돌리기 기록은 「🛟 빈 칸에 되살리기」 후보로만 씀) 되살리기는 「🕘 저장 기록」(서버 기록 · 덧붙이기만)으로
        var k = keyFor(), ls = undoList(k); if (!ls.length) return;
        var prev = JSON.parse(ls[ls.length - 1] || "{}"), cur = {}; try { cur = JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) {}
        var pf = prev.f || {}, cf = cur.f || {}, names = [];
        Object.keys(Object.assign({}, pf, cf)).forEach(function (fk) {
          if ((pf[fk] || "") === (cf[fk] || "")) return;
          var el = document.querySelector('.lgin[data-k="' + fk + '"]'); names.push(el ? (el.getAttribute("aria-label") || fk).replace(/<[^>]*>.*$/, "").trim() : fk);
        });
        if (!names.length) { ls.pop(); try { localStorage.setItem(UNDO_PRE + k.slice(12), JSON.stringify(ls)); } catch (e) {} undoBtnPaint(); msgEl.textContent = "되돌릴 게 없습니다"; return; }
        var ago = prev._at ? Math.round((Date.now() - prev._at) / 1000) : null, agoT = ago == null ? "바로 전" : ago < 90 ? ago + "초 전" : Math.round(ago / 60) + "분 전";
        if (!confirm("이 칸들을 " + agoT + " 모습으로 되돌릴까요?\n\n· " + names.join("\n· ") + (ago != null && ago > 300 ? "\n\n⚠ 5분 넘게 전 모습이에요 — 그 뒤에 쓴 글이 이 칸들에서 빠집니다" : ""))) return;
        ls.pop(); try { localStorage.setItem(UNDO_PRE + k.slice(12), JSON.stringify(ls)); } catch (e) {}
        // 바뀐 칸만 되돌린다 (다른 칸은 지금 그대로)
        var out = cur; out.f = out.f || {}; out.by = out.by || {}; out.bl = out.bl || {}; out.ow = out.ow || {};
        Object.keys(Object.assign({}, pf, cf)).forEach(function (fk) {
          if ((pf[fk] || "") === (cf[fk] || "")) return;
          if (pf[fk]) out.f[fk] = pf[fk]; else delete out.f[fk];
          ["by", "bl", "ow"].forEach(function (x) { var src = prev[x] || {}; if (src[fk] != null) out[x][fk] = src[fk]; else delete out[x][fk]; });
        });
        try { localStorage.setItem(k, JSON.stringify(out)); } catch (e) {}
        undoLast[k] = 0;
        load(); report(); document.dispatchEvent(new Event("cs:log-loaded"));
        msgEl.textContent = names.length + "칸을 되돌렸습니다";
      });
    })();
    // 🛟 일지 되살리기 — 다른 기기가 옛 화면으로 덮어써서 지워진 글이 이 기기의 「되돌리기」 기록 · 매일 백업에 남아 있으면
    //    지금 비어 있는 칸만 채운다 (적힌 칸은 절대 안 건드림). 쓴 기기에서 일지를 열면 위에 빨간 띠로 알려 준다.
    function rescueFind() {
      var k = keyFor(), cur = {}; try { cur = JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) {}
      var cf = cur.f || {}, cands = [];
      try { var ll = JSON.parse(localStorage.getItem("cafesui.ui.lastlog." + k.slice(12)) || "null"); if (ll) cands.push(ll); } catch (e) {}
      undoList(k).slice().reverse().forEach(function (j) { try { cands.push(JSON.parse(j) || {}); } catch (e) {} });
      var snaps = [];
      try { for (var i = 0; i < localStorage.length; i++) { var sk = localStorage.key(i); if (sk.indexOf("cafesui.ui.snap.") === 0) snaps.push(sk); } } catch (e) {}
      snaps.sort().reverse().forEach(function (sk) {
        try { var all = JSON.parse(localStorage.getItem(sk) || "{}") || {}; if (all[k]) cands.push(JSON.parse(all[k]) || {}); } catch (e) {}
      });
      var got = {};
      inputs.forEach(function (el) {
        var fk = el.dataset.k; if (String(cf[fk] || "").trim()) return;
        for (var c = 0; c < cands.length; c++) {
          var v = (cands[c].f || {})[fk];
          if (v && String(v).trim()) { got[fk] = { v: v, by: (cands[c].by || {})[fk], bl: (cands[c].bl || {})[fk], ow: (cands[c].ow || {})[fk] }; break; }
        }
      });
      return got;
    }
    function rescuePaint() {
      var box = document.getElementById("lgRescue");
      if (!box) {
        var act = document.getElementById("lgUndo"); act = act && act.closest(".lgact"); if (!act) return;
        box = document.createElement("div"); box.id = "lgRescue"; box.className = "lgrescue"; box.hidden = true;
        act.parentNode.insertBefore(box, act.nextSibling);
        box.addEventListener("click", function (e) {
          var b = e.target.closest && e.target.closest("button"); if (!b) return;
          var hk = "cafesui.ui.rescuehide." + keyFor().slice(12);
          if (b.dataset.a === "hide") { try { localStorage.setItem(hk, box.dataset.sig || ""); } catch (er) {} box.hidden = true; return; }
          var got = rescueFind(), ks = Object.keys(got); if (!ks.length) { box.hidden = true; return; }
          var k = keyFor(), cur = {}; try { cur = JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (er) {}
          cur.f = cur.f || {}; cur.by = cur.by || {}; cur.bl = cur.bl || {};
          ks.forEach(function (fk) {
            if (String(cur.f[fk] || "").trim()) return;   // 그 사이 누가 적었으면 그대로
            cur.f[fk] = got[fk].v;
            if (got[fk].by) cur.by[fk] = got[fk].by;
            if (got[fk].bl) cur.bl[fk] = got[fk].bl;
            if (got[fk].ow) { cur.ow = cur.ow || {}; cur.ow[fk] = got[fk].ow; }
          });
          try { localStorage.setItem(k, JSON.stringify(cur)); } catch (er) {}
          load(); report(); document.dispatchEvent(new Event("cs:log-loaded"));
          msgEl.textContent = "🛟 빈 칸 " + ks.length + "개를 이 기기에 남아 있던 글로 되살렸습니다 (서버에도 저장됨)";
          rescuePaint();
        });
      }
      var got = rescueFind(), ks = Object.keys(got), sig = ks.join(",");
      var hidden = ""; try { hidden = localStorage.getItem("cafesui.ui.rescuehide." + keyFor().slice(12)) || ""; } catch (e) {}
      if (!ks.length || hidden === sig) { box.hidden = true; return; }
      box.dataset.sig = sig;
      var names = ks.map(function (fk) { var el = document.querySelector('.lgin[data-k="' + fk + '"]'); return el ? (el.getAttribute("aria-label") || fk) : fk; });
      box.innerHTML = '<b>🛟 지금 일지에는 비어 있는데, 이 기기에는 전에 적은 글이 남아 있습니다 · ' + ks.length + '칸</b>' +
        '<span>' + esc(names.slice(0, 12).join(" · ")) + (names.length > 12 ? " 외 " + (names.length - 12) + "칸" : "") + '</span>' +
        '<div><button type="button" class="prim" data-a="go">빈 칸에 되살리기</button><button type="button" data-a="hide">일부러 지운 거예요 (숨기기)</button></div>';
      box.hidden = false;
    }
    // 📅 예약 넣기 (인계사항 아래) — 한 번 적으면 일지 메모 달력(cafesui.daynotes) 그 날짜에 올라가고, 인계사항에도 한 줄 붙는다.
    //    아래에는 이 일지 날짜부터 사흘 동안의 예약이 시간순으로 보인다 (생산량 누락 방지)
    (function () {
      var box = document.getElementById("rvBox"); if (!box) return;
      var DKEY = "cafesui.daynotes", WDK = ["일", "월", "화", "수", "목", "금", "토"];
      function rd() { try { return JSON.parse(localStorage.getItem(DKEY) || "{}") || {}; } catch (e) { return {}; } }
      function pad(n) { return String(n).padStart(2, "0"); }
      function addDay(d, n) { var p = d.split("-"), x = new Date(+p[0], +p[1] - 1, +p[2] + n); return x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate()); }
      function md(d) { var p = d.split("-"), x = new Date(+p[0], +p[1] - 1, +p[2]); return (+p[1]) + "/" + (+p[2]) + "(" + WDK[x.getDay()] + ")"; }
      function logDay() { return dateEl.value || today(); }
      box.innerHTML = '<div class="rvh"><b>📅 예약 넣기</b><span>한 번 적으면 <b>메모 달력</b> 그 날짜와 <b>인계사항</b>에 같이 올라갑니다 · 연락처는 뒤 4자리만 적어도 됩니다</span></div>' +
        '<div class="rvf">' +
        '<label class="rvl"><span>날짜</span><input type="date" id="rvDate"></label>' +
        '<label class="rvl"><span>성함</span><input type="text" id="rvName" placeholder="예) 정후마"></label>' +
        '<label class="rvl"><span>결제여부</span><select id="rvPay"><option value="현결">현결 (현장 결제)</option><option value="선결">선결 (미리 결제)</option><option value="네이버">네이버 결제</option><option value="미결">미결 (아직 안 정함)</option></select></label>' +
        '<label class="rvl"><span>픽업 or 배달</span><select id="rvKind"><option>픽업</option><option>배달</option><option>매장</option></select></label>' +
        '<label class="rvl rvitem"><span>품목</span><input type="text" id="rvItem" placeholder="예) 에12 · 멜한케 1"></label>' +
        '<label class="rvl"><span>시간</span><input type="time" id="rvTime" step="600"></label>' +
        '<label class="rvl"><span>연락처</span><input type="text" id="rvTel" placeholder="뒤 4자리 (예: 1234)" inputmode="tel"></label>' +
        '<label class="rvl rvreq"><span>요청사항 (메모)</span><input type="text" id="rvReq" placeholder="예) 문구 「생일 축하해」 · 초 2개 · 보냉백"></label>' +
        '<label class="rvimp"><input type="checkbox" id="rvImp" onchange="this.parentNode.classList.toggle(\'on\',this.checked)">⭐ 매우 중요</label>' +
        '<button type="button" id="rvAdd">📅 예약 올리기</button>' +
        '</div><div class="rvmsg" id="rvMsg"></div><div class="rvlist" id="rvList"></div>';
      var $ = function (id) { return document.getElementById(id); };
      function resetDate() { $("rvDate").value = addDay(logDay(), 1); }
      resetDate();
      // 「오후 6:30」 처럼 — 지금 쓰는 캘린더 글 모양 그대로
      function ampm(t) { if (!t) return ""; var p = t.split(":"), h = +p[0]; return (h < 12 ? "오전 " : "오후 ") + (h % 12 || 12) + ":" + p[1]; }
      // 순서: 성함 / 결제여부 / 픽업or배달 / 품목 / 시간 / 연락처 / 요청사항(메모)
      function title(r) { return "주문:" + [r.name, r.pay, r.kind, r.item, r.time ? ampm(r.time) : "시간 미정"].join(" / "); }
      function line(r) { return title(r) + (r.tel ? " / " + r.tel : "") + (r.req ? " / " + r.req : ""); }
      // 📲 휴대폰 · 맥 캘린더에 넣기 — .ics 파일 (누르면 캘린더 앱이 「추가」를 묻는다)
      function ics(d, r) {
        // 한국 시간 → UTC (어느 캘린더 앱이든 시간대 헷갈리지 않게)
        var dp = d.split("-"), tp = (r.time || "12:00").split(":");
        var utc = function (addMin) { var x = new Date(Date.UTC(+dp[0], +dp[1] - 1, +dp[2], +tp[0] - 9, +tp[1] + addMin)); return x.getUTCFullYear() + pad(x.getUTCMonth() + 1) + pad(x.getUTCDate()) + "T" + pad(x.getUTCHours()) + pad(x.getUTCMinutes()) + "00Z"; };
        var dt = d.replace(/-/g, ""), tm = (r.time || "12:00").replace(":", "") + "00";
        var desc = [r.tel ? "연락처 " + r.tel : "", r.req ? "요청사항: " + r.req : ""].filter(Boolean).join(" / ");
        var e = function (v) { return String(v).replace(/[\\,;]/g, function (c) { return "\\" + c; }); };
        var body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//cafesui//ops//KO", "BEGIN:VEVENT",
          "UID:" + dt + tm + Math.random().toString(36).slice(2, 8) + "@cafesui", "DTSTAMP:" + utc(0),
          "DTSTART:" + utc(0), "DTEND:" + utc(30),
          "SUMMARY:" + e(title(r)), desc ? "DESCRIPTION:" + e(desc) : "", "BEGIN:VALARM", "TRIGGER:-PT60M", "ACTION:DISPLAY", "DESCRIPTION:" + e(title(r)), "END:VALARM",
          "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar;charset=utf-8" }));
        a.download = "예약-" + d.slice(5) + "-" + (r.name || "") + ".ics";
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      }
      // ✏ 예약 고치기 — 목록에서 그 자리에 칸을 펼쳐 고친다. 날짜를 바꾸면 메모 달력에서도 그 날로 옮긴다.
      //    고친 줄만 바꿔 저장(메모 달력 합치기는 「내가 뺀 것 · 더한 것」만 반영) · 인계사항의 원래 한 줄도 같이 바꾼다.
      var ed = null, pend = false;   // 고치는 중: {d, i, orig(JSON)}
      function ea(v) { return esc(v).replace(/"/g, "&quot;"); }
      var PAYS = [["현결", "현결 (현장 결제)"], ["선결", "선결 (미리 결제)"], ["네이버", "네이버 결제"], ["미결", "미결 (아직 안 정함)"]];
      function opts(arr, v) {
        if (v && !arr.some(function (o) { return o[0] === v; })) arr = arr.concat([[v, v]]);
        return arr.map(function (o) { return '<option value="' + ea(o[0]) + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("");
      }
      function formH(d, x) {
        var r = x.rv || {};
        return '<div class="rvf rvedf" data-d="' + d + '">' +
          '<div class="rvedh">✏ 예약 고치기' + (x.edit ? ' <small>달력에서 고친 글: ' + esc(x.t) + '</small>' : "") + '</div>' +
          '<label class="rvl"><span>날짜</span><input type="date" data-f="date" value="' + d + '"></label>' +
          '<label class="rvl"><span>성함</span><input type="text" data-f="name" value="' + ea(r.name) + '"></label>' +
          '<label class="rvl"><span>결제여부</span><select data-f="pay">' + opts(PAYS, r.pay) + '</select></label>' +
          '<label class="rvl"><span>픽업 or 배달</span><select data-f="kind">' + opts([["픽업", "픽업"], ["배달", "배달"], ["매장", "매장"]], r.kind) + '</select></label>' +
          '<label class="rvl rvitem"><span>품목</span><input type="text" data-f="item" value="' + ea(r.item) + '"></label>' +
          '<label class="rvl"><span>시간</span><input type="time" step="600" data-f="time" value="' + ea(r.time) + '"></label>' +
          '<label class="rvl"><span>연락처</span><input type="text" inputmode="tel" data-f="tel" value="' + ea(r.tel) + '"></label>' +
          '<label class="rvl rvreq"><span>요청사항 (메모)</span><input type="text" data-f="req" value="' + ea(r.req) + '"></label>' +
          '<label class="rvimp' + (x.imp ? " on" : "") + '"><input type="checkbox" data-f="imp"' + (x.imp ? " checked" : "") + ' onchange="this.parentNode.classList.toggle(\'on\',this.checked)">⭐ 매우 중요</label>' +
          '<div class="rvedb"><button type="button" data-a="save">✔ 고친 대로 저장</button><button type="button" class="no" data-a="cancel">취소</button></div></div>';
      }
      // 인계사항(lf180)에 붙어 있던 원래 한 줄을 고친 줄로 — 지금 연 일지에 있으면 화면에서, 아니면 예약을 올린 날 일지에서 (그 줄만 바꾼다)
      function fixLog(oldLn, newLn, from) {
        var el = document.querySelector('.lgin[data-k="lf180"]');
        if (el && el.value.indexOf(oldLn) >= 0) { el.value = el.value.replace(oldLn, newLn); el.dispatchEvent(new Event("input", { bubbles: true })); return true; }
        if (!from || from === logDay()) return false;
        var k = "cafesui.log." + from, o = null; try { o = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) {}
        if (o && o.f && typeof o.f.lf180 === "string" && o.f.lf180.indexOf(oldLn) >= 0) {
          o.f.lf180 = o.f.lf180.replace(oldLn, newLn);
          try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) { return false; }
          return true;
        }
        return false;
      }
      function saveEdit(form) {
        var g = function (f) { return form.querySelector('[data-f="' + f + '"]'); };
        var r = { date: g("date").value, time: g("time").value, kind: g("kind").value, pay: g("pay").value, name: g("name").value.trim(),
                  item: g("item").value.trim(), tel: g("tel").value.trim(), req: g("req").value.trim() };
        if (!r.date) { alert("예약 날짜를 골라 주세요"); g("date").focus(); return; }
        if (!r.name) { alert("성함을 적어 주세요"); g("name").focus(); return; }
        if (!r.item) { alert("제품 이름을 적어 주세요"); g("item").focus(); return; }
        var all = rd(), day = all[ed.d] || [], idx = -1;
        day.forEach(function (y, j) { if (idx < 0 && JSON.stringify(y) === ed.orig) idx = j; });
        if (idx < 0) { alert("그 사이 다른 기기에서 이 예약이 바뀌었거나 지워졌습니다 · 목록을 새로 보여 드릴 테니 다시 「✏ 고치기」를 눌러 주세요"); ed = null; list(); return; }
        var x = day[idx], oldR = x.rv || {}, from = oldR.from || "";
        var nx = JSON.parse(JSON.stringify(x));
        nx.rv = { time: r.time, kind: r.kind, pay: r.pay, name: r.name, item: r.item, tel: r.tel, req: r.req, from: from || logDay() };
        nx.t = line(r); delete nx.edit; nx.fix = meNow() + " " + today().slice(5);
        if (g("imp").checked) nx.imp = true; else delete nx.imp;
        var same = r.date === ed.d;
        if (same) day[idx] = nx;
        else { day.splice(idx, 1); all[ed.d] = day; (all[r.date] = all[r.date] || []).push(nx); }
        try { localStorage.setItem(DKEY, JSON.stringify(all)); } catch (e) {}
        if (window.__CS_MC_RENDER) window.__CS_MC_RENDER();
        if (window.__CS_ANNUAL_REFRESH) window.__CS_ANNUAL_REFRESH();
        var oldLn = "📅 " + md(ed.d) + " " + line(oldR), newLn = "📅 " + md(r.date) + " " + line(r);
        var logOk = x.rv ? fixLog(oldLn, newLn, from) : false;
        ed = null; list();
        $("rvMsg").innerHTML = "✔ 고쳤습니다 — " + md(r.date) + " 메모 달력" + (logOk ? " · 인계사항 줄" : "") + "도 바뀌었습니다 · 휴대폰 캘린더에 넣어 두셨다면 그건 직접 고쳐 주세요 " +
          '<button type="button" class="rvics" id="rvIcsNow">📲 고친 걸로 새로 넣기</button>';
        $("rvIcsNow").addEventListener("click", function () { ics(r.date, r); });
        setTimeout(function () { $("rvMsg").textContent = ""; }, 20000);
      }
      function list() {
        pend = false;
        var all = rd(), d0 = logDay(), h = "", n = 0;
        for (var i = 0; i < 3; i++) {
          var d = addDay(d0, i), items = (all[d] || []).filter(function (x) { return x && x.rv; })
            .sort(function (a, b) { return String(a.rv.time || "99").localeCompare(String(b.rv.time || "99")); });
          if (!items.length) continue;
          n += items.length;
          h += '<div class="rvday">' + md(d) + (i === 0 ? " · 이 일지 날" : i === 1 ? " · 다음 날" : "") + " 예약 " + items.length + "건</div>" +
            items.map(function (x) { var r = x.rv, xi = (all[d] || []).indexOf(x);
              if (ed && ed.d === d && ed.i === xi) return formH(d, x);
              var eb = '<button type="button" class="rvedit" data-d="' + d + '" data-i="' + xi + '">✏ 고치기</button>';
              if (x.edit) return '<div class="rvit"><span class="tx">' + esc(x.t) + '</span>' + eb + '<span class="by">' + esc(x.by || "") + " · 고침 " + esc(x.edit) + "</span></div>";
              return '<div class="rvit' + (x.imp ? " imp" : "") + '">' + (x.imp ? '<span class="kd st">⭐ 매우 중요</span>' : "") + '<span class="tm">' + esc(r.time ? ampm(r.time) : "시간 ?") + '</span><span class="kd' + (r.kind === "배달" ? " dl" : "") + '">' + esc(r.kind) + '</span><span class="tx"><b>' + esc(r.name) + "</b> / " + esc(r.pay || "") + " / " + esc(r.kind) + " / <b>" + esc(r.item) + "</b>" +
                (r.tel ? " / " + esc(r.tel) : "") + (r.req ? " / " + esc(r.req) : "") + '</span><button type="button" class="rvics" data-d="' + d + '" data-i="' + xi + '" title="휴대폰 · 맥 캘린더에 넣기">📲 캘린더</button>' + eb + '<span class="by">' + esc(x.by || "") + (x.fix ? " · 고침 " + esc(x.fix) : "") + "</span></div>"; }).join("");
        }
        $("rvList").innerHTML = n ? h : '<div class="rvnone">이 일지 날부터 사흘 동안 달력에 올린 예약이 없습니다 (달력에서 고치기 · 지우기)</div>';
      }
      $("rvAdd").addEventListener("click", function () {
        var r = { date: $("rvDate").value, time: $("rvTime").value, kind: $("rvKind").value, pay: $("rvPay").value, name: $("rvName").value.trim(),
                  item: $("rvItem").value.trim(), tel: $("rvTel").value.trim(), req: $("rvReq").value.trim() };
        if (!r.date) { alert("예약 날짜를 골라 주세요"); $("rvDate").focus(); return; }
        if (!r.name) { alert("성함을 적어 주세요"); $("rvName").focus(); return; }
        if (!r.item) { alert("제품 이름을 적어 주세요"); $("rvItem").focus(); return; }
        if (!r.time && !confirm("시간이 비어 있습니다. 그대로 올릴까요?")) { $("rvTime").focus(); return; }
        var all = rd(), day = all[r.date] || [];
        if (day.some(function (x) { return x && x.rv && x.rv.name === r.name && x.rv.time === r.time && x.rv.item === r.item; })) { alert("같은 예약이 이미 달력에 있습니다"); return; }
        var who = meNow();
        var nn = { t: line(r), by: who, at: today().slice(5), rv: { time: r.time, kind: r.kind, pay: r.pay, name: r.name, item: r.item, tel: r.tel, req: r.req, from: logDay() } };
        if ($("rvImp").checked) nn.imp = true;
        day.push(nn);
        all[r.date] = day;
        try { localStorage.setItem(DKEY, JSON.stringify(all)); } catch (e) {}
        if (window.__CS_MC_RENDER) window.__CS_MC_RENDER();
        if (window.__CS_ANNUAL_REFRESH) window.__CS_ANNUAL_REFRESH();
        // 인계사항에도 한 줄 (적어 둔 글 아래에 붙인다)
        var el = document.querySelector('.lgin[data-k="lf180"]');
        if (el) {
          var ln = "📅 " + md(r.date) + " " + line(r);
          if (el.value.indexOf(ln) < 0) { el.value = (el.value.trim() ? el.value.replace(/\s+$/, "") + String.fromCharCode(10) : "") + ln; el.dispatchEvent(new Event("input", { bubbles: true })); }
        }
        ["rvTime", "rvName", "rvItem", "rvTel", "rvReq"].forEach(function (id) { $(id).value = ""; }); $("rvImp").checked = false; $("rvImp").parentNode.classList.remove("on");
        $("rvMsg").innerHTML = "✔ " + md(r.date) + ' 달력과 인계사항에 올렸습니다 <button type="button" class="rvics" id="rvIcsNow">📲 휴대폰 캘린더에도 넣기</button>';
        $("rvIcsNow").addEventListener("click", function () { ics(r.date, r); });
        setTimeout(function () { $("rvMsg").textContent = ""; }, 15000);
        list();
      });
      $("rvList").addEventListener("click", function (e) {
        var a = e.target.closest && e.target.closest("[data-a]");
        if (a && ed) { var f = a.closest(".rvedf"); if (a.dataset.a === "save") saveEdit(f); else if (a.dataset.a === "cancel") { ed = null; list(); } return; }
        var eb = e.target.closest && e.target.closest(".rvedit");
        if (eb) {
          if (ed && !confirm("고치던 예약이 있습니다. 저장하지 않고 이 예약을 고칠까요?")) return;
          var y = (rd()[eb.dataset.d] || [])[+eb.dataset.i]; if (!y) { list(); return; }
          ed = { d: eb.dataset.d, i: +eb.dataset.i, orig: JSON.stringify(y) }; list();
          var nf = document.querySelector("#rvList .rvedf [data-f=name]"); if (nf) { nf.closest(".rvedf").scrollIntoView({ block: "nearest" }); nf.focus(); }
          return;
        }
        var b = e.target.closest && e.target.closest(".rvics"); if (!b) return;
        var x = (rd()[b.dataset.d] || [])[+b.dataset.i]; if (x && x.rv) ics(b.dataset.d, x.rv);
      });
      function relist() { ed = null; resetDate(); list(); }
      document.addEventListener("cs:log-loaded", function () { if (ed) { resetDate(); pend = true; return; } relist(); });
      dateEl.addEventListener("change", relist);
      ["lgPrev", "lgNext", "lgToday"].forEach(function (id) { var b = document.getElementById(id); if (b) b.addEventListener("click", function () { setTimeout(relist, 0); }); });
      // 다른 기기가 달력을 바꾸면 새로 그린다 — 고치는 중이면 칸이 사라지지 않게 다 고친 뒤에
      window.addEventListener("cs:remote", function (e) { if (((e.detail && e.detail.keys) || []).indexOf(DKEY) >= 0) { if (ed) pend = true; else list(); } });
      list();
    })();

    // ⏱ 일찍 · 늦게 간 사람 (lf144) — 퇴근 기록(cafesui.att.날짜)과 근무표 예정 퇴근(__CS_SCHED)을 비교해 「⏱」 줄만 새로 쓴다.
    //    ⏱ 아닌 줄(직원이 적은 이유 · 메모)은 그대로 둔다. 오늘 일지, 또는 이미 있는 일지에만 쓴다(지난날 빈 일지를 새로 만들지 않게).
    (function () {
      var el = document.querySelector('.lgin[data-k="lf144"]'); if (!el) return;
      var NL = String.fromCharCode(10), TICK = "⏱";
      function mins(t) { var m = /^(\d{1,2}):(\d{2})/.exec(String(t || "")); return m ? +m[1] * 60 + +m[2] : null; }
      function nim(n) { return n === "사장님" ? n : n + "님"; }
      function autoLines(d) {
        var rec = {}; try { rec = JSON.parse(localStorage.getItem("cafesui.att." + d) || "{}") || {}; } catch (e) {}
        var plan = (window.__CS_SCHED || {})[d] || [], out = [];
        var wd = new Date(d + "T00:00:00").getDay(), hol = (window.__CS_HOL || {})[d];
        var past = d < today();
        var names = Object.keys(rec);
        plan.forEach(function (p) { if (p.w !== "사장님" && names.indexOf(p.w) < 0) names.push(p.w); });
        var lastOut = null;
        names.forEach(function (w) {
          var r = rec[w] || {}, p = plan.filter(function (x) { return x.w === w; })[0] || {};
          var role = r.role || p.r || "", o = mins(r.out);
          // 예정 퇴근은 실제로 한 근무(퇴근 칸에서 고른 오픈 · 마감 …) 기준 — 근무를 바꿔 선 날도 맞게
          var tt = (window.__CS_TFIX || function (a, b, c, t) { return t; })(w, role, d, ((window.__CS_SHIFT_T || {})[w] || {})[role]), pe = tt ? tt[1] : (p.r === role ? p.e : null), e = mins(pe);
          if (o == null) { if (past && p.w && w !== "이해선") out.push(TICK + " " + nim(w) + (role ? " " + role : "") + " · 퇴근 안 찍음"); return; }
          if (lastOut == null || o > lastOut) lastOut = o;
          var ln = TICK + " " + nim(w) + (role ? " " + role : "") + " · " + r.out + " 퇴근" + (pe ? " (예정 " + pe + ")" : "");
          if (e != null) { var df = o - e; ln += Math.abs(df) < 10 ? " → 정시" : " → " + Math.abs(df) + "분 " + (df < 0 ? "일찍" : "늦게"); }
          if (!hol && wd >= 1 && wd <= 5 && /마감/.test(role) && o < 19 * 60 + 15) ln += " ⚠ 7:15 전 퇴근";
          if (r.memo) ln += " — 사유: " + r.memo;
          out.push(ln);
        });
        if (!hol && wd === 6 && lastOut != null && lastOut < 17 * 60 + 15 && past) out.push(TICK + " ⚠ 토요일 5:15 전에 모두 퇴근");
        return out;
      }
      function sync() {
        var d = dateEl.value || today();
        if (d < "2026-10-01" || document.activeElement === el) return;
        var exists = !!localStorage.getItem(keyFor());
        if (!exists && d !== today()) return;
        var auto = autoLines(d);
        var keep = el.value.split(NL).filter(function (l) { return l.trim() && l.trim().indexOf(TICK) !== 0; });
        var nv = auto.concat(keep).join(NL);
        if (nv === el.value) return;
        if (!auto.length && !el.value.trim()) return;
        el.value = nv; el.classList.toggle("filled", !!nv.trim());
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      window.__CS_ATT_LOG = sync;
      document.addEventListener("cs:log-loaded", function () { setTimeout(sync, 50); });
      window.addEventListener("cs:remote", function (e) { var ks = (e.detail && e.detail.keys) || []; if (ks.some(function (k) { return k.indexOf("cafesui.att.") === 0; })) setTimeout(sync, 100); });
      dateEl.addEventListener("change", function () { setTimeout(sync, 50); });
      ["lgPrev", "lgNext", "lgToday"].forEach(function (id) { var b = document.getElementById(id); if (b) b.addEventListener("click", function () { setTimeout(sync, 50); }); });
      document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest('.tab[data-p="tp4"]'); if (t) setTimeout(sync, 80); });
      setTimeout(sync, 1600);
    })();

    // 일지 글 칸은 글 길이만큼 늘어난다 (잘려서 안 보이는 글이 없게) · 「매장 전반적인 흐름」은 처음부터 크게
    var GROWMIN = { lf154: 220 };
    function growLg(el) {
      if (el.tagName !== "TEXTAREA") return;
      if (!el.offsetWidth) return;   // 안 보이는 탭에서는 높이를 못 잰다 — 보일 때 다시 잰다 (아래 IntersectionObserver)
      var keep = window.scrollY;
      el.style.height = "auto";
      var h = Math.max(GROWMIN[el.dataset.k] || 58, el.scrollHeight + 2);
      el.style.height = Math.min(h, 1600) + "px";
      if (window.scrollY !== keep) window.scrollTo(0, keep);
      var ov = el.nextElementSibling; if (ov && ov.classList.contains("lgov")) placeOv(el, ov);
    }
    function growAll() { inputs.forEach(growLg); }
    inputs.forEach(function (el) {
      if (el.tagName !== "TEXTAREA") return;
      el.addEventListener("input", function () { growLg(el); });
      // 그래도 넘치면 칸 안에서 내려 볼 수 있게 — 색 글씨 겹침(lgov)도 같이 내려간다
      el.addEventListener("scroll", function () { var ov = el.nextElementSibling; if (ov && ov.classList.contains("lgov")) ov.scrollTop = el.scrollTop; });
    });
    // 화면에 들어올 때마다 높이를 다시 잰다 (탭을 처음 열 때 · 휴대폰에서 아래로 내릴 때 · 폭이 바뀔 때)
    if (window.IntersectionObserver) {
      var gio = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) growLg(en.target); }); }, { rootMargin: "300px 0px" });
      inputs.forEach(function (el) { if (el.tagName === "TEXTAREA") gio.observe(el); });
    }
    var growRT = null;
    window.addEventListener("resize", function () { clearTimeout(growRT); growRT = setTimeout(growAll, 250); });
    function afterLoad() { rescuePaint(); growAll(); }
    // 다른 기기(또는 서버 되살리기)로 일지가 바뀌면 — 이 화면에서 안 건드린 칸은 바로 새 글로 바꿔 보여 줌 (10/23: 옛 화면이 남아 있다가 저장 때 옛 글이 다시 올라가던 것)
    window.addEventListener("cs:remote", function (e) {
      var ks = (e.detail && e.detail.keys) || []; if (ks.indexOf(keyFor()) < 0) return;
      var o = {}; try { o = JSON.parse(localStorage.getItem(keyFor()) || "{}") || {}; } catch (er) {}
      var f = o.f || {}, ch = false;
      inputs.forEach(function (el) {
        var k = el.dataset.k, nv = f[k] || "";
        if (document.activeElement === el || el.value === nv || el.value !== (base[k] || "")) return;
        el.value = nv; base[k] = nv; el.classList.toggle("filled", !!nv.trim());
        paintLines(el, (o.bl || {})[k], (o.by || {})[k], (o.ow || {})[k]); tagAuthors(el, (o.bl || {})[k], (o.ow || {})[k], (o.by || {})[k]); ch = true;
      });
      if (ch) { legacy163(); setTimeout(afterLoad, 50); }
    });
    document.addEventListener("cs:log-loaded", function () { setTimeout(afterLoad, 0); });
    window.addEventListener("cs:remote", function () { setTimeout(afterLoad, 300); });
    setTimeout(afterLoad, 1500); growAll();
    dateEl.addEventListener("change", function () { setTimeout(afterLoad, 0); });
    ["lgPrev", "lgNext", "lgToday"].forEach(function (id) { var b = document.getElementById(id); if (b) b.addEventListener("click", function () { setTimeout(afterLoad, 0); }); });
    document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest('.tab[data-p="tp4"]'); if (t) setTimeout(growAll, 60); });
    // 한 칸을 여러 사람이 이어 쓰면 칸 아래에 "쓴 사람: …" 을 각자 색으로 보여준다
    // 칸 안 글자색 — 줄마다 쓴 사람 색. 여러 사람이 쓴 긴 칸은 같은 글자를 색 입혀 위에 겹쳐 보여준다(입력은 그대로 칸에서).
    // 사장님 덧붙임 노란 형광은 「오늘」 일지에만 — 지난 날짜는 원래 모습(쓴 사람 색만)으로. 기록(ow)은 그대로 둔다
    // 10/16 사장님 「빈 칸에 쓸 때는 사장님 글씨색만 · 나머지(직원이 쓴 칸에 덧붙인 것)는 하이라이트처럼」 — 날짜 상관없이 형광
    //   (v0924-154 「오늘 일지에만 형광」은 이 지시로 바뀜 · 기록 ow는 그대로라 지난 날짜도 다시 형광으로 보임)
    function hlToday() { return true; }
    function paintLines(el, lineBy, first, own) {
      lineBy = lineBy || [];
      // 지난 날짜도 사장님 덧붙임은 사장님 색(초록 · 형광 없이)으로 — 10/16 사장님 「내가 추가하는 사항은 글자색이 안 바뀐다」(예전엔 직원 색 그대로였음)
      var HL = hlToday();
      var names = []; lineBy.forEach(function (n) { if (n && names.indexOf(n) < 0) names.push(n); });
      var ov = el.nextElementSibling && el.nextElementSibling.classList.contains("lgov") ? el.nextElementSibling : null;
      var lines = el.value.split(String.fromCharCode(10));
      var marks = lines.map(function (ln) { return ownMask(ln, own); });
      var anyOwn = marks.some(function (m) { return m.indexOf(true) >= 0; });
      // 사장님이 혼자 쓴 칸은 형광 없이 원래 글씨(사장님 초록) — 10/14 사장님 「덧붙이는 것 빼고는 나도 원래 글씨로」
      // 노란 형광 · 빨간 글씨는 직원이 쓴 칸에 사장님이 덧붙인 글에만
      var allBoss = false;
      // 한 줄 칸(input)은 글자마다 색을 못 칠하니, 사장님이 덧붙인 게 있으면 칸 전체를 노란 형광 테두리로 (아래 「👑 사장님 덧붙임」에 크게)
      el.classList.toggle("ownin", el.tagName !== "TEXTAREA" && !!el.value.trim() && ((HL && anyOwn) || allBoss || (HL && lineBy[0] === "사장님" && first && first !== "사장님")));
      if (el.tagName !== "TEXTAREA" || (names.length < 2 && !anyOwn && !allBoss)) {
        if (ov) ov.remove();
        el.classList.remove("ovon");
        // 한 줄 칸 · 한 사람만 쓴 칸: 마지막으로 쓴 줄의 사람 색 (없으면 처음 쓴 사람)
        var last = ""; for (var i = lineBy.length - 1; i >= 0; i--) { if (lineBy[i]) { last = lineBy[i]; break; } }
        paintBy(el, last || first);
        return;
      }
      paintBy(el, "");
      if (!ov) { ov = document.createElement("div"); ov.className = "lgov"; ov.setAttribute("aria-hidden", "true"); el.parentNode.insertBefore(ov, el.nextSibling); }
      el.classList.add("ovon");
      // 사장님이 덧붙인 곳은 노란 형광 + 빨간 글씨 (다른 사람이 쓴 칸 안에서만)
      ov.innerHTML = lines.map(function (ln, i) {
        var n = lineBy[i] || first || "", whole = HL && n === "사장님" && (names.length > 1 || allBoss) && ln.trim();
        var body = whole ? '<span class="own">' + esc(ln) + "</span>" : ownHtml(ln, marks[i], esc, HL ? "own" : "ownp");
        return '<span class="' + (WCLR[n] ? "w" + WCLR[n] : "") + '">' + (body || " ") + "</span>";
      }).join(String.fromCharCode(10)) + " ";
      placeOv(el, ov);
    }
    // 두 글을 글자 단위로 비교(Myers) — 새 글(b)의 글자마다 「새로 들어감」이면 true. .src[x] = 원래 글에서 같은 글자의 자리
    function insMask(a, b) {
      var n = a.length, m = b.length, max = n + m, out = [], src = [];
      for (var q = 0; q < m; q++) { out.push(true); src.push(-1); }
      out.src = src;
      var p0 = 0; while (p0 < n && p0 < m && a[p0] === b[p0]) { out[p0] = false; src[p0] = p0; p0++; }
      var s0 = 0; while (s0 < n - p0 && s0 < m - p0 && a[n - 1 - s0] === b[m - 1 - s0]) { out[m - 1 - s0] = false; src[m - 1 - s0] = n - 1 - s0; s0++; }
      var A = a.slice(p0, n - s0), B = b.slice(p0, m - s0), N = A.length, M = B.length;
      if (!N || !M) return out;
      if (N * M > 4e6 && Math.abs(N - M) > 1500) return out;   // 너무 다르면 가운데는 전부 새 글로
      var MAX = N + M, off = MAX + 1, V = new Int32Array(2 * MAX + 3), trace = [], D, k, x, y, done = false;
      for (D = 0; D <= MAX && !done; D++) {
        trace.push(V.slice());
        for (k = -D; k <= D; k += 2) {
          if (k === -D || (k !== D && V[off + k - 1] < V[off + k + 1])) x = V[off + k + 1]; else x = V[off + k - 1] + 1;
          y = x - k;
          while (x < N && y < M && A[x] === B[y]) { x++; y++; }
          V[off + k] = x;
          if (x >= N && y >= M) { done = true; break; }
        }
        if (D > 3000) return out;   // 너무 오래 걸리면 그만 (가운데는 새 글)
      }
      // 거꾸로 따라가며 같은 글자(대각선)를 찾는다
      x = N; y = M;
      for (var d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
        var Vd = trace[d]; k = x - y;
        var pk = (k === -d || (k !== d && Vd[off + k - 1] < Vd[off + k + 1])) ? k + 1 : k - 1;
        var px = Vd[off + pk], py = px - pk;
        while (x > px && y > py) { x--; y--; out[p0 + y] = false; src[p0 + y] = p0 + x; }
        x = px; y = py;
      }
      return out;
    }
    window.__CS_INS = insMask;
    // 사장님 덧붙임 — 다른 사람 줄 안에 끼워 쓴 글은 그 글만 따로 기억한다 (ow: { 칸: [글, …] })
    function ownMask(ln, own) {
      var m = []; for (var i = 0; i < ln.length; i++) m.push(false);
      (own || []).forEach(function (t) { if (!t) return; var j = ln.indexOf(t); while (j >= 0) { for (var x = j; x < j + t.length; x++) m[x] = true; j = ln.indexOf(t, j + t.length); } });
      return m;
    }
    function ownRuns(ln, m) {
      var out = [], st = -1;
      for (var i = 0; i <= ln.length; i++) {
        if (i < ln.length && m[i]) { if (st < 0) st = i; }
        else if (st >= 0) { var t = ln.slice(st, i).replace(/^[\s\/·,]+|[\s\/·,]+$/g, ""); if (t.length >= 2) out.push(t); st = -1; }
      }
      return out;
    }
    function ownHtml(ln, m, fmt, cls) {
      var out = "", st = 0; cls = cls || "own";
      for (var i = 0; i <= ln.length; i++) {
        if (i === ln.length || (i > 0 && !!m[i] !== !!m[i - 1])) {
          var part = ln.slice(st, i);
          if (part) out += m[st] ? '<span class="' + cls + '">' + fmt(part) + "</span>" : fmt(part);
          st = i;
        }
      }
      return out;
    }
    window.__CS_OWN = { mask: ownMask, html: ownHtml };
    function placeOv(el, ov) {
      requestAnimationFrame(function () {
        if (!ov.isConnected) return;
        var cs = getComputedStyle(el);
        // 줄바꿈 방식까지 칸과 똑같이 — 10/16 사고: 가독성 3차(body word-break:keep-all)로 칸은 띄어쓰기에서, 겹친 글은 글자 중간에서 줄이 바뀌어
        // 보이는 글과 실제 커서 자리가 어긋났고, 누른 곳과 다른 데가 지워졌음(「사과 깎으시는거 동영상」 → 「사 과 … 깎으시는상」)
        ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch", "fontVariant", "fontFeatureSettings", "fontKerning", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "textIndent", "wordSpacing", "wordBreak", "overflowWrap", "whiteSpace", "lineBreak", "hyphens", "tabSize", "textTransform", "direction"].forEach(function (p) { ov.style[p] = cs[p]; });
        // 칸에 세로 막대(스크롤바)가 있으면 그만큼 글 폭이 좁다 — 겹친 글도 똑같이 좁힌다
        var sb = el.offsetWidth - el.clientWidth - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.borderRightWidth) || 0);
        if (sb > 0) ov.style.paddingRight = ((parseFloat(cs.paddingRight) || 0) + sb) + "px";
        ov.style.top = el.offsetTop + "px"; ov.style.left = el.offsetLeft + "px";
        ov.style.width = el.offsetWidth + "px"; ov.style.height = el.offsetHeight + "px";
        ov.scrollTop = el.scrollTop;
      });
    }
    window.addEventListener("resize", function () { document.querySelectorAll(".lgov").forEach(function (ov) { var el = ov.previousElementSibling; if (el) placeOv(el, ov); }); });
    function tagAuthors(el, lineBy, own, first0) {
      var row = el.closest(".mrow2"); if (!row) return;
      var names = []; (lineBy || []).forEach(function (n) { if (n && names.indexOf(n) < 0) names.push(n); });
      var tag = row.querySelector(".lgby");
      if (names.length < 2) { if (tag) tag.remove(); }
      else {
        if (!tag) { tag = document.createElement("i"); tag.className = "lgby"; var rvb = row.querySelector(".rvbox"); if (rvb) row.insertBefore(tag, rvb); else row.appendChild(tag); }
        tag.innerHTML = "쓴 사람: " + names.map(function (n) { return '<b class="' + (WCLR[n] ? "w" + WCLR[n] : "") + '">' + esc(n === "사장님" ? n : n + "님") + "</b>"; }).join(" · ");
      }
      // 칸 아래 「👑 사장님 덧붙임」 박스는 쓰지 않는다 (사장님 확정 — 칸 안 형광만). 예전 화면에 남은 것만 지운다
      var box = row.querySelector(".lgown"); if (box) box.remove();
    }
    var ownSnap = {};   // 칸별 「누른 순간」 모습 (사장님 덧붙임 비교용 · 이 화면에서만)
    function sameEnds(a, b) {
      var p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++;
      var q = 0; while (q < a.length - p && q < b.length - p && a[a.length - 1 - q] === b[b.length - 1 - q]) q++;
      return p + q;
    }
    // 「/」 로 이어 쓴 긴 글을 한 줄씩 나눈다 (쓴 사람 · 사장님 덧붙임 그대로). 9/26 같은 날짜 숫자, **…** · __…__ 안은 안 나눈다
    function splitSlash(ln) {
      var out = [], cur = "", inB = false, inU = false;
      for (var i = 0; i < ln.length; i++) {
        var two = ln.substr(i, 2);
        if (two === "**") { inB = !inB; cur += two; i++; continue; }
        if (two === "__") { inU = !inU; cur += two; i++; continue; }
        if (ln[i] === "/" && !inB && !inU && !(/[0-9]/.test(ln[i - 1] || "") && /[0-9]/.test(ln[i + 1] || ""))) { out.push(cur); cur = ""; continue; }
        cur += ln[i];
      }
      out.push(cur);
      return out.map(function (x) { return x.trim(); }).filter(Boolean);
    }
    var splitUndo = {};
    window.__CS_LOG_SPLIT = function (el, undo) {
      var NL = String.fromCharCode(10), k = el.dataset.k;
      if (undo) {
        var u = splitUndo[k]; delete splitUndo[k]; if (!u) return false;
        var o2 = {}; try { o2 = JSON.parse(localStorage.getItem(keyFor()) || "{}") || {}; } catch (e) {}
        if (!o2.f || o2.f[k] !== u.after) return false;
        o2.f[k] = u.f; o2.bl = o2.bl || {}; o2.bl[k] = u.bl; o2.ow = o2.ow || {}; if (u.ow) o2.ow[k] = u.ow; else delete o2.ow[k];
        try { localStorage.setItem(keyFor(), JSON.stringify(o2)); } catch (e) {}
        load(); report(); document.dispatchEvent(new Event("cs:log-loaded")); return true;
      }
      save();
      var o = {}; try { o = JSON.parse(localStorage.getItem(keyFor()) || "{}") || {}; } catch (e) {}
      if (!o.f || !o.f[k]) return false;
      var lines = o.f[k].split(NL), obl = (o.bl || {})[k] || [], first = (o.by || {})[k] || "", nv = [], nb = [];
      lines.forEach(function (ln, i) {
        if (!ln.trim()) { nv.push(ln); nb.push(""); return; }
        splitSlash(ln).forEach(function (p) { nv.push(p); nb.push(obl[i] || first); });
      });
      if (nv.length === lines.length) return false;
      var oow = (o.ow || {})[k], now2 = [];
      (oow || []).forEach(function (t) { splitSlash(t).forEach(function (p) { if (p.length >= 2 && now2.indexOf(p) < 0) now2.push(p); }); });
      splitUndo[k] = { f: o.f[k], bl: obl, ow: oow, after: nv.join(NL) };
      o.f[k] = nv.join(NL); o.bl = o.bl || {}; o.bl[k] = nb;
      if (now2.length) { o.ow = o.ow || {}; o.ow[k] = now2; }
      try { localStorage.setItem(keyFor(), JSON.stringify(o)); } catch (e) {}
      load(); report(); document.dispatchEvent(new Event("cs:log-loaded")); return true;
    };
    function save() {
      var NL = String.fromCharCode(10);
      var f = {}, prev = {}, old = {};
      try {
        old = JSON.parse(localStorage.getItem(keyFor()) || "{}") || {};
        prev = old.by || {};
        if (old.savedAt) prev.__savedAt = old.savedAt;
      } catch (e) {}
      var by = {}, me2 = meNow(), bl = {}, ow = {}, oldF = (old && old.f) || {}, oldBl = (old && old.bl) || {}, oldOw = (old && old.ow) || {};
      var oldBy = (old && old.by) || {};
      inputs.forEach(function (el) {
        var k = el.dataset.k;
        // 10/23 사고 막기: 기기에 남은 값이 화면 글의 「옛 모습」(비었거나 화면 글 안에 그대로 들어 있음)이면 늦게 온 옛 값이 덮은 것 —
        // 다른 기기가 고친 게 아니므로 화면 글을 지킨다 (예전엔 여기서 방금 쓴 칸을 비워 버렸음)
        var ovk = String(oldF[k] || ""), stale = el.value === (base[k] || "") && ovk !== el.value && el.value.trim() && (!ovk.trim() || el.value.indexOf(ovk) >= 0);
        if (!stale && el.value === (base[k] || "") && (oldF[k] || "") !== el.value) {
          // 이 화면에서는 안 건드렸는데 다른 기기에서 바뀐 칸 — 서버 내용 그대로 두고 화면만 새로 채운다
          if (oldF[k]) { f[k] = oldF[k]; by[k] = oldBy[k] || ""; if (oldBl[k]) bl[k] = oldBl[k]; if (oldOw[k]) ow[k] = oldOw[k]; }
          if (document.activeElement !== el) {
            el.value = oldF[k] || ""; base[k] = el.value; el.classList.toggle("filled", !!el.value.trim());
            paintLines(el, oldBl[k], oldBy[k], oldOw[k]); tagAuthors(el, oldBl[k], oldOw[k], oldBy[k]);
          }
          return;
        }
        base[k] = el.value;
        if (!el.value.trim()) return;
        f[k] = el.value;
        by[k] = prev[k] || me2 || "";
        // 줄 단위 작성자: 전에 있던 줄은 그 줄을 쓴 사람 그대로, 새로 적거나 고친 줄은 지금 사람
        // 단, 사장님이 직원 줄 중간에 끼워 쓰면 줄은 직원 것 그대로 두고, 끼워 쓴 글만 사장님 덧붙임으로 기억한다
        var pl = String(oldF[k] || "").split(NL), pb = oldBl[k] || [], po = oldOw[k] || [], usedI = {};
        var nl = el.value.split(NL), lb = [], pair = [], boss = me2 === "사장님";
        // 사장님은 글자마다 저장돼도 한 글자씩 비교하면 덧붙임(2글자 이상)으로 안 잡힌다 → 칸을 누른 순간의 글과 비교
        var sn = boss && ownSnap[k] && ownSnap[k].d === keyFor() && ownSnap[k];
        if (sn) { pl = String(sn.v || "").split(NL); pb = sn.bl || []; po = sn.ow || []; }
        nl.forEach(function (ln, i) {
          if (!ln.trim()) { lb[i] = ""; return; }
          for (var j = 0; j < pl.length; j++) { if (!usedI[j] && pl[j] === ln) { usedI[j] = 1; pair[i] = j; lb[i] = pb[j] || prev[k] || me2 || ""; return; } }
        });
        nl.forEach(function (ln, i) {
          if (lb[i] !== undefined) return;
          var best = -1, bs = 0;
          for (var j = 0; j < pl.length; j++) { if (usedI[j] || !pl[j].trim()) continue; var c = sameEnds(pl[j], ln); if (c > bs) { bs = c; best = j; } }
          if (best >= 0 && bs >= Math.min(6, Math.ceil(pl[best].length / 2))) {
            usedI[best] = 1; pair[i] = best;
            var oa = pb[best] || prev[k] || "";
            lb[i] = boss && oa && oa !== "사장님" ? oa : (me2 || oa);
          } else lb[i] = me2 || prev[k] || "";
        });
        var owk = [];
        nl.forEach(function (ln, i) {
          if (!ln.trim()) return;
          var m;
          if (pair[i] === undefined) m = ownMask(ln, po);
          else {
            var o = pl[pair[i]], om = ownMask(o, po);
            if (o === ln) m = om;
            else {
              // 글자 단위로 비교해 「새로 들어간 글자」만 사장님 덧붙임으로 (10/14 — 앞뒤만 비교하던 때는 앞부분이 조금만 달라도
              // 그 사이 전체가 형광이 됐다). 원래 있던 글자는 원래 표시(om) 그대로
              var ins = insMask(o, ln), tag = boss && lb[i] !== "사장님";
              m = ins.map(function (v, x) { return v ? tag : !!om[ins.src[x]]; });
            }
          }
          ownRuns(ln, m).forEach(function (t) { if (owk.indexOf(t) < 0) owk.push(t); });
        });
        bl[k] = lb;
        if (owk.length && k !== "lf144") ow[k] = owk;   // 자동 줄(⏱)은 사장님 덧붙임으로 잡지 않는다
        paintLines(el, bl[k], by[k], ow[k]);
        tagAuthors(el, bl[k], ow[k], by[k]);
      });
      undoPush(keyFor(), old);
      var out = { who: whoEl.value, f: f, by: by, bl: bl };
      if (Object.keys(ow).length) out.ow = ow;
      { var st0 = new Date(); out.savedAt = String(st0.getHours()).padStart(2, "0") + ":" + String(st0.getMinutes()).padStart(2, "0"); }   /* 「일지 저장」 단추를 없앴으니(10/23 사장님) 저장 시각은 쓸 때마다 */
      try { localStorage.setItem(keyFor(), JSON.stringify(out)); }
      catch (e) {}
      // 이 기기에서 마지막으로 저장한 모습 — 다른 기기가 덮어써도 여기서 되살린다 (이 기기에만 · 최근 10일치)
      try {
        localStorage.setItem("cafesui.ui.lastlog." + keyFor().slice(12), JSON.stringify(out));
        var lk = []; for (var li = 0; li < localStorage.length; li++) { var lkk = localStorage.key(li); if (lkk.indexOf("cafesui.ui.lastlog.") === 0) lk.push(lkk); }
        lk.sort().reverse().slice(10).forEach(function (x) { localStorage.removeItem(x); });
      } catch (e) {}
      var n = Object.keys(f).length;
      msgEl.textContent = n ? n + "개 항목 작성됨" : "";
    }

    // 저장한 일지 목록 — 날짜를 눌러 지난 일지를 다시 연다
    var savedEl = document.getElementById("lgSaved");
    var countEl = document.getElementById("lgCount");
    var saveBtn = document.getElementById("lgSave");
    var PRE = "cafesui.log.";
    var WD2 = ["일", "월", "화", "수", "목", "금", "토"];

    function allLogs() {
      var out = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k.indexOf(PRE) !== 0) continue;
          var v = JSON.parse(localStorage.getItem(k) || "{}");
          var n = v.f ? Object.keys(v.f).length : 0;
          if (!n && !v.who) continue;
          var d0 = k.slice(PRE.length), names = [];
          if (d0 >= "2026-09-25") {
            Object.keys(v.by || {}).forEach(function (fk) { var nm = v.by[fk]; if (nm && names.indexOf(nm) < 0) names.push(nm); });
            if (!names.length && v.who) names.push(v.who);
          }
          out.push({ d: d0, who: names.map(function (nm) { return nm === "사장님" ? nm : nm + "님"; }).join(" · "), n: n,
                     saved: v.savedAt || "" });
        }
      } catch (e) {}
      out.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
      return out;
    }
    var shown = 20;
    function drawWeek() {
      var wk = document.getElementById("lgWeek"); if (!wk) return;
      var rows = allLogs(), byD = {};
      rows.forEach(function (r) { byD[r.d] = r; });
      var base = new Date(); base.setHours(0, 0, 0, 0);
      var h = "";
      for (var i = 0; i < 7; i++) {
        var t = new Date(base); t.setDate(base.getDate() - i);
        var d = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
        var r = byD[d], wd = WD2[t.getDay()], sun = t.getDay() === 0;
        var st = r ? (r.saved ? '<span class="lgtag">저장됨</span>' : '<span class="lgtag draft">작성 중</span>') : (sun ? '<span class="lgtag off">정기휴무</span>' : '<span class="lgtag none">안 씀</span>');
        h += '<div class="lgrow wk' + (d === dateEl.value ? " on" : "") + (!r && !sun ? " miss" : "") + '" data-d="' + d + '">' +
          '<span class="lgd">' + (t.getMonth() + 1) + "/" + t.getDate() + " (" + wd + ")" + (i === 0 ? " <i>오늘</i>" : i === 1 ? " <i>어제</i>" : "") + "</span>" + st +
          '<span class="lgw">' + (r && r.who ? r.who : "") + "</span>" +
          '<span class="lgn">' + (r ? r.n + "항목" : "") + "</span>" +
          '<button type="button" class="lgopen">' + (r ? "열기" : "쓰기") + "</button></div>";
      }
      wk.innerHTML = h;
    }
    function drawList() {
      var rows = allLogs();
      drawWeek();
      countEl.textContent = rows.length ? rows.length + "일치" : "";
      if (!rows.length) {
        savedEl.innerHTML = '<div class="lgnone">저장한 일지가 아직 없습니다</div>';
        return;
      }
      // 달마다 접었다 펴는 묶음. 보고 있는 달은 펼쳐 둔다
      var months = [], curM = (dateEl.value || "").slice(0, 7);
      rows.forEach(function (r) { var m = r.d.slice(0, 7); if (months.indexOf(m) < 0) months.push(m); });
      var openState = {};
      savedEl.querySelectorAll(".lgmon").forEach(function (el) { openState[el.dataset.m] = el.open; });
      var rowHtml = function (r) {
        var p = r.d.split("-");
        var wd = WD2[new Date(+p[0], +p[1] - 1, +p[2]).getDay()];
        return '<div class="lgrow' + (r.d === dateEl.value ? " on" : "") +
          '" data-d="' + r.d + '">' +
          '<span class="lgd">' + (+p[1]) + "/" + (+p[2]) + " (" + wd + ")</span>" +
          '<span class="lgtag' + (r.saved ? "" : " draft") + '">' +
          (r.saved ? "저장됨" : "작성 중") + "</span>" +
          '<span class="lgw">' + (r.who || "") + "</span>" +
          '<span class="lgn">' + r.n + "항목</span>" +
          '<button type="button" class="lgopen">열기</button></div>';
      };
      savedEl.innerHTML = months.map(function (m) {
        var rs = rows.filter(function (r) { return r.d.slice(0, 7) === m; });
        var saved = rs.filter(function (r) { return r.saved; }).length;
        var isOpen = (m in openState) ? openState[m] : (m === curM);
        return '<details class="lgmon" data-m="' + m + '"' + (isOpen ? " open" : "") + '><summary>' + m.slice(0, 4) + "년 " + (+m.slice(5)) + "월" +
          "<span>" + rs.length + "일치 · 저장 " + saved + (rs.length - saved ? " · 작성 중 " + (rs.length - saved) : "") + "</span></summary>" +
          rs.map(rowHtml).join("") + "</details>";
      }).join("");
    }
    var weekEl = document.getElementById("lgWeek");
    if (weekEl) weekEl.addEventListener("click", function (e) {
      var row = e.target.closest(".lgrow"); if (!row) return;
      dateEl.value = row.dataset.d; load(); report(); drawList();
      msgEl.textContent = row.dataset.d + " 일지를 열었습니다";
      dateEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    savedEl.addEventListener("click", function (e) {
      var row = e.target.closest(".lgrow");
      if (!row) return;
      if (e.target.classList.contains("lgdel")) {
        try { localStorage.removeItem(PRE + row.dataset.d); } catch (x) {}
        if (row.dataset.d === dateEl.value) { load(); report(); }
        drawList();
        return;
      }
      dateEl.value = row.dataset.d;
      load();
      report();
      drawList();
      msgEl.textContent = row.dataset.d + " 일지를 열었습니다";
      dateEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    // 숫자 칸(생산 · 판매 · 입고) 중 빈 칸만 0으로
    var zeroBtn = document.getElementById("lgZero");
    if (zeroBtn) zeroBtn.addEventListener("click", function () {
      var n = 0;
      document.querySelectorAll(".lgngrid .lgnum input.lgin").forEach(function (el) {
        if (el.value.trim()) return;
        el.value = "0"; el.classList.add("filled"); n++;
      });
      if (n) { save(); report(); }
      msgEl.textContent = n ? "빈 칸 " + n + "개에 0을 채웠습니다" : "빈 숫자 칸이 없습니다";
    });
    // 다른 기기에서 이 날 일지가 바뀌면: 쓰는 중이 아닌 칸만 새 내용으로 바꿔 끼운다
    window.addEventListener("cs:remote", function (e) {
      var ks = (e.detail && e.detail.keys) || []; if (ks.indexOf(keyFor()) < 0) return;
      var data = {}; try { data = JSON.parse(localStorage.getItem(keyFor()) || "{}") || {}; } catch (er) {}
      var f0 = data.f || {}, by0 = data.by || {}, bl0 = data.bl || {}, ow0 = data.ow || {}, ch = false;
      inputs.forEach(function (el) {
        var k = el.dataset.k, nv = f0[k] || "";
        if (document.activeElement === el || el.value !== (base[k] || "")) return;
        if (el.value !== nv) { el.value = nv; base[k] = nv; el.classList.toggle("filled", !!nv.trim()); ch = true; }
        paintLines(el, bl0[k], by0[k], ow0[k]); tagAuthors(el, bl0[k], ow0[k], by0[k]);
      });
      if (ch) document.dispatchEvent(new Event("cs:log-loaded"));
      legacy163();
      report();
    });
    saveBtn.addEventListener("click", function () {
      var n = inputs.filter(function (el) { return el.value.trim(); }).length;
      if (!n) { msgEl.textContent = "아직 쓴 내용이 없습니다"; return; }
      save();
      try {
        var raw = JSON.parse(localStorage.getItem(keyFor()) || "{}");
        var t = new Date();
        raw.savedAt = String(t.getHours()).padStart(2, "0") + ":" +
                      String(t.getMinutes()).padStart(2, "0");
        localStorage.setItem(keyFor(), JSON.stringify(raw));
        msgEl.textContent = (dateEl.value || today()) + " 일지 저장됨 · " + n + "항목";
      } catch (e) {
        msgEl.textContent = "이 기기에는 저장이 안 됩니다";
      }
      drawList();
    });

    dateEl.value = today();
    load();
    drawList();
    dateEl.addEventListener("change", function () { load(); drawList(); report(); });

    // 전날 · 다음 날 · 오늘로 넘기기
    function hop(n) {
      var p = (dateEl.value || today()).split("-");
      var d = new Date(+p[0], +p[1] - 1, +p[2]);
      d.setDate(d.getDate() + n);
      dateEl.value = d.getFullYear() + "-" +
        String(d.getMonth() + 1).padStart(2, "0") + "-" +
        String(d.getDate()).padStart(2, "0");
      load(); drawList(); report();
      var WDX = ["일", "월", "화", "수", "목", "금", "토"];
      msgEl.textContent = (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" +
        WDX[d.getDay()] + ") 일지";
    }
    document.getElementById("lgPrev").addEventListener("click", function () { hop(-1); });
    document.getElementById("lgNext").addEventListener("click", function () { hop(1); });
    document.getElementById("lgToday").addEventListener("click", function () {
      dateEl.value = today(); load(); drawList(); report();
      msgEl.textContent = "오늘 일지";
    });
    whoEl.addEventListener("change", save);
    inputs.forEach(function (el) {
      // 칸을 누른 순간의 저장본을 기억 — 사장님 덧붙임을 한 번에 이어서 잡기 위해
      el.addEventListener("focus", function () {
        var k = el.dataset.k, o = {};
        try { o = JSON.parse(localStorage.getItem(keyFor()) || "{}") || {}; } catch (e) {}
        var sv = (o.f || {})[k] || "";
        if (sv === el.value) ownSnap[k] = { d: keyFor(), v: sv, bl: (o.bl || {})[k] || [], ow: (o.ow || {})[k] || [] };
        else delete ownSnap[k];
      });
      el.addEventListener("input", function () {
        el.classList.toggle("filled", !!el.value.trim());
        save();
      });
    });

    clearEl.addEventListener("click", function () {
      inputs.forEach(function (el) { el.value = ""; el.classList.remove("filled"); });
      save();
      report();
      drawList();
      msgEl.textContent = "지웠습니다";
    });

    // 쓰는 대로 오른쪽에 한 장짜리 보고서로 정리한다
    var repEl = document.getElementById("lgReport");
    // 좁은 화면 — 「📄 보고서 보기」 누르면 보고서로 (넓은 화면은 오른쪽에 늘 보임 · 10/28 듀얼 화면)
    (function () { var go = document.getElementById("lgRpGo"); if (go && repEl) go.addEventListener("click", function () { var pn = repEl.closest(".rppane") || repEl; pn.scrollIntoView({ behavior: "smooth", block: "start" }); }); })();
    // 위에 붙어 있는 저장 줄(#saveBar) 높이만큼 보고서를 내려서 붙임 — 저장 줄에 보고서 머리가 가리지 않게
    (function () {
      var sb = document.getElementById("saveBar"); if (!sb) return;
      function fit() { var h = getComputedStyle(sb).position === "sticky" && sb.offsetParent ? sb.offsetHeight : 0; document.documentElement.style.setProperty("--csSbH", h + "px"); }
      fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(sb); window.addEventListener("resize", fit);
    })();
    var WDN = ["일", "월", "화", "수", "목", "금", "토"];
    function esc(v) {
      return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
                      .replace(/>/g, "&gt;");
    }
    function report() {
      var NL = String.fromCharCode(10);
      var d = dateEl.value || today();
      var p = d.split("-");
      var dt = new Date(+p[0], +p[1] - 1, +p[2]);
      var when = +p[0] + "년 " + (+p[1]) + "월 " + (+p[2]) + "일 (" +
                 WDN[dt.getDay()] + ")";
      var html = '<div class="rptitle">카페스이 마감 일지</div>' +
                 '<div class="rpmeta">' + when +
                 (whoEl.value ? " · 작성 " + esc(whoEl.value) : "") + '</div>';
      var text = ["[카페스이 마감 일지] " + when +
                  (whoEl.value ? " · 작성 " + whoEl.value : "")];
      var any = false;

      var nrows = "", nline = [];
      document.querySelectorAll(".lgng").forEach(function (g) {
        var gt = (g.querySelector(".lgngh") ? g.querySelector(".lgngh").firstChild.textContent : "").trim(), grows = "", gl = [];
        g.querySelectorAll(".lgnum").forEach(function (l) {
          var inp = l.querySelector("input"), v = inp.value.trim();
          // 입고: 숫자 옆에 무엇이 들어왔는지 (시트 · 과일 내역)
          var wEl = g.querySelector('.lginrow[data-for="' + inp.dataset.k + '"] input'), w = wEl ? wEl.value.trim() : "";
          if (w) v = (v ? v + " — " : "") + w;
          if (!v) return;
          var name = l.querySelector("span").textContent;
          grows += "<tr><th>" + esc(name) + "</th><td>" + esc(v) + "</td></tr>";
          gl.push(name + " " + v);
        });
        // 🍓 과일 입고 줄 (무엇 · 몇 개 · 어디서 · 1개 값)
        if (g.querySelector(".fibox") && window.__CS_FI_LINES) {
          var fl = window.__CS_FI_LINES();
          if (fl.length) { grows += '<tr><th>🍓 과일 입고</th><td>' + fl.map(function (x) { return /⚠/.test(x) ? '<span class="rpfibad">' + esc(x) + "</span>" : esc(x); }).join("<br>") + "</td></tr>"; gl.push("🍓 과일 입고 " + fl.join(" / ")); }
        }
        if (!grows) return;
        nrows += '<tr class="rpgh"><th colspan="2">' + esc(gt) + "</th></tr>" + grows;
        nline.push("■ " + gt + ": " + gl.join(" / "));
      });
      document.querySelectorAll(".lgtext").forEach(function (l) {
        var v = l.querySelector("input").value.trim();
        if (!v) return;
        var name = l.querySelector("span").firstChild.textContent.trim();
        nrows += "<tr" + (l.classList.contains("red") ? ' class="red"' : "") + "><th>" + esc(name) + "</th><td>" + esc(v) + "</td></tr>";
        nline.push("■ " + name + ": " + v);
      });
      var numHtml = "", numText = [];
      if (nrows) {
        any = true;
        numHtml = '<div class="rpsec"><h4>갯수</h4><table class="rpnums">' + nrows + "</table></div>";
        numText = [""].concat(nline);
      }

      // 묶음별로 만들어 두고, 정한 순서로 붙인다
      var secH = {}, secT = {}, rpBl = {}, rpOw = {};
      var rpBy = {}; try { var rpO = JSON.parse(localStorage.getItem(keyFor()) || "{}") || {}; rpBl = rpO.bl || {}; rpOw = rpO.ow || {}; rpBy = rpO.by || {}; } catch (e) {}
      var rpHL = hlToday();   // 지난 날짜 보고서는 사장님 형광 없이 사장님 색(초록)만
      var S1 = String.fromCharCode(1), S2 = String.fromCharCode(2);
      // 맨 위에 먼저 볼 것: 사장님 지시사항 → 인계사항 → 직원들에게 알릴 것 → 폐기 · 파손 → 매출 → 매장 흐름
      var TOPK = ["lf185", "lf180", "lf181", "lf162", "lf163", "lf166", "lf183", "lf184", "lf154"], topH = {}, topT = {};
      document.querySelectorAll(".msec").forEach(function (sec) {
        var items = "", lines = [];
        sec.querySelectorAll(".mrow2").forEach(function (row) {
          var el = row.querySelector(".lgin"); if (!el) return;   // 👑 사장님 띠(근무표 자동)처럼 칸이 없는 줄
          var v = (el.value || "").trim();
          if (!v) return;
          var name = (function (sp) { var c = sp.cloneNode(true); c.querySelectorAll("small").forEach(function (x) { x.remove(); }); return c.textContent.trim(); })(row.querySelector(".mlab span"));
          var cls = row.classList.contains("boss") ? " boss" : row.classList.contains("red") ? " red" : row.classList.contains("blue") ? " blue" : "";
          // 사장님 덧붙임 자리에 표시를 끼워 두었다가 아래에서 노란 형광 · 큰 글씨로 바꾼다
          var owk = rpOw[el.dataset.k];
          if (owk && owk.length && window.__CS_OWN) v = v.split(NL).map(function (ln) { return window.__CS_OWN.html(ln, window.__CS_OWN.mask(ln, owk), function (x) { return x; }).split('<span class="own">').join(S1).split("</span>").join(S2); }).join(NL);
          var shown = esc(v), plain = v;
          if (cls === " boss" || row.classList.contains("para") || row.classList.contains("mk")) {
            // **중요** 또는 줄 앞 ! → 빨간 굵은 글씨
            // 밑줄(__) · 중요(**)는 여러 줄에 걸쳐도 이어지게 — 짝이 안 맞는 마지막 하나는 글자 그대로
            var uLeft = (v.match(/__/g) || []).length, bLeft = (v.match(/\*\*/g) || []).length;
            uLeft -= uLeft % 2; bLeft -= bLeft % 2;
            var uOpen = false, bOpen = false;
            shown = v.split(NL).map(function (ln) {
              var t = esc(ln); var star = /^\s*[★⭐]/.test(ln), imp = !star && /^\s*[!！]/.test(ln);
              if (star) t = t.replace(/^\s*[★⭐]\s*/, ""); else if (imp) t = t.replace(/^\s*[!！]\s*/, "");
              var pre = (bOpen ? '<b class="imp">' : "") + (uOpen ? "<u>" : "");
              t = t.replace(/\*\*|__/g, function (m) {
                if (m === "**") { if (!bLeft) return m; bLeft--; bOpen = !bOpen; return bOpen ? '<b class="imp">' : "</b>"; }
                if (!uLeft) return m; uLeft--; uOpen = !uOpen; return uOpen ? "<u>" : "</u>";
              });
              t = pre + t + (uOpen ? "</u>" : "") + (bOpen ? "</b>" : "");
              return star ? '<b class="imp vimp">⭐ ' + t + "</b>" : imp ? '<b class="imp">❗ ' + t + "</b>" : t;
            }).join("<br>");
            plain = v.replace(/\*\*([\s\S]+?)\*\*/g, "【$1】").replace(/__([\s\S]+?)__/g, "$1").split(NL).map(function (ln) { return ln.replace(/^\s*[★⭐]\s*/, "⭐ ").replace(/^\s*[!！]\s*/, "❗ "); }).join(NL);
          }
          // 여러 사람이 이어 쓴 칸: 줄마다 쓴 사람 색으로, 복사 글에는 이름을 붙인다
          var lb = (rpBl || {})[el.dataset.k] || [], distinct = [];
          lb.forEach(function (nn) { if (nn && distinct.indexOf(nn) < 0) distinct.push(nn); });
          if (distinct.length > 1) {
            var shLines = shown.split("<br>"), plLines = plain.split(NL), srcLines = v.split(NL);
            if (shLines.length === srcLines.length) shown = shLines.map(function (h, i) { var nn = lb[i] || ""; return '<span class="wl ' + (WCLR[nn] ? "w" + WCLR[nn] : "") + (rpHL && nn === "사장님" && srcLines[i].trim() ? " rpownl" : "") + '">' + "" + h + "</span>"; }).join("");
            plain = plLines.map(function (x, i) { var nn = lb[i] || ""; return x.trim() ? x + (nn ? " (" + nn + ")" : "") : x; }).join(NL);
          } else if (cls !== " boss" && !/^lf14[0-4]$/.test(el.dataset.k) && (distinct.length ? distinct[0] === "사장님" : rpBy[el.dataset.k] === "사장님")) {
            // 사장님 혼자 쓴 칸은 형광 없이 사장님 글자색으로 (10/14) — 형광은 덧붙임에만
            shown = '<span class="wl ' + (WCLR["사장님"] ? "w" + WCLR["사장님"] : "") + '">' + shown + "</span>";
            plain = "〔사장님〕 " + plain;
          }
          shown = shown.split(S1).join(rpHL ? '<span class="rpown">' : '<span class="rpownp">').split(S2).join("</span>");
          plain = plain.split(S1).join("〔사장님: ").split(S2).join("〕");
          var ih = '<div class="rpitem' + cls + '"><b>' + esc(name) + "</b><span>" + shown + "</span></div>";
          var it = "· " + name + ": " + plain.split(NL).map(function (x) { return x.trim(); }).filter(Boolean).join(" / ");
          if (TOPK.indexOf(el.dataset.k) >= 0) { topH[el.dataset.k] = ih; topT[el.dataset.k] = it; any = true; return; }
          items += ih; lines.push(it);
        });
        if (!items) return;
        any = true;
        var title = (sec.querySelector(".msh span") || sec.querySelector(".msh")).textContent.trim();
        secH[title] = '<div class="rpsec"><h4>' + esc(title) + "</h4>" + items + "</div>";
        secT[title] = ["", "[" + title + "]", lines.join(NL)];
      });
      var topHtml = TOPK.map(function (k) { return topH[k] || ""; }).join("");
      if (topHtml) {
        html += '<div class="rpsec rptop"><h4>📌 먼저 볼 것</h4>' + topHtml + "</div>";
        text = text.concat(["", "[먼저 볼 것]", TOPK.filter(function (k) { return topT[k]; }).map(function (k) { return topT[k]; }).join(NL)]);
      }
      var ORDER = ["근무", "__num__", "🍰 조각케이크 · 생산량", "전달", "매장", "생산 · 재고", "이슈"];
      var used = {};
      ORDER.forEach(function (t) {
        if (t === "__num__") { html += numHtml; text = text.concat(numText); return; }
        if (secH[t]) { html += secH[t]; text = text.concat(secT[t]); used[t] = 1; }
      });
      Object.keys(secH).forEach(function (t) { if (!used[t]) { html += secH[t]; text = text.concat(secT[t]); } });

      if (!any) html += '<div class="rpempty">일지 칸에 쓰기 시작하면' +
                        '<br>여기에 보고서로 정리됩니다</div>';
      if (repEl) repEl.innerHTML = html;
      return any ? text.join(NL) : "";
    }
    report();
    dateEl.addEventListener("change", report);
    whoEl.addEventListener("change", report);
    var repT = null; inputs.forEach(function (el) { el.addEventListener("input", function () { clearTimeout(repT); repT = setTimeout(report, 250); }); });

    // 붙여넣기 — 「복사하기」로 보낸 글을 다시 칸에 채운다 (빈 칸만 · 이미 적힌 칸은 물어보고)
    (function () {
      var btn = document.getElementById("lgPaste"), box = document.getElementById("lgPasteBox"), ta = document.getElementById("lgPasteText");
      var go = document.getElementById("lgPasteGo"), close = document.getElementById("lgPasteClose"), pm = document.getElementById("lgPasteMsg");
      if (!btn || !box) return;
      function labelOf(el) {
        var t = el.getAttribute("aria-label"); if (t) return t.trim();
        var lb = el.closest(".mrow2, .lgnum, .lgtext"); var sp = lb && lb.querySelector("span");
        if (sp) { var c = sp.cloneNode(true); c.querySelectorAll("small,em").forEach(function (x) { x.remove(); }); return c.textContent.trim(); }
        return "";
      }
      function norm(t) { return String(t || "").replace(/[^\w가-힣]+/g, "").toLowerCase(); }
      function fill(text) {
        var byLabel = {};
        document.querySelectorAll("#tp4 .lgin[data-k]").forEach(function (el) { var lb = norm(labelOf(el)); if (lb && !byLabel[lb]) byLabel[lb] = el; });
        var o152 = document.querySelector('#tp4 [data-k="lf152"]'); if (o152) byLabel[norm("먼저 팔린 메뉴")] = o152;   // 예전 이름으로 복사해 둔 글도 채워지게
        var filled = 0, conflicts = [], cur = null;
        function setVal(el, v) {
          v = String(v || "").trim(); if (!v) return;
          var now = (el.value || "").trim();
          if (now && now !== v) { conflicts.push([el, v]); return; }
          if (!now) { el.value = v; el.classList.add("filled"); el.dispatchEvent(new Event("input", { bubbles: true })); filled++; }
        }
        text.split(/\r?\n/).forEach(function (ln) {
          ln = ln.trim(); if (!ln) { cur = null; return; }
          var m;
          if (/^\[.*\]/.test(ln)) { cur = null; return; }
          if ((m = ln.match(/^■\s*(.+?):\s*(.*)$/))) {
            cur = null;
            var g = norm(m[1]), rest = m[2];
            if (byLabel[g]) { setVal(byLabel[g], rest); return; }
            rest.split(" / ").forEach(function (part) { var mm = part.trim().match(/^(.+?)\s+(\S+)$/); if (mm && byLabel[norm(mm[1])]) setVal(byLabel[norm(mm[1])], mm[2]); });
            return;
          }
          if ((m = ln.match(/^[·•]\s*(.+?):\s*(.*)$/))) {
            var el = byLabel[norm(m[1])];
            if (el) { cur = el; setVal(el, m[2].split(" / ").join("\n")); } else cur = null;
            return;
          }
          if (cur && cur.tagName === "TEXTAREA") { cur.value = (cur.value ? cur.value + "\n" : "") + ln; cur.dispatchEvent(new Event("input", { bubbles: true })); }
        });
        if (conflicts.length && window.confirm(conflicts.length + "개 칸에 이미 다른 내용이 있습니다. 붙여 넣은 내용으로 덮어쓸까요?\n(아니오를 누르면 빈 칸만 채웁니다)")) {
          conflicts.forEach(function (c) { c[0].value = c[1]; c[0].dispatchEvent(new Event("input", { bubbles: true })); filled++; });
          conflicts = [];
        }
        return { filled: filled, skipped: conflicts.length };
      }
      btn.addEventListener("click", function () {
        box.hidden = !box.hidden; pm.textContent = "";
        if (!box.hidden) {
          ta.value = "";
          if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { if (t && t.indexOf("마감 일지") >= 0) { ta.value = t; pm.textContent = "복사해 둔 글을 가져왔습니다 · 「칸에 채워 넣기」를 누르세요"; } }, function () {});
          ta.focus();
        }
      });
      close.addEventListener("click", function () { box.hidden = true; });
      go.addEventListener("click", function () {
        var t = (ta.value || "").trim(); if (!t) { pm.textContent = "붙여 넣을 글이 없습니다"; return; }
        var m = t.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
        if (m) { var d = m[1] + "-" + String(m[2]).padStart(2, "0") + "-" + String(m[3]).padStart(2, "0"); if (dateEl.value !== d && window.confirm("이 글은 " + d + " 일지입니다. 날짜를 그날로 바꿔서 채울까요?")) { dateEl.value = d; dateEl.dispatchEvent(new Event("change", { bubbles: true })); } }
        var r = fill(t);
        report();
        pm.textContent = r.filled + "칸을 채웠습니다" + (r.skipped ? " · " + r.skipped + "칸은 이미 적혀 있어 그대로 두었습니다" : "") + " · 확인 후 「일지 저장」을 눌러 주세요";
      });
    })();
    window.__CS_LOG_TEXT = function () { return report(); };   // 📨 텔레그램 (tg.js)
    copyEl.addEventListener("click", function () {
      var text = report();
      if (!text) { msgEl.textContent = "아직 쓴 내용이 없습니다"; return; }
      var done = function () { msgEl.textContent = "복사됐습니다"; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fb);
      } else { fb(); }
      function fb() {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); }
        catch (e) { msgEl.textContent = "복사가 안 됩니다"; }
        ta.remove();
      }
    });
  })();

  // 휴무 신청 — 이름 고르고 날짜 눌러서 신청 내용 만들기
  // 휴무 신청 — 사람마다 따로 저장(10/15 · cafesui.offreq.<달> = { 이름: { days: ["11/2"], why: { "11/2": "가족행사" }, at } })
  //   예전 cafesui.off.<달>은 한 사람 몫만 담겨 다른 사람이 이름을 누르면 같이 쓰다 지워졌다(혜빈님 11/2 사고) — 예전 칸은 읽기만(빈 칸 채우기로 옮김)
  //   「고르는 중」(act)은 이 화면에서만 · 고르는 중엔 칸 어디를 눌러도 신청/취소 · 사유가 적힌 날을 취소할 땐 한 번 묻는다
  //   달력에는 테두리 없이 「🙋 혜빈 휴무 신청」 작은 딱지(누구 것이든 늘 보임 — 근무표를 다시 그려도 다시 붙임)
  function bindReq(root) {
  root.querySelectorAll(".reqbar").forEach(function (bar) {
    var month = bar.dataset.m;
    var panel = bar.closest(".mpanel");
    var names = Array.prototype.slice.call(bar.querySelectorAll(".rname"));
    var pickEl = bar.querySelector(".reqpick");
    var copyBtn = bar.querySelector(".reqcopy");
    var clearBtn = bar.querySelector(".reqclear");
    var msgEl = bar.querySelector(".reqmsg");
    var whysEl = bar.querySelector(".reqwhys");
    var KEY = "cafesui.offreq." + month, OLD = "cafesui.off." + month;
    var who = null, act = false;
    function readCells() { var rc = document.getElementById("rc" + month); return rc ? Array.prototype.slice.call(rc.querySelectorAll(".cell:not(.closed)")) : []; }
    function rd() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }
    function wr(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
    // 예전 칸에 남은 신청은 새 칸의 빈 자리에만 옮긴다
    (function () {
      try {
        var old = JSON.parse(localStorage.getItem(OLD) || "null"); if (!old || !old.who || !(old.days || []).length) return;
        var o = rd(), r = o[old.who] || (o[old.who] = { days: [], why: {} }), ch = false;
        old.days.forEach(function (d) { if (r.days.indexOf(d) < 0) { r.days.push(d); ch = true; } if ((old.why || {})[d] && !(r.why || {})[d]) { (r.why = r.why || {})[d] = old.why[d]; ch = true; } });
        if (ch) wr(o);
      } catch (e) {}
    })();
    function mine() { var o = rd(), r = o[who] || { days: [], why: {} }; r.days = r.days || []; r.why = r.why || {}; return r; }
    function save(r) { var o = rd(); r.at = new Date().toISOString(); if (r.days.length || Object.keys(r.why).length) o[who] = r; else delete o[who]; wr(o); }
    function nim(n) { return n === "사장님" ? n : n + "님"; }
    function wdOf(d) { var c = readCells().filter(function (x) { return x.dataset.d === d; })[0]; return c ? c.dataset.wd : ""; }
    function label(d) { var w = wdOf(d); return d + (w ? "(" + w + ")" : ""); }
    function sortD(a) { return a.slice().sort(function (x, y) { return parseInt(x.split("/")[1], 10) - parseInt(y.split("/")[1], 10); }); }
    function marks() {
      var o = rd(), by = {};
      Object.keys(o).forEach(function (n) { (o[n].days || []).forEach(function (d) { (by[d] = by[d] || []).push({ n: n, w: (o[n].why || {})[d] || "" }); }); });
      readCells().forEach(function (c) {
        c.classList.toggle("pickable", act && !!who);
        c.classList.toggle("picked", !!(act && who && by[c.dataset.d] && by[c.dataset.d].some(function (x) { return x.n === who; })));
        Array.prototype.forEach.call(c.querySelectorAll(".pickmark"), function (m) { m.remove(); });
        // 신청한 날 이미 휴무로 짜였으면 「휴무 박혜빈님」 줄은 빼고 신청 딱지 하나만(10/15 사장님 「하나만 적어」)
        Array.prototype.forEach.call(c.querySelectorAll(".offrow[data-n]"), function (r) { r.hidden = (by[c.dataset.d] || []).some(function (x) { return x.n === r.dataset.n; }); });
        (by[c.dataset.d] || []).forEach(function (x) {
          // 칸 안엔 짧게 「휴무/신청:박혜빈」 — 사유는 달력 위 상자에(10/15 사장님)
          var m = document.createElement("span"); m.className = "pickmark";
          m.textContent = "휴무/신청:" + x.n; if (x.w) m.title = x.w;
          var dn = c.querySelector(".dnum"); c.insertBefore(m, dn ? dn.nextSibling : c.firstChild);
        });
      });
      topBox();
    }
    // 달력 위 「휴무 신청」 상자 — 날짜순 · 누가 · 사유
    function topBox() {
      var rc = document.getElementById("rc" + month); if (!rc) return;
      var at = rc.closest(".calrow") || rc, box = document.getElementById("rqt" + month);
      if (!box) { box = document.createElement("div"); box.id = "rqt" + month; box.className = "reqtop"; }
      if (box.nextSibling !== at || box.parentNode !== at.parentNode) at.parentNode.insertBefore(box, at);
      var o = rd(), rows = [];
      Object.keys(o).forEach(function (n) { (o[n].days || []).forEach(function (d) { rows.push({ d: d, n: n, w: (o[n].why || {})[d] || "" }); }); });
      rows.sort(function (a, b) { return parseInt(a.d.split("/")[1], 10) - parseInt(b.d.split("/")[1], 10) || (a.n < b.n ? -1 : 1); });
      box.hidden = !rows.length;
      box.innerHTML = rows.length ? '<b class="rqth">🙋 휴무 신청 ' + rows.length + '건</b><ul>' + rows.map(function (x) {
        return '<li><span class="rqd">' + label(x.d) + '</span> <span class="rqn">휴무/신청:' + esc(x.n) + '</span>' + (x.w ? ' <span class="rqw">— ' + esc(x.w) + "</span>" : "") + "</li>";
      }).join("") + "</ul>" : "";
    }
    function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    (window.__CS_REQMARK = window.__CS_REQMARK || {})[month] = function () { marks(); };
    function listAll() {
      var o = rd(); return Object.keys(o).filter(function (n) { return (o[n].days || []).length; }).map(function (n) {
        return nim(n) + " " + sortD(o[n].days).map(function (d) { return label(d) + ((o[n].why || {})[d] ? " " + o[n].why[d] : ""); }).join(", ");
      });
    }
    function render() {
      names.forEach(function (n) { n.setAttribute("aria-pressed", String(act && n.dataset.n === who)); });
      marks();
      var all = listAll();
      if (!act || !who) {
        pickEl.textContent = (all.length ? "휴무 신청 " + all.length + "명 — 달력 위 상자에 있어요 · " : "") + "이름을 누르면 달력에서 쉬고 싶은 날을 고를 수 있어요";
        pickEl.className = "reqpick" + (all.length ? " has" : "");
      } else {
        var r = mine();
        pickEl.textContent = nim(who) + " 고르는 중 — " + (r.days.length ? sortD(r.days).map(function (d) { return label(d) + (r.why[d] ? " (" + r.why[d] + ")" : ""); }).join(", ") : "달력에서 쉬고 싶은 날을 누르세요") + " · 다 고르면 이름을 한 번 더 누르세요";
        pickEl.className = "reqpick has";
      }
      var r2 = who ? mine() : { days: [] };
      copyBtn.disabled = !(who && r2.days.length);
      clearBtn.disabled = !(act && who && r2.days.length);
      drawWhy();
    }
    function drawWhy() {
      if (!act || !who) { whysEl.innerHTML = ""; return; }
      var r = mine();
      whysEl.innerHTML = sortD(r.days).map(function (d) {
        return '<label class="reqrow"><span>' + label(d) + '</span><input type="text" class="reqwhy" data-d="' + d + '" placeholder="사유 (예: 병원 · 가족 행사)" value="' + (r.why[d] || "").replace(/"/g, "&quot;") + '"></label>';
      }).join("");
      whysEl.querySelectorAll(".reqwhy").forEach(function (el) {
        el.addEventListener("change", function () { var r = mine(), v = el.value.trim(); if (v) r.why[el.dataset.d] = v; else delete r.why[el.dataset.d]; save(r); render(); });
      });
    }
    names.forEach(function (n) {
      n.addEventListener("click", function () {
        if (act && who === n.dataset.n) act = false; else { who = n.dataset.n; act = true; }
        render();
      });
    });
    var rcEl = document.getElementById("rc" + month);
    if (rcEl) rcEl.addEventListener("click", function (e) {
      if (!act || !who) return;
      var c = e.target.closest(".cell"); if (!c || c.classList.contains("closed")) return;
      var d = c.dataset.d, r = mine(), i = r.days.indexOf(d);
      if (i < 0) r.days.push(d);
      else {
        if (r.why[d] && !confirm(nim(who) + " " + label(d) + " 휴무 신청(사유: " + r.why[d] + ")을 취소할까요?")) return;
        r.days.splice(i, 1); delete r.why[d];
      }
      msgEl.textContent = ""; save(r); render();
    });
    clearBtn.addEventListener("click", function () {
      if (!who || !confirm(nim(who) + "의 " + month.replace("-", "년 ") + "월 휴무 신청을 모두 지울까요?")) return;
      save({ days: [], why: {} }); msgEl.textContent = ""; render();
    });
    copyBtn.addEventListener("click", function () {
      var NL = String.fromCharCode(10), r = mine();
      var text = "[휴무 신청] " + who + " — " + String(month).replace("-", "년 ") + "월" + NL +
        sortD(r.days).map(function (d) { return "· " + label(d) + (r.why[d] ? " — " + r.why[d] : ""); }).join(NL) + NL + "(총 " + r.days.length + "일)";
      var done = function () { msgEl.textContent = "복사됐습니다 — 매니저에게 붙여넣어 보내주세요"; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
      function fallback() {
        var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); } catch (e) { msgEl.textContent = "복사가 안 됩니다 — 위 목록을 직접 적어 보내주세요"; }
        ta.remove();
      }
    });
    window.addEventListener("cs:remote", function (e) { var ks = (e.detail && e.detail.keys) || []; if (ks.indexOf(KEY) >= 0 || ks.indexOf(OLD) >= 0) render(); });
    render();
  });
  }

  // 그려진 달에 휴무 신청과 근무표 고치기를 붙인다
  window.__CS_AFTER = function (root) {
    bindReq(root);
    if (window.__CS_BINDSCHED) window.__CS_BINDSCHED(root);
  };
  (window.__CS_PENDING || []).forEach(window.__CS_AFTER);
  window.__CS_PENDING = [];

  // 근무표 — 연도 바인더와 달 전환 (그 해는 처음 누를 때 그린다)
  document.querySelectorAll(".btab").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".btab").forEach(function (o) {
        var on = o === b;
        o.setAttribute("aria-selected", String(on));
        var box = document.getElementById("yb" + o.dataset.y);
        if (box) box.hidden = !on;
      });
      if (window.__CS_BUILDYEAR) window.__CS_BUILDYEAR(+b.dataset.y);
    });
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest(".mtab") : null;
    if (!t) return;
    var box = t.closest(".yearbox");
    if (!box) return;
    box.querySelectorAll(".mtab").forEach(function (o) {
      var on = o === t;
      o.setAttribute("aria-selected", String(on));
      var p = document.getElementById(o.dataset.m);
      if (p) p.hidden = !on;
    });
  });

  // 투두리스트 조 탭 (오픈 / 미들 / 마감)
  var stabs = Array.prototype.slice.call(document.querySelectorAll(".stab"));
  stabs.forEach(function (t, i) {
    t.addEventListener("click", function () {
      stabs.forEach(function (o) {
        var on = o === t;
        o.setAttribute("aria-selected", String(on));
        var p = document.getElementById(o.dataset.s);
        if (p) p.hidden = !on;
      });
    });
    t.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      var n = stabs[(i + d + stabs.length) % stabs.length];
      n.focus(); n.click();
    });
  });

  // 품종 버튼 — 누르면 그 품종 쓰는 달이 칠해진다
  document.querySelectorAll(".vbtns").forEach(function (box) {
    var fi = box.dataset.f;
    var strip = document.getElementById("vs" + fi);
    var btns = Array.prototype.slice.call(box.querySelectorAll(".vbtn"));
    function pick(vi) {
      btns.forEach(function (b) {
        var on = b.dataset.v === String(vi);
        b.setAttribute("aria-pressed", String(on));
        var p = document.getElementById("fv" + fi + "_" + b.dataset.v);
        if (p) p.hidden = !on;
        if (on) {
          strip.className = "vstrip " + b.className.split(" ")[1];
          var ms = (p ? p.dataset.months : "").split(",");
          strip.querySelectorAll(".vm").forEach(function (m) {
            m.classList.toggle("on", ms.indexOf(m.dataset.mo) >= 0);
          });
        }
      });
    }
    btns.forEach(function (b) {
      b.addEventListener("click", function () { pick(b.dataset.v); });
    });
    pick(0);   // 처음엔 첫 품종이 칠해져 있게
  });

  // 미리 챙기기 — 기본은 이번 달만. 눌러서 나머지 달을 편다
  var prepBtn = document.getElementById("prepAll");
  if (prepBtn) {
    prepBtn.addEventListener("click", function () {
      var open = prepBtn.getAttribute("aria-expanded") === "true";
      document.querySelectorAll(".prow").forEach(function (r) {
        if (!r.classList.contains("now")) r.hidden = open;
      });
      prepBtn.setAttribute("aria-expanded", String(!open));
      prepBtn.textContent = open ? "다른 달도 보기" : "이번 달만 보기";
    });
  }

  // 주기 정비 — 마지막 교체일을 넣으면 다음 교체일을 계산한다
  // 정비표 날짜칸만 — 일지 날짜칸도 .dinp 라서 data-k 로 걸러낸다
  var inputs = Array.prototype.slice.call(document.querySelectorAll(".dinp[data-k]"));
  function fmt(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
           "-" + String(d.getDate()).padStart(2, "0");
  }
  function renderNext(inp) {
    var out = document.getElementById("mn" + inp.dataset.k.slice(1));
    if (!out) return;
    var months = parseInt(inp.dataset.months, 10), addD = parseInt(inp.dataset.days || "0", 10);   // 2주 같은 짧은 주기는 data-days
    if (!inp.value || (!months && !addD)) {
      out.innerHTML = '<span class="mnpill">' + out.dataset.blank + "</span>";
      out.className = "mnext";
      return;
    }
    var p = inp.value.split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    if (addD) d.setDate(d.getDate() + addD); else d.setMonth(d.getMonth() + months);
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var days = Math.round((d - today) / 86400000);
    var soon = addD ? 3 : months <= 1 ? 7 : 30, pill = days < 0 ? "⚠ " + (-days) + "일 지남 · 교체 필요" : days === 0 ? "⚠ 오늘 교체" : days <= soon ? "곧 · " + days + "일 남음" : days + "일 남음";
    out.innerHTML = '<b class="mnd">' + fmt(d).replace(/-/g, ". ") + '</b><span class="mnpill">' + pill + "</span>";
    out.className = "mnext" + (days < 0 ? " due" : days <= soon ? " soon" : " ok");
  }
  inputs.forEach(function (inp) {
    if (state.dates && state.dates[inp.dataset.k]) inp.value = state.dates[inp.dataset.k];
    renderNext(inp);
    inp.addEventListener("change", function () {
      if (!state.dates) state.dates = {};
      if (inp.value) state.dates[inp.dataset.k] = inp.value;
      else delete state.dates[inp.dataset.k];
      renderNext(inp);
      save();
    });
  });

})();

  // (탭 전환은 위쪽 스크립트에서 한 번만 처리한다 — 중복 제거)

  // 관리자 보고 탭 — 보고 예시 카드를 누르면 글이 복사된다 (텔레그램에 붙여 넣기)
  document.addEventListener("click", function (e) {
    var c = e.target.closest && e.target.closest(".mgcard[data-copy]"); if (!c) return;
    var t = c.getAttribute("data-copy"), lab = c.querySelector(".mgcp");
    var ok = function () { c.classList.add("done"); if (lab) lab.textContent = "✔ 복사됨"; setTimeout(function () { c.classList.remove("done"); if (lab) lab.textContent = "📋 복사"; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { window.prompt("복사해서 쓰세요", t); });
    else window.prompt("복사해서 쓰세요", t);
  });

  // 관리자 탭 — 역할 · 권한은 화면에서 고친다 (cafesui.mgr 에 저장 · 모든 기기 같이)
  (function () {
    var KEY = "cafesui.mgr", editing = null;
    function rd() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }
    function clean(h) {
      var t = document.createElement("div"); t.innerHTML = String(h || "");
      t.querySelectorAll("script,style,iframe,object,embed,link,meta").forEach(function (x) { x.remove(); });
      t.querySelectorAll("*").forEach(function (x) { Array.prototype.slice.call(x.attributes).forEach(function (a) { if (/^on|^style$|^src$|^href$/i.test(a.name)) x.removeAttribute(a.name); }); });
      return t.innerHTML;
    }
    function apply() {
      var o = rd();
      document.querySelectorAll("#tp15 .mgedit[data-mgk]").forEach(function (el) {
        var k = el.dataset.mgk; if (editing === el) return;
        if (o[k] != null) el.innerHTML = clean(o[k]);
        var d = el.previousElementSibling && el.previousElementSibling.querySelector(".mgdraft");
        if (d) d.hidden = !!o[k + "_ok"];
      });
      // 역할 · 권한은 대표가 정한다 — 고치기 버튼은 사장님 화면에만
      var me = ""; try { me = localStorage.getItem("cafesui.me") || ""; } catch (e) {}
      document.querySelectorAll("#tp15 .mged").forEach(function (b) { b.hidden = me !== "사장님"; });
    }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("#tp15 .mged"); if (!b) return;
      var el = document.querySelector('#tp15 .mgedit[data-mgk="' + b.dataset.mgk + '"]'); if (!el) return;
      if (editing !== el) {
        if (editing) { alert("다른 칸을 고치는 중입니다 — 먼저 「✔ 다 고침」을 눌러 주세요"); return; }
        editing = el; el.contentEditable = "true"; el.classList.add("wsce"); b.textContent = "✔ 다 고침 (저장)"; b.classList.add("on"); el.focus();
        return;
      }
      el.contentEditable = "false"; el.classList.remove("wsce"); editing = null; b.textContent = "✏ 고치기"; b.classList.remove("on");
      var o = rd(), me = ""; try { me = localStorage.getItem("cafesui.me") || ""; } catch (er) {}
      o[b.dataset.mgk] = clean(el.innerHTML); o[b.dataset.mgk + "_by"] = me; o[b.dataset.mgk + "_at"] = new Date().toISOString();
      if (me === "사장님") o[b.dataset.mgk + "_ok"] = 1;   // 사장님이 고쳐 저장하면 「초안」 표시가 사라진다
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (er) {}
      apply();
    });
    var pn = document.getElementById("tp15");
    if (pn && window.MutationObserver) new MutationObserver(function () { if (pn.querySelector(".mgedit")) apply(); }).observe(pn, { childList: true });
  })();

  // 📌 관리자 탭 중요 공지 — 근무표 짤 때 꼭 체크(10/15 · 사장님 「관리자 메뉴에 중요 공지로 · 잊지 않게 체크하는 걸로」)
  //   짜는 달(다음 달)마다 새로 체크 · cafesui.mgrchk.<YYYY-MM> = { 항목: { by, at } } · 매니저(정항아) · 사장님만 체크
  (function () {
    var ITEMS = [
      // 10/15 사장님 「작게 · 1번만」 — 나머지(오픈 · 마감 · 두 명 · 토요일 · 워크샵)는 근무표 점검 딱지가 알려 줌
      ["s1", "다음 달 근무표는 <mark>전달 2째주까지</mark> 다 짜기", "휴무 신청 먼저 받고 → 「✏ 근무표 수정하기」 → 로테이션대로 채우기 → 날짜 눌러 오른쪽에서 고치기"]
    ];
    var EDIT = ["정항아", "사장님"];
    function me() { try { return localStorage.getItem("cafesui.me") || ""; } catch (e) { return ""; } }
    function nim(n) { return n === "사장님" ? n : n + "님"; }
    function planYm() { var d = new Date(), n = new Date(d.getFullYear(), d.getMonth() + 1, 1); return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0"); }
    function K() { return "cafesui.mgrchk." + planYm(); }
    function rd() { try { return JSON.parse(localStorage.getItem(K()) || "{}") || {}; } catch (e) { return {}; } }
    function stamp() { var d = new Date(); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
    function draw() {
      var box = document.getElementById("mgSchedChk"); if (!box) return;
      var o = rd(), ym = planYm(), m = +ym.slice(5, 7), can = EDIT.indexOf(me()) >= 0;
      var done = ITEMS.filter(function (x) { return o[x[0]]; }).length;
      var x = ITEMS[0], c = o[x[0]];
      box.innerHTML = '<div class="mgsc mgsc1' + (c ? " dn" : "") + '"><b class="mgsct">📌 중요공지 (근무관련)</b><label class="mgscl"><input type="checkbox" data-k="' + x[0] + '"' + (c ? " checked" : "") + (can ? "" : " disabled") + '>' +
        '<span><b>📌 ' + m + "월 근무표 · " + x[1] + "</b><small>" + x[2] + (c ? ' <em class="mgscby">✔ ' + nim(c.by) + " " + c.at + "</em>" : "") + "</small></span></label>" +
        '<button type="button" class="mgscgo">🗓 ' + m + "월 근무표</button></div>";
    }
    document.addEventListener("change", function (e) {
      var cb = e.target.closest && e.target.closest("#mgSchedChk input[data-k]"); if (!cb) return;
      var w = me(); if (EDIT.indexOf(w) < 0) { cb.checked = !cb.checked; return; }
      var o = rd(); if (cb.checked) o[cb.dataset.k] = { by: w, at: stamp() }; else delete o[cb.dataset.k];
      try { localStorage.setItem(K(), JSON.stringify(o)); } catch (er) {}
      draw();
    });
    document.addEventListener("click", function (e) {
      if (!(e.target.closest && e.target.closest("#mgSchedChk .mgscgo"))) return;
      var tb = document.querySelector('.tab[data-p="tp1"]'); if (tb) tb.click();
      setTimeout(function () { var mt = document.querySelector('#tp1 .mtab[data-m="cm' + planYm() + '"]'); if (mt) mt.click(); window.scrollTo({ top: 0, behavior: "smooth" }); }, 120);
    });
    var pn2 = document.getElementById("tp15");
    if (pn2 && window.MutationObserver) new MutationObserver(function () { if (document.getElementById("mgSchedChk") && !document.querySelector("#mgSchedChk .mgsc")) draw(); }).observe(pn2, { childList: true, subtree: true });
    window.addEventListener("cs:remote", function (e) { if (((e.detail && e.detail.keys) || []).indexOf(K()) >= 0) draw(); });
    window.addEventListener("cs:me", draw);
    draw();
  })();

  // 매니저 주간 보고는 관리자 탭 안에만 — 탭 내용을 불러오면 맨 위 원칙 상자 아래 자리(#mgWrSlot)로 옮긴다
  (function () {
    var pn = document.getElementById("tp15"); if (!pn || !window.MutationObserver) return;
    function place() { var slot = document.getElementById("mgWrSlot"), w = document.getElementById("wrBox"); if (slot && w && w.parentNode !== slot) slot.appendChild(w); }
    // 📎 관리자 참고 자료 폴더 (11/3 사장님 「회의 때나 관리자가 봐야 하는 자료 · 사진이나 그냥 파일도」) — files.js · cafesui.files.mgr
    function mgFiles() {
      var el = document.getElementById("mgFiles"); if (!el || el.__cfm || !window.__CS_FILES) return; el.__cfm = 1;
      window.__CS_FILES.mount(el, { scope: "mgr", keep: true, title: "📎 참고 자료 폴더 <small class=\"mgfh\">회의 때 · 관리자가 봐야 하는 자료 — 사진 · PDF · 엑셀 · 한글 · 워드 무엇이든</small>", memoPh: "메모 (예: 11월 월말회의 자료 · 꼭 읽어 보기)",
        cats: [["meet", "🗣 회의 자료"], ["mgr", "📋 관리 · 운영 자료"], ["photo", "📸 사진"], ["doc", "📄 문서 · 기타"]] });
    }
    // 관리자 하위 탭 (11/3 사장님 「오늘 할 일처럼 · 참고 자료 폴더도」) — 주간 보고 · 보고 기준 · 역할 · 권한 · 참고 자료 · 계정
    var MK = "cafesui.ui.mgpane";
    function mgTabs() {
      var nav = document.querySelector("#tp15 .mgtabs"); if (!nav) return;
      var wr = document.getElementById("wrBox"), wb = nav.querySelector('.mgt[data-m="wr"]');
      if (wb) wb.hidden = !wr || wr.hidden;
      var cur = nav.querySelector('.mgt[aria-selected="true"]');
      if (!nav.__mg) {
        nav.__mg = 1;
        var want = ""; try { want = localStorage.getItem(MK) || ""; } catch (e) {}
        var b0 = want && nav.querySelector('.mgt[data-m="' + want + '"]');
        if (!b0 || b0.hidden) b0 = (wb && !wb.hidden) ? wb : nav.querySelector('.mgt[data-m="rep"]');
        cur = b0;
        nav.addEventListener("click", function (e) {
          var b = e.target.closest && e.target.closest(".mgt"); if (!b) return;
          show(b); try { localStorage.setItem(MK, b.dataset.m); } catch (er) {}
        });
        if (wr && window.MutationObserver) new MutationObserver(function () { mgTabs(); }).observe(wr, { attributes: true, attributeFilter: ["hidden"] });
      }
      if (cur && cur.hidden) cur = nav.querySelector('.mgt[data-m="rep"]');
      show(cur);
      function show(b) {
        if (!b) return;
        Array.prototype.forEach.call(nav.querySelectorAll(".mgt"), function (o) { o.setAttribute("aria-selected", String(o === b)); });
        Array.prototype.forEach.call(document.querySelectorAll("#tp15 .mgpane"), function (p) { p.hidden = p.dataset.m !== b.dataset.m; });
      }
    }
    new MutationObserver(function () { place(); mgFiles(); mgTabs(); }).observe(document.getElementById("mgLazy") || pn, { childList: true });
    place(); mgFiles(); mgTabs();
  })();
