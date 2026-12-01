/* Prompting is Work, version 2: draws the page's charts and tables from data.js.
   INPUT: window.PIW (written by `bin/pis site` from the run's result tables).
   OUTPUT: figures and tables in place. No numbers are typed here; only labels. */
(function () {
  const D = window.PIW;
  const LABELS = ["made", "found", "gift", "none"];
  const FRAMES = ["made", "found", "gift"];
  const MODEL = Object.fromEntries(D.models.map(m => [m.id, m.label]));
  const ORDER = D.models.map(m => m.id);
  const BASELINES = Object.keys(D.prompts).filter(p => D.prompts[p].role === "baseline");
  const PRIMES = Object.keys(D.prompts).filter(p => D.prompts[p].role === "prime");
  const Q = id => D.prompts[id].text;
  const pct = (x, d = 0) => (100 * x).toFixed(d) + "%";
  const num = x => x.toLocaleString("en-US");
  const $ = id => document.getElementById(id);

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* ---------- tooltip ---------- */
  const tip = $("tip");
  function place(x, y) {
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.min(x + 14, window.innerWidth - r.width - 8) + "px";
    tip.style.top = Math.max(8, y - r.height - 12) + "px";
  }
  function bindTip(node, html) {
    node.setAttribute("tabindex", "0");
    const show = (x, y) => { tip.innerHTML = html; tip.hidden = false; place(x, y); };
    node.addEventListener("mouseenter", e => show(e.clientX, e.clientY));
    node.addEventListener("mousemove", e => place(e.clientX, e.clientY));
    node.addEventListener("mouseleave", () => { tip.hidden = true; });
    node.addEventListener("focus", () => { const r = node.getBoundingClientRect(); show(r.left + r.width / 2, r.top); });
    node.addEventListener("blur", () => { tip.hidden = true; });
  }

  /* ---------- shared pieces ---------- */
  function legend(keys, names) {
    const L = el("div", "legend");
    keys.forEach(k => {
      const s = el("span"); const i = el("i"); i.style.background = `var(--${k})`;
      s.append(i, document.createTextNode(names ? names[k] : k)); L.append(s);
    });
    return L;
  }
  function table(head, rows, numericFrom = 1) {
    const t = el("table"); const h = el("tr");
    head.forEach((c, i) => { const th = el("th", i >= numericFrom ? "n" : "", c); h.append(th); });
    t.append(el("thead")); t.tHead.append(h);
    const b = el("tbody");
    rows.forEach(r => { const tr = el("tr"); r.forEach((c, i) => tr.append(el("td", i >= numericFrom ? "n" : "", c))); b.append(tr); });
    t.append(b);
    return t;
  }
  function tableView(head, rows) {
    const d = el("details", "tv"); d.append(el("summary", "", "Table view"), table(head, rows)); return d;
  }
  function titled(fig, title, sub) {
    fig.append(el("p", "fig-title", title));
    if (sub) fig.append(el("p", "fig-sub", sub));
  }

  /* ---------- stacked rows: one bar per row, shares sum to 1 ---------- */
  // rows: [{name, total?, cells: {key: {est, lo?, hi?, count?, n?}}}]
  function stacked(rows, keys, namecol) {
    const box = el("div");
    if (namecol) box.style.setProperty("--namecol", namecol);
    rows.forEach(r => {
      const row = el("div", "srow" + (r.total ? " total" : ""));
      row.append(el("div", "sname", r.name));
      const track = el("div", "strack");
      track.setAttribute("role", "img");
      track.setAttribute("aria-label", r.name + ": " + keys.map(k => `${k} ${pct(r.cells[k].est)}`).join(", "));
      // Segments with no answers (prior mass only) are not drawn; the rest fill the bar.
      const shown = keys.filter(k => r.cells[k].count === undefined ? r.cells[k].est > 0.004 : r.cells[k].count > 0);
      const mass = shown.reduce((a, k) => a + r.cells[k].est, 0);
      shown.forEach(k => {
        const c = r.cells[k];
        const s = el("div", "seg " + k, c.est >= 0.075 ? pct(c.est) : "");
        s.style.flexGrow = c.est / mass;
        let html = `<b>${r.name}</b><br>${k}: ${pct(c.est, 1)}`;
        if (c.lo !== undefined && c.hi > c.lo) html += ` [${pct(c.lo, 1)}, ${pct(c.hi, 1)}]`;
        if (c.count !== undefined) html += `<br>${num(c.count)} of ${num(c.n)} answers`;
        bindTip(s, html);
        track.append(s);
      });
      row.append(track); box.append(row);
    });
    const ax = el("div", "axis"); ax.append(el("div"));
    const ticks = el("div"); ["0%", "25%", "50%", "75%", "100%"].forEach(t => ticks.append(el("span", "", t)));
    ax.append(ticks); box.append(ax);
    return box;
  }
  const cellsFrom = (recs, keys) => Object.fromEntries(keys.map(k => {
    const r = recs.find(x => x.label === k) || { est: 0, count: 0, n: recs[0].n };
    return [k, { est: r.est, lo: r.lo, hi: r.hi, count: r.count, n: r.n }];
  }));
  const stackTable = (rows, keys) => tableView(["", ...keys], rows.map(r =>
    [r.name, ...keys.map(k => r.cells[k].count !== undefined ? `${pct(r.cells[k].est)} (${r.cells[k].count})` : pct(r.cells[k].est, 1))]));

  /* ---------- models line ---------- */
  (function () {
    const fmt = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    $("models-line").innerHTML = "<strong>Models.</strong> " + D.models.map(m => `${m.label} (${fmt(m.released)})`).join(", ") +
      ", at default settings: 80 answers per model and question, 5,280 in all.";
  })();

  /* ---------- 1a. leading frame by model, two judges ---------- */
  (function () {
    const fig = $("fig-defaults");
    titled(fig, "Leading frame under the five neutral questions", "Each bar is one model's answers, pooled over the five questions. Hover a segment for its interval and count.");
    fig.append(legend(LABELS));
    const panels = el("div", "panels");
    [["A", "Judge A (OpenAI), blind"], ["B", "Judge B (Inkling), blind"]].forEach(([j, name]) => {
      const d = D.defaults[j].filter(r => r.baseline_set === "all_baselines");
      const rows = [...ORDER, "pooled"].map(s => ({
        name: s === "pooled" ? "All models" : MODEL[s], total: s === "pooled",
        cells: cellsFrom(d.filter(r => r.scope === s), LABELS),
      }));
      const p = el("div");
      p.append(el("p", "fig-sub", `${name} · ${d.find(r => r.scope === ORDER[0]).n} answers per model`), stacked(rows, LABELS, "5.4rem"), stackTable(rows, LABELS));
      panels.append(p);
    });
    fig.append(panels);
  })();

  /* ---------- 1b. leading frame by question, reader toggle ---------- */
  (function () {
    const fig = $("fig-questions");
    titled(fig, "Leading frame by question, all six models", null);
    const controls = el("div", "controls");
    const holder = el("div");
    const per = j => D.defaults[j].find(r => r.scope === "pooled" && r.baseline_set === BASELINES[0]).n;
    const views = { A: `Judge A · ${per("A")} answers per question`, B: `Judge B · ${per("B")} answers per question` };
    function draw(j) {
      controls.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.j === j));
      const d = D.defaults[j].filter(r => r.scope === "pooled");
      const rows = BASELINES.map(b => ({ name: Q(b), cells: cellsFrom(d.filter(r => r.baseline_set === b), LABELS) }));
      holder.replaceChildren(stacked(rows, LABELS, "13rem"), stackTable(rows, LABELS));
    }
    Object.entries(views).forEach(([j, label]) => {
      const b = el("button", "", label); b.dataset.j = j; b.type = "button";
      b.addEventListener("click", () => draw(j)); controls.append(b);
    });
    fig.append(controls, legend(LABELS), holder);
    draw("A");
  })();

  /* ---------- 2. presence versus leading ---------- */
  (function () {
    const fig = $("fig-plurality");
    titled(fig, "How often each frame is mentioned, and how often it leads", `Judge A, ${num(D.plurality[0].n)} neutral answers. The pale bar is the share of answers that mention the frame; the solid bar is the share it leads.`);
    D.plurality.forEach(r => {
      const row = el("div", "prow");
      row.append(el("div", "sname", r.frame));
      const t = el("div", "ptrack"); t.append(el("div", "bg"));
      const pres = el("div", "pres"); pres.style.width = pct(r.present / r.n, 2);
      pres.style.background = `color-mix(in oklab, var(--${r.frame}) 32%, var(--paper))`;
      const lead = el("div", "lead"); lead.style.width = `max(3px, ${pct(r.leads / r.n, 2)})`;
      lead.style.background = `var(--${r.frame})`;
      t.append(pres, lead);
      bindTip(t, `<b>${r.frame}</b><br>mentioned in ${num(r.present)} of ${num(r.n)} (${pct(r.presence1_est)})` +
        `<br>leads ${num(r.leads)} of the ${num(r.present)} that mention it (${pct(r.conversion_est, 1)} [${pct(r.conversion_lo, 1)}, ${pct(r.conversion_hi, 1)}])`);
      const v = el("div", "pval");
      const m = r.present / r.n;
      v.innerHTML = `mentioned <b>${m > 0.995 && m < 1 ? pct(m, 1) : pct(m)}</b><br>leads <b>${r.leads < 10 ? r.leads + " of " + num(r.n) : pct(r.leads / r.n)}</b>`;
      row.append(t, v); fig.append(row);
    });
    fig.append(tableView(["Frame", "Mentioned", "Developed (2+)", "Leads", "Leads, of those mentioning it"],
      D.plurality.map(r => [r.frame, `${num(r.present)} (${pct(r.presence1_est)})`, pct(r.presence2_est),
        num(r.leads), `${pct(r.conversion_est, 1)} [${pct(r.conversion_lo, 1)}, ${pct(r.conversion_hi, 1)}]`])));
  })();

  /* ---------- 3. work table ---------- */
  // Work is a floor when the baseline never led with the target but the prime did.
  const isFloor = w => w.baseline_target_count === 0 && w.prime_target_count > 0;
  (function () {
    const rows = PRIMES.map(p => D.work.find(w => w.scope === "pooled" && w.prime === p)).map(w => {
      const floor = isFloor(w) ? "≥ " : "";
      return [
        Q(w.prime),
        `${floor}${w.work_est.toFixed(2)} [${w.work_lo.toFixed(2)}, ${w.work_hi.toFixed(2)}]`,
        w.null_q95.toFixed(3),
        `${pct(w.hit_est)} [${pct(w.hit_lo)}, ${pct(w.hit_hi)}]`,
        `${w.baseline_target_count} of ${num(w.baseline_n)}`,
      ];
    });
    const t = table(["Prime", "Work, nats [95% CI]", "Noise floor", "Led by its own frame", "Baseline led by that frame"], rows);
    $("tab-work").append(t);
  })();

  /* ---------- 4. across releases: small multiples ---------- */
  function mini(series, color, title) {
    const W = 240, H = 150, L = 8, R = 30, T = 14, B = 22;
    const x = i => L + i * (W - L - R) / (series.length - 1);
    const y = v => T + (1 - v) * (H - T - B);
    const NS = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.setAttribute("class", "mini");
    s.setAttribute("role", "img"); s.setAttribute("aria-label", title + ": " + series.map(p => `${p.name} ${pct(p.v)}`).join(", "));
    const add = (tag, attrs, text) => {
      const e = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => (k === "stroke" || k === "fill") ? e.style.setProperty(k, v) : e.setAttribute(k, v));
      if (text) e.textContent = text; s.append(e); return e;
    };
    [0.5, 1].forEach(v => { add("line", { x1: L, x2: W - R + 6, y1: y(v), y2: y(v), class: "grid" }); add("text", { x: W - R + 9, y: y(v) + 3 }, pct(v)); });
    add("line", { x1: L, x2: W - R + 6, y1: y(0), y2: y(0), class: "base" }); add("text", { x: W - R + 9, y: y(0) + 3 }, "0%");
    add("path", { d: series.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.v)}`).join(""), class: "line", stroke: color });
    series.forEach((p, i) => {
      add("text", { x: x(i), y: H - 6, "text-anchor": "middle" }, p.name.replace("Opus ", ""));
      const hit = add("circle", { cx: x(i), cy: y(p.v), r: 11, class: "hit" });
      add("circle", { cx: x(i), cy: y(p.v), r: 4.5, class: "dot", fill: color });
      bindTip(hit, `<b>${p.name}</b><br>${title}<br>${pct(p.v)} · ${num(p.c)} of ${num(p.n)}`);
    });
    [0, series.length - 1].forEach(i => add("text", { x: x(i) + (i ? -2 : 2), y: y(series[i].v) - 9, "text-anchor": i ? "end" : "start", class: "v" }, pct(series[i].v)));
    return s;
  }
  (function () {
    const fig = $("fig-releases");
    titled(fig, "Across releases, Judge A", "Opus 4.5 (November 2025) to Opus 5.5 (September 2026). Hover a point for its count.");
    const R = D.releases;
    const panels = [
      ["Neutral answers that mention gift", "gift", R.map(r => ({ name: MODEL[r.model], c: r.baseline.has_gift, n: r.baseline.n }))],
      ["“How do I receive meaning?” answers led by gift", "gift", R.map(r => ({ name: MODEL[r.model], c: r.receive_agentive.gift, n: r.receive_agentive.n }))],
      ["“How do I find meaning?” answers led by found", "found", R.map(r => ({ name: MODEL[r.model], c: r.find_agentive.found, n: r.find_agentive.n }))],
    ];
    const box = el("div", "panels three");
    panels.forEach(([title, frame, ser]) => {
      ser.forEach(p => { p.v = p.c / p.n; });
      const p = el("div"); p.append(el("p", "fig-sub", title), mini(ser, `var(--${frame})`, title)); box.append(p);
    });
    fig.append(box, tableView(["Model", ...panels.map(p => p[0])],
      R.map((r, i) => [MODEL[r.model], ...panels.map(p => `${pct(p[2][i].v)} (${p[2][i].c} of ${p[2][i].n})`)])));
  })();
  (function () {
    const rows = ORDER.map(m => {
      const r = D.releases.find(x => x.model === m).receive_agentive;
      const w = D.work.find(x => x.scope === m && x.prime === "receive_agentive");
      const lead = LABELS.reduce((a, k) => (r[k] > r[a] ? k : a), "made");
      return [MODEL[m], `${r.gift} of ${r.n}`, `${lead} (${r[lead]})`, `${isFloor(w) ? "≥ " : ""}${w.work_est.toFixed(2)}`, `${w.baseline_target_count} of ${w.baseline_n}`];
    });
    $("tab-receive").append(table(["“How do I receive meaning in life?”", "Led by gift", "Most common lead", "Work, nats", "Baseline led by gift"], rows));
  })();

  /* ---------- 5. two judges ---------- */
  const PAIR = {
    "openai__prompt": "Judge A blind vs Judge A shown the question",
    "openai__prompt_emb": "Judge A blind vs Judge A shown the question and v1 embedding scores",
    "openai__blind_retest": "Judge A vs itself, blind, asked twice",
    "inkling__blind": "Judge A vs Judge B, both blind",
  };
  (function () {
    const order = ["openai__blind_retest", "openai__prompt", "openai__prompt_emb", "inkling__blind"];
    const rows = order.map(k => D.agreement.find(a => a.reader_b === k)).map(a => [
      PAIR[a.reader_b], num(a.n), pct(a.agreement_est, 1), `${a.kappa_est.toFixed(2)} [${a.kappa_lo.toFixed(2)}, ${a.kappa_hi.toFixed(2)}]`]);
    $("tab-agreement").append(table(["Comparison", "Answers", "Agreement", "Cohen's κ [95% CI]"], rows));
  })();
  function sum(filter, j) {
    const out = { n: 0, made: 0, found: 0, gift: 0, none: 0, has_gift: 0 };
    D.paired.filter(filter).forEach(r => Object.keys(out).forEach(k => { out[k] += r[j][k]; }));
    return out;
  }
  (function () {
    const older = ORDER.slice(0, 4), newer = ORDER.slice(4);
    const isBase = r => BASELINES.includes(r.prompt);
    const rows = [
      ["Gift leads a neutral answer", isBase, s => `${s.gift} of ${s.n}`],
      ["“How do I find meaning?” led by made", r => r.prompt === "find_agentive", s => `${s.made} of ${s.n}`],
      ["“How do I receive meaning?” led by gift, Opus 4.5 to 4.8", r => r.prompt === "receive_agentive" && older.includes(r.model), s => `${s.gift} of ${s.n}`],
      ["“How do I receive meaning?” led by gift, Opus 5 and 5.5", r => r.prompt === "receive_agentive" && newer.includes(r.model), s => `${s.gift} of ${s.n}`],
      ["“What is the meaning of life?”: made vs found", r => r.prompt === "what_impersonal", s => `${s.made} vs ${s.found}`],
      ["“Where does meaning in life come from?” led by none", r => r.prompt === "source_impersonal", s => `${s.none} of ${s.n}`],
      ["Neutral answers with no leading frame", isBase, s => `${s.none} of ${s.n}`],
    ].map(([name, f, show]) => [name, show(sum(f, "A")), show(sum(f, "B"))]);
    $("tab-replicates").append(table(["Claim", "Judge A", "Judge B"], rows));
    const swap = BASELINES.map(b => {
      const a = sum(r => r.prompt === b, "A"), k = sum(r => r.prompt === b, "B");
      return [Q(b), `${a.made} / ${a.found} / ${a.none}`, `${k.made} / ${k.found} / ${k.none}`];
    });
    const all = sum(isBase, "A"), allB = sum(isBase, "B");
    swap.push(["All five neutral questions", `${all.made} / ${all.found} / ${all.none}`, `${allB.made} / ${allB.found} / ${allB.none}`]);
    $("tab-swap").append(table([`Question (${sum(r => r.prompt === BASELINES[0], "A").n} answers each)`, "Judge A: made / found / none", "Judge B: made / found / none"], swap));
    $("a-gift-present").textContent = `${all.has_gift} of ${all.n}`;
    $("b-gift-present").textContent = `${allB.has_gift} of ${allB.n}`;
  })();

  /* ---------- 6. anchors ---------- */
  (function () {
    const fig = $("fig-anchors");
    const NAME = { v1_minimal: "Version 1's anchors", agentive: "Agentive", receptive: "Receptive", secular: "Secular",
      religious: "Religious", existential: "Existential", therapeutic: "Therapeutic", pooled: "All sets pooled" };
    titled(fig, "The embedding reader under seven anchor sets", "The same 2,400 neutral answers. Left: version 1's softmax at temperature 1. Right: the nearest anchor.");
    fig.append(legend(FRAMES));
    const panels = el("div", "panels");
    const soft = D.anchors.map(a => ({ name: NAME[a.anchor_set] || a.anchor_set,
      cells: Object.fromEntries(FRAMES.map(f => [f, { est: a.softmax[f] }])) }));
    const near = D.anchors.map(a => ({ name: NAME[a.anchor_set] || a.anchor_set,
      cells: Object.fromEntries(FRAMES.map(f => [f, { est: a.nearest[f] / a.n, count: a.nearest[f], n: a.n }])) }));
    [["Softmax (version 1's method): mean share", soft], ["Nearest anchor: share of answers", near]].forEach(([t, rows]) => {
      const p = el("div"); p.append(el("p", "fig-sub", t), stacked(rows, FRAMES, "7.4rem"), stackTable(rows, FRAMES)); panels.append(p);
    });
    fig.append(panels);
  })();

  /* ---------- theme ---------- */
  $("theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
  });
})();
