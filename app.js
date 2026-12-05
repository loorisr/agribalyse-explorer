(() => {
  "use strict";

  const { columns, rows } = window.ALIMENTS;
  const PAGE = 200;

  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Objets aliments + champ de recherche précalculé
  const data = rows.map((r) => {
    const o = {};
    columns.forEach((c, i) => (o[c] = r[i]));
    o.nom = o.nom.normalize("NFC");
    o._n = norm(o.nom);
    o._hay = o._n + " | " + norm(o.groupe) + " | " + norm(o.sous_groupe);
    return o;
  });

  const SOURCES = ["Produits alimentaires", "Agricole conventionnel", "Agricole biologique"];
  const state = {
    q: "",
    sources: new Set(["Produits alimentaires"]),
    groupe: "",
    sort: null, // {k, dir}
    shown: PAGE,
  };

  const $ = (id) => document.getElementById(id);
  const fmt = (v, d) => v == null ? null : v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });

  // Échelles de couleur (vert = faible impact, rouge = fort impact)
  const scale = (v, steps) => { let i = 0; while (i < steps.length && v >= steps[i]) i++; return `var(--c${i + 1})`; };
  const CO2_KG = [1, 2.5, 5, 10];
  const CO2_KCAL = [50, 100, 200, 400];

  // ---------- Contrôles ----------
  $("total").textContent = data.length.toLocaleString("fr-FR");

  const chips = $("sources");
  SOURCES.forEach((s) => {
    const n = data.filter((d) => d.source === s).length;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.dataset.s = s;
    b.innerHTML = `${esc(s)}<span class="n">${n.toLocaleString("fr-FR")}</span>`;
    b.setAttribute("aria-pressed", state.sources.has(s));
    b.addEventListener("click", () => {
      if (state.sources.has(s)) state.sources.delete(s); else state.sources.add(s);
      b.setAttribute("aria-pressed", state.sources.has(s));
      fillGroups();
      update();
    });
    chips.appendChild(b);
  });

  function fillGroups() {
    const sel = $("groupe");
    const groups = [...new Set(data.filter((d) => state.sources.has(d.source)).map((d) => d.groupe).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "fr"));
    if (state.groupe && !groups.includes(state.groupe)) state.groupe = "";
    sel.innerHTML = `<option value="">Tous les groupes</option>` +
      groups.map((g) => `<option${g === state.groupe ? " selected" : ""}>${esc(g)}</option>`).join("");
  }
  $("groupe").addEventListener("change", (e) => { state.groupe = e.target.value; update(); });

  let t;
  $("q").addEventListener("input", (e) => {
    clearTimeout(t);
    t = setTimeout(() => { state.q = e.target.value; update(); }, 80);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== $("q")) { e.preventDefault(); $("q").focus(); }
    if (e.key === "Escape" && document.activeElement === $("q")) { $("q").value = ""; state.q = ""; update(); }
  });

  document.querySelectorAll("thead th").forEach((th) => {
    th.addEventListener("click", () => {
      const k = th.dataset.k;
      const cur = state.sort;
      if (!cur || cur.k !== k) state.sort = { k, dir: k === "nom" ? 1 : -1 };
      else if (cur.dir === (k === "nom" ? 1 : -1)) state.sort = { k, dir: -cur.dir };
      else state.sort = null;
      update();
    });
  });

  $("more").addEventListener("click", () => { state.shown += PAGE; render(false); });
  $("export").addEventListener("click", exportCsv);

  // ---------- Filtrage / tri ----------
  let current = [];
  let tokens = [];

  function compute() {
    tokens = norm(state.q).split(/[\s,;]+/).filter(Boolean);
    let list = data.filter((d) =>
      state.sources.has(d.source) &&
      (!state.groupe || d.groupe === state.groupe) &&
      tokens.every((tk) => d._hay.includes(tk)));

    if (state.sort) {
      const { k, dir } = state.sort;
      list.sort((a, b) => {
        const va = a[k], vb = b[k];
        if (va == null && vb == null) return 0;
        if (va == null) return 1; // valeurs manquantes toujours en bas
        if (vb == null) return -1;
        return k === "nom" ? dir * a.nom.localeCompare(b.nom, "fr") : dir * (va - vb);
      });
    } else if (tokens.length) {
      // Pertinence : nom qui commence par le 1er mot, puis mots dans le nom, puis noms courts
      const score = (d) => (d._n.startsWith(tokens[0]) ? 0 : 2) +
        (tokens.every((tk) => d._n.includes(tk)) ? 0 : 4) + (d.kcal == null ? 1 : 0);
      list.sort((a, b) => score(a) - score(b) || a.nom.length - b.nom.length || a.nom.localeCompare(b.nom, "fr"));
    } else {
      list.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    }
    return list;
  }

  function highlight(name) {
    if (!tokens.length) return esc(name);
    const n = norm(name);
    if (n.length !== name.length) return esc(name);
    const marks = new Array(name.length).fill(false);
    tokens.forEach((tk) => {
      let i = n.indexOf(tk);
      while (i !== -1) { for (let j = i; j < i + tk.length; j++) marks[j] = true; i = n.indexOf(tk, i + tk.length); }
    });
    let out = "", open = false;
    for (let i = 0; i < name.length; i++) {
      if (marks[i] !== open) { out += marks[i] ? "<mark>" : "</mark>"; open = marks[i]; }
      out += esc(name[i]);
    }
    return out + (open ? "</mark>" : "");
  }

  const NA = `<span class="na">—</span>`;
  const cell = (v, d) => `<td class="num">${v == null ? NA : fmt(v, d)}</td>`;

  function rowHtml(d) {
    const tags =
      (d.source === "Agricole biologique" ? `<span class="tag bio">bio · ferme</span>` : "") +
      (d.source === "Agricole conventionnel" ? `<span class="tag">ferme</span>` : "") +
      (d.ciqual_src === "2020" ? `<span class="tag old" title="Valeurs nutritionnelles issues de Ciqual 2020">2020</span>` : "");
    const sub = [d.groupe, d.sous_groupe].filter((x) => x && x !== "-").join(" › ");

    const co2 = d.co2_kg == null ? NA :
      `<span class="pill"><i style="background:${scale(d.co2_kg, CO2_KG)}"></i>${fmt(d.co2_kg, 2)}</span>`;
    const co2k = d.co2_100kcal == null ? NA :
      `<span class="pill"><i style="background:${scale(d.co2_100kcal, CO2_KCAL)}"></i>${fmt(d.co2_100kcal, 0)}</span>`;
    const eroi = d.eroi == null ? NA :
      `<span class="pill"><i style="background:${d.eroi >= 1 ? "var(--c1)" : d.eroi >= 0.3 ? "var(--c3)" : "var(--c4)"}"></i>${fmt(d.eroi, 2)}</span>`;
    const kcal = d.kcal == null ? NA : d.kcal_est
      ? `<span class="est" title="Estimé à partir des macronutriments (pas de valeur Ciqual)">≈ ${fmt(d.kcal, 0)}</span>`
      : fmt(d.kcal, 0);

    return `<tr>
      <td class="name"><span class="t">${highlight(d.nom)}</span>${tags}<span class="s">${esc(sub)}</span></td>
      <td class="num">${kcal}</td>${cell(d.prot, 1)}${cell(d.lip, 1)}${cell(d.glu, 1)}
      <td class="num">${co2}</td><td class="num">${co2k}</td><td class="num">${eroi}</td>
    </tr>`;
  }

  function render(reset) {
    const tbody = $("rows");
    const start = reset ? 0 : tbody.children.length;
    const slice = current.slice(start, state.shown);
    const html = slice.map(rowHtml).join("");
    if (reset) tbody.innerHTML = html; else tbody.insertAdjacentHTML("beforeend", html);
    $("empty").hidden = current.length > 0;
    $("more").hidden = state.shown >= current.length;
    $("more").textContent = `Afficher plus (${(current.length - Math.min(state.shown, current.length)).toLocaleString("fr-FR")} restants)`;
  }

  function update() {
    state.shown = PAGE;
    current = compute();
    document.querySelectorAll("thead th").forEach((th) => {
      const s = state.sort && state.sort.k === th.dataset.k ? (state.sort.dir > 0 ? "ascending" : "descending") : "none";
      th.setAttribute("aria-sort", s);
    });
    const n = current.length;
    $("count").textContent = `${n.toLocaleString("fr-FR")} aliment${n > 1 ? "s" : ""}`;
    render(true);
    $("rows").parentElement.parentElement.scrollTop = 0;
    const url = new URL(location.href);
    if (state.q) url.searchParams.set("q", state.q); else url.searchParams.delete("q");
    history.replaceState(null, "", url);
  }

  function exportCsv() {
    const head = ["Nom", "Source", "Groupe", "Sous-groupe", "kcal pour 100g", "g Protéines pour 100g", "g Lipides pour 100g",
      "g Glucides pour 100g", "Kg CO2e pour 1 kg", "g CO2e pour 100 kcal", "EROI", "Code CIQUAL"];
    const q = (v) => v == null ? "" : typeof v === "number" ? String(v).replace(".", ",")
      : /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    const lines = current.map((d) => [d.nom, d.source, d.groupe, d.sous_groupe, d.kcal, d.prot, d.lip, d.glu,
      d.co2_kg, d.co2_100kcal, d.eroi, d.ciqual].map(q).join(";"));
    const blob = new Blob(["﻿" + [head.join(";"), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "aliments-agribalyse.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---------- Init ----------
  const initQ = new URLSearchParams(location.search).get("q");
  if (initQ) { $("q").value = initQ; state.q = initQ; }
  fillGroups();
  update();
})();
