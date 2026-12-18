(function () {
'use strict';

/* ================= Dữ liệu ================= */
var BANK = window.TOEIC_BANK, LESSONS = window.TOEIC_LESSONS;
var QS = BANK.questions, TYPES = BANK.types, PASS = BANK.passages;
var QBY = {}; QS.forEach(function (q) { QBY[q.id] = q; });
var TYPEBY = {}; TYPES.forEach(function (t) { TYPEBY[t.key] = t; });
var LBY = {}; LESSONS.forEach(function (l) { LBY[l.id] = l; });
var PART_NAME = { 5: 'Part 5 – Điền từ vào câu', 6: 'Part 6 – Điền từ/câu vào đoạn văn', 7: 'Part 7 – Đọc hiểu' };

/* ================= Tiện ích ================= */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function pct(a, b) { return b ? Math.round(a * 100 / b) : 0; }
function fmt(sec) { sec = Math.max(0, Math.round(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function fmtDate(ts) { var d = new Date(ts); return d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); }
function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } }
var CID = lsGet('toeic_cid');
if (!CID) { CID = 'c' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); lsSet('toeic_cid', CID); }

/* ================= Backend (Apps Script hoặc mô phỏng cục bộ) ================= */
var MOCK_KEY = 'toeic_progress_v1';
var IMG_BASE = (window.TOEIC_IMAGE_BASE != null) ? window.TOEIC_IMAGE_BASE : 'images/';
function mockDb() { try { return JSON.parse(lsGet(MOCK_KEY)) || { lessons: {}, answers: [], attempts: [] }; } catch (e) { return { lessons: {}, answers: [], attempts: [] }; } }
function mockState(db) {
  var st = { user: null, lessonsDone: {}, qstats: {}, history: [] };
  Object.keys(db.lessons).forEach(function (k) { if (db.lessons[k]) st.lessonsDone[k] = true; });
  db.answers.forEach(function (a) {
    var s = st.qstats[a.q] || (st.qstats[a.q] = { n: 0, c: 0, last: '', lastOk: false, t: 0 });
    s.n++; if (a.ok) s.c++; if (a.t >= s.t) { s.t = a.t; s.last = a.s; s.lastOk = a.ok; }
  });
  st.history = db.attempts.slice().reverse().slice(0, 20);
  return st;
}
var MOCK = {
  getState: function () { return mockState(mockDb()); },
  setLessonDone: function (c, id, done) { var db = mockDb(); db.lessons[id] = !!done; lsSet(MOCK_KEY, JSON.stringify(db)); return true; },
  submitAttempt: function (c, p) {
    var db = mockDb(), now = Date.now(), ok = 0;
    p.answers.forEach(function (a) { if (a.ok) ok++; db.answers.push({ q: a.q, s: a.s, ok: !!a.ok, t: now }); });
    db.attempts.push({ ts: now, mode: p.mode, label: p.label, total: p.answers.length, correct: ok, sec: p.durationSec });
    lsSet(MOCK_KEY, JSON.stringify(db)); return mockState(db);
  },
  resetProgress: function () { lsSet(MOCK_KEY, JSON.stringify({ lessons: {}, answers: [], attempts: [] })); return mockState(mockDb()); }
};
var HAS_GAS = !!(window.google && google.script && google.script.run);
function call(fn) {
  var args = Array.prototype.slice.call(arguments, 1);
  return new Promise(function (resolve, reject) {
    if (HAS_GAS) {
      var r = google.script.run.withSuccessHandler(resolve).withFailureHandler(function (e) { reject(new Error(e && e.message || String(e))); });
      r[fn].apply(r, [CID].concat(args));
    } else {
      try { resolve(MOCK[fn].apply(null, [CID].concat(args))); } catch (e) { reject(e); }
    }
  });
}

/* ================= Trạng thái ================= */
var S = {
  view: 'home', state: { user: null, lessonsDone: {}, qstats: {}, history: [] }, loaded: false, offline: false,
  lessonId: null, fp: 'all', q: '', hl: '',
  cfg: { part: 'all', types: [], subs: [], pool: 'all', count: 10, mode: 'practice', shuffle: true, genres: [], docs: [] },
  quiz: null, result: null, resetArm: false, timer: null
};
var $app = document.getElementById('app');

function toast(msg) {
  var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 2800);
}

/* ================= Khung chung ================= */
function topbar() {
  var tabs = [['home', 'Tổng quan'], ['lessons', 'Lý thuyết'], ['practice', 'Luyện đề'], ['wrong', 'Câu sai']];
  var cur = S.view === 'lesson' ? 'lessons' : (S.view === 'quiz' || S.view === 'result') ? 'practice' : S.view;
  var wrongN = Object.keys(S.state.qstats).filter(function (k) { return QBY[k] && !S.state.qstats[k].lastOk; }).length;
  return '<div class="top"><div class="top-in"><div class="logo">TOEIC <b>5·6·7</b></div><div class="nav">' +
    tabs.map(function (t) {
      return '<button data-act="nav" data-v="' + t[0] + '" class="' + (cur === t[0] ? 'on' : '') + '">' + t[1] + (t[0] === 'wrong' && wrongN ? ' (' + wrongN + ')' : '') + '</button>';
    }).join('') + '</div><div class="who">' + (S.state.user ? esc(S.state.user) : (HAS_GAS ? 'Khách (lưu theo trình duyệt)' : 'Tiến độ lưu trên trình duyệt này')) + '</div></div></div>';
}

