/* FACG : état central (étape 1). L'étape 2 remplit scenarios / selectedScenarioId. */
(function () {
  "use strict";
  const KEY = "FACG_STATE_V1", subs = [];
  const S = window.FACG_STATE = { documents: [], extractedParams: {}, scenarios: [], selectedScenarioId: null };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (_) {}
  window.facgSubscribe = f => { subs.push(f); f(S); };
  window.facgSave = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn("FACG : sauvegarde impossible", e); } subs.forEach(f => f(S)); };

  const num = v => { const x = parseFloat(String(v).replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")); return isFinite(x) ? x : null; };
  const mad = (v, u) => num(v) == null ? null : num(v) * (/milliard|mds?\b|mmdh/i.test(u || "") ? 1e9 : /million|mmad|mdh/i.test(u || "") ? 1e6 : 1);
  const AMT = /(\d[\d\s\u00a0\u202f.,]*)\s*(milliards?|millions?|Mds?|MMAD|MDH)?\s*(?:de\s+)?(?:MAD|DH|dirhams?)/i;

  function local(t) {
    const g = re => { const m = t.match(re); return m ? m[1].trim() : null; };
    const p = {};
    p.emetteur = g(/(?:[EÉ]metteur|d[ée]nomination sociale)\s*[:\-]\s*([^\n;|]{2,60})/i);
    p.devise = /\b(MAD|dirhams?|DH)\b/i.test(t) ? "MAD" : g(/\b(USD|EUR)\b/);
    const m = t.match(new RegExp("(?:montant (?:global|total|maximum|maximal)|plafond)[^\\d]{0,60}" + AMT.source, "i"));
    p.montantMax = m ? mad(m[1], m[2]) : null;
    p.visaAMMC = g(/visa[^\n]{0,60}?\b((?:VI\/)?[A-Z]{0,3}\/?\d{1,4}\/\d{2,4})\b/i);
    p.tranches = t.split(/(?=\btranche\s+[A-F1-6]\b)/i).slice(1).map(b => {
      b = b.slice(0, 700);
      const q = re => (b.match(re) || [])[1] || null, a = b.match(AMT);
      return { nom: q(/^(tranche\s+\w)/i), montant: a ? mad(a[1], a[2]) : null,
        maturiteAns: num(q(/(\d{1,2})\s*ans/i)),
        typeTaux: /r[ée]visable/i.test(b) ? "révisable" : /\bfixe\b/i.test(b) ? "fixe" : null,
        tauxReference: q(/(taux (?:\d+ semaines|monia|[^.\n]{0,20}bons du tr[ée]sor)[^.\n,;]{0,30})/i),
        spreadPb: num(q(/(?:prime de risque|spread)[^\d]{0,30}(\d{2,3})\s*(?:pbs?|points)/i)),
        amortissement: /in fine/i.test(b) ? "in fine" : /amortissement (?:lin[ée]aire|constant|annuel)|amortissable/i.test(b) ? "amortissable" : null };
    }).filter(x => x.montant || x.maturiteAns).filter((x, i, a) => a.findIndex(y => y.nom.toLowerCase() === x.nom.toLowerCase()) === i);
    p.dates = {};
    [["visa", /date du visa/i], ["ouverture", /ouverture|d[ée]but de (?:la )?(?:p[ée]riode de )?souscription/i], ["cloture", /cl[ôo]ture/i], ["jouissance", /jouissance/i], ["echeance", /[ée]ch[ée]ance/i], ["communique", /communiqu[ée]/i]].forEach(([k, re]) => {
      const d = t.match(new RegExp("(?:" + re.source + ")[^\\n]{0,50}?(\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{4}|\\d{1,2}(?:er)?\\s+[a-zéû]+\\s+\\d{4})", "i"));
      if (d) p.dates[k] = d[1];
    });
    p.courbeBAM = /bank al[- ]maghrib|bons du tr[ée]sor/i.test(t) ? [...t.matchAll(/\b(\d{1,2})\s*(semaines|mois|ans?)\b[\s:|]{1,8}(\d{1,2}[.,]\d{1,3})\s*%/gi)].slice(0, 30).map(x => ({ maturite: x[1] + " " + x[2], taux: num(x[3]) })) : [];
    return p;
  }
  function tabular(tables) {
    const out = [];
    (tables || []).forEach(tb => {
      const h = tb.rows.findIndex(r => r.some(c => /[ée]ch[ée]ance|date/i.test(c)) && r.some(c => /int[ée]r[êe]t|coupon|amortissement|principal|capital|flux|annuit/i.test(c)));
      if (h >= 0) tb.rows.slice(h + 1, h + 400).forEach(r => { if (r.some(c => String(c).trim())) out.push(Object.fromEntries(tb.rows[h].map((k, i) => [k || "col" + i, r[i]]))); });
    });
    return out;
  }
  const filled = v => v != null && v !== "" && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && !Object.keys(v).length);
  const merge = (a, b) => { Object.entries(b || {}).forEach(([k, v]) => { if (filled(v)) a[k] = v; }); return a; };

  window.facgExtract = async function (ctx, rec, getCfg, callAi) {
    const t = ctx.text || "", p = local(t);
    p.echeancier = tabular(ctx.tables);
    let mode = "local";
    const cfg = getCfg();
    if (cfg && cfg.apiKey && t.trim().length > 40) {
      try {
        const out = await callAi([{ role: "user", content: 'Extrais les données de ce document obligataire. Réponds UNIQUEMENT en JSON : {"emetteur":null,"devise":null,"montantMax":null,"visaAMMC":null,"tranches":[{"nom":null,"montant":null,"maturiteAns":null,"typeTaux":null,"tauxReference":null,"spreadPb":null,"amortissement":null}],"dates":{},"courbeBAM":[{"maturite":null,"taux":null}],"echeancier":[]}. Montants en unités (nombres), null si absent, n\'invente rien.\n\n' + t.slice(0, 24000) }], 3000);
        const x = String(typeof out === "string" ? out : out.text || out.content || "");
        merge(p, JSON.parse(x.slice(x.indexOf("{"), x.lastIndexOf("}") + 1)));
        mode = "IA";
      } catch (e) { rec.warnings.push("Mode IA en échec, extraction locale utilisée (" + e.message + ")."); }
    }
    rec.facg = p; rec.facgMode = mode;
    const en = (t.match(/\b(the|of|and|issuer|notes|summary)\b/gi) || []).length, fr = (t.match(/\b(le|la|les|des|et|emprunt)\b/gi) || []).length;
    if (/summary/i.test(t) && en > 20 && en > 2 * fr) rec.warnings.push("Ce document semble être un simple résumé en anglais.");
    const usd = (t.match(/\bUSD\b|US\$|144A|Regulation S/g) || []).length, dh = (t.match(/\bMAD\b|dirham|\bDH\b|AMMC/gi) || []).length;
    if (usd > 2 && usd > dh) rec.warnings.push("Émission hors périmètre MAD/AMMC (internationale / USD) : paramètres non repris.");
    if (rec.warnings.some(w => /hors périmètre|résumé en anglais/.test(w))) { rec.facg = {}; rec.emprunt = null; rec.emprunts = []; }
    if (rec.warnings.length) alertBox(rec.name + " : " + rec.warnings.join(" "));
  };

  function alertBox(msg) {
    const d = document.createElement("div");
    d.setAttribute("role", "alert"); d.textContent = "⚠ " + msg + "  ✕";
    d.style.cssText = "position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;background:#fffbeb;color:#92400e;border:1px solid #f59e0b;border-radius:12px;padding:12px;font-size:13px;cursor:pointer";
    d.onclick = () => d.remove(); document.body.appendChild(d);
  }
  function params() {
    const store = window.importedFinancialData || (window.FACGImport && window.FACGImport.getData()) || { documents: {} };
    const ids = new Set(S.documents.map(d => d.id));
    return Object.values(store.documents).filter(r => ids.has(r.docId) && r.facg).sort((a, b) => a.importedAt.localeCompare(b.importedAt)).reduce((a, r) => merge(a, r.facg), {});
  }
  function syncDocs() {
    const req = indexedDB.open("FACG_Vision_DB", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("documents", { keyPath: "id" });
    req.onsuccess = () => {
      const all = req.result.transaction("documents").objectStore("documents").getAll();
      all.onsuccess = () => { S.documents = all.result.map(d => ({ id: d.id, name: d.name, size: d.size })); S.extractedParams = params(); req.result.close(); window.facgSave(); };
    };
  }
  window.facgSubscribe(() => {
    const n = S.documents.length, label = n + " document" + (n > 1 ? "s" : "");
    const c = document.getElementById("docCount"); if (c) c.textContent = label;
    const link = [...document.querySelectorAll("#sidebar a, #sidebar button")].find(e => /document/i.test(e.textContent));
    if (link) { let b = link.querySelector(".facg-n"); if (!b) { b = document.createElement("span"); b.className = "facg-n ml-auto text-[11px] font-bold"; link.appendChild(b); } b.textContent = n; }
  });
  document.addEventListener("facg:docs-changed", syncDocs);
  document.addEventListener("facg:imported-data-changed", syncDocs);
  window.addEventListener("load", () => setTimeout(syncDocs, 300));
})();
