(function () {
  var data = window.BOARD;
  if (!data || !data.rows) {
    document.getElementById("method-text").textContent = "Board data failed to load. Run main.ts so dashboard/zboard.js is written beside this page.";
    return;
  }

  var state = { q: "", cohort: "", category: "", chain: "", growth: "", age: "", tvl: "", sort: "implied_value_usd", dir: "desc", selected: "", preset: "all" };
  var rows = data.rows.slice();

  function money(n) {
    var a = Math.abs(n);
    if (a >= 1e12) return "$" + (n / 1e12).toFixed(2) + "T";
    if (a >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + Math.round(n);
  }
  function pct(n) {
    if (n === null || n === undefined) return "—";
    var s = (n >= 0 ? "+" : "") + n.toFixed(1) + "%";
    return s;
  }
  function ageLabel(days) {
    if (days === null || days === undefined) return "—";
    if (days < 60) return days + "d";
    if (days < 730) return (days / 30.44).toFixed(1) + "mo";
    return (days / 365.25).toFixed(1) + "y";
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  var cats = {};
  var chains = {};
  rows.forEach(function (r) {
    cats[r.category || "(none)"] = 1;
    (r.chains || []).forEach(function (c) { chains[c] = 1; });
  });
  var catSel = document.getElementById("category");
  Object.keys(cats).sort().forEach(function (c) {
    var o = document.createElement("option");
    o.value = c;
    o.textContent = c;
    catSel.appendChild(o);
  });
  var chainSel = document.getElementById("chain");
  Object.keys(chains).sort().forEach(function (c) {
    var o = document.createElement("option");
    o.value = c;
    o.textContent = c;
    chainSel.appendChild(o);
  });

  var cover = data.coverage || {};
  var book = rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
  var kpis = [
    ["Candidates", String(cover.board_rows || rows.length)],
    ["Watchlist covered", (cover.watchlist_on_board || 0) + " / " + (cover.watchlist || 0)],
    ["Book implied value", money(book)],
    ["Snapshot", data.as_of || ""],
    ["Set aside", String(cover.excluded || 0)],
    ["Token comps used", String(cover.tokened_comps || 0)]
  ];
  var kpiBox = document.getElementById("kpis");
  kpis.forEach(function (pair) {
    var d = document.createElement("div");
    d.innerHTML = "<dt>" + escapeHtml(pair[0]) + "</dt><dd>" + escapeHtml(pair[1]) + "</dd>";
    kpiBox.appendChild(d);
  });
  if (data.model && data.model.explanation) {
    document.getElementById("method-text").textContent = data.model.explanation;
  }

  function applyPreset(name) {
    state.preset = name;
    state.q = "";
    state.cohort = "";
    state.category = "";
    state.chain = "";
    state.growth = "";
    state.age = "";
    state.tvl = "";
    if (name === "watch") state.cohort = "watchlist";
    if (name === "early") state.cohort = "early";
    if (name === "core") state.cohort = "core";
    if (name === "rising") state.growth = "up";
    if (name === "rwa") state.category = "RWA";
    if (name === "curators") state.category = "Risk Curators";
    document.getElementById("q").value = "";
    document.getElementById("cohort").value = state.cohort;
    document.getElementById("category").value = state.category;
    document.getElementById("chain").value = state.chain;
    document.getElementById("growth").value = state.growth;
    document.getElementById("age").value = state.age;
    document.getElementById("tvl").value = state.tvl;
    document.querySelectorAll(".preset").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-preset") === name);
    });
  }

  function matches(r) {
    if (state.q) {
      var q = state.q.toLowerCase();
      if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
    }
    if (state.cohort === "core" && r.cohort === "unlisted") return false;
    if (state.cohort && state.cohort !== "core" && r.cohort !== state.cohort) return false;
    if (state.category && (r.category || "(none)") !== state.category) return false;
    if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
    if (state.growth === "up" && !(r.change_7d > 1)) return false;
    if (state.growth === "down" && !(r.change_7d < -1)) return false;
    if (state.growth === "flat" && (r.change_7d === null || Math.abs(r.change_7d) > 1)) return false;
    if (state.age === "new" && !(r.age_days !== null && r.age_days < 90)) return false;
    if (state.age === "yr" && !(r.age_days !== null && r.age_days >= 90 && r.age_days <= 365)) return false;
    if (state.age === "old" && !(r.age_days !== null && r.age_days > 365)) return false;
    if (state.age === "na" && r.age_days !== null) return false;
    if (state.tvl === "s" && !(r.tvl_usd >= 5e6 && r.tvl_usd < 2e7)) return false;
    if (state.tvl === "m" && !(r.tvl_usd >= 2e7 && r.tvl_usd < 5e7)) return false;
    if (state.tvl === "l" && !(r.tvl_usd >= 5e7 && r.tvl_usd < 2e8)) return false;
    if (state.tvl === "xl" && !(r.tvl_usd >= 2e8)) return false;
    return true;
  }

  function sortKey(r, key) {
    if (key === "name") return r.name.toLowerCase();
    if (key === "cohort") return r.cohort;
    if (key === "category") return (r.category || "").toLowerCase();
    if (key === "multiple") return r.value_parts ? r.value_parts.multiple : 0;
    if (key === "change_7d") return r.change_7d === null ? -Infinity : r.change_7d;
    if (key === "age_days") return r.age_days === null ? -1 : r.age_days;
    return r[key];
  }

  function visible() {
    var list = rows.filter(matches);
    var k = state.sort;
    var dir = state.dir === "asc" ? 1 : -1;
    list.sort(function (a, b) {
      var av = sortKey(a, k);
      var bv = sortKey(b, k);
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return a.rank - b.rank;
    });
    return list;
  }

  function bannerText(list) {
    var bits = [];
    if (state.preset && state.preset !== "all") bits.push("preset “" + state.preset + "”");
    if (state.q) bits.push("search “" + state.q + "”");
    if (state.cohort) bits.push("cohort " + state.cohort);
    if (state.category) bits.push("category " + state.category);
    if (state.chain) bits.push("chain " + state.chain);
    if (state.growth) bits.push("7d " + state.growth);
    if (state.age) bits.push("age " + state.age);
    if (state.tvl) bits.push("TVL bucket " + state.tvl);
    if (!bits.length) return "";
    return "Filtered view — " + bits.join(" · ") + " — " + list.length + " of " + rows.length + " protocols";
  }

  function renderBoard() {
    var list = visible();
    document.getElementById("board-count").textContent = list.length + " shown · click a row for the farm plan";
    var banner = document.getElementById("filter-banner");
    var text = bannerText(list);
    banner.hidden = !text;
    banner.textContent = text;
    var body = document.getElementById("board-body");
    body.textContent = "";
    list.forEach(function (r) {
      var tr = document.createElement("tr");
      tr.dataset.slug = r.slug;
      if (r.slug === state.selected) tr.className = "selected";
      var chg = r.change_7d;
      var chgClass = chg === null ? "" : chg > 1 ? "up" : chg < -1 ? "down" : "";
      var mult = r.value_parts ? r.value_parts.multiple.toFixed(2) + "x" : "—";
      tr.innerHTML =
        "<td>" + r.rank + "</td>" +
        "<td><span class=\"name\">" + escapeHtml(r.name) + "</span><span class=\"slug\">" + escapeHtml(r.slug) + "</span></td>" +
        "<td><span class=\"chip " + r.cohort + "\">" + escapeHtml(r.cohort) + "</span></td>" +
        "<td>" + escapeHtml(r.category || "—") + "</td>" +
        "<td class=\"num\">" + money(r.tvl_usd) + "</td>" +
        "<td class=\"num " + chgClass + "\">" + pct(chg) + "</td>" +
        "<td class=\"num\">" + ageLabel(r.age_days) + "</td>" +
        "<td class=\"num implied\">" + money(r.implied_value_usd) + "</td>" +
        "<td class=\"num\">" + escapeHtml(mult) + "</td>";
      body.appendChild(tr);
    });
    document.querySelectorAll("th[data-sort]").forEach(function (th) {
      th.classList.remove("sort-asc", "sort-desc");
      if (th.getAttribute("data-sort") === state.sort) th.classList.add(state.dir === "asc" ? "sort-asc" : "sort-desc");
    });
  }

  function peerComps(row) {
    var fam = row.value_parts ? row.value_parts.family : "";
    var cat = row.category;
    var list = (data.comps || []).filter(function (c) {
      return c.category === cat || c.family === fam;
    });
    list.sort(function (a, b) {
      var ac = a.category === cat ? 0 : 1;
      var bc = b.category === cat ? 0 : 1;
      if (ac !== bc) return ac - bc;
      return b.tvl_usd - a.tvl_usd;
    });
    return list.slice(0, 8);
  }

  function renderDetail(slug) {
    var empty = document.getElementById("detail-empty");
    var box = document.getElementById("detail-body");
    var row = rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) {
      empty.hidden = false;
      box.hidden = true;
      box.textContent = "";
      return;
    }
    empty.hidden = true;
    box.hidden = false;
    var p = row.value_parts || {};
    var chains = (row.chains || []).join(", ") || "—";
    var peers = peerComps(row);
    var peerHtml = peers.map(function (c) {
      return "<tr><td>" + escapeHtml(c.name) + " <span class=\"slug\">" + escapeHtml(c.symbol || "") + "</span></td><td>" + escapeHtml(c.category || "—") + "</td><td class=\"num\">" + money(c.tvl_usd) + "</td><td class=\"num\">" + money(c.mcap_usd) + "</td><td class=\"num\">" + c.multiple.toFixed(2) + "x</td></tr>";
    }).join("");
    var steps = (row.farm_steps || []).map(function (s) { return "<li>" + escapeHtml(s) + "</li>"; }).join("");
    box.innerHTML =
      "<p class=\"rank\">Rank " + row.rank + " · " + escapeHtml(row.cohort) + " · records no token</p>" +
      "<h2>" + escapeHtml(row.name) + "</h2>" +
      "<p class=\"slug\">" + escapeHtml(row.slug) + (row.category ? " · " + escapeHtml(row.category) : "") + "</p>" +
      "<div class=\"stat-grid\">" +
      "<div><dt>Implied value</dt><dd>" + money(row.implied_value_usd) + "</dd></div>" +
      "<div><dt>TVL</dt><dd>" + money(row.tvl_usd) + "</dd></div>" +
      "<div><dt>7-day TVL</dt><dd>" + pct(row.change_7d) + "</dd></div>" +
      "<div><dt>Listed</dt><dd>" + escapeHtml(row.listed_at || "unreported") + " (" + ageLabel(row.age_days) + ")</dd></div>" +
      "<div><dt>Chains</dt><dd>" + escapeHtml(chains) + "</dd></div>" +
      "<div><dt>Multiple</dt><dd>" + (p.multiple ? p.multiple.toFixed(2) + "x" : "—") + "</dd></div>" +
      "</div>" +
      "<h3>Value build</h3>" +
      "<ul class=\"waterfall\">" +
      "<li><span>TVL</span><span>" + money(p.tvl_usd || row.tvl_usd) + "</span></li>" +
      "<li><span>× " + escapeHtml(p.multiple_source || "multiple") + "</span><span>" + (p.multiple ? p.multiple.toFixed(3) : "—") + "x (" + (p.comps_used || 0) + " comps)</span></li>" +
      "<li><span>× 7-day growth factor</span><span>" + (p.growth_factor ? p.growth_factor.toFixed(3) : "—") + "</span></li>" +
      "<li><span>× seasoning (age)</span><span>" + (p.seasoning_factor ? p.seasoning_factor.toFixed(3) : "—") + "</span></li>" +
      "<li><span>× chain breadth</span><span>" + (p.chain_factor ? p.chain_factor.toFixed(3) : "—") + "</span></li>" +
      "<li><span>× haircut</span><span>" + (p.haircut ? p.haircut.toFixed(2) : "—") + "</span></li>" +
      "<li class=\"prod\"><span>Implied value</span><span>" + money(row.implied_value_usd) + "</span></li>" +
      "<li><span>If 7-day TVL change is treated as flat</span><span>" + money(p.implied_flat_usd || row.implied_value_usd) + "</span></li>" +
      "</ul>" +
      "<p class=\"hint\">" + escapeHtml(p.haircut_reason || "") + " This flat figure drops the growth factor to 1 so a one-week swing cannot be mistaken for the whole case.</p>" +
      "<h3>Comparable tokens already trading</h3>" +
      "<div class=\"table-scroll comps\"><table class=\"mini\"><thead><tr><th>Protocol</th><th>Category</th><th class=\"num\">TVL</th><th class=\"num\">Mcap</th><th class=\"num\">Mcap/TVL</th></tr></thead><tbody>" +
      (peerHtml || "<tr><td colspan=\"5\">No tokened comps in this family with a market cap in the snapshot.</td></tr>") +
      "</tbody></table></div>" +
      "<h3>Farm plan</h3><ol class=\"farm\">" + steps + "</ol>" +
      "<p class=\"hint\">A board's implied value is this entry's own claim. make.fun does not make it. Say the protocol records no token; do not say it has none.</p>";
  }

  function selectSlug(slug, push) {
    state.selected = slug || "";
    if (push) {
      var hash = slug ? "#" + encodeURIComponent(slug) : "";
      if (location.hash !== hash) history.replaceState(null, "", hash || location.pathname + location.search);
    }
    renderBoard();
    renderDetail(state.selected);
  }

  document.getElementById("board-body").addEventListener("click", function (ev) {
    var tr = ev.target.closest("tr");
    if (!tr || !tr.dataset.slug) return;
    selectSlug(tr.dataset.slug, true);
  });
  document.querySelectorAll("th[data-sort]").forEach(function (th) {
    th.addEventListener("click", function () {
      var k = th.getAttribute("data-sort");
      if (state.sort === k) state.dir = state.dir === "desc" ? "asc" : "desc";
      else { state.sort = k; state.dir = k === "name" || k === "category" || k === "cohort" ? "asc" : "desc"; }
      renderBoard();
    });
  });
  ["q", "cohort", "category", "chain", "growth", "age", "tvl"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", function () {
      state[id] = document.getElementById(id).value;
      state.preset = "custom";
      document.querySelectorAll(".preset").forEach(function (b) { b.classList.remove("on"); });
      renderBoard();
    });
  });
  document.querySelectorAll(".preset").forEach(function (b) {
    b.addEventListener("click", function () {
      applyPreset(b.getAttribute("data-preset"));
      renderBoard();
    });
  });
  document.getElementById("btn-reset").addEventListener("click", function () {
    applyPreset("all");
    selectSlug("", true);
    renderBoard();
  });

  var ex = data.excluded || [];
  document.getElementById("excluded-count").textContent = String(ex.length);
  var exTable = document.getElementById("excluded-table");
  exTable.innerHTML = "<thead><tr><th>Protocol</th><th>Category</th><th class=\"num\">TVL</th><th>Why it was set aside</th></tr></thead><tbody>" +
    ex.map(function (r) {
      return "<tr><td>" + escapeHtml(r.name) + "<span class=\"slug\">" + escapeHtml(r.slug) + "</span></td><td>" + escapeHtml(r.category || "—") + "</td><td class=\"num\">" + money(r.tvl_usd) + "</td><td>" + escapeHtml((r.reasons || []).join(", ")) + "</td></tr>";
    }).join("") + "</tbody>";

  var initial = decodeURIComponent((location.hash || "").replace(/^#/, ""));
  if (initial) state.selected = initial;
  renderBoard();
  renderDetail(state.selected);
})();