function render(keepScroll) {
  if (S.timer) { clearInterval(S.timer); S.timer = null; }
  var views = { home: vHome, lessons: vLessons, lesson: vLesson, practice: vPractice, quiz: vQuiz, result: vResult, wrong: vWrong };
  $app.innerHTML = topbar() + '<main>' + views[S.view]() + '</main>';
  if (S.view === 'lesson') afterLesson();
  if (S.view === 'quiz' && S.quiz.mode === 'exam' && !S.quiz.finished) {
    S.timer = setInterval(function () { var el = document.getElementById('timer'); if (el) el.textContent = fmt((Date.now() - S.quiz.start) / 1000); }, 1000);
  }
  if (!keepScroll) window.scrollTo(0, 0);
}
function go(v) { S.view = v; render(); }

/* ================= Thống kê ================= */
function partStats(part) {
  var qs = QS.filter(function (q) { return q.part === part; }), tried = 0, n = 0, c = 0;
  qs.forEach(function (q) { var s = S.state.qstats[q.id]; if (s) { tried++; n += s.n; c += s.c; } });
  var ls = LESSONS.filter(function (l) { return l.part === part; });
  var done = ls.filter(function (l) { return S.state.lessonsDone[l.id]; }).length;
  return { total: qs.length, tried: tried, acc: pct(c, n), n: n, lessons: ls.length, done: done };
}
function typeStats() {
  return TYPES.map(function (t) {
    var n = 0, c = 0, total = 0;
    QS.forEach(function (q) { if (q.type === t.key) { total++; var s = S.state.qstats[q.id]; if (s) { n += s.n; c += s.c; } } });
    return { t: t, n: n, c: c, acc: pct(c, n), total: total };
  });
}

/* ================= Trang chủ ================= */
function vHome() {
  var next = LESSONS.filter(function (l) { return !S.state.lessonsDone[l.id]; })[0];
  var h = '<h1>Luyện TOEIC Part 5 · 6 · 7</h1><p class="sub">23 bài lý thuyết và ' + QS.length + ' câu ETS có lời giải chi tiết. Tiến độ ' + (HAS_GAS ? 'được lưu vào Google Sheets.' : 'được lưu ngay trong trình duyệt này, hãy sao lưu định kỳ (nút ở cuối trang).') + '</p>';
  if (S.offline) h += '<div class="card" style="margin-bottom:14px;border-color:var(--warn)"><b>Chưa kết nối được Google Sheets.</b> <span class="muted">Bạn vẫn học và làm bài bình thường nhưng tiến độ có thể không được lưu.</span> <button class="btn sm" data-act="reload">Thử lại</button></div>';
  h += '<div class="grid g3">';
  [5, 6, 7].forEach(function (p) {
    var s = partStats(p);
    h += '<div class="card"><h3>Part ' + p + '</h3><div class="small muted" style="margin-bottom:10px">' + PART_NAME[p].split('– ')[1] + '</div>' +
      '<div class="small">Bài học: <b>' + s.done + '/' + s.lessons + '</b></div><div class="bar" style="margin:4px 0 10px"><i style="width:' + pct(s.done, s.lessons) + '%"></i></div>' +
      '<div class="small">Câu đã làm: <b>' + s.tried + '/' + s.total + '</b> · Chính xác: <b>' + (s.n ? s.acc + '%' : '–') + '</b></div>' +
      '<div class="bar ok" style="margin:4px 0 12px"><i style="width:' + pct(s.tried, s.total) + '%"></i></div>' +
      '<button class="btn sm" data-act="quickPart" data-v="' + p + '">Luyện 10 câu Part ' + p + '</button></div>';
  });
  h += '</div><div class="grid g2" style="margin-top:14px">';
  h += '<div class="card"><h2>Bắt đầu nhanh</h2>';
  if (next) h += '<p>Bài tiếp theo: <b>Part ' + next.part + ' – ' + esc(next.title) + '</b></p><button class="btn pri" data-act="openLesson" data-v="' + next.id + '">Học tiếp</button> ';
  else h += '<p>Bạn đã đánh dấu học hết các bài. 🎉</p>';
  h += '<button class="btn" data-act="nav" data-v="practice">Tùy chọn đề luyện</button></div>';

  var ts = typeStats().filter(function (x) { return x.n > 0; }).sort(function (a, b) { return a.acc - b.acc; }).slice(0, 4);
  h += '<div class="card"><h2>Dạng cần ôn thêm</h2>';
  if (!ts.length) h += '<p class="muted">Làm vài câu để xem dạng nào còn yếu.</p>';
  ts.forEach(function (x) {
    h += '<div class="hrow"><span class="tag">Part ' + x.t.part + '</span><span class="sp">' + esc(x.t.label) + '</span><b>' + x.acc + '%</b><button class="btn sm" data-act="practiceType" data-v="' + x.t.key + '">Luyện</button></div>';
  });
  h += '</div></div>';

  h += '<div class="card" style="margin-top:14px"><h2>Lần làm bài gần đây</h2>';
  if (!S.state.history.length) h += '<p class="muted">Chưa có lượt làm bài nào.</p>';
  S.state.history.slice(0, 6).forEach(function (a) {
    var p = pct(a.correct, a.total);
    h += '<div class="hrow"><span class="tag ' + (p >= 70 ? 'ok' : p < 50 ? 'bad' : 'warn') + '">' + p + '%</span><span class="sp">' + esc(a.label || 'Luyện tập') + '<div class="small muted">' + fmtDate(a.ts) + ' · ' + (a.mode === 'exam' ? 'Thi thử' : 'Học') + '</div></span><span class="small">' + a.correct + '/' + a.total + '</span></div>';
  });
  h += '</div>';
  if (!HAS_GAS) h += '<div class="card" style="margin-top:14px"><h3>Sao lưu tiến độ</h3><p class="small muted" style="margin:0 0 10px">Tiến độ nằm trong trình duyệt này. Xóa dữ liệu trình duyệt hoặc đổi máy sẽ mất, nên hãy tải file sao lưu về và khôi phục khi cần.</p><div class="row"><button class="btn sm" data-act="exportProg">Tải file sao lưu</button><button class="btn sm" data-act="importPick">Khôi phục từ file</button><input type="file" id="imp" accept=".json,application/json" data-act="importFile" style="display:none"></div></div>';
  h += '<p class="small muted" style="margin-top:18px">' + (S.resetArm ? '<button class="btn sm" data-act="reset" style="border-color:var(--bad);color:var(--bad)">Bấm lần nữa để xóa toàn bộ tiến độ</button>' : '<button class="btn sm" data-act="reset">Xóa tiến độ</button>') + '</p>';
  return h;
}

