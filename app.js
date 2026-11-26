(function () {
  "use strict";

  var CFG = window.HW_CONFIG || {};
  var tg = window.Telegram && window.Telegram.WebApp;
  var params = new URLSearchParams(location.search);
  var BOT = params.get("bot") === "q2" ? "q2" : "q1";
  var BR = CFG.BRANCHES[BOT];
  var DEMO = !CFG.API_URL || params.get("demo") === "1";

  var view = document.getElementById("view");
  var tabs = document.getElementById("tabs");
  var state = { tab: "hisob", me: null, catalog: null, brand: "Hammasi", q: "" };

  // ---------- Telegram ----------
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (tg.setHeaderColor) tg.setHeaderColor("#01825F");
      if (tg.setBackgroundColor) tg.setBackgroundColor("#E7F2F3");
    } catch (e) {}
  }
  document.getElementById("branch").textContent = BR.name;
  if (DEMO) document.getElementById("demoNote").hidden = false;

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(v) {
    var n = Number(v) || 0;
    var s = Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return (n < 0 ? "−$" : "$") + s;
  }
  function debtText(balance) {
    // Bito'da manfiy balans = mijozning qarzi. Qarz har doim minus bilan.
    return money(balance < 0 ? balance : 0);
  }
  function tel(p) { return "tel:" + p.replace(/\s/g, ""); }
  function openLink(url) {
    if (tg && tg.openLink) tg.openLink(url); else window.open(url, "_blank");
  }
  var ICON = {
    phone: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
    pin: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    back: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    dl: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>'
  };

  // ---------- API ----------
  function api(action, extra) {
    if (DEMO) return Promise.resolve(demo(action, extra));
    var body = new URLSearchParams(Object.assign({ action: action, bot: BOT, initData: (tg && tg.initData) || "" }, extra || {}));
    return fetch(CFG.API_URL, { method: "POST", body: body }).then(function (r) {
      if (r.status === 401) { var e = new Error("auth"); e.auth = true; throw e; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  // ---------- views ----------
  function setTab(t) {
    state.tab = t;
    Array.prototype.forEach.call(tabs.querySelectorAll(".tab"), function (b) {
      if (b.getAttribute("data-tab") === t) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    if (tg && tg.BackButton) tg.BackButton.hide();
    view.className = "view";
    tabs.hidden = false;
    window.scrollTo(0, 0);
    if (t === "hisob") renderHisob();
    else if (t === "katalog") renderKatalog();
    else renderAloqa();
  }
  tabs.addEventListener("click", function (e) {
    var b = e.target.closest(".tab");
    if (b) setTab(b.getAttribute("data-tab"));
  });

  function loading() { view.innerHTML = '<div class="loading">Ma\'lumotlar yuklanmoqda…</div>'; }
  function error(msg, e) {
    if (e && e.auth) msg = "Mini ilovani Telegram'dagi Halowatt botidan qayta oching.";
    view.innerHTML = '<div class="err">' + esc(msg || "Ma'lumotni olib bo'lmadi. Birozdan keyin qayta oching.") +
      '</div><button type="button" class="btn primary" id="retry">Qayta urinish</button>';
    document.getElementById("retry").onclick = function () { state.me = null; state.catalog = null; setTab(state.tab); };
  }

  function getMe() {
    if (state.me) return Promise.resolve(state.me);
    return api("init").then(function (d) { state.me = d; if (d && d.catalog) state.catalog = d.catalog; return d; });
  }

  function renderNotRegistered() {
    tabs.hidden = true;
    view.className = "view center";
    view.innerHTML =
      '<img src="assets/mark-green.png" alt="" aria-hidden="true" style="width:96px;height:auto">' +
      '<h1>Avval ro\'yxatdan o\'ting</h1>' +
      '<p class="muted" style="margin:0;font-size:15px;line-height:1.5">Hisobingiz va katalog faqat Halowatt mijozlariga ochiq. Botda telefon raqamingizni yuboring, shundan keyin hammasi shu yerda ko\'rinadi.</p>' +
      '<ol class="card steps"><li>Botga qayting va "Start" tugmasini bosing</li><li>Telefon raqamingizni yuboring</li><li>Shu oynani qayta oching</li></ol>' +
      '<button type="button" class="btn primary" id="toBot">Botga qaytish</button>' +
      '<p class="muted" style="margin:0">Savol bo\'lsa: <a href="' + tel(BR.phones[0]) + '" style="font-weight:700;color:#1F2D2D">' + esc(BR.phones[0]) + '</a></p>';
    document.getElementById("toBot").onclick = function () { if (tg) tg.close(); };
  }

  function renderNotAllowed() {
    tabs.hidden = true;
    view.className = "view center";
    view.innerHTML =
      '<img src="assets/mark-green.png" alt="" aria-hidden="true" style="width:96px;height:auto">' +
      '<h1>Ustalar va do\'konlar uchun</h1>' +
      '<p class="muted" style="margin:0;font-size:15px;line-height:1.5">Bu bo\'lim Halowatt bilan ishlaydigan ustalar va do\'konlar uchun. Hamkor bo\'lishni xohlasangiz, biz bilan bog\'laning.</p>' +
      BR.phones.map(function (p) { return '<a class="btn primary" href="' + tel(p) + '">' + ICON.phone + esc(p) + '</a>'; }).join("");
  }

  function renderHisob() {
    loading();
    getMe().then(function (d) {
      if (!d || d.registered === false) return renderNotRegistered();
      if (d.allowed === false) return renderNotAllowed();
      var c = d.customer || {};
      var rows = (d.receipts || []).map(function (r) {
        return '<button type="button" class="row" data-id="' + esc(r.id) + '"><span class="l"><span class="t">Chek ' + esc(r.uuid) +
          '</span><span class="s">' + esc(r.date) + ' · ' + esc(r.items) + ' dona' + (r.refund ? ' · qaytarish' : '') + '</span></span><span class="v">' + money(r.total) + '</span></button>';
      }).join("");
      view.innerHTML =
        '<div class="hello"><span>Assalomu alaykum,</span><h1>' + esc(c.name) + '</h1></div>' +
        '<section class="dark"><div><div class="lbl">Joriy qarzingiz</div><div class="big">' + debtText(d.balance) + '</div></div>' +
        (d.month ? '<div class="split"><div><small>Shu oy xaridlar</small><b>' + money(d.month.purchases) + '</b></div>' +
        '<div><small>Shu oy to\'lovlar</small><b class="pos">' + money(d.month.payments) + '</b></div></div>' : '') + '</section>' +
        '<section style="display:flex;flex-direction:column;gap:10px"><div class="head-row"><h2>Oxirgi cheklar</h2></div>' +
        '<div class="card list">' + (rows || '<div class="empty">Hozircha chek yo\'q</div>') + '</div></section>' +
        (d.excelUrl ? '<a class="btn primary" id="xls" href="#">' + ICON.dl + 'Excel hisobotni yuklab olish</a>' : "");
      Array.prototype.forEach.call(view.querySelectorAll(".row"), function (b) {
        b.onclick = function () { renderChek(b.getAttribute("data-id")); };
      });
      var x = document.getElementById("xls");
      if (x) x.onclick = function (e) { e.preventDefault(); openLink(d.excelUrl); };
    }).catch(function (e) { error(null, e); });
  }

  function renderChek(id) {
    loading();
    if (tg && tg.BackButton) {
      tg.BackButton.show();
      tg.BackButton.offClick(backHandler);
      tg.BackButton.onClick(backHandler);
    }
    api("receipt", { id: id }).then(function (d) {
      var r = d && d.receipt;
      if (!r) return error("Chek topilmadi.");
      var items = (r.items || []).map(function (i) {
        return '<div class="item"><div><div class="n">' + esc(i.name) + '</div><div class="q">' + esc(i.qty) + ' ' + esc(i.unit || "dona") + ' × ' + money(i.price) +
          '</div></div><div class="p">' + money(i.total) + '</div></div>';
      }).join("");
      view.innerHTML =
        '<button type="button" class="back" id="back">' + ICON.back + 'Hisobim</button>' +
        '<div class="head-row" style="align-items:flex-end"><div><h1>Chek ' + esc(r.uuid) + '</h1><div class="muted">' + esc(r.date) + ' · ' + esc(r.branch) + '</div></div>' +
        '<span class="pill">' + esc(r.state || "Bajarildi") + '</span></div>' +
        '<section class="card items">' + items + '</section>' +
        '<section class="card sum"><div class="line"><span>Jami</span><b>' + money(r.total) + '</b></div>' +
        (r.discount ? '<div class="line"><span>Chegirma</span><b style="color:#01825F">' + money(-Math.abs(r.discount)) + '</b></div>' : "") +
        '<div class="total"><span style="font-size:15px;font-weight:800">To\'lashingiz kerak</span><b>' + money(r.toPay) + '</b></div></section>' +
        '<section class="dark" style="padding:16px;gap:10px"><div class="line"><span>To\'landi</span><b>' + money(r.paid) + '</b></div>' +
        '<div class="line"><span>Qarzga yozildi</span><b>' + money(-Math.abs(r.debtAdded || 0)) + '</b></div>' +
        (r.balanceAfter != null ? '<div class="line sep"><span>Chekdan keyingi qarzingiz</span><b>' + debtText(r.balanceAfter) + '</b></div>' : '') + '</section>';
      document.getElementById("back").onclick = backHandler;
    }).catch(function (e) { error(null, e); });
  }
  function backHandler() { setTab("hisob"); }

  function words(s) { return String(s || "").toLowerCase().split(/\s+/).filter(Boolean); }

  function renderKatalog() {
    if (!state.catalog) {
      loading();
      return getMe().then(function (me) {
        if (!me || me.registered === false) return renderNotRegistered();
        if (me.allowed === false) return renderNotAllowed();
        if (!state.catalog) state.catalog = { items: [], top: {} };
        renderKatalog();
      }).catch(function (e) { error(null, e); });
    }
    var d = state.catalog;
    var brands = ["Hammasi"].concat(CFG.BRANDS);
    view.innerHTML =
      '<div class="head-row"><h1>Katalog</h1><span class="muted" style="font-weight:600">' + esc(updatedText(d.updated)) + '</span></div>' +
      '<div class="field"><label for="q">Qidiruv</label><input id="q" type="search" placeholder="Model yoki nom, masalan 1043" value="' + esc(state.q) + '" autocomplete="off"></div>' +
      '<div class="chips" id="chips">' + brands.map(function (b) {
        return '<button type="button" class="chip" data-b="' + esc(b) + '" aria-pressed="' + (b === state.brand) + '">' + esc(b) + '</button>';
      }).join("") + '</div>' +
      '<div id="results" style="display:flex;flex-direction:column;gap:10px"></div>';
    document.getElementById("chips").onclick = function (e) {
      var b = e.target.closest(".chip");
      if (!b) return;
      state.brand = b.getAttribute("data-b");
      Array.prototype.forEach.call(this.querySelectorAll(".chip"), function (x) {
        x.setAttribute("aria-pressed", String(x.getAttribute("data-b") === state.brand));
      });
      drawResults();
    };
    document.getElementById("q").oninput = function () { state.q = this.value; drawResults(); };
    drawResults();
  }

  function updatedText(iso) {
    if (!iso || iso === "namuna") return "Omborda mavjudlari";
    var d = new Date(iso);
    if (isNaN(d)) return "Omborda mavjudlari";
    var t = new Date(d.getTime() + 5 * 3600e3);
    var hh = String(t.getUTCHours()).padStart(2, "0"), mm = String(t.getUTCMinutes()).padStart(2, "0");
    return "Yangilandi: " + hh + ":" + mm;
  }
  function thumb(img) {
    return img ? '<div class="thumb"><img src="' + esc(img) + '" alt="" loading="lazy"></div>' : '';
  }

  function drawResults() {
    var d = state.catalog || {};
    var out = document.getElementById("results");
    var q = words(state.q);
    var inBrand = function (p) { return state.brand === "Hammasi" || p.brand === state.brand; };
    var match = function (p) {
      var hay = (p.brand + " " + p.name).toLowerCase();
      return q.every(function (w) { return hay.indexOf(w) !== -1; });
    };
    var items = (d.items || []).filter(function (p) { return inBrand(p) && match(p); });
    var html = "";
    if (!q.length) {
      var tops = (state.brand === "Hammasi" ? (d.top && d.top.all) : (d.top && d.top[state.brand])) || [];
      if (tops.length) {
        html += '<section style="display:flex;flex-direction:column;gap:8px"><div class="head-row"><h2>Eng ko\'p so\'raladigan</h2><span class="muted" style="font-size:12px;font-weight:600">' +
          esc(state.brand === "Hammasi" ? "Barcha brendlar" : state.brand) + '</span></div><div class="tops">' +
          tops.slice(0, 5).map(function (t, i) {
            return '<article class="top-card">' + thumb(t.image) + '<span class="rank">#' + (i + 1) + ' · ' + esc(t.brand) + '</span><span class="nm">' + esc(t.name) + '</span><span class="pr">' + money(t.price) + '</span></article>';
          }).join("") + '</div></section>';
      }
      html += '<h2 style="margin-top:4px">Barcha mahsulotlar</h2>';
    }
    if (!items.length) {
      var m = (state.me && state.me.manager) || null;
      html += '<div class="card" style="padding:20px;display:flex;flex-direction:column;gap:12px;text-align:center">' +
        '<h2>Hozircha mavjud emas</h2><p class="muted" style="margin:0">Kerakli mahsulotni menejeringizdan so\'rang, buyurtma qilib beramiz.</p>' +
        (m && m.phone ? '<a class="btn primary" href="' + tel(m.phone) + '">' + ICON.phone + esc(m.name) + 'ga qo\'ng\'iroq</a>'
                      : '<a class="btn primary" href="' + tel(BR.phones[0]) + '">' + ICON.phone + esc(BR.phones[0]) + '</a>') +
        '</div>';
    } else {
      html += items.slice(0, 200).map(function (p) {
        return '<article class="prod">' + thumb(p.image) + '<div class="mid"><span class="br">' + esc(p.brand) + '</span><span class="nm">' + esc(p.name) +
          '</span>' + (p.category ? '<span class="ct">' + esc(p.category) + '</span>' : "") + '</div><div class="rt"><span class="pr">' + money(p.price) +
          '</span><span class="ok">Mavjud</span></div></article>';
      }).join("");
      if (items.length > 200) html += '<div class="empty">Yana ' + (items.length - 200) + ' ta — qidiruvni aniqlashtiring</div>';
    }
    out.innerHTML = html;
  }

  function renderAloqa() {
    var me = state.me || {};
    var m = me.manager;
    var branches = ["q1", "q2"].map(function (k) {
      var b = CFG.BRANCHES[k];
      return '<article class="card branch-card"><div class="hd"><h2>' + esc(b.title) + '</h2><span class="muted">' + esc(b.address) + '</span></div>' +
        b.phones.map(function (p) { return '<a class="btn primary" href="' + tel(p) + '">' + ICON.phone + esc(p) + '</a>'; }).join("") +
        '<button type="button" class="btn outline" data-map="' + esc(b.map) + '">' + ICON.pin + 'Xaritada ochish</button></article>';
    }).join("");
    view.className = "view";
    view.innerHTML = '<h1>Aloqa</h1>' +
      (m && m.phone ? '<section class="mgr"><div><small>Sizning menejeringiz</small><b>' + esc(m.name) + '</b></div><a class="btn light" href="' + tel(m.phone) + '">' + ICON.phone + 'Qo\'ng\'iroq</a></section>' : "") +
      branches +
      '<button type="button" class="btn outline" id="site" style="border:none;background:transparent">www.halowatt.uz</button>';
    Array.prototype.forEach.call(view.querySelectorAll("[data-map]"), function (b) {
      b.onclick = function () { openLink(b.getAttribute("data-map")); };
    });
    document.getElementById("site").onclick = function () { openLink(CFG.SITE); };
  }

  // ---------- demo data ----------
  function demo(action, extra) {
    if (action === "init") {
      var me = demo("me");
      me.catalog = demo("catalog");
      return me;
    }
    if (action === "me") {
      return {
        registered: true,
        customer: { name: "Namuna mijoz" },
        manager: { name: "Nurulloh", phone: "+998 77 500 00 29" },
        balance: -987.12,
        month: { purchases: 1240.5, payments: 600 },
        receipts: [
          { id: "d1", uuid: "A15147", date: "26.11.2026", items: 1, total: 7.93 },
          { id: "d2", uuid: "A15139", date: "26.11.2026", items: 4, total: 165.29 },
          { id: "d3", uuid: "A15102", date: "23.11.2026", items: 2, total: 75.54 }
        ]
      };
    }
    if (action === "receipt") {
      return { receipt: {
        uuid: "A15147", date: "26.11.2026, 14:33", branch: BR.name, state: "Bajarildi",
        items: [{ name: "UPS WI-FI QX-2324A", qty: 1, price: 9.33, total: 9.33 }],
        total: 9.33, discount: 1.4, toPay: 7.93, paid: 0, debtAdded: 7.93, balanceAfter: -987.12
      } };
    }
    if (action === "catalog") {
      var items = [
        { brand: "Hikvision", name: "DS-2CD1043G2-I 2.8mm", category: "IP kameralar", price: 27.5 },
        { brand: "Hikvision", name: "DS-2CD1043G2-LIU 2.8mm", category: "IP kameralar", price: 31 },
        { brand: "Hikvision", name: "DS-2CD1043G3-I 2.8mm", category: "IP kameralar", price: 29 },
        { brand: "HiLook", name: "IP kamera 4 MP [model]", category: "IP kameralar", price: 38.7 },
        { brand: "Ezviz", name: "Wi-Fi kamera [model]", category: "Uy kameralari", price: 31 },
        { brand: "Mercusys", name: "Wi-Fi router [model]", category: "Tarmoq", price: 18.9 },
        { brand: "Tapo", name: "Wi-Fi kamera [model]", category: "Uy kameralari", price: 24.5 }
      ];
      var top = { all: items.slice(0, 5) };
      CFG.BRANDS.forEach(function (b) { top[b] = items.filter(function (p) { return p.brand === b; }); });
      return { items: items, top: top, updated: "namuna" };
    }
    return {};
  }

  if (!DEMO && !(tg && tg.initData)) {
    tabs.hidden = true;
    view.className = "view center";
    view.innerHTML = '<img src="assets/mark-green.png" alt="" aria-hidden="true" style="width:96px;height:auto">' +
      '<h1>Telegram orqali oching</h1><p class="muted" style="margin:0;font-size:15px;line-height:1.5">Bu sahifa Halowatt Telegram botining ichida ishlaydi. Botni oching va pastdagi tugmani bosing.</p>';
  } else {
    setTab("hisob");
  }
})();