/* ================= Lý thuyết ================= */
var searchIdx = null;
function buildIdx() {
  if (searchIdx) return searchIdx;
  searchIdx = LESSONS.map(function (l) {
    var doc = new DOMParser().parseFromString(l.html, 'text/html');
    return { id: l.id, text: (doc.body.textContent || '').replace(/\s+/g, ' ') };
  });
  return searchIdx;
}
function lessonRows() {
  var q = S.q.trim().toLowerCase(), h = '', list = LESSONS.filter(function (l) { return S.fp === 'all' || l.part === +S.fp; });
  var idx = q.length >= 2 ? buildIdx() : null, shown = 0;
  list.forEach(function (l) {
    var snip = '';
    if (idx) {
      var t = idx[l.id - 1].text, i = t.toLowerCase().indexOf(q);
      var inTitle = l.title.toLowerCase().indexOf(q) >= 0;
      if (i < 0 && !inTitle) return;
      if (i >= 0) snip = (i > 50 ? '…' : '') + esc(t.slice(Math.max(0, i - 50), i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length, i + q.length + 80)) + '…';
    }
    shown++;
    h += '<div class="lesson" data-act="openLesson" data-v="' + l.id + '"><div class="chk ' + (S.state.lessonsDone[l.id] ? 'on' : '') + '">' + (S.state.lessonsDone[l.id] ? '✓' : '') + '</div><div class="sp"><div><span class="tag">Part ' + l.part + '</span><b>' + esc(l.title) + '</b></div>' + (snip ? '<div class="snip">' + snip + '</div>' : '') + '</div></div>';
  });
  return shown ? h : '<p class="muted">Không tìm thấy kết quả.</p>';
}
function vLessons() {
  var chips = [['all', 'Tất cả'], ['5', 'Part 5'], ['6', 'Part 6'], ['7', 'Part 7']].map(function (c) {
    return '<button class="chip ' + (S.fp === c[0] ? 'on' : '') + '" data-act="fp" data-v="' + c[0] + '">' + c[1] + '</button>';
  }).join('');
  return '<h1>Lý thuyết</h1><p class="sub">' + LESSONS.length + ' bài – bấm vào để đọc, đánh dấu khi đã học xong.</p>' +
    '<div class="field"><input type="search" id="q" placeholder="Tìm trong tất cả bài học (vd: liên từ, as well as, however…)" value="' + esc(S.q) + '"></div>' +
    '<div class="chips" style="margin-bottom:14px">' + chips + '</div><div id="results">' + lessonRows() + '</div>';
}
function pracCount(l) {
  var p = l.prac || {};
  return QS.filter(function (q) {
    if (p.type) return q.type === p.type;
    if (p.part) return q.part === p.part;
    if (p.genre) return q.genre === p.genre;
    return false;
  }).length;
}
function vLesson() {
  var l = LBY[S.lessonId], done = S.state.lessonsDone[l.id], n = pracCount(l);
  var prev = LBY[l.id - 1], next = LBY[l.id + 1];
  return '<div class="row" style="margin-bottom:12px"><button class="btn sm" data-act="nav" data-v="lessons">← Danh sách</button><span class="tag">Part ' + l.part + '</span><span class="sp"></span>' +
    '<button class="btn sm ' + (done ? '' : 'pri') + '" data-act="toggleDone" data-v="' + l.id + '">' + (done ? '✓ Đã học (bấm để bỏ)' : 'Đánh dấu đã học') + '</button>' +
    (n ? '<button class="btn sm" data-act="practiceLesson" data-v="' + l.id + '">Luyện ' + n + ' câu dạng này</button>' : '') + '</div>' +
    '<div class="prose" id="prose">' + l.html + '</div>' +
    '<div class="row" style="margin-top:14px">' + (prev ? '<button class="btn" data-act="openLesson" data-v="' + prev.id + '">← ' + esc(prev.title) + '</button>' : '') + '<span class="sp"></span>' +
    (next ? '<button class="btn" data-act="openLesson" data-v="' + next.id + '">' + esc(next.title) + ' →</button>' : '') + '</div>';
}
function afterLesson() {
  var root = document.getElementById('prose'), q = S.hl;
  if (!root || !q) return;
  var ql = q.toLowerCase(), first = null, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach(function (n) {
    var t = n.nodeValue, i = t.toLowerCase().indexOf(ql);
    if (i < 0) return;
    var frag = document.createDocumentFragment(), pos = 0;
    while (i >= 0) {
      frag.appendChild(document.createTextNode(t.slice(pos, i)));
      var m = document.createElement('mark'); m.textContent = t.slice(i, i + ql.length); frag.appendChild(m); if (!first) first = m;
      pos = i + ql.length; i = t.toLowerCase().indexOf(ql, pos);
    }
    frag.appendChild(document.createTextNode(t.slice(pos))); n.parentNode.replaceChild(frag, n);
  });
  if (first) first.scrollIntoView({ block: 'center' });
}

/* ================= Cấu hình luyện đề ================= */
var DOCS = {};
function docsOf(q) {
  if (q.part !== 7 || !q.pg) return 0;
  var c = DOCS[q.pg];
  if (c == null) {
    var t = PASS[q.pg] || '', n = 1 + (t.match(/^[—–-]{6,}$/mg) || []).length, im = ((BANK.imgs || {})[q.pg] || []).length;
    c = DOCS[q.pg] = Math.min(4, Math.max(n, im));
  }
  return c;
}
var DOC_LABEL = { 1: 'Đoạn đơn', 2: 'Đoạn đôi', 3: 'Đoạn ba', 4: 'Từ 4 đoạn' };
function poolFor(c) {
  return QS.filter(function (q) {
    if (c.part !== 'all' && q.part !== +c.part) return false;
    if (c.types.length && c.types.indexOf(q.type) < 0) return false;
    if (c.genres.length && c.genres.indexOf(q.genre) < 0) return false;
    if (c.docs.length && c.docs.indexOf(docsOf(q)) < 0) return false;
    if (c.subs.length && c.subs.indexOf(q.sub) < 0) return false;
    var st = S.state.qstats[q.id];
    if (c.pool === 'new' && st) return false;
    if (c.pool === 'wrong' && !(st && !st.lastOk)) return false;
    return true;
  });
}
function groupShuffle(list) {
  var groups = [], map = {};
  list.forEach(function (q) { if (q.pg) { if (!map[q.pg]) { map[q.pg] = []; groups.push(map[q.pg]); } map[q.pg].push(q); } else groups.push([q]); });
  return shuffle(groups).reduce(function (a, g) { return a.concat(g); }, []);
}
function vPractice() {
  var c = S.cfg, pool = poolFor(c);
  function chip(act, v, label, on) { return '<button class="chip ' + (on ? 'on' : '') + '" data-act="' + act + '" data-v="' + v + '">' + label + '</button>'; }
  var typeChips = TYPES.filter(function (t) { return c.part === 'all' || t.part === +c.part; }).map(function (t) {
    return chip('cfgType', t.key, 'P' + t.part + ' · ' + esc(t.label), c.types.indexOf(t.key) >= 0);
  }).join('');
  var subCount = {};
  QS.forEach(function (q) {
    if (!q.sub || q.sub === 'Nhiều đoạn văn') return;
    if (c.part !== 'all' && q.part !== +c.part) return;
    if (c.types.length && c.types.indexOf(q.type) < 0) return;
    subCount[q.sub] = (subCount[q.sub] || 0) + 1;
  });
  var subKeys = Object.keys(subCount).sort(function (a, b) { return subCount[b] - subCount[a]; });
  var subChips = subKeys.map(function (k) { return chip('cfgSub', esc(k), esc(k) + ' <span class="muted">' + subCount[k] + '</span>', c.subs.indexOf(k) >= 0); }).join('');
  var h = '<h1>Luyện đề</h1><p class="sub">Chọn phạm vi và chế độ làm bài.</p><div class="card">';
  h += '<div class="field"><label>Phần thi</label><div class="chips">' + [['all', 'Tất cả'], ['5', 'Part 5'], ['6', 'Part 6'], ['7', 'Part 7']].map(function (x) { return chip('cfgPart', x[0], x[1], c.part === x[0]); }).join('') + '</div></div>';
  h += '<div class="field"><label>Dạng câu hỏi <span class="muted small">(không chọn = tất cả)</span></label><div class="chips">' + typeChips + '</div>' +
    '</div>';
  var base = function (skip) {
    return QS.filter(function (q) {
      if (c.part !== 'all' && q.part !== +c.part) return false;
      if (c.types.length && c.types.indexOf(q.type) < 0) return false;
      if (skip !== 'g' && c.genres.length && c.genres.indexOf(q.genre) < 0) return false;
      if (skip !== 'd' && c.docs.length && c.docs.indexOf(docsOf(q)) < 0) return false;
      return true;
    });
  };
  if (c.part === 'all' || c.part === '6' || c.part === '7') {
    var gc = {};
    base('g').forEach(function (q) { if (q.part >= 6 && q.genre) gc[q.genre] = (gc[q.genre] || 0) + 1; });
    var gk = Object.keys(gc).sort(function (a, b) { return gc[b] - gc[a]; });
    c.genres.forEach(function (g) { if (gk.indexOf(g) < 0) gk.push(g); });
    if (gk.length) h += '<div class="field"><label>Hình thức văn bản <span class="muted small">(Part 6 · 7, không chọn = tất cả)</span></label><div class="chips">' +
      gk.map(function (k) { return chip('cfgGenre', esc(k), esc(k) + ' <span class="muted">' + (gc[k] || 0) + '</span>', c.genres.indexOf(k) >= 0); }).join('') + '</div></div>';
  }
  if (c.part === 'all' || c.part === '7') {
    var dc = {};
    base('d').forEach(function (q) { var n = docsOf(q); if (n) dc[n] = (dc[n] || 0) + 1; });
    var dk = Object.keys(dc).map(Number).sort();
    if (dk.length) h += '<div class="field"><label>Số đoạn văn <span class="muted small">(Part 7, không chọn = tất cả)</span></label><div class="chips">' +
      dk.map(function (k) { return chip('cfgDocs', k, DOC_LABEL[k] + ' <span class="muted">' + dc[k] + '</span>', c.docs.indexOf(k) >= 0); }).join('') + '</div></div>';
  }
  if (subKeys.length) h += '<div class="field"><label>Chủ đề ngữ pháp / từ loại <span class="muted small">(không chọn = tất cả)</span></label><div class="chips">' + subChips + '</div></div>';
  h += '<div class="field"><label>Nguồn câu hỏi</label><div class="chips">' + [['all', 'Tất cả'], ['new', 'Chưa làm'], ['wrong', 'Đang làm sai']].map(function (x) { return chip('cfgPool', x[0], x[1], c.pool === x[0]); }).join('') + '</div></div>';
  h += '<div class="field"><label>Số câu</label><div class="chips">' + [5, 10, 20, 50, 0].map(function (n) { return chip('cfgCount', n, n ? n + ' câu' : 'Tất cả', c.count === n); }).join('') + '</div></div>';
  h += '<div class="field"><label>Chế độ</label><div class="chips">' + chip('cfgMode', 'practice', 'Học – xem đáp án ngay', c.mode === 'practice') + chip('cfgMode', 'exam', 'Thi thử – tính giờ, nộp bài cuối', c.mode === 'exam') + '</div></div>';
  h += '<div class="field"><label><input type="checkbox" data-act="cfgShuffle" ' + (c.shuffle ? 'checked' : '') + '> Xáo trộn thứ tự câu</label></div>';
  h += '<div class="row"><button class="btn pri" data-act="start" ' + (pool.length ? '' : 'disabled') + '>Bắt đầu (' + (c.count ? Math.min(c.count, pool.length) : pool.length) + ' câu)</button><span class="muted small">Có ' + pool.length + ' câu phù hợp</span></div></div>';
  return h;
}

/* ================= Làm bài ================= */
function beginQuiz(ids, mode, label) {
  S.quiz = { ids: ids, mode: mode, label: label, i: 0, ans: {}, start: Date.now(), finished: false };
  S.view = 'quiz'; render();
}
function startFromCfg() {
  var c = S.cfg, pool = poolFor(c);
  if (!pool.length) { toast('Không có câu phù hợp'); return; }
  pool = c.shuffle ? groupShuffle(pool) : pool;
  if (c.count) pool = pool.slice(0, c.count);
  var parts = c.part === 'all' ? 'Tổng hợp' : 'Part ' + c.part;
  var tl = c.subs.length === 1 ? ' · ' + c.subs[0] : (c.types.length === 1 ? ' · ' + TYPEBY[c.types[0]].label : '');
  if (c.genres.length) tl += ' · ' + c.genres.join(', ');
  if (c.docs.length) tl += ' · ' + c.docs.map(function (n) { return DOC_LABEL[n]; }).join(', ');
  beginQuiz(pool.map(function (q) { return q.id; }), c.mode, parts + tl + (c.pool === 'wrong' ? ' (ôn câu sai)' : ''));
}
function typeAnswer(q, ans) { return ans && ans === q.ans; }
function vQuiz() {
  var Z = S.quiz, q = QBY[Z.ids[Z.i]], sel = Z.ans[q.id], exam = Z.mode === 'exam';
  var revealed = !exam && sel;
  var h = '<div class="row" style="margin-bottom:10px"><span class="tag">' + esc(Z.label) + '</span><span class="small muted">Câu ' + (Z.i + 1) + '/' + Z.ids.length + '</span><span class="sp"></span>' +
    (exam ? '<span class="tag warn">⏱ <span id="timer">' + fmt((Date.now() - Z.start) / 1000) + '</span></span>' : '') +
    '<button class="btn sm" data-act="quitQuiz">Thoát</button></div>';
  h += '<div class="bar" style="margin-bottom:14px"><i style="width:' + pct(Z.i + 1, Z.ids.length) + '%"></i></div>';
  h += '<div class="card"><div class="small muted" style="margin-bottom:8px"><span class="tag">Part ' + q.part + ' · ' + esc(TYPEBY[q.type].label) + '</span>' + (q.sub ? '<span class="tag">' + esc(q.sub) + '</span>' : '') + (q.genre ? '<span class="tag">' + esc(q.genre) + '</span>' : '') + esc(q.src) + '</div>';
  h += passageHTML(q);
  var stem = esc(q.stem).replace(/(_{4,}|-{4,})/g, '<span class="blank">______</span>');
  h += '<p class="qstem">' + stem + '</p>';
  ['A', 'B', 'C', 'D'].forEach(function (L, i) {
    var cls = '';
    if (revealed) cls = L === q.ans ? 'right' : (L === sel ? 'wrong' : '');
    else if (sel === L) cls = 'sel';
    h += '<button class="opt ' + cls + '" data-act="pick" data-v="' + L + '" ' + (revealed ? 'disabled' : '') + '><span class="l">' + L + '</span><span>' + esc(q.opts[i]) + '</span></button>';
  });
  if (revealed) {
    var ok = sel === q.ans;
    h += '<div class="fb ' + (ok ? 'ok' : 'bad') + '"><b>' + (ok ? '✓ Chính xác!' : '✗ Chưa đúng. Đáp án đúng: ' + q.ans) + '</b><br>' + esc(q.exp) + (q.ver === 'claude' ? '<div class="small" style="margin-top:6px"><span class="tag warn">Lưu ý</span> File gốc không nêu rõ đáp án này; đáp án do Claude suy luận.</div>' : '') + '</div>';
  }
  h += '</div>';
  var last = Z.i === Z.ids.length - 1;
  h += '<div class="sticky-act row">' + '<button class="btn" data-act="prev" ' + (Z.i === 0 ? 'disabled' : '') + '>← Trước</button><span class="sp"></span>';
  if (exam) {
    h += (last ? '' : '<button class="btn" data-act="next">Sau →</button>') + '<button class="btn pri" data-act="submit">Nộp bài (' + Object.keys(Z.ans).length + '/' + Z.ids.length + ')</button>';
  } else {
    h += last ? '<button class="btn pri" data-act="submit" ' + (sel ? '' : 'disabled') + '>Xem kết quả</button>' : '<button class="btn pri" data-act="next" ' + (sel ? '' : 'disabled') + '>Câu tiếp →</button>';
  }
  h += '</div>';
  h += '<div class="pal">' + Z.ids.map(function (id, i) {
    var a = Z.ans[id], cls = i === Z.i ? 'cur ' : '';
    if (a) cls += exam ? 'done' : (a === QBY[id].ans ? 'ok' : 'bad');
    return '<button class="' + cls + '" data-act="goto" data-v="' + i + '">' + (i + 1) + '</button>';
  }).join('') + '</div>';
  return h;
}
function textBody(q) {
  var lines = PASS[q.pg].split('\n'), out = [], i = 0, atStart = true;
  function inline(l) {
    var t = esc(l).replace(/\[email\]/g, '<span class="muted">(email)</span>');
    t = t.replace(/____\((\w+)\)/g, function (m, n) { return String(n) === String(q.blank) ? '<span class="blank">(' + n + ') ______</span>' : '<span class="blank-o">____(' + n + ')</span>'; });
    return t.replace(/\[(\d)\]/g, '<span class="pos">[$1]</span>');
  }
  while (i < lines.length) {
    var l = lines[i];
    if (/^[—–-]{6,}$/.test(l)) { out.push('<hr>'); atStart = true; i++; continue; }
    if (!l.trim()) { i++; continue; }
    var tag = /^\[([^\]\d][^\]]*)\]$/.exec(l);
    if (tag && atStart) { out.push('<div class="ptag">' + esc(tag[1]) + '</div>'); atStart = false; i++; continue; }
    atStart = false;
    var n = l.split(' | ').length;
    if (n >= 3 && i + 1 < lines.length && lines[i + 1].split(' | ').length === n) {
      var rows = [];
      while (i < lines.length && lines[i].split(' | ').length === n) { rows.push(lines[i].split(' | ')); i++; }
      out.push('<div class="ptab-wrap"><table class="ptab">' + rows.map(function (r, ri) {
        return '<tr>' + r.map(function (c) { return (ri ? '<td>' : '<th>') + inline(c) + (ri ? '</td>' : '</th>'); }).join('') + '</tr>';
      }).join('') + '</table></div>');
      continue;
    }
    out.push('<p>' + inline(l) + '</p>'); i++;
  }
  return out.join('');
}
function passageHTML(q) {
  if (!q.pg) return '';
  var body = textBody(q);
  var imgs = (BANK.imgs || {})[q.pg];
  if (imgs && imgs.length && IMG_BASE !== false) {
    return '<div class="passage pimg">' + imgs.map(function (f) {
      return '<img loading="lazy" alt="Đoạn văn gốc" src="' + esc(IMG_BASE + f) + '" onerror="var d=this.closest(\'.pimg\').querySelector(\'details\');d.open=true;this.style.display=\'none\'">';
    }).join('') + '<details><summary>Xem bản chữ</summary>' + body + '</details></div>';
  }
  return '<div class="passage">' + body + '</div>';
}
function finishQuiz() {
  var Z = S.quiz; Z.finished = true;
  var exam = Z.mode === 'exam', sec = (Date.now() - Z.start) / 1000, answers = [], correct = 0, byType = {};
  Z.ids.forEach(function (id) {
    var q = QBY[id], a = Z.ans[id] || '';
    if (!exam && !a) return;
    var ok = typeAnswer(q, a);
    if (ok) correct++;
    answers.push({ q: id, s: a, ok: ok });
    var b = byType[q.type] || (byType[q.type] = { n: 0, c: 0 }); b.n++; if (ok) b.c++;
  });
  S.result = { label: Z.label, mode: Z.mode, total: answers.length, correct: correct, sec: sec, answers: answers, byType: byType, saved: null };
  S.view = 'result'; render();
  if (!answers.length) return;
  call('submitAttempt', { mode: Z.mode, label: Z.label, durationSec: sec, answers: answers }).then(function (st) {
    S.state = st; S.offline = false; S.result.saved = true; if (S.view === 'result') render(true);
  }).catch(function (e) {
    S.result.saved = false; S.offline = true; toast('Không lưu được tiến độ: ' + e.message); if (S.view === 'result') render(true);
  });
}
function vResult() {
  var R = S.result, p = pct(R.correct, R.total);
  var h = '<h1>Kết quả</h1><p class="sub">' + esc(R.label) + ' · ' + (R.mode === 'exam' ? 'Thi thử' : 'Học') + ' · ' + fmt(R.sec) + '</p>';
  h += '<div class="card row" style="gap:24px"><div><div class="score" style="color:' + (p >= 70 ? 'var(--ok)' : p < 50 ? 'var(--bad)' : 'var(--warn)') + '">' + p + '%</div><div class="muted">' + R.correct + '/' + R.total + ' câu đúng</div></div><div class="sp"></div>' +
    '<div class="small muted">' + (R.saved === true ? '✓ Đã lưu tiến độ' : R.saved === false ? '⚠ Chưa lưu được tiến độ' : 'Đang lưu tiến độ…') + '</div></div>';
  var bt = Object.keys(R.byType);
  if (bt.length > 1) {
    h += '<div class="card" style="margin-top:14px"><h2>Theo dạng câu hỏi</h2>' + bt.map(function (k) {
      var b = R.byType[k]; return '<div class="hrow"><span class="tag">Part ' + TYPEBY[k].part + '</span><span class="sp">' + esc(TYPEBY[k].label) + '</span><span class="small">' + b.c + '/' + b.n + '</span><b>' + pct(b.c, b.n) + '%</b></div>';
    }).join('') + '</div>';
  }
  var wrongIds = R.answers.filter(function (a) { return !a.ok; }).map(function (a) { return a.q; });
  h += '<div class="row" style="margin:14px 0">' + (wrongIds.length ? '<button class="btn pri" data-act="redoWrong">Làm lại ' + wrongIds.length + ' câu sai</button>' : '') + '<button class="btn" data-act="nav" data-v="practice">Luyện đề khác</button><button class="btn" data-act="nav" data-v="home">Về tổng quan</button></div>';
  h += '<div class="card"><h2>Xem lại từng câu</h2>' + R.answers.map(function (a, i) {
    var q = QBY[a.q];
    return '<details style="border-bottom:1px solid var(--line);padding:8px 0"><summary style="cursor:pointer"><span class="tag ' + (a.ok ? 'ok' : 'bad') + '">' + (a.ok ? 'Đúng' : (a.s ? 'Sai' : 'Bỏ trống')) + '</span> ' + (i + 1) + '. ' + esc(q.stem.split('\n')[0].slice(0, 90)) + '</summary><div style="padding:10px 0">' + passageHTML(q) +
      '<p class="qstem" style="font-size:16px">' + esc(q.stem) + '</p>' + ['A', 'B', 'C', 'D'].map(function (L, k) {
        var cls = L === q.ans ? 'right' : (L === a.s ? 'wrong' : '');
        return '<div class="opt ' + cls + '" style="margin-bottom:6px;padding:7px 12px"><span class="l">' + L + '</span><span>' + esc(q.opts[k]) + '</span></div>';
      }).join('') + '<div class="fb ' + (a.ok ? 'ok' : 'bad') + '"><b>Đáp án: ' + q.ans + (a.s ? ' · Bạn chọn: ' + a.s : ' · Bạn chưa chọn') + '</b><br>' + esc(q.exp) + (q.ver === 'claude' ? '<div class="small" style="margin-top:6px"><span class="tag warn">Lưu ý</span> Đáp án do Claude suy luận.</div>' : '') + '</div></div></details>';
  }).join('') + '</div>';
  return h;
}

/* ================= Câu sai ================= */
function wrongIds() { return QS.filter(function (q) { var s = S.state.qstats[q.id]; return s && !s.lastOk; }).map(function (q) { return q.id; }); }
function vWrong() {
  var ids = wrongIds();
  var h = '<h1>Sổ câu sai</h1><p class="sub">Những câu bạn làm sai ở lần gần nhất. Làm đúng thì câu sẽ tự rời khỏi danh sách.</p>';
  if (!ids.length) return h + '<div class="card"><p>Chưa có câu sai nào. ' + (Object.keys(S.state.qstats).length ? 'Tuyệt vời! 🎉' : 'Hãy làm vài câu trước nhé.') + '</p><button class="btn pri" data-act="nav" data-v="practice">Luyện đề</button></div>';
  h += '<div class="row" style="margin-bottom:12px"><button class="btn pri" data-act="startWrong">Luyện lại ' + ids.length + ' câu</button></div><div class="card">';
  ids.forEach(function (id) {
    var q = QBY[id], s = S.state.qstats[id];
    h += '<div class="hrow"><span class="tag">P' + q.part + '</span><span class="sp">' + esc(q.stem.split('\n')[0].slice(0, 100)) + '<div class="small muted">' + esc(TYPEBY[q.type].label) + ' · làm ' + s.n + ' lần, đúng ' + s.c + '</div></span><span class="tag bad">Bạn chọn ' + esc(s.last || '–') + '</span></div>';
  });
  return h + '</div>';
}

/* ================= Sự kiện ================= */
var ACT = {
  nav: function (el) { S.resetArm = false; go(el.dataset.v); },
  reload: function () { loadState(); },
  quickPart: function (el) {
    var pool = shuffle(QS.filter(function (q) { return q.part === +el.dataset.v; }));
    beginQuiz(groupShuffle(pool).slice(0, 10).map(function (q) { return q.id; }), 'practice', 'Part ' + el.dataset.v + ' · nhanh');
  },
  practiceType: function (el) { S.cfg = Object.assign({}, S.cfg, { part: String(TYPEBY[el.dataset.v].part), types: [el.dataset.v], subs: [], genres: [], docs: [], pool: 'all' }); go('practice'); },
  openLesson: function (el) { S.lessonId = +el.dataset.v; S.hl = S.q.trim().length >= 2 ? S.q.trim() : ''; go('lesson'); },
  toggleDone: function (el) {
    var id = +el.dataset.v, nv = !S.state.lessonsDone[id];
    if (nv) S.state.lessonsDone[id] = true; else delete S.state.lessonsDone[id];
    render(true);
    call('setLessonDone', id, nv).then(function () { S.offline = false; }).catch(function (e) { S.offline = true; toast('Không lưu được: ' + e.message); });
  },
  fp: function (el) { S.fp = el.dataset.v; render(true); },
  practiceLesson: function (el) {
    var l = LBY[+el.dataset.v], p = l.prac || {};
    S.cfg = Object.assign({}, S.cfg, { part: p.type ? String(TYPEBY[p.type].part) : p.part ? String(p.part) : '7', types: p.type ? [p.type] : [], subs: [], genres: p.genre ? [p.genre] : [], docs: [], pool: 'all' });
    go('practice');
  },
  cfgPart: function (el) { S.cfg.part = el.dataset.v; S.cfg.types = []; S.cfg.subs = []; S.cfg.genres = []; S.cfg.docs = []; render(true); },
  cfgType: function (el) { var k = el.dataset.v, a = S.cfg.types, i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.push(k); S.cfg.subs = []; render(true); },
  cfgSub: function (el) { var k = el.dataset.v, a = S.cfg.subs, i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.push(k); render(true); },
  cfgPool: function (el) { S.cfg.pool = el.dataset.v; render(true); },
  cfgCount: function (el) { S.cfg.count = +el.dataset.v; render(true); },
  cfgMode: function (el) { S.cfg.mode = el.dataset.v; render(true); },
  cfgShuffle: function (el) { S.cfg.shuffle = el.checked; },
  cfgGenre: function (el) { var k = el.dataset.v, a = S.cfg.genres, i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.push(k); render(true); },
  cfgDocs: function (el) { var k = +el.dataset.v, a = S.cfg.docs, i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.push(k); render(true); },
  start: startFromCfg,
  startWrong: function () { beginQuiz(shuffle(wrongIds()), 'practice', 'Ôn câu sai'); },
  redoWrong: function () { beginQuiz(S.result.answers.filter(function (a) { return !a.ok; }).map(function (a) { return a.q; }), 'practice', 'Làm lại câu sai'); },
  pick: function (el) {
    var Z = S.quiz, q = QBY[Z.ids[Z.i]];
    if (Z.mode === 'practice' && Z.ans[q.id]) return;
    Z.ans[q.id] = el.dataset.v; render(true);
  },
  next: function () { if (S.quiz.i < S.quiz.ids.length - 1) { S.quiz.i++; render(); } },
  prev: function () { if (S.quiz.i > 0) { S.quiz.i--; render(); } },
  goto: function (el) { S.quiz.i = +el.dataset.v; render(); },
  submit: function () {
    var Z = S.quiz;
    if (Z.mode === 'exam') {
      var un = Z.ids.length - Object.keys(Z.ans).length;
      if (un > 0 && !Z.warned) { Z.warned = true; toast('Còn ' + un + ' câu chưa làm – bấm Nộp bài lần nữa để xác nhận'); return; }
    }
    finishQuiz();
  },
  quitQuiz: function () {
    var Z = S.quiz;
    if (Object.keys(Z.ans).length && !Z.quitWarn) { Z.quitWarn = true; toast('Bấm Thoát lần nữa để bỏ bài (chưa lưu)'); return; }
    go('practice');
  },
  exportProg: function () {
    var blob = new Blob([lsGet(MOCK_KEY) || JSON.stringify({ lessons: {}, answers: [], attempts: [] })], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'toeic-tien-do-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Đã tải file sao lưu');
  },
  importPick: function () { var i = document.getElementById('imp'); if (i) i.click(); },
  importFile: function (el) {
    var f = el.files && el.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var d = JSON.parse(r.result);
        if (!d || typeof d.lessons !== 'object' || !Array.isArray(d.answers) || !Array.isArray(d.attempts)) throw new Error('File không đúng định dạng');
        d.answers = d.answers.filter(function (a) { return a && QBY[a.q]; });
        lsSet(MOCK_KEY, JSON.stringify(d));
        loadState(); toast('Đã khôi phục ' + d.attempts.length + ' lượt làm bài');
      } catch (e) { toast('Không khôi phục được: ' + e.message); }
    };
    r.readAsText(f);
  },
  reset: function () {
    if (!S.resetArm) { S.resetArm = true; render(true); return; }
    S.resetArm = false;
    call('resetProgress').then(function (st) { S.state = st; toast('Đã xóa tiến độ'); render(true); }).catch(function (e) { toast('Lỗi: ' + e.message); });
  }
};
document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.tagName === 'INPUT') return;
  if (ACT[el.dataset.act]) ACT[el.dataset.act](el);
});
document.addEventListener('change', function (e) {
  var el = e.target;
  if (el.tagName === 'INPUT' && el.dataset.act && ACT[el.dataset.act]) ACT[el.dataset.act](el);
});
document.addEventListener('input', function (e) {
  if (e.target.id === 'q') { S.q = e.target.value; document.getElementById('results').innerHTML = lessonRows(); }
});
document.addEventListener('keydown', function (e) {
  if (S.view !== 'quiz' || e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey) return;
  var k = e.key.toLowerCase(), map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', a: 'A', b: 'B', c: 'C', d: 'D' };
  if (map[k]) ACT.pick({ dataset: { v: map[k] } });
  else if ((k === 'enter' && e.target.tagName !== 'BUTTON') || k === 'arrowright') {
    var b = document.querySelector('.sticky-act [data-act="next"]:not([disabled])') || (S.quiz.mode === 'practice' ? document.querySelector('.sticky-act [data-act="submit"]:not([disabled])') : null);
    if (b) b.click();
  }
  else if (k === 'arrowleft') ACT.prev();
});

/* ================= Khởi động ================= */
function loadState() {
  call('getState').then(function (st) { S.state = st; S.offline = false; S.loaded = true; render(true); })
    .catch(function (e) { S.offline = true; S.loaded = true; toast('Không tải được tiến độ: ' + e.message); render(true); });
}
$app.innerHTML = '<main><p class="muted">Đang tải tiến độ…</p></main>';
loadState();
})();
