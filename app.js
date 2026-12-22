/* FACG-Vision — Moteur applicatif principal */
(function () {
    "use strict";
    const $  = (s, c) => (c || document).querySelector(s);
    const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

    /* ---------- Références DOM de l'App ---------- */
    const authContainer = $("#authContainer");
    const appContainer  = $("#appContainer");
    const sidebar   = $("#sidebar");
    const overlay   = $("#sidebarOverlay");
    const pageTitle = $("#pageTitle");
    const form      = $("#empruntForm");
    const montant   = $("#montant");
    const devise    = $("#devise");
    const prix      = $("#prix");
    const titres    = $("#titres");
    const nominalHint = $("#nominalHint");
    const maturite    = $("#maturite");
    const jouissance  = $("#jouissance");
    const echeance    = $("#echeance");
    const toasts    = $("#toasts");

    /* ---------- Formatage FR ---------- */
    const nf = new Intl.NumberFormat("fr-FR");
    const dfmtUTC = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    const dfmtLocal = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const timeHM = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const digits = s => String(s == null ? "" : s).replace(/[^\d]/g, "");
    const dash = v => { const s = String(v == null ? "" : v).trim(); return s || "—"; };
    const frDec = v => { const s = dash(v); return s === "—" ? "—" : s.replace(".", ","); };
    const frDate = iso => { if (!iso) return "—"; const d = new Date(iso + "T00:00:00Z"); return isNaN(d) ? "—" : dfmtUTC.format(d); };
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

    /* ---------- Notifications (toasts) ---------- */
    const toastConf = {
      success: { i: "fa-circle-check",         c: "text-emerald-500", b: "border-l-emerald-500", t: "Succès" },
      info:    { i: "fa-circle-info",          c: "text-blue-600",    b: "border-l-blue-600",    t: "Information" },
      warning: { i: "fa-triangle-exclamation", c: "text-amber-500",   b: "border-l-amber-500",   t: "Attention" },
      error:   { i: "fa-circle-xmark",         c: "text-red-500",     b: "border-l-red-500",     t: "Erreur" }
    };
    function hideToast(el) {
      if (!el.isConnected || el.classList.contains("hide")) return;
      el.classList.add("hide");
      el.addEventListener("animationend", () => el.remove(), { once: true });
    }
    function showToast(msg, type) {
      type = type || "success";
      const cf = toastConf[type] || toastConf.info;
      const el = document.createElement("div");
      el.className = "toast border-l-4 " + cf.b;
      el.setAttribute("role", "status");

      const ic = document.createElement("i");
      ic.className = "fa-solid " + cf.i + " " + cf.c + " mt-0.5";
      ic.setAttribute("aria-hidden", "true");

      const box = document.createElement("div");
      box.className = "flex-1 min-w-0";
      const tt = document.createElement("p");
      tt.className = "text-[11px] font-bold uppercase tracking-wider text-slate-400";
      tt.textContent = cf.t;
      const tx = document.createElement("p");
      tx.className = "text-sm text-slate-700 leading-snug break-words";
      tx.textContent = msg;
      box.append(tt, tx);

      const x = document.createElement("button");
      x.className = "text-slate-300 hover:text-slate-500 transition";
      x.setAttribute("aria-label", "Fermer la notification");
      x.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
      x.addEventListener("click", () => hideToast(el));

      el.append(ic, box, x);
      toasts.appendChild(el);
      setTimeout(() => hideToast(el), 4000);
    }

    /* ════════════════════════════════════════════════════════════════
       AUTHENTIFICATION STRICTE — ACCÈS LIMITÉ À UN COMPTE UNIQUE (v2.2)
       ────────────────────────────────────────────────────────────────
       Identifiants uniques et exclusifs de la plateforme :
         · Email        : Facgvision@entreprise.com
         · Mot de passe : Azerty45@@@
       Toute autre combinaison bloque totalement l'accès : le tableau
       de bord reste masqué et le message d'erreur rouge s'affiche.

       ⚠ Note de sécurité : contrôle effectué côté client à des fins de
       démonstration. En production, la vérification DOIT être réalisée
       par un serveur (session, mot de passe haché, HTTPS) — jamais en
       JavaScript lisible dans le code source.
       ════════════════════════════════════════════════════════════════ */
    /* ── v2.4 : DEUX COMPTES, UN PAR ESPACE ──────────────────────────
       · Espace Émetteur       : Facgvision@entreprise.com / Azerty45@@@
       · Espace Administrateur : admin@facg-vision.com     / Admin45@@@
       · Espace Souscripteur   : souscripteur@facg-vision.com / Souscr45@@@
       Les identifiants ne sont valables QUE pour l'espace sélectionné sur
       l'écran de connexion ; ils sont comparés exactement (casse comprise). */
    const ACCOUNTS = {
      emetteur:     { email: "Facgvision@entreprise.com",     password: "Azerty45@@@" },
      admin:        { email: "admin@facg-vision.com",         password: "Admin45@@@" },
      souscripteur: { email: "souscripteur@facg-vision.com",  password: "Souscr45@@@" }   /* v2.8 : Investisseur / Banque d'affaires */
    };
    const SOCIETE_EMETTEUR = "OCP SA";   // société rattachée au compte Émetteur
    let currentRole = null;              // "emetteur" | "admin" | null (déconnecté)

    const loginForm     = $("#loginForm");
    const loginEmail    = $("#loginEmail");
    const loginPassword = $("#loginPassword");
    const loginError    = $("#loginError");
    const tabLogin      = $("#tabLogin");
    const tabSignup     = $("#tabSignup");
    const signupForm    = $("#signupForm");

    /* Sélecteur d'espace (écran de connexion uniquement) */
    const SPACE_HINTS = {
      emetteur: "Saisissez vos émissions, générez vos documents et suivez vos demandes auprès de l'Administration.",
      admin: "Supervisez l'ensemble des sociétés émettrices, traitez les demandes d'émission et configurez l'IA.",
      souscripteur: "Consultez les résultats de l'émetteur, choisissez le nombre de tranches et comparez les scénarios de souscription."
    };
    const selectedSpace = () => { const r = $('input[name="espace"]:checked'); return r ? r.value : "emetteur"; };
    function updateSpaceHint() {
      $("#espaceHint span").textContent = SPACE_HINTS[selectedSpace()];
      loginError.classList.add("hidden");
    }
    $$('input[name="espace"]').forEach(r => r.addEventListener("change", updateSpaceHint));
    updateSpaceHint();

    /* Échec de connexion : message rouge + secousse sobre + retour focus e-mail */
    function showLoginError() {
      loginError.classList.remove("hidden");
      loginPassword.value = "";             // hygiène : le mot de passe n'est jamais conservé
      loginForm.classList.remove("auth-shake");
      void loginForm.offsetWidth;           // reflow : permet de relancer l'animation
      loginForm.classList.add("auth-shake");
      loginEmail.focus();
    }

    /* Dès que l'utilisateur corrige sa saisie, le message d'erreur disparaît */
    loginEmail.addEventListener("input", () => loginError.classList.add("hidden"));
    loginPassword.addEventListener("input", () => loginError.classList.add("hidden"));

    /* Interception de la soumission — e.preventDefault() : aucune navigation
       native, seul le contrôle exact des identifiants décide de la suite. */
    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();

      /* Comparaison exacte (sensible à la casse) :
         - e-mail : comparé après retrait des espaces accidentels de saisie ;
         - mot de passe : comparé caractère par caractère, sans modification. */
      const role    = selectedSpace();
      const acc     = ACCOUNTS[role] || ACCOUNTS.emetteur;
      const emailOk = loginEmail.value.trim() === acc.email;
      const passOk  = loginPassword.value === acc.password;

      if (emailOk && passOk) {
        /* ✔ Identifiants valides → accès autorisé + redirection vers le tableau de bord */
        loginError.classList.add("hidden");
        enterSpace(role);                       /* v2.4 : rôle + périmètre de données AVANT tout rendu */
        authContainer.classList.add("hidden");
        appContainer.classList.remove("hidden");
        window.scrollTo(0, 0);
        initDashboard();
        afterLogin();
      } else {
        /* ✘ Identifiants invalides → accès totalement bloqué au site */
        showLoginError();
      }
    });

    /* ---------- Onglets « Se connecter » / « Inscription » ----------
       Navigation par onglets conservée à l'identique (design d'origine) :
       la bascule affiche le formulaire correspondant et masque l'autre. */
    tabLogin.addEventListener("click", () => {
      tabLogin.className = "flex-1 pb-3 text-sm font-bold text-blue-700 border-b-2 border-blue-700 transition";
      tabSignup.className = "flex-1 pb-3 text-sm font-semibold text-slate-400 border-b-2 border-transparent hover:text-navy-700 transition";
      loginForm.classList.remove("hidden");
      signupForm.classList.add("hidden");
      loginError.classList.add("hidden");   // le message d'erreur ne persiste pas entre onglets
    });

    tabSignup.addEventListener("click", () => {
      tabSignup.className = "flex-1 pb-3 text-sm font-bold text-blue-700 border-b-2 border-blue-700 transition";
      tabLogin.className = "flex-1 pb-3 text-sm font-semibold text-slate-400 border-b-2 border-transparent hover:text-navy-700 transition";
      signupForm.classList.remove("hidden");
      loginForm.classList.add("hidden");
      loginError.classList.add("hidden");
    });

    /* Politique mono-compte (v2.2) : la structure d'inscription est conservée
       telle quelle pour le design, mais la création de compte reste désactivée —
       aucune soumission du formulaire d'inscription n'ouvre l'accès au site. */
    signupForm.addEventListener("submit", (e) => {
      e.preventDefault();
      showToast("L'inscription est désactivée : l'accès est strictement limité aux comptes autorisés.", "warning");
    });

    /* ---------- Sidebar ---------- */
    function openSidebar() {
      sidebar.classList.remove("-translate-x-full");
      overlay.classList.remove("hidden");
      document.body.classList.add("overflow-hidden");
    }
    function closeSidebar() {
      sidebar.classList.add("-translate-x-full");
      overlay.classList.add("hidden");
      document.body.classList.remove("overflow-hidden");
    }
    $("#btnMenu").addEventListener("click", openSidebar);
    $("#btnCloseSidebar").addEventListener("click", closeSidebar);
    overlay.addEventListener("click", closeSidebar);

    const navLinks = $$(".nav-link");
    function setActive(link) {
      navLinks.forEach(l => { l.classList.remove("active"); l.removeAttribute("aria-current"); });
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    }
    navLinks.forEach(a => a.addEventListener("click", () => {
      setActive(a);
      pageTitle.textContent = a.dataset.title || "Tableau de bord";
      closeSidebar();
    }));

    /* ---------- Menu profil & Déconnexion ---------- */
    const profileBtn = $("#profileBtn");
    const profileMenu = $("#profileMenu");
    profileBtn.addEventListener("click", e => { e.stopPropagation(); profileMenu.classList.toggle("hidden"); });
    document.addEventListener("click", e => {
      if (!profileMenu.classList.contains("hidden") && !profileMenu.contains(e.target) && !profileBtn.contains(e.target)) {
        profileMenu.classList.add("hidden");
      }
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") { profileMenu.classList.add("hidden"); closeSidebar(); closeApiModal(); closePreviewModal(); }
    });

    $("#btnLogout").addEventListener("click", () => {
      appContainer.classList.add("hidden");
      authContainer.classList.remove("hidden");
      profileMenu.classList.add("hidden");
      leaveSpace();                            /* v2.4 : ferme la modale API, efface le rôle et les vues sensibles */
      loginForm.reset();
      signupForm.reset();
      updateSpaceHint();                       /* le sélecteur repart sur « Espace Émetteur » */
      loginError.classList.add("hidden");      // le message d'erreur repart masqué
      window.scrollTo(0, 0);
      showToast("Déconnexion réussie.", "info");
    });

    /* ---------- Liens « à venir » ---------- */
    $$("[data-toast]").forEach(el => el.addEventListener("click", e => {
      if (el.tagName === "A") e.preventDefault();
      showToast(el.dataset.toast, "info");
    }));

    /* ---------- Montant formaté ---------- */
    function setMontant(raw) {
      montant.dataset.raw = raw || "";
      montant.value = raw ? nf.format(Number(raw)) : "";
    }
    setMontant("1000000000");
    montant.addEventListener("input", () => { setMontant(digits(montant.value)); updateNominal(); });

    /* ---------- Devise ---------- */
    function syncDevise() { $$("[data-devise-suffix]").forEach(s => { s.textContent = devise.value; }); }
    devise.addEventListener("change", () => { syncDevise(); updateNominal(); });

    /* ---------- Valeur nominale calculée ---------- */
    function updateNominal() {
      const m = Number(montant.dataset.raw || 0);
      const t = Number(titres.value || 0);
      if (m > 0 && t > 0) {
        nominalHint.innerHTML = '<i class="fa-solid fa-circle-check text-emerald-500" aria-hidden="true"></i>Valeur nominale calculée : <strong class="text-navy-800">' + nf.format(Math.round(m / t)) + " " + devise.value + "</strong>";
      } else {
        nominalHint.innerHTML = '<i class="fa-solid fa-circle-info text-slate-400" aria-hidden="true"></i>Renseignez le montant et le nombre de titres.';
      }
    }

    /* ---------- Échéance automatique ---------- */
    function updateEcheance() {
      if (!jouissance.value) return;
      const n = Math.max(0, parseInt(maturite.value || "0", 10) || 0);
      const p = jouissance.value.split("-").map(Number);
      echeance.value = (p[0] + n) + "-" + String(p[1]).padStart(2, "0") + "-" + String(p[2]).padStart(2, "0");
    }

    /* ---------- Identifiant de l'opération : Code ISIN / Numéro d'ICE ---------- */
    const ID_META = {
      isin: { label: "Code ISIN",    ph: "MA0000282024",    max: 12, hint: "Format ISO 6166 — 12 caractères" },
      ice:  { label: "Numéro d'ICE", ph: "001234567000012", max: 15, hint: "Identifiant Commun de l'Entreprise — 15 chiffres" }
    };
    const idStore = { isin: $("#isin").value, ice: "" };   /* une valeur mémorisée par type d'identifiant */
    let trSel = "global";   /* tranche sélectionnée (import d'une émission à tranches) */
    let formCustom = false;   /* false = valeurs d'origine intactes ; true = l'opération repose sur un import / une modification */
    function idType() { const r = $('input[name="idType"]:checked'); return r && r.value === "ice" ? "ice" : "isin"; }
    function idLabel() { return ID_META[idType()].label; }
    function renderIdField() {
      const t = idType(), m = ID_META[t], el = $("#isin");
      $("#idLabelText").textContent = m.label;
      $("#idHintText").textContent = m.hint;
      el.maxLength = m.max; el.placeholder = m.ph;
      el.value = idStore[t] || "";
    }
    function setIdType(t) { const r = $('input[name="idType"][value="' + (t === "ice" ? "ice" : "isin") + '"]'); if (r) r.checked = true; renderIdField(); }
    function cleanIce(v) {
      const m = String(v == null ? "" : v).match(/(?:^|[^\d])(\d(?:[ \u00a0.\-]?\d){14})(?!\d)/);
      if (!m) return null;
      const d = m[1].replace(/\D/g, "");
      return d.length === 15 ? d : null;
    }
    $("#isin").addEventListener("input", e => {
      if (idType() === "ice") { const v = e.target.value.replace(/\D/g, "").slice(0, 15); if (v !== e.target.value) e.target.value = v; }
      idStore[idType()] = e.target.value;
    });
    $$('input[name="idType"]').forEach(r => r.addEventListener("change", renderIdField));

    /* Efface les anciennes valeurs pré-remplies de l'emprunt (l'émetteur, le secteur et le signataire sont conservés) */
    function wipeEmpruntFields(keepEl) {
      const k = keepEl || null;
      ["intitule", "prix", "titres", "taux", "maturite", "jouissance", "echeance"].forEach(id => { const el = $("#" + id); if (el && el !== k) el.value = ""; });
      if (k !== montant) setMontant("");
      idStore.isin = ""; idStore.ice = "";
      if (k !== $("#isin")) $("#isin").value = "";
      if (k !== devise) { devise.value = "MAD"; syncDevise(); }
      if (!(k && k.name === "typeTaux")) { const r = $('input[name="typeTaux"][value="fixe"]'); if (r) r.checked = true; }
      if (k !== $("#frequence")) $("#frequence").value = "Annuelle";
      /* l'ancien communiqué généré ne correspond plus aux données */
      const ai = $("#aiGeneratedBody"); if (ai) { ai.classList.add("hidden"); ai.innerHTML = ""; }
      const sk = $("#previewSkeleton"); if (sk) sk.classList.remove("hidden");
    }
    function warnMissingFields(soft) {
      const miss = [["montant", "montant"], ["titres", "nombre de titres"], ["prix", "prix d'émission"], ["taux", "taux nominal"], ["maturite", "maturité"], ["jouissance", "date de jouissance"]]
        .filter(p => !String(p[0] === "montant" ? (montant.dataset.raw || "") : $("#" + p[0]).value).trim()).map(p => p[1]);
      if (miss.length) showToast((soft ? "Données importées — à compléter manuellement : " : "Anciennes valeurs de l'emprunt remplacées — à compléter : ") + miss.join(", ") + ".", "warning");
    }
    /* Première modification manuelle (même minimale) : l'opération ne repose plus que sur les valeurs saisies */
    const USER_EDIT_IDS = ["intitule", "emetteur", "isin", "secteur", "montant", "devise", "prix", "titres", "taux", "maturite", "jouissance", "echeance", "frequence"];
    function onUserFormEdit(e) {
      if (!e.isTrusted || formCustom || currentRole !== "emetteur" || emitterLocked()) return;
      const t = e.target;
      if (!t || !(USER_EDIT_IDS.indexOf(t.id) > -1 || t.name === "typeTaux" || t.name === "idType")) return;
      formCustom = true;
      wipeEmpruntFields(t);
    }
    form.addEventListener("input", onUserFormEdit, true);
    form.addEventListener("change", onUserFormEdit, true);

    /* ---------- Aperçu du communiqué ---------- */
    function setTok(cls, v) { $$(".tok-" + cls).forEach(el => { el.textContent = v; }); }
    function updatePreview() {
      const issuer = ($("#emetteur").value || "").trim() || "L'Émetteur";
      const m = Number(montant.dataset.raw || 0);
      const t = Number(titres.value || 0);
      const rt = $('input[name="typeTaux"]:checked');
      setTok("issuer", issuer);
      setTok("montant", m > 0 ? nf.format(m) : "—");
      setTok("devise", devise.value || "—");
      setTok("titres", t > 0 ? nf.format(t) : "—");
      setTok("nominal", (m > 0 && t > 0) ? nf.format(Math.round(m / t)) : "—");
      setTok("prix", frDec(prix.value));
      setTok("tauxtype", rt ? rt.value : "—");
      setTok("taux", frDec($("#taux").value));
      setTok("maturite", dash(maturite.value));
      setTok("jouissance", frDate(jouissance.value));
      setTok("echeance", frDate(echeance.value));
      setTok("isin", dash(($("#isin").value || "").toUpperCase()));
      setTok("idlabel", idType() === "ice" ? "numéro d'ICE" : "code ISIN");
      const secT = ($("#secteur").value || "").trim();
      setTok("secteurtxt", secT ? " (secteur d'activité : " + secT + ")" : "");
      setTok("signataire", dash($("#signataire").value));
      const now = dfmtLocal.format(new Date());
      $("#prevDate").textContent = "Casablanca, le " + now;
      $("#todayLabel").textContent = cap(now);
      scnRenderCommunique();   /* Étape 2 : référence, tranches, annexe et mentions du scénario retenu */
    }

    /* ---------- Badges & statut ---------- */
    const badgeDraft = "badge-chip bg-amber-50 text-amber-700 ring-1 ring-amber-200";
    const badgeSaved = "badge-chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
    function setBadge(el, html, cls) { el.className = cls; el.innerHTML = html; }
    function setGenDot(color, text) {
      const map = { amber: "bg-amber-500", emerald: "bg-emerald-500", blue: "bg-blue-600", slate: "bg-slate-400" };
      $("#genDot").className = "w-2 h-2 rounded-full shrink-0 " + (map[color] || map.slate);
      $("#genText").textContent = text;
    }

    /* ================================================================
       MODULE API IA, INDEXEDDB (FICHIERS), GÉNÉRATION IA & EXPORT PDF
       ================================================================ */
    const API_STORAGE_KEY  = "facg_api_config_v1";
    const FORM_STORAGE_KEY = "facg_emprunt_form_v1";
    const DEL_DEMO_KEY     = "facg_deleted_demo_docs_v1";

    const API_PRESETS = {
      zai:    { endpoint: "https://api.z.ai/api/paas/v4/chat/completions", model: "glm-4.5-flash" },
      openai: { endpoint: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" },
      gemini: { endpoint: "https://generativelanguage.googleapis.com/v1beta/models", model: "gemini-3.5-flash-lite" },
      custom: { endpoint: "", model: "" }
    };

    /* Configure PDF.js worker if available */
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }

    function getApiConfig() {
      try {
        const raw = localStorage.getItem(API_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      } catch (_) {}
      return { provider: "zai", endpoint: API_PRESETS.zai.endpoint, model: API_PRESETS.zai.model, apiKey: "" };
    }

    function saveApiConfig(cfg) {
      localStorage.setItem(API_STORAGE_KEY, JSON.stringify(cfg));
      updateApiStatusIndicator();
    }

    function updateApiStatusIndicator() {
      const cfg = getApiConfig();
      const dot = $("#apiStatusDot");
      const lbl = $("#apiStatusLabel");
      if (!dot || !lbl) return;
      if (cfg.apiKey && cfg.endpoint) {
        dot.className = "w-2 h-2 rounded-full bg-emerald-500";
        lbl.textContent = "API Connectée";
      } else {
        dot.className = "w-2 h-2 rounded-full bg-amber-500";
        lbl.textContent = "Configurer API";
      }
    }

    /* Appel IA : API Native Gemini (clés AQ. et AIza) + OpenAI-compatible (Z.AI, OpenAI, Groq...) */
    /* v2.4 — Message « IA non configurée » adapté à l'espace : l'émetteur ne voit jamais de référence à la clé */
    function aiMissingMessage() {
      return currentRole === "admin"
        ? "Veuillez configurer votre clé API dans Paramètres."
        : "Le service IA n'est pas encore activé par l'Administration. Veuillez la contacter.";
    }
    const AI_GENERIC_ERROR = "Le service IA est momentanément indisponible. Veuillez réessayer ou contacter l'Administration.";

    /* Enveloppe : l'administrateur voit les erreurs techniques complètes ; l'émetteur, un message neutre. */
    async function callAiApi(messages, maxTokens) {
      try {
        return await callAiApiRaw(messages, maxTokens);
      } catch (err) {
        if (currentRole === "admin") throw err;
        throw new Error(err && err.message === aiMissingMessage() ? err.message : AI_GENERIC_ERROR);
      }
    }

    async function callAiApiRaw(messages, maxTokens) {
      const cfg = getApiConfig();
      if (!cfg.apiKey || !cfg.endpoint) {
        openApiModal();
        throw new Error(aiMissingMessage());
      }

      const apiKey = cfg.apiKey.trim();
      const isGemini = cfg.provider === "gemini" || cfg.endpoint.includes("generativelanguage.googleapis.com");

      if (isGemini) {
        const modelName = (cfg.model || "gemini-3.5-flash-lite").trim().replace(/^models\//, "");
        const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent";

        const systemParts = [];
        const contents = [];
        for (const m of messages) {
          if (m.role === "system") {
            systemParts.push({ text: m.content });
          } else {
            contents.push({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }]
            });
          }
        }

        const payload = {
          contents: contents,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: maxTokens || 1800
          }
        };
        if (systemParts.length) {
          payload.systemInstruction = { parts: systemParts };
        }

        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify(payload)
        });

        if (!res.ok) {
          let errDetail = "HTTP " + res.status;
          try {
            const errJson = await res.json();
            errDetail = (errJson.error && errJson.error.message) || errJson.message || errDetail;
          } catch (_) {}
          throw new Error("Erreur API : " + errDetail);
        }

        const data = await res.json();
        const content = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts.map(p => p.text || "").join("");
        if (!content) throw new Error("Réponse vide renvoyée par Gemini.");
        return content;
      }

      const res = await fetch(cfg.endpoint.trim(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + apiKey
        },
        body: JSON.stringify({
          model: (cfg.model || "glm-4.5-flash").trim(),
          messages: messages,
          temperature: 0.3,
          max_tokens: maxTokens || 1800
        })
      });
      if (!res.ok) {
        let errDetail = "HTTP " + res.status;
        try {
          const errJson = await res.json();
          errDetail = (errJson.error && errJson.error.message) || errJson.message || errDetail;
        } catch (_) {}
        throw new Error("Erreur API : " + errDetail);
      }
      const data = await res.json();
      const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!content) throw new Error("Réponse vide renvoyée par l'API.");
      return content;
    }

    /* ---------- Modale Paramètres API ---------- */
    const apiModal       = $("#apiModal");
    const apiConfigForm  = $("#apiConfigForm");
    const apiProvider    = $("#apiProvider");
    const apiEndpoint    = $("#apiEndpoint");
    const apiModel       = $("#apiModel");
    const apiKeyInput    = $("#apiKey");
    const apiTestResult  = $("#apiTestResult");

    function openApiModal() {
      if (currentRole !== "admin") return;     /* v2.4 : la configuration API est strictement réservée à l'administrateur */
      const cfg = getApiConfig();
      apiProvider.value = cfg.provider || "zai";
      apiEndpoint.value = cfg.endpoint || API_PRESETS.zai.endpoint;
      apiModel.value    = cfg.model    || API_PRESETS.zai.model;
      apiKeyInput.value = cfg.apiKey   || "";
      apiTestResult.classList.add("hidden");
      apiModal.classList.remove("hidden");
      apiModal.classList.add("flex");
      profileMenu.classList.add("hidden");
      closeSidebar();
    }
    function closeApiModal() {
      apiModal.classList.add("hidden");
      apiModal.classList.remove("flex");
    }

    $$("[data-open-api-modal]").forEach(el => el.addEventListener("click", e => {
      e.preventDefault();
      openApiModal();
    }));
    $("#btnCloseApiModal").addEventListener("click", closeApiModal);
    apiModal.addEventListener("click", e => { if (e.target === apiModal) closeApiModal(); });

    apiProvider.addEventListener("change", () => {
      const p = API_PRESETS[apiProvider.value];
      if (p && apiProvider.value !== "custom") {
        apiEndpoint.value = p.endpoint;
        apiModel.value = p.model;
      }
    });

    $("#btnToggleApiKey").addEventListener("click", () => {
      const isPwd = apiKeyInput.type === "password";
      apiKeyInput.type = isPwd ? "text" : "password";
      $("#btnToggleApiKey").innerHTML = isPwd ? '<i class="fa-solid fa-eye-slash text-xs"></i>' : '<i class="fa-solid fa-eye text-xs"></i>';
    });

    $("#btnClearApi").addEventListener("click", () => {
      localStorage.removeItem(API_STORAGE_KEY);
      apiKeyInput.value = "";
      updateApiStatusIndicator();
      apiTestResult.classList.add("hidden");
      showToast("Clé API supprimée du navigateur.", "info");
    });

    apiConfigForm.addEventListener("submit", e => {
      e.preventDefault();
      saveApiConfig({
        provider: apiProvider.value,
        endpoint: apiEndpoint.value.trim(),
        model: apiModel.value.trim(),
        apiKey: apiKeyInput.value.trim()
      });
      closeApiModal();
      showToast("Configuration API enregistrée avec succès.", "success");
    });

    $("#btnTestApi").addEventListener("click", async () => {
      const btn = $("#btnTestApi");
      const oldHtml = btn.innerHTML;
      const tempCfg = {
        provider: apiProvider.value,
        endpoint: apiEndpoint.value.trim(),
        model: apiModel.value.trim(),
        apiKey: apiKeyInput.value.trim()
      };
      if (!tempCfg.apiKey || !tempCfg.endpoint) {
        apiTestResult.className = "rounded-xl px-4 py-2.5 text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200";
        apiTestResult.textContent = "Veuillez renseigner l'URL et la clé API avant de tester.";
        apiTestResult.classList.remove("hidden");
        return;
      }
      saveApiConfig(tempCfg);
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>Test en cours…';
      apiTestResult.classList.add("hidden");
      try {
        const reply = await callAiApi([{ role: "user", content: "Réponds uniquement par: OK" }], 20);
        apiTestResult.className = "rounded-xl px-4 py-2.5 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200";
        apiTestResult.textContent = "Connexion réussie ! Réponse du modèle (" + tempCfg.model + ") : " + reply.trim().slice(0, 60);
        apiTestResult.classList.remove("hidden");
        showToast("Connexion API validée.", "success");
      } catch (err) {
        apiTestResult.className = "rounded-xl px-4 py-2.5 text-xs font-medium bg-red-50 text-red-700 border border-red-200";
        apiTestResult.textContent = err.message;
        apiTestResult.classList.remove("hidden");
        showToast(err.message, "error");
      } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
      }
    });

    /* ---------- Persistance du formulaire ---------- */
    function saveFormToStorage() {
      if (currentRole === "admin" || currentRole === "souscripteur") return;   /* v2.5 : le brouillon appartient à l'émetteur */
      const rt = $('input[name="typeTaux"]:checked');
      const data = {
        intitule: $("#intitule").value,
        emetteur: $("#emetteur").value,
        isin: idStore.isin,
        ice: idStore.ice,
        idType: idType(),
        secteur: $("#secteur").value,
        custom: formCustom,
        montantRaw: montant.dataset.raw || "",
        devise: devise.value,
        prix: prix.value,
        titres: titres.value,
        typeTaux: rt ? rt.value : "fixe",
        taux: $("#taux").value,
        maturite: maturite.value,
        jouissance: jouissance.value,
        echeance: echeance.value,
        frequence: $("#frequence").value,
        signataire: $("#signataire").value,
        tranche: trSel
      };
      localStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(data));
    }

    function loadFormFromStorage() {
      try {
        const raw = localStorage.getItem(FORM_STORAGE_KEY);
        if (!raw) return;
        const d = JSON.parse(raw);
        if (d.intitule != null) $("#intitule").value = d.intitule;
        if (d.emetteur != null) $("#emetteur").value = d.emetteur;
        if (d.isin != null) idStore.isin = d.isin;
        if (d.ice != null) idStore.ice = d.ice;
        if (d.idType) setIdType(d.idType); else renderIdField();
        if (d.secteur != null) $("#secteur").value = d.secteur;
        formCustom = d.custom !== false;
        if (d.montantRaw != null) setMontant(d.montantRaw);
        if (d.devise != null) devise.value = d.devise;
        if (d.prix != null) prix.value = d.prix;
        if (d.titres != null) titres.value = d.titres;
        if (d.typeTaux) {
          const r = $('input[name="typeTaux"][value="' + d.typeTaux + '"]');
          if (r) r.checked = true;
        }
        if (d.taux != null) $("#taux").value = d.taux;
        if (d.maturite != null) maturite.value = d.maturite;
        if (d.jouissance != null) jouissance.value = d.jouissance;
        if (d.echeance != null) echeance.value = d.echeance;
        if (d.frequence != null) $("#frequence").value = d.frequence;
        if (d.signataire != null) $("#signataire").value = d.signataire;
        if (d.tranche) trSel = d.tranche;
        setBadge($("#formBadge"), '<i class="fa-solid fa-circle-check text-[9px]" aria-hidden="true"></i>Enregistrée', badgeSaved);
      } catch (_) {}
    }

    /* ---------- Formulaire ---------- */
    const onFormSync = () => { updateNominal(); updatePreview(); };
    form.addEventListener("input", onFormSync);
    form.addEventListener("change", onFormSync);
    $("#signataire").addEventListener("input", updatePreview);
    jouissance.addEventListener("change", () => { updateEcheance(); updatePreview(); });
    maturite.addEventListener("input", () => { updateEcheance(); updatePreview(); });
    echeance.addEventListener("change", updatePreview);

    form.addEventListener("submit", e => {
      e.preventDefault();
      if (denyIfLocked()) return;
      updateEcheance(); updateNominal(); updatePreview();
      saveFormToStorage();
      setBadge($("#formBadge"), '<i class="fa-solid fa-circle-check text-[9px]" aria-hidden="true"></i>Enregistrée', badgeSaved);
      if (scnRetained() && !scnMatches(formSnapshot())) scnClear("Paramètres modifiés et enregistrés : la saisie manuelle remplace le scénario retenu.");
      commitOperation();
      showToast("Opération « " + (($("#emetteur").value || "").trim() || "Émetteur") + " » enregistrée — Marché & Risques, Portefeuille, Rendement, Gestion des risques, Prévisions, Rapports et Génération de documents mis à jour.", "success");
    });

    form.addEventListener("reset", () => {
      localStorage.removeItem(FORM_STORAGE_KEY);
      setTimeout(() => {
        setMontant("");
        idStore.isin = $("#isin").value; idStore.ice = ""; setIdType("isin"); formCustom = false; trSel = "global";
        { const th = $("#tauxHint"); if (th) { th.classList.add("hidden"); th.textContent = ""; } renderTranchePanel(); }
        syncDevise();
        updateNominal();
        updatePreview();
        $("#aiGeneratedBody").classList.add("hidden");
        $("#aiGeneratedBody").innerHTML = "";
        $("#previewSkeleton").classList.remove("hidden");
        setBadge($("#formBadge"), '<i class="fa-solid fa-pen text-[9px]" aria-hidden="true"></i>Brouillon', badgeDraft);
        setBadge($("#prevBadge"), '<i class="fa-solid fa-pen text-[9px]" aria-hidden="true"></i>Brouillon', badgeDraft);
        setGenDot("amber", "Statut : prêt à générer");
        showToast("Formulaire réinitialisé.", "info");
      }, 0);
    });

    /* ---------- Génération du communiqué via IA ---------- */
    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
    }

    function formatAiTextToHtml(text) {
      const cleaned = text.replace(/```(?:html|markdown)?/gi, "").trim();
      const blocks = cleaned.split(/\n{2,}/);
      return blocks.map(b => {
        const line = b.trim();
        if (!line) return "";
        if (/^#{1,3}\s+/.test(line)) {
          return '<h5 class="font-bold text-navy-900 text-sm mt-4 mb-1 uppercase tracking-wide font-sans">' + escapeHtml(line.replace(/^#{1,3}\s+/, "")) + '</h5>';
        }
        if (line.includes("|") && line.split("\n").length >= 2) {
          const rows = line.split("\n").filter(r => r.trim() && !/^[\s|\-:]+$/.test(r));
          if (rows.length >= 2) {
            const trs = rows.map((r, idx) => {
              const cells = r.split("|").map(c => c.trim()).filter(Boolean);
              const tag = idx === 0 ? "th" : "td";
              const cls = idx === 0 ? "px-2 py-1.5 bg-navy-50 text-navy-900 font-bold text-left border border-slate-200" : "px-2 py-1 border border-slate-200";
              return "<tr>" + cells.map(c => "<" + tag + ' class="' + cls + '">' + escapeHtml(c) + "</" + tag + ">").join("") + "</tr>";
            }).join("");
            return '<div class="overflow-x-auto my-3"><table class="w-full text-[11px] font-sans border-collapse">' + trs + "</table></div>";
          }
        }
        return '<p class="leading-relaxed">' + escapeHtml(line).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>") + "</p>";
      }).join("");
    }

    const genBtn = $("#btnGenerate");
    const genBtnHTML = genBtn.innerHTML;
    genBtn.addEventListener("click", async () => {
      if (!form.checkValidity()) {
        form.reportValidity();
        showToast("Veuillez compléter les champs obligatoires du formulaire.", "warning");
        return;
      }
      const cfg = getApiConfig();
      if (!cfg.apiKey) {
        showToast(currentRole === "admin" ? "Veuillez d'abord saisir votre clé API dans Paramètres." : aiMissingMessage(), "warning");
        openApiModal();
        return;
      }

      genBtn.disabled = true;
      genBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>Rédaction IA en cours…';
      setGenDot("amber", "Génération IA en cours…");

      const rt = $('input[name="typeTaux"]:checked');
      const m = Number(montant.dataset.raw || 0);
      const t = Number(titres.value || 0);
      const nominal = (m > 0 && t > 0) ? Math.round(m / t) : 0;

      const options = [];
      if ($("#optAmmc").checked)   options.push("Inclure les mentions légales obligatoires de l'AMMC (Autorité Marocaine du Marché des Capitaux) et avertissement réglementaire.");
      if ($("#optLogo").checked)   options.push("Mentionner l'en-tête institutionnel de l'émetteur.");
      if ($("#optAmort").checked)  options.push("Inclure un tableau synthétique d'amortissement annuel en format Markdown (Année | Capital Restant | Coupon | Amortissement | Annuité) sur la durée de l'emprunt.");
      if ($("#optBourse").checked) options.push("Inclure une clause précisant la demande d'admission et la transmission à la Bourse de Casablanca.");

      const prompt = [
        "Tu es un expert en marchés de capitaux marocains (AMMC / Bourse de Casablanca).",
        "Rédige uniquement la suite officielle d'un communiqué de presse institutionnel en français pour l'émission obligataire suivante (les 2 premiers paragraphes d'introduction sont déjà rédigés, ne les répète pas) :",
        "- Intitulé : " + $("#intitule").value,
        "- Émetteur : " + $("#emetteur").value,
        "- " + idLabel() + " : " + $("#isin").value,
        "- Secteur d'activité : " + ($("#secteur").value || "—"),
        "- Montant : " + nf.format(m) + " " + devise.value,
        "- Nombre de titres : " + nf.format(t) + " (Valeur nominale : " + nf.format(nominal) + " " + devise.value + ")",
        "- Prix d'émission : " + prix.value + " %",
        "- Type de taux : " + (rt ? rt.value : "fixe") + " à " + $("#taux").value + " %",
        "- Maturité : " + maturite.value + " ans (Jouissance : " + frDate(jouissance.value) + " — Échéance : " + frDate(echeance.value) + ")",
        "- Fréquence des coupons : " + $("#frequence").value,
        "- Signataire : " + $("#signataire").value,
        "Options demandées : " + (options.length ? options.join(" ") : "Format standard synthétique."),
        "Structure la réponse avec des titres clairs (Objectifs de l'opération, Caractéristiques principales, Modalités de souscription et de règlement-livraison, Mentions légales AMMC). Reste concis, institutionnel et professionnel."
      ].join("\n");

      try {
        const aiReply = await callAiApi([
          { role: "system", content: "Tu es un directeur juridique et financier spécialiste des émissions obligataires au Maroc (AMMC)." },
          { role: "user", content: prompt }
        ], 2000);

        updatePreview();
        $("#previewSkeleton").classList.add("hidden");
        $("#aiGeneratedBody").innerHTML = formatAiTextToHtml(aiReply);
        $("#aiGeneratedBody").classList.remove("hidden");
        setBadge($("#prevBadge"), '<i class="fa-solid fa-circle-check text-[9px]" aria-hidden="true"></i>Généré par IA', badgeSaved);
        setGenDot("emerald", "Communiqué généré par IA à " + timeHM() + " — prêt pour export PDF");
        showToast("Communiqué de presse généré avec succès par l'IA.", "success");
      } catch (err) {
        setGenDot("amber", currentRole === "admin" ? "Échec de génération : vérifiez votre clé API" : "Échec de génération : service IA momentanément indisponible");
        showToast(err.message, "error");
      } finally {
        genBtn.disabled = false;
        genBtn.innerHTML = genBtnHTML;
      }
    });

    /* ---------- Correctif cadrage PDF (html2pdf.js) ----------
       html2pdf place son conteneur de rendu avec « left:0; right:0; margin:auto », donc
       CENTRÉ dans la fenêtre réelle : sur une fenêtre large, il se trouve à (largeur − 733 px) / 2
       du bord gauche. Or html2canvas rend ce conteneur dans un cadre de 720 px (windowWidth)
       où il est collé à gauche : le décalage est reporté sur le canevas et la partie gauche du
       document est tronquée (le reste de la page restant blanc). On épingle donc le conteneur
       à gauche pendant l'export, ce qui rend le cadrage indépendant de la taille/du zoom de la fenêtre. */
    function pdfPinContainer() {
      const st = document.createElement("style");
      st.id = "facgPdfPin";
      st.textContent = ".html2pdf__overlay{left:0 !important;}" +
        ".html2pdf__container{left:0 !important;right:auto !important;margin:0 !important;}";
      document.head.appendChild(st);
      return () => st.remove();
    }

    /* ---------- Export PDF réel (html2pdf.js — corrigé anti-pages blanches) ---------- */
    $("#btnExportPdf").addEventListener("click", async () => {
      if (denyIfLocked()) return;
      const paper = $("#previewPaper");
      const issuerSlug = ($("#emetteur").value || "Emetteur").trim().replace(/[^a-zA-Z0-9]+/g, "_");
      const isinSlug   = ($("#isin").value || "ISIN").trim().replace(/[^a-zA-Z0-9]+/g, "_");
      const filename   = "Communique_CP_" + issuerSlug + "_" + isinSlug + ".pdf";

      if (typeof window.html2pdf !== "function") {
        showToast("Librairie PDF en cours de chargement, ouverture de l'impression…", "info");
        window.print();
        return;
      }
      showToast("Génération du fichier PDF en cours…", "info");

      /* Cloner le document dans un conteneur propre en haut de page (évite le bug
         html2canvas lié au scroll et aux ancêtres avec transform / will-change) */
      const wrapper = document.createElement("div");
      wrapper.style.cssText = "position:absolute;top:0;left:0;width:720px;background:#ffffff;z-index:99999;pointer-events:none;";
      const clone = paper.cloneNode(true);
      clone.style.cssText = "margin:0;max-width:none;width:100%;box-shadow:none;border:none;background:#ffffff;color:#1e293b;";
      wrapper.appendChild(clone);
      document.body.appendChild(wrapper);

      const savedScrollY = window.scrollY;
      const savedScrollX = window.scrollX;
      window.scrollTo(0, 0);
      const unpinPdf = pdfPinContainer();

      try {
        await window.html2pdf().set({
          margin: [10, 10, 10, 10],
          filename: filename,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
            scrollX: 0,
            scrollY: 0,
            windowWidth: 720
          },
          pagebreak: { mode: ["css", "legacy"] },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
        }).from(clone).save();
        setGenDot("blue", "Export PDF réalisé à " + timeHM());
        showToast(filename + " téléchargé avec succès.", "success");
      } catch (err) {
        showToast("Erreur lors de l'export PDF : " + err.message, "error");
      } finally {
        unpinPdf();
        wrapper.remove();
        window.scrollTo(savedScrollX, savedScrollY);
      }
    });

    $("#btnRefreshPreview").addEventListener("click", () => {
      updatePreview();
      showToast("Aperçu actualisé à partir du formulaire.", "info");
    });

    /* ================================================================
       RÉFÉRENTIEL DOCUMENTAIRE (INDEXEDDB + UPLOAD RÉEL + ANALYSE IA)
       ================================================================ */
    const DB_NAME = "FACG_Vision_DB";
    const DB_STORE = "documents";

    function openDocsDB() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error("IndexedDB non supporté"));
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = e => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(DB_STORE)) {
            db.createObjectStore(DB_STORE, { keyPath: "id" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    async function dbPutDoc(doc) {
      const db = await openDocsDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).put(doc);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    async function dbGetAllDocs() {
      const db = await openDocsDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    }

    async function dbGetDoc(id) {
      const db = await openDocsDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).get(id);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    async function dbDeleteDoc(id) {
      setTimeout(() => document.dispatchEvent(new Event("facg:docs-changed")), 400);
      const db = await openDocsDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    function formatBytes(bytes) {
      if (bytes < 1024) return bytes + " o";
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " Ko";
      return (bytes / (1024 * 1024)).toFixed(1).replace(".", ",") + " Mo";
    }

    function fileIconMeta(filename) {
      const ext = (filename.split(".").pop() || "").toLowerCase();
      if (ext === "pdf")  return { cls: "bg-red-50 text-red-500 ring-red-200/60", icon: "fa-file-pdf", type: "Document PDF" };
      if (ext === "doc" || ext === "docx") return { cls: "bg-blue-50 text-blue-600 ring-blue-200/60", icon: "fa-file-word", type: "Document Word" };
      if (ext === "json") return { cls: "bg-amber-50 text-amber-600 ring-amber-200/60", icon: "fa-file-code", type: "Données JSON" };
      if (ext === "txt") return { cls: "bg-slate-100 text-slate-600 ring-slate-200/60", icon: "fa-file-lines", type: "Texte" };
      if (["png", "jpg", "jpeg", "webp", "bmp", "gif"].indexOf(ext) > -1) return { cls: "bg-violet-50 text-violet-600 ring-violet-200/60", icon: "fa-file-image", type: "Image (OCR)" };
      if (ext === "xls" || ext === "xlsx" || ext === "csv") return { cls: "bg-emerald-50 text-emerald-600 ring-emerald-200/60", icon: "fa-file-excel", type: "Tableur" };
      return { cls: "bg-slate-100 text-slate-600 ring-slate-200/60", icon: "fa-file-lines", type: "Fichier" };
    }

    function refreshCount() {
      const n = $$(".doc-row").length;
      $("#docCount").textContent = n + " document" + (n > 1 ? "s" : "");
    }

    /* Extraction texte depuis un Blob (PDF via PDF.js, ou texte brut) */
    async function extractTextFromBlob(blob, filename) {
      const ext = (filename.split(".").pop() || "").toLowerCase();
      if (ext === "pdf" && window.pdfjsLib) {
        const buf = await blob.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
        let fullText = "";
        const maxPages = Math.min(pdf.numPages, 12);
        for (let p = 1; p <= maxPages; p++) {
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          fullText += content.items.map(it => it.str).join(" ") + "\n";
        }
        return fullText.trim();
      }
      return (await blob.text()).trim();
    }

    /* Analyse IA d'un fichier uploadé -> pré-remplit #empruntForm */
    async function analyzeUploadedDoc(docId, btnEl) {
      if (denyIfLocked()) return;
      if (currentRole !== "emetteur") { showToast("L'analyse IA de fichiers est réservée à l'Espace Émetteur.", "info"); return; }
      const cfg = getApiConfig();
      if (!cfg.apiKey) {
        showToast(currentRole === "admin" ? "Configurez votre clé API dans Paramètres pour analyser un fichier." : aiMissingMessage(), "warning");
        openApiModal();
        return;
      }
      const doc = await dbGetDoc(docId);
      if (!doc || !doc.blob) {
        showToast("Contenu du fichier introuvable.", "error");
        return;
      }
      const oldHtml = btnEl.innerHTML;
      btnEl.disabled = true;
      btnEl.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin text-gold-600"></i>';
      showToast("Extraction et analyse IA de « " + doc.name + " »…", "info");

      try {
        const text = await extractTextFromBlob(doc.blob, doc.name);
        if (!text || text.length < 20) {
          throw new Error("Impossible d'extraire suffisamment de texte exploitable depuis ce fichier.");
        }
        const excerpt = text.slice(0, 12000);
        const reply = await callAiApi([
          {
            role: "system",
            content: "Tu extrais les paramètres d'un emprunt obligataire depuis un document financier et réponds UNIQUEMENT en JSON valide (sans texte autour)."
          },
          {
            role: "user",
            content: 'Extrais les champs suivants au format JSON strict (mets null si absent) : {"intitule": string|null, "emetteur": string|null, "isin": string|null, "ice": string|null, "secteur": string|null, "montant": number|null, "devise": "MAD"|"USD"|"EUR"|null, "prix": number|null, "titres": number|null, "typeTaux": "fixe"|"révisable"|null, "taux": number|null, "maturite": number|null, "jouissance": "YYYY-MM-DD"|null, "frequence": "Annuelle"|"Semestrielle"|"Trimestrielle"|null}.\n\nDocument :\n' + excerpt
          }
        ], 700);

        const match = reply.match(/\{[\s\S]*\}/);
        if (!match) throw new Error("L'IA n'a pas renvoyé un format JSON exploitable.");
        const extracted = JSON.parse(match[0]);

        wipeEmpruntFields(null); formCustom = true;   /* import : les anciennes valeurs sont remplacées */
        if (extracted.intitule) $("#intitule").value = extracted.intitule;
        if (extracted.emetteur) $("#emetteur").value = extracted.emetteur;
        if (extracted.secteur)  $("#secteur").value  = String(extracted.secteur).slice(0, 120);
        if (extracted.isin)     idStore.isin = String(extracted.isin).toUpperCase().replace(/\s/g, "").slice(0, 12);
        const iceX = cleanIce(extracted.ice); if (iceX) idStore.ice = iceX;
        setIdType(iceX ? "ice" : "isin");
        if (extracted.montant)  setMontant(digits(Math.round(Number(extracted.montant))));
        if (extracted.devise && ["MAD", "USD", "EUR"].includes(extracted.devise)) { devise.value = extracted.devise; syncDevise(); }
        if (extracted.prix)     prix.value = extracted.prix;
        if (extracted.titres)   titres.value = Math.round(Number(extracted.titres));
        if (extracted.typeTaux) {
          const r = $('input[name="typeTaux"][value="' + extracted.typeTaux + '"]');
          if (r) r.checked = true;
        }
        if (extracted.taux)       $("#taux").value = extracted.taux;
        if (extracted.maturite)   maturite.value = Math.round(Number(extracted.maturite));
        if (extracted.jouissance) jouissance.value = extracted.jouissance;
        if (extracted.frequence && ["Annuelle", "Semestrielle", "Trimestrielle"].includes(extracted.frequence)) {
          $("#frequence").value = extracted.frequence;
        }

        updateEcheance();
        updateNominal();
        updatePreview();
        saveFormToStorage();
        $("#nouvel-emprunt").scrollIntoView({ behavior: "smooth" });
        showToast("Formulaire pré-rempli automatiquement depuis « " + doc.name + " » !", "success");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        btnEl.disabled = false;
        btnEl.innerHTML = oldHtml;
      }
    }

    /* Modale d'aperçu de fichier */
    const filePreviewModal = $("#filePreviewModal");
    const filePreviewBody  = $("#filePreviewBody");
    const filePreviewTitle = $("#filePreviewTitle");
    let currentPreviewUrl  = null;
    let currentPreviewDoc  = null;

    function closePreviewModal() {
      filePreviewModal.classList.add("hidden");
      filePreviewModal.classList.remove("flex");
      filePreviewBody.innerHTML = "";
      if (currentPreviewUrl) { URL.revokeObjectURL(currentPreviewUrl); currentPreviewUrl = null; }
      currentPreviewDoc = null;
    }
    $("#btnClosePreviewModal").addEventListener("click", closePreviewModal);
    filePreviewModal.addEventListener("click", e => { if (e.target === filePreviewModal) closePreviewModal(); });

    function triggerDownloadBlob(blob, filename) {
      if (denyIfLocked()) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    $("#btnPreviewDownload").addEventListener("click", () => {
      if (currentPreviewDoc && currentPreviewDoc.blob) {
        triggerDownloadBlob(currentPreviewDoc.blob, currentPreviewDoc.name);
        showToast("Téléchargement lancé : « " + currentPreviewDoc.name + " »", "success");
      }
    });

    async function openUploadedPreview(docId) {
      const doc = await dbGetDoc(docId);
      if (!doc || !doc.blob) return showToast("Fichier introuvable.", "error");
      currentPreviewDoc = doc;
      filePreviewTitle.textContent = doc.name;
      filePreviewBody.innerHTML = "";
      const ext = (doc.name.split(".").pop() || "").toLowerCase();

      if (ext === "pdf") {
        currentPreviewUrl = URL.createObjectURL(doc.blob);
        filePreviewBody.innerHTML = '<iframe src="' + currentPreviewUrl + '" class="w-full h-full rounded-lg border border-slate-200 bg-white"></iframe>';
      } else if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) {
        currentPreviewUrl = URL.createObjectURL(doc.blob);
        filePreviewBody.innerHTML = '<img src="' + currentPreviewUrl + '" class="max-h-full max-w-full rounded-lg shadow" alt="Aperçu">';
      } else if (["txt", "csv", "json", "md", "xml", "html"].includes(ext)) {
        const txt = await doc.blob.text();
        const pre = document.createElement("pre");
        pre.className = "w-full h-full overflow-auto bg-white p-5 rounded-lg border border-slate-200 text-xs font-mono text-navy-900 whitespace-pre-wrap";
        pre.textContent = txt.slice(0, 50000);
        filePreviewBody.appendChild(pre);
      } else {
        filePreviewBody.innerHTML = '<div class="text-center max-w-sm"><i class="fa-solid fa-file-arrow-down text-4xl text-navy-400 mb-3"></i><p class="text-sm font-semibold text-navy-900">' + escapeHtml(doc.name) + '</p><p class="text-xs text-slate-500 mt-1">Aperçu direct non pris en charge pour ce format. Utilisez le bouton Télécharger ci-dessus.</p></div>';
      }
      filePreviewModal.classList.remove("hidden");
      filePreviewModal.classList.add("flex");
    }

    /* ═══════════════════════════════════════════════════════════════════
       MOTEUR D'IMPORT UNIVERSEL & D'EXTRACTION FINANCIÈRE (Étape 1)
       - Lecture : CSV / TXT / JSON (direct), XLSX / XLS (SheetJS), DOCX (unzip natif),
                   PDF (PDF.js) + enrichissement IA optionnel (clé API configurée)
       - Détection de la nature du document (états de synthèse, balance, grand livre,
         tableau d'emprunts, prospectus / note d'opération)
       - Stockage : window.importedFinancialData + localStorage
         (prêt pour l'Étape 2 : branchement des modules)
       - Événement : document "facg:imported-data-changed"
       ═══════════════════════════════════════════════════════════════════ */
    const FACGImport = (function () {
      const LS_PREFIX = "facg_imported_financial_data_v1__";
      const IMG_EXT = ["png", "jpg", "jpeg", "webp", "bmp", "gif"];
      const SUPPORTED = ["pdf", "xlsx", "xls", "csv", "docx", "txt", "json"].concat(IMG_EXT);
      /* Champs « durs » : un document n'est reconnu comme source d'emprunt que s'il en apporte au moins un */
      const EMP_HARD = ["montant", "taux", "maturite", "titres", "prix", "jouissance", "echeance", "isin", "typeTaux", "frequence"];
      const hasEmpData = e => !!e && EMP_HARD.some(k => e[k] != null && e[k] !== "");
      const NATURE_LABELS = {
        etats_synthese: "États de synthèse",
        balance: "Balance générale",
        grand_livre: "Grand livre",
        tableau_emprunts: "Tableau d'emprunts",
        prospectus: "Prospectus / Note d'opération",
        inconnu: "Nature non déterminée"
      };
      const lsKey = () => LS_PREFIX + SOCIETE_EMETTEUR;
      const extOf = n => ((n || "").split(".").pop() || "").toLowerCase();
      const isSupported = n => !!n;

      /* ---------- Store ---------- */
      function emptyStore() {
        return { version: 1, issuer: SOCIETE_EMETTEUR, updatedAt: null, documents: {}, summary: { lastDocId: null, byNature: {}, emprunt: null, emprunts: [], financials: null, ratios: null, accounts: null, sources: [] } };
      }
      function loadStore() {
        try {
          const o = JSON.parse(localStorage.getItem(lsKey()) || "null");
          if (o && o.documents && o.summary) return o;
        } catch (_) {}
        return emptyStore();
      }
      let store = loadStore();
      window.importedFinancialData = store;

      function persist(silent) {
        store.updatedAt = new Date().toISOString();
        rebuildSummary();
        window.importedFinancialData = store;
        try { localStorage.setItem(lsKey(), JSON.stringify(store)); } catch (_) {}
        if (!silent) {
          try { document.dispatchEvent(new CustomEvent("facg:imported-data-changed", { detail: store })); } catch (_) {}
        }
      }

      function rebuildSummary() {
        const recs = Object.values(store.documents).filter(r => r && r.status !== "erreur").sort((a, b) => (a.importedAt || "") < (b.importedAt || "") ? -1 : 1);
        const s = { lastDocId: recs.length ? recs[recs.length - 1].docId : null, byNature: {}, emprunt: null, emprunts: [], financials: null, ratios: null, accounts: null, sources: [] };
        const map = new Map();
        recs.forEach(r => {
          (r.tags || [r.nature]).forEach(t => { s.byNature[t] = (s.byNature[t] || 0) + 1; });
          s.sources.push({ docId: r.docId, name: r.name, nature: r.nature });
          if (hasEmpData(r.emprunt)) s.emprunt = r.emprunt; /* le plus récent l'emporte */
          (r.emprunts || []).forEach(l => map.set((l.isin || l.id || l.nom || "") + "", l));
          if (r.financials && Object.values(r.financials).filter(v => typeof v === "number").length >= 3) { s.financials = r.financials; s.ratios = r.ratios || null; }
          if (r.accounts) s.accounts = r.accounts;
        });
        s.emprunts = Array.from(map.values());
        store.summary = s;
      }

      /* ---------- Utilitaires ---------- */
      const norm = s => String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'`´]/g, "'").replace(/\s+/g, " ").trim();
      const round = (v, d) => (typeof v === "number" && isFinite(v)) ? Math.round(v * Math.pow(10, d == null ? 2 : d)) / Math.pow(10, d == null ? 2 : d) : null;

      function parseNum(x) {
        if (typeof x === "number") return isFinite(x) ? x : null;
        if (x == null) return null;
        let s = String(x).trim().replace(/[٠-٩]/g, c => c.charCodeAt(0) & 15).replace(/٫/g, ".").replace(/[٬']/g, "").replace(/−/g, "-").replace(/^(MAD|EUR|USD|GBP|CHF|[$€£])\s*/i, "");
        if (!s) return null;
        let neg = false;
        if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
        s = s.replace(/[  \s]/g, "").replace(/%/g, "").replace(/(mmad|mdh|mad|dh|dirhams?|eur|usd|€|\$)$/i, "");
        if (/^-/.test(s)) { neg = !neg; s = s.slice(1); }
        if (/-$/.test(s)) { neg = !neg; s = s.slice(0, -1); }
        if (!/^\d[\d.,]*$/.test(s) && !/^[.,]\d+$/.test(s)) return null;
        const hasC = s.includes(","), hasP = s.includes(".");
        if (hasC && hasP) {
          if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
          else s = s.replace(/,/g, "");
        } else if (hasC) {
          if (/^\d{1,3}(,\d{3}){2,}$/.test(s)) s = s.replace(/,/g, "");
          else s = s.replace(",", ".");
        } else if (hasP) {
          if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, "");
        }
        const n = parseFloat(s);
        return isFinite(n) ? (neg ? -n : n) : null;
      }

      const iso = (y, m, d) => (y >= 1900 && y < 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31) ? y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0") : null;
      function parseDate(x) {
        if (x == null || x === "") return null;
        if (x instanceof Date && !isNaN(x)) return iso(x.getFullYear(), x.getMonth() + 1, x.getDate());
        if (typeof x === "number") { /* série Excel */
          if (x > 20000 && x < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + x * 86400000); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
          return null;
        }
        const s = String(x).trim();
        let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
        if (m) return iso(+m[1], +m[2], +m[3]);
        m = s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
        if (m) return iso(+m[3], +m[2], +m[1]);
        const MOIS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
        m = norm(s).match(/(\d{1,2})(?:er)? (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) (\d{4})/);
        if (m) return iso(+m[3], MOIS[m[2]], +m[1]);
        return null;
      }

      /* ---------- Lecture des contenus ---------- */
      function parseCSV(text) {
        text = text.replace(/^﻿/, "");
        const lines = text.split(/\r?\n/).filter(l => l.trim() !== "").slice(0, 30);
        const cands = [";", "\t", "|", ","];
        let delim = ",", best = -1;
        cands.forEach(d => { const c = lines.reduce((a, l) => a + (l.split(d).length - 1), 0); if (c > best) { best = c; delim = d; } });
        const rows = []; let row = [], cur = "", q = false;
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          if (q) {
            if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
          } else if (ch === '"') q = true;
          else if (ch === delim) { row.push(cur); cur = ""; }
          else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); if (row.some(c => c.trim() !== "")) rows.push(row.map(c => c.trim())); row = []; cur = ""; }
          else cur += ch;
        }
        row.push(cur); if (row.some(c => c.trim() !== "")) rows.push(row.map(c => c.trim()));
        return rows;
      }

      function jsonToTables(data) {
        const tables = [];
        const flat = o => o && typeof o === "object" && !Array.isArray(o) && Object.values(o).every(v => v == null || typeof v !== "object");
        const kvRows = [];
        (function walk(node, path, depth) {
          if (depth > 6 || node == null) return;
          if (Array.isArray(node)) {
            if (node.length && node.every(flat)) {
              const keys = Array.from(new Set(node.flatMap(o => Object.keys(o))));
              tables.push({ name: path || "root", rows: [keys].concat(node.map(o => keys.map(k => o[k] == null ? "" : o[k]))) });
            } else node.forEach((n, i) => walk(n, path + "[" + i + "]", depth + 1));
          } else if (typeof node === "object") {
            Object.keys(node).forEach(k => {
              const v = node[k];
              if (v != null && typeof v === "object") walk(v, path ? path + "." + k : k, depth + 1);
              else kvRows.push([k, v == null ? "" : v]);
            });
          }
        })(data, "", 0);
        if (kvRows.length) tables.unshift({ name: "paires", rows: kvRows });
        return tables;
      }

      async function readXlsx(blob) {
        if (!window.XLSX) throw new Error("Bibliothèque Excel (SheetJS) indisponible — vérifiez la connexion.");
        const wb = window.XLSX.read(await blob.arrayBuffer(), { type: "array", cellDates: true });
        const tables = [];
        wb.SheetNames.slice(0, 12).forEach(n => {
          const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "", blankrows: false })
            .slice(0, 5000)
            .map(r => r.map(c => c instanceof Date ? (parseDate(c) || "") : c));
          if (rows.length) tables.push({ name: n, rows });
        });
        return tables;
      }

      async function inflateRaw(u8) {
        const ds = new DecompressionStream("deflate-raw");
        const out = new Response(new Blob([u8]).stream().pipeThrough(ds));
        return new Uint8Array(await out.arrayBuffer());
      }
      async function unzipEntry(buf, wanted) {
        const dv = new DataView(buf), u8 = new Uint8Array(buf);
        let e = -1;
        for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) { if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; } }
        if (e < 0) throw new Error("Archive DOCX invalide");
        const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
        for (let i = 0; i < n; i++) {
          if (dv.getUint32(p, true) !== 0x02014b50) break;
          const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
          const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
          const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
          if (name === wanted) {
            const lnl = dv.getUint16(lo + 26, true), lel = dv.getUint16(lo + 28, true);
            const data = u8.subarray(lo + 30 + lnl + lel, lo + 30 + lnl + lel + csize);
            return method === 0 ? data : await inflateRaw(data);
          }
          p += 46 + nl + el + cl;
        }
        throw new Error("document.xml introuvable dans le DOCX");
      }
      async function readDocx(blob) {
        const xml = new TextDecoder("utf-8").decode(await unzipEntry(await blob.arrayBuffer(), "word/document.xml"));
        const doc = new DOMParser().parseFromString(xml, "application/xml");
        const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        const ptext = p => Array.from(p.getElementsByTagNameNS(W, "t")).map(t => t.textContent).join("");
        const body = doc.getElementsByTagNameNS(W, "body")[0];
        const lines = [], tables = [];
        Array.from(body ? body.children : []).forEach(node => {
          if (node.localName === "p") { const t = ptext(node).trim(); if (t) lines.push(t); }
          else if (node.localName === "tbl") {
            const rows = Array.from(node.getElementsByTagNameNS(W, "tr")).map(tr => Array.from(tr.getElementsByTagNameNS(W, "tc")).map(tc => Array.from(tc.getElementsByTagNameNS(W, "p")).map(ptext).join(" ").trim()));
            if (rows.length) { tables.push({ name: "tableau_" + (tables.length + 1), rows }); rows.forEach(r => lines.push(r.join("  "))); }
          }
        });
        return { text: lines.join("\n"), tables };
      }

      async function readPdf(blob) {
        if (!window.pdfjsLib) throw new Error("PDF.js indisponible");
        const pdf = await window.pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
        const lines = [], pos = [], rawParts = [];
        const max = Math.min(pdf.numPages, 40);
        for (let p = 1; p <= max; p++) {
          const page = await pdf.getPage(p);
          const items = (await page.getTextContent()).items.filter(it => it.str && it.str.trim() !== "");
          items.forEach(it => pos.push({ p: p, s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0 }));
          rawParts.push(items.map(it => it.str).join(" "));
          const byY = new Map();
          items.forEach(it => { const y = Math.round(it.transform[5] / 3); (byY.get(y) || byY.set(y, []).get(y)).push(it); });
          Array.from(byY.keys()).sort((a, b) => b - a).forEach(y => {
            const rtl = byY.get(y).some(it => it.dir === "rtl");
          const its = byY.get(y).sort((a, b) => (rtl ? -1 : 1) * (a.transform[4] - b.transform[4]));
            let s = "", lastEnd = null;
            its.forEach(it => {
              const x = it.transform[4];
              const gap = lastEnd == null ? null : (rtl ? lastEnd - (x + (it.width || 0)) : x - lastEnd);
            if (gap != null) s += gap > 12 ? "  " : (gap > 1.5 ? " " : "");
              s += it.str; lastEnd = rtl ? x : x + (it.width || 0);
            });
            lines.push(s.trim());
          });
          lines.push("");
        }
        let text = lines.join("\n"), raw = rawParts.join("\n"), ocr = false, ocrError = null, posOut = pos;
        if (text.replace(/\s/g, "").length < 40) {   /* PDF scanné : aucun texte natif → reconnaissance optique */
          try { showToast("PDF scanné détecté : reconnaissance de texte (OCR) en cours, cela peut prendre quelques secondes…", "info"); } catch (_) {}
          try { const t = await ocrPdfPages(pdf); if (t.replace(/\s/g, "").length) { text = t; raw = t; posOut = []; ocr = true; } } catch (e) { ocrError = e && e.message ? e.message : "OCR indisponible"; }
        }
        return { text: text, pages: pdf.numPages, pos: posOut, raw: raw, ocr: ocr, ocrError: ocrError };
      }

      /* Lignes de texte -> tables heuristiques (colonnes séparées par 2+ espaces / tabulations) */
      /* ---------- OCR (images & PDF scannés) — Tesseract.js chargé à la demande ---------- */
      const OCR_SRC = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
      let tessLoading = null;
      function loadTesseract() {
        if (window.Tesseract) return Promise.resolve(window.Tesseract);
        if (!tessLoading) tessLoading = new Promise((res, rej) => {
          const s = document.createElement("script"); s.src = OCR_SRC; s.async = true;
          s.onload = () => window.Tesseract ? res(window.Tesseract) : rej(new Error("Moteur OCR indisponible"));
          s.onerror = () => { tessLoading = null; rej(new Error("Moteur OCR indisponible (connexion Internet requise)")); };
          document.head.appendChild(s);
        });
        return tessLoading;
      }
      async function prepImage(blob) {
        try {
          const bmp = await createImageBitmap(blob);
          let w = bmp.width, h = bmp.height; const big = Math.max(w, h);
          const k = big > 3000 ? 3000 / big : (w < 1200 ? Math.min(2, 1600 / w) : 1);
          w = Math.round(w * k); h = Math.round(h * k);
          const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
          const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h);
          return cv;
        } catch (_) { return blob; }
      }
      async function ocrSources(sources) {
        const T = await loadTesseract();
        const worker = await T.createWorker("fra+eng+ara");
        try {
          await worker.setParameters({ tessedit_pageseg_mode: "3", preserve_interword_spaces: "1" });
          const out = [];
          for (const s of sources) { const r = await worker.recognize(s); out.push((r && r.data && r.data.text) || ""); }
          return out.join("\n\n");
        } finally { try { await worker.terminate(); } catch (_) {} }
      }
      const OCR_MAX_PAGES = 40;
      async function ocrPdfPages(pdf) {
        const srcs = [];
        for (let p = 1; p <= Math.min(pdf.numPages, OCR_MAX_PAGES); p++) {
          const page = await pdf.getPage(p), vp = page.getViewport({ scale: 2 });
          const cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
          await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
          srcs.push(cv);
        }
        return ocrSources(srcs);
      }

      function textToTables(text) {
        const tables = []; let cur = [];
        const flush = () => { if (cur.length >= 2) tables.push({ name: "texte_" + (tables.length + 1), rows: cur }); cur = []; };
        text.split(/\r?\n/).forEach(l => {
          const cells = l.split(/\t|\s{2,}/).map(c => c.trim()).filter(c => c !== "");
          if (cells.length >= 2) cur.push(cells); else flush();
        });
        flush();
        return tables;
      }

      async function readContent(blob, name) {
        const ext = extOf(name);
        let text = "", tables = [], extra = {};
        if (ext === "csv") { text = await blob.text(); tables = [{ name: "csv", rows: parseCSV(text) }]; }
        else if (ext === "txt") { text = await blob.text(); tables = textToTables(text); }
        else if (ext === "json") {
          text = await blob.text();
          let data; try { data = JSON.parse(text.replace(/^﻿/, "")); } catch (e) { throw new Error("JSON invalide : " + e.message); }
          tables = jsonToTables(data); text = JSON.stringify(data, null, 1);
        }
        else if (ext === "xlsx" || ext === "xls") {
          tables = await readXlsx(blob);
          text = tables.map(t => "## " + t.name + "\n" + t.rows.slice(0, 400).map(r => r.join("  ")).join("\n")).join("\n");
        }
        else if (ext === "docx") { const r = await readDocx(blob); if (window.mammoth) r.text = (await window.mammoth.extractRawText({ arrayBuffer: await blob.arrayBuffer() })).value || r.text; text = r.text; tables = r.tables.concat(textToTables(r.text)); }
        else if (ext === "pdf") { const r = await readPdf(blob); text = r.text; extra.pages = r.pages; extra.pos = r.pos; extra.raw = r.raw; extra.ocr = r.ocr; extra.ocrError = r.ocrError; tables = textToTables(text); }
        else if (IMG_EXT.includes(ext)) {
          try { showToast("Image : reconnaissance de texte (OCR) en cours…", "info"); } catch (_) {}
          text = await ocrSources([await prepImage(blob)]); extra.ocr = true; tables = textToTables(text);
        }
        else throw new Error("Format non pris en charge (" + (ext || "?") + ")");
        return { text, tables, ext, extra };
      }

      /* ---------- Détection de la nature ---------- */
      function headerCols(rows) { /* cherche la ligne d'en-tête dans les 15 premières lignes */
        for (let i = 0; i < Math.min(rows.length, 15); i++) {
          const cells = rows[i].map(norm);
          const nonNum = cells.filter(c => c && parseNum(c) == null).length;
          if (nonNum >= 2 && nonNum >= cells.filter(Boolean).length * 0.6) return { idx: i, cells };
        }
        return null;
      }
      const EMP_COLS = {
        intitule: /intitule|designation|libelle|nom de l.?emprunt|emprunt$|^emprunt|ligne|titre/,
        emetteur: /emetteur|societe|entreprise|debiteur/,
        isin: /isin|code valeur/,
        montant: /montant|encours|nominal global|capital|volume|emission$/,
        taux: /taux|coupon|rendement|facial/,
        jouissance: /jouissance|date d.?emission|date emission|debut/,
        echeance: /echeance|maturite finale|date de fin|remboursement final|fin$/,
        maturite: /maturite|duree/,
        secteur: /secteur/,
        spread: /spread|prime/
      };
      function mapCols(cells) { const m = {}; cells.forEach((c, i) => { if (!c) return; for (const k in EMP_COLS) { if (m[k] == null && EMP_COLS[k].test(c)) { m[k] = i; break; } } }); return m; }

      function detectNature(ctx) {
        const corpus = norm(ctx.text.slice(0, 60000) + " " + ctx.tables.map(t => t.rows.slice(0, 6).map(r => r.join(" ")).join(" ")).join(" "));
        const has = re => re.test(corpus);
        const sc = { etats_synthese: 0, balance: 0, grand_livre: 0, tableau_emprunts: 0, prospectus: 0 };
        const statements = [];
        if (has(/\bbilan\b|actif immobilise|passif|capitaux propres/)) { sc.etats_synthese += 2; statements.push("Bilan"); }
        if (has(/compte de produits et charges|\bcpc\b|produits d.?exploitation|charges d.?exploitation|resultat d.?exploitation/)) { sc.etats_synthese += 2; statements.push("CPC"); }
        if (has(/etat des soldes de gestion|\besg\b|excedent brut d.?exploitation|valeur ajoutee|capacite d.?autofinancement/)) { sc.etats_synthese += 2; statements.push("ESG"); }
        if (has(/tableau de financement|tableau des flux|emplois stables|ressources stables|flux de tresorerie/)) { sc.etats_synthese += 2; statements.push("Tableau de financement"); }
        if (has(/etats de synthese|exercice clos|cgnc/)) sc.etats_synthese += 1;
        /* tableaux à en-têtes de comptes */
        let accTable = null, empTable = null;
        ctx.tables.forEach(t => {
          const h = headerCols(t.rows); if (!h) return;
          const c = h.cells;
          const hasAcc = c.some(x => /compte|code compte/.test(x) && !/solde|total/.test(x));
          const hasD = c.some(x => /debit/.test(x)), hasC = c.some(x => /credit/.test(x)), hasS = c.some(x => /solde/.test(x));
          if (hasAcc && (hasD || hasC || hasS)) { if (!accTable || t.rows.length > accTable.t.rows.length) accTable = { t, h }; }
          const m = mapCols(c); const hits = Object.keys(m).filter(k => ["isin", "emetteur", "montant", "taux", "echeance", "maturite", "jouissance", "intitule"].includes(k)).length;
          if (hits >= 3 && m.montant != null && !hasAcc) { if (!empTable || t.rows.length > empTable.t.rows.length) empTable = { t, h, m }; }
        });
        if (accTable) {
          const c = accTable.h.cells;
          const gl = c.some(x => /^date|date de l.?ecriture/.test(x)) || c.some(x => /journal/.test(x)) || c.some(x => /piece|n.? ?d.?ecriture|libelle ecriture/.test(x));
          if (gl) sc.grand_livre += 6; else sc.balance += 6;
          if (has(/grand livre/)) sc.grand_livre += 2;
          if (has(/balance (generale|auxiliaire|des comptes)|balance/)) sc.balance += 2;
        } else {
          if (has(/grand livre/)) sc.grand_livre += 2;
          if (has(/balance generale|balance des comptes/)) sc.balance += 2;
        }
        if (empTable) sc.tableau_emprunts += 6;
        if (has(/tableau d.?emprunts?|tableau des emprunts|echeancier/)) sc.tableau_emprunts += 2;
        if (has(/prospectus|note d.?operation|visa de l.?ammc|document de reference|taux facial|obligataire/)) sc.prospectus += (has(/prospectus|note d.?operation|visa de l.?ammc|ammc/) ? 4 : 2);
        if (has(/emprunt obligataire|obligations/)) sc.prospectus += 1;
        const tags = Object.keys(sc).filter(k => sc[k] >= 3).sort((a, b) => sc[b] - sc[a]);
        const nature = tags[0] || "inconnu";
        const total = Object.values(sc).reduce((a, b) => a + b, 0) || 1;
        return { nature, tags: tags.length ? tags : ["inconnu"], scores: sc, confidence: tags.length ? round(Math.min(1, sc[nature] / 8), 2) : 0, statements: Array.from(new Set(statements)), accTable, empTable, corpus, _total: total };
      }

      /* ---------- Extraction : emprunt ---------- */
      const KV_MAP = [
        ["isin", /^(code )?isin\b/],
        ["intitule", /intitule|designation de l.?emprunt|nom de l.?emprunt|libelle de l.?emprunt|^emprunt$/],
        ["emetteur", /^(l.?)?(emetteur|societe emettrice|raison sociale)\b/],
        ["montant", /montant (de l.?(emission|emprunt|operation)|total|global|nominal|de l.?offre)|^montant\b|volume de l.?emission|montant maximum/],
        ["devise", /^devise\b/],
        ["prix", /prix (d.?emission|de souscription|unitaire)|valeur nominale|nominal unitaire/],
        ["titres", /nombre (de )?(titres|obligations)|nombre de valeurs/],
        ["typeTaux", /type de taux|nature du taux|mode de taux|^taux (fixe|revisable|variable)/],
        ["taux", /taux (facial|nominal|d.?interet|de coupon|actuariel|fixe|annuel)|^taux\b|^coupon\b/],
        ["spread", /^spread|prime de risque/],
        ["maturite", /maturite|duree( de l.?emprunt| de l.?emission)?$|duree/],
        ["jouissance", /date de jouissance|jouissance|date d.?emission|date de souscription/],
        ["echeance", /date d.?echeance|echeance finale|date de remboursement|echeance$|^echeance\b|date de maturite/],
        ["frequence", /frequence|periodicite|paiement des (interets|coupons)|paiement des coupons/],
        ["notation", /notation|rating/],
        ["remboursement", /mode de remboursement|amortissement/],
        ["secteur", /^secteur/]
      ];
      function kvPairs(ctx) {
        const out = [];
        ctx.tables.forEach(t => t.rows.forEach(r => {
          const cells = r.map(c => c == null ? "" : String(c));
          if (cells.length >= 2 && cells[0] && parseNum(cells[0]) == null && cells.filter(Boolean).length <= 3) out.push([norm(cells[0]).replace(/[:：]+$/, "").trim(), cells.slice(1).find(Boolean) || ""]);
        }));
        ctx.text.split(/\r?\n/).forEach(l => {
          const m = l.match(/^\s*([^:：]{2,60}?)\s*[:：]\s*(.+?)\s*$/);
          if (m) out.push([norm(m[1]), m[2]]);
        });
        return out;
      }
      function amountToMAD(raw, hint) {
        const s = norm(raw); let v = parseNum(String(raw).replace(/(milliards?|millions?|mmad|mdh|mrd)\b.*/i, "").replace(/[^\d.,\-()\s  ]/g, "")); if (v == null) return null;
        if (/milliards?|\bmrd/.test(s)) return v * 1e9;
        if (/millions?|mmad|mdh|\bm\s?(mad|dh)/.test(s)) return v * 1e6;
        if (/milliers|kmad|kdh/.test(s)) return v * 1e3;
        if (hint === "M") return v * 1e6;
        return v;
      }
      function freqNorm(s) { s = norm(s); if (/semest/.test(s)) return "semestrielle"; if (/trimest/.test(s)) return "trimestrielle"; if (/mensuel/.test(s)) return "mensuelle"; if (/annu/.test(s)) return "annuelle"; return null; }
      function maturiteYears(s) { s = norm(s); const m = s.match(/(\d+(?:[.,]\d+)?)\s*(ans?|annees?|mois)/); if (m) { const v = parseFloat(m[1].replace(",", ".")); return /mois/.test(m[2]) ? round(v / 12, 2) : v; } const n = parseNum(s); return n; }

      function fillEmprunt(e, key, raw) {
        const val = String(raw).trim(); if (!val) return;
        const set = (k, v) => { if (v != null && v !== "" && e[k] == null) e[k] = v; };
        switch (key) {
          case "isin": { const m = val.toUpperCase().match(/\b[A-Z]{2}[A-Z0-9]{9}\d\b/); set("isin", m ? m[0] : val.replace(/\s/g, "")); break; }
          case "intitule": set("intitule", val); break;
          case "emetteur": set("emetteur", val); break;
          case "montant": { const m = amountToMAD(val); if (m != null && m > 0) set("montant", m); break; }
          case "devise": { const d = val.toUpperCase().match(/MAD|DH|EUR|USD/); set("devise", d ? (d[0] === "DH" ? "MAD" : d[0]) : null); break; }
          case "prix": set("prix", parseNum(val)); break;
          case "titres": set("titres", parseNum(val)); break;
          case "typeTaux": set("typeTaux", /revis|variab|flott/i.test(norm(val)) ? "révisable" : (/fixe/.test(norm(val)) ? "fixe" : null)); break;
          case "taux": { const n = parseNum(val); if (n != null) set("taux", n > 0 && n < 1 ? round(n * 100, 4) : n); break; }
          case "spread": set("spread", parseNum(val)); break;
          case "maturite": set("maturite", maturiteYears(val)); break;
          case "jouissance": set("jouissance", parseDate(val)); break;
          case "echeance": set("echeance", parseDate(val)); break;
          case "frequence": set("frequence", freqNorm(val)); break;
          case "notation": set("notation", val); break;
          case "remboursement": set("remboursement", val); break;
          case "secteur": set("secteur", val); break;
        }
      }
      function extractEmprunt(ctx, det) {
        const e = {};
        kvPairs(ctx).forEach(([k, v]) => { for (const [key, re] of KV_MAP) { if (re.test(k)) { fillEmprunt(e, key, v); break; } } });
        const T = ctx.text;
        /* repli par expressions régulières sur le texte libre (prospectus / notes d'opération) */
        let m;
        if (e.isin == null && (m = T.match(/\b(MA\d{10})\b/))) e.isin = m[1];
        if (e.emetteur == null && (m = T.match(/[EÉé]metteur\s*[:：]\s*([^\n.;]{2,60})/))) e.emetteur = m[1].trim();
        if (e.intitule == null && (m = T.match(/(emprunt obligataire[^.\n:;]{0,60})/i))) e.intitule = m[1].trim();
        if (e.taux == null && (m = T.match(/taux (?:facial|nominal|d.?int[eé]r[eê]t)[^0-9%]{0,40}?(\d{1,2}(?:[.,]\d{1,4})?)\s*%/i))) e.taux = parseNum(m[1]);
        if (e.montant == null && (m = T.match(/(?:montant|volume)[^0-9]{0,60}?(\d[\d\s.,  ]*)\s*(milliards?|millions?|MMAD|MDH)?\s*(?:de\s+)?(?:dirhams?|MAD|DH)?/i)) && m[1]) { const v = amountToMAD(m[1] + " " + (m[2] || "")); if (v && v >= 1e5) e.montant = v; }
        if (e.maturite == null && (m = T.match(/(?:maturit[eé]|dur[eé]e)[^0-9]{0,40}?(\d+(?:[.,]\d+)?)\s*(ans?|ann[eé]es?|mois)/i))) e.maturite = maturiteYears(m[1] + " " + m[2]);
        if (e.jouissance == null && (m = T.match(/(?:date de )?jouissance[^0-9]{0,30}?(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}|\d{4}-\d{2}-\d{2})/i))) e.jouissance = parseDate(m[1]);
        if (e.echeance == null && (m = T.match(/(?:date d.?[eé]ch[eé]ance|[eé]ch[eé]ance finale)[^0-9]{0,30}?(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}|\d{4}-\d{2}-\d{2})/i))) e.echeance = parseDate(m[1]);
        if (e.frequence == null && (m = norm(T).match(/(interets|coupons?)[^.]{0,60}(annuel|semestriel|trimestriel)/))) e.frequence = freqNorm(m[2]);
        if (e.prix == null && (m = T.match(/prix d.?[eé]mission[^0-9]{0,40}?(\d{1,3}(?:[.,]\d{1,4})?)\s*(?:%|MAD|DH|dirhams?)?/i))) { const v = parseNum(m[1]); if (v > 0 && v <= 200) e.prix = v; }
        if (e.titres == null && (m = T.match(/nombre\s+(?:total\s+)?(?:de\s+|d.?)(?:titres|obligations)[^0-9]{0,40}?(\d{1,3}(?:[\s\u00a0.]\d{3})+|\d+)/i))) { const v = Number(String(m[1]).replace(/\D/g, "")); if (v > 0) e.titres = v; }
        if (e.typeTaux == null && Object.keys(e).length && /prospectus|tableau_emprunts/.test(det ? det.tags.join(",") : "") === false) { const n0 = norm(T.slice(0, 60000)); if (/taux (revisable|variable)/.test(n0)) e.typeTaux = "révisable"; else if (/taux fixe/.test(n0)) e.typeTaux = "fixe"; }
        if (e.typeTaux == null && det && /prospectus|tableau_emprunts/.test(det.tags.join(","))) { const n = det.corpus; if (/taux revisable|taux variable/.test(n)) e.typeTaux = "révisable"; else if (/taux fixe/.test(n)) e.typeTaux = "fixe"; }
        if (e.devise == null && /\b(MAD|dirhams?)\b/i.test(T.slice(0, 20000)) && Object.keys(e).length) e.devise = "MAD";
        if (e.maturite == null && e.jouissance && e.echeance) e.maturite = round((Date.parse(e.echeance) - Date.parse(e.jouissance)) / (365.25 * 864e5), 1);
        if (e.echeance == null && e.jouissance && e.maturite) { const d = new Date(e.jouissance); d.setUTCFullYear(d.getUTCFullYear() + Math.floor(e.maturite)); e.echeance = d.toISOString().slice(0, 10); }
        return e;
      }
      /* ---------- Extraction : identité de l'émetteur (nom, ICE, secteur d'activité) ---------- */
      const SECTOR_RULES = [
        ["Mines & Chimie", /phosphat|\bminier|\bmines?\b|extraction|engrais|chimi|carriere/],
        ["Banques", /\bbanque|bancaire|etablissement de credit|credit a la consommation/],
        ["Télécoms", /telecommunication|telecom|operateur de telephonie|fournisseur d.?acces/],
        ["Énergie", /energie|electricite|petrol|hydrocarbure|\bgaz\b|renouvelable|raffinage/],
        ["Infrastructures", /autorout|infrastructure|travaux publics|\bbtp\b|ferroviaire|portuaire|aeroportuaire/],
        ["Immobilier", /immobilier|promotion immobiliere|lotissement|foncier/],
        ["Assurances", /assurance|reassurance/],
        ["Agroalimentaire", /agroalimentaire|industrie alimentaire|produits alimentaires|agricole|laitier/],
        ["Distribution & Commerce", /distribution|commerce de gros|negoce|import.?export/],
        ["Transport & Logistique", /transport|logistique|maritime|aerien/],
        ["Santé", /pharmaceutique|\bsante\b|clinique|hospitalier|medicament/],
        ["Tourisme & Hôtellerie", /hotel|touristique|tourisme|restauration/]
      ];
      function classifySector(raw) {
        const n = norm(raw); let best = null, pos = 1e9;
        SECTOR_RULES.forEach(r => { const m = n.match(r[1]); if (m && m.index < pos) { pos = m.index; best = r[0]; } });
        return best;
      }
      function cleanName(s) {
        s = String(s == null ? "" : s).replace(/[«»“”"]/g, " ").replace(/\s+/g, " ").trim();
        s = s.split(/\s*(?:,|;|\(|\s[-–—]\s|\s(?:au capital|dont le si[eè]ge|si[eè]ge social|immatricul|inscrit|repr[eé]sent|identifi|RC\b|ICE\b|IF\b|patente|CNSS|ayant|exercice|arr[eê]t[eé]|au\s+\d))/i)[0].trim();
        s = s.replace(/[:;,]+$/, "").trim();
        if (/[a-z0-9]{2}\.$/i.test(s)) s = s.slice(0, -1);
        if (s.length < 2 || s.length > 90 || s.split(" ").length > 12) return null;
        if (/^(anonyme|s\.?a\.?|sarl|sas|soci[eé]t[eé]|n\/a|n[eé]ant|-+|\d+)$/i.test(s)) return null;
        return s;
      }
      function cleanSector(s) {
        s = String(s || "").replace(/\s+/g, " ").trim().split(/\s*[.;:\n]\s*/)[0].replace(/^(?:l['’]|d['’]|la\s+|le\s+|les\s+|de\s+|du\s+|des\s+|toutes?\s+)+/i, "").trim();
        if (s.length < 3) return null;
        s = s.slice(0, 70).trim();
        return s.charAt(0).toUpperCase() + s.slice(1);
      }
      function extractIdentity(ctx) {
        const out = {}, T = ctx.text || "", kv = kvPairs(ctx);
        /* Numéro d'ICE (15 chiffres) */
        for (const p of kv) { if (/\bice\b|identifiant commun/.test(p[0])) { const c = cleanIce(p[1]); if (c) { out.ice = c; break; } } }
        if (!out.ice) {
          const m = T.match(/(?:\bI\.?C\.?E\.?\b|identifiant\s+commun\s+de\s+l.?entreprise)[^0-9]{0,60}?(\d(?:[ \u00a0.\-]?\d){14})(?!\d)/i);
          if (m) { const c = cleanIce(m[1]); if (c) out.ice = c; }
        }
        /* Nom / dénomination de la société */
        const NAME_KEYS = /^(l.?)?(emetteur|societe emettrice|raison sociale|denomination( sociale)?|nom commercial|societe|entreprise|nom de l.?(entreprise|societe))$/;
        for (const p of kv) { if (NAME_KEYS.test(p[0])) { const c = cleanName(p[1]); if (c) { out.emetteur = c; break; } } }
        if (!out.emetteur) {
          const pats = [
            /(?:d[eé]nomination(?:\s+sociale)?|raison\s+sociale|nom\s+commercial)\s*(?:de\s+la\s+soci[eé]t[eé])?\s*[:：\-–]\s*([^\n\r]{2,120})/i,
            /prend\s+la\s+d[eé]nomination\s*(?:sociale)?\s*(?:de)?\s*[:：]?\s*[«"“]?\s*([^\n\r«»"”,;()]{2,90})/i,
            /soci[eé]t[eé]\s+(?:anonyme|[àa]\s+responsabilit[eé]\s+limit[eé]e(?:\s+d.?associ[eé]\s+unique)?|par\s+actions\s+simplifi[eé]e|en\s+nom\s+collectif|en\s+commandite\s+\w+)?\s*(?:d[eé]nomm[eé]e|dite|intitul[eé]e)\s*[:：]?\s*[«"“]?\s*([^\n\r«»"”,;()]{2,90})/i,
            /d[eé]nomm[eé]e\s*[:：]?\s*[«"“]\s*([^»"”\n\r]{2,90})[»"”]/i,
            /soci[eé]t[eé]\s*[:：]\s*([^\n\r]{2,90})/i
          ];
          for (const re of pats) { const mm = T.match(re); if (mm) { const c = cleanName(mm[1]); if (c) { out.emetteur = c; break; } } }
        }
        /* Secteur d'activité (RC, statuts, attestation fiscale, etc.) */
        let rawSec = null, objet = false;
        for (const p of kv) { if (/^(secteur( d.?activite)?|activite( principale| exercee| economique)?|domaine d.?activite|branche d.?activite)$/.test(p[0]) && String(p[1]).trim().length >= 3) { rawSec = String(p[1]); break; } }
        if (!rawSec) { const m = T.match(/(?:secteur\s+d.?activit[eé]|domaine\s+d.?activit[eé]|activit[eé]\s+principale|activit[eé]\s+exerc[eé]e)\s*[:：\-–]\s*([^\n\r]{3,200})/i); if (m) rawSec = m[1]; }
        if (!rawSec) {
          const m = T.match(/(?:a\s+pour\s+objet|objet\s+social)[^:\n\r]{0,80}[:：]\s*([^\n\r]{10,400})/i) || T.match(/a\s+pour\s+objet\s*(?:principal\s*)?(?:de\s+|d['’]\s*)?([^\n\r]{10,400})/i);
          if (m) { rawSec = m[1]; objet = true; }
        }
        if (rawSec) { const lab = classifySector(rawSec); const s = lab || (objet ? cleanSector(rawSec) : cleanSector(rawSec)); if (s) out.secteur = s; }
        return out;
      }
      /* ---------- Extraction : émissions à TRANCHES (communiqué de presse / prospectus) ---------- */
      const trNum = s => { const d = String(s == null ? "" : s).replace(/\D/g, ""); return d ? Number(d) : null; };
      const trPct = s => parseFloat(String(s).replace(",", "."));
      function trParseCol(s) {
        s = String(s || "").replace(/\s+/g, " ");
        const o = {}; let m;
        if ((m = s.match(/(\d{1,3}(?:\.\d{3})+)\s*(?:de\s*)?dirhams/i))) o.plafond = trNum(m[1]);
        if ((m = s.match(/(\d{1,3}(?:[\s ]\d{3})*)\s*obligations/i))) o.titres = trNum(m[1]);
        if ((m = s.match(/(?:^|\s)(\d{1,2})\s*ans\b/i))) o.maturite = +m[1];
        const ti = s.search(/R[eé]visable|\bFixe\b/i);
        if (ti >= 0) {
          const te = s.slice(ti).search(/\bEntre\s*\d+\s*et\s*\d+\s*pbs?/);
          const txt = te > 0 ? s.slice(ti, ti + te) : s.slice(ti);
          o.typeTaux = /^R[eé]visable/i.test(txt) ? "révisable" : "fixe";
          let r, last = null; const re = /(\d+[,.]\d+)\s*%\s*[-–—]\s*(\d+[,.]\d+)\s*%/g;
          while ((r = re.exec(txt))) last = r;
          if (last) { o.tauxMin = trPct(last[1]); o.tauxMax = trPct(last[2]); o.tauxMid = Math.round((o.tauxMin + o.tauxMax) / 2 * 100) / 100; }
          if ((r = txt.match(/soit\s*(\d+[,.]\d+)\s*%/i))) o.tauxRef = trPct(r[1]);
        }
        if ((m = s.match(/\bEntre\s*(\d+)\s*et\s*(\d+)\s*pbs?/) || s.match(/entre\s*(\d+)\s*et\s*(\d+)\s*points de base/i))) { o.primeMin = +m[1]; o.primeMax = +m[2]; }
        return o;
      }
      function trComposeCol(arr) {
        const lines = {};
        arr.forEach(it => { const k = Math.round(it.y / 3); (lines[k] = lines[k] || []).push(it); });
        return Object.keys(lines).map(Number).sort((a, b) => b - a).map(k => lines[k].sort((a, b) => a.x - b.x).map(i => i.s.trim()).join(" ")).join(" ");
      }
      function trPositional(pos) {
        const pages = {};
        pos.forEach(it => { (pages[it.p] = pages[it.p] || []).push(it); });
        for (const pg of Object.keys(pages)) {
          const its = pages[pg], heads = [];
          its.forEach(it => {
            const s = it.s.trim(), m = s.match(/^tranche\s*([A-Z])$/i);
            if (m) heads.push({ L: m[1].toUpperCase(), cx: it.x + (it.w || 0) / 2, y: it.y });
            else if (/^tranche$/i.test(s)) {
              const nx = its.filter(o => /^[A-Z]$/.test(o.s.trim()) && Math.abs(o.y - it.y) < 3 && o.x > it.x).sort((a, b) => a.x - b.x)[0];
              if (nx) heads.push({ L: nx.s.trim(), cx: (it.x + nx.x + (nx.w || 0)) / 2, y: it.y });
            }
          });
          if (heads.length < 2) continue;
          const top = Math.max.apply(null, heads.map(h => h.y));
          const uniq = [];
          heads.filter(h => Math.abs(h.y - top) < 4).sort((a, b) => a.cx - b.cx).forEach(h => { if (!uniq.some(u => u.L === h.L)) uniq.push(h); });
          if (uniq.length < 2) continue;
          const left = uniq[0].cx - (uniq[1].cx - uniq[0].cx) / 2;
          const buckets = uniq.map(() => []);
          its.filter(it => it.y < top - 3).forEach(it => {
            const xc = it.x + (it.w || 0) / 2;
            if (xc < left) return;
            let k = 0, best = 1e9;
            uniq.forEach((u, i) => { const d = Math.abs(xc - u.cx); if (d < best) { best = d; k = i; } });
            buckets[k].push(it);
          });
          return { letters: uniq.map(u => u.L), cols: buckets.map(b => trParseCol(trComposeCol(b))) };
        }
        return null;
      }
      function trSequential(raw) {
        const flat = String(raw || "").replace(/\s+/g, " ");
        const letters = []; let m; const reL = /Tranche\s+([A-E])\b/g;
        while ((m = reL.exec(flat))) if (letters.indexOf(m[1]) < 0) letters.push(m[1]);
        if (letters.length < 2) return null;
        const all = (re, f) => { const out = []; let x; while ((x = re.exec(flat))) out.push(f(x)); return out; };
        const plaf = all(/(\d{1,3}(?:\.\d{3})+)\s*(?:de\s*)?dirhams/gi, x => trNum(x[1]));
        const tit = all(/(\d{1,3}(?:[\s ]\d{3})*)\s*obligations/gi, x => trNum(x[1]));
        const iM = flat.search(/Maturit[eé]\s/i), iT = flat.search(/Taux d.int[eé]r[eê]t facial/i), iP = flat.search(/Prime de risque/i);
        const mats = (iM >= 0 && iT > iM) ? all(/(?:^|\s)(\d{1,2})\s*ans\b/g, x => +x[1]).filter((v, i, a) => true) : [];
        const matSeg = (iM >= 0 && iT > iM) ? Array.from(flat.slice(iM, iT).matchAll(/(?:^|\s)(\d{1,2})\s*ans\b/g)).map(x => +x[1]) : [];
        const cells = (iT >= 0 && iP > iT) ? flat.slice(iT, iP).split(/(?=R[eé]visable annuellement|\bFixe, en r)/).filter(c => /R[eé]visable|\bFixe/.test(c)) : [];
        const primes = all(/\bEntre\s*(\d+)\s*et\s*(\d+)\s*pbs?/g, x => [+x[1], +x[2]]);
        const cols = letters.map((L, i) => {
          const o = trParseCol(cells[i] || "");
          delete o.maturite;
          if (plaf[i] != null) o.plafond = plaf[i];
          if (tit[i] != null) o.titres = tit[i];
          if (matSeg[i] != null) o.maturite = matSeg[i];
          if (primes[i]) { o.primeMin = primes[i][0]; o.primeMax = primes[i][1]; }
          return o;
        });
        return { letters, cols };
      }
      const trValid = t => !!(t && t.cols && t.cols.filter(c => c && c.maturite && (c.plafond || c.tauxMid != null)).length >= 2);
      function extractTranches(ctx) {
        const raw = (ctx.extra && ctx.extra.raw) || ctx.text || "";
        let tr = null;
        try { if (ctx.extra && ctx.extra.pos && ctx.extra.pos.length) tr = trPositional(ctx.extra.pos); } catch (_) { tr = null; }
        if (!trValid(tr)) { try { tr = trSequential(raw); } catch (_) { tr = null; } }
        if (!trValid(tr)) return null;
        const flats = [raw, ctx.text || ""].map(s => String(s).replace(/\s+/g, " "));
        const pick = re => { for (const f of flats) { const m = f.match(re); if (m) return m; } return null; };
        const tranches = tr.cols.map((c, i) => Object.assign({ lettre: tr.letters[i] }, c)).filter(t => t.maturite || t.plafond);
        let m = pick(/montant global maximum de\s*(\d{1,3}(?:[.\s ]\d{3})+)/i) || pick(/MAD\s*(\d{1,3}(?:[\s ]\d{3}){2,})/);
        const montant = m && trNum(m[1]) >= 1e6 ? trNum(m[1]) : null;
        m = pick(/valeur nominale[^0-9]{0,40}MAD\s*(\d{1,3}(?:[\s ]\d{3})+)/i);
        let nominal = m ? trNum(m[1]) : null;
        if (!nominal) { const t0 = tranches.find(t => t.plafond && t.titres); if (t0) nominal = Math.round(t0.plafond / t0.titres); }
        m = pick(/[EÉ]mission obligataire.{0,100}?\bMAD\b/i);
        const intitule = m ? m[0].replace(/\d{1,3}(?:\.\d{3})+/g, s => s.replace(/\./g, " ")).trim() : null;
        m = pick(/site internet de l.AMMC et de\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ0-9&' -]{1,40}?)\s*\./);
        const emetteur = m ? m[1].trim() : null;
        m = pick(/vis[eé] par l.AMMC du\s+(\d{1,2}(?:er)?\s+[A-Za-zÀ-ÿ]+\s+\d{4})\s+sous la r[eé]f[eé]rence\s+([A-Z]{2}\/[A-Z]{2}\/\d{3}\/\d{4})/i);
        const visaDate = m ? parseDate(m[1]) : null, refVisa = m ? m[2].toUpperCase() : null;
        m = pick(/du\s+(\d{1,2}(?:er)?\s+[A-Za-zÀ-ÿ]+\s+\d{4})\s+au\s+(\d{1,2}(?:er)?\s+[A-Za-zÀ-ÿ]+\s+\d{4})\s+inclus/i);
        const emprunt = { intitule, emetteur, montant, devise: "MAD", nominal, titres: (montant && nominal) ? Math.round(montant / nominal) : null,
          remboursement: pick(/\bIn fine\b/i) ? "In fine" : null, refVisa, visaDate, souscriptionDebut: m ? parseDate(m[1]) : null, souscriptionFin: m ? parseDate(m[2]) : null, tranches };
        Object.keys(emprunt).forEach(k => { if (emprunt[k] == null) delete emprunt[k]; });
        return { emprunt };
      }

      function extractEmpruntLines(ctx, det) {
        const lines = [];
        if (!det.empTable) return lines;
        const { t, h, m } = det.empTable;
        const unitHdr = norm(h.cells[m.montant] || "");
        const hint = /mmad|million|\(m\)|mdh|\bm\b/.test(unitHdr) ? "M" : null;
        t.rows.slice(h.idx + 1).forEach((r, i) => {
          if (!r.some(c => c !== "" && c != null)) return;
          const g = k => (m[k] == null ? null : r[m[k]]);
          let mont = g("montant"), mnt = null;
          if (mont !== null && mont !== "") { const n = typeof mont === "number" ? mont : amountToMAD(mont, hint); mnt = n; }
          if (mnt == null || mnt <= 0) return;
          const mmad = mnt >= 1e5 ? mnt / 1e6 : mnt; /* grand nombre = MAD ; petit nombre = déjà en MMAD */
          const tx = parseNum(g("taux"));
          const l = {
            id: g("isin") ? String(g("isin")).trim() : "IMP-" + String(i + 1).padStart(2, "0"),
            nom: (g("intitule") || g("isin") || ("Emprunt " + (i + 1))) + "",
            emetteur: g("emetteur") ? String(g("emetteur")).trim() : (SOCIETE_EMETTEUR),
            secteur: g("secteur") ? String(g("secteur")).trim() : null,
            montant: round(mmad, 3),
            taux: tx == null ? null : (tx > 0 && tx < 1 ? round(tx * 100, 4) : tx),
            jouissance: parseDate(g("jouissance")),
            echeance: parseDate(g("echeance")),
            dur: null, spread: parseNum(g("spread"))
          };
          if (g("isin")) l.isin = String(g("isin")).trim();
          const mat = g("maturite") != null && g("maturite") !== "" ? maturiteYears(String(g("maturite"))) : null;
          l.dur = mat != null ? mat : ((l.jouissance && l.echeance) ? round((Date.parse(l.echeance) - Date.parse(l.jouissance)) / (365.25 * 864e5), 1) : null);
          if (l.dur == null && l.echeance) l.dur = round(Math.max(0, (Date.parse(l.echeance) - Date.UTC(2026, 10, 17)) / (365.25 * 864e5)), 1);
          lines.push(l);
        });
        return lines;
      }

      /* ---------- Extraction : états financiers ---------- */
      const FIN_LABELS = [
        ["ca", /chiffre d.?affaires|ventes de biens et services produits|ventes de marchandises/, 1],
        ["resultatExploitation", /resultat d.?exploitation/, 1],
        ["dotations", /dotations d.?exploitation|dotations aux amortissements|amortissements et provisions/, 1],
        ["ebitda", /\bebitda\b|excedent brut d.?exploitation|^ebe\b/, 1],
        ["resultatFinancier", /resultat financier/, 1],
        ["chargesFinancieres", /charges financieres|charges d.?interets|interets (et charges assimilees|des emprunts)/, 1],
        ["resultatNet", /resultat net|benefice net|resultat de l.?exercice/, 1],
        ["capitauxPropres", /^(total )?capitaux propres\b|total des capitaux propres/, 1],
        ["totalBilan", /total (general|du bilan|bilan)|^total actif|^total passif/, 1],
        ["empruntsObligataires", /emprunts? obligataires?/, 1],
        ["dettesFinancement", /dettes de financement/, 1],
        ["tresorerieActif", /tresorerie.{0,3}actif|disponibilites|banques, tresorerie|^tresorerie\b(?!.*passif)/, 1],
        ["tresoreriePassif", /tresorerie.{0,3}passif|credits de tresorerie|concours bancaires/, 1],
        ["caf", /capacite d.?autofinancement|\bcaf\b/, 1],
        ["cfads", /\bcfads\b|cash.?flow disponible pour le service de la dette/, 1],
        ["remboursements", /remboursements? (des |de |d.?)?(emprunts?|dettes)|remboursement des dettes de financement|annuites?/, 1]
      ];
      function scaleOf(corpus) {
        if (/en (milliers|kdh|kmad|k ?dh|k ?mad)|\((kdh|kmad|milliers)\)|milliers de (dh|dirhams|mad)/.test(corpus)) return { f: 1e3, unit: "milliers de MAD" };
        if (/en millions|\((mdh|mmad|millions)\)|millions de (dh|dirhams|mad)|\bmmad\b|\bmdh\b/.test(corpus)) return { f: 1e6, unit: "millions de MAD" };
        return { f: 1, unit: "MAD" };
      }
      function pickCol(rows, hIdx) { /* repère la colonne « net / exercice N » */
        for (let i = 0; i < Math.min(rows.length, 15); i++) {
          const c = rows[i].map(norm);
          let k = c.findIndex(x => /^net$|^net\b(?!.*n-?1)|totaux de l.?exercice|^exercice n$|^exercice \d{4}$|^n$|^montant$/.test(x) && !/n-?1|precedent/.test(x));
          if (k >= 0) return k;
        }
        return null;
      }
      function extractFinancials(ctx, det) {
        const sc = scaleOf(det.corpus); const f = {}; const prio = {};
        ctx.tables.forEach(t => {
          const pref = pickCol(t.rows);
          t.rows.forEach(r => {
            const cells = r.map(c => c == null ? "" : c);
            let li = cells.findIndex(c => typeof c === "string" && c.trim() !== "" && parseNum(c) == null);
            if (li < 0) return;
            const label = norm(cells[li]).replace(/[^a-z0-9()'\/ .,-]/g, " ").replace(/\s+/g, " ").trim();
            const nums = cells.map((c, i) => ({ i, v: i > li ? parseNum(c) : null })).filter(x => x.v != null);
            if (!nums.length) return;
            let val = null;
            if (pref != null) { const x = nums.find(n => n.i === pref); if (x) val = x.v; }
            if (val == null) val = nums[0].v;
            for (const [key, re] of FIN_LABELS) {
              if (re.test(label)) {
                const p = /^total/.test(label) ? 2 : 1;
                if (f[key] == null || p > prio[key]) { f[key] = val * sc.f; prio[key] = p; }
                break;
              }
            }
          });
        });
        const per = det.corpus.match(/(?:exercice (?:clos le|du|au)|au|arrete au)\s*:?\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4})/) || det.corpus.match(/exercice\s*:?\s*(20\d{2})/);
        const out = { periode: per ? (/^\d{4}$/.test(per[1]) ? per[1] : parseDate(per[1])) : null, unite: sc.unit };
        Object.keys(f).forEach(k => { out[k] = round(f[k], 2); });
        return out;
      }

      /* ---------- Balance / Grand livre ---------- */
      function extractAccounts(det, ctx) {
        if (!det.accTable) return null;
        const { t, h } = det.accTable; const c = h.cells;
        const iAcc = c.findIndex(x => /compte|code/.test(x));
        const iLab = c.findIndex(x => /intitule|libelle|designation/.test(x));
        let iD = c.findIndex(x => /^debit|debit$|mouvement debit|total debit/.test(x) && !/solde/.test(x));
        let iC = c.findIndex(x => /^credit|credit$|mouvement credit|total credit/.test(x) && !/solde/.test(x));
        const iSD = c.findIndex(x => /solde.*debit/.test(x)), iSC = c.findIndex(x => /solde.*credit/.test(x));
        const iS = c.findIndex(x => /^solde$/.test(x));
        const sc = scaleOf(det.corpus);
        const agg = {}; const detail = [];
        const add = (code, d, cr) => { for (let n = 1; n <= 3 && n <= code.length; n++) { const p = code.slice(0, n); (agg[p] = agg[p] || { d: 0, c: 0 }); agg[p].d += d; agg[p].c += cr; } };
        const rows = t.rows.slice(h.idx + 1).map(r => ({ code: String(r[iAcc] == null ? "" : r[iAcc]).replace(/[^\d]/g, ""), r })).filter(x => x.code.length >= 2);
        if (!rows.length) return null;
        const maxLen = Math.max(...rows.map(x => x.code.length));
        const minLen = maxLen >= 4 ? 4 : maxLen >= 3 ? 3 : 2;
        rows.forEach(({ code, r }) => {
          if (code.length < minLen && !(maxLen < 3)) return;
          let d = 0, cr = 0;
          if (iSD >= 0 || iSC >= 0) { d = parseNum(r[iSD]) || 0; cr = parseNum(r[iSC]) || 0; }
          else if (iD >= 0 || iC >= 0) { d = parseNum(r[iD]) || 0; cr = parseNum(r[iC]) || 0; }
          else if (iS >= 0) { const s = parseNum(r[iS]) || 0; d = Math.max(s, 0); cr = Math.max(-s, 0); }
          add(code, d, cr);
          if (detail.length < 400) detail.push({ compte: code, libelle: iLab >= 0 ? String(r[iLab] || "") : "", debit: round(d * sc.f, 2), credit: round(cr * sc.f, 2) });
        });
        const D = p => (agg[p] ? agg[p].d : 0), C = p => (agg[p] ? agg[p].c : 0);
        const prod = p => (C(p) - D(p)) * sc.f, chg = p => (D(p) - C(p)) * sc.f;
        const has = p => !!agg[p];
        const fin = { periode: null, unite: "MAD", source: "comptes (mapping CGNC indicatif)" };
        if (has("71")) fin.ca = round(prod("71"), 2);
        if (has("71") || has("61")) {
          const dot = chg("619"), chExp = chg("61") - dot;
          fin.dotations = round(dot, 2);
          fin.ebitda = round(prod("71") - chExp, 2);
          fin.resultatExploitation = round(fin.ebitda - dot, 2);
        }
        if (has("63")) fin.chargesFinancieres = round(chg("63"), 2);
        if (has("73") || has("63")) fin.resultatFinancier = round(prod("73") - chg("63"), 2);
        if (has("7") && has("6")) fin.resultatNet = round(prod("7") - chg("6"), 2);
        if (has("14")) fin.dettesFinancement = round(prod("14"), 2);
        if (has("51")) fin.tresorerieActif = round(chg("51"), 2);
        if (has("55")) fin.tresoreriePassif = round(prod("55"), 2);
        if (has("11")) fin.capitauxPropres = round(prod("11"), 2);
        const classes = {}; ["1", "2", "3", "4", "5", "6", "7"].forEach(p => { if (has(p)) classes[p] = { debit: round(D(p) * sc.f, 2), credit: round(C(p) * sc.f, 2) }; });
        return { type: det.nature === "grand_livre" ? "grand_livre" : "balance", nbComptes: rows.length, classes, detail, financials: fin };
      }

      /* ---------- Ratios ---------- */
      function computeRatios(f) {
        if (!f) return null;
        const r = {}; const n = v => typeof v === "number" && isFinite(v);
        const ebitda = n(f.ebitda) ? f.ebitda : (n(f.resultatExploitation) && n(f.dotations) ? f.resultatExploitation + f.dotations : null);
        if (ebitda != null) r.ebitda = round(ebitda, 2);
        const dette = n(f.dettesFinancement) ? f.dettesFinancement : (n(f.empruntsObligataires) ? f.empruntsObligataires : null);
        if (dette != null) {
          const treso = (n(f.tresorerieActif) ? f.tresorerieActif : 0) - (n(f.tresoreriePassif) ? f.tresoreriePassif : 0);
          r.detteNette = round(dette - treso, 2);
          if (ebitda > 0) r.levier = round(r.detteNette / ebitda, 2);
          if (n(f.capitauxPropres) && f.capitauxPropres > 0) r.gearing = round(dette / f.capitauxPropres, 2);
        }
        const cf = n(f.chargesFinancieres) ? Math.abs(f.chargesFinancieres) : null;
        if (ebitda > 0 && cf > 0) r.couvertureInterets = round(ebitda / cf, 2);
        const flux = n(f.cfads) ? f.cfads : ebitda;
        if (flux != null && cf > 0 && n(f.remboursements) && cf + Math.abs(f.remboursements) > 0) r.dscr = round(flux / (cf + Math.abs(f.remboursements)), 2);
        if (n(f.ca) && f.ca > 0) { if (ebitda != null) r.margeEbitda = round(ebitda / f.ca * 100, 1); if (n(f.resultatNet)) r.margeNette = round(f.resultatNet / f.ca * 100, 1); }
        return Object.keys(r).length ? r : null;
      }

      /* ---------- Enrichissement IA (optionnel) ---------- */
      async function aiAugment(ctx, rec) {
        let cfg; try { cfg = getApiConfig(); } catch (_) { return; }
        if (!cfg || !cfg.apiKey) return;
        const prompt = "Tu es analyste financier AMMC/Bourse de Casablanca. Analyse ce document et réponds UNIQUEMENT par un objet JSON valide :\n" +
          '{"nature":"etats_synthese|balance|grand_livre|tableau_emprunts|prospectus|inconnu","emprunt":{"intitule":null,"emetteur":null,"isin":null,"montantMAD":null,"devise":null,"typeTaux":"fixe|révisable|null","taux":null,"maturiteAns":null,"jouissance":"AAAA-MM-JJ|null","echeance":"AAAA-MM-JJ|null","frequence":"annuelle|semestrielle|trimestrielle|null"},' +
          '"financials":{"ca":null,"resultatExploitation":null,"dotations":null,"ebitda":null,"chargesFinancieres":null,"resultatNet":null,"capitauxPropres":null,"dettesFinancement":null,"tresorerieActif":null,"remboursements":null},"identite":{"emetteur":null,"ice":null,"secteur":null}}\n' +
          "Montants en MAD (nombres purs). Mets null si absent, n'invente rien.\n\nDOCUMENT :\n" + ctx.text.slice(0, 7000);
        const out = await callAiApi([{ role: "user", content: prompt }], 900);
        const txt = typeof out === "string" ? out : (out && (out.text || out.content)) || "";
        const m = String(txt).match(/\{[\s\S]*\}/); if (!m) return;
        const j = JSON.parse(m[0]);
        if (rec.nature === "inconnu" && j.nature && NATURE_LABELS[j.nature]) { rec.nature = j.nature; rec.natureLabel = NATURE_LABELS[j.nature]; rec.tags = [j.nature]; }
        const e = j.emprunt || {};
        rec.emprunt = rec.emprunt || {};
        const setE = (k, v) => { if (v != null && v !== "" && rec.emprunt[k] == null) rec.emprunt[k] = v; };
        setE("intitule", e.intitule); setE("emetteur", e.emetteur); setE("isin", e.isin);
        setE("montant", parseNum(e.montantMAD)); setE("devise", e.devise); setE("typeTaux", e.typeTaux === "null" ? null : e.typeTaux);
        setE("taux", parseNum(e.taux)); setE("maturite", parseNum(e.maturiteAns)); setE("jouissance", parseDate(e.jouissance)); setE("echeance", parseDate(e.echeance)); setE("frequence", e.frequence === "null" ? null : e.frequence);
        const f = j.financials || {}; rec.financials = rec.financials || { periode: null, unite: "MAD" };
        Object.keys(f).forEach(k => { const v = parseNum(f[k]); if (v != null && rec.financials[k] == null) rec.financials[k] = v; });
        const idj = j.identite || {}; rec.identity = rec.identity || {};
        ["emetteur", "secteur"].forEach(k => { if (idj[k] && !rec.identity[k]) rec.identity[k] = String(idj[k]).trim().slice(0, 120); });
        const iceA = cleanIce(idj.ice); if (iceA && !rec.identity.ice) rec.identity.ice = iceA;
        if (!Object.keys(rec.identity).length) rec.identity = null;
        rec.engine.push("ai");
      }

      /* ---------- Analyse d'un document ---------- */
      function summarize(rec) {
        const p = [];
        if (rec.emprunts && rec.emprunts.length) p.push(rec.emprunts.length + " emprunt" + (rec.emprunts.length > 1 ? "s" : ""));
        else if (rec.emprunt && Object.keys(rec.emprunt).length) p.push(Object.keys(rec.emprunt).length + " champs d'emprunt");
        if (rec.emprunt && rec.emprunt.tranches) p.push(rec.emprunt.tranches.length + " tranches");
        if (rec.identity) p.push("identité émetteur");
        const nf = rec.financials ? Object.values(rec.financials).filter(v => typeof v === "number").length : 0;
        if (nf) p.push(nf + " indicateur" + (nf > 1 ? "s" : ""));
        if (rec.ratios) p.push(Object.keys(rec.ratios).length + " ratio" + (Object.keys(rec.ratios).length > 1 ? "s" : ""));
        if (rec.accounts) p.push(rec.accounts.nbComptes + " comptes");
        return p.join(" · ");
      }

      async function analyze(docId, blob, name) {
        const rec = { docId, name, ext: extOf(name), size: blob.size, importedAt: new Date().toISOString(), status: "ok", engine: [], nature: "inconnu", natureLabel: NATURE_LABELS.inconnu, tags: ["inconnu"], confidence: 0, emprunt: null, emprunts: [], financials: null, ratios: null, statements: [], accounts: null, stats: {}, preview: "", warnings: [] };
        if (!isSupported(name)) { rec.status = "non_supporte"; rec.warnings.push("Format non analysable (formats : PDF, XLSX, XLS, CSV, DOCX, TXT, JSON, images PNG / JPG / WEBP)."); store.documents[docId] = rec; persist(); return rec; }
        try {
          const ctx = await readContent(blob, name);
          rec.engine.push(IMG_EXT.includes(ctx.ext) ? "tesseract" : { csv: "direct", txt: "direct", json: "direct", xlsx: "sheetjs", xls: "sheetjs", docx: "docx", pdf: "pdfjs" }[ctx.ext]);
          if (ctx.extra.ocr && ctx.ext === "pdf") rec.engine.push("tesseract");
          rec.stats = { chars: ctx.text.length, tables: ctx.tables.length, lignes: ctx.tables.reduce((a, t) => a + t.rows.length, 0), pages: ctx.extra.pages || null };
          rec.preview = ctx.text.replace(/\s+/g, " ").slice(0, 500);
          if (ctx.extra.ocr) rec.warnings.push("Texte reconnu par OCR — vérifiez les valeurs pré-remplies.");
          else if (ctx.ext === "pdf" && ctx.text.replace(/\s/g, "").length < 40) rec.warnings.push("PDF sans texte exploitable" + (ctx.extra.ocrError ? " — OCR indisponible : " + ctx.extra.ocrError : " (scan ?)") + ".");
          else if (IMG_EXT.includes(ctx.ext) && ctx.text.replace(/\s/g, "").length < 20) rec.warnings.push("Aucun texte reconnu dans l'image.");
          const det = detectNature(ctx);
          const trs = ctx.ext === "pdf" ? extractTranches(ctx) : null;   /* émission à tranches (communiqué / prospectus) */
          if (trs) { det.empTable = null; if (det.nature === "inconnu") { det.nature = "prospectus"; det.tags = ["prospectus"]; det.confidence = Math.max(det.confidence || 0, 0.6); } }
          rec.nature = det.nature; rec.natureLabel = NATURE_LABELS[det.nature]; rec.tags = det.tags; rec.confidence = det.confidence; rec.statements = det.statements;
          /* emprunts */
          const lines = trs ? [] : extractEmpruntLines(ctx, det);
          const hasEmpCtx = det.tags.some(t => t === "prospectus" || t === "tableau_emprunts") || !det.accTable;
          let emp = hasEmpCtx ? extractEmprunt(ctx, det) : {};
          if (trs) emp = Object.assign({}, trs.emprunt);
          if (lines.length) { rec.emprunts = lines; if (lines.length === 1 || !Object.keys(emp).length) emp = Object.assign({}, lines[0].isin ? { isin: lines[0].isin } : {}, { intitule: lines[0].nom, emetteur: lines[0].emetteur, montant: lines[0].montant * 1e6, taux: lines[0].taux, jouissance: lines[0].jouissance, echeance: lines[0].echeance, maturite: lines[0].dur }); }
          Object.keys(emp).forEach(k => { if (emp[k] == null) delete emp[k]; });
          const idn = extractIdentity(ctx); if (Object.keys(idn).length) rec.identity = idn;
          if (rec.identity && !lines.length && !(emp.montant || emp.taux || emp.isin)) emp = {};   /* document d'identité (statuts, RC…) : pas de paramètres d'emprunt */
          if (rec.nature === "inconnu" && Object.keys(emp).length >= 4 && (emp.montant || emp.taux)) {
            rec.nature = ["csv", "xlsx", "xls", "json"].includes(ctx.ext) ? "tableau_emprunts" : "prospectus";
            rec.natureLabel = NATURE_LABELS[rec.nature]; rec.tags = [rec.nature]; rec.confidence = 0.4;
          }
          if (hasEmpData(emp)) {
            rec.emprunt = emp;
            if (!rec.emprunts.length && emp.montant && typeof emp.taux === "number" && emp.echeance) {
              rec.emprunts = [{ id: emp.isin || "IMP-01", nom: emp.intitule || "Emprunt importé", emetteur: emp.emetteur || SOCIETE_EMETTEUR, secteur: null, montant: round(emp.montant / 1e6, 3), taux: emp.taux == null ? null : emp.taux, jouissance: emp.jouissance || null, echeance: emp.echeance || null, dur: emp.maturite == null ? null : emp.maturite, spread: null }];
              if (emp.isin) rec.emprunts[0].isin = emp.isin;
            }
          }
          /* états financiers / comptes */
          const acc = extractAccounts(det, ctx);
          if (acc) { rec.accounts = { type: acc.type, nbComptes: acc.nbComptes, classes: acc.classes, detail: acc.detail }; rec.financials = acc.financials; }
          if (!rec.financials && (det.tags.includes("etats_synthese") || det.nature === "inconnu")) {
            const fin = extractFinancials(ctx, det);
            if (Object.values(fin).filter(v => typeof v === "number").length >= 2) rec.financials = fin;
          }
          if (rec.financials) rec.ratios = computeRatios(rec.financials);
          /* IA : uniquement Émetteur avec clé API, si le moteur local est insuffisant */
          const weak = rec.nature === "inconnu" || (!rec.emprunt && !(rec.financials && Object.keys(rec.financials).length > 4));
          try { await window.facgExtract(ctx, rec, getApiConfig, callAiApi); } catch (e) { rec.warnings.push("Extraction : " + e.message); }
          if (rec.ratios == null && rec.financials) rec.ratios = computeRatios(rec.financials);
          const got = (rec.identity ? 1 : 0) + (rec.emprunt ? 1 : 0) + (rec.emprunts.length ? 1 : 0) + (rec.financials ? 1 : 0) + (rec.accounts ? 1 : 0);
          rec.status = got ? (rec.nature === "inconnu" ? "partiel" : "ok") : "vide";
          if (!got) rec.warnings.push("Aucune donnée financière ou contractuelle reconnue.");
        } catch (err) {
          rec.status = "erreur"; rec.warnings.push(err && err.message ? err.message : String(err));
        }
        rec.summaryText = summarize(rec);
        store.documents[docId] = rec;
        persist();
        return rec;
      }

      function remove(docId) { if (store.documents[docId]) { delete store.documents[docId]; persist(); } }
      function reset() { store = emptyStore(); persist(); }
/* ===== Moteur universel : formats, OCR, langues, devises, validation ===== */
const OFFICE_ZIP = ["pptx", "odp", "odt"], BIN_OLD = ["doc", "ppt"];
const digits = s => String(s).replace(/[٠-٩۰-۹]/g, c => (c.charCodeAt(0) & 15)).replace(/٫/g, ".").replace(/٬/g, ",").replace(/[−–]/g, "-");
const CUR = [["MAD", /\b(MAD|DHS?|[KM]M?DH|dirhams?)\b|درهم/i], ["EUR", /€|\bEUR\b|\beuros?\b/i], ["USD", /US\$|\$|\bUSD\b|dollars?\b|دولار/i], ["GBP", /£|\bGBP\b/], ["CHF", /\bCHF\b/], ["JPY", /\bJPY\b|¥|円/], ["CNY", /\bCNY\b|\bRMB\b|人民币/], ["SAR", /\bSAR\b|ريال سعودي/], ["AED", /\bAED\b/], ["XOF", /\bXOF\b|F ?CFA/], ["TND", /\bTND\b/], ["DZD", /\bDZD\b/], ["EGP", /\bEGP\b/], ["CAD", /\bCAD\b/]];
const currencyOf = s => { const c = CUR.find(x => x[1].test(s)); return c ? c[0] : null; };
function scaleX(s) {
  if (/\b(mds?|mrds?|milliards?|billions?|bn|mmdh)\b|مليار/i.test(s)) return 1e9;
  if (/\b(millions?|millones|millionen|mio|mn|mdh|mmad|m ?(dh|mad|eur|usd))\b|مليون|ملايين|[(\s]M[€$)]/i.test(s)) return 1e6;
  if (/\b(milliers|thousands?|miles|tausend|kdh|kmad|keur|kusd)\b|\bk ?(dh|mad|eur|usd)\b|K[€$]|000s|آلاف|الآلاف/i.test(s)) return 1e3;
  return null;
}
function langOf(t) {
  t = t.slice(0, 6000).toLowerCase();
  const n = re => (t.match(re) || []).length;
  if (n(/[\u0600-\u06ff]/g) > 30) return "ar";
  if (n(/[\u3040-\u30ff]/g) > 20) return "ja";
  if (n(/[\u4e00-\u9fff]/g) > 30) return "zh";
  if (n(/[\u0400-\u04ff]/g) > 30) return "ru";
  const sc = [["fr", /\b(le|les|des|et|du|au|résultat)\b/g], ["en", /\b(the|and|of|for|income|total assets)\b/g], ["es", /\b(el|los|del|y|ingresos)\b/g], ["de", /\b(der|die|und|für|umsatz)\b/g], ["it", /\b(il|gli|della|e|ricavi)\b/g], ["pt", /\b(os|das|em|não|receitas)\b/g]].map(x => [x[0], n(x[1])]).sort((a, b) => b[1] - a[1]);
  return sc[0][1] > 2 ? sc[0][0] : "und";
}
/* [code, état, libellés multilingues] — l'ordre va du plus précis au plus général */
const STD = [
  ["resultatExploitation", "CR", /r[ée]sultat (d'exploitation|op[ée]rationnel)|operating (income|profit)|resultado de explotaci|betriebsergebnis|نتيجة الاستغلال|الربح التشغيلي/i],
  ["resultatFinancier", "CR", /r[ée]sultat financier|financial (result|income)|النتيجة المالية/i],
  ["resultatNet", "CR", /r[ée]sultat net|net (income|profit)|resultado neto|jahres[üu]berschuss|utile netto|lucro l[íi]quido|صافي (الربح|الدخل)|النتيجة الصافية/i],
  ["ca", "CR", /chiffre d.affaires|revenues?\b|net sales|turnover|cifra de negocios|ingresos|umsatz|ricavi|receitas|رقم (المعاملات|الأعمال)|الإيرادات/i],
  ["ebitda", "CR", /ebitda|exc[ée]dent brut/i],
  ["dotations", "CR", /dotations|depreciation|amortisation|amortization|abschreibung|الإهلاك|مخصصات/i],
  ["chargesFinancieres", "CR", /charges financi|interest expense|finance costs?|gastos financieros|zinsaufwand|تكاليف التمويل|التكاليف المالية/i],
  ["capitauxPropres", "BILAN", /capitaux propres|fonds propres|(shareholders'?|total) equity|patrimonio neto|eigenkapital|حقوق (الملكية|المساهمين)/i],
  ["totalBilan", "BILAN", /total (du )?(bilan|actif|assets)|total activo|bilanzsumme|مجموع (الأصول|الموجودات)|إجمالي الأصول/i],
  ["empruntsObligataires", "BILAN", /emprunts obligataires|bonds (payable|issued)|سندات/i],
  ["dettesFinancement", "BILAN", /dettes? (de financement|financi)|borrowings|financial debt|deuda financiera|القروض|ديون التمويل/i],
  ["tresoreriePassif", "BILAN", /tr[ée]sorerie.{0,3}passif|bank overdraft/i],
  ["fluxExploitation", "FLUX", /flux.{0,30}(exploitation|op[ée]rationnel)|operating (activities|cash flow)|الأنشطة التشغيلية/i],
  ["fluxInvestissement", "FLUX", /flux.{0,30}investissement|investing activities|الأنشطة الاستثمارية/i],
  ["fluxFinancement", "FLUX", /flux.{0,30}financement|financing activities|الأنشطة التمويلية/i],
  ["tresorerieActif", "BILAN", /tr[ée]sorerie|cash and cash|liquid assets|النقد|الخزينة/i]
];
const periodOf = c => {
  const s = digits(c).trim(); let m;
  if (s.length > 40) return null;
  if ((m = s.match(/\b([STQH])([1-4])[ \-\/]?(20\d\d)\b/i))) return { periode: m[0], type: /[SH]/i.test(m[1]) ? "semestrielle" : "trimestrielle" };
  if (/semest|half.year|النصف/i.test(s)) return { periode: s, type: "semestrielle" };
  if (/trimest|quarter|الربع/i.test(s)) return { periode: s, type: "trimestrielle" };
  if ((m = s.match(/^(?:FY|exercice|year|au|as at)?[\s:]*(?:\d{1,2}[\/.\-]\d{1,2}[\/.\-])?(20\d\d)$/i))) return { periode: s, type: /(30[\/.\-]0?6)/.test(s) ? "semestrielle" : "annuelle" };
  return null;
};
function extractStandard(ctx, lang) {
  const docCur = currencyOf(ctx.text), docScale = scaleX(ctx.text.slice(0, 3000));
  const tables = ctx.tables.length ? ctx.tables : textToTables(ctx.text);
  const out = { devise: docCur, etats: { CR: [], BILAN: [], FLUX: [] }, postesAdditionnels: [], tableaux: [] };
  tables.forEach(tb => {
    const head = tb.name + " " + tb.rows.slice(0, 5).map(r => r.join(" ")).join(" ");
    const devise = currencyOf(head) || docCur, mult = scaleX(head) || docScale || 1;
    const comma = tb.rows.some(r => r.some(c => /\d,\d{3}\.\d/.test(String(c)))) || lang === "en";
    let cols = {};
    out.tableaux.push({ nom: tb.name, devise: devise || "absente", multiplicateur: mult });
    tb.rows.forEach(r => {
      const per = r.map(c => periodOf(String(c)));
      if (per.some(Boolean) && !r.some(c => STD.some(x => x[2].test(String(c))))) { cols = per; return; }
      const li = r.findIndex(c => /\p{L}{2}/u.test(String(c)) && parseNum(c) == null);
      if (li < 0) return;
      const valeurs = [];
      r.forEach((c, i) => {
        if (i === li) return;
        let raw = digits(String(c)).trim();
        if (comma && typeof c !== "number" && /^\(?-?\d{1,3}(,\d{3})+(\.\d+)?\)?$/.test(raw)) raw = raw.replace(/,/g, "");
        const v = typeof c === "number" ? c : parseNum(raw);
        if (v == null) return;
        const pct = /%/.test(raw), m = pct ? 1 : mult;
        valeurs.push({ brut: String(c), multiplicateur: m, normalise: v * m, devise: pct ? null : devise || "absente", periode: cols[i] ? cols[i].periode : "absente", typePeriode: cols[i] ? cols[i].type : "absente" });
      });
      if (!valeurs.length) return;
      const libelle = String(r[li]).trim(), hit = STD.find(x => x[2].test(libelle));
      if (hit) out.etats[hit[1]].push({ code: hit[0], libelleOrigine: libelle, valeurs });
      else if (out.postesAdditionnels.length < 200) out.postesAdditionnels.push({ libelleOrigine: libelle, valeurs });
    });
  });
  const vus = new Set([].concat(...Object.values(out.etats)).map(x => x.code));
  out.absents = STD.map(x => x[0]).filter(c => !vus.has(c));
  return out;
}
/* Lecture : formats supplémentaires */
function loadZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"; s.onload = () => ok(window.JSZip); s.onerror = () => ko(new Error("Lecteur d'archives indisponible")); document.head.appendChild(s); });
}
const unxml = x => x.replace(/<\/(a:p|text:p|text:h|a:tr|table:table-row|tr|p|div|row)>/g, "\n").replace(/<\/(a:tc|table:table-cell|td|th)>/g, "  ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#160;|&nbsp;/g, " ");
const seen = new Map();
const readBase = readContent;
readContent = async function (blob, name) {
  const ext = extOf(name), known = ["pdf", "xlsx", "xls", "csv", "docx", "txt", "json"].concat(IMG_EXT);
  let text = null;
  if (["xlsm", "xlsb", "ods"].includes(ext)) { const t = await readXlsx(blob); const c = { ext: "xlsx", extra: {}, tables: t, text: t.map(x => x.rows.map(r => r.join("  ")).join("\n")).join("\n") }; seen.set(name, c); return c; }
  if (OFFICE_ZIP.includes(ext)) {
    const zip = await (await loadZip()).loadAsync(await blob.arrayBuffer());
    const files = Object.keys(zip.files).filter(f => /^ppt\/(slides|charts)\/[^/]+\.xml$|^content\.xml$/.test(f)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    text = "";
    for (const f of files) text += unxml(await zip.files[f].async("string")) + "\n";
    const imgs = Object.keys(zip.files).filter(f => /media\/.+\.(png|jpe?g)$/i.test(f)).slice(0, 15);
    if (text.replace(/\s/g, "").length < 40 && imgs.length) { const src = []; for (const f of imgs) src.push(await prepImage(await zip.files[f].async("blob"))); text = await ocrSources(src); }
  } else if (BIN_OLD.includes(ext)) {
    const buf = await blob.arrayBuffer();
    text = ["utf-16le", "windows-1252"].map(e => (new TextDecoder(e).decode(buf).match(/[\p{L}\p{N}\p{P}\p{Zs}\t\r€$%]{5,}/gu) || []).join("\n")).sort((a, b) => (b.match(/ /g) || []).length - (a.match(/ /g) || []).length)[0];
  } else if (!known.includes(ext)) {
    text = await blob.text();
    if (/[\u0000-\u0008]/.test(text.slice(0, 2000))) throw new Error("Format binaire non décodable (" + (ext || "?") + ") : convertissez-le en PDF ou en image PNG.");
    if (ext === "rtf") text = text.replace(/\\(par|row)\b/g, "\n").replace(/\\(tab|cell)\b/g, "  ").replace(/\\[a-z]+-?\d* ?|[{}]/g, "");
    else if (/^(html?|xml)$/.test(ext)) text = unxml(text);
  }
  const ctx = text == null ? await readBase(blob, name) : { text, tables: textToTables(text), ext, extra: { ocr: false } };
  seen.set(name, ctx);
  return ctx;
};
/* PDF mixtes : OCR des seules pages sans texte sélectionnable */
const pdfBase = readPdf;
readPdf = async function (blob) {
  const r = await pdfBase(blob);
  if (r.ocr || !r.pos.length) return r;
  const n = {}; r.pos.forEach(i => { n[i.p] = (n[i.p] || 0) + i.s.length; });
  const vides = []; for (let p = 1; p <= Math.min(r.pages, 40); p++) if ((n[p] || 0) < 40) vides.push(p);
  if (vides.length) try {
    const pdf = await window.pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
    const t = await ocrPdfPages({ numPages: vides.length, getPage: i => pdf.getPage(vides[i - 1]) });
    r.text += "\n" + t; r.raw += "\n" + t; r.ocr = true;
  } catch (e) { r.ocrError = e.message; }
  return r;
};
/* Validation : Accepté / Accepté avec avertissement / Rejeté */
const analyzeBase = analyze;
analyze = async function (docId, blob, name) {
  const rec = await analyzeBase(docId, blob, name), ctx = seen.get(name);
  seen.delete(name);
  const chiffres = !!ctx && /\d{3}|\d\s?%|\d[.,]\d|[€$£]\s?\d/.test(digits(ctx.text));
  if (!ctx || !chiffres) {
    rec.validation = { statut: "Rejeté", motifs: [ctx ? "Aucune donnée financière chiffrée détectée." : (rec.warnings[0] || "Fichier corrompu ou illisible.")] };
    rec.status = ctx ? "vide" : "erreur";
  } else {
    const lang = langOf(ctx.text), x = extractStandard(ctx, lang), motifs = [];
    rec.langue = lang; rec.extraction = x;
    if (ctx.extra.ocr) motifs.push("Texte issu d'un OCR : valeurs à vérifier.");
    if (BIN_OLD.includes(extOf(name))) motifs.push("Ancien format binaire : lecture partielle.");
    if (!x.devise) motifs.push("Devise absente du document.");
    if (x.absents.length) motifs.push("Document partiel : " + x.absents.length + " postes standard absents.");
    if (x.devise && x.devise !== "MAD") {
      /* Jamais de montant étranger présenté comme des MAD */
      rec.financials = rec.ratios = null; rec.emprunts = []; if (rec.emprunt) delete rec.emprunt.montant;
      motifs.push("Devise " + x.devise + " : montants conservés dans l'extraction, sans conversion.");
    } else {
      /* Complète les indicateurs que la lecture initiale n'a pas reconnus (ex. arabe, espagnol) */
      [].concat(...Object.values(x.etats)).forEach(p => {
        rec.financials = rec.financials || { periode: null, unite: "MAD" };
        if (rec.financials[p.code] == null) rec.financials[p.code] = p.valeurs[0].normalise;
      });
      if (rec.financials) rec.ratios = computeRatios(rec.financials);
    }
    if (rec.status === "vide" || rec.status === "erreur") rec.status = "partiel";
    rec.validation = { statut: motifs.length ? "Accepté avec avertissement" : "Accepté", motifs };
    motifs.forEach(m => { if (!rec.warnings.includes(m)) rec.warnings.push(m); });
  }
  rec.summaryText = summarize(rec);
  store.documents[docId] = rec; persist();
  return rec;
};


      return {
        analyze, remove, reset, readContent, parseNum, parseDate, isSupported, SUPPORTED, NATURE_LABELS,
        get: id => store.documents[id] || null,
        getData: () => store,
        reload: () => { store = loadStore(); window.importedFinancialData = store; },
        has: id => !!store.documents[id],
        hasEmpData: hasEmpData
      };
    })();
    window.FACGImport = FACGImport;

    /* Pastille de statut + synthèse extraite dans la ligne du référentiel */
    function updateRowBadge(docId) {
      const tr = document.querySelector('#docsTbody tr[data-doc-id="' + docId + '"]'); if (!tr) return;
      const rec = FACGImport.get(docId);
      const sub = tr.querySelector(".doc-sub"), st = tr.querySelector(".doc-status");
      if (!rec) return;
      const cls = rec.status === "ok" ? "status-ok" : (rec.status === "erreur" ? "status-danger" : "status-warn");
      const label = rec.status === "erreur" ? "Erreur d'analyse" : (rec.status === "non_supporte" ? "Non analysable" : (rec.status === "vide" ? "Aucune donnée" : rec.natureLabel));
      if (st) st.innerHTML = '<span class="status ' + cls + '"><span class="dot"></span>' + escapeHtml(label) + '</span>';
      if (sub) sub.textContent = rec.status === "erreur" ? (rec.warnings[0] || "Analyse impossible") : (rec.summaryText ? "Données extraites : " + rec.summaryText : (rec.warnings[0] || "Fichier importé — sauvegardé localement"));
      renderSyncUi();
    }
    async function openExtractionViewer(docId) {
      const rec = FACGImport.get(docId);
      const doc = await dbGetDoc(docId);
      if (!rec) return showToast("Aucune donnée extraite pour ce fichier.", "info");
      currentPreviewDoc = doc || null;
      filePreviewTitle.textContent = "Données extraites — " + rec.name;
      filePreviewBody.innerHTML = "";
      const view = Object.assign({}, rec); if (view.accounts) view.accounts = Object.assign({}, view.accounts, { detail: (view.accounts.detail || []).slice(0, 40) });
      const pre = document.createElement("pre");
      pre.className = "w-full h-full overflow-auto bg-white p-5 rounded-lg border border-slate-200 text-xs font-mono text-navy-900 whitespace-pre-wrap";
      pre.textContent = JSON.stringify(view, null, 2);
      filePreviewBody.appendChild(pre);
      filePreviewModal.classList.remove("hidden"); filePreviewModal.classList.add("flex");
    }
    async function runImportAnalysis(docObj) {
      if (!FACGImport.isSupported(docObj.name)) return null;
      const tr = document.querySelector('#docsTbody tr[data-doc-id="' + docObj.id + '"]');
      const st = tr && tr.querySelector(".doc-status");
      if (st) st.innerHTML = '<span class="status status-info"><span class="dot"></span><i class="fa-solid fa-circle-notch fa-spin text-[10px]"></i> Analyse…</span>';
      const rec = await FACGImport.analyze(docObj.id, docObj.blob, docObj.name);
      updateRowBadge(docObj.id);
      return rec;
    }

    function renderUploadedRow(doc) {
      const tbody = $("#docsTbody");
      const meta = fileIconMeta(doc.name);
      const tr = document.createElement("tr");
      tr.className = "doc-row bg-emerald-50/30 hover:bg-emerald-50/60";
      tr.dataset.name = doc.name.toLowerCase();
      tr.dataset.docId = doc.id;
      tr.innerHTML =
        '<td class="td"><div class="flex items-center gap-3">' +
          '<span class="w-9 h-9 shrink-0 rounded-lg ' + meta.cls + ' flex items-center justify-center ring-1"><i class="fa-solid ' + meta.icon + '"></i></span>' +
          '<div class="min-w-0">' +
            '<p class="font-semibold text-navy-900 break-all">' + escapeHtml(doc.name) + '</p>' +
            '<p class="doc-sub text-xs text-slate-500">Fichier importé — sauvegardé localement</p>' +
          '</div></div></td>' +
        '<td class="td"><span class="status status-info"><span class="dot"></span>' + meta.type + '</span></td>' +
        '<td class="td hidden md:table-cell text-slate-600 num text-[13px]">' + formatBytes(doc.size) + '</td>' +
        '<td class="td hidden lg:table-cell text-slate-600 num text-[13px]">' + escapeHtml(doc.dateStr) + '</td>' +
        '<td class="td doc-status"><span class="status status-ok"><span class="dot"></span>Ajouté</span></td>' +
        '<td class="td text-right whitespace-nowrap">' +
          '<button type="button" class="doc-action doc-sync-btn emetteur-only text-gold-600 border-gold-300/70 bg-gold-100/50 hover:bg-gold-100 hidden" title="Activer ce fichier comme source des modules" aria-label="Activer comme source"><i class="fa-solid fa-bolt"></i></button> ' +
          '<button type="button" class="doc-action doc-data text-blue-600 border-blue-200 bg-blue-50/60 hover:bg-blue-100" title="Données extraites" aria-label="Données extraites"><i class="fa-solid fa-database"></i></button> ' +
          '<button type="button" class="doc-action doc-ai text-gold-600 border-gold-300/70 bg-gold-100/50 hover:bg-gold-100" title="Analyser avec l\'IA et remplir le formulaire" aria-label="Analyser avec l\'IA"><i class="fa-solid fa-wand-magic-sparkles"></i></button> ' +
          '<button type="button" class="doc-action doc-view" title="Aperçu" aria-label="Aperçu"><i class="fa-solid fa-eye"></i></button> ' +
          '<button type="button" class="doc-action doc-dl" title="Télécharger" aria-label="Télécharger"><i class="fa-solid fa-download"></i></button> ' +
          '<button type="button" class="doc-action doc-del" title="Supprimer" aria-label="Supprimer"><i class="fa-solid fa-trash-can"></i></button>' +
        '</td>';

      tr.querySelector(".doc-ai").addEventListener("click", function () { analyzeUploadedDoc(doc.id, this); });
      tr.querySelector(".doc-data").addEventListener("click", () => openExtractionViewer(doc.id));
      tr.querySelector(".doc-sync-btn").addEventListener("click", () => activateSource(doc.id));
      tr.querySelector(".doc-view").addEventListener("click", () => openUploadedPreview(doc.id));
      tr.querySelector(".doc-dl").addEventListener("click", async () => {
        const d = await dbGetDoc(doc.id);
        if (d && d.blob) {
          triggerDownloadBlob(d.blob, d.name);
          showToast("Téléchargement lancé : « " + d.name + " »", "success");
        }
      });
      tr.querySelector(".doc-del").addEventListener("click", async () => {
        await dbDeleteDoc(doc.id);
        unmarkDoc(doc.id);
        FACGImport.remove(doc.id);   /* l'événement facg:imported-data-changed resynchronise les modules */
        tr.remove();
        refreshCount();
        showToast("Document « " + doc.name + " » supprimé.", "warning");
      });

      tbody.insertBefore(tr, tbody.firstChild);
      if (FACGImport.has(doc.id)) updateRowBadge(doc.id);
    }

    async function handleAddedFiles(fileList) {
      if (denyIfLocked()) return;
      const files = Array.from(fileList || []);
      if (!files.length) return;
      const todayStr = new Date().toLocaleDateString("fr-FR");
      let added = 0;
      const newDocs = [];
      for (const f of files) {
        if (f.size > 20 * 1024 * 1024) {
          showToast("« " + f.name + " » dépasse la limite de 20 Mo.", "warning");
          continue;
        }
        const docObj = {
          id: "doc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          name: f.name,
          size: f.size,
          type: f.type,
          dateStr: todayStr,
          blob: f
        };
        try {
          await dbPutDoc(docObj);
          document.dispatchEvent(new Event("facg:docs-changed"));
          renderUploadedRow(docObj);
          added++;
          newDocs.push(docObj);
          if (currentRole === "emetteur") markDocUnsaved(docObj.id);
        } catch (err) {
          showToast("Impossible de sauvegarder « " + f.name + " » : " + err.message, "error");
        }
      }
      refreshCount();
      if (added > 0) {
        showToast(added + " fichier(s) ajouté(s) au référentiel." + (currentRole === "emetteur" ? " Analyse automatique en cours…" : ""), "success");
        {
          const recs = [];
          for (const d of newDocs) { try { const r = await runImportAnalysis(d); if (r) recs.push(r); } catch (_) {} }
          if (recs.length) {
            const ok = recs.filter(r => r.status === "ok" || r.status === "partiel");
            showToast(ok.length ? ok.map(r => "« " + r.name + " » : " + r.natureLabel + (r.summaryText ? " (" + r.summaryText + ")" : "")).join(" — ") : "Fichier(s) importé(s) mais aucune donnée reconnue.", ok.length ? "success" : "warning");
            if (currentRole === "emetteur") onImported(recs);   /* v2.6 : Étape 2 — synchronisation des modules */
          }
        }
      }
    }

    /* Analyse (en arrière-plan) des fichiers déjà présents mais jamais analysés */
    let pendingRunning = false;
    async function analyzePendingDocs() {
      if (currentRole !== "emetteur" || pendingRunning || emitterLocked()) return;
      pendingRunning = true;
      try {
        const docs = await dbGetAllDocs();
        for (const d of docs) { if (d.blob && FACGImport.isSupported(d.name) && !FACGImport.has(d.id)) { try { await runImportAnalysis(d); } catch (_) {} } }
      } catch (_) {}
      pendingRunning = false;
    }
    async function initStoredDocs() {
      /* Masquer les documents démo précédemment supprimés */
      let delDemos = [];
      try { delDemos = JSON.parse(localStorage.getItem(DEL_DEMO_KEY) || "[]"); } catch (_) {}
      $$("#docsTbody .doc-row").forEach(row => {
        if (delDemos.includes(row.dataset.name)) row.remove();
      });

      /* Charger les fichiers persistés dans IndexedDB */
      try {
        const docs = await dbGetAllDocs();
        docs.forEach(d => renderUploadedRow(d));
        analyzePendingDocs();
      } catch (_) {}
      refreshCount();
    }

    /* Actions sur les documents de démonstration initiaux */
    $$("#docsTbody .doc-view").forEach(b => b.addEventListener("click", () => {
      showToast("Document de démonstration : « " + b.dataset.file + " ». Importez vos propres fichiers pour un aperçu réel.", "info");
    }));
    $$("#docsTbody .doc-dl").forEach(b => b.addEventListener("click", () => {
      const blob = new Blob(["Document de démonstration FACG-Vision : " + b.dataset.file], { type: "text/plain;charset=utf-8" });
      triggerDownloadBlob(blob, b.dataset.file.replace(/\.[^.]+$/, "") + "_demo.txt");
      showToast("Téléchargement lancé : « " + b.dataset.file + " »", "success");
    }));
    $$("#docsTbody .doc-del").forEach(b => b.addEventListener("click", () => {
      const tr = b.closest("tr");
      const name = tr.dataset.name;
      let delDemos = [];
      try { delDemos = JSON.parse(localStorage.getItem(DEL_DEMO_KEY) || "[]"); } catch (_) {}
      if (!delDemos.includes(name)) delDemos.push(name);
      localStorage.setItem(DEL_DEMO_KEY, JSON.stringify(delDemos));
      tr.remove();
      refreshCount();
      showToast("Document supprimé du référentiel.", "warning");
    }));

    /* ---------- Zone de dépôt ---------- */
    const dz = $("#dropzone");
    const fi = $("#fileInput");
    const DZ_ON = ["border-blue-500", "bg-blue-50"];
    const DZ_OFF = ["border-slate-300", "bg-white/50"];
    $("#btnAddDoc").addEventListener("click", () => fi.click());
    dz.addEventListener("click", () => fi.click());
    fi.addEventListener("change", () => {
      if (fi.files.length) {
        handleAddedFiles(fi.files);
        fi.value = "";
      }
    });
    dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.remove(...DZ_OFF); dz.classList.add(...DZ_ON); });
    dz.addEventListener("dragleave", () => { dz.classList.remove(...DZ_ON); dz.classList.add(...DZ_OFF); });
    dz.addEventListener("drop", e => {
      e.preventDefault();
      dz.classList.remove(...DZ_ON); dz.classList.add(...DZ_OFF);
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length > 0) handleAddedFiles(files);
      else showToast("Aucun fichier détecté lors du dépôt.", "warning");
    });

    /* Initialisation API, Formulaire sauvegardé et Documents persistés */
    updateApiStatusIndicator();
    loadFormFromStorage();
    initStoredDocs();

    /* ---------- Recherche de documents ---------- */
    $("#searchInput").addEventListener("input", e => {
      const q = e.target.value.trim().toLowerCase();
      let n = 0;
      $$(".doc-row").forEach(r => {
        const hit = !q || (r.dataset.name + " " + r.textContent).toLowerCase().includes(q);
        r.classList.toggle("hidden", !hit);
        if (hit) n++;
      });
      $("#noResults").classList.toggle("hidden", n > 0);
      $("#docCount").textContent = n + " document" + (n > 1 ? "s" : "") + (q ? " trouvé" + (n > 1 ? "s" : "") : "");
    });

    /* ================================================================
       WIDGETS D'ANALYSE — rendu SVG (courbe des taux, spreads, MASI, risques)
       Données indicatives de démonstration, cohérentes entre elles.
       ================================================================ */
    const SVGNS = "http://www.w3.org/2000/svg";
    const svgEl = (tag, attrs) => {
      const el = document.createElementNS(SVGNS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      return el;
    };
    const nfPct = v => v.toFixed(2).replace(".", ",") + " %";
    const chartTip = $("#chartTip");

    const COURBE = {
      labels: ["6 mois", "1 an", "2 ans", "3 ans", "5 ans", "7 ans", "10 ans", "15 ans"],
      actuelle: [2.85, 2.95, 3.10, 3.25, 3.55, 3.80, 4.10, 4.45],
      precedente: [2.60, 2.75, 2.95, 3.15, 3.50, 3.80, 4.15, 4.55]
    };
    const SPREADS = {
      labels: ["T1 25", "T2 25", "T3 25", "T4 25", "T1 26", "T2 26", "T3 26", "T4 26"],
      ocp: [112, 108, 104, 97, 93, 90, 86, 82],
      secteur: [78, 77, 76, 76, 75, 75, 74, 74]
    };

    function bindTip(el, text) {
      el.addEventListener("pointerenter", () => { chartTip.textContent = text; chartTip.classList.remove("opacity-0"); });
      el.addEventListener("pointermove", e => {
        chartTip.style.left = Math.min(window.innerWidth - 180, e.clientX + 14) + "px";
        chartTip.style.top = Math.max(8, e.clientY - 36) + "px";
      });
      el.addEventListener("pointerleave", () => chartTip.classList.add("opacity-0"));
    }

    /* ----- Courbe des taux ----- */
    function renderCourbe() {
      const svg = $("#chartCourbe");
      if (!svg) return;
      svg.innerHTML = "";
      const W = 640, H = 300, L = 46, R = 14, T = 16, B = 36;
      const iw = W - L - R, ih = H - T - B;
      const yMin = 2.4, yMax = 4.8;
      const X = i => L + i * (iw / (COURBE.labels.length - 1));
      const Y = v => T + (1 - (v - yMin) / (yMax - yMin)) * ih;

      const defs = svgEl("defs", {});
      defs.innerHTML = '<linearGradient id="gradCourbe" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#2563eb" stop-opacity="0.22"/>' +
        '<stop offset="1" stop-color="#2563eb" stop-opacity="0"/></linearGradient>';
      svg.appendChild(defs);

      [2.5, 3.0, 3.5, 4.0, 4.5].forEach(v => {
        svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: Y(v).toFixed(1), y2: Y(v).toFixed(1), stroke: "#e2e8f0", "stroke-width": 1 }));
        const t = svgEl("text", { x: L - 8, y: (Y(v) + 4).toFixed(1), "text-anchor": "end", "font-size": 11, fill: "#627d98", "font-family": "JetBrains Mono, monospace" });
        t.textContent = v.toFixed(1).replace(".", ",");
        svg.appendChild(t);
      });
      COURBE.labels.forEach((lb, i) => {
        const t = svgEl("text", { x: X(i).toFixed(1), y: H - 12, "text-anchor": "middle", "font-size": 10.5, fill: "#627d98" });
        t.textContent = lb;
        svg.appendChild(t);
      });

      const pts = arr => arr.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1)).join(" ");
      svg.appendChild(svgEl("path", {
        d: "M" + pts(COURBE.actuelle) + " L" + X(COURBE.actuelle.length - 1).toFixed(1) + "," + (H - B) + " L" + L + "," + (H - B) + " Z",
        fill: "url(#gradCourbe)", "class": "chart-area"
      }));
      svg.appendChild(svgEl("polyline", { points: pts(COURBE.precedente), fill: "none", stroke: "#9fb3c8", "stroke-width": 2, "stroke-dasharray": "5 5", "stroke-linecap": "round", "stroke-linejoin": "round" }));
      svg.appendChild(svgEl("polyline", { points: pts(COURBE.actuelle), fill: "none", stroke: "#2563eb", "stroke-width": 2.5, "stroke-linecap": "round", "stroke-linejoin": "round", "class": "chart-anim", pathLength: 1 }));

      COURBE.actuelle.forEach((v, i) => {
        const g = svgEl("g", { style: "cursor:pointer" });
        g.appendChild(svgEl("circle", { cx: X(i).toFixed(1), cy: Y(v).toFixed(1), r: 10, fill: "transparent" }));
        g.appendChild(svgEl("circle", { cx: X(i).toFixed(1), cy: Y(v).toFixed(1), r: 4, fill: "#fff", stroke: "#2563eb", "stroke-width": 2 }));
        bindTip(g, COURBE.labels[i] + " · T4 2026 — " + nfPct(v));
        svg.appendChild(g);
      });
    }

    /* ----- Spreads de crédit ----- */
    function renderSpreads() {
      const svg = $("#chartSpread");
      if (!svg) return;
      const ss = spreadSeries();
      const nowV = ss.issuer[ss.issuer.length - 1];
      const tr = nowV - ss.issuer[0], vs = nowV - ss.secteur[ss.secteur.length - 1];
      $("#spreadTitle").textContent = ss.title;
      $("#spreadLegend").textContent = ss.name;
      $("#spStatNow").textContent = "+" + nowV + " PB";
      const trEl = $("#spStatTrend");
      trEl.textContent = signed(tr, 0, " PB");
      trEl.className = "num " + (tr <= 0 ? "text-emerald-600" : "text-red-600");
      $("#spStatVs").textContent = signed(vs, 0, " PB");

      svg.innerHTML = "";
      const W = 640, H = 280, L = 52, R = 14, T = 16, B = 36;
      const iw = W - L - R, ih = H - T - B;
      const both = ss.issuer.concat(ss.secteur);
      const yMin = Math.min(60, Math.floor((Math.min.apply(null, both) - 8) / 10) * 10);
      const yMax = Math.max(130, Math.ceil((Math.max.apply(null, both) + 8) / 10) * 10);
      const X = i => L + i * (iw / (ss.labels.length - 1));
      const Y = v => T + (1 - (v - yMin) / (yMax - yMin)) * ih;

      const defs = svgEl("defs", {});
      defs.innerHTML = '<linearGradient id="gradSpread" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#c9a227" stop-opacity="0.30"/>' +
        '<stop offset="1" stop-color="#c9a227" stop-opacity="0"/></linearGradient>';
      svg.appendChild(defs);

      for (let v = yMin + 10; v <= yMax; v += 20) {
        svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: Y(v).toFixed(1), y2: Y(v).toFixed(1), stroke: "#e2e8f0", "stroke-width": 1 }));
        const t = svgEl("text", { x: L - 8, y: (Y(v) + 4).toFixed(1), "text-anchor": "end", "font-size": 11, fill: "#627d98", "font-family": "JetBrains Mono, monospace" });
        t.textContent = v + " pb";
        svg.appendChild(t);
      }
      ss.labels.forEach((lb, i) => {
        const t = svgEl("text", { x: X(i).toFixed(1), y: H - 12, "text-anchor": "middle", "font-size": 10.5, fill: "#627d98" });
        t.textContent = lb;
        svg.appendChild(t);
      });

      // Ligne cible à 90 pb
      svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: Y(90).toFixed(1), y2: Y(90).toFixed(1), stroke: "#2563eb", "stroke-width": 1.2, "stroke-dasharray": "4 4", opacity: 0.55 }));
      const tCible = svgEl("text", { x: W - R, y: (Y(90) - 6).toFixed(1), "text-anchor": "end", "font-size": 10, fill: "#2563eb", "font-weight": 600 });
      tCible.textContent = "cible ≤ 90 pb";
      svg.appendChild(tCible);

      const pts = arr => arr.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1)).join(" ");
      svg.appendChild(svgEl("path", {
        d: "M" + pts(ss.issuer) + " L" + X(ss.issuer.length - 1).toFixed(1) + "," + (H - B) + " L" + L + "," + (H - B) + " Z",
        fill: "url(#gradSpread)", "class": "chart-area"
      }));
      svg.appendChild(svgEl("polyline", { points: pts(ss.secteur), fill: "none", stroke: "#9fb3c8", "stroke-width": 2, "stroke-dasharray": "5 5", "stroke-linecap": "round", "stroke-linejoin": "round" }));
      svg.appendChild(svgEl("polyline", { points: pts(ss.issuer), fill: "none", stroke: "#c9a227", "stroke-width": 2.5, "stroke-linecap": "round", "stroke-linejoin": "round", "class": "chart-anim", pathLength: 1 }));

      ss.issuer.forEach((v, i) => {
        const g = svgEl("g", { style: "cursor:pointer" });
        g.appendChild(svgEl("circle", { cx: X(i).toFixed(1), cy: Y(v).toFixed(1), r: 10, fill: "transparent" }));
        g.appendChild(svgEl("circle", { cx: X(i).toFixed(1), cy: Y(v).toFixed(1), r: 4, fill: "#fff", stroke: "#c9a227", "stroke-width": 2 }));
        bindTip(g, ss.labels[i] + " · " + ss.name + " — +" + v + " pb");
        svg.appendChild(g);
      });
    }

    /* ----- Indice MASI — Bourse de Casablanca (données indicatives de démonstration) ----- */
    const MASI = {
      labels: ["S-11", "S-10", "S-9", "S-8", "S-7", "S-6", "S-5", "S-4", "S-3", "S-2", "S-1", "S0"],
      valeurs: [14890, 14935, 14880, 15010, 15070, 15030, 15140, 15200, 15260, 15330, 15410, 15483]
    };
    function renderMasi() {
      const svg = $("#chartMasi");
      if (!svg) return;
      svg.innerHTML = "";
      const W = 640, H = 240, L = 58, R = 14, T = 16, B = 30;
      const iw = W - L - R, ih = H - T - B;
      const yMin = 14800, yMax = 15600;
      const X = i => L + i * (iw / (MASI.valeurs.length - 1));
      const Y = v => T + (1 - (v - yMin) / (yMax - yMin)) * ih;

      const defs = svgEl("defs", {});
      defs.innerHTML = '<linearGradient id="gradMasi" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#059669" stop-opacity="0.22"/>' +
        '<stop offset="1" stop-color="#059669" stop-opacity="0"/></linearGradient>';
      svg.appendChild(defs);

      [14900, 15100, 15300, 15500].forEach(v => {
        svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: Y(v).toFixed(1), y2: Y(v).toFixed(1), stroke: "#e2e8f0", "stroke-width": 1 }));
        const t = svgEl("text", { x: L - 8, y: (Y(v) + 4).toFixed(1), "text-anchor": "end", "font-size": 11, fill: "#627d98", "font-family": "JetBrains Mono, monospace" });
        t.textContent = nf.format(v);
        svg.appendChild(t);
      });
      MASI.labels.forEach((lb, i) => {
        if (i % 2 !== 0) return; // un label sur deux pour aérer l'axe
        const t = svgEl("text", { x: X(i).toFixed(1), y: H - 10, "text-anchor": "middle", "font-size": 10.5, fill: "#627d98" });
        t.textContent = lb;
        svg.appendChild(t);
      });

      const pts = MASI.valeurs.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1));
      svg.appendChild(svgEl("path", {
        d: "M" + pts.join(" ") + " L" + X(MASI.valeurs.length - 1).toFixed(1) + "," + (H - B) + " L" + L + "," + (H - B) + " Z",
        fill: "url(#gradMasi)", "class": "chart-area"
      }));
      svg.appendChild(svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: "#059669", "stroke-width": 2.5, "stroke-linecap": "round", "stroke-linejoin": "round", "class": "chart-anim", pathLength: 1 }));

      MASI.valeurs.forEach((v, i) => {
        const g = svgEl("g", { style: "cursor:pointer" });
        g.appendChild(svgEl("circle", { cx: X(i).toFixed(1), cy: Y(v).toFixed(1), r: 10, fill: "transparent" }));
        g.appendChild(svgEl("circle", { cx: X(i).toFixed(1), cy: Y(v).toFixed(1), r: i === MASI.valeurs.length - 1 ? 4.5 : 3, fill: "#fff", stroke: "#059669", "stroke-width": 2 }));
        bindTip(g, "MASI · " + MASI.labels[i] + " — " + nf.format(v) + " pts");
        svg.appendChild(g);
      });
    }

    /* ----- Jauge DSCR ----- */
    function renderGauge() {
      const arc = $("#gaugeArc");
      if (!arc) return;
      const frac = window.__facgGaugeFrac != null ? window.__facgGaugeFrac : 0.70; // DSCR 2,1x / plafond 3,0x (v2.6 : suit les ratios importés)
      requestAnimationFrame(() => {
        setTimeout(() => arc.setAttribute("stroke-dasharray", (frac * 100) + " 100"), 120);
      });
    }

    /* ----- Sparklines des KPI ----- */
    function sparkline(id, data, color) {
      const svg = document.getElementById(id);
      if (!svg) return;
      const W = 110, H = 34, P = 3;
      const min = Math.min(...data), max = Math.max(...data);
      const X = i => P + i * ((W - 2 * P) / (data.length - 1));
      const Y = v => P + (1 - (v - min) / ((max - min) || 1)) * (H - 2 * P);
      const pts = data.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1)).join(" ");
      svg.appendChild(svgEl("polyline", { points: pts, fill: "none", stroke: color, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      svg.appendChild(svgEl("circle", { cx: X(data.length - 1).toFixed(1), cy: Y(data[data.length - 1]).toFixed(1), r: 2.6, fill: color }));
    }

    /* ----- Compteurs animés des KPI ----- */
    function runCountUps() {
      $$("[data-count]").forEach(el => {
        if (el.dataset.done) return;
        el.dataset.done = "1";
        const target = parseFloat(el.dataset.count);
        const dec = parseInt(el.dataset.dec || "0", 10);
        const nf2 = dec > 0 ? new Intl.NumberFormat("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : nf;
        const dur = 1200, t0 = performance.now();
        const step = t => {
          const p = Math.min(1, (t - t0) / dur);
          el.textContent = nf2.format(target * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }

    /* ----- Initialisation des widgets (au premier accès à l'app) ----- */
    let dashReady = false;
    function initDashboard() {
      if (dashReady) { refreshRoleViews(); return; }   /* reconnexion : seules les vues dépendant de l'espace sont recalculées */
      dashReady = true;
      renderCourbe();
      renderSpreads();
      renderMasi();
      renderGauge();
      renderDashKpis();      /* v2.4 : KPI calculés selon le périmètre (sparklines + compteurs animés) */
      initModules();   /* v2.3 : Portefeuille, Analyse, Risques, Prévisions, Rapports, Documentation */
    }

    /* ================================================================
       MODULES v2.3 — PORTEFEUILLE · ANALYSE · RISQUES · PRÉVISIONS ·
       RAPPORTS · DOCUMENTATION
       Réutilise les briques existantes : svgEl, bindTip, showToast,
       callAiApi (Gemini / OpenAI / Z.AI), getApiConfig, openApiModal,
       formatAiTextToHtml, triggerDownloadBlob, html2pdf.
       Données indicatives de démonstration, cohérentes avec le tableau
       de bord (encours 8,4 Mds MAD · taux moyen 5,12 % · durée 4,6 ans).
       ================================================================ */
    const VAL_MS = Date.UTC(2026, 10, 17);              // date de valorisation : 17/11/2026
    const VAL_LABEL = "17 novembre 2026";
    const PORTEFEUILLE_ALL = [];
    const PORTEFEUILLE_DEMO = PORTEFEUILLE_ALL.map(p => Object.assign({}, p, p.id === "OCP 028/2024" ? { isin: "MA0000282024" } : {}));
    /* Périmètre actif : l'administrateur voit tout, l'émetteur uniquement les lignes de sa société */
    let PORTEFEUILLE = PORTEFEUILLE_ALL.slice();
    const SECT_COL = { "Mines & Chimie": "#2563eb", "Énergie": "#c9a227", "Infrastructures": "#0ea5e9", "Banques": "#486581", "Télécoms": "#b0764a" };
    let MOD_DUR = 4.6;      // durée modifiée affichée au tableau de bord
    const VAR95_1A = 3.2;     // VaR 95 % · 1 an (% NAV) affichée au tableau de bord

    const nfd = (v, d) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(isFinite(v) ? v : 0);
    const signed = (v, d, suffix) => (v > 0 ? "+" : v < 0 ? "−" : "") + nfd(Math.abs(v), d) + (suffix || "");
    const shortDate = iso => { if (!iso) return "—"; const p = iso.split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : "—"; };
    const mio = v => nfd(v / 1e6, 2) + " M";
    const pfTotal = () => PORTEFEUILLE.reduce((s, p) => s + p.montant, 0);
    const wAvg = (key, arr) => { arr = arr || PORTEFEUILLE; const t = arr.reduce((s, p) => s + p.montant, 0); return t ? arr.reduce((s, p) => s + p[key] * p.montant, 0) / t : 0; };
    const groupBy = key => { const m = {}; PORTEFEUILLE.forEach(p => { (m[p[key]] = m[p[key]] || []).push(p); }); return m; };
    const sumM = arr => arr.reduce((s, p) => s + p.montant, 0);
    const statusChip = (cls, txt) => '<span class="status ' + cls + '"><span class="dot"></span>' + txt + '</span>';

    /* ---------------------------------------------------------------
       PORTEFEUILLE
       --------------------------------------------------------------- */
    let pfFilter = "all";
    const pfSort = { key: "montant", dir: -1 };

    function renderPfKpis() {
      const tot = pfTotal();
      $("#pfKpiEncours").innerHTML = nfd(tot / 1000, 1) + ' <span class="text-sm font-semibold text-slate-500 font-sans">Mds MAD</span>';
      $("#pfKpiEncoursSub").textContent = "Somme des " + PORTEFEUILLE.length + " lignes suivies";
      $("#pfKpiLignes").textContent = PORTEFEUILLE.length;
      $("#pfKpiLignesSub").textContent = Object.keys(groupBy("emetteur")).length + " émetteurs · " + Object.keys(groupBy("secteur")).length + " secteurs";
      $("#pfKpiTaux").innerHTML = nfd(wAvg("taux"), 2) + ' <span class="text-sm font-semibold text-slate-500 font-sans">%</span>';
      $("#pfKpiDur").innerHTML = nfd(wAvg("dur"), 1) + ' <span class="text-sm font-semibold text-slate-500 font-sans">ans</span>';
      $("#pfValDate").textContent = VAL_LABEL;
    }

    function buildPfChips() {
      const mk = (val, label) => '<button type="button" class="chip-filter' + (pfFilter === val ? " active" : "") + '" data-sector="' + escapeHtml(val) + '">' + escapeHtml(label) + "</button>";
      $("#pfChips").innerHTML = mk("all", "Tous les secteurs") + Object.keys(groupBy("secteur")).map(s => mk(s, s)).join("");
    }

    function renderPfTable() {
      const tot = pfTotal();
      const rows = PORTEFEUILLE.filter(p => pfFilter === "all" || p.secteur === pfFilter).sort((a, b) => {
        const x = a[pfSort.key], y = b[pfSort.key];
        return (typeof x === "string" ? x.localeCompare(y, "fr") : x - y) * pfSort.dir;
      });
      $("#pfTbody").innerHTML = rows.map(p => {
        const w = p.montant / tot * 100;
        return '<tr class="transition-colors duration-200 ' + ((p.courant && currentRole === "emetteur") ? "bg-blue-50/40 hover:bg-blue-50/70" : "hover:bg-slate-50/80") + '">' +
          '<td class="td"><p class="font-semibold text-navy-900">' + escapeHtml(p.id) + ((p.courant && currentRole === "emetteur") ? ' <span class="status status-info ml-1 !py-0.5"><span class="dot"></span>Opération courante</span>' : "") + '</p><p class="text-xs text-slate-500">' + escapeHtml(p.emetteur) + "</p></td>" +
          '<td class="td"><span class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600"><span class="w-2 h-2 rounded-full" style="background:' + (SECT_COL[p.secteur] || "#9fb3c8") + '"></span>' + escapeHtml(p.secteur) + "</span></td>" +
          '<td class="td text-right num text-[13px] font-semibold text-navy-900">' + nfd(p.montant, 0) + "</td>" +
          '<td class="td text-right num text-[13px] text-slate-700">' + nfd(p.taux, 2) + " %</td>" +
          '<td class="td num text-[13px] text-slate-600">' + shortDate(p.echeance) + "</td>" +
          '<td class="td text-right num text-[13px] text-slate-700">' + nfd(p.dur, 1) + "</td>" +
          '<td class="td"><div class="flex items-center gap-2"><div class="w-14 shrink-0 h-1.5 rounded-full bg-slate-200/80 overflow-hidden"><div class="h-full rounded-full bg-blue-600" style="width:' + w.toFixed(1) + '%"></div></div><span class="num text-xs text-slate-600 whitespace-nowrap">' + nfd(w, 1) + " %</span></div></td></tr>";
      }).join("") || '<tr><td colspan="7" class="td text-center text-sm text-slate-500 py-8">Aucune ligne pour ce secteur.</td></tr>';

      const sub = PORTEFEUILLE.filter(p => pfFilter === "all" || p.secteur === pfFilter);
      $("#pfTfoot").innerHTML = '<tr class="bg-navy-50/70 border-t border-slate-200/70 font-bold text-navy-900">' +
        '<td class="td" colspan="2">Total' + (pfFilter === "all" ? "" : " — " + escapeHtml(pfFilter)) + "</td>" +
        '<td class="td text-right num text-[13px]">' + nfd(sumM(sub), 0) + "</td>" +
        '<td class="td text-right num text-[13px]">' + nfd(wAvg("taux", sub), 2) + " %</td>" +
        '<td class="td"></td><td class="td text-right num text-[13px]">' + nfd(wAvg("dur", sub), 1) + "</td>" +
        '<td class="td num text-xs">' + nfd(sumM(sub) / tot * 100, 1) + " %</td></tr>";

      $$("[data-pf-sort]").forEach(th => {
        const ico = th.querySelector("[data-sort-ico]");
        const on = th.dataset.pfSort === pfSort.key;
        ico.className = "fa-solid ml-1 " + (on ? (pfSort.dir > 0 ? "fa-sort-up text-blue-600" : "fa-sort-down text-blue-600") : "fa-sort text-slate-300");
      });
    }

    function renderDonut() {
      const svg = $("#chartSecteur");
      svg.innerHTML = "";
      const tot = pfTotal(), g = groupBy("secteur"), R = 70, C = 100;
      const items = Object.keys(g).map(s => ({ s: s, v: sumM(g[s]) })).sort((a, b) => b.v - a.v);
      svg.appendChild(svgEl("circle", { cx: C, cy: C, r: R, fill: "none", stroke: "#e2e8f0", "stroke-width": 24 }));
      let off = 0;
      items.forEach(it => {
        const len = it.v / tot * 100, dash = Math.max(0, len - 0.8);
        const c = svgEl("circle", { cx: C, cy: C, r: R, fill: "none", stroke: SECT_COL[it.s] || "#9fb3c8", "stroke-width": 24, pathLength: 100,
          "stroke-dasharray": dash.toFixed(2) + " " + (100 - dash).toFixed(2), "stroke-dashoffset": (-off).toFixed(2), transform: "rotate(-90 100 100)", style: "cursor:pointer" });
        bindTip(c, it.s + " — " + nfd(it.v, 0) + " MMAD (" + nfd(len, 1) + " %)");
        svg.appendChild(c);
        off += len;
      });
      const t1 = svgEl("text", { x: C, y: C + 2, "text-anchor": "middle", "font-size": 24, "font-weight": 700, fill: "#102a43", "font-family": "JetBrains Mono, monospace" });
      t1.textContent = nfd(tot / 1000, 1);
      const t2 = svgEl("text", { x: C, y: C + 20, "text-anchor": "middle", "font-size": 10, fill: "#627d98", "font-weight": 600 });
      t2.textContent = "Mds MAD";
      svg.append(t1, t2);
      $("#pfLegend").innerHTML = items.map(it =>
        '<li class="flex items-center justify-between gap-3"><span class="flex items-center gap-2 text-slate-600"><span class="w-2.5 h-2.5 rounded-sm" style="background:' + (SECT_COL[it.s] || "#9fb3c8") + '"></span>' + escapeHtml(it.s) + '</span><span class="font-bold text-navy-900 num">' + nfd(it.v / tot * 100, 1) + " %</span></li>").join("");
    }

    function renderLadder() {
      const svg = $("#chartEcheancier");
      svg.innerHTML = "";
      const m = {};
      PORTEFEUILLE.forEach(p => { const y = +p.echeance.slice(0, 4); m[y] = (m[y] || 0) + p.montant; });
      const ys = Object.keys(m).map(Number);
      const y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      const years = []; for (let y = y0; y <= y1; y++) years.push(y);
      const W = 640, H = 260, L = 56, R = 14, T = 20, B = 34, iw = W - L - R, ih = H - T - B;
      const yMax = Math.ceil(Math.max.apply(null, Object.values(m)) / 500) * 500;
      const Y = v => T + (1 - v / yMax) * ih;
      for (let v = 0; v <= yMax; v += 500) {
        svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: Y(v).toFixed(1), y2: Y(v).toFixed(1), stroke: "#e2e8f0", "stroke-width": 1 }));
        const t = svgEl("text", { x: L - 8, y: (Y(v) + 4).toFixed(1), "text-anchor": "end", "font-size": 11, fill: "#627d98", "font-family": "JetBrains Mono, monospace" });
        t.textContent = nfd(v, 0);
        svg.appendChild(t);
      }
      const slot = iw / years.length, bw = Math.min(54, slot * 0.55);
      years.forEach((y, i) => {
        const cx = L + slot * i + slot / 2;
        const lb = svgEl("text", { x: cx.toFixed(1), y: H - 12, "text-anchor": "middle", "font-size": 11, fill: "#627d98" });
        lb.textContent = y;
        svg.appendChild(lb);
        if (!m[y]) return;
        const first = y === y0;
        const g = svgEl("g", { "class": "chart-area", style: "cursor:pointer" });
        g.appendChild(svgEl("rect", { x: (cx - bw / 2).toFixed(1), y: Y(m[y]).toFixed(1), width: bw.toFixed(1), height: (H - B - Y(m[y])).toFixed(1), rx: 6, fill: first ? "#c9a227" : "#2563eb" }));
        const v = svgEl("text", { x: cx.toFixed(1), y: (Y(m[y]) - 6).toFixed(1), "text-anchor": "middle", "font-size": 10.5, "font-weight": 700, fill: "#102a43", "font-family": "JetBrains Mono, monospace" });
        v.textContent = nfd(m[y], 0);
        g.appendChild(v);
        bindTip(g, y + " — " + nfd(m[y], 0) + " MMAD à rembourser");
        svg.appendChild(g);
      });
    }

    function renderIssuers() {
      const g = groupBy("emetteur"), tot = pfTotal();
      $("#pfIssuers").innerHTML = Object.keys(g).map(e => ({ e: e, v: sumM(g[e]) })).sort((a, b) => b.v - a.v).map((it, i) =>
        '<li><div class="flex items-center justify-between gap-3 text-sm"><span class="font-semibold text-navy-900 truncate">' + (i + 1) + ". " + escapeHtml(it.e) + '</span><span class="num text-xs text-slate-600 shrink-0">' + nfd(it.v, 0) + " MMAD · " + nfd(it.v / tot * 100, 1) + ' %</span></div>' +
        '<div class="mt-1.5 h-1.5 rounded-full bg-slate-200/80 overflow-hidden"><div class="h-full rounded-full ' + (i === 0 ? "bg-gold-500" : "bg-blue-600") + '" style="width:' + (it.v / tot * 100).toFixed(1) + '%"></div></div></li>').join("");
    }

    function csvDownload(rows, filename) {
      const csv = "﻿" + rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(";")).join("\r\n");
      triggerDownloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
    }
    function pfCsvRows() {
      return [["Émission", "Émetteur", "Secteur", "Encours (MMAD)", "Taux nominal (%)", "Jouissance", "Échéance", "Durée modifiée (ans)", "Spread (PB)"]]
        .concat(PORTEFEUILLE.map(p => [p.id, p.emetteur, p.secteur, p.montant, String(p.taux).replace(".", ","), shortDate(p.jouissance), shortDate(p.echeance), String(p.dur).replace(".", ","), p.spread]));
    }

    $("#pfChips").addEventListener("click", e => {
      const b = e.target.closest("[data-sector]");
      if (!b) return;
      pfFilter = b.dataset.sector;
      buildPfChips(); renderPfTable();
    });
    $$("[data-pf-sort]").forEach(th => th.addEventListener("click", () => {
      const k = th.dataset.pfSort;
      if (pfSort.key === k) pfSort.dir *= -1; else { pfSort.key = k; pfSort.dir = (k === "montant") ? -1 : 1; }
      renderPfTable();
    }));
    $("#pfExportCsv").addEventListener("click", () => {
      csvDownload(pfCsvRows(), "FACG_Portefeuille_2026-11-17.csv");
      showToast("Export CSV du portefeuille téléchargé.", "success");
    });

    function renderPortefeuille() {
      renderPfKpis(); buildPfChips(); renderPfTable(); renderDonut(); renderLadder(); renderIssuers();
    }

    /* ---------------------------------------------------------------
       ANALYSE DE RENDEMENT
       --------------------------------------------------------------- */
    const FREQ = { "Annuelle": 1, "Semestrielle": 2, "Trimestrielle": 4 };
    const COURBE_YRS = [0.5, 1, 2, 3, 5, 7, 10, 15];
    let anPrixDirty = false;

    function courbeAt(y) {
      const xs = COURBE_YRS, ys = COURBE.actuelle;
      if (y <= xs[0]) return ys[0];
      for (let i = 1; i < xs.length; i++) {
        if (y <= xs[i]) return ys[i - 1] + (y - xs[i - 1]) / (xs[i] - xs[i - 1]) * (ys[i] - ys[i - 1]);
      }
      return ys[ys.length - 1];
    }

    function addMonthsISO(iso, months) {
      const p = iso.split("-").map(Number);
      const t = new Date(Date.UTC(p[0], p[1] - 1 + months, 1));
      const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
      t.setUTCDate(Math.min(p[2], last));
      return t.toISOString().slice(0, 10);
    }

    function currentIssue() {
      return {
        intitule: ($("#intitule").value || "").trim() || "—",
        montant: Number(montant.dataset.raw || 0),
        devise: devise.value,
        taux: parseFloat($("#taux").value) || 0,
        prixEm: parseFloat(prix.value) || 0,
        maturite: parseInt(maturite.value, 10) || 0,
        freqLabel: $("#frequence").value,
        freq: FREQ[$("#frequence").value] || 1,
        jouissance: jouissance.value
      };
    }

    /* Rendement actuariel, durées et convexité — prix pour 100 de nominal */
    function bondMetrics(is, prixSim) {
      const f = is.freq, n = Math.round(is.maturite * f);
      if (!(n > 0) || !(prixSim > 0) || !(is.montant > 0)) return null;
      const c = is.taux / f;
      const priceAt = y => { let p = 0; for (let k = 1; k <= n; k++) p += c / Math.pow(1 + y, k); return p + 100 / Math.pow(1 + y, n); };
      let lo = -0.9, hi = 1;
      for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (priceAt(mid) > prixSim) lo = mid; else hi = mid; }
      const y = (lo + hi) / 2;
      let mac = 0, conv = 0;
      for (let k = 1; k <= n; k++) {
        const cf = c + (k === n ? 100 : 0), d = Math.pow(1 + y, k);
        mac += (k / f) * cf / d;
        conv += k * (k + 1) * cf / (d * (1 + y) * (1 + y));
      }
      mac /= prixSim;
      conv = conv / prixSim / (f * f);
      const ytm = (Math.pow(1 + y, f) - 1) * 100;
      return { ytm: ytm, mac: mac, mod: mac / (1 + y), conv: conv, n: n, courbe: courbeAt(is.maturite) };
    }

    function anCompute() {
      const is = currentIssue();
      const pEl = $("#anPrix");
      if (!anPrixDirty || !pEl.value) pEl.value = is.prixEm || "";
      const prixSim = parseFloat(pEl.value) || 0;
      return { is: is, prixSim: prixSim, m: bondMetrics(is, prixSim) };
    }

    function renderAnalyse() {
      const r = anCompute(), is = r.is, m = r.m;
      $("#anIntitule").textContent = is.intitule;
      $("#anMontant").textContent = is.montant > 0 ? mio(is.montant) + " " + is.devise : "—";
      $("#anTaux").textContent = nfd(is.taux, 2) + " %";
      $("#anMaturite").textContent = is.maturite + " ans";
      $("#anFreq").textContent = is.freqLabel;
      $("#anPrixEm").textContent = nfd(is.prixEm, 2) + " %";

      const ids = ["anYtm", "anPrime", "anMac", "anMod", "anConv", "anCoupon", "anInterets", "anProduit", "anCourbe", "anSens", "anDecote"];
      if (!m) {
        ids.forEach(id => { $("#" + id).textContent = "—"; });
        $("#anFluxTbody").innerHTML = '<tr><td colspan="6" class="td text-center text-sm text-slate-500 py-8">Renseignez montant, prix, taux et maturité dans « Nouvel Emprunt Obligataire ».</td></tr>';
        $("#anFluxTfoot").innerHTML = "";
        $("#anFluxCount").textContent = "—";
        $("#anStatus").className = "status status-warn";
        $("#anStatus").innerHTML = '<span class="dot"></span>Paramètres incomplets';
        return;
      }
      $("#anStatus").className = "status status-ok";
      $("#anStatus").innerHTML = '<span class="dot"></span>Calcul à jour';
      const prime = (m.ytm - m.courbe) * 100;
      $("#anYtm").textContent = nfd(m.ytm, 2) + " %";
      $("#anPrime").textContent = signed(prime, 0, " PB");
      $("#anMac").textContent = nfd(m.mac, 2) + " ans";
      $("#anMod").textContent = nfd(m.mod, 2) + " ans";
      $("#anConv").textContent = nfd(m.conv, 1);
      $("#anCoupon").textContent = mio(is.montant * is.taux / 100);
      $("#anInterets").textContent = mio(is.montant * is.taux / 100 * is.maturite);
      $("#anProduit").textContent = mio(is.montant * r.prixSim / 100);
      $("#anCourbe").textContent = nfd(m.courbe, 2) + " %";
      $("#anSens").textContent = signed(-m.mod, 2, " %");
      const dec = is.montant * (100 - r.prixSim) / 100;
      $("#anDecote").textContent = (dec >= 0 ? "Décote " : "Prime ") + mio(Math.abs(dec)) + " " + is.devise;

      /* Échéancier des flux */
      const n = m.n, step = 12 / is.freq, cpn = is.montant * is.taux / 100 / is.freq;
      const rows = [];
      for (let k = 1; k <= n; k++) {
        rows.push({ k: k, date: is.jouissance ? addMonthsISO(is.jouissance, step * k) : "", cpn: cpn, amo: k === n ? is.montant : 0, rest: k === n ? 0 : is.montant });
      }
      $("#anFluxTbody").innerHTML = rows.map(x =>
        '<tr class="hover:bg-slate-50/80 transition-colors duration-200"><td class="td num text-[13px] text-slate-500">' + x.k + '</td><td class="td num text-[13px] text-slate-700">' + shortDate(x.date) + '</td>' +
        '<td class="td text-right num text-[13px]">' + nfd(x.cpn, 0) + '</td><td class="td text-right num text-[13px] ' + (x.amo ? "font-bold text-navy-900" : "text-slate-400") + '">' + nfd(x.amo, 0) + '</td>' +
        '<td class="td text-right num text-[13px] font-semibold text-navy-900">' + nfd(x.cpn + x.amo, 0) + '</td><td class="td text-right num text-[13px] text-slate-600">' + nfd(x.rest, 0) + "</td></tr>").join("");
      $("#anFluxTfoot").innerHTML = '<tr class="bg-navy-50 border-t border-slate-200/70 font-bold text-navy-900"><td class="td" colspan="2">Total (' + is.devise + ')</td><td class="td text-right num text-[13px]">' + nfd(cpn * n, 0) + '</td><td class="td text-right num text-[13px]">' + nfd(is.montant, 0) + '</td><td class="td text-right num text-[13px]">' + nfd(cpn * n + is.montant, 0) + '</td><td class="td"></td></tr>';
      $("#anFluxCount").textContent = n + " échéance" + (n > 1 ? "s" : "") + " · coupons " + is.freqLabel.toLowerCase() + "s";
      $("#anFluxTbody").dataset.rows = JSON.stringify(rows);
    }

    function renderAnSecteurs() {
      const g = groupBy("secteur"), tot = pfTotal();
      $("#anSectTbody").innerHTML = Object.keys(g).map(s => { const a = g[s], v = sumM(a); return { s: s, v: v, w: v / tot * 100, taux: wAvg("taux", a), spread: wAvg("spread", a), dur: wAvg("dur", a) }; })
        .sort((a, b) => b.v - a.v).map(x => {
          const sig = x.spread >= 95 ? statusChip("status-warn", "Prime élevée") : x.spread >= 75 ? statusChip("status-info", "Prime moyenne") : statusChip("status-ok", "Prime faible");
          return '<tr class="hover:bg-slate-50/80 transition-colors duration-200"><td class="td"><span class="inline-flex items-center gap-2 font-semibold text-navy-900"><span class="w-2.5 h-2.5 rounded-sm" style="background:' + (SECT_COL[x.s] || "#9fb3c8") + '"></span>' + escapeHtml(x.s) + "</span></td>" +
            '<td class="td text-right num text-[13px]">' + nfd(x.v, 0) + '</td><td class="td text-right num text-[13px]">' + nfd(x.w, 1) + ' %</td><td class="td text-right num text-[13px]">' + nfd(x.taux, 2) + ' %</td>' +
            '<td class="td text-right num text-[13px]">+' + nfd(x.spread, 0) + ' PB</td><td class="td text-right num text-[13px]">' + nfd(x.dur, 1) + ' ans</td><td class="td">' + sig + "</td></tr>";
        }).join("");
    }

    const refreshAnalyse = () => renderAnalyse();
    form.addEventListener("input", refreshAnalyse);
    form.addEventListener("change", refreshAnalyse);
    form.addEventListener("submit", () => setTimeout(refreshAnalyse, 0));
    form.addEventListener("reset", () => { anPrixDirty = false; setTimeout(refreshAnalyse, 40); });
    $("#anPrix").addEventListener("input", () => { anPrixDirty = true; renderAnalyse(); });
    $("#anResetPrix").addEventListener("click", () => { anPrixDirty = false; $("#anPrix").value = ""; renderAnalyse(); showToast("Prix de simulation réinitialisé au prix d'émission.", "info"); });

    $("#anExportCsv").addEventListener("click", () => {
      let rows = [];
      try { rows = JSON.parse($("#anFluxTbody").dataset.rows || "[]"); } catch (_) {}
      if (!rows.length) { showToast("Aucun flux à exporter : complétez le formulaire d'émission.", "warning"); return; }
      const is = currentIssue();
      csvDownload([["Émetteur", $("#emetteur").value || ""], [idLabel(), ($("#isin").value || "").toUpperCase()], ["Secteur d'activité", $("#secteur").value || ""], ["Intitulé", is.intitule], ["Montant (" + is.devise + ")", is.montant], ["Taux nominal (%)", String(is.taux).replace(".", ",")], ["Maturité (ans)", is.maturite], [""],
        ["N°", "Date", "Coupon (" + is.devise + ")", "Remboursement", "Flux total", "Capital restant dû"]]
        .concat(rows.map(x => [x.k, shortDate(x.date), Math.round(x.cpn), Math.round(x.amo), Math.round(x.cpn + x.amo), Math.round(x.rest)])), "FACG_Echeancier_Emission.csv");
      showToast("Échéancier des flux téléchargé.", "success");
    });

    const anAiBtn = $("#anAiBtn"), anAiBtnHTML = anAiBtn.innerHTML;
    anAiBtn.addEventListener("click", async () => {
      const cfg = getApiConfig();
      if (!cfg.apiKey) { showToast(currentRole === "admin" ? "Veuillez d'abord saisir votre clé API dans Paramètres." : aiMissingMessage(), "warning"); openApiModal(); return; }
      const r = anCompute();
      if (!r.m) { showToast("Complétez d'abord les paramètres de l'émission.", "warning"); return; }
      anAiBtn.disabled = true;
      anAiBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>Analyse en cours…';
      const is = r.is, m = r.m;
      const prompt = [
        "Tu es analyste crédit senior sur le marché obligataire marocain (MAD).",
        "Rédige en français une analyse synthétique (150 mots maximum, 3 à 4 puces courtes) de l'émission suivante : positionnement du rendement face à la courbe, sensibilité aux taux, risque de refinancement et points de vigilance.",
        "- Émission : " + is.intitule,
        "- Montant : " + nfd(is.montant, 0) + " " + is.devise + " · Maturité : " + is.maturite + " ans · Coupons " + is.freqLabel.toLowerCase() + "s à " + nfd(is.taux, 2) + " %",
        "- Prix de simulation : " + nfd(r.prixSim, 2) + " % du nominal",
        "- Rendement actuariel : " + nfd(m.ytm, 2) + " % · Courbe MAD à la maturité : " + nfd(m.courbe, 2) + " % · Prime : " + nfd((m.ytm - m.courbe) * 100, 0) + " PB",
        "- Durée de Macaulay : " + nfd(m.mac, 2) + " ans · Durée modifiée : " + nfd(m.mod, 2) + " ans · Convexité : " + nfd(m.conv, 1)
      ].join("\n");
      try {
        const reply = await callAiApi([
          { role: "system", content: "Tu es un analyste crédit spécialiste des émissions obligataires au Maroc. Tu restes factuel, concis et prudent." },
          { role: "user", content: prompt }
        ], 900);
        $("#anAiOut").innerHTML = formatAiTextToHtml(reply);
        showToast("Analyse IA générée.", "success");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        anAiBtn.disabled = false;
        anAiBtn.innerHTML = anAiBtnHTML;
      }
    });

    /* ---------------------------------------------------------------
       GESTION DES RISQUES
       --------------------------------------------------------------- */
    const ZQ = { "90": { z: 1.2816, phi: 0.1755 }, "95": { z: 1.6449, phi: 0.1031 }, "99": { z: 2.3263, phi: 0.0267 } };
    const SIGMA_BASE = VAR95_1A / ZQ["95"].z;   /* v2.6 : sigmaAnn() = SIGMA_BASE ajusté à la durée du périmètre importé */

    function renderVar() {
      const h = parseFloat($("#rkHorizon").value), c = $("#rkConf").value, q = ZQ[c];
      const v = q.z * sigmaAnn() * Math.sqrt(h);
      const es = sigmaAnn() * q.phi / (1 - Number(c) / 100) * Math.sqrt(h);
      $("#rkVar").textContent = nfd(v, 1) + " %";
      $("#rkEs").textContent = nfd(es, 1) + " %";
      $("#rkLoss").textContent = nfd(v / 100 * pfTotal(), 1);
    }
    function renderShock() {
      const s = parseInt($("#rkShock").value, 10), imp = -MOD_DUR * s / 100;
      $("#rkShockVal").textContent = signed(s, 0, " PB");
      const el = $("#rkImpactPct");
      el.textContent = signed(imp, 2, " %");
      el.className = "metric-val !text-lg " + (imp < 0 ? "text-red-600" : imp > 0 ? "text-emerald-600" : "text-navy-900");
      $("#rkImpactMad").textContent = signed(imp / 100 * pfTotal(), 0);
      $("#rkNewYield").textContent = nfd(COURBE.actuelle[6] + s / 100, 2) + " %";
    }
    function renderPresets() {
      $("#rkPresets").innerHTML = [[-100, "Détente −100 PB"], [50, "Hausse +50 PB"], [100, "Hausse +100 PB"], [200, "Choc +200 PB"], [300, "Choc extrême +300 PB"]].map(x => {
        const imp = -MOD_DUR * x[0] / 100;
        return '<tr class="hover:bg-slate-50/80 transition-colors duration-200"><td class="px-3 py-2.5 text-slate-700">' + x[1] + '</td><td class="px-3 py-2.5 text-right num text-[13px] font-semibold ' + (imp < 0 ? "text-red-600" : "text-emerald-600") + '">' + signed(imp, 2, " %") + '</td><td class="px-3 py-2.5 text-right num text-[13px] text-slate-600">' + signed(imp / 100 * pfTotal(), 0) + "</td></tr>";
      }).join("");
    }
    function concRow(label, pctVal, limit) {
      const use = pctVal / limit * 100, cls = use >= 100 ? "bg-red-500" : use >= 85 ? "bg-amber-500" : "bg-emerald-500";
      return '<li><div class="flex items-center justify-between gap-3 text-sm"><span class="font-semibold text-navy-900 truncate">' + escapeHtml(label) + '</span><span class="num text-xs text-slate-600 shrink-0">' + nfd(pctVal, 1) + ' % · ' + nfd(use, 0) + ' % de la limite</span></div>' +
        '<div class="relative mt-1.5 h-1.5 rounded-full bg-slate-200/80 overflow-hidden"><div class="h-full rounded-full ' + cls + '" style="width:' + Math.min(100, use).toFixed(1) + '%"></div></div></li>';
    }
    function renderConcentration() {
      const tot = pfTotal(), gi = groupBy("emetteur"), gs = groupBy("secteur");
      const iss = Object.keys(gi).map(k => [k, sumM(gi[k]) / tot * 100]).sort((a, b) => b[1] - a[1]);
      const sec = Object.keys(gs).map(k => [k, sumM(gs[k]) / tot * 100]).sort((a, b) => b[1] - a[1]);
      $("#rkConcIssuers").innerHTML = iss.map(x => concRow(x[0], x[1], 30)).join("");
      $("#rkConcSect").innerHTML = sec.map(x => concRow(x[0], x[1], 35)).join("");
      const st = $("#rkConcStatus");
      if (!iss.length) { st.className = "status status-info"; st.innerHTML = '<span class="dot"></span>Aucune ligne'; return; }
      const worst = Math.max(iss[0][1] / 30, sec[0][1] / 35) * 100;
      if (worst >= 100) { st.className = "status status-danger"; st.innerHTML = '<span class="dot"></span>Limite dépassée'; }
      else if (worst >= 85) { st.className = "status status-warn"; st.innerHTML = '<span class="dot"></span>Vigilance : ' + escapeHtml(iss[0][0]) + " à " + nfd(worst, 0) + " %"; }
      else { st.className = "status status-ok"; st.innerHTML = '<span class="dot"></span>Dans les limites'; }
    }
    function renderMatrix() {
      if (!PORTEFEUILLE.length) { $("#rkMatrix").innerHTML = '<tr><td class="td text-slate-500" colspan="3">Aucune ligne en portefeuille : importez un document ou enregistrez une opération.</td></tr>'; return; }
      const tot = pfTotal(), gi = groupBy("emetteur");
      const topI = Object.keys(gi).map(k => [k, sumM(gi[k]) / tot * 100]).sort((a, b) => b[1] - a[1])[0];
      const refi = PORTEFEUILLE.filter(p => { const d = Date.parse(p.echeance + "T00:00:00Z") - VAL_MS; return d > 0 && d <= 365 * 864e5; });
      const refiPct = sumM(refi) / tot * 100;
      const lvl = { low: statusChip("status-ok", "Faible"), mid: statusChip("status-warn", "Modéré"), high: statusChip("status-danger", "Élevé") };
      const rows = [
        ["Risque de taux", '<i class="fa-solid fa-percent text-slate-400 w-4"></i>', "Durée modifiée " + nfd(MOD_DUR, 1) + " ans · sensibilité +100 PB : " + signed(-MOD_DUR, 1, " %") + " de la valeur", lvl.mid],
        ["Risque de crédit", '<i class="fa-solid fa-star text-slate-400 w-4"></i>', "Rating émetteur BB+ · spread moyen pondéré +" + nfd(wAvg("spread"), 0) + " PB", lvl.mid],
        ["Refinancement", '<i class="fa-solid fa-rotate text-slate-400 w-4"></i>', nfd(refiPct, 1) + " % de l'encours échoit dans les 12 mois" + (refi.length ? " (" + refi.map(p => p.id + " le " + shortDate(p.echeance)).join(", ") + ")" : ""), refiPct >= 25 ? lvl.high : refiPct >= 10 ? lvl.mid : lvl.low],
        ["Concentration", '<i class="fa-solid fa-bullseye text-slate-400 w-4"></i>', "Premier émetteur : " + topI[0] + " à " + nfd(topI[1], 1) + " % (limite 30 %)", topI[1] >= 30 ? lvl.high : topI[1] >= 25.5 ? lvl.mid : lvl.low],
        ["Liquidité", '<i class="fa-solid fa-water text-slate-400 w-4"></i>', "Lignes détenues jusqu'à l'échéance (hypothèse de démonstration)", lvl.low],
        ["Change", '<i class="fa-solid fa-money-bill-transfer text-slate-400 w-4"></i>', "100 % de l'encours en MAD — aucune exposition de change", lvl.low]
      ];
      $("#rkMatrix").innerHTML = rows.concat(covMatrixRow()).filter(r => !scopeIssuer() || r[0] !== "Concentration").map(r => '<tr class="hover:bg-slate-50/80 transition-colors duration-200"><td class="td font-semibold text-navy-900"><span class="inline-flex items-center gap-2">' + r[1] + r[0] + '</span></td><td class="td text-slate-600">' + escapeHtml(r[2]) + '</td><td class="td">' + r[3] + "</td></tr>").join("");
    }
    $("#rkHorizon").addEventListener("change", renderVar);
    $("#rkConf").addEventListener("change", renderVar);
    $("#rkShock").addEventListener("input", renderShock);
    function renderRisques() { renderVar(); renderShock(); renderPresets(); renderConcentration(); renderMatrix(); }

    /* ---------------------------------------------------------------
       PRÉVISIONS
       --------------------------------------------------------------- */
    const PV_LABELS = ["T4 26", "T1 27", "T2 27", "T3 27", "T4 27"];
    const SCEN = {
      central:  { nom: "Central",  color: "#2563eb", vals: [4.10, 4.05, 4.02, 3.98, 3.95] },
      haussier: { nom: "Haussier", color: "#b0764a", vals: [4.10, 4.20, 4.32, 4.42, 4.50] },
      baissier: { nom: "Baissier", color: "#486581", vals: [4.10, 3.95, 3.82, 3.70, 3.60] }
    };
    let pvScen = "central";

    function renderPvChart() {
      const svg = $("#chartPrevision");
      svg.innerHTML = "";
      const W = 640, H = 280, L = 46, R = 74, T = 16, B = 34, iw = W - L - R, ih = H - T - B, yMin = 3.4, yMax = 4.7;
      const X = i => L + i * (iw / (PV_LABELS.length - 1));
      const Y = v => T + (1 - (v - yMin) / (yMax - yMin)) * ih;
      svg.appendChild(svgEl("defs", {})).innerHTML = '<linearGradient id="gradPv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + SCEN[pvScen].color + '" stop-opacity="0.20"/><stop offset="1" stop-color="' + SCEN[pvScen].color + '" stop-opacity="0"/></linearGradient>';
      [3.5, 3.8, 4.1, 4.4].forEach(v => {
        svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: Y(v).toFixed(1), y2: Y(v).toFixed(1), stroke: "#e2e8f0", "stroke-width": 1 }));
        const t = svgEl("text", { x: L - 8, y: (Y(v) + 4).toFixed(1), "text-anchor": "end", "font-size": 11, fill: "#627d98", "font-family": "JetBrains Mono, monospace" });
        t.textContent = v.toFixed(1).replace(".", ",");
        svg.appendChild(t);
      });
      PV_LABELS.forEach((lb, i) => {
        const t = svgEl("text", { x: X(i).toFixed(1), y: H - 12, "text-anchor": "middle", "font-size": 10.5, fill: "#627d98" });
        t.textContent = lb;
        svg.appendChild(t);
      });
      const pts = a => a.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1)).join(" ");
      const cur = SCEN[pvScen];
      svg.appendChild(svgEl("path", { d: "M" + pts(cur.vals) + " L" + X(PV_LABELS.length - 1).toFixed(1) + "," + (H - B) + " L" + L + "," + (H - B) + " Z", fill: "url(#gradPv)" }));
      Object.keys(SCEN).filter(k => k !== pvScen).forEach(k => {
        svg.appendChild(svgEl("polyline", { points: pts(SCEN[k].vals), fill: "none", stroke: SCEN[k].color, "stroke-width": 1.6, "stroke-dasharray": "5 5", opacity: 0.6, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      });
      svg.appendChild(svgEl("polyline", { points: pts(cur.vals), fill: "none", stroke: cur.color, "stroke-width": 2.8, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      Object.keys(SCEN).forEach(k => {
        const v = SCEN[k].vals[SCEN[k].vals.length - 1];
        const t = svgEl("text", { x: W - R + 8, y: (Y(v) + 4).toFixed(1), "font-size": 10.5, "font-weight": k === pvScen ? 700 : 500, fill: SCEN[k].color, "font-family": "JetBrains Mono, monospace" });
        t.textContent = nfd(v, 2) + " %";
        svg.appendChild(t);
      });
      cur.vals.forEach((v, i) => {
        const g = svgEl("g", { style: "cursor:pointer" });
        g.appendChild(svgEl("circle", { cx: X(i).toFixed(1), cy: Y(v).toFixed(1), r: 10, fill: "transparent" }));
        g.appendChild(svgEl("circle", { cx: X(i).toFixed(1), cy: Y(v).toFixed(1), r: 4, fill: "#fff", stroke: cur.color, "stroke-width": 2 }));
        bindTip(g, cur.nom + " · " + PV_LABELS[i] + " — " + nfd(v, 2) + " %");
        svg.appendChild(g);
      });
    }

    function renderPvStats() {
      const s = SCEN[pvScen], last = s.vals[s.vals.length - 1], delta = (last - s.vals[0]) * 100;
      $("#pvStat10").textContent = nfd(last, 2) + " %";
      $("#pvStatDelta").textContent = signed(delta, 0, " PB");
      $("#pvStatScen").textContent = s.nom;
      const shift = (s.vals[1] - s.vals[0]) * 100;
      renderRefi(shift);
    }

    function pfFlows() {
      const out = {};
      PORTEFEUILLE.forEach(p => {
        if (p.sched) {
          p.sched.forEach(x => {
            if (Date.parse(x.date + "T00:00:00Z") <= VAL_MS) return;
            const o = out[x.year] || (out[x.year] = { coupon: 0, principal: 0 });
            o.coupon += x.coupon; o.principal += x.principal;
          });
          return;
        }
        const j = p.jouissance.split("-").map(Number), ey = +p.echeance.slice(0, 4);
        for (let y = j[0] + 1; y <= ey; y++) {
          if (Date.UTC(y, j[1] - 1, j[2]) <= VAL_MS) continue;
          const o = out[y] || (out[y] = { coupon: 0, principal: 0 });
          o.coupon += p.montant * p.taux / 100;
          if (y === ey) o.principal += p.montant;
        }
      });
      return out;
    }

    function renderFlux() {
      const svg = $("#chartFlux");
      svg.innerHTML = "";
      const fl = pfFlows(), years = Object.keys(fl).map(Number).sort((a, b) => a - b);
      const W = 640, H = 280, L = 56, R = 14, T = 20, B = 34, iw = W - L - R, ih = H - T - B;
      if (!years.length) {
        ["#pvTotCoupons", "#pvTotPrincipal", "#pvPeak"].forEach(sel => { $(sel).textContent = "—"; });
        return;
      }
      const tot = y => fl[y].coupon + fl[y].principal;
      const yMax = Math.ceil(Math.max.apply(null, years.map(tot)) / 500) * 500;
      const Y = v => T + (1 - v / yMax) * ih;
      for (let v = 0; v <= yMax; v += 500) {
        svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: Y(v).toFixed(1), y2: Y(v).toFixed(1), stroke: "#e2e8f0", "stroke-width": 1 }));
        const t = svgEl("text", { x: L - 8, y: (Y(v) + 4).toFixed(1), "text-anchor": "end", "font-size": 11, fill: "#627d98", "font-family": "JetBrains Mono, monospace" });
        t.textContent = nfd(v, 0);
        svg.appendChild(t);
      }
      const slot = iw / years.length, bw = Math.min(46, slot * 0.6);
      years.forEach((y, i) => {
        const cx = L + slot * i + slot / 2, f = fl[y];
        const lb = svgEl("text", { x: cx.toFixed(1), y: H - 12, "text-anchor": "middle", "font-size": 11, fill: "#627d98" });
        lb.textContent = y;
        svg.appendChild(lb);
        const g = svgEl("g", { "class": "chart-area", style: "cursor:pointer" });
        const hC = H - B - Y(f.coupon), hP = H - B - Y(f.principal);
        g.appendChild(svgEl("rect", { x: (cx - bw / 2).toFixed(1), y: Y(f.coupon).toFixed(1), width: bw.toFixed(1), height: hC.toFixed(1), rx: f.principal ? 0 : 5, fill: "#2563eb" }));
        if (f.principal) g.appendChild(svgEl("rect", { x: (cx - bw / 2).toFixed(1), y: Y(tot(y)).toFixed(1), width: bw.toFixed(1), height: hP.toFixed(1), rx: 5, fill: "#c9a227" }));
        const v = svgEl("text", { x: cx.toFixed(1), y: (Y(tot(y)) - 6).toFixed(1), "text-anchor": "middle", "font-size": 10, "font-weight": 700, fill: "#102a43", "font-family": "JetBrains Mono, monospace" });
        v.textContent = nfd(tot(y), 0);
        g.appendChild(v);
        bindTip(g, y + " — coupons " + nfd(f.coupon, 1) + " + remboursements " + nfd(f.principal, 0) + " MMAD");
        svg.appendChild(g);
      });
      const tc = years.reduce((s, y) => s + fl[y].coupon, 0), tp = years.reduce((s, y) => s + fl[y].principal, 0);
      const peak = years.reduce((a, b) => tot(b) > tot(a) ? b : a, years[0]);
      $("#pvTotCoupons").textContent = nfd(tc, 1) + " MMAD";
      $("#pvTotPrincipal").textContent = nfd(tp, 0) + " MMAD";
      $("#pvPeak").textContent = peak + " · " + nfd(tot(peak), 0) + " MMAD";
      $("#pvValDate").textContent = shortDate("2026-11-17");
    }

    $("#pvSeg").addEventListener("click", e => {
      const b = e.target.closest("[data-scen]");
      if (!b) return;
      pvScen = b.dataset.scen;
      $$("#pvSeg .seg").forEach(x => x.classList.toggle("active", x === b));
      renderPvChart(); renderPvStats();
    });
    function renderPrevisions() { renderPvChart(); renderPvStats(); renderFlux(); scnRenderPrevisions(); }

    /* ---------------------------------------------------------------
       RAPPORTS (PDF via html2pdf · CSV)
       --------------------------------------------------------------- */
    const RP_KEY = "facg_reports_history_v1";
    const RP_DEFS = [
      { id: "portefeuille", icon: "fa-briefcase",          title: "Rapport de portefeuille",        desc: "Encours, taux moyen, durée, lignes détaillées et répartition sectorielle.", csv: true },
      { id: "risques",      icon: "fa-shield-halved",      title: "Rapport de risques",             desc: "VaR / ES, stress tests de taux, limites de concentration et matrice des risques.", csv: true },
      { id: "marche",       icon: "fa-chart-line",         title: "Note de marché",                 desc: "Courbe des taux MAD, spread de crédit du périmètre vs secteur et niveau du MASI.", csv: true },
      { id: "amortissement",icon: "fa-list-ol",            title: "Échéancier de l'émission",       desc: "Flux de coupons et remboursement de l'émission en cours de saisie, avec indicateurs de rendement.", csv: true },
      { id: "ammc",         icon: "fa-scale-balanced",     title: "Fiche de conformité AMMC",       desc: "Caractéristiques de l'émission et contrôle de présence des pièces dans la bibliothèque.", csv: true },
      { id: "previsions",   icon: "fa-chart-column",       title: "Rapport de prévisions",          desc: "Scénarios de taux, coût de refinancement et flux prévisionnels du portefeuille.", csv: true }
    ];

    function rpHistory() { try { return JSON.parse(localStorage.getItem(RP_KEY) || "[]"); } catch (_) { return []; } }
    function rpLog(title, file, fmt) {
      const h = rpHistory();
      h.unshift({ title: title, file: file, fmt: fmt, at: new Date().toLocaleDateString("fr-FR") + " " + timeHM() });
      try { localStorage.setItem(RP_KEY, JSON.stringify(h.slice(0, 30))); } catch (_) {}
      renderRpHistory();
    }
    function renderRpHistory() {
      const h = rpHistory();
      $("#rpCount").textContent = h.length + " rapport" + (h.length > 1 ? "s" : "") + " généré" + (h.length > 1 ? "s" : "");
      $("#rpHistory").innerHTML = h.length ? h.map(x => '<tr class="hover:bg-slate-50/80 transition-colors duration-200"><td class="td font-semibold text-navy-900">' + escapeHtml(x.title) + '</td><td class="td text-slate-600 text-[13px] break-all">' + escapeHtml(x.file) + '</td><td class="td">' + statusChip(x.fmt === "PDF" ? "status-info" : "status-ok", escapeHtml(x.fmt)) + '</td><td class="td num text-[13px] text-slate-600">' + escapeHtml(x.at) + "</td></tr>").join("")
        : '<tr><td colspan="4" class="td text-center text-sm text-slate-500 py-8"><i class="fa-regular fa-folder-open text-slate-300 text-lg block mb-2"></i>Aucun rapport généré pour le moment.</td></tr>';
    }
    function renderRpGrid() {
      $("#rpGrid").innerHTML = RP_DEFS.map((d, i) =>
        '<article class="card card-hover p-5 flex flex-col reveal" style="--rv-delay:' + (i % 3) * 90 + 'ms"><div class="flex items-start gap-3"><span class="icon-chip"><i class="fa-solid ' + d.icon + '"></i></span><div class="min-w-0"><h3 class="text-sm font-bold text-navy-900 leading-tight">' + d.title + '</h3><p class="mt-1.5 text-xs text-slate-500 leading-relaxed">' + d.desc + "</p></div></div>" +
        '<div class="mt-auto pt-4 flex items-center gap-2"><button type="button" class="btn-primary flex-1 !py-2 text-xs" data-rp="' + d.id + '" data-fmt="pdf"><i class="fa-solid fa-file-pdf"></i>Générer le PDF</button>' +
        (d.csv ? '<button type="button" class="btn-secondary !py-2 !px-3 text-xs" data-rp="' + d.id + '" data-fmt="csv" title="Exporter en CSV"><i class="fa-solid fa-file-csv text-emerald-600"></i>CSV</button>' : "") + "</div></article>").join("");
      $$("#rpGrid .reveal").forEach(el => { if (revealIO) revealIO.observe(el); else el.classList.add("is-visible"); });
    }

    const RS = { th: "padding:6px 8px;background:#f0f4f8;color:#102a43;font-weight:700;text-align:left;border:1px solid #d9e2ec;font-size:10.5px;", td: "padding:5px 8px;border:1px solid #e2e8f0;font-size:10.5px;" };
    function rpTable(head, rows, right) {
      right = right || [];
      return '<table style="width:100%;border-collapse:collapse;margin-bottom:6px;"><thead><tr>' + head.map((h, i) => '<th style="' + RS.th + (right.indexOf(i) > -1 ? "text-align:right;" : "") + '">' + h + "</th>").join("") + "</tr></thead><tbody>" +
        rows.map(r => "<tr>" + r.map((c, i) => '<td style="' + RS.td + (right.indexOf(i) > -1 ? "text-align:right;" : "") + '">' + c + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
    }
    const rpH = t => '<h3 style="font-size:12px;font-weight:700;color:#102a43;margin:16px 0 8px;text-transform:uppercase;letter-spacing:.06em;border-left:3px solid #c9a227;padding-left:8px;">' + t + "</h3>";
    const rpP = t => '<p style="margin:0 0 6px;">' + t + "</p>";
    function rpWrap(title, ref, body) {
      return '<div style="font-family:Inter,Arial,sans-serif;color:#1e293b;background:#fff;">' +
        '<div style="background:#102a43;color:#fff;padding:18px 24px;border-bottom:3px solid #c9a227;"><div style="font-size:9.5px;letter-spacing:.18em;color:#e6cf8a;font-weight:700;">FACG-VISION · ANALYSE DES EMPRUNTS OBLIGATAIRES</div><div style="font-size:19px;font-weight:800;margin-top:6px;">' + title + '</div><div style="font-size:10.5px;color:#bcccdc;margin-top:4px;">' + ref + "</div></div>" +
        '<div style="padding:18px 24px;font-size:11.5px;line-height:1.55;">' + body + "</div>" +
        '<div style="padding:10px 24px;border-top:1px solid #e2e8f0;font-size:9.5px;color:#829ab1;">Document généré le ' + dfmtLocal.format(new Date()) + " à " + timeHM() + " — données de démonstration, non contractuelles.</div></div>";
    }

    function buildReport(id) { return scnDecorate(id, buildReportBase(id)); }
    function buildReportBase(id) {
      const tot = pfTotal(), ref = "Valorisation au " + VAL_LABEL + syncRefTail();
      const pfTable = rpTable(["Émission", "Émetteur", "Secteur", "Encours (MMAD)", "Taux", "Échéance", "Durée mod."],
        PORTEFEUILLE.map(p => [escapeHtml(p.id), escapeHtml(p.emetteur), escapeHtml(p.secteur), nfd(p.montant, 0), nfd(p.taux, 2) + " %", shortDate(p.echeance), nfd(p.dur, 1)]), [3, 4, 6]);
      if (id === "portefeuille") {
        const g = groupBy("secteur");
        return { title: "Rapport de portefeuille obligataire", file: "FACG_Rapport_Portefeuille.pdf", html: rpWrap("Rapport de portefeuille obligataire", ref,
          rpH("Synthèse") + rpTable(["Encours total", "Lignes suivies", "Taux nominal moyen", "Durée modifiée"], [[nfd(tot / 1000, 1) + " Mds MAD", PORTEFEUILLE.length, nfd(wAvg("taux"), 2) + " %", nfd(wAvg("dur"), 1) + " ans"]]) +
          rpH("Lignes du portefeuille") + pfTable +
          rpH("Répartition sectorielle") + rpTable(["Secteur", "Encours (MMAD)", "Poids", "Taux moyen", "Spread moyen"],
            Object.keys(g).map(s => [escapeHtml(s), nfd(sumM(g[s]), 0), nfd(sumM(g[s]) / tot * 100, 1) + " %", nfd(wAvg("taux", g[s]), 2) + " %", "+" + nfd(wAvg("spread", g[s]), 0) + " PB"]), [1, 2, 3, 4])) };
      }
      if (id === "risques") {
        const gi = groupBy("emetteur"), gs = groupBy("secteur");
        return { title: "Rapport de gestion des risques", file: "FACG_Rapport_Risques.pdf", html: rpWrap("Rapport de gestion des risques", ref,
          rpH("VaR et Expected Shortfall (horizon 1 an)") + rpTable(["Confiance", "VaR (% NAV)", "ES (% NAV)", "Perte VaR (MMAD)"],
            ["90", "95", "99"].map(c => { const q = ZQ[c]; const v = q.z * sigmaAnn(), es = sigmaAnn() * q.phi / (1 - Number(c) / 100); return [c + " %", nfd(v, 1) + " %", nfd(es, 1) + " %", nfd(v / 100 * tot, 1)]; }), [1, 2, 3]) +
          rpH("Stress tests de taux (durée modifiée " + nfd(MOD_DUR, 1) + " ans)") + rpTable(["Choc", "Variation de valeur", "Impact (MMAD)"],
            [-100, 50, 100, 200, 300].map(s => [signed(s, 0, " PB"), signed(-MOD_DUR * s / 100, 2, " %"), signed(-MOD_DUR * s / 100 / 100 * tot, 0)]), [1, 2]) +
          (scopeIssuer() ? "" : rpH("Concentration par émetteur (limite 30 %)") + rpTable(["Émetteur", "Poids"], Object.keys(gi).map(k => [escapeHtml(k), nfd(sumM(gi[k]) / tot * 100, 1) + " %"]).sort((a, b) => parseFloat(b[1]) - parseFloat(a[1])), [1]) +
          rpH("Concentration par secteur (limite 35 %)") + rpTable(["Secteur", "Poids"], Object.keys(gs).map(k => [escapeHtml(k), nfd(sumM(gs[k]) / tot * 100, 1) + " %"]).sort((a, b) => parseFloat(b[1]) - parseFloat(a[1])), [1])) +
          (scopeIssuer() !== "OCP SA" ? "" : rpH("Covenants — émetteur OCP") + rpTable(["Ratio", "Valeur", "Seuil", "Statut"], covReportRows()))) };
      }
      if (id === "marche") {
        return { title: "Note de marché", file: "FACG_Note_Marche.pdf", html: rpWrap("Note de marché — Marché obligataire MAD", ref,
          rpH("Courbe des taux") + rpTable(["Maturité", "T4 2026", "T4 2025", "Écart (PB)"], COURBE.labels.map((l, i) => [l, nfd(COURBE.actuelle[i], 2) + " %", nfd(COURBE.precedente[i], 2) + " %", signed((COURBE.actuelle[i] - COURBE.precedente[i]) * 100, 0)]), [1, 2, 3]) +
          (function () { const ss = spreadSeries(); return rpH(escapeHtml(ss.title) + " (PB)") + rpTable(["Trimestre", escapeHtml(ss.name), "Secteur", "Écart"], ss.labels.map((l, i) => [l, ss.issuer[i], ss.secteur[i], signed(ss.issuer[i] - ss.secteur[i], 0)]), [1, 2, 3]); })() +
          rpH("Indice MASI") + rpP("Niveau de clôture : <b>" + nfd(MASI.valeurs[MASI.valeurs.length - 1], 0) + " pts</b> · performance sur 12 semaines : <b>" + signed((MASI.valeurs[MASI.valeurs.length - 1] / MASI.valeurs[0] - 1) * 100, 1, " %") + "</b>.")) };
      }
      if (id === "amortissement") {
        const r = anCompute(), is = r.is, m = r.m;
        if (!m) return null;
        const step = 12 / is.freq, cpn = is.montant * is.taux / 100 / is.freq, rows = [];
        for (let k = 1; k <= m.n; k++) rows.push([k, is.jouissance ? shortDate(addMonthsISO(is.jouissance, step * k)) : "—", nfd(cpn, 0), nfd(k === m.n ? is.montant : 0, 0), nfd(cpn + (k === m.n ? is.montant : 0), 0)]);
        return { title: "Échéancier de l'émission", file: "FACG_Echeancier_" + is.intitule.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 40) + ".pdf", html: rpWrap("Échéancier de l'émission", escapeHtml(is.intitule),
          rpH("Caractéristiques") + rpTable(["Montant", "Taux nominal", "Maturité", "Coupons", "Prix"], [[nfd(is.montant, 0) + " " + is.devise, nfd(is.taux, 2) + " %", is.maturite + " ans", is.freqLabel, nfd(r.prixSim, 2) + " %"]]) +
          rpH("Indicateurs") + rpTable(["Rendement actuariel", "Durée de Macaulay", "Durée modifiée", "Convexité", "Prime vs courbe"], [[nfd(m.ytm, 2) + " %", nfd(m.mac, 2) + " ans", nfd(m.mod, 2) + " ans", nfd(m.conv, 1), signed((m.ytm - m.courbe) * 100, 0, " PB")]]) +
          rpH("Flux (" + is.devise + ")") + rpTable(["N°", "Date", "Coupon", "Remboursement", "Flux total"], rows, [2, 3, 4])) };
      }
      if (id === "ammc") {
        const is = currentIssue();
        const docs = (window.FACG_STATE && window.FACG_STATE.documents) || [];
        const names = docs.map(d => { const r = FACGImport.get(d.id); return (d.name + " " + (r && r.nature === "prospectus" ? "prospectus" : "")).toLowerCase(); });
        const has = re => names.some(n => re.test(n));
        const checks = [["Document de référence", /dr_|document_de_reference/], ["Prospectus / note d'information", /prospectus|note_d.?information/], ["Note opérationnelle", /note_operationnelle/], ["Gabarit de communiqué de presse", /communique/]];
        return { title: "Fiche de conformité AMMC", file: "FACG_Fiche_Conformite_AMMC.pdf", html: rpWrap("Fiche de conformité AMMC", escapeHtml(is.intitule),
          rpH("Caractéristiques de l'émission") + rpTable(["Champ", "Valeur"], [["Émetteur", escapeHtml($("#emetteur").value || "—")], ["Secteur d'activité", escapeHtml($("#secteur").value || "—")], [idLabel(), escapeHtml(($("#isin").value || "—").toUpperCase())], ["Montant", nfd(is.montant, 0) + " " + is.devise], ["Taux nominal", nfd(is.taux, 2) + " % (" + escapeHtml(($("input[name='typeTaux']:checked") || {}).value || "fixe") + ")"], ["Maturité", is.maturite + " ans"], ["Date de jouissance", frDate(is.jouissance)], ["Date d'échéance", frDate(echeance.value)]]) +
          rpH("Pièces du référentiel documentaire (" + window.FACG_STATE.documents.length + ")") + rpTable(["Pièce", "Statut"], checks.map(c => [c[0], has(c[1]) ? '<b style="color:#047857;">Présente</b>' : '<b style="color:#b45309;">Manquante</b>'])) +
          (docs.length ? rpTable(["Fichier réellement importé", "Nature détectée"], docs.map(d => [escapeHtml(d.name), escapeHtml((FACGImport.get(d.id) || {}).natureLabel || "Non analysé")])) : rpP("Aucun fichier importé.")) +
          rpP("Présence établie d'après le nom et la nature des fichiers : elle ne vaut pas validation de leur contenu.") +
          rpP("Conservation légale des documents : 10 ans.")) };
      }
      if (id === "previsions") {
        const fl = pfFlows(), ys = Object.keys(fl).sort();
        return { title: "Rapport de prévisions", file: "FACG_Rapport_Previsions.pdf", html: rpWrap("Rapport de prévisions", ref,
          rpH("Projection du taux 10 ans (%)") + rpTable(["Scénario"].concat(PV_LABELS), Object.keys(SCEN).map(k => [SCEN[k].nom].concat(SCEN[k].vals.map(v => nfd(v, 2)))), [1, 2, 3, 4, 5]) +
          refiReport() +
          rpH("Flux de trésorerie prévisionnels (MMAD)") + rpTable(["Année", "Coupons", "Remboursements", "Total"], ys.map(y => [y, nfd(fl[y].coupon, 1), nfd(fl[y].principal, 0), nfd(fl[y].coupon + fl[y].principal, 1)]), [1, 2, 3])) };
      }
      return null;
    }

    async function rpExportPdf(rep) {
      if (denyIfLocked()) return false;
      if (typeof window.html2pdf !== "function") { showToast("Librairie PDF indisponible : vérifiez votre connexion et réessayez.", "error"); return false; }
      const wrapper = document.createElement("div");
      wrapper.style.cssText = "position:absolute;top:0;left:0;width:720px;background:#ffffff;z-index:99999;pointer-events:none;";
      wrapper.innerHTML = rep.html;
      document.body.appendChild(wrapper);
      const sx = window.scrollX, sy = window.scrollY;
      window.scrollTo(0, 0);
      const unpinPdf = pdfPinContainer();
      try {
        await window.html2pdf().set({
          margin: [8, 8, 8, 8], filename: rep.file, image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff", scrollX: 0, scrollY: 0, windowWidth: 720 },
          pagebreak: { mode: ["css", "legacy"] }, jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
        }).from(wrapper.firstElementChild).save();
        return true;
      } catch (err) {
        showToast("Erreur lors de l'export PDF : " + err.message, "error");
        return false;
      } finally {
        unpinPdf();
        wrapper.remove();
        window.scrollTo(sx, sy);
      }
    }

    $("#rpGrid").addEventListener("click", async e => {
      const b = e.target.closest("[data-rp]");
      if (!b || b.disabled) return;
      const id = b.dataset.rp;
      if (b.dataset.fmt === "csv") {
        if (denyIfLocked()) return;
        const csv = buildReport(id);
        if (!csv) { showToast("Complétez d'abord le formulaire d'émission (montant, prix, taux, maturité).", "warning"); return; }
        const file = csv.file.replace(/\.pdf$/, ".csv");
        csvDownload(scnReportCsv(csv), file);
        rpLog(csv.title, file, "CSV");
        showToast(file + " téléchargé.", "success");
        return;
      }
      const rep = buildReport(id);
      if (!rep) { showToast("Complétez d'abord le formulaire d'émission (montant, prix, taux, maturité).", "warning"); return; }
      const old = b.innerHTML;
      b.disabled = true;
      b.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>Génération…';
      showToast("Génération du rapport en cours…", "info");
      const ok = await rpExportPdf(rep);
      b.disabled = false;
      b.innerHTML = old;
      if (ok) { rpLog(rep.title, rep.file, "PDF"); showToast(rep.file + " téléchargé avec succès.", "success"); }
    });
    $("#rpClear").addEventListener("click", () => {
      try { localStorage.removeItem(RP_KEY); } catch (_) {}
      renderRpHistory();
      showToast("Historique des rapports effacé.", "info");
    });

    /* ---------------------------------------------------------------
       DOCUMENTATION — glossaire filtrable
       --------------------------------------------------------------- */
    const GLOSSAIRE = [
      ["AMMC", "Autorité Marocaine du Marché des Capitaux, régulateur du marché des capitaux au Maroc."],
      ["Convexité", "Mesure de la courbure de la relation prix/taux ; corrige l'approximation linéaire de la durée pour les chocs importants."],
      ["Coupon", "Intérêt périodique versé au porteur de l'obligation, calculé sur la valeur nominale."],
      ["Coupon couru", "Fraction du coupon acquise depuis le dernier détachement jusqu'à la date de valorisation."],
      ["DSCR", "Debt Service Coverage Ratio : flux disponibles / service de la dette (intérêts + capital)."],
      ["Durée de Macaulay", "Moyenne pondérée des échéances des flux, exprimée en années."],
      ["Durée modifiée", "Durée de Macaulay ajustée du rendement ; mesure la sensibilité du prix à une variation de taux."],
      ["Expected Shortfall (ES)", "Perte moyenne attendue au-delà de la VaR, pour un niveau de confiance donné."],
      ["ISIN", "Code international d'identification d'un titre financier (12 caractères, norme ISO 6166)."],
      ["Jouissance", "Date à partir de laquelle les intérêts de l'emprunt commencent à courir."],
      ["MASI", "Moroccan All Shares Index : indice général de la Bourse de Casablanca."],
      ["Maturité", "Durée de vie de l'emprunt, de la date de jouissance à la date d'échéance."],
      ["Point de base (PB)", "Un centième de point de pourcentage : 100 PB = 1 %."],
      ["Spread de crédit", "Écart de rendement entre une obligation d'émetteur privé et la courbe de référence."],
      ["Taux actuariel (YTM)", "Taux qui égalise la valeur actuelle des flux futurs au prix de l'obligation."],
      ["Valeur nominale", "Montant de l'émission divisé par le nombre de titres ; base de calcul des coupons."],
      ["VaR", "Value-at-Risk : perte maximale probable sur un horizon donné, à un niveau de confiance donné."]
    ];
    function renderGlossaire() {
      const q = ($("#dcSearch").value || "").trim().toLowerCase();
      const hits = GLOSSAIRE.filter(g => !q || (g[0] + " " + g[1]).toLowerCase().includes(q));
      $("#dcGlossary").innerHTML = hits.map(g => '<div class="rounded-lg border border-slate-200/80 bg-white/70 px-3.5 py-2.5"><dt class="text-sm font-bold text-navy-900">' + escapeHtml(g[0]) + '</dt><dd class="mt-0.5 text-xs text-slate-600 leading-relaxed">' + escapeHtml(g[1]) + "</dd></div>").join("");
      $("#dcEmpty").classList.toggle("hidden", hits.length > 0);
    }
    $("#dcSearch").addEventListener("input", renderGlossaire);

    /* ---------------------------------------------------------------
       Initialisation des modules (appelée à la connexion) + scrollspy
       --------------------------------------------------------------- */
    /* ================================================================
       v2.4 — ESPACES CLOISONNÉS · DEMANDES D'ÉMISSION (Émetteur ➔ Admin)
       ----------------------------------------------------------------
       · enterSpace / leaveSpace : rôle courant, périmètre de données,
         libellés ; aucun bouton de changement d'espace dans l'application.
       · Demandes : stockées dans localStorage (clé facg_emission_requests_v1),
         partagées entre l'espace Émetteur et l'espace Administrateur d'un
         même navigateur ; l'événement « storage » synchronise les onglets.
       ⚠ Démonstration côté client : en production, les rôles, les données et
         la clé API doivent être protégés par un serveur authentifié.
       ================================================================ */
    const REQ_KEY = "facg_emission_requests_v1";
    const REQ_STATUS = { pending: ["status-warn", "En attente"], accepted: ["status-ok", "Acceptée"], rejected: ["status-danger", "Refusée"] };

    /* ---------- Rôle & périmètre ----------
       Émetteur  : périmètre FIXE = sa propre société (aucune donnée des autres sociétés n'est chargée).
       Admin     : périmètre libre via le filtre d'émetteur (« Tous les émetteurs » par défaut) —
                   aucune société n'est privilégiée. */
    let adminIssuer = "all";
    const ISSUER_ORDER = ["OCP SA", "Société Nationale d'Énergie", "Société des Autoroutes du Nord", "Banque Atlas SA", "Atlas Télécom SA"];
    const scopeIssuer = () => currentRole === "admin" ? (adminIssuer === "all" ? null : adminIssuer) : SOCIETE_EMETTEUR;
    const scopeLabel = () => scopeIssuer() || "Tous les émetteurs";
    const shortIssuer = n => String(n).replace(/\s+SA$/, "");

    function applyScope() {
      rebuildPortfolio();                /* v2.6 : lignes de démonstration + lignes issues des documents importés */
      const iss = scopeIssuer();
      PORTEFEUILLE = PORTEFEUILLE_ALL.filter(p => !iss || p.emetteur === iss);
      MOD_DUR = Math.round(wAvg("dur") * 10) / 10;
      pfFilter = "all";
      document.body.dataset.scope = iss || "all";
    }

    /* Références publiques de marché : spread de l'émetteur (ou du portefeuille) face à la moyenne sectorielle anonymisée */
    function issuerSpreadNow(name) {
      return name === "OCP SA" ? SPREADS.ocp[SPREADS.ocp.length - 1]
        : Math.round(wAvg("spread", PORTEFEUILLE_ALL.filter(p => p.emetteur === name)));
    }
    function spreadSeries() {
      const iss = scopeIssuer(), last = SPREADS.ocp[SPREADS.ocp.length - 1];
      const cur = iss ? issuerSpreadNow(iss) : Math.round(wAvg("spread"));
      const off = iss === "OCP SA" ? 0 : cur - last;
      const name = iss ? shortIssuer(iss) : "Portefeuille";
      return {
        name: name,
        title: "Spreads de crédit — " + (iss ? name : "portefeuille suivi") + " vs secteur",
        labels: SPREADS.labels,
        issuer: SPREADS.ocp.map(v => v + off),
        secteur: SPREADS.secteur.slice()
      };
    }

    /* Échéancier & alertes + fil d'actualité (1re ligne) selon le périmètre */
    const fmtEvDate = t => new Date(t).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).replace(/\./g, "").toUpperCase();
    function upcomingEvents() {
      const out = [], y0 = new Date(VAL_MS).getUTCFullYear();
      PORTEFEUILLE.forEach(p => {
        const j = p.jouissance.split("-").map(Number), ey = +p.echeance.slice(0, 4);
        for (let y = y0; y <= ey; y++) {
          const t = Date.UTC(y, j[1] - 1, j[2]);
          if (t <= VAL_MS) continue;
          if (t - VAL_MS > 365 * 864e5) break;
          out.push({ t: t, type: y === ey ? "mat" : "cpn", p: p });
          break;
        }
      });
      return out.sort((a, b) => a.t - b.t);
    }
    function renderEvents() {
      const ul = $("#evList"); if (!ul) return;
      const all = upcomingEvents(), ev = all.slice(0, 3);
      $("#evCount").textContent = ev.length;
      const cls = { cpn: "bg-blue-50 text-blue-700 ring-1 ring-blue-200", mat: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" };
      ul.innerHTML = ev.length ? ev.map(e =>
        '<li class="flex items-start gap-3"><span class="shrink-0 rounded-lg ' + cls[e.type] + ' px-2 py-1.5 text-[11px] font-bold num leading-none mt-0.5">' + fmtEvDate(e.t) + '</span><div class="min-w-0"><p class="text-sm font-semibold text-navy-900 leading-snug">' +
        (e.type === "cpn" ? "Coupon annuel — " + escapeHtml(e.p.id) : "Échéance finale — " + escapeHtml(e.p.id) + " · Rachat") + '</p><p class="text-xs text-slate-500">' +
        (e.type === "cpn" ? nfd(e.p.taux, 2) + " % · " + nfd(e.p.montant * e.p.taux / 100, 1) + " MMAD de coupon" : nfd(e.p.montant, 0) + " MMAD à rembourser") + "</p></div></li>").join("")
        : '<li class="text-sm text-slate-500">Aucune échéance ni détachement de coupon dans les 12 prochains mois.</li>';
      const first = all.find(e => e.type === "cpn"), nf1 = $("#newsFirst"), li = nf1 && nf1.closest("li");
      if (li) {
        li.style.display = first ? "" : "none";
        if (first) nf1.textContent = first.p.id + " — coupon annuel détachable le " + new Date(first.t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
      }
    }

    /* Refinancement : prochaine ligne arrivant à échéance dans le périmètre */
    function refiCtx() {
      const own = scnRetained() ? PORTEFEUILLE.filter(p => p.sched) : [];
      const x = (own.length ? own : PORTEFEUILLE).map(p => ({ p: p, d: Date.parse(p.echeance + "T00:00:00Z") - VAL_MS })).filter(z => z.d > 0).sort((a, b) => a.d - b.d)[0];
      return x ? { p: x.p, spread: x.p.sched ? x.p.spread : issuerSpreadNow(x.p.emetteur) } : null;
    }
    function renderRefi(shift) {
      const card = $("#pvRefiCard"), c = refiCtx();
      if (card) card.style.display = c ? "" : "none";
      if (!c) return;
      const mm = c.p.id.match(/(\d+\/\d{4})$/);
      $("#pvRefiTitle").textContent = "Refinancement de l'émission " + (mm ? mm[1] : c.p.id) + (scopeIssuer() ? "" : " — " + shortIssuer(c.p.emetteur));
      $("#pvRefiSub").textContent = "Échéance le " + dfmtUTC.format(new Date(c.p.echeance + "T00:00:00Z")) + " · " + nfd(c.p.montant, 0) + " MMAD";
      $("#pvRefiTaux").textContent = nfd(c.p.taux, 2) + " %";
      $("#pvRefiSpreadLbl").textContent = "Spread " + shortIssuer(c.p.emetteur);
      $("#pvRefiSpread").textContent = "+" + c.spread + " PB";
      const rate = COURBE.actuelle[4] + shift / 100 + c.spread / 100;
      const saving = c.p.montant * (c.p.taux - rate) / 100;
      $("#pvRefiShift").textContent = signed(shift, 0, " PB");
      $("#pvRefiRate").textContent = nfd(rate, 2) + " %";
      const sv = $("#pvRefiSaving");
      sv.textContent = signed(saving, 1, " MMAD");
      sv.className = "font-bold num " + (saving >= 0 ? "text-emerald-600" : "text-red-600");
    }
    function refiReport() {
      const c = refiCtx(); if (!c) return "";
      return rpH("Coût de refinancement de l'émission " + escapeHtml(c.p.id)) + rpTable(["Scénario", "Taux estimé", "Économie annuelle (MMAD)"],
        Object.keys(SCEN).map(k => { const sh = SCEN[k].vals[1] - SCEN[k].vals[0], rt = COURBE.actuelle[4] + sh + c.spread / 100; return [SCEN[k].nom, nfd(rt, 2) + " %", signed(c.p.montant * (c.p.taux - rt) / 100, 1)]; }), [1, 2]);
    }

    function applyRoleLabels(role) {
      const admin = role === "admin", inv = role === "souscripteur", iss = scopeIssuer();
      $("#spaceLabel").textContent = (admin ? "Espace Administrateur" : inv ? "Espace Souscripteur" : "Espace Émetteur") + " · Marché obligataire de Casablanca";
      $$('[data-prof="ini"]').forEach(el => { el.textContent = admin ? "AD" : inv ? "SC" : "FV"; });
      $$('[data-prof="name"]').forEach(el => { el.textContent = admin ? "Administration FACG" : inv ? "Souscripteur" : "FACG-Vision"; });
      $$('[data-prof="sub"]').forEach(el => { el.textContent = admin ? "Espace Administrateur" : inv ? "Investisseur · Banque d'affaires" : "Analyse les Emprunts Obligataires"; });
      $("#heroName").textContent = admin ? "Administrateur" : inv ? "Souscripteur" : "FACG-Vision";
      $("#heroText").innerHTML = admin
        ? 'Supervision du marché suivi — périmètre : <span class="font-semibold text-white">' + escapeHtml(scopeLabel()) + '</span>. Demandes d\'émission, portefeuille, risques et configuration de l\'IA ; pilotage des encours, courbe des taux, spreads de crédit et conformité AMMC.'
        : inv ? 'Résultats de l\'émetteur <span class="font-semibold text-white">' + escapeHtml(scopeLabel()) + '</span> en lecture seule : portefeuille, rendement, risques et prévisions. Simulez la structure en tranches et les scénarios de taux dans l\'onglet Souscription.'
        : 'Portefeuille suivi par <span class="font-semibold text-white">FACG-Vision</span> — Analyse les Emprunts Obligataires. Pilotage des encours, courbe des taux, spreads de crédit et conformité AMMC.';
      $("#pfSubtitle").textContent = admin
        ? (iss ? "Lignes obligataires de " + iss : "Lignes obligataires de l'ensemble des sociétés émettrices") + " — encours, rendement, durée et échéancier du capital"
        : inv ? "Lignes obligataires de l'émetteur — encours, rendement, durée et échéancier du capital"
        : "Vos lignes obligataires — encours, rendement, durée et échéancier du capital";
      $("#nvSubtitle").textContent = admin
        ? "Consultation et contrôle des dossiers soumis par les émetteurs — lecture seule"
        : "Saisie des paramètres de l'émission — données contractuelles";
      if (admin) {
        const sel = $("#adminIssuerFilter");
        if (!sel.options.length) {
          const names = Array.from(new Set(PORTEFEUILLE_ALL.map(p => p.emetteur)))
            .sort((a, b) => (ISSUER_ORDER.indexOf(a) + 1 || 99) - (ISSUER_ORDER.indexOf(b) + 1 || 99));
          sel.innerHTML = '<option value="all">Tous les émetteurs</option>' + names.map(n => '<option value="' + escapeHtml(n) + '">' + escapeHtml(n) + "</option>").join("");
        }
        sel.value = adminIssuer;
        const nI = Object.keys(groupBy("emetteur")).length;
        $("#adminScopeSummary").textContent = nfd(pfTotal(), 0) + " MMAD · " + PORTEFEUILLE.length + " ligne" + (PORTEFEUILLE.length > 1 ? "s" : "") + " · " + nI + " émetteur" + (nI > 1 ? "s" : "");
      }
    }

    $("#adminIssuerFilter").addEventListener("change", e => {
      if (currentRole !== "admin") return;
      const v = e.target.value;
      adminIssuer = PORTEFEUILLE_ALL.some(p => p.emetteur === v) ? v : "all";
      applyScope();
      applyRoleLabels("admin");
      refreshRoleViews();
      showToast("Périmètre d'analyse : " + scopeLabel() + ".", "info");
    });

    /* ---------- Formulaire : sauvegarde / restauration (l'admin consulte, ne modifie jamais le brouillon émetteur) ---------- */
    let emitterSnap = null, loadedDossier = null;
    function formSnapshot() {
      const rt = $('input[name="typeTaux"]:checked');
      return { intitule: $("#intitule").value, emetteur: $("#emetteur").value, isin: idStore.isin, ice: idStore.ice, idType: idType(), secteur: $("#secteur").value, montantRaw: montant.dataset.raw || "",
        devise: devise.value, prix: prix.value, titres: titres.value, typeTaux: rt ? rt.value : "fixe", taux: $("#taux").value,
        maturite: maturite.value, jouissance: jouissance.value, echeance: echeance.value, frequence: $("#frequence").value, signataire: $("#signataire").value };
    }
    function applyFormData(d) {
      if (d.intitule != null) $("#intitule").value = d.intitule;
      if (d.emetteur != null) $("#emetteur").value = d.emetteur;
      if (d.isin != null) idStore.isin = d.isin;
      if (d.ice != null) idStore.ice = d.ice;
      if (d.idType) setIdType(d.idType); else renderIdField();
      if (d.secteur != null) $("#secteur").value = d.secteur;
      if (d.montantRaw != null) setMontant(d.montantRaw);
      if (d.devise) devise.value = d.devise;
      if (d.prix != null) prix.value = d.prix;
      if (d.titres != null) titres.value = d.titres;
      if (d.typeTaux) { const r = $('input[name="typeTaux"][value="' + d.typeTaux + '"]'); if (r) r.checked = true; }
      if (d.taux != null) $("#taux").value = d.taux;
      if (d.maturite != null) maturite.value = d.maturite;
      if (d.jouissance != null) jouissance.value = d.jouissance;
      if (d.echeance != null) echeance.value = d.echeance;
      if (d.frequence) $("#frequence").value = d.frequence;
      if (d.signataire != null) $("#signataire").value = d.signataire;
      anPrixDirty = false;
      syncDevise();
      form.dispatchEvent(new Event("input", { bubbles: true }));   // recalcul nominal, aperçu et analyse
    }
    function setFormLocked(lock) {
      Array.from(form.elements).forEach(el => { el.disabled = lock; });
      $("#signataire").disabled = lock;
    }
    function captureEmitterForm() {
      const ai = $("#aiGeneratedBody"), sk = $("#previewSkeleton"), fb = $("#formBadge"), pb = $("#prevBadge"), gd = $("#genDot"), gt = $("#genText");
      emitterSnap = { data: formSnapshot(), ai: ai.innerHTML, aiHidden: ai.classList.contains("hidden"), skHidden: sk.classList.contains("hidden"),
        fb: [fb.className, fb.innerHTML], pb: pb ? [pb.className, pb.innerHTML] : null, gd: gd ? gd.className : "", gt: gt ? gt.textContent : "" };
    }
    function restoreEmitterForm() {
      loadedDossier = null;
      if (!emitterSnap) return;
      const sn = emitterSnap; emitterSnap = null;
      setFormLocked(false);
      const ai = $("#aiGeneratedBody"), sk = $("#previewSkeleton"), fb = $("#formBadge"), pb = $("#prevBadge");
      ai.innerHTML = sn.ai; ai.classList.toggle("hidden", sn.aiHidden); sk.classList.toggle("hidden", sn.skHidden);
      fb.className = sn.fb[0]; fb.innerHTML = sn.fb[1];
      if (pb && sn.pb) { pb.className = sn.pb[0]; pb.innerHTML = sn.pb[1]; }
      if ($("#genDot")) $("#genDot").className = sn.gd;
      if ($("#genText")) $("#genText").textContent = sn.gt;
      applyFormData(sn.data);
    }

    /* ---------- Administrateur : consultation des dossiers soumis ---------- */
    const scopedDossiers = () => { const iss = scopeIssuer(); return reqLoad().filter(r => !isAccessReq(r) && (!iss || r.societe === iss)).sort(byDateDesc); };
    function loadDossier(id) {
      const r = id ? reqLoad().find(x => x.id === id) : null;
      loadedDossier = r ? r.id : "";
      const ai = $("#aiGeneratedBody");
      ai.classList.add("hidden"); ai.innerHTML = ""; $("#previewSkeleton").classList.remove("hidden");
      applyFormData(r ? {
        intitule: r.intitule, emetteur: r.emetteur, isin: r.isin, ice: r.ice || "", idType: r.idType || "isin", secteur: r.secteur || "", montantRaw: String(r.montant), devise: r.devise, prix: r.prix, titres: r.titres,
        typeTaux: r.typeTaux, taux: r.taux, maturite: r.maturite, jouissance: r.jouissance, echeance: r.echeance, frequence: r.frequence
      } : { intitule: "", emetteur: "", isin: "", ice: "", idType: "isin", secteur: "", montantRaw: "", devise: "MAD", prix: "", titres: "", typeTaux: "fixe", taux: "", maturite: "", jouissance: "", echeance: "", frequence: "Annuelle" });
      setBadge($("#formBadge"), '<i class="fa-solid fa-eye text-[9px]" aria-hidden="true"></i>Consultation', "badge-chip bg-blue-50 text-blue-700 ring-1 ring-blue-200");
      const st = $("#dossierStatus"); if (st) st.innerHTML = r ? reqChip(r.statut) : "";
    }
    function renderDossierPicker() {
      const sel = $("#dossierSelect"); if (!sel) return;
      if (currentRole !== "admin") { sel.innerHTML = ""; return; }
      const list = scopedDossiers(), prev = loadedDossier;
      sel.innerHTML = list.length
        ? list.map(r => '<option value="' + escapeHtml(r.id) + '">' + escapeHtml((r.emetteur || r.societe) + " — " + r.intitule + " · " + (REQ_STATUS[r.statut] || REQ_STATUS.pending)[1] + " · " + fmtDateTime(r.dateEnvoi)) + "</option>").join("")
        : '<option value="">Aucun dossier soumis dans ce périmètre</option>';
      const keep = list.some(r => r.id === prev) ? prev : (list[0] ? list[0].id : "");
      sel.value = keep;
      setFormLocked(true);
      if (keep !== prev) loadDossier(keep);
      else { const cur = list.find(r => r.id === keep), st = $("#dossierStatus"); if (st) st.innerHTML = cur ? reqChip(cur.statut) : ""; }
    }
    function openDossier(id) {
      if (currentRole !== "admin") return;
      $("#dossierSelect").value = id;
      loadDossier(id);
      const sec = $("#nouvel-emprunt"); if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    $("#dossierSelect").addEventListener("change", e => { if (currentRole === "admin") loadDossier(e.target.value); });

    function enterSpace(role) {
      currentRole = (role === "admin" || role === "souscripteur") ? role : "emetteur";
      document.body.dataset.role = currentRole;
      adminIssuer = "all";
      loadedDossier = null;
      if (currentRole === "emetteur") { emitterSession = "S" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); discardUnsavedSession(); }
      if (currentRole === "admin") captureEmitterForm(); else setFormLocked(currentRole === "souscripteur");   /* le souscripteur ne modifie jamais le formulaire de l'émetteur */
      applyScope();
      applyRoleLabels(currentRole);
      applyAccessGate();
    }

    function leaveSpace() {
      if (currentRole === "emetteur") discardUnsavedSession();   /* déconnexion sans « Enregistrer l'opération » : la session est réinitialisée */
      emitterSession = null;
      try { if (window.resetGlobalSearch) window.resetGlobalSearch(); } catch (_) {}
      closeApiModal();
      apiKeyInput.value = "";
      apiKeyInput.type = "password";
      restoreEmitterForm();          /* le brouillon de l'émetteur est rendu intact */
      currentRole = null;
      knownReqIds = null;
      adminIssuer = "all";
      delete document.body.dataset.role;
      delete document.body.dataset.scope;
      delete document.body.dataset.access;
      /* Les tableaux sensibles sont vidés : rien de l'espace précédent ne subsiste dans la page */
      ["#pfTbody", "#pfTfoot", "#pfIssuers", "#pfLegend", "#reqAdminTbody", "#reqTbody", "#rkMatrix", "#anSectTbody", "#evList", "#dossierSelect"].forEach(sel => { const el = $(sel); if (el) el.innerHTML = ""; });
    }

    function afterLogin() {
      if (currentRole === "admin") {
        showToast("Bienvenue dans l'Espace Administrateur FACG-Vision", "success");
        knownReqIds = null;
        notifyNewRequests();
        const p = accessReqs().filter(r => r.statut === "pending").length;
        if (p) showToast(p + " demande" + (p > 1 ? "s" : "") + " d'autorisation en attente de validation.", "warning");
      } else if (currentRole === "souscripteur") {
        showToast("Bienvenue dans l'Espace Souscripteur FACG-Vision", "success");
      } else {
        showToast("Bienvenue sur la plateforme FACG-Vision", "success");
        notifyDecisions();
        analyzePendingDocs();
      }
    }

    /* ================================================================
       v3.0 — SÉLECTION DES OFFRES DE SOUSCRIPTION (Espace Souscripteur)
       ================================================================ */
    const OFF_KEY = "facg_sou_choices_v1";
    const off = { type: "all", mat: "all", min: "", sort: "rend", profil: "equilibre", pick: null, cmp: [], amount: 10000000 };
    const offLoad = () => { try { const a = JSON.parse(localStorage.getItem(OFF_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
    const offSave = a => { try { localStorage.setItem(OFF_KEY, JSON.stringify(a)); } catch (_) {} };
    const offMoney = v => nf.format(Math.round(v)) + " MAD";
    function offersList() {
      const b = scBase(); if (!b) return [];
      const te = trancheSource(), emp = te ? te.emp : null, is = currentIssue(), out = [];
      const rt = $('input[name="typeTaux"]:checked');
      if (b.docTr && emp) {
        b.docTr.forEach(t => {
          const src = (emp.tranches || []).find(x => String(x.lettre || "") === t.lettre) || {};
          if (t.taux == null) return;
          out.push({ id: "T" + t.lettre, label: "Tranche " + t.lettre, emetteur: b.emetteur, plafond: t.plafond || null, titresMax: src.titres || null, nominal: emp.nominal || 100000, maturite: t.mat,
            typeTaux: src.typeTaux || "fixe", taux: t.taux, min: typeof src.tauxMin === "number" ? src.tauxMin : t.taux, max: typeof src.tauxMax === "number" ? src.tauxMax : t.taux,
            freq: "Annuelle", remb: emp.remboursement || "In fine", debut: emp.souscriptionDebut || "" });
        });
      }
      if (!out.length) {
        const tt = Number(titres.value) || 0;
        out.push({ id: "OP", label: is.intitule !== "—" ? is.intitule : "Opération de l'émetteur", emetteur: b.emetteur, plafond: b.M, titresMax: tt || null, nominal: tt > 0 ? Math.round(b.M / tt) : 100000, maturite: b.T,
          typeTaux: rt ? rt.value : "fixe", taux: b.r, min: b.r, max: b.r, freq: is.freqLabel || "Annuelle", remb: "In fine", debut: is.jouissance || "" });
      }
      out.forEach(o => { const rev = o.typeTaux === "révisable"; o.rev = rev; o.dm = rev ? 1 : (o.taux > 0 ? (1 - Math.pow(1 + o.taux / 100, -o.maturite)) / (o.taux / 100) : o.maturite); });
      return out;
    }
    const offScore = o => off.profil === "prudent" ? -o.dm - (o.rev ? 0 : 0.001) : (off.profil === "dynamique" ? o.taux : (o.dm > 0 ? o.taux / o.dm : 0));
    function offTicket(o) {
      const amt = Math.max(0, off.amount || 0);
      let tit = Math.floor(amt / o.nominal); if (o.titresMax) tit = Math.min(tit, o.titresMax);
      const inv = tit * o.nominal, cpn = inv * o.taux / 100;
      let ech = "";
      if (o.debut && o.maturite) { const d = new Date(o.debut); if (!isNaN(d)) { d.setFullYear(d.getFullYear() + Math.round(o.maturite)); ech = d.toISOString().slice(0, 10); } }
      return { tit: tit, inv: inv, cpn: cpn, tot: cpn * o.maturite, ech: ech };
    }
    function renderOffres() {
      const box = $("#offresBody"); if (!box || currentRole !== "souscripteur") return;
      const all = offersList();
      let list = all.filter(o => (off.type === "all" || (off.type === "revisable" ? o.rev : !o.rev)) && (off.mat === "all" || o.maturite <= Number(off.mat)) && (off.min === "" || o.taux >= Number(off.min)));
      list.sort((a, b) => off.sort === "mat" ? a.maturite - b.maturite : (off.sort === "plafond" ? (b.plafond || 0) - (a.plafond || 0) : b.taux - a.taux));
      const rec = list.length ? list.reduce((b, o) => offScore(o) > offScore(b) ? o : b, list[0]) : null;
      if (off.pick && !all.some(o => o.id === off.pick)) off.pick = null;
      off.cmp = off.cmp.filter(id => all.some(o => o.id === id));
      const pick = all.find(o => o.id === off.pick) || null;
      const sel = (id, opts, cur) => '<select id="' + id + '" class="field-input">' + opts.map(x => '<option value="' + x[0] + '"' + (String(cur) === String(x[0]) ? " selected" : "") + ">" + x[1] + "</option>").join("") + "</select>";
      const pct = v => nfd(v, 2) + " %";
      let h = '<article class="card px-5 py-4 mb-5"><h3 class="font-bold text-navy-800 text-sm mb-3"><i class="fa-solid fa-sliders text-gold-500 mr-1.5" aria-hidden="true"></i>Critères de sélection</h3><div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">' +
        '<div><label for="offProfil" class="field-label">Profil investisseur</label>' + sel("offProfil", [["prudent", "Prudent"], ["equilibre", "Équilibré"], ["dynamique", "Dynamique"]], off.profil) + "</div>" +
        '<div><label for="offType" class="field-label">Type de taux</label>' + sel("offType", [["all", "Tous"], ["fixe", "Fixe"], ["revisable", "Révisable"]], off.type) + "</div>" +
        '<div><label for="offMat" class="field-label">Maturité maximale</label>' + sel("offMat", [["all", "Toutes"], ["10", "≤ 10 ans"], ["15", "≤ 15 ans"], ["20", "≤ 20 ans"]], off.mat) + "</div>" +
        '<div><label for="offMin" class="field-label">Rendement minimum (%)</label><input id="offMin" type="number" step="0.05" min="0" value="' + escapeHtml(String(off.min)) + '" placeholder="Ex. 4" class="field-input"></div>' +
        '<div><label for="offSort" class="field-label">Trier par</label>' + sel("offSort", [["rend", "Rendement"], ["mat", "Maturité"], ["plafond", "Plafond"]], off.sort) + "</div></div>" +
        '<p class="mt-3 text-xs text-slate-500"><i class="fa-solid fa-circle-info text-slate-400 mr-1" aria-hidden="true"></i>' + list.length + " offre" + (list.length > 1 ? "s" : "") + " sur " + all.length + " correspondent. Prudent : durée la plus courte · Équilibré : meilleur rendement par unité de durée · Dynamique : rendement maximal.</p></article>";
      if (!list.length) h += '<div class="card p-6 text-center text-sm text-slate-600 mb-5">Aucune offre ne correspond à ces critères. Assouplissez les filtres.</div>';
      else h += '<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-5">' + list.map(o => {
        const cpn = o.plafond ? "" : "";
        return '<article data-offer="' + escapeHtml(o.id) + '" data-label="' + escapeHtml(o.label) + '" class="card p-4 flex flex-col' + (o.id === off.pick ? " ring-2 ring-gold-400" : "") + '">' +
          '<div class="flex items-start justify-between gap-2"><div><p class="font-bold text-navy-900 leading-tight">' + escapeHtml(o.label) + '</p><p class="text-xs text-slate-500 mt-0.5">' + escapeHtml(o.emetteur) + "</p></div><div class=\"flex flex-col items-end gap-1\">" +
          '<span class="status ' + (o.rev ? "status-info" : "status-ok") + '"><span class="dot"></span>' + (o.rev ? "Révisable" : "Fixe") + "</span>" + (rec && o.id === rec.id ? '<span class="status status-warn"><span class="dot"></span>Recommandée</span>' : "") + "</div></div>" +
          '<p class="mt-3 text-2xl font-bold text-navy-900 num">' + pct(o.taux) + '</p><p class="text-[11px] text-slate-500">' + (o.max !== o.min ? "Fourchette " + pct(o.min) + " – " + pct(o.max) + " · " : "") + "taux retenu (milieu)</p>" +
          '<dl class="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs"><dt class="text-slate-500">Maturité</dt><dd class="text-right font-semibold num">' + o.maturite + ' ans</dd><dt class="text-slate-500">Durée modifiée</dt><dd class="text-right font-semibold num">' + nfd(o.dm, 1) + '</dd><dt class="text-slate-500">Plafond</dt><dd class="text-right font-semibold num">' + (o.plafond ? nf.format(o.plafond) : "—") + '</dd><dt class="text-slate-500">Coupon</dt><dd class="text-right font-semibold">' + escapeHtml(o.freq) + '</dd><dt class="text-slate-500">Remboursement</dt><dd class="text-right font-semibold">' + escapeHtml(o.remb) + "</dd></dl>" +
          '<div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2"><label class="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer"><input type="checkbox" data-off-cmp="' + escapeHtml(o.id) + '"' + (off.cmp.indexOf(o.id) > -1 ? " checked" : "") + '> Comparer</label>' +
          '<button type="button" data-off-pick="' + escapeHtml(o.id) + '" class="btn-primary !px-3 !py-1.5 text-xs"><i class="fa-solid fa-check"></i>' + (o.id === off.pick ? "Choisie" : "Choisir cette offre") + "</button></div></article>";
      }).join("") + "</div>";
      const cmp = all.filter(o => off.cmp.indexOf(o.id) > -1);
      if (cmp.length >= 2) {
        const rows = [["Taux", o => pct(o.taux)], ["Type de taux", o => o.rev ? "Révisable" : "Fixe"], ["Maturité", o => o.maturite + " ans"], ["Durée modifiée", o => nfd(o.dm, 1)], ["Plafond", o => o.plafond ? nf.format(o.plafond) : "—"], ["Coupon", o => o.freq]];
        h += '<article class="card px-5 py-4 mb-5 overflow-x-auto"><h3 class="font-bold text-navy-800 text-sm mb-3"><i class="fa-solid fa-scale-balanced text-gold-500 mr-1.5" aria-hidden="true"></i>Comparaison des offres</h3><table class="w-full text-xs"><thead><tr class="text-left text-slate-500 border-b border-slate-200"><th class="py-1.5 pr-3 font-semibold">Critère</th>' + cmp.map(o => '<th class="py-1.5 pr-3 font-semibold">' + escapeHtml(o.label) + "</th>").join("") + "</tr></thead><tbody>" +
          rows.map(r => '<tr class="border-b border-slate-100"><td class="py-1.5 pr-3 text-slate-500">' + r[0] + "</td>" + cmp.map(o => '<td class="py-1.5 pr-3 font-semibold num">' + r[1](o) + "</td>").join("") + "</tr>").join("") + "</tbody></table></article>";
      }
      if (pick) {
        const t = offTicket(pick);
        h += '<article id="offTicket" class="card px-5 py-4 mb-5"><h3 class="font-bold text-navy-800 text-sm mb-3"><i class="fa-solid fa-file-signature text-gold-500 mr-1.5" aria-hidden="true"></i>Ma souscription — ' + escapeHtml(pick.label) + '</h3><div class="grid grid-cols-1 lg:grid-cols-3 gap-4">' +
          '<div><label for="offAmount" class="field-label">Montant à souscrire (MAD)</label><input id="offAmount" type="number" min="0" step="1000000" value="' + off.amount + '" class="field-input"><p class="mt-1 text-[11px] text-slate-500">Valeur nominale : ' + nf.format(pick.nominal) + " MAD" + (pick.titresMax ? " · max " + nf.format(pick.titresMax) + " titres" : "") + "</p></div>" +
          '<dl class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs content-start"><dt class="text-slate-500">Titres</dt><dd class="text-right font-semibold num">' + nf.format(t.tit) + '</dd><dt class="text-slate-500">Montant investi</dt><dd class="text-right font-semibold num">' + offMoney(t.inv) + '</dd><dt class="text-slate-500">Coupon annuel</dt><dd class="text-right font-semibold num">' + offMoney(t.cpn) + '</dd><dt class="text-slate-500">Intérêts cumulés</dt><dd class="text-right font-semibold num">' + offMoney(t.tot) + '</dd>' + (t.ech ? '<dt class="text-slate-500">Échéance</dt><dd class="text-right font-semibold num">' + frDate(t.ech) + "</dd>" : "") + "</dl>" +
          '<div class="flex flex-col justify-end"><button type="button" id="offConfirm" class="btn-primary"' + (t.tit < 1 ? " disabled" : "") + '><i class="fa-solid fa-circle-check"></i>Confirmer ma souscription</button><p class="mt-1.5 text-[11px] text-slate-400">Intention de souscription enregistrée localement — non contractuelle.</p></div></div></article>';
      }
      const mine = offLoad();
      if (mine.length) h += '<article class="card px-5 py-4 mb-5 overflow-x-auto"><h3 class="font-bold text-navy-800 text-sm mb-3"><i class="fa-solid fa-list-check text-gold-500 mr-1.5" aria-hidden="true"></i>Mes souscriptions</h3><table class="w-full text-xs"><thead><tr class="text-left text-slate-500 border-b border-slate-200"><th class="py-1.5 pr-3 font-semibold">Offre</th><th class="py-1.5 pr-3 font-semibold text-right">Titres</th><th class="py-1.5 pr-3 font-semibold text-right">Montant</th><th class="py-1.5 pr-3 font-semibold text-right">Taux</th><th class="py-1.5 pr-3 font-semibold">Date</th><th></th></tr></thead><tbody>' +
        mine.map((c, i) => '<tr class="border-b border-slate-100"><td class="py-1.5 pr-3 font-semibold text-navy-800">' + escapeHtml(c.label) + ' <span class="font-normal text-slate-500">' + escapeHtml(c.emetteur || "") + '</span></td><td class="py-1.5 pr-3 text-right num">' + nf.format(c.titres) + '</td><td class="py-1.5 pr-3 text-right num">' + offMoney(c.montant) + '</td><td class="py-1.5 pr-3 text-right num">' + pct(c.taux) + '</td><td class="py-1.5 pr-3">' + fmtDateTime(c.date) + '</td><td class="py-1.5 text-right"><button type="button" data-off-del="' + i + '" class="doc-action text-red-600" aria-label="Retirer"><i class="fa-solid fa-trash-can"></i></button></td></tr>').join("") + "</tbody></table></article>";
      box.innerHTML = h;
    }
    document.addEventListener("click", e => {
      if (currentRole !== "souscripteur" || !e.target.closest) return;
      const p = e.target.closest("[data-off-pick]");
      if (p) { off.pick = p.dataset.offPick; renderOffres(); const t = $("#offTicket"); if (t) t.scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
      const d = e.target.closest("[data-off-del]");
      if (d) { const a = offLoad(); a.splice(Number(d.dataset.offDel), 1); offSave(a); renderOffres(); showToast("Souscription retirée.", "info"); return; }
      if (e.target.closest("#offConfirm")) {
        const o = offersList().find(x => x.id === off.pick); if (!o) return;
        const t = offTicket(o); if (t.tit < 1) { showToast("Montant insuffisant : au moins une obligation (" + nf.format(o.nominal) + " MAD).", "warning"); return; }
        const a = offLoad(); a.unshift({ offerId: o.id, label: o.label, emetteur: o.emetteur, titres: t.tit, montant: t.inv, taux: o.taux, date: new Date().toISOString() }); offSave(a);
        renderOffres(); showToast("Souscription enregistrée : " + o.label + " — " + offMoney(t.inv) + ".", "success");
      }
    });
    document.addEventListener("change", e => {
      if (currentRole !== "souscripteur" || !e.target) return;
      const id = e.target.id;
      if (e.target.matches && e.target.matches("[data-off-cmp]")) {
        const k = e.target.dataset.offCmp, i = off.cmp.indexOf(k);
        if (e.target.checked && i < 0) { if (off.cmp.length >= 3) { e.target.checked = false; showToast("Comparaison limitée à 3 offres.", "info"); return; } off.cmp.push(k); } else if (!e.target.checked && i > -1) off.cmp.splice(i, 1);
        renderOffres(); return;
      }
      if (id === "offProfil") off.profil = e.target.value; else if (id === "offType") off.type = e.target.value; else if (id === "offMat") off.mat = e.target.value;
      else if (id === "offMin") off.min = e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0); else if (id === "offSort") off.sort = e.target.value;
      else if (id === "offAmount") off.amount = Math.max(0, Number(e.target.value) || 0); else return;
      renderOffres();
    });

    /* ================================================================
       v3.0 — RECHERCHE GLOBALE (barre du haut) — Émetteur · Administrateur · Souscripteur
       ================================================================ */
    (function initGlobalSearch() {
      const inp = $("#searchInput"), box = $("#searchResults"); if (!inp || !box) return;
      let hits = [], act = -1, hitTimer = null;
      const nrm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
      const clean = s => String(s || "").replace(/\s+/g, " ").trim();
      const vis = el => !!el && el.getClientRects().length > 0;
      const ICON = { Section: "fa-layer-group", Document: "fa-file-lines", Offre: "fa-handshake", Bloc: "fa-table-columns", Ligne: "fa-table-list", Champ: "fa-pen-to-square" };
      const ORDER = { Section: 0, Document: 1, Offre: 2, Bloc: 3, Champ: 4, Ligne: 5 };
      function buildIndex() {
        const items = [];
        const push = (el, type, label, sub, sec, extra) => { label = clean(label).slice(0, 110); if (!label) return; items.push({ el: el, type: type, label: label, sub: clean(sub).slice(0, 110), sec: sec, hay: nrm(label + " " + (extra || sub) + " " + type), target: null }); };
        $$("#appContainer section[id]").forEach(sec => {
          if (!vis(sec)) return;
          const h2 = sec.querySelector("h2"), title = clean(h2 ? h2.textContent : sec.id), p = h2 && h2.parentElement ? h2.parentElement.querySelector("p") : null;
          push(sec, "Section", title, p ? p.textContent : "", sec, sec.id);
          sec.querySelectorAll("h3,h4").forEach(h => { if (vis(h)) push(h.closest("article") || h, "Bloc", h.textContent, title, sec); });
          sec.querySelectorAll("tbody tr").forEach(tr => {
            if (!vis(tr) || tr.querySelector("td[colspan]")) return;
            const cells = Array.from(tr.querySelectorAll("td")); if (!cells.length) return;
            const doc = tr.classList.contains("doc-row");
            const name = doc ? (tr.dataset.name || (tr.querySelector(".font-semibold") || cells[0]).textContent) : cells[0].innerText.split("\n")[0];
            push(tr, doc ? "Document" : "Ligne", name, title + (doc ? "" : " · " + cells.slice(1, 4).map(c => clean(c.innerText)).join(" · ")), sec, tr.textContent);
          });
          sec.querySelectorAll("label.field-label[for]").forEach(l => { if (!vis(l)) return; const t = document.getElementById(l.getAttribute("for")); if (!t) return; push(l, "Champ", l.textContent, title, sec); items[items.length - 1].target = t; });
          sec.querySelectorAll("[data-offer]").forEach(c => { if (vis(c)) push(c, "Offre", c.dataset.label, title, sec, c.textContent); });
        });
        return items;
      }
      function find(q) {
        const toks = nrm(q).split(" ").filter(Boolean); if (!toks.length) return [];
        const out = [], seen = new Set();
        buildIndex().forEach(it => {
          if (!toks.every(t => t.length <= 2 ? (" " + it.hay).indexOf(" " + t) > -1 : it.hay.indexOf(t) > -1) || seen.has(it.el)) return;
          seen.add(it.el);
          const l = nrm(it.label); let s = 0;
          if (l === toks.join(" ")) s += 5; else if (l.indexOf(toks[0]) === 0) s += 3; else if (toks.every(t => l.indexOf(t) > -1)) s += 2; else s += 1;
          it.score = s; out.push(it);
        });
        out.sort((a, b) => b.score - a.score || ORDER[a.type] - ORDER[b.type]);
        return out.slice(0, 12);
      }
      function close() { box.classList.add("hidden"); box.innerHTML = ""; act = -1; }
      function render() {
        if (!hits.length) { box.innerHTML = '<p class="px-4 py-3 text-xs text-slate-500">Aucun résultat dans cet espace pour « ' + escapeHtml(inp.value.trim()) + " ».</p>"; box.classList.remove("hidden"); return; }
        box.innerHTML = hits.map((it, i) => '<button type="button" role="option" data-hit="' + i + '" class="w-full flex items-center gap-3 px-3 py-2 text-left text-sm hover:bg-navy-50 ' + (i === act ? "bg-navy-50" : "") + '"><span class="w-7 h-7 shrink-0 rounded-md bg-slate-100 text-navy-700 flex items-center justify-center text-xs"><i class="fa-solid ' + ICON[it.type] + '"></i></span><span class="min-w-0"><span class="block font-semibold text-navy-900 truncate">' + escapeHtml(it.label) + '</span><span class="block text-[11px] text-slate-500 truncate">' + it.type + (it.sub ? " · " + escapeHtml(it.sub) : "") + "</span></span></button>").join("");
        box.classList.remove("hidden");
      }
      function flash(el) {
        $$(".search-hit").forEach(x => x.classList.remove("search-hit"));
        void el.offsetWidth; el.classList.add("search-hit");
        clearTimeout(hitTimer); hitTimer = setTimeout(() => el.classList.remove("search-hit"), 3200);
      }
      function go(it) {
        close();
        let el = it.el;
        if (it.type === "Section") {
          const link = document.querySelector('.nav-link[href="#' + el.id + '"]');
          if (link) { setActive(link); pageTitle.textContent = link.dataset.title || pageTitle.textContent; }
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        } else if (it.type === "Offre") {
          const id = el.dataset.offer; off.pick = id; renderOffres();
          el = document.querySelector('[data-offer="' + id + '"]') || el;
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          if (it.target && !it.target.disabled) setTimeout(() => { try { it.target.focus({ preventScroll: true }); } catch (_) {} }, 350);
        }
        flash(el);
      }
      inp.addEventListener("input", () => { const q = inp.value.trim(); if (!q) { close(); return; } hits = find(q); act = hits.length ? 0 : -1; render(); });
      inp.addEventListener("focus", () => { if (inp.value.trim()) { hits = find(inp.value); act = hits.length ? 0 : -1; render(); } });
      inp.addEventListener("keydown", e => {
        if (e.key === "Escape") { close(); return; }
        if (!hits.length || box.classList.contains("hidden")) { if (e.key === "Enter") e.preventDefault(); return; }
        if (e.key === "ArrowDown") { e.preventDefault(); act = (act + 1) % hits.length; render(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); act = (act - 1 + hits.length) % hits.length; render(); }
        else if (e.key === "Enter") { e.preventDefault(); go(hits[act < 0 ? 0 : act]); }
      });
      box.addEventListener("mousedown", e => { const b = e.target.closest("[data-hit]"); if (b) { e.preventDefault(); go(hits[Number(b.dataset.hit)]); } });
      document.addEventListener("click", e => { if (!box.contains(e.target) && e.target !== inp) close(); });
      window.resetGlobalSearch = () => { close(); inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true })); };
    })();

    function renderRoleViews() {
      try { renderTranchePanel(); } catch (_) {}
      renderSouscription();
      try { renderOffres(); } catch (e) { console.error("renderOffres", e); }
      renderSpreads();
      renderEvents();
      renderPortefeuille();
      renderAnalyse();
      renderAnSecteurs();
      renderRisques();
      renderPrevisions();
      renderRpGrid();
      renderRpHistory();
      renderCovenants();
      renderSyncUi();
      refreshRequestViews();
    }
    function refreshRoleViews() { renderDashKpis(); renderRoleViews(); }

    /* ================================================================
       v2.8 — ESPACE SOUSCRIPTEUR (Investisseur · Banque d'affaires)
       ----------------------------------------------------------------
       · Compte dédié, choisi sur l'écran de connexion comme les deux autres
         espaces ; aucun basculement possible une fois connecté.
       · Lecture seule : le souscripteur consulte les résultats de l'émetteur
         (tableau de bord, portefeuille, rendement, risques, prévisions,
         rapports) sans jamais modifier ses données ni voir la clé API.
       · Module « Souscription » : sélecteur du nombre de tranches (1 à 5),
         scénarios de répartition entre tranches et scénarios de taux.
         Source : tranches du prospectus importé par l'émetteur si elles
         existent, sinon paramètres de l'opération en cours (maturités
         échelonnées, taux ancrés sur la courbe MAD + spread de l'émetteur).
       ================================================================ */
    const SC_KEY = "facg_souscripteur_prefs_v1";
    const SC_STRATS = {
      doc:       { nom: "Prospectus",  desc: "Répartition publiée dans le prospectus de l'émetteur" },
      equilibre: { nom: "Équilibrée",  desc: "Parts égales entre les tranches",             w: ms => ms.map(() => 1) },
      court:     { nom: "Court terme", desc: "Poids décroissant avec la maturité (prudent)", w: ms => ms.map(m => 1 / m) },
      long:      { nom: "Long terme",  desc: "Poids croissant avec la maturité (rendement)", w: ms => ms.map(m => m) },
      barbell:   { nom: "Barbell",     desc: "Tranches courte et longue privilégiées",       w: ms => { const mid = (ms.length - 1) / 2; return ms.map((m, k) => 1 + (mid ? 2 * Math.abs(k - mid) / mid : 0)); } }
    };
    const SC_RATE_ORDER = ["baissier", "central", "haussier"];
    const SC_RATE_ICON = { baissier: "fa-arrow-trend-down", central: "fa-equals", haussier: "fa-arrow-trend-up" };
    let scPrefs = (function () { try { const o = JSON.parse(localStorage.getItem(SC_KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } })();
    const scSave = () => { try { localStorage.setItem(SC_KEY, JSON.stringify(scPrefs)); } catch (_) {} };

    /* Opération de l'émetteur servant de base à la simulation */
    function scBase() {
      const sr = scnRetained();
      const te = trancheSource(), emp = sr ? { intitule: sr.base.intitule, montant: sr.montant, tranches: sr.tranches.map(t => ({ lettre: t.lettre, maturite: t.mat, plafond: t.montant, tauxMid: t.taux })) } : (te ? te.emp : null), is = currentIssue();
      const freq = is.freq || 1, prix = is.prixEm > 0 ? is.prixEm : 100;
      const emetteur = ($("#emetteur").value || "").trim() || SOCIETE_EMETTEUR;
      let docTr = null, M = 0, T = 0, r = 0, titre = is.intitule, devise = is.devise || "MAD";
      if (emp) {
        const trs = (emp.tranches || []).filter(t => t && t.maturite > 0);
        if (trs.length) {
          docTr = trs.map(t => ({ lettre: String(t.lettre || ""), mat: Math.round(t.maturite), plafond: t.plafond > 0 ? t.plafond : 0,
            taux: typeof t.tauxMid === "number" ? t.tauxMid : (typeof t.tauxMin === "number" && typeof t.tauxMax === "number" ? (t.tauxMin + t.tauxMax) / 2 : null) }))
            .sort((a, b) => a.mat - b.mat);
          M = emp.montant > 0 ? emp.montant : docTr.reduce((s, t) => s + t.plafond, 0);
          T = docTr[docTr.length - 1].mat;
          const ref = docTr.slice().reverse().find(t => t.taux != null);
          r = ref ? ref.taux : 0;
          if (emp.intitule) titre = emp.intitule;
          if (emp.devise) devise = emp.devise;
        }
      }
      if (!docTr) { M = is.montant; T = is.maturite; r = is.taux; }
      if (!(M > 0 && T >= 1 && r > 0)) return null;
      const anchor = docTr ? docTr.slice().reverse().find(t => t.taux != null) : null;
      return { M: M, T: T, r: r, freq: freq, prix: prix, devise: devise, titre: titre, emetteur: emetteur, docTr: docTr, spread: r - courbeAt(anchor ? anchor.mat : T) };
    }
    const scRate = (b, m) => m === b.T ? b.r : Math.max(0, Math.round((courbeAt(m) + b.spread) * 20) / 20);

    /* Structure en n tranches selon une répartition ; indicateurs par tranche et agrégés */
    function scStructure(b, n, sid) {
      const nEff = Math.max(1, Math.min(n, Math.floor(b.T)));
      let rows;
      if (b.docTr && n === b.docTr.length) {
        rows = b.docTr.map(t => ({ lettre: t.lettre, mat: t.mat, taux: t.taux != null ? t.taux : scRate(b, t.mat), plafond: t.plafond }));
      } else {
        rows = []; let prev = 0;
        for (let k = 1; k <= nEff; k++) {
          let m = k === nEff ? Math.round(b.T) : Math.round(b.T * k / nEff);
          if (m <= prev) m = prev + 1;
          rows.push({ lettre: String.fromCharCode(64 + k), mat: m, taux: scRate(b, m), plafond: 0 }); prev = m;
        }
      }
      const ms = rows.map(x => x.mat);
      const w = (sid === "doc" && rows.every(x => x.plafond > 0)) ? rows.map(x => x.plafond) : (SC_STRATS[sid] && SC_STRATS[sid].w ? SC_STRATS[sid] : SC_STRATS.equilibre).w(ms);
      const sw = w.reduce((s, x) => s + x, 0);
      const ag = { ytm: 0, mod: 0, mac: 0, conv: 0, taux: 0, mat: 0, coupon: 0, interets: 0, prime: 0 };
      rows.forEach((x, i) => {
        x.part = w[i] / sw; x.montant = b.M * x.part;
        x.m = bondMetrics({ taux: x.taux, freq: b.freq, maturite: x.mat, montant: x.montant }, b.prix);
        if (!x.m) return;
        ag.ytm += x.part * x.m.ytm; ag.mod += x.part * x.m.mod; ag.mac += x.part * x.m.mac; ag.conv += x.part * x.m.conv;
        ag.taux += x.part * x.taux; ag.mat += x.part * x.mat; ag.prime += x.part * (x.m.ytm - x.m.courbe) * 100;
        ag.coupon += x.montant * x.taux / 100; ag.interets += x.montant * x.taux / 100 * x.mat;
      });
      return { rows: rows, ag: ag, nEff: nEff };
    }
    const scShift = id => { const v = (SCEN[id] || SCEN.central).vals; return (v[v.length - 1] - v[0]) * 100; };            /* PB */
    const scImpactPct = (ag, dyPB) => { const dy = dyPB / 10000; return (-ag.mod * dy + 0.5 * ag.conv * dy * dy) * 100; };  /* % de la valeur */

    /* Préférences (validées à chaque lecture) */
    const scPrefN = b => { const n = parseInt(scPrefs.n, 10); return n >= 1 && n <= 5 ? n : (b.docTr && b.docTr.length >= 1 && b.docTr.length <= 5 ? b.docTr.length : 3); };
    const scStratList = (b, n) => (b.docTr && n === b.docTr.length ? ["doc"] : []).concat(["equilibre", "court", "long", "barbell"]);
    function scPrefStrat(b, n) { const l = scStratList(b, n); return l.indexOf(scPrefs.strat) > -1 ? scPrefs.strat : l[0]; }
    const scPrefRate = () => SC_RATE_ORDER.indexOf(scPrefs.rs) > -1 ? scPrefs.rs : "central";
    const scTicketDefault = b => Math.max(1, Math.round(b.M / 1e6 * 0.05));
    const scPrefTicket = b => (parseFloat(scPrefs.ticket) > 0 ? parseFloat(scPrefs.ticket) : scTicketDefault(b));
    const scColor = v => v > 0 ? "text-emerald-700" : v < 0 ? "text-red-700" : "text-navy-900";

    /* Résultats de l'émetteur : indicateurs de portefeuille + covenants */
    function renderScIssuer(b) {
      $("#scIssuer").textContent = "Résultats — " + (b ? b.emetteur : SOCIETE_EMETTEUR);
      $("#scOpSub").textContent = b ? b.titre : "Aucune opération renseignée par l'émetteur";
      const tile = (l, v) => '<div class="metric"><p class="metric-label">' + l + '</p><p class="metric-val !text-base">' + v + "</p></div>";
      $("#scMetrics").innerHTML = tile("Encours suivi", nfd(pfTotal() / 1000, 1) + " Mds") + tile("Lignes", String(PORTEFEUILLE.length)) +
        tile("Taux nominal moyen", nfd(wAvg("taux"), 2) + " %") + tile("Durée modifiée", nfd(wAvg("dur"), 1) + " ans");
      const cov = calcCov(), real = !!(cov && cov.items.length), rows = covReportRows();
      const cls = { "Respecté": "status-ok", "Vigilance": "status-warn", "Brèche": "status-danger" };
      $("#scCov").innerHTML = rows.map(r => '<li class="flex items-center justify-between gap-2"><span class="text-slate-600">' + r[0] + '</span><span class="flex items-center gap-2"><span class="font-bold text-navy-900 num">' + r[1] +
        '</span>' + statusChip(cls[r[3]] || "status-neutral", r[3]) + "</span></li>").join("") +
        '<li class="text-[11px] text-slate-500 flex items-start gap-1.5"><i class="fa-solid fa-circle-info text-slate-400 mt-0.5"></i><span>' +
        (real ? "Calculés d'après « " + escapeHtml(cov.src.name) + " »." : "Données de démonstration : aucun état financier importé par l'émetteur.") + "</span></li>";
    }

    function renderSouscription() {
      if (currentRole !== "souscripteur") return;
      const b = scBase(), st = $("#scStatus");
      renderScIssuer(b);
      const nSeg = $("#scSegN"), rateBox = $("#scRate"), stratBox = $("#scStrat"), tk = $("#scTicket");
      const rsel = scPrefRate();
      rateBox.innerHTML = SC_RATE_ORDER.map(id => '<button type="button" class="seg justify-center' + (id === rsel ? " active" : "") + '" data-rs="' + id + '"><i class="fa-solid ' + SC_RATE_ICON[id] + ' text-[10px]"></i>' + escapeHtml(SCEN[id].nom) + "</button>").join("");
      $("#scRateNote span").textContent = "Taux 10 ans à T4 2027 : " + signed(scShift(rsel), 0, " PB") + " vs aujourd'hui (" + SCEN[rsel].nom.toLowerCase() + ").";
      if (!b) {
        nSeg.innerHTML = [1, 2, 3, 4, 5].map(n => '<button type="button" class="seg justify-center" disabled>' + n + "</button>").join("");
        stratBox.innerHTML = ""; $("#scNoteN span").textContent = "Disponible dès que l'émetteur renseigne son opération.";
        st.className = "status status-warn"; st.innerHTML = '<span class="dot"></span>Aucune opération de l\'émetteur';
        $("#scStructTitle").textContent = "Structure de l'émission"; $("#scStructSub").textContent = "—";
        $("#scStructBody").innerHTML = '<tr><td colspan="8" class="td text-center text-sm text-slate-500 py-8"><i class="fa-regular fa-folder-open text-slate-300 text-lg block mb-2"></i>L\'émetteur n\'a pas encore renseigné d\'opération (montant, taux, maturité).</td></tr>';
        $("#scStructFoot").innerHTML = ""; $("#scCmpBody").innerHTML = ""; $("#scSens").innerHTML = ""; $("#scCmpSub").textContent = "—"; $("#scSensSub").textContent = "—";
        return;
      }
      const n = scPrefN(b), sid = scPrefStrat(b, n), ticket = scPrefTicket(b), cur = scStructure(b, n, sid), ag = cur.ag;
      if (document.activeElement !== tk) tk.value = String(ticket);

      nSeg.innerHTML = [1, 2, 3, 4, 5].map(k => '<button type="button" class="seg justify-center' + (k === n ? " active" : "") + '" data-n="' + k + '"' + (b.docTr && k === b.docTr.length ? ' title="Structure du prospectus"' : "") + ">" + k +
        (b.docTr && k === b.docTr.length ? '<i class="fa-solid fa-file-lines text-[9px] ml-1 text-gold-500" aria-hidden="true"></i>' : "") + "</button>").join("");
      $("#scNoteN span").textContent = cur.nEff < n ? "Limité à " + cur.nEff + " tranche" + (cur.nEff > 1 ? "s" : "") + " : maturités entières de 1 à " + b.T + " ans."
        : b.docTr && n === b.docTr.length ? "Structure du prospectus importé par l'émetteur."
        : b.docTr ? "Le prospectus de l'émetteur prévoit " + b.docTr.length + " tranche" + (b.docTr.length > 1 ? "s" : "") + " (repère doré)."
        : "Structure indicative : maturités échelonnées jusqu'à " + b.T + " ans, taux = courbe MAD + spread de l'émetteur.";
      stratBox.innerHTML = cur.nEff === 1 ? '<span class="text-xs text-slate-500">Une seule tranche : aucune répartition à arbitrer.</span>'
        : scStratList(b, n).map(id => '<button type="button" class="chip-filter' + (id === sid ? " active" : "") + '" data-strat="' + id + '" title="' + escapeHtml(SC_STRATS[id].desc) + '">' + escapeHtml(SC_STRATS[id].nom) + "</button>").join("");

      st.className = "status status-ok";
      st.innerHTML = '<span class="dot"></span>' + cur.rows.length + " tranche" + (cur.rows.length > 1 ? "s" : "") + (cur.nEff > 1 ? " · " + escapeHtml(SC_STRATS[sid].nom) : "");
      $("#scStructTitle").textContent = cur.rows.length === 1 ? "Émission en tranche unique" : "Émission structurée en " + cur.rows.length + " tranches";
      $("#scStructSub").textContent = b.titre + " · plafond " + mio(b.M) + " " + b.devise + " · prix " + nfd(b.prix, 2) + " %";

      $("#scStructBody").innerHTML = cur.rows.map(x => {
        const prime = x.m ? (x.m.ytm - x.m.courbe) * 100 : 0;
        return '<tr class="hover:bg-slate-50/80 transition-colors duration-200"><td class="td font-bold text-navy-900 whitespace-nowrap">Tranche ' + escapeHtml(x.lettre) + "</td>" +
          '<td class="td"><div class="flex items-center gap-2"><div class="w-14 shrink-0 h-1.5 rounded-full bg-slate-200/80 overflow-hidden"><div class="h-full rounded-full bg-blue-600" style="width:' + (x.part * 100).toFixed(1) + '%"></div></div><span class="num text-xs text-slate-600 whitespace-nowrap">' + nfd(x.part * 100, 1) + " %</span></div></td>" +
          '<td class="td num text-right">' + nfd(x.montant / 1e6, 1) + '</td><td class="td num text-right">' + x.mat + ' ans</td><td class="td num text-right">' + nfd(x.taux, 2) + ' %</td>' +
          '<td class="td num text-right font-semibold text-navy-900">' + (x.m ? nfd(x.m.ytm, 2) + " %" : "—") + '</td><td class="td num text-right">' + (x.m ? nfd(x.m.mod, 2) + " ans" : "—") + '</td><td class="td num text-right ' + scColor(prime) + '">' + signed(prime, 0, " PB") + "</td></tr>";
      }).join("");
      $("#scStructFoot").innerHTML = '<tr class="bg-slate-50/80 font-bold text-navy-900"><td class="td whitespace-nowrap">Total</td><td class="td num text-xs">100,0 %</td><td class="td num text-right">' + nfd(b.M / 1e6, 1) + '</td><td class="td num text-right">' + nfd(ag.mat, 1) + ' ans</td><td class="td num text-right">' + nfd(ag.taux, 2) + ' %</td><td class="td num text-right">' + nfd(ag.ytm, 2) + ' %</td><td class="td num text-right">' + nfd(ag.mod, 2) + ' ans</td><td class="td num text-right ' + scColor(ag.prime) + '">' + signed(ag.prime, 0, " PB") + "</td></tr>";

      /* Comparaison des scénarios de répartition (pour le nombre de tranches retenu) */
      const dy = scShift(rsel), list = cur.nEff === 1 ? ["equilibre"] : scStratList(b, n);
      const cmp = list.map(id => { const s = scStructure(b, n, id); return { id: id, ag: s.ag, imp: ticket * scImpactPct(s.ag, dy) / 100 }; });
      const best = cmp.reduce((a, c) => c.ag.ytm > a.ag.ytm + 1e-9 ? c : a, cmp[0]);
      $("#scCmpTitle").textContent = "Comparaison des scénarios de répartition — " + cur.rows.length + " tranche" + (cur.rows.length > 1 ? "s" : "");
      $("#scCmpSub").textContent = "Impact sur " + nfd(ticket, 0) + " MMAD souscrits · scénario de taux « " + SCEN[rsel].nom + " » (" + signed(dy, 0, " PB") + ")";
      $("#scCmpBody").innerHTML = cmp.map(c => '<tr class="transition-colors duration-200 ' + (cur.nEff > 1 ? "cursor-pointer " : "") + (c.id === sid ? "bg-amber-50" : "hover:bg-slate-50/80") + '"' + (cur.nEff > 1 ? ' data-strat="' + c.id + '"' : "") + ">" +
        '<td class="td font-semibold text-navy-900">' + (cur.nEff === 1 ? "Tranche unique" : escapeHtml(SC_STRATS[c.id].nom)) + (cur.nEff > 1 && c.id === best.id ? ' <span class="status status-ok ml-1 !py-0.5">Rendement max.</span>' : "") + "</td>" +
        '<td class="td num text-right font-semibold text-navy-900">' + nfd(c.ag.ytm, 2) + ' %</td><td class="td num text-right">' + nfd(c.ag.taux, 2) + ' %</td><td class="td num text-right">' + nfd(c.ag.mod, 2) + ' ans</td><td class="td num text-right">' + nfd(c.ag.conv, 1) +
        '</td><td class="td num text-right">' + nfd(c.ag.mat, 1) + ' ans</td><td class="td num text-right font-semibold ' + scColor(c.imp) + '">' + signed(c.imp, 2) + "</td></tr>").join("");

      /* Sensibilité de la structure retenue aux trois scénarios de taux */
      $("#scSensSub").textContent = "Structure retenue · " + cur.rows.length + " tranche" + (cur.rows.length > 1 ? "s" : "") + " · " + nfd(ticket, 0) + " MMAD";
      $("#scSens").innerHTML = SC_RATE_ORDER.map(id => {
        const d = scShift(id), p = scImpactPct(ag, d), v = ticket * p / 100;
        return '<li class="rounded-lg px-3 py-2 ' + (id === rsel ? "bg-amber-50 ring-1 ring-amber-200/80" : "bg-slate-50/70") + '"><div class="flex items-center justify-between gap-3"><span class="font-semibold text-navy-900">' + escapeHtml(SCEN[id].nom) +
          ' <span class="text-xs font-normal text-slate-500 num">' + signed(d, 0, " PB") + '</span></span><span class="num font-bold ' + scColor(p) + '">' + signed(p, 2, " %") + '</span></div><div class="mt-0.5 flex items-center justify-between text-xs text-slate-500"><span>Impact sur votre souscription</span><span class="num font-semibold ' + scColor(v) + '">' + signed(v, 2, " MMAD") + "</span></div></li>";
      }).join("") + '<li class="flex items-center justify-between gap-3 pt-3 border-t border-slate-100"><span class="text-slate-700 font-semibold">Coupons annuels (souscription)</span><span class="font-bold text-blue-700 num">' + nfd(ticket * ag.taux / 100, 2) + " MMAD</span></li>";
    }

    function scExport() {
      const b = scBase(); if (!b) { showToast("L'émetteur n'a pas encore renseigné d'opération.", "warning"); return; }
      const n = scPrefN(b), sid = scPrefStrat(b, n), s = scStructure(b, n, sid), ticket = scPrefTicket(b), rsel = scPrefRate(), dy = scShift(rsel), c = v => String(v).replace(".", ",");
      const rows = [["Tranche", "Part (%)", "Montant (MMAD)", "Maturité (ans)", "Taux facial (%)", "Rendement actuariel (%)", "Durée modifiée (ans)", "Prime vs courbe (PB)"]]
        .concat(s.rows.map(x => [x.lettre, c(nfd(x.part * 100, 1)), c(nfd(x.montant / 1e6, 1)), x.mat, c(nfd(x.taux, 2)), x.m ? c(nfd(x.m.ytm, 2)) : "", x.m ? c(nfd(x.m.mod, 2)) : "", x.m ? Math.round((x.m.ytm - x.m.courbe) * 100) : ""]))
        .concat([[], ["Émetteur", b.emetteur], ["Opération", b.titre], ["Répartition", SC_STRATS[sid].nom], ["Scénario de taux", SCEN[rsel].nom + " (" + signed(dy, 0, " PB") + ")"],
          ["Montant souscrit (MMAD)", c(ticket)], ["Impact (MMAD)", c(nfd(ticket * scImpactPct(s.ag, dy) / 100, 2))]]);
      csvDownload(rows, "FACG_Souscription_" + s.rows.length + "T_" + sid + ".csv");
      showToast("Simulation de souscription exportée (CSV).", "success");
    }

    document.addEventListener("click", e => {
      if (currentRole !== "souscripteur" || !e.target.closest) return;
      const t = e.target;
      let el = t.closest("#scSegN [data-n]");
      if (el) { scPrefs.n = parseInt(el.dataset.n, 10); scSave(); renderSouscription(); return; }
      el = t.closest("#scStrat [data-strat], #scCmpBody [data-strat]");
      if (el) { scPrefs.strat = el.dataset.strat; scSave(); renderSouscription(); return; }
      el = t.closest("#scRate [data-rs]");
      if (el) { scPrefs.rs = el.dataset.rs; scSave(); renderSouscription(); return; }
      if (t.closest("#scExport")) scExport();
    });
    $("#scTicket").addEventListener("input", e => {
      if (currentRole !== "souscripteur") return;
      const v = parseFloat(e.target.value);
      if (v > 0) scPrefs.ticket = v; else delete scPrefs.ticket;
      scSave(); renderSouscription();
    });
    /* Brouillon de l'émetteur modifié dans un autre onglet : la vue du souscripteur se met à jour en direct
       (les imports de documents sont déjà relayés par la synchronisation des modules) */
    window.addEventListener("storage", e => {
      if (currentRole !== "souscripteur" || e.key !== FORM_STORAGE_KEY) return;
      try { loadFormFromStorage(); form.dispatchEvent(new Event("input", { bubbles: true })); renderRoleViews(); } catch (_) {}
    });


    /* ---------- KPI du tableau de bord selon le périmètre ---------- */
    function renderDashKpis() {
      const admin = currentRole === "admin";
      const tot = pfTotal(), totAll = PORTEFEUILLE_ALL.reduce((s, p) => s + p.montant, 0), n = PORTEFEUILLE.length;
      const taux = Math.round(wAvg("taux") * 100) / 100;
      const emis = n;                                  // nombre de lignes du périmètre actif
      const encoursMds = Math.round(tot / 100) / 10;

      const setCount = (sel, val, dec) => {
        const el = $(sel); if (!el) return;
        el.dataset.count = String(val);
        if (dec) el.dataset.dec = String(dec);
        delete el.dataset.done;
        el.textContent = nfd(val, dec || 0);
      };
      setCount("#kpiEncours", encoursMds, 1);
      setCount("#kpiEmissions", emis, 0);
      setCount("#kpiTaux", taux, 2);

      const next = PORTEFEUILLE.map(p => ({ p: p, d: Date.parse(p.echeance + "T00:00:00Z") - VAL_MS }))
        .filter(x => x.d > 0).sort((a, b) => a.d - b.d)[0];
      if (next) {
        const mm = next.p.id.match(/(\d+\/\d{4})$/);
        $("#kpiEchDate").textContent = dfmtUTC.format(new Date(next.p.echeance + "T00:00:00Z"));
        $("#kpiEchSub").textContent = (mm ? "Émission N° " + mm[1] : next.p.nom) + " · Rachat";
        $("#kpiEchJ").textContent = "J-" + Math.ceil(next.d / 864e5);
      } else {
        $("#kpiEchDate").textContent = "—";
        $("#kpiEchSub").textContent = "Aucune échéance à venir";
        $("#kpiEchJ").textContent = "—";
      }
      updateEmissionsSub();

      /* Ticker (données de portefeuille) */
      const ssT = spreadSeries(), issT = scopeIssuer();
      $$('[data-tk="spreadLbl"]').forEach(el => { el.textContent = "SPREAD " + (issT ? shortIssuer(issT).toUpperCase() : "PF"); });
      $$('[data-tk="spread"]').forEach(el => { el.textContent = "+" + ssT.issuer[ssT.issuer.length - 1] + " PB"; });
      $$('[data-tk="encours"]').forEach(el => { el.textContent = nfd(tot / 1000, 1) + " Mds MAD"; });
      $$('[data-tk="dur"]').forEach(el => { el.textContent = nfd(wAvg("dur"), 1) + " ANS"; });
      $$('[data-tk="emissions"]').forEach(el => { el.textContent = String(emis); });
      $$('[data-tk="ech"]').forEach(el => { el.textContent = next ? dfmtUTC.format(new Date(next.p.echeance + "T00:00:00Z")).toUpperCase() : "—"; });

      /* Sparklines proportionnelles au périmètre */
      ["sparkEncours", "sparkEmissions", "sparkTaux"].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ""; });
      const k = totAll ? tot / totAll : 1;
      sparkline("sparkEncours", [7.90, 8.00, 8.05, 8.15, 8.20, 8.30, 8.40].map(v => +(v * k).toFixed(3)), "#2563eb");
      sparkline("sparkEmissions", [2, 2, 3, 2, 3, 3, 3].map(v => Math.max(1, Math.round(v * n / 3))), "#0ea5e9");
      sparkline("sparkTaux", [5.40, 5.35, 5.30, 5.28, 5.20, 5.15, 5.12].map(v => +(v + (taux - 5.12)).toFixed(3)), "#059669");
      runCountUps();
    }

    /* ---------- Demandes d'émission : stockage ---------- */
    function reqLoad() {
      try { const a = JSON.parse(localStorage.getItem(REQ_KEY) || "[]"); return Array.isArray(a) ? a.filter(Boolean) : []; } catch (_) { return []; }
    }
    function reqSave(list) {
      try { localStorage.setItem(REQ_KEY, JSON.stringify(list)); return true; } catch (_) { return false; }
    }
    const byDateDesc = (a, b) => String(b.dateEnvoi).localeCompare(String(a.dateEnvoi));
    const ownRequests = () => reqLoad().filter(r => isAccessReq(r) && r.compte === ACCOUNTS.emetteur.email && r.session === emitterSession).sort(byDateDesc);
    const reqChip = st => { const c = REQ_STATUS[st] || REQ_STATUS.pending; return statusChip(c[0], c[1]); };
    const fmtDateTime = iso => {
      const d = new Date(iso);
      return isNaN(d) ? "—" : d.toLocaleDateString("fr-FR") + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    };
    const reqAmount = r => nf.format(r.montant || 0) + " " + escapeHtml(r.devise || "MAD");
    const reqCells = r => isAccessReq(r)
      ? '<td class="td text-slate-400">—</td><td class="td text-right text-slate-400">—</td><td class="td text-right text-slate-400">—</td><td class="td text-right text-slate-400">—</td>' +
        '<td class="td num text-[13px] text-slate-600 whitespace-nowrap">' + fmtDateTime(r.dateEnvoi) + "</td>"
      : '<td class="td num text-[13px] text-slate-700">' + escapeHtml(r.isin) + "</td>" +
      '<td class="td text-right num text-[13px] font-semibold text-navy-900 whitespace-nowrap">' + reqAmount(r) + "</td>" +
      '<td class="td text-right num text-[13px] text-slate-700">' + nfd(r.taux, 2) + " %</td>" +
      '<td class="td text-right num text-[13px] text-slate-700">' + escapeHtml(String(r.maturite)) + " ans</td>" +
      '<td class="td num text-[13px] text-slate-600 whitespace-nowrap">' + fmtDateTime(r.dateEnvoi) + "</td>";
    const reqStatusCell = r =>
      '<td class="td">' + reqChip(r.statut) + (r.statut !== "pending" && r.decisionAt ? '<p class="mt-1 text-[11px] text-slate-500">Décision du ' + fmtDateTime(r.decisionAt) + "</p>" : "") + "</td>";

    /* ---------- Côté Émetteur ---------- */
    function renderEmitterRequests() {
      const body = $("#reqTbody"); if (!body) return;
      const list = currentRole === "emetteur" ? ownRequests() : [];
      $("#reqCount").textContent = list.length + " demande" + (list.length > 1 ? "s" : "");
      body.innerHTML = list.length ? list.map(r =>
        '<tr class="hover:bg-slate-50/80 transition-colors duration-200"><td class="td"><p class="font-semibold text-navy-900">' + escapeHtml(r.intitule) + '</p><p class="text-xs text-slate-500 num">' + escapeHtml(r.id) + "</p></td>" +
        reqCells(r) + reqStatusCell(r) + "</tr>").join("")
        : '<tr><td colspan="7" class="td text-center text-sm text-slate-500 py-8"><i class="fa-regular fa-paper-plane text-slate-300 text-lg block mb-2"></i>Aucune demande envoyée. Cliquez sur « Demander l\'autorisation à l\'Administration » pour débloquer l\'emprunt obligataire et l\'import / export de fichiers.</td></tr>';
    }

    function updateEmissionsSub() {
      const el = $("#kpiEmissionsSub");
      if (!el || !currentRole) return;
      if (currentRole === "souscripteur") { el.textContent = "Opérations suivies de l'émetteur"; return; }
      const iss = scopeIssuer();
      const src = currentRole === "emetteur" ? ownRequests() : accessReqs().filter(r => !iss || r.societe === iss);
      const p = src.filter(r => r.statut === "pending").length;
      const nIss = Object.keys(groupBy("emetteur")).length;
      const base = currentRole === "admin" ? nIss + " émetteur" + (nIss > 1 ? "s" : "") + " · " : "";
      el.textContent = base + (p ? p + " demande" + (p > 1 ? "s" : "") + " en attente" : "Aucune demande en attente");
    }

    /* ================================================================
       v2.7 — DEMANDE UNIQUE · ACCEPTATION UNIQUE
       ----------------------------------------------------------------
       L'émetteur n'a qu'une seule demande globale (type « access »), que
       l'administrateur accepte ou refuse une seule fois. Tant qu'elle n'est
       pas « Acceptée » : formulaire d'emprunt verrouillé, import et export
       de fichiers (PDF, Excel, CSV…) bloqués. Dès l'acceptation, tout est
       débloqué automatiquement (aussi en direct entre onglets).
       ================================================================ */
    function isAccessReq(r) { return !!r && r.type === "access"; }
    function accessReqs() { return reqLoad().filter(isAccessReq); }
    function ownAccess() { return accessReqs().filter(r => r.compte === ACCOUNTS.emetteur.email && r.session === emitterSession).sort(byDateDesc)[0] || null; }   /* v3.0 : une demande par connexion */
    function accessState() { const r = ownAccess(); return r ? r.statut : "none"; }
    function emitterLocked() { return currentRole === "emetteur" && accessState() !== "accepted"; }
    function accessMsg() {
      const st = accessState();
      return "Validation de l'administrateur requise : " + (
        st === "pending" ? "votre demande d'autorisation est en attente — emprunt obligataire, import et export de fichiers restent bloqués jusqu'à son acceptation."
        : st === "rejected" ? "votre demande a été refusée — envoyez une nouvelle demande pour débloquer l'emprunt obligataire, l'import et l'export de fichiers."
        : "envoyez votre demande d'autorisation pour débloquer l'emprunt obligataire, l'import et l'export de fichiers.");
    }
    function denyIfLocked() { if (!emitterLocked()) return false; showToast(accessMsg(), "warning"); return true; }

    const GATED_SEL = ["#btnAddDoc", "#dropzone", "#fileInput", "#btnExportPdf", "#pfExportCsv", "#anExportCsv", "#rpGrid [data-rp]",
      "#docsTbody .doc-dl", "#docsTbody .doc-ai", "#docsTbody .doc-sync-btn", "#syncBar [data-sync-act]", "#btnPreviewDownload"].join(",");
    /* Interception en phase de capture : aucune action verrouillée n'atteint son gestionnaire */
    document.addEventListener("click", e => {
      if (!emitterLocked() || !e.target.closest) return;
      if (e.target.closest(GATED_SEL)) { e.preventDefault(); e.stopImmediatePropagation(); showToast(accessMsg(), "warning"); }
    }, true);
    document.addEventListener("drop", e => {
      if (!emitterLocked() || !e.target.closest || !e.target.closest("#dropzone")) return;
      e.preventDefault(); e.stopImmediatePropagation(); showToast(accessMsg(), "warning");
    }, true);

    function renderAccessBanner(st) {
      const bn = $("#accessBanner"); if (!bn) return;
      const r = ownAccess(), ic = $("#accessBannerIcon"), tt = $("#accessBannerTitle"), tx = $("#accessBannerText"), bt = $("#btnAccessRequest");
      const skin = {
        none:     ["border-amber-300 bg-amber-50", "bg-amber-100 text-amber-700", "text-amber-900", "text-amber-800", "fa-lock"],
        pending:  ["border-blue-300 bg-blue-50", "bg-blue-100 text-blue-700", "text-blue-900", "text-blue-800", "fa-hourglass-half"],
        rejected: ["border-red-300 bg-red-50", "bg-red-100 text-red-700", "text-red-900", "text-red-800", "fa-ban"]
      }[st];
      if (!skin || currentRole !== "emetteur") { bn.classList.add("hidden"); return; }
      bn.className = "emetteur-only rounded-2xl border px-5 py-4 flex flex-wrap items-center gap-4 " + skin[0];
      ic.className = "w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-base " + skin[1];
      ic.innerHTML = '<i class="fa-solid ' + skin[4] + '" aria-hidden="true"></i>';
      tt.className = "text-sm font-bold leading-tight " + skin[2];
      tx.className = "mt-1 text-xs leading-snug " + skin[3];
      tt.textContent = st === "pending" ? "Demande envoyée — validation de l'administrateur en attente"
        : st === "rejected" ? "Demande refusée par l'Administration"
        : "Validation de l'administrateur requise";
      tx.textContent = st === "pending"
        ? "Envoyée le " + fmtDateTime(r.dateEnvoi) + ". Le lancement et la modification d'un emprunt obligataire, l'import et l'export de fichiers (PDF, Excel, CSV…) sont bloqués jusqu'à l'acceptation."
        : st === "rejected"
        ? "Décision du " + fmtDateTime(r.decisionAt) + ". Vous pouvez envoyer une nouvelle demande : le lancement et la modification d'un emprunt obligataire, l'import et l'export de fichiers restent bloqués."
        : "À chaque connexion, envoyez une demande de lancement à l'Administration. Tant qu'elle ne l'a pas acceptée, le lancement et la modification d'un emprunt obligataire, l'import et l'export de fichiers (PDF, Excel, CSV…) sont bloqués.";
      bt.classList.toggle("hidden", st === "pending");
    }

    function applyAccessGate() {
      if (currentRole !== "emetteur") { delete document.body.dataset.access; return; }
      const st = accessState(), locked = st !== "accepted", was = document.body.dataset.access;
      document.body.dataset.access = locked ? "locked" : "granted";
      setFormLocked(locked);                                   /* champs, Réinitialiser, Enregistrer, signataire */
      const fiEl = $("#fileInput"); if (fiEl) fiEl.disabled = locked;
      const sb = $("#btnSendRequest");
      if (sb) {
        sb.classList.toggle("hidden", !locked);                /* plus de demande à envoyer une fois accepté */
        if (locked) {
          sb.disabled = st === "pending";
          sb.innerHTML = st === "pending"
            ? '<i class="fa-solid fa-hourglass-half text-gold-300"></i>Demande en attente de validation'
            : '<i class="fa-solid fa-paper-plane text-gold-300"></i>Demander l\'autorisation à l\'Administration';
        }
      }
      renderAccessBanner(st);
      if (!locked && was === "locked") analyzePendingDocs();
    }

    function sendAccessRequest() {
      if (currentRole !== "emetteur") return;
      const list = reqLoad();
      const cur = list.filter(r => isAccessReq(r) && r.compte === ACCOUNTS.emetteur.email && r.session === emitterSession)[0];
      if (cur && cur.statut === "pending") { showToast("Votre demande est déjà en attente de validation de l'Administration.", "info"); return; }
      if (cur && cur.statut === "accepted") { showToast("Votre demande a déjà été acceptée : toutes les fonctionnalités sont débloquées.", "info"); return; }
      const now = new Date().toISOString();
      if (cur) { cur.statut = "pending"; cur.dateEnvoi = now; cur.decisionAt = null; cur.vuEmetteur = true; }   /* une seule demande : elle est resoumise */
      else list.push({
        id: "DEM-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(),
        type: "access",
        compte: ACCOUNTS.emetteur.email,
        societe: SOCIETE_EMETTEUR,
        emetteur: SOCIETE_EMETTEUR,
        intitule: "Demande de lancement — connexion du " + fmtDateTime(now),
        session: emitterSession,
        dateEnvoi: now,
        statut: "pending",
        decisionAt: null,
        vuEmetteur: true
      });
      if (!reqSave(list)) { showToast("Impossible d'enregistrer la demande (stockage du navigateur indisponible).", "error"); return; }
      refreshRequestViews();
      showToast("Demande d'autorisation envoyée à l'Administration — statut : En attente. Emprunt obligataire, import et export de fichiers restent bloqués jusqu'à sa validation.", "success");
      const t = $("#requestTracker"); if (t) t.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    $("#btnSendRequest").addEventListener("click", sendAccessRequest);
    $("#btnAccessRequest").addEventListener("click", sendAccessRequest);

    function notifyDecisions() {
      if (currentRole !== "emetteur") return;
      const list = reqLoad(); let dirty = false;
      list.forEach(r => {
        if (r.compte === ACCOUNTS.emetteur.email && r.statut !== "pending" && r.vuEmetteur === false) {
          r.vuEmetteur = true; dirty = true;
          if (r.session !== emitterSession) return;   /* décision d'une ancienne connexion : marquée comme vue, sans notification */
          showToast(r.statut === "accepted" ? "L'Administration a accepté votre demande : le lancement et la modification de l'emprunt obligataire, l'import et l'export de fichiers sont débloqués." : "L'Administration a refusé votre demande : l'emprunt obligataire, l'import et l'export de fichiers restent bloqués.", r.statut === "accepted" ? "success" : "warning");
        }
      });
      if (dirty) reqSave(list);
    }

    /* ---------- Côté Administrateur ---------- */
    let reqFilter = "all";
    let knownReqIds = null;

    function renderAdminRequests() {
      const body = $("#reqAdminTbody"); if (!body) return;
      const every = currentRole === "admin" ? accessReqs().sort(byDateDesc) : [];
      const issR = scopeIssuer();
      const all = issR ? every.filter(r => r.societe === issR) : every;
      const cnt = { pending: 0, accepted: 0, rejected: 0 };
      all.forEach(r => { if (cnt[r.statut] != null) cnt[r.statut]++; });
      $("#admCntPending").textContent = cnt.pending;
      $("#admCntAccepted").textContent = cnt.accepted;
      $("#admCntRejected").textContent = cnt.rejected;
      const badge = $("#navPendingBadge");
      const pendAll = every.filter(r => r.statut === "pending").length;   // badge du menu : toutes sociétés
      badge.textContent = pendAll;
      badge.classList.toggle("hidden", !(currentRole === "admin" && pendAll > 0));

      $("#reqChips").innerHTML = [["all", "Toutes (" + all.length + ")"], ["pending", "En attente (" + cnt.pending + ")"], ["accepted", "Acceptées (" + cnt.accepted + ")"], ["rejected", "Refusées (" + cnt.rejected + ")"]]
        .map(x => '<button type="button" class="chip-filter' + (reqFilter === x[0] ? " active" : "") + '" data-req-filter="' + x[0] + '">' + x[1] + "</button>").join("");

      const rows = all.filter(r => reqFilter === "all" || r.statut === reqFilter);
      const btnBase = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-40";
      body.innerHTML = rows.length ? rows.map(r => {
        const id = escapeHtml(r.id);
        return '<tr class="hover:bg-slate-50/80 transition-colors duration-200"><td class="td"><p class="font-semibold text-navy-900">' + escapeHtml(r.emetteur || r.societe) + '</p><p class="text-xs text-slate-500">' + escapeHtml(r.intitule) + ' · <span class="num">' + id + "</span></p></td>" +
          reqCells(r) + reqStatusCell(r) +
          '<td class="td text-right whitespace-nowrap"><div class="inline-flex items-center gap-2">' +
          (isAccessReq(r) ? "" : '<button type="button" data-req-view="1" data-req-id="' + id + '" class="' + btnBase + ' border border-slate-300 bg-white text-navy-800 hover:bg-slate-50 focus-visible:ring-blue-400"><i class="fa-solid fa-folder-open text-[10px]"></i>Consulter</button>') +
          '<button type="button" data-req-act="accept" data-req-id="' + id + '" class="' + btnBase + ' bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-sm hover:brightness-110 focus-visible:ring-emerald-400"' + (r.statut === "accepted" ? " disabled" : "") + '><i class="fa-solid fa-check text-[10px]"></i>Accepter</button>' +
          '<button type="button" data-req-act="reject" data-req-id="' + id + '" class="' + btnBase + ' border border-red-300 bg-white text-red-700 hover:bg-red-50 focus-visible:ring-red-300"' + (r.statut === "rejected" ? " disabled" : "") + '><i class="fa-solid fa-xmark text-[10px]"></i>Refuser</button>' +
          "</div></td></tr>";
      }).join("")
        : '<tr><td colspan="8" class="td text-center text-sm text-slate-500 py-8"><i class="fa-solid fa-inbox text-slate-300 text-lg block mb-2"></i>' + (all.length ? "Aucune demande ne correspond à ce filtre." : "Aucune demande d'autorisation reçue pour le moment.") + "</td></tr>";
    }

    function decideRequest(id, statut) {
      if (currentRole !== "admin") return;
      const list = reqLoad(); const r = list.find(x => x.id === id);
      if (!r || r.statut === statut) return;
      r.statut = statut;
      r.decisionAt = new Date().toISOString();
      r.vuEmetteur = false;                        /* l'émetteur sera notifié à sa prochaine connexion / en direct */
      if (!reqSave(list)) { showToast("Impossible d'enregistrer la décision (stockage du navigateur indisponible).", "error"); return; }
      refreshRequestViews();
      showToast("Demande « " + r.intitule + " » " + (statut === "accepted" ? "acceptée" : "refusée") + " — l'émetteur en est informé.", statut === "accepted" ? "success" : "info");
    }
    $("#reqAdminTbody").addEventListener("click", e => {
      const v = e.target.closest("[data-req-view]");
      if (v) { openDossier(v.dataset.reqId); return; }
      const b = e.target.closest("[data-req-act]");
      if (!b || b.disabled) return;
      decideRequest(b.dataset.reqId, b.dataset.reqAct === "accept" ? "accepted" : "rejected");
    });
    $("#reqChips").addEventListener("click", e => {
      const b = e.target.closest("[data-req-filter]");
      if (!b) return;
      reqFilter = b.dataset.reqFilter;
      renderAdminRequests();
    });

    function notifyNewRequests() {
      if (currentRole !== "admin") return;
      const all = accessReqs();
      if (knownReqIds) all.forEach(r => {
        if (!knownReqIds.has(r.id)) showToast("Nouvelle demande d'autorisation reçue de « " + (r.emetteur || r.societe) + " ».", "info");
      });
      knownReqIds = new Set(all.map(r => r.id));
    }

    function refreshRequestViews() { renderEmitterRequests(); renderAdminRequests(); renderDossierPicker(); updateEmissionsSub(); applyAccessGate(); }

    /* Synchronisation en direct entre onglets (Émetteur ↔ Administrateur) */
    window.addEventListener("storage", e => {
      if (e.key !== REQ_KEY || !currentRole) return;
      refreshRequestViews();
      if (currentRole === "admin") notifyNewRequests(); else if (currentRole === "emetteur") notifyDecisions();
    });

    /* ================================================================
       v2.6 — ÉTAPE 2 : SYNCHRONISATION DES MODULES AVEC LES DOCUMENTS IMPORTÉS
       ----------------------------------------------------------------
       Relie le moteur d'extraction (FACGImport / window.importedFinancialData)
       aux composantes de la plateforme :
         · Nouvel Emprunt      ← emprunt extrait (formulaire + calculs + aperçu du communiqué)
         · Tableau de bord, Portefeuille, Analyse de Marché, Prévisions, Rapports
                               ← lignes d'emprunts extraites (encours, taux, échéances, flux)
         · Gestion des Risques ← états de synthèse / balance / grand livre (DSCR, levier, couverture)
       Modes de source : « auto » (fusion de tous les documents), « single » (un document activé),
       « off » (données de démonstration d'origine). Le cloisonnement Émetteur / Admin est inchangé :
       seul l'Émetteur importe, active ou réinitialise ; l'Administrateur consulte le périmètre résultant.
       ================================================================ */
    const SYNC_KEY = "facg_sync_state_v1__" + SOCIETE_EMETTEUR;
    const SYNC_DEFAULT = { mode: "auto", docId: null };
    function loadSyncState() {
      try { const o = JSON.parse(localStorage.getItem(SYNC_KEY) || "null"); if (o && ["auto", "single", "off"].indexOf(o.mode) > -1) return { mode: o.mode, docId: o.docId || null }; } catch (_) {}
      return Object.assign({}, SYNC_DEFAULT);
    }
    let syncState = loadSyncState();
    const saveSyncState = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(syncState)); } catch (_) {} };
    const SYNC_NOTES = { ignored: 0, skipped: 0 };
    const FORM_DEFAULTS = { intitule:"", emetteur:"", isin:"", ice:"", idType:"isin", secteur:"", montantRaw:"", devise:"MAD", prix:"", titres:"", typeTaux:"fixe", taux:"", maturite:"", jouissance:"", echeance:"", frequence:"Annuelle" };

    /* ---------- Sources effectives ---------- */
    const hasNums = (o, k) => !!o && Object.values(o).filter(v => typeof v === "number").length >= k;
    function usableRecs() {
      const docs = (FACGImport.getData() || {}).documents || {};
      return Object.values(docs).filter(r => r && (r.status === "ok" || r.status === "partiel"))
        .sort((a, b) => (a.importedAt || "") < (b.importedAt || "") ? -1 : 1);
    }
    function activeRecs() {
      const all = usableRecs();
      if (syncState.mode === "off") return [];
      if (syncState.mode === "single") return all.filter(r => r.docId === syncState.docId);
      return all;
    }
    function recParts(r) {
      return {
        emprunt: FACGImport.hasEmpData(r.emprunt),
        lignes: !!(r.emprunts && r.emprunts.some(l => l && l.montant > 0)),
        fin: hasNums(r.financials, 2) || !!r.ratios,
        ident: !!(r.identity && Object.keys(r.identity).length)
      };
    }
    function recModules(r) {
      const p = recParts(r), m = [];
      if (p.emprunt) m.push("Nouvel Emprunt", "Analyse de Rendement", "Générer Documents");
      else if (p.ident) m.push("Nouvel Emprunt", "Générer Documents");
      if (p.lignes) m.push("Tableau de bord", "Portefeuille", "Analyse de Marché", "Prévisions", "Rapports");
      if (p.fin) m.push("Gestion des Risques", "Rapports");
      return Array.from(new Set(m));
    }
    const linesActive = () => activeRecs().some(r => recParts(r).lignes);
    /* Identité de l'émetteur (nom, ICE, secteur) : fusion des documents actifs, le plus récent l'emporte */
    function identityFromRecs() {
      const id = {};
      activeRecs().forEach(r => { if (r.identity) ["emetteur", "ice", "secteur"].forEach(k => { if (r.identity[k]) id[k] = r.identity[k]; }); });
      return id;
    }
    /* Fusion champ par champ des documents (le plus récent l'emporte sur chaque champ) — utilisée par l'import non destructif */
    function mergeEmpruntsOf(recs) {
      const out = {};
      (recs || []).forEach(r => { if (r && FACGImport.hasEmpData(r.emprunt)) Object.keys(r.emprunt).forEach(k => { const v = r.emprunt[k]; if (v != null && v !== "") out[k] = v; }); });
      return out;
    }
    function mergeIdentityOf(recs) {
      const id = {};
      (recs || []).forEach(r => { if (r && r.identity) ["emetteur", "ice", "secteur"].forEach(k => { if (r.identity[k]) id[k] = r.identity[k]; }); });
      return id;
    }
    function effEmprunt() { let e = null; activeRecs().forEach(r => { if (recParts(r).emprunt) e = { emp: r.emprunt, rec: r }; }); return e; }

    /* ---------- Portefeuille : lignes importées (appartiennent toujours à la société de l'émetteur) ---------- */
    function normLine(l, rec) {
      if (!l || !(l.montant > 0)) { SYNC_NOTES.skipped++; return null; }
      if (!l.echeance || typeof l.taux !== "number") { SYNC_NOTES.skipped++; return null; }
      const tEch = Date.parse(l.echeance + "T00:00:00Z");
      if (!isFinite(tEch)) { SYNC_NOTES.skipped++; return null; }
      if (tEch <= VAL_MS) { SYNC_NOTES.ignored++; return null; }
      let j = l.jouissance;
      if (!j) { const d = new Date(tEch); d.setUTCFullYear(d.getUTCFullYear() - Math.max(1, Math.round(l.dur || 5))); j = d.toISOString().slice(0, 10); }
      const y = l.taux / 100, n = (tEch - VAL_MS) / (365.25 * 864e5);
      const dur = y > 0 ? (1 - Math.pow(1 + y, -n)) / y : n;      /* durée modifiée d'une obligation au pair, coupon annuel */
      const isin = l.isin ? String(l.isin).trim() : null;
      return { id: isin || String(l.id || l.nom), nom: String(l.nom || l.id), emetteur: SOCIETE_EMETTEUR, secteur: l.secteur || identityFromRecs().secteur || "Mines & Chimie",
        montant: l.montant, taux: l.taux, jouissance: j, echeance: l.echeance, dur: Math.round(dur * 10) / 10,
        spread: typeof l.spread === "number" ? l.spread : 80, isin: isin, source: rec.name,
        courant: !!(isin && rec.emprunt && rec.emprunt.isin === isin) };
    }
    /* Opération courante (Espace Émetteur) : ligne dérivée en direct du formulaire « Nouvel Emprunt » */
    /* ---------- v3.0 — Session de l'émetteur : opération enregistrée, brouillon éphémère ---------- */
    const SAVED_OP_KEY = "facg_saved_operation_v1";
    const UNSAVED_DOCS_KEY = "facg_unsaved_docs_v1";
    const SESSION_MODEL_KEY = "facg_session_model_v1";
    let emitterSession = null;
    const lsGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
    function savedOpData() { try { const r = lsGet(SAVED_OP_KEY); return r ? JSON.parse(r) : null; } catch (_) { return null; } }
    function unsavedDocIds() { try { const a = JSON.parse(lsGet(UNSAVED_DOCS_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
    function markDocUnsaved(id) { const a = unsavedDocIds(); if (a.indexOf(id) < 0) { a.push(id); lsSet(UNSAVED_DOCS_KEY, JSON.stringify(a)); } }
    function unmarkDoc(id) { lsSet(UNSAVED_DOCS_KEY, JSON.stringify(unsavedDocIds().filter(x => x !== id))); }
    (function migrateSessionModel() {   /* un formulaire déjà sauvegardé avant cette version est considéré comme enregistré */
      if (lsGet(SESSION_MODEL_KEY)) return;
      const raw = lsGet(FORM_STORAGE_KEY); if (raw && !lsGet(SAVED_OP_KEY)) lsSet(SAVED_OP_KEY, raw);
      lsSet(SESSION_MODEL_KEY, "1");
    })();
    function restoreSavedOperation() {
      const sv = savedOpData();
      if (sv) {
        applyFormData(sv);
        formCustom = sv.custom !== false; trSel = sv.tranche || "global";
        lsSet(FORM_STORAGE_KEY, JSON.stringify(sv));
        setBadge($("#formBadge"), '<i class="fa-solid fa-circle-check text-[9px]" aria-hidden="true"></i>Enregistrée', badgeSaved);
      } else {
        applyFormData(Object.assign({}, FORM_DEFAULTS, { signataire: "Direction Financière" }));
        formCustom = false; trSel = "global";
        try { localStorage.removeItem(FORM_STORAGE_KEY); } catch (_) {}
        setBadge($("#formBadge"), '<i class="fa-solid fa-pen text-[9px]" aria-hidden="true"></i>Brouillon', badgeDraft);
      }
      const ai = $("#aiGeneratedBody"); if (ai) { ai.classList.add("hidden"); ai.innerHTML = ""; }
      const sk = $("#previewSkeleton"); if (sk) sk.classList.remove("hidden");
      setBadge($("#prevBadge"), '<i class="fa-solid fa-pen text-[9px]" aria-hidden="true"></i>Brouillon', badgeDraft);
      setGenDot("amber", "Statut : prêt à générer");
      const th = $("#tauxHint"); if (th) { th.classList.add("hidden"); th.textContent = ""; }
      updateNominal(); updatePreview();
      try { renderTranchePanel(); } catch (_) {}
    }
    /* Tout ce qui a été saisi / importé sans « Enregistrer l'opération » est effacé (déconnexion ou nouvelle connexion) */
    function discardUnsavedSession() {
      restoreSavedOperation();
      const ids = unsavedDocIds();
      if (ids.length) {
        lsSet(UNSAVED_DOCS_KEY, "[]");
        ids.forEach(id => {
          try { FACGImport.remove(id); } catch (_) {}
          const tr = document.querySelector('#docsTbody tr[data-doc-id="' + id + '"]'); if (tr) tr.remove();
          try { dbDeleteDoc(id).catch(() => {}); } catch (_) {}
        });
        refreshCount();
      }
    }
    function commitOperation() {
      const raw = lsGet(FORM_STORAGE_KEY); if (raw) lsSet(SAVED_OP_KEY, raw);
      lsSet(UNSAVED_DOCS_KEY, "[]");
      syncOperationToModules(true);   /* Marché, Portefeuille, Rendement, Risques, Prévisions, Rapports */
      updatePreview(); setGenDot("amber", "Statut : prêt à générer");   /* Génération de documents */
    }
    let opSig = "";
    function formOperationLine() {
      if (currentRole !== "emetteur") return null;
      const d = savedOpData();   /* seule l'opération ENREGISTRÉE alimente les modules */
      if (!d || d.custom === false) return null;
      const m = Number(d.montantRaw || 0), t = parseFloat(d.taux), ech = d.echeance;
      if (!(m > 0) || !isFinite(t) || !ech || (d.devise || "MAD") !== "MAD") return null;
      const isin = String(d.isin || "").trim().toUpperCase();
      const a = SYNC_NOTES.ignored, b = SYNC_NOTES.skipped;
      const l = normLine({ id: isin || "OP-COURANT", nom: String(d.intitule || "").trim() || "Opération courante", montant: m / 1e6, taux: t, jouissance: d.jouissance || null, echeance: ech,
        dur: parseFloat(d.maturite) || null, isin: isin || null, secteur: String(d.secteur || "").trim() || null }, { name: "Opération enregistrée", emprunt: { isin: isin } });
      SYNC_NOTES.ignored = a; SYNC_NOTES.skipped = b;
      if (l) l.courant = true;
      return l;
    }
    function rebuildPortfolio() {
      SYNC_NOTES.ignored = 0; SYNC_NOTES.skipped = 0;
      let out = PORTEFEUILLE_DEMO.map(p => Object.assign({}, p));
      const sets = activeRecs().map(r => (r.emprunts || []).map(l => normLine(l, r)).filter(Boolean)).filter(a => a.length);
      const upsert = l => {
        const i = out.findIndex(p => p.emetteur === SOCIETE_EMETTEUR && ((l.isin && p.isin === l.isin) || p.id === l.id));
        if (i >= 0) out[i] = Object.assign({}, out[i], l, { courant: l.courant || out[i].courant }); else out.push(l);
      };
      /* 1) tableaux d'emprunts (≥ 2 lignes) : remplacent les lignes de la société ; 2) lignes isolées : ajout / mise à jour par ISIN */
      if (sets.some(a => a.length >= 2)) out = out.filter(p => p.emetteur !== SOCIETE_EMETTEUR);
      sets.filter(a => a.length >= 2).forEach(a => a.forEach(upsert));
      sets.filter(a => a.length < 2).forEach(a => a.forEach(upsert));
      /* Le formulaire « Nouvel Emprunt » fait foi pour l'opération courante : il remplace la ligne importée équivalente */
      const fl = formOperationLine();
      opSig = fl ? JSON.stringify([fl.id, fl.nom, fl.montant, fl.taux, fl.jouissance, fl.echeance, fl.secteur]) : "";
      const ret = fl && scnMatches(savedOpData()) ? scnRetained() : null;
      if (ret) {
        opSig += JSON.stringify(ret.tranches);
        out = out.filter(p => !(p.emetteur === SOCIETE_EMETTEUR && (p.id === "IMP-01" || (ret.base.isin && p.isin === ret.base.isin))));
        scnLines(ret).forEach(l => out.push(l));
      } else if (fl) {
        out = out.filter(p => !(p.emetteur === SOCIETE_EMETTEUR && p.id === "IMP-01" && p.id !== fl.id));
        const i = out.findIndex(p => p.emetteur === SOCIETE_EMETTEUR && ((fl.isin && p.isin === fl.isin) || p.id === fl.id));
        if (i >= 0) out[i] = Object.assign({}, out[i], fl, { spread: out[i].spread, courant: true }); else out.push(fl);
      }
      PORTEFEUILLE_ALL.length = 0;
      out.forEach(p => PORTEFEUILLE_ALL.push(p));
    }
    const demoDur = () => { const iss = scopeIssuer(), a = PORTEFEUILLE_DEMO.filter(p => !iss || p.emetteur === iss), t = a.reduce((s, p) => s + p.montant, 0); return t ? Math.round(a.reduce((s, p) => s + p.dur * p.montant, 0) / t * 10) / 10 : 0; };
    const volFactor = () => { if (!linesActive()) return 1; const d0 = demoDur(); return d0 > 0 && MOD_DUR > 0 ? MOD_DUR / d0 : 1; };
    const sigmaAnn = () => SIGMA_BASE * volFactor();

    /* ---------- Émission à tranches : panneau de choix + remplissage ---------- */
    function trancheSource() { const e = effEmprunt(); return e && e.emp && e.emp.tranches && e.emp.tranches.length ? e : null; }
    const trMoney = v => v == null ? "—" : nf.format(v);
    const trRange = t => t.tauxMin != null ? (String(t.tauxMin).replace(".", ",") + " % – " + String(t.tauxMax).replace(".", ",") + " %") : "—";
    function setTrancheHints() {
      const h = $("#tauxHint"); if (!h) return;
      const src = trancheSource();
      if (!src || trSel !== "global") { h.classList.add("hidden"); h.textContent = ""; return; }
      h.textContent = "Selon la tranche : " + src.emp.tranches.map(t => t.lettre + " " + trRange(t)).join(" · ") + ".";
      h.classList.remove("hidden");
    }
    function renderTranchePanel() {
      const box = $("#trancheBox"); if (!box) return;
      const ret = currentRole === "emetteur" ? scnLive() : null;
      if (ret) {
        box.classList.remove("hidden"); setTrancheHints();
        $("#trMeta").textContent = "Scénario retenu : " + ret.nom + " · total " + nf.format(ret.montant) + " MAD · taux du formulaire = moyenne pondérée";
        $("#trChips").innerHTML = "";
        $("#trTbody").innerHTML = ret.tranches.map(t => '<tr class="border-b border-slate-100"><td class="py-1.5 pr-3 font-bold text-navy-800">' + t.lettre + '</td><td class="py-1.5 pr-3">' + t.mat + ' ans</td><td class="py-1.5 pr-3 capitalize">' + t.type + '</td><td class="py-1.5 pr-3">' + scnPct(t.taux) + '</td><td class="py-1.5 pr-3 text-right">' + nf.format(t.montant) + '</td><td class="py-1.5 text-right">' + nf.format(Math.round(t.montant / ret.base.nominal)) + "</td></tr>").join("");
        return;
      }
      const src = trancheSource();
      if (!src || currentRole !== "emetteur") { box.classList.add("hidden"); setTrancheHints(); return; }
      const emp = src.emp, trs = emp.tranches;
      box.classList.remove("hidden");
      const meta = [];
      if (emp.montant) meta.push("Plafond global " + nf.format(emp.montant) + " " + (emp.devise || "MAD"));
      if (emp.nominal) meta.push("nominal " + nf.format(emp.nominal));
      if (emp.remboursement) meta.push("remboursement " + emp.remboursement);
      if (emp.refVisa) meta.push("visa AMMC " + emp.refVisa + (emp.visaDate ? " du " + frDate(emp.visaDate) : ""));
      if (emp.souscriptionDebut && emp.souscriptionFin) meta.push("souscription du " + frDate(emp.souscriptionDebut) + " au " + frDate(emp.souscriptionFin));
      $("#trMeta").textContent = meta.join(" · ");
      $("#trChips").innerHTML = ['<button type="button" class="chip-filter' + (trSel === "global" ? " active" : "") + '" data-tr="global">Opération globale</button>']
        .concat(trs.map(t => '<button type="button" class="chip-filter' + (trSel === t.lettre ? " active" : "") + '" data-tr="' + escapeHtml(t.lettre) + '">Tranche ' + escapeHtml(t.lettre) + "</button>")).join("");
      $("#trTbody").innerHTML = trs.map(t => '<tr class="border-b border-slate-100' + (trSel === t.lettre ? " bg-amber-50" : "") + '"><td class="py-1.5 pr-3 font-bold text-navy-800">' + escapeHtml(t.lettre) + '</td><td class="py-1.5 pr-3">' + (t.maturite != null ? t.maturite + " ans" : "—") + '</td><td class="py-1.5 pr-3 capitalize">' + escapeHtml(t.typeTaux || "—") + '</td><td class="py-1.5 pr-3">' + trRange(t) + '</td><td class="py-1.5 pr-3 text-right">' + trMoney(t.plafond) + '</td><td class="py-1.5 text-right">' + trMoney(t.titres) + "</td></tr>").join("");
      setTrancheHints();
    }
    function selectTranche(sel) {
      if (currentRole !== "emetteur" || denyIfLocked()) return;
      const src = trancheSource(); if (!src) return;
      const emp = src.emp, d = {};
      const base = String(emp.intitule || "Émission obligataire").slice(0, 140);
      trSel = sel;
      if (sel === "global") {
        if (emp.montant > 0) d.montantRaw = String(Math.round(emp.montant));
        if (emp.titres > 0) d.titres = String(Math.round(emp.titres));
        d.intitule = base; d.taux = ""; d.maturite = ""; d.echeance = "";
      } else {
        const t = emp.tranches.find(x => x.lettre === sel); if (!t) return;
        d.intitule = (base + " — Tranche " + t.lettre).slice(0, 160);
        if (t.plafond > 0) d.montantRaw = String(Math.round(t.plafond));
        if (t.titres > 0) d.titres = String(Math.round(t.titres));
        if (t.typeTaux) d.typeTaux = t.typeTaux;
        if (t.tauxMid != null) d.taux = String(t.tauxMid);
        if (t.maturite) d.maturite = String(t.maturite);
      }
      formCustom = true;
      applyFormData(d);
      if (jouissance.value && maturite.value) updateEcheance(); else if (sel === "global") echeance.value = "";
      updateNominal(); updatePreview(); saveFormToStorage();
      renderTranchePanel();
      if (sel !== "global") {
        const t = emp.tranches.find(x => x.lettre === sel);
        showToast("Tranche " + sel + " appliquée : taux = milieu de la fourchette (" + trRange(t) + ").", "info");
      }
    }
    document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("#trChips [data-tr]"); if (b) selectTranche(b.dataset.tr); });

    /* ---------- Formulaire « Nouvel Emprunt » ---------- */
    function applyEmpruntToForm(emp, name, idn) {
      if (currentRole !== "emetteur" || emitterLocked()) return 0;
      emp = emp || {};
      idn = idn || identityFromRecs();
      const d = {};
      const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
      /* Fusion non destructive : seuls les champs réellement trouvés dans les documents sont mis à jour ;
         tout le reste (saisies manuelles, anciennes valeurs) est conservé tel quel. */
      if (emp.intitule) d.intitule = String(emp.intitule).slice(0, 160);
      const nom = idn.emetteur || emp.emetteur;
      if (nom) d.emetteur = String(nom).slice(0, 120);
      if (idn.secteur) d.secteur = String(idn.secteur).slice(0, 120);
      if (emp.isin) d.isin = String(emp.isin).toUpperCase().replace(/\s/g, "").slice(0, 12);
      if (idn.ice) { d.ice = idn.ice; d.idType = "ice"; } else if (emp.isin) d.idType = "isin";
      if (emp.montant > 0) d.montantRaw = String(Math.round(emp.montant));
      if (["MAD", "USD", "EUR"].indexOf(emp.devise) > -1) d.devise = emp.devise;
      if (emp.prix > 0 && emp.prix <= 200) d.prix = String(emp.prix);
      if (emp.titres > 0) d.titres = String(Math.round(emp.titres));
      if (emp.typeTaux === "fixe" || emp.typeTaux === "révisable") d.typeTaux = emp.typeTaux;
      if (typeof emp.taux === "number" && emp.taux >= 0 && emp.taux <= 30) d.taux = String(emp.taux);
      if (emp.maturite >= 1 && emp.maturite <= 99) d.maturite = String(Math.round(emp.maturite));
      if (emp.jouissance) d.jouissance = emp.jouissance;
      if (emp.echeance) d.echeance = emp.echeance;
      const f = cap(String(emp.frequence || ""));
      if (["Annuelle", "Semestrielle", "Trimestrielle"].indexOf(f) > -1) d.frequence = f;
      const n = Object.keys(d).length;
      if (!n) return 0;   /* aucune donnée d'emprunt exploitable : les données actuelles sont conservées intégralement */
      formCustom = true;
      applyFormData(d);
      if (!d.echeance && (d.jouissance || d.maturite)) updateEcheance();
      else if (d.echeance && !d.maturite && jouissance.value) { const yrs = Math.round((Date.parse(d.echeance) - Date.parse(jouissance.value)) / (365.25 * 864e5)); if (yrs >= 1 && yrs <= 99) maturite.value = String(yrs); }
      updateNominal(); updatePreview();
      /* l'ancien texte généré par l'IA ne correspond plus aux nouvelles données : retour à l'aperçu de base */
      const ai = $("#aiGeneratedBody"); ai.classList.add("hidden"); ai.innerHTML = ""; $("#previewSkeleton").classList.remove("hidden");
      setBadge($("#prevBadge"), '<i class="fa-solid fa-pen text-[9px]" aria-hidden="true"></i>Brouillon', badgeDraft);
      setGenDot("amber", "Données synchronisées depuis « " + name + " » — régénérez le communiqué");
      setBadge($("#formBadge"), '<i class="fa-solid fa-link text-[9px]" aria-hidden="true"></i>Synchronisé', badgeSaved);
      trSel = "global";
      saveFormToStorage();
      const sb = $("#sbOpName"); if (sb && d.intitule) sb.textContent = d.intitule.length > 42 ? d.intitule.slice(0, 41) + "…" : d.intitule;
      if (emp.tranches && emp.tranches.length) {
        renderTranchePanel();
        showToast("Émission à " + emp.tranches.length + " tranches importée : choisissez une tranche pour remplir taux, maturité et plafond. Prix d'émission, date de jouissance et code ISIN ne figurent pas dans ce document.", "info");
      } else warnMissingFields(true);
      return n;
    }
    function resetFormToDefaults() {
      if (currentRole !== "emetteur" || emitterLocked()) return;
      applyFormData(FORM_DEFAULTS);
      formCustom = false;
      try { localStorage.removeItem(FORM_STORAGE_KEY); } catch (_) {}
      const ai = $("#aiGeneratedBody"); ai.classList.add("hidden"); ai.innerHTML = ""; $("#previewSkeleton").classList.remove("hidden");
      setBadge($("#formBadge"), '<i class="fa-solid fa-pen text-[9px]" aria-hidden="true"></i>Brouillon', badgeDraft);
      setBadge($("#prevBadge"), '<i class="fa-solid fa-pen text-[9px]" aria-hidden="true"></i>Brouillon', badgeDraft);
      setGenDot("amber", "Statut : prêt à générer");
      const sb = $("#sbOpName"); if (sb) sb.textContent = "OCP — Émission N° 028/2024";
    }

    /* ---------- Gestion des risques : covenants & ratios ---------- */
    function calcCov() {
      let fin = null, src = null;
      activeRecs().forEach(r => { if (hasNums(r.financials, 3)) { fin = r.financials; src = r; } });
      if (!fin) return null;
      const num = v => typeof v === "number" && isFinite(v);
      const own = PORTEFEUILLE_ALL.filter(p => p.emetteur === SOCIETE_EMETTEUR);
      const ebitda = num(fin.ebitda) ? fin.ebitda : (num(fin.resultatExploitation) && num(fin.dotations) ? fin.resultatExploitation + fin.dotations : null);
      const est = {};
      let dette = num(fin.dettesFinancement) ? fin.dettesFinancement : (num(fin.empruntsObligataires) ? fin.empruntsObligataires : null);
      if (dette == null && own.length) { dette = own.reduce((s, p) => s + p.montant, 0) * 1e6; est.dette = true; }
      const treso = (num(fin.tresorerieActif) ? fin.tresorerieActif : 0) - (num(fin.tresoreriePassif) ? fin.tresoreriePassif : 0);
      let cf = num(fin.chargesFinancieres) ? Math.abs(fin.chargesFinancieres) : null;
      if (!cf && own.length) { cf = own.reduce((s, p) => s + p.montant * p.taux / 100, 0) * 1e6; est.cf = true; }
      let rb = num(fin.remboursements) ? Math.abs(fin.remboursements) : null;
      if (rb == null) { rb = own.filter(p => Date.parse(p.echeance + "T00:00:00Z") - VAL_MS <= 365 * 864e5).reduce((s, p) => s + p.montant, 0) * 1e6; est.rb = true; }
      const items = [];
      if (ebitda > 0) {
        const service = (cf || 0) + rb;
        if (service > 0) items.push({ k: "dscr", label: "DSCR", v: (num(fin.cfads) ? fin.cfads : ebitda) / service, thr: 1.5, dir: "min", est: !!(est.cf || est.rb) });
        if (dette != null) items.push({ k: "levier", label: "Levier (dette nette / EBITDA)", v: (dette - treso) / ebitda, thr: 3.5, dir: "max", est: !!est.dette });
        if (cf > 0) items.push({ k: "couv", label: "Couverture des intérêts", v: ebitda / cf, thr: 3.0, dir: "min", est: !!est.cf });
      }
      items.forEach(it => {
        const ok = it.dir === "min" ? it.v >= it.thr : it.v <= it.thr, tight = it.dir === "min" ? it.v < it.thr * 1.15 : it.v > it.thr * 0.85;
        it.st = !ok ? "bad" : tight ? "warn" : "ok";
        it.pct = Math.max(2, Math.min(100, it.dir === "min" ? it.v / (it.thr * 2) * 100 : it.v / it.thr * 100));
      });
      return { src: src, fin: fin, ebitda: ebitda, items: items };
    }
    const COV_ST = { ok: ["Respecté", "status-ok", "bg-emerald-500"], warn: ["Vigilance", "status-warn", "bg-amber-500"], bad: ["Brèche", "status-danger", "bg-red-500"] };
    const covFmt = it => nfd(it.v, it.k === "levier" ? 2 : 2) + "x" + (it.est ? " (est.)" : "");
    const covOverall = cov => cov.items.some(i => i.st === "bad") ? "bad" : cov.items.some(i => i.st === "warn") ? "warn" : "ok";
    let cvCache = null;
    function renderCovenants() {
      const list = $("#cvList"), sub = $("#cvSub"), st = $("#cvStatus");
      if (!list) return;
      const g = id => $(id);
      if (!cvCache) cvCache = { list: list.innerHTML, sub: sub.innerHTML, stc: st.className, sth: st.innerHTML, gauge: g("#rkpDscr").innerHTML, dur: g("#rkpDur").textContent, v: g("#rkpVar").textContent, sens: g("#rkpSens").textContent };
      const cov = calcCov();
      if (cov && cov.items.length) {
        const ov = covOverall(cov);
        sub.textContent = "Calculés d'après « " + cov.src.name + " »" + (cov.items.some(i => i.est) ? " · (est.) = estimé à partir du portefeuille" : "");
        st.className = "status " + (ov === "ok" ? "status-ok" : ov === "warn" ? "status-warn" : "status-danger");
        st.innerHTML = '<span class="dot"></span>' + (ov === "ok" ? "Respectés" : ov === "warn" ? "Vigilance" : "Brèche détectée");
        list.innerHTML = cov.items.map(it => '<li><div class="flex items-center justify-between gap-3"><span class="text-slate-600">' + escapeHtml(it.label) + '</span><span class="font-bold text-navy-900 num">' + covFmt(it) +
          ' <span class="text-xs font-semibold text-slate-400 font-sans">/ ' + (it.dir === "min" ? "min " : "max ") + nfd(it.thr, 1) + 'x</span></span></div><div class="mt-1.5 h-1.5 rounded-full bg-slate-200/80 overflow-hidden"><div class="h-full rounded-full ' + COV_ST[it.st][2] + '" style="width:' + it.pct.toFixed(0) + '%"></div></div></li>').join("") +
          '<li class="text-[11px] text-slate-500 flex items-start gap-1.5"><i class="fa-solid fa-circle-info text-slate-400 mt-0.5"></i><span>EBITDA : ' + nfd(cov.ebitda / 1e6, 1) + ' MMAD' + (cov.fin.periode ? ' · exercice ' + escapeHtml(String(cov.fin.periode)) : '') + '</span></li>';
        const d = cov.items.find(i => i.k === "dscr");
        if (d) { g("#rkpDscr").innerHTML = nfd(d.v, 1) + '<span class="text-sm text-slate-500 font-sans">x</span>'; window.__facgGaugeFrac = Math.max(0.03, Math.min(1, d.v / 3)); }
      } else {
        sub.innerHTML = cvCache.sub; st.className = cvCache.stc; st.innerHTML = cvCache.sth; list.innerHTML = cvCache.list;
        g("#rkpDscr").innerHTML = cvCache.gauge; window.__facgGaugeFrac = null;
      }
      const arc = $("#gaugeArc"); if (arc) arc.setAttribute("stroke-dasharray", (100 * (window.__facgGaugeFrac != null ? window.__facgGaugeFrac : 0.70)) + " 100");
      if (linesActive()) {
        g("#rkpDur").textContent = nfd(MOD_DUR, 1) + " ans";
        g("#rkpVar").textContent = nfd(3.2 * volFactor(), 1) + " % NAV";
        g("#rkpSens").textContent = signed(-MOD_DUR, 1, " %");
      } else { g("#rkpDur").textContent = cvCache.dur; g("#rkpVar").textContent = cvCache.v; g("#rkpSens").textContent = cvCache.sens; }
    }
    function covMatrixRow() {
      const cov = calcCov();
      if (!cov || !cov.items.length || scopeIssuer() !== SOCIETE_EMETTEUR) return [];
      const ov = covOverall(cov);
      return [["Covenants financiers", '<i class="fa-solid fa-file-signature text-slate-400 w-4"></i>',
        cov.items.map(i => i.label.split(" (")[0] + " " + covFmt(i)).join(" · ") + " — source : " + cov.src.name, statusChip(COV_ST[ov][1], ov === "ok" ? "Respectés" : ov === "warn" ? "Vigilance" : "Brèche")]];
    }
    function covReportRows() {
      const cov = calcCov();
      if (!cov || !cov.items.length) return [["DSCR", "2,1x", "min 1,5x", "Respecté"], ["Dette nette / EBITDA", "2,4x", "max 3,5x", "Respecté"], ["Couverture des intérêts", "5,8x", "min 3,0x", "Respecté"]];
      return cov.items.map(i => [escapeHtml(i.label), covFmt(i), (i.dir === "min" ? "min " : "max ") + nfd(i.thr, 1) + "x", COV_ST[i.st][0]]);
    }
    const syncRefTail = () => { const a = activeRecs(); return a.length ? " · Sources importées : " + a.map(r => escapeHtml(r.name)).join(", ") : ""; };

    /* ---------- Indicateur de synchronisation (Bibliothèque de Fichiers) ---------- */
    const chipOn = t => '<span class="inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-200/70 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap"><i class="fa-solid fa-check text-[8px]"></i>' + escapeHtml(t) + "</span>";
    const chipOff = t => '<span class="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-500 ring-1 ring-slate-200 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap">' + escapeHtml(t) + "</span>";
    function renderSyncUi() {
      const act = activeRecs(), actIds = new Set(act.map(r => r.docId));
      $$("#docsTbody tr[data-doc-id]").forEach(tr => {
        const rec = FACGImport.get(tr.dataset.docId), sub = tr.querySelector(".doc-sub"); if (!sub) return;
        let box = tr.querySelector(".doc-sync");
        if (!box) { box = document.createElement("div"); box.className = "doc-sync mt-1.5 flex flex-wrap items-center gap-1"; sub.insertAdjacentElement("afterend", box); }
        const btn = tr.querySelector(".doc-sync-btn");
        if (!rec) { box.innerHTML = ""; if (btn) btn.classList.add("hidden"); return; }
        const mods = (rec.status === "ok" || rec.status === "partiel") ? recModules(rec) : [];
        const isActive = actIds.has(rec.docId), isSingle = syncState.mode === "single" && syncState.docId === rec.docId;
        if (!mods.length) box.innerHTML = chipOff("Aucun module lié");
        else if (isActive) box.innerHTML = '<span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">Modules mis à jour</span>' + mods.map(chipOn).join("") + (isSingle ? '<span class="inline-flex items-center gap-1 rounded-full bg-gold-100 text-gold-700 ring-1 ring-gold-300/70 px-2 py-0.5 text-[10px] font-bold"><i class="fa-solid fa-bolt text-[8px]"></i>Source active</span>' : "");
        else box.innerHTML = chipOff(syncState.mode === "off" ? "Données réinitialisées — non appliqué" : "Source inactive — non appliqué") + '<span class="text-[10px] text-slate-400">(' + mods.length + " module" + (mods.length > 1 ? "s" : "") + " liables)</span>";
        if (btn) {
          btn.classList.toggle("hidden", !mods.length);
          btn.classList.toggle("!bg-gold-100", isSingle); btn.classList.toggle("!border-gold-400", isSingle);
          btn.title = isSingle ? "Source active — cliquez sur « Fusion automatique » pour combiner tous les documents" : "Activer ce fichier comme source des modules";
        }
      });
      const bar = $("#syncBar"); if (!bar) return;
      const all = usableRecs(), union = Array.from(new Set(act.flatMap(recModules)));
      let state;
      if (syncState.mode === "off") state = "Données de démonstration d'origine (synchronisation réinitialisée)";
      else if (syncState.mode === "single") { const r = act[0]; state = "Source active : « " + (r ? r.name : "—") + " »"; }
      else state = act.length ? "Fusion automatique — " + act.length + " document" + (act.length > 1 ? "s" : "") + " appliqué" + (act.length > 1 ? "s" : "") : "Aucun document exploitable — données de démonstration";
      const notes = [];
      if (SYNC_NOTES.ignored) notes.push(SYNC_NOTES.ignored + " ligne" + (SYNC_NOTES.ignored > 1 ? "s" : "") + " échue" + (SYNC_NOTES.ignored > 1 ? "s" : "") + " ignorée" + (SYNC_NOTES.ignored > 1 ? "s" : "") + " (échéance antérieure au " + VAL_LABEL + ")");
      if (SYNC_NOTES.skipped) notes.push(SYNC_NOTES.skipped + " ligne" + (SYNC_NOTES.skipped > 1 ? "s" : "") + " incomplète" + (SYNC_NOTES.skipped > 1 ? "s" : "") + " ignorée" + (SYNC_NOTES.skipped > 1 ? "s" : "") + " (taux ou échéance manquant)");
      bar.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-3"><div class="flex items-center gap-3 min-w-0"><span class="icon-chip"><i class="fa-solid fa-arrows-rotate"></i></span><div class="min-w-0"><p class="text-sm font-bold text-navy-900 leading-tight">Synchronisation des modules</p><p class="text-xs text-slate-500 leading-snug">' + escapeHtml(state) + "</p></div></div>" +
        '<div class="emetteur-only flex flex-wrap items-center gap-2">' +
        (syncState.mode !== "auto" && all.length ? '<button type="button" data-sync-act="auto" class="btn-secondary !px-3 !py-1.5 text-xs"><i class="fa-solid fa-code-merge text-blue-600"></i>Fusion automatique</button>' : "") +
        (syncState.mode !== "off" ? '<button type="button" data-sync-act="reset" class="btn-secondary !px-3 !py-1.5 text-xs"><i class="fa-solid fa-rotate-left text-red-500"></i>Réinitialiser les données</button>' : "") + "</div></div>" +
        (union.length ? '<div class="mt-2.5 flex flex-wrap items-center gap-1"><span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">Alimentés</span>' + union.map(chipOn).join("") + "</div>" : "") +
        (notes.length ? '<p class="mt-2 text-[11px] text-amber-700 flex items-start gap-1.5"><i class="fa-solid fa-triangle-exclamation mt-0.5"></i><span>' + escapeHtml(notes.join(" · ")) + "</span></p>" : "");
    }

    /* ---------- Formulaire → modules : propagation automatique ---------- */
    function syncOperationToModules(force) {
      if (currentRole !== "emetteur") return;
      const fl = formOperationLine();
      const sig = fl ? JSON.stringify([fl.id, fl.nom, fl.montant, fl.taux, fl.jouissance, fl.echeance, fl.secteur]) : "";
      if (!force && sig === opSig) return;
      syncRefresh();   /* reconstruit le portefeuille puis actualise Marché, Portefeuille, Rendement, Risques, Prévisions et Rapports */
    }

    /* ---------- Orchestration ---------- */
    function syncRefresh() {
      if (syncState.mode === "single" && !usableRecs().some(r => r.docId === syncState.docId)) { syncState = Object.assign({}, SYNC_DEFAULT); saveSyncState(); }
      if (currentRole) { applyScope(); applyRoleLabels(currentRole); refreshRoleViews(); } else rebuildPortfolio();
      renderSyncUi();
    }
    function modulesToast(r, prefix) {
      const m = recModules(r);
      showToast((prefix || "Synchronisation") + " : " + (m.length ? m.join(", ") + " mis à jour depuis « " + r.name + " »." : "« " + r.name + " » ne contient aucune donnée exploitable par les modules."), m.length ? "success" : "warning");
    }
    function onImported(recs) {
      const ok = recs.filter(r => r.status === "ok" || r.status === "partiel");
      if (!ok.length) return;
      syncState = Object.assign({}, SYNC_DEFAULT); saveSyncState();
      syncRefresh();
      /* Seuls les documents qui viennent d'être importés mettent à jour le formulaire (fusion champ par champ) */
      { const n = applyEmpruntToForm(mergeEmpruntsOf(ok), ok[ok.length - 1].name, mergeIdentityOf(ok));
        if (n) showToast("Formulaire « Nouvel Emprunt » mis à jour (" + n + " champ" + (n > 1 ? "s" : "") + ") — les autres champs sont conservés ; modules synchronisés.", "success");
        else showToast("Aucune donnée d'emprunt reconnue dans ce(s) document(s) : les données actuelles du formulaire sont conservées.", "info"); }
      ok.forEach(r => modulesToast(r));
    }
    function activateSource(docId) {
      if (currentRole !== "emetteur" || denyIfLocked()) return;
      const r = FACGImport.get(docId); if (!r) return;
      syncState = { mode: "single", docId: docId }; saveSyncState();
      syncRefresh();
      applyEmpruntToForm(r.emprunt || {}, r.name);
      modulesToast(r, "Source activée");
    }
    function setAutoMerge() {
      if (currentRole !== "emetteur" || denyIfLocked()) return;
      syncState = Object.assign({}, SYNC_DEFAULT); saveSyncState(); syncRefresh();
      const act = activeRecs(); if (act.length) applyEmpruntToForm(mergeEmpruntsOf(act), (act.slice(-1)[0] || {}).name || "", mergeIdentityOf(act));
      showToast("Fusion automatique rétablie : tous les documents exploitables alimentent les modules.", "info");
    }
    function resetSyncData() {
      if (currentRole !== "emetteur" || denyIfLocked()) return;
      syncState = { mode: "off", docId: null }; saveSyncState();
      resetFormToDefaults();
      syncRefresh();
      showToast("Données réinitialisées : retour aux données de démonstration (vos fichiers restent dans la bibliothèque).", "info");
    }
    $("#syncBar").addEventListener("click", e => {
      const b = e.target.closest("[data-sync-act]"); if (!b) return;
      if (b.dataset.syncAct === "reset") resetSyncData(); else setAutoMerge();
    });
    document.addEventListener("facg:imported-data-changed", () => { syncRefresh(); });
    window.addEventListener("storage", e => {
      if (!e.key) return;
      if (e.key === SYNC_KEY) { syncState = loadSyncState(); syncRefresh(); }
      else if (e.key.indexOf("facg_imported_financial_data_v1__") === 0) { FACGImport.reload(); syncRefresh(); }
    });

    function initModules() {
      renderRoleViews();
      renderGlossaire();
      /* Rafraîchit l'analyse quand la section entre dans le viewport
         (ex. formulaire pré-rempli par l'IA depuis un document) */
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(en => { if (en[0].isIntersecting) renderAnalyse(); }, { threshold: 0.05 }).observe($("#analyse"));
      }
    }

    /* Scrollspy : met en surbrillance le module visible dans la barre latérale */
    (function () {
      if (!("IntersectionObserver" in window)) return;
      const map = new Map();
      navLinks.forEach(a => {
        const id = (a.getAttribute("href") || "").slice(1), s = id && document.getElementById(id);
        if (s) map.set(s, a);
      });
      const io = new IntersectionObserver(entries => {
        entries.forEach(en => {
          if (!en.isIntersecting) return;
          const a = map.get(en.target);
          if (a) { setActive(a); pageTitle.textContent = a.dataset.title || "Tableau de bord"; }
        });
      }, { rootMargin: "-15% 0px -75% 0px" });
      map.forEach((a, s) => io.observe(s));
    })();

    /* ---------- Révélation au scroll (fade-in-up sobre)
       Chaque élément .reveal gagne la classe .is-visible dès qu'il entre dans le
       viewport ; le délai éventuel est piloté par la variable CSS --rv-delay. ---------- */
    const revealIO = ("IntersectionObserver" in window)
      ? new IntersectionObserver(entries => {
          entries.forEach(en => {
            if (en.isIntersecting) { en.target.classList.add("is-visible"); revealIO.unobserve(en.target); }
          });
        }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" })
      : null;
    $$(".reveal").forEach(el => {
      if (revealIO) revealIO.observe(el);
      else el.classList.add("is-visible");
    });

    /* ================================================================
       ÉTAPE 2/2 — SCÉNARIOS D'ÉMISSION : GÉNÉRATION, COMPARAISON,
       SÉLECTION ET PROPAGATION EN CASCADE
       État central : FACG_STATE.scenarios / selectedScenarioId / retained
       (scénario retenu = instantané persistant, source de tous les modules)
       ================================================================ */
    var scnSig = null, scnBusy = false, scnReady = false, scnAiRun = 0;
    const scnState = () => window.FACG_STATE || null;
    function scnRetained() {
      const S = scnState();
      if (!S || !S.selectedScenarioId || !S.retained || currentRole === "admin") return null;
      return S.retained;
    }
    /* Le scénario retenu fait foi tant que les données enregistrées / affichées lui correspondent */
    function scnMatches(d) {
      const r = scnRetained();
      return !!(r && d && String(d.montantRaw || "") === r.form.montantRaw && Number(d.taux) === Number(r.form.taux) && String(d.maturite) === r.form.maturite && d.jouissance === r.form.jouissance);
    }
    const scnLive = () => (scnRetained() && scnMatches(formSnapshot())) ? scnRetained() : null;

    const scnR2 = v => Math.round(v * 100) / 100;
    const scnM = v => nfd(v / 1e6, 1);
    const scnPct = v => nfd(v, 2) + " %";
    const scnToday = () => new Date().toISOString().slice(0, 10);
    const scnNum = v => { const x = parseFloat(String(v == null ? "" : v).replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")); return isFinite(x) ? x : null; };
    function scnStatus(msg, kind) {
      const el = $("#scnStatus"); if (!el) return;
      const cls = { ok: "bg-emerald-50 text-emerald-800 ring-emerald-200", warn: "bg-amber-50 text-amber-800 ring-amber-200", info: "bg-blue-50 text-blue-800 ring-blue-200" };
      el.className = "mb-4 rounded-xl px-4 py-2.5 text-xs font-semibold ring-1 " + (cls[kind] || cls.info);
      el.textContent = msg;
    }

    /* ---------- Courbe de référence : document importé (≥ 3 points) sinon courbe de la plateforme ---------- */
    function scnCurve(extracted) {
      const pts = ((extracted && extracted.courbeBAM) || []).map(p => {
        const m = String(p.maturite || "").match(/(\d+(?:[.,]\d+)?)\s*(semaines|mois|ans?)/i), t = scnNum(p.taux);
        if (!m || t == null || t <= 0 || t > 20) return null;
        const n = scnNum(m[1]);
        return { y: /sem/i.test(m[2]) ? n / 52 : /mois/i.test(m[2]) ? n / 12 : n, t: t };
      }).filter(Boolean).sort((a, b) => a.y - b.y);
      if (pts.length < 3) return { at: courbeAt, source: "courbe MAD de la plateforme" };
      return { source: "courbe extraite du document", at: y => {
        if (y <= pts[0].y) return pts[0].t;
        for (let i = 1; i < pts.length; i++) if (y <= pts[i].y) return pts[i - 1].t + (y - pts[i - 1].y) / ((pts[i].y - pts[i - 1].y) || 1) * (pts[i].t - pts[i - 1].t);
        return pts[pts.length - 1].t;
      } };
    }

    /* ---------- Paramètres d'entrée issus des documents importés ---------- */
    function scnDocTranches(emp, ex) {
      let list = (emp.tranches || []).map(t => ({ lettre: t.lettre, mat: t.maturite, plafond: t.plafond, type: t.typeTaux,
        taux: t.tauxMid != null ? t.tauxMid : null, spread: (t.primeMin != null && t.primeMax != null) ? Math.round((t.primeMin + t.primeMax) / 2) : null, amort: emp.remboursement }));
      if (!list.length) list = ((ex && ex.tranches) || []).map((t, i) => ({ lettre: (String(t.nom || "").match(/([A-F1-6])\s*$/i) || [])[1] || String.fromCharCode(65 + i),
        mat: scnNum(t.maturiteAns), plafond: scnNum(t.montant), type: t.typeTaux, taux: null, spread: scnNum(t.spreadPb), amort: t.amortissement }));
      return list.filter(t => t.mat >= 1 && t.mat <= 50).slice(0, 5).map(t => Object.assign(t, {
        lettre: String(t.lettre || "A").toUpperCase(), mat: Math.round(t.mat), type: /vis/i.test(t.type || "") ? "révisable" : "fixe",
        amort: /amortissable|lin[ée]aire|constant/i.test(t.amort || "") ? "amortissable" : "in fine" }));
    }
    function scnBaseParams() {
      const recs = activeRecs();
      const emp = mergeEmpruntsOf(recs), idn = mergeIdentityOf(recs);
      const ex = (scnState() && scnState().extractedParams) || {};
      const tr = scnDocTranches(emp, ex);
      const sum = tr.reduce((s, t) => s + (t.plafond || 0), 0);
      const montant = emp.montant > 0 ? emp.montant : (ex.montantMax > 0 ? ex.montantMax : (sum > 0 ? sum : null));
      let maturite = emp.maturite >= 1 ? Math.round(emp.maturite) : (tr.length ? Math.max.apply(null, tr.map(t => t.mat)) : null);
      const jou = emp.jouissance || null;
      if (!maturite && emp.echeance) { const y = Math.round((Date.parse(emp.echeance) - Date.parse(jou || scnToday())) / (365.25 * 864e5)); if (y >= 1 && y <= 50) maturite = y; }
      const curve = scnCurve(ex);
      const trS = tr.find(t => t.spread != null);
      let spread, spreadSrc;
      if (trS) { spread = trS.spread; spreadSrc = "prime de risque du document"; }
      else if (typeof emp.taux === "number" && emp.taux > 0 && maturite) { spread = Math.round((emp.taux - curve.at(maturite)) * 100); spreadSrc = "taux du document − courbe"; }
      else { spread = SPREADS.ocp[SPREADS.ocp.length - 1]; spreadSrc = "hypothèse plateforme (spread OCP)"; }
      const nominal = emp.nominal || (emp.montant > 0 && emp.titres > 0 ? Math.round(emp.montant / emp.titres) : 100000);
      const emetteur = idn.emetteur || emp.emetteur || ex.emetteur || SOCIETE_EMETTEUR;
      return {
        montant: montant, maturite: maturite, spread: spread, spreadSrc: spreadSrc, prix: emp.prix > 0 ? emp.prix : 100,
        jouissance: jou, frequence: (function () { const f = String(emp.frequence || ""); const F = f.charAt(0).toUpperCase() + f.slice(1); return FREQ[F] ? F : "Annuelle"; })(),
        taux: typeof emp.taux === "number" ? emp.taux : null, typeTaux: emp.typeTaux || null, tranches: tr, nominal: nominal,
        emetteur: String(emetteur).slice(0, 120), secteur: idn.secteur || "", intitule: String(emp.intitule || "Émission obligataire " + emetteur).slice(0, 140),
        isin: emp.isin || "", refVisa: emp.refVisa || ex.visaAMMC || "", visaDate: emp.visaDate || "", devise: "MAD", docs: recs.map(r => r.name)
      };
    }
    /* Paramètres ajustés à la main dans le panneau (prioritaires jusqu'au prochain import) */
    function scnWithPanel(b) {
      const v = id => { const el = $("#" + id); return el ? String(el.value).trim() : ""; };
      const o = Object.assign({}, b);
      const m = scnNum(v("scnMontant")), t = scnNum(v("scnMaturite")), s = scnNum(v("scnSpread")), p = scnNum(v("scnPrix"));
      if (m > 0 && (!b.montant || Math.abs(m - b.montant / 1e6) > 0.0005)) o.montant = Math.round(m * 1e6);
      if (t >= 1 && t <= 50 && Math.round(t) !== b.maturite) { o.maturite = Math.round(t); o.tranches = []; o.taux = null; }
      if (s != null && s >= 0 && s <= 1000 && s !== b.spread) { o.spread = s; o.spreadSrc = "saisie manuelle"; o.taux = null; o.tranches = o.tranches.map(x => Object.assign({}, x, { spread: s, taux: null })); }
      if (p > 0 && p <= 200) o.prix = p;
      if (v("scnJouissance")) o.jouissance = v("scnJouissance");
      if (v("scnFreq")) o.frequence = v("scnFreq");
      return o;
    }
    function scnFillPanel(b) {
      const set = (id, val) => { const el = $("#" + id); if (el) el.value = val == null ? "" : val; };
      set("scnMontant", b.montant ? scnR2(b.montant / 1e6) : ""); set("scnMaturite", b.maturite); set("scnSpread", b.spread);
      set("scnPrix", b.prix); set("scnJouissance", b.jouissance || scnDefaultDate()); set("scnFreq", b.frequence);
    }
    const scnDefaultDate = () => addMonthsISO(scnToday(), 1);

    /* ---------- Construction d'un scénario ---------- */
    const scnDelta = h => { const v = SCEN[h].vals; return Math.round((v[v.length - 1] - v[0]) * 100); };   /* PB à T4 2027 */
    function scnSchedule(tranches, jouissance) {
      const years = {}, rows = [];
      tranches.forEach(t => {
        let crd = t.montant;
        for (let k = 1; k <= t.mat; k++) {
          const rate = t.type === "révisable" && k > 1 ? t.tauxRev : t.taux;
          const amort = t.amort === "amortissable" ? (k === t.mat ? crd : Math.round(t.montant / t.mat)) : (k === t.mat ? t.montant : 0);
          const coupon = crd * rate / 100, date = addMonthsISO(jouissance, 12 * k), y = +date.slice(0, 4);
          rows.push({ lettre: t.lettre, year: y, date: date, crd: crd, taux: rate, coupon: coupon, principal: amort });
          const o = years[y] || (years[y] = { year: y, coupon: 0, principal: 0 });
          o.coupon += coupon; o.principal += amort; crd -= amort;
        }
      });
      return { rows: rows, years: Object.values(years).sort((a, b) => a.year - b.year) };
    }
    /* Répartition du montant au multiple du nominal ; la dernière tranche absorbe l'arrondi */
    function scnSplit(total, weights, nominal) {
      const sw = weights.reduce((s, x) => s + x, 0); let used = 0;
      return weights.map((w, i) => {
        if (i === weights.length - 1) return total - used;
        const m = Math.round(total * w / sw / nominal) * nominal; used += m; return m;
      });
    }
    function scnBuild(b, def) {
      const curve = scnCurve((scnState() && scnState().extractedParams) || {});
      const h = def.hyp, jou = b.jouissance || scnDefaultDate();
      const amounts = scnSplit(b.montant, def.tranches.map(t => t.w), b.nominal);
      const tranches = def.tranches.map((t, i) => {
        const rev = t.type === "révisable";
        const refMat = rev ? 1 : t.mat;
        const refRate = scnR2(curve.at(refMat) + (def.shiftIssue || 0) / 100);
        let spread = Math.round(t.spread != null ? t.spread : b.spread) + (def.spreadAdd || 0);
        let taux = scnR2(refRate + spread / 100);
        if (t.taux != null) { taux = t.taux; spread = Math.round((taux - refRate) * 100); }
        return { lettre: String.fromCharCode(65 + i), montant: amounts[i], mat: t.mat, type: t.type, amort: t.amort || "in fine",
          ref: rev ? "BDT 52 semaines" : "BDT " + t.mat + " ans", refRate: refRate, spread: spread, taux: taux,
          tauxRev: rev ? Math.max(0, scnR2(taux + scnDelta(h) / 100)) : taux };
      }).filter(t => t.montant > 0);
      const sch = scnSchedule(tranches, jou);
      const total = tranches.reduce((s, t) => s + t.montant, 0);
      const annual = tranches.reduce((s, t) => s + t.montant * t.taux / 100, 0);
      const interest = sch.years.reduce((s, y) => s + y.coupon, 0);
      const discount = total * Math.max(0, 100 - b.prix) / 100;
      const peak = sch.years.reduce((a, y) => y.coupon + y.principal > a.coupon + a.principal ? y : a, sch.years[0]);
      return {
        id: def.id, nom: def.nom, profil: def.profil, origine: def.origine, hyp: h, hypNom: SCEN[h].nom, tranches: tranches, years: sch.years,
        montant: total, maturite: Math.max.apply(null, tranches.map(t => t.mat)), tauxMoyen: annual / total * 100, annual: annual,
        interets: interest, coutGlobal: interest + discount, decote: discount, peakYear: peak.year, peakAmount: peak.coupon + peak.principal,
        partRev: tranches.filter(t => t.type === "révisable").reduce((s, t) => s + t.montant, 0) / total * 100,
        points: (def.points || []).slice(), vigilances: (def.vigilances || []).slice(),
        base: { emetteur: b.emetteur, secteur: b.secteur, intitule: b.intitule, isin: b.isin, refVisa: b.refVisa, visaDate: b.visaDate, prix: b.prix, nominal: b.nominal, frequence: b.frequence, jouissance: jou, jouissanceHyp: !b.jouissance, spreadSrc: b.spreadSrc, courbe: curve.source, docs: b.docs }
      };
    }
    function scnDefinitions(b) {
      const M = b.maturite, dt = b.tranches;
      const docW = dt.length && dt.every(t => t.plafond > 0) ? dt.map(t => t.plafond) : dt.map(() => 1);
      const shape = dt.length >= 2 ? dt.map((t, i) => ({ mat: t.mat, w: docW[i], type: t.type, spread: t.spread, amort: t.amort }))
        : M >= 3 ? [{ mat: Math.max(2, Math.round(M / 2)), w: 40, type: "révisable" }, { mat: M, w: 60, type: "fixe" }]
        : [{ mat: M, w: 40, type: "révisable" }, { mat: M, w: 60, type: "fixe" }];
      const fixed = (dt.length >= 2 ? shape : [{ mat: M, w: 1, amort: dt[0] && dt[0].amort }]).map(t => Object.assign({}, t, { type: "fixe" }));
      const mixed = shape.map(t => Object.assign({}, t));
      if (!mixed.some(t => t.type === "révisable")) mixed.reduce((a, t) => t.mat < a.mat ? t : a, mixed[0]).type = "révisable";
      if (!mixed.some(t => t.type === "fixe")) mixed.reduce((a, t) => t.mat > a.mat ? t : a, mixed[0]).type = "fixe";
      const stair = M >= 3 ? Array.from(new Set([Math.max(1, Math.round(M / 3)), Math.max(2, Math.round(2 * M / 3)), M])) : [M];
      const list = [
        { id: "central", nom: "Central — Taux Fixe Sécurisé", profil: "Prudent", origine: "Calcul local", hyp: "central", tranches: fixed,
          points: ["Coupons connus dès l'émission sur toute la durée"], vigilances: ["Pas de bénéfice en cas de détente des taux"] },
        { id: "mixte", nom: "Optimisé — Mixte Multi-tranches", profil: "Équilibré / opportuniste", origine: "Calcul local", hyp: "baissier", tranches: mixed,
          points: ["La part révisable profite d'une baisse des taux"], vigilances: ["Coupon révisable incertain : la charge remonte si les taux se retournent"] },
        { id: "stress", nom: "Stress — Défensif", profil: "Défensif", origine: "Calcul local", hyp: "haussier", shiftIssue: scnDelta("haussier"), spreadAdd: 25,
          tranches: stair.map(m => ({ mat: m, w: 1, type: "fixe" })),
          points: ["Échéances étalées : refinancement lissé", "Taux figés avant une hausse supplémentaire"], vigilances: ["Spread majoré de 25 pb et courbe choquée à l'émission"] }
      ];
      const prospectus = dt.length || b.taux != null;
      list.push(prospectus
        ? { id: "reference", nom: "Référence — Prospectus importé", profil: "Fidèle au document", origine: "Document importé", hyp: "central",
            tranches: dt.length ? dt.map((t, i) => ({ mat: t.mat, w: docW[i], type: t.type, spread: t.spread, taux: t.taux, amort: t.amort }))
              : [{ mat: M, w: 1, type: /vis/i.test(b.typeTaux || "") ? "révisable" : "fixe", taux: b.taux }],
            points: ["Structure conforme au document importé"],
            vigilances: (docW.reduce((s, x) => s + x, 0) > b.montant * 1.01 && dt.length > 1) ? ["Plafonds non cumulatifs : répartition indicative au prorata"] : ["Conditions à confirmer selon le marché à la date d'émission"] }
        : { id: "reference", nom: "Proposition — Amortissable", profil: "Désendettement progressif", origine: "Calcul local de secours", hyp: "central",
            tranches: [{ mat: M, w: 1, type: "fixe", amort: "amortissable" }],
            points: ["Capital remboursé par fractions : pic final réduit"], vigilances: ["Flux de principal dès la première année"] });
      return list;
    }
    function scnComment(list) {
      const min = k => Math.min.apply(null, list.map(s => s[k]));
      list.forEach(s => {
        if (s.coutGlobal <= min("coutGlobal") + 1) s.points.push("Coût global le plus faible des scénarios");
        if (s.peakAmount <= min("peakAmount") + 1) s.points.push("Pic de remboursement le plus bas");
        if (s.peakAmount / s.montant > 0.8) s.vigilances.push("Concentration du remboursement en " + s.peakYear);
        if (s.id === "stress") s.vigilances.push("Sensibilité : +50 pb de spread = +" + scnM(s.montant * 0.005) + " MMAD/an ; refinancement du pic estimé à " + scnPct(scnRefiRate(s)));
        if (s.partRev > 0) s.vigilances.push("Part révisable " + nfd(s.partRev, 0) + " % : +100 pb = +" + scnM(s.montant * s.partRev / 10000) + " MMAD/an");
      });
      return list;
    }
    const scnRefiRate = s => courbeAt(5) + scnDelta("haussier") / 100 + s.tranches[0].spread / 100;

    /* ===== Adjudication à la française et contraintes OCP / AMMC ===== */
const ADJ_NOM = ["Scénario 0 — Référence Banque d'Affaires", "Coût minimal — Adjudication", "Lissage du remboursement OCP", "Équilibre coût / risque de taux"];
function adjParams(b) {
  const dt = b.tranches.length >= 2 ? b.tranches : [3, 5, 7].map(m => ({ mat: m, type: "fixe" }));
  const plaf = b.montant || 5e9;
  const plats = new Set(dt.map(x => x.spread != null ? Math.round(x.spread) : b.spread)).size === 1;
  const rang = x => plats ? 5 * dt.filter(y => y.mat < x.mat).length : 0;
  return { plafond: plaf, capacite: 2e9, t: dt.slice(0, 6).map(x => {
    const s = Math.round(x.spread != null ? x.spread : b.spread), p = x.plafond || plaf;
    return { mat: x.mat, type: x.type || "fixe", amort: x.amort, plafond: p, demande: Math.min(p, Math.round(plaf * 0.45)), smin: Math.max(0, s - 10 + rang(x)), smax: s + 10 + rang(x), sref: s, taux: x.taux };
  }) };
}
function adjDef(t, amounts, spreads) {
  return { id: "x", nom: "", profil: "", origine: "Adjudication", hyp: "central", tranches: t.map((x, i) => ({ mat: x.mat, type: x.type, amort: x.amort, w: amounts[i], spread: spreads[i] })) };
}
function adjBuild(b, t, amounts, spreads) {
  const total = amounts.reduce((s, x) => s + x, 0);
  return total > 0 ? scnBuild(Object.assign({}, b, { montant: total }), adjDef(t, amounts, spreads)) : null;
}
/* Offres classées par spread croissant ; prorata au niveau marginal ; spread marginal unique par tranche */
function adjAuction(b, p, rule) {
  const nom = b.nominal, t = p.t, al = t.map(() => 0), marg = t.map(x => x.smin), offres = [];
  t.forEach((x, i) => [[x.smin, .3], [Math.round((x.smin + x.smax) / 2), .4], [x.smax, .3]].forEach(o => offres.push({ i: i, s: o[0], q: x.demande * o[1] })));
  const fits = a => {
    const s = adjBuild(b, t, a, t.map(x => x.smax));
    if (!s) return true;
    if (s.years.some(y => y.coupon + y.principal > p.capacite)) return false;
    if (t.some((x, i) => a[i] > Math.min(x.plafond, x.demande))) return false;
    const parMat = {};
    t.forEach((x, i) => { parMat[x.mat] = (parMat[x.mat] || 0) + a[i]; });
    if (Object.values(parMat).some(v => v > p.plafond * rule.maxMat)) return false;
    return t.reduce((n, x, i) => n + (x.type === "révisable" ? a[i] : 0), 0) <= p.plafond * rule.maxRev;
  };
  let reste = Math.floor(p.plafond / nom);
  Array.from(new Set(offres.map(o => o.s))).sort((x, y) => x - y).forEach(s => {
    const niveau = offres.filter(o => o.s === s), dem = niveau.reduce((n, o) => n + o.q, 0);
    if (!(dem > 0) || reste <= 0) return;
    const ratio = Math.min(1, reste * nom / dem);
    niveau.forEach(o => {
      let lo = 0, hi = Math.min(reste, Math.floor(o.q * ratio / nom));
      while (lo < hi) {
        const m = Math.ceil((lo + hi) / 2), a = al.slice(); a[o.i] += m * nom;
        if (fits(a)) lo = m; else hi = m - 1;
      }
      if (lo > 0) { al[o.i] += lo * nom; marg[o.i] = s; reste -= lo; }
    });
  });
  return { al: al, marg: marg };
}
function adjCheck(s, p, t) {
  const parL = {}; s.tranches.forEach(x => { parL[x.lettre] = x.montant; });
  const dem = t.reduce((n, x) => n + x.demande, 0);
  const annees = s.years.filter(y => y.principal > 0).length;
  const c1 = annees >= 2 && s.peakAmount <= p.capacite;
  const c2 = s.montant <= p.plafond && t.every((x, i) => (parL[String.fromCharCode(65 + i)] || 0) <= Math.min(x.plafond, x.demande));
  return { c1: c1, c2: c2, ok: c1 && c2, annees: annees, couvert: s.montant / p.plafond, satisf: dem ? Math.min(1, s.montant / dem) : 0 };
}
function adjScenarios(b) {
  const S = scnState(), p = S.adj, t = p.t, out = [];
  const nMat = new Set(t.map(x => x.mat)).size;
  /* Baseline : structure du document, répartie au prorata des plafonds */
  const w = t.map(x => x.plafond), base = scnSplit(p.plafond, w, b.nominal);
  const rules = [null, { maxMat: .8, maxRev: 1 }, { maxMat: Math.min(.8, 1.1 / nMat), maxRev: 1 }, { maxMat: .35, maxRev: .35 }];
  rules.forEach((rule, k) => {
    let r = rule ? adjAuction(b, p, rule) : { al: base, marg: t.map(x => x.sref) };
    /* Coût minimal : teste plusieurs limites par maturité, garde la meilleure couverture puis le taux le plus bas */
    if (k === 1) {
      const note = c => { const x = adjBuild(b, t, c.al, c.marg); return x ? [-x.montant, x.tauxMoyen] : [0, 99]; };
      [.25, .3, .35, .4, .5, .6].forEach(m => {
        const c = adjAuction(b, p, { maxMat: m, maxRev: 1 }), u = note(c), v = note(r);
        if (u[0] < v[0] || (u[0] === v[0] && u[1] < v[1])) r = c;
      });
    }
    const s = adjBuild(b, t, r.al, r.marg);
    if (!s) return;
    s.id = "adj" + k; s.nom = ADJ_NOM[k];
    s.profil = ["Base de comparaison", "Offres les moins chères", "Échéances réparties", "Part révisable limitée à 35 %"][k];
    s.origine = k ? "Adjudication à la française" : "Document importé";
    s.adj = adjCheck(s, p, t);
    s.points = [["Structure issue des documents"], ["Sert les spreads les plus bas sous contraintes"], ["Réduit la concentration des échéances"], ["Limite l'exposition à la hausse des taux"]][k];
    s.vigilances = [];
    if (s.adj.couvert < .999) s.vigilances.push("Montant non couvert : " + scnM(p.plafond - s.montant) + " MMAD");
    if (s.adj.annees < 2) s.vigilances.push("Principal remboursé sur une seule année");
    if (s.peakAmount > p.capacite) s.vigilances.push("Pic " + s.peakYear + " au-dessus de la capacité");
    if (s.partRev > 0) s.vigilances.push("Part révisable " + nfd(s.partRev, 0) + " %");
    out.push(s);
  });
  return out;
}
function adjPanel() {
  const S = scnState(), box = $("#scnCards"); let el = $("#adjPanel");
  if (!el) { el = document.createElement("div"); el.id = "adjPanel"; el.className = "card p-5 mb-5 overflow-x-auto"; box.parentNode.insertBefore(el, box); }
  const p = S.adj; el.classList.toggle("hidden", !p);
  if (!p) return;
  const inp = (k, v, i) => '<input type="number" min="0" step="any" class="field-input !py-1 w-24" data-k="' + k + '"' + (i != null ? ' data-i="' + i + '"' : '') + ' value="' + v + '" aria-label="' + k + '">';
  el.innerHTML = '<h3 class="font-bold text-navy-900 mb-2">Carnet d\'adjudication à la française</h3>' +
    '<div class="flex flex-wrap gap-4 text-xs mb-3"><label>Plafond AMMC (MMAD) ' + inp("plafond", p.plafond / 1e6) + '</label><label>Capacité annuelle OCP, capital + intérêts (MMAD) ' + inp("capacite", p.capacite / 1e6) + '</label></div>' +
    '<table class="text-xs w-full"><tr class="text-left"><th>Tranche</th><th>Maturité (ans)</th><th>Taux</th><th>Plafond (MMAD)</th><th>Demande (MMAD)</th><th>Spread min (pb)</th><th>Spread max (pb)</th></tr>' +
    p.t.map((x, i) => '<tr><td class="font-bold">' + String.fromCharCode(65 + i) + '</td><td>' + inp("mat", x.mat, i) + '</td><td><select class="field-input !py-1" data-k="type" data-i="' + i + '" aria-label="Type de taux">' +
      ["fixe", "révisable"].map(v => '<option' + (v === x.type ? ' selected' : '') + '>' + v + '</option>').join("") + '</select></td><td>' + inp("plafond", x.plafond / 1e6, i) + '</td><td>' + inp("demande", x.demande / 1e6, i) + '</td><td>' + inp("smin", x.smin, i) + '</td><td>' + inp("smax", x.smax, i) + '</td></tr>').join("") +
    '</table><p class="text-[11px] text-slate-500 my-2">La demande et les fourchettes de spread sont des hypothèses à remplacer par le carnet réel. Chaque demande est ventilée en 30 % au spread min, 40 % au milieu, 30 % au max.</p>' +
    '<button type="button" id="adjRun" class="btn-primary !py-2 text-xs">Relancer l\'adjudication</button> <button type="button" id="adjAdd" class="text-xs underline ml-3">Ajouter une tranche</button> <button type="button" id="adjDel" class="text-xs underline ml-3">Retirer la dernière</button>';
}
function scnRender() {
  const S = scnState(), box = $("#scnCards"); if (!S || !box) return;
  const list = (S.scenarios || []).filter(s => s.adj), base = list.find(s => s.id === "adj0");
  adjPanel();
  $("#scnEmpty").classList.toggle("hidden", list.length > 0);
  $("#scnTableWrap").classList.toggle("hidden", !list.length);
  const flag = (ok, txt) => '<span class="badge-chip ' + (ok ? 'bg-green-50 text-green-800 ring-1 ring-green-300">✓ ' : 'bg-red-50 text-red-800 ring-1 ring-red-300">✕ ') + txt + '</span>';
  const sign = v => (v > 0 ? "+" : "") + nfd(v, 1);
  const dPb = s => base ? (s.tauxMoyen - base.tauxMoyen) * 100 : 0;
  const eco = s => base ? scnM(base.interets - s.interets) : "—";
  const ecart = s => base ? sign(dPb(s)) + " pb (" + sign(dPb(s) / base.tauxMoyen) + " %)" : "—";
  box.innerHTML = list.map(s => '<article class="card p-5 text-xs space-y-2"><h3 class="font-bold text-sm text-navy-900">' + s.nom + '</h3><p class="text-slate-500">' + s.profil + '</p>' +
    '<p class="text-lg font-bold">' + scnPct(s.tauxMoyen) + '</p><p>' + ecart(s) + ' vs référence</p><p>' + flag(s.adj.c1, "C1 capacité OCP") + ' ' + flag(s.adj.c2, "C2 AMMC et demande") + '</p>' +
    '<button type="button" class="btn-primary !py-2 text-xs disabled:opacity-40" data-adj="' + s.id + '"' + (s.adj.ok ? '' : ' disabled') + '>' + (s.adj.ok ? (S.selectedScenarioId === s.id ? "Retenu" : "Retenir ce scénario") : "Validation bloquée") + '</button></article>').join("");
  const row = (lab, f) => '<tr class="border-t align-top"><th class="text-left p-2">' + lab + '</th>' + list.map(s => '<td class="p-2">' + f(s) + '</td>').join("") + '</tr>';
  $("#scnTable").innerHTML = list.length ? row("Scénario", s => "<b>" + s.nom + "</b>") + row("Coût moyen pondéré", s => scnPct(s.tauxMoyen)) + row("Écart vs référence", ecart) +
    row("Intérêts totaux (MMAD)", s => scnM(s.interets)) + row("Économie d'intérêts (MMAD)", eco) +
    row("Tranches", s => s.tranches.map(t => t.lettre + " : " + scnM(t.montant) + " MMAD, " + t.mat + " ans, " + t.type + ", " + scnPct(t.taux) + " (" + t.spread + " pb)").join("<br>")) +
    row("C1 : pic annuel (MMAD)", s => flag(s.adj.c1, scnM(s.peakAmount) + " en " + s.peakYear)) +
    row("Échéancier (MMAD)", s => s.years.map(y => y.year + " : " + scnM(y.coupon + y.principal)).join("<br>")) +
    row("C2 : total alloué (MMAD)", s => flag(s.adj.c2, scnM(s.montant))) +
    row("Couverture / demande servie", s => nfd(s.adj.couvert * 100, 0) + " % / " + nfd(s.adj.satisf * 100, 0) + " %") +
    row("Points forts", s => s.points.join("<br>")) + row("Vigilance", s => s.vigilances.join("<br>") || "—") : "";
}
document.addEventListener("click", e => {
  const c = e.target.closest("[data-adj]"), S = scnState();
  if (c) { scnChoose(c.dataset.adj); scnRender(); return; }
  if (!S || !S.adj || !e.target.closest("#adjRun,#adjAdd,#adjDel") || denyIfLocked()) return;
  const p = S.adj, id = e.target.closest("button").id;
  $$("#adjPanel [data-k]").forEach(el => {
    const k = el.dataset.k, o = el.dataset.i != null ? p.t[+el.dataset.i] : p;
    if (k === "type") { o[k] = el.value; return; }
    let v = Math.max(0, Number(el.value) || 0);
    if (k === "mat") v = Math.min(50, Math.max(1, Math.round(v)));
    if (k === "plafond" || k === "demande" || k === "capacite") v *= 1e6;
    o[k] = v;
  });
  p.t.forEach(x => { if (x.smax < x.smin) x.smax = x.smin; });
  if (id === "adjAdd" && p.t.length < 6) p.t.push(Object.assign({}, p.t[p.t.length - 1], { mat: p.t[p.t.length - 1].mat + 2, taux: null }));
  if (id === "adjDel" && p.t.length > 2) p.t.pop();
  if (!(p.plafond > 0)) p.plafond = 5e9;
  scnClear("Carnet modifié");
  scnGenerate(true);
  scnRender();
});

/* ---------- Génération ---------- */
    function scnGenerate(manual) {
      const S = scnState(); if (!S) return false;
      if (manual && denyIfLocked()) return false;
      const doc = scnBaseParams();
      const b = manual ? scnWithPanel(doc) : doc;
      if (!manual) scnFillPanel(doc);
      if (!doc.docs.length) { scnStatus("Aucun document exploitable : importez un prospectus, un tableau d'emprunts ou des états financiers.", "warn"); return false; }
      if (!(b.montant > 0 && b.maturite >= 1)) {
        S.scenarios = []; window.facgSave();
        scnStatus("Montant ou maturité introuvable dans les documents : renseignez-les ci-dessous puis cliquez sur « Régénérer ».", "warn");
        return false;
      }
      if (!manual || !S.adj) S.adj = adjParams(b);
      S.scenarios = adjScenarios(b);
      window.facgSave();
      scnStatus(S.scenarios.length + " scénarios générés à " + timeHM() + " à partir de : " + b.docs.join(", ") + " · " + S.scenarios[0].base.courbe + " · spread : " + b.spreadSrc + ".", "ok");
      
      return true;
    }
    /* Variante IA (facultative) : l'IA ne propose que la structure, les chiffres sont recalculés localement */
    async function scnAiVariant(b) {
      const cfg = getApiConfig(), run = ++scnAiRun;
      if (!cfg.apiKey || currentRole !== "emetteur" || b.tranches.length || b.taux != null) return;
      scnStatus("Scénarios générés ; demande d'une variante à l'IA en cours…", "info");
      try {
        const out = await callAiApi([{ role: "user", content: 'Propose une structure d\'emprunt obligataire marocain optimisée. Montant ' + scnM(b.montant) + ' MMAD, maturité maximale ' + b.maturite + ' ans. Réponds UNIQUEMENT en JSON : {"tranches":[{"part":50,"maturiteAns":5,"typeTaux":"fixe","spreadPb":80}],"point":"...","vigilance":"..."}' }], 800);
        const x = String(typeof out === "string" ? out : out.text || out.content || "");
        const j = JSON.parse(x.slice(x.indexOf("{"), x.lastIndexOf("}") + 1));
        const tr = (j.tranches || []).map(t => ({ w: scnNum(t.part), mat: Math.round(scnNum(t.maturiteAns)), type: /vis/i.test(t.typeTaux) ? "révisable" : "fixe", spread: scnNum(t.spreadPb) }))
          .filter(t => t.w > 0 && t.mat >= 1 && t.mat <= b.maturite && (t.spread == null || (t.spread >= 0 && t.spread <= 500))).slice(0, 4);
        if (!tr.length) throw new Error("réponse inexploitable");
        if (run !== scnAiRun) return;
        const S = scnState(), i = S.scenarios.findIndex(s => s.id === "reference");
        S.scenarios[i] = scnBuild(b, { id: "reference", nom: "Proposition IA", profil: "Variante optimisée", origine: "API configurée (chiffres recalculés localement)", hyp: "central", tranches: tr,
          points: [String(j.point || "Structure proposée par l'IA").slice(0, 140)], vigilances: [String(j.vigilance || "Proposition à valider").slice(0, 140)] });
        window.facgSave();
        scnStatus("Scénarios générés, proposition IA incluse.", "ok");
      } catch (e) { if (run === scnAiRun) scnStatus("Variante IA indisponible : le calcul local de secours est conservé.", "warn"); }
    }

    /* ---------- Affichage : cartes et tableau comparatif ---------- */
    const scnTrTxt = t => "T" + t.lettre + " · " + scnM(t.montant) + " MMAD · " + t.mat + " ans · " + t.type + (t.amort === "amortissable" ? " amortissable" : "");
    const scnTauxTxt = t => t.ref + " " + scnPct(t.refRate) + " " + (t.spread >= 0 ? "+" : "−") + " " + Math.abs(t.spread) + " pb = " + scnPct(t.taux);
    function scnRenderOld() {
      const S = scnState(), box = $("#scnCards"); if (!S || !box) return;
      const list = S.scenarios || [], sel = scnState().selectedScenarioId, ret = S.retained;
      $("#scnEmpty").classList.toggle("hidden", !!list.length);
      $("#scnTableWrap").classList.toggle("hidden", !list.length);
      const badge = $("#scnBadge");
      badge.classList.toggle("hidden", !(sel && ret));
      if (sel && ret) badge.innerHTML = '<i class="fa-solid fa-star text-[9px]" aria-hidden="true"></i>Scénario retenu : ' + escapeHtml(ret.nom);
      const stale = s => ret && sel === s.id && JSON.stringify([s.tranches, s.base.jouissance]) !== JSON.stringify([ret.tranches, ret.base.jouissance]);
      box.innerHTML = list.map(s => {
        const on = sel === s.id;
        return '<article class="card p-5 flex flex-col' + (on ? " ring-2 ring-gold-500" : "") + '" data-scn-card="' + s.id + '">' +
          '<div class="flex flex-wrap items-center justify-between gap-2"><span class="badge-chip bg-slate-100 text-slate-600 ring-1 ring-slate-200">' + escapeHtml(s.profil) + '</span>' +
          (on ? '<span class="badge-chip bg-amber-50 text-amber-800 ring-1 ring-amber-300"><i class="fa-solid fa-star text-[9px]" aria-hidden="true"></i>Scénario retenu</span>' : "") + "</div>" +
          '<h3 class="mt-2 text-sm font-bold text-navy-900">' + escapeHtml(s.nom) + "</h3>" +
          '<p class="text-[11px] text-slate-500">Taux : ' + s.hypNom + " · " + escapeHtml(s.origine) + "</p>" +
          '<ul class="mt-3 space-y-1.5 text-xs text-slate-600">' + s.tranches.map(t => '<li><b class="text-navy-800">' + escapeHtml(scnTrTxt(t)) + "</b><br>" + escapeHtml(scnTauxTxt(t)) + "</li>").join("") + "</ul>" +
          '<dl class="mt-3 grid grid-cols-2 gap-2 text-xs">' + [["Taux facial moyen", scnPct(s.tauxMoyen)], ["Coupons an 1", scnM(s.annual) + " MMAD"], ["Coût global", scnM(s.coutGlobal) + " MMAD"], ["Pic", s.peakYear + " · " + scnM(s.peakAmount) + " MMAD"]]
            .map(k => '<div class="rounded-lg bg-slate-50 px-2.5 py-2"><dt class="text-[10px] text-slate-500">' + k[0] + '</dt><dd class="font-bold text-navy-900 num">' + k[1] + "</dd></div>").join("") + "</dl>" +
          '<ul class="mt-3 space-y-1 text-[11px]">' + s.points.map(p => '<li class="text-emerald-700"><i class="fa-solid fa-check mr-1" aria-hidden="true"></i>' + escapeHtml(p) + "</li>").join("") +
          s.vigilances.map(p => '<li class="text-amber-700"><i class="fa-solid fa-triangle-exclamation mr-1" aria-hidden="true"></i>' + escapeHtml(p) + "</li>").join("") + "</ul>" +
          (stale(s) ? '<p class="mt-2 text-[11px] font-semibold text-blue-700">Paramètres actualisés depuis votre sélection : cliquez à nouveau pour propager.</p>' : "") +
          '<div class="mt-auto pt-4"><button type="button" class="' + (on && !stale(s) ? "btn-secondary" : "btn-primary") + ' w-full !py-2 text-xs emetteur-only" data-scn="' + s.id + '"><i class="fa-solid fa-circle-check" aria-hidden="true"></i>Choisir ce scénario</button></div></article>';
      }).join("");
      const rows = [
        ["Profil de risque", s => escapeHtml(s.profil)], ["Hypothèse de taux", s => s.hypNom + " (" + signed(scnDelta(s.hyp), 0, " pb") + ")"],
        ["Tranches et maturités", s => s.tranches.map(t => escapeHtml(scnTrTxt(t))).join("<br>")],
        ["Référence + spread = facial estimé", s => s.tranches.map(t => "T" + t.lettre + " : " + escapeHtml(scnTauxTxt(t))).join("<br>")],
        ["Charge annuelle de coupons, an 1 (MMAD)", s => scnM(s.annual)], ["Coût global : coupons + décote (MMAD)", s => scnM(s.coutGlobal)],
        ["Pic de remboursement", s => s.peakYear + " : " + scnM(s.peakAmount) + " MMAD"],
        ["Points forts", s => s.points.map(escapeHtml).join("<br>")], ["Vigilances", s => s.vigilances.map(escapeHtml).join("<br>")]
      ];
      $("#scnTable").innerHTML = list.length ? '<thead><tr class="bg-navy-50/70"><th class="td text-left">Critère</th>' + list.map(s => '<th class="td text-left' + (sel === s.id ? " bg-amber-50" : "") + '">' + (sel === s.id ? "★ " : "") + escapeHtml(s.nom) + "</th>").join("") + "</tr></thead><tbody>" +
        rows.map(r => '<tr class="border-t border-slate-100 align-top"><th class="td text-left font-semibold text-slate-600">' + r[0] + "</th>" + list.map(s => '<td class="td num' + (sel === s.id ? " bg-amber-50/60" : "") + '">' + r[1](s) + "</td>").join("") + "</tr>").join("") + "</tbody>" : "";
    }

    /* ---------- Sélection et propagation ---------- */
    function scnFormData(s) {
      const allRev = s.tranches.every(t => t.type === "révisable");
      const d = { intitule: s.base.intitule, emetteur: s.base.emetteur, montantRaw: String(Math.round(s.montant)), devise: "MAD", prix: String(s.base.prix),
        titres: String(Math.round(s.montant / s.base.nominal)), typeTaux: allRev ? "révisable" : "fixe", taux: String(scnR2(s.tauxMoyen)), maturite: String(s.maturite),
        jouissance: s.base.jouissance, echeance: addMonthsISO(s.base.jouissance, 12 * s.maturite), frequence: s.base.frequence };
      if (s.base.secteur) d.secteur = s.base.secteur;
      if (s.base.isin) d.isin = String(s.base.isin).toUpperCase().slice(0, 12);
      return d;
    }
    function scnFillForm(r) {
      formCustom = true; trSel = "global";
      applyFormData(r.form);
      saveFormToStorage();
      $("#optAmort").checked = true; $("#optAmmc").checked = true;
      const ai = $("#aiGeneratedBody"); ai.classList.add("hidden"); ai.innerHTML = "";
      setBadge($("#prevBadge"), '<i class="fa-solid fa-link text-[9px]" aria-hidden="true"></i>Scénario retenu', badgeSaved);
      setGenDot("emerald", "Communiqué mis à jour avec « " + r.nom + " »");
      setBadge($("#formBadge"), '<i class="fa-solid fa-star text-[9px]" aria-hidden="true"></i>Scénario retenu', badgeSaved);
      const sb = $("#sbOpName"); if (sb) sb.textContent = r.base.intitule.length > 42 ? r.base.intitule.slice(0, 41) + "…" : r.base.intitule;
    }
    function scnChoose(id) {
      const S = scnState(); if (!S || currentRole !== "emetteur" || denyIfLocked()) return;
      const s = (S.scenarios || []).find(x => x.id === id); if (!s) return;
      if (!s.adj || !s.adj.ok) { showToast("Validation bloquée : contrainte non respectée.", "error"); return; }
      const r = JSON.parse(JSON.stringify(s));
      r.form = scnFormData(r); r.at = new Date().toISOString();
      S.selectedScenarioId = id; S.retained = r;
      scnStatus("Propagation de « " + r.nom + " » en cours…", "info");
      scnFillForm(r);
      window.facgSave();
      pvScen = r.hyp;
      $$("#pvSeg .seg").forEach(x => x.classList.toggle("active", x.dataset.scen === pvScen));
      commitOperation();          /* enregistre l'opération : portefeuille, prévisions, rapports, documents */
      renderTranchePanel();
      scnStatus("Scénario « " + r.nom + " » propagé à " + timeHM() + " : Nouvel Emprunt, Prévisions, Rapports et Communiqué de presse sont à jour.", "ok");
      showToast("Scénario retenu : " + r.nom + ".", "success");
    }
    function scnClear(reason) {
      const S = scnState(); if (!S || !S.selectedScenarioId) return;
      S.selectedScenarioId = null; S.retained = null;
      window.facgSave();
      syncRefresh(); updatePreview();
      scnStatus(reason, "warn");
    }

    /* ---------- Blocs ajoutés aux modules ---------- */
    function scnLines(r) {
      return r.tranches.map(t => {
        const sch = scnSchedule([t], r.base.jouissance), y = t.taux / 100, n = t.mat;
        return { id: r.base.jouissance.slice(0, 4) + " · Tranche " + t.lettre, nom: r.base.intitule, emetteur: SOCIETE_EMETTEUR, secteur: r.base.secteur || identityFromRecs().secteur || "Mines & Chimie",
          montant: t.montant / 1e6, taux: t.taux, jouissance: r.base.jouissance, echeance: addMonthsISO(r.base.jouissance, 12 * t.mat),
          dur: Math.round((y > 0 ? (1 - Math.pow(1 + y, -n)) / y : n) * 10) / 10, spread: t.spread, isin: null, source: "Scénario retenu", courant: true,
          sched: sch.years.map(o => ({ year: o.year, date: addMonthsISO(r.base.jouissance, 12 * (o.year - +r.base.jouissance.slice(0, 4))), coupon: o.coupon / 1e6, principal: o.principal / 1e6 })) };
      });
    }
    const scnYearRows = r => r.years.map(y => [y.year, scnM(y.coupon), scnM(y.principal), scnM(y.coupon + y.principal)]);
    function scnRenderPrevisions() {
      const el = $("#pvScnCard"); if (!el) return;
      const r = scnRetained(); el.classList.toggle("hidden", !r); if (!r) return;
      $("#pvScnTitle").textContent = "Scénario retenu — " + r.nom;
      const proj = r.tranches.map(t => ["T" + t.lettre + " (" + t.type + ")", scnPct(t.taux)].concat(["central", "haussier", "baissier"].map(h => scnPct(t.type === "révisable" ? Math.max(0, t.taux + scnDelta(h) / 100) : t.taux))));
      $("#pvScnBody").innerHTML = '<div class="overflow-x-auto"><p class="text-xs font-bold text-navy-800 mb-1">Projection des taux (à partir de l\'année 2)</p>' + rpTable(["Tranche", "Taux initial", "Central", "Haussier", "Baissier"], proj, [1, 2, 3, 4]) +
        '<p class="text-xs font-bold text-navy-800 mt-4 mb-1">Flux annuels de l\'émission (MMAD) — hypothèse ' + r.hypNom.toLowerCase() + "</p>" + rpTable(["Année", "Coupons", "Principal", "Total"], scnYearRows(r), [1, 2, 3]) + "</div>";
    }
    function scnReportBlock(r) {
      return rpH("Scénario retenu : " + escapeHtml(r.nom)) + rpTable(["Tranche", "Montant (MMAD)", "Maturité", "Type", "Référence", "Spread", "Taux facial"],
        r.tranches.map(t => ["T" + t.lettre, scnM(t.montant), t.mat + " ans", t.type, escapeHtml(t.ref) + " " + scnPct(t.refRate), t.spread + " pb", scnPct(t.taux)]), [1, 5, 6]) +
        rpTable(["Hypothèse de taux", "Coupons an 1 (MMAD)", "Coût global (MMAD)", "Pic de remboursement"], [[r.hypNom, scnM(r.annual), scnM(r.coutGlobal), r.peakYear + " : " + scnM(r.peakAmount) + " MMAD"]], [1, 2]);
    }
    function scnDecorate(id, rep) {
      const r = scnRetained(); if (!r || !scnMatches(savedOpData())) return rep;
      /* Échéancier : reconstruit par tranche (l'obligation unique du formulaire serait fausse) */
      if (id === "amortissement") {
        rep = { title: "Échéancier de l'émission", file: "FACG_Echeancier_" + r.base.intitule.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 40) + ".pdf",
          html: rpWrap("Échéancier de l'émission", escapeHtml(r.base.intitule), "") };
      }
      if (!rep) return rep;
      if (id === "ammc" && r.tranches.length > 1) rep.html = rep.html.replace(/ % \((?:fixe|révisable)\)<\/td>/, " % (moyenne pondérée initiale des tranches)</td>");
      let add = scnReportBlock(r);
      if (id === "risques") add += rpH("Risque de taux et de spread du scénario retenu") + rpTable(["Choc", "Surcoût annuel (MMAD)"],
        [["+50 pb de spread à l'émission", scnM(r.montant * 0.005)], ["+100 pb sur la part révisable", scnM(r.montant * r.partRev / 10000)], ["Refinancement du pic (taux estimé)", scnPct(scnRefiRate(r))]], [1]);
      if (id === "marche") add += rpH("Positionnement des tranches face à la courbe") + rpTable(["Tranche", "Courbe même maturité", "Taux facial", "Écart"],
        r.tranches.map(t => ["T" + t.lettre, scnPct(courbeAt(t.mat)), scnPct(t.taux), signed((t.taux - courbeAt(t.mat)) * 100, 0, " pb")]), [1, 2, 3]);
      if (id === "previsions") add += rpH("Flux annuels du scénario retenu (MMAD)") + rpTable(["Année", "Coupons", "Principal", "Total"], scnYearRows(r), [1, 2, 3]);
      if (id === "amortissement") add += rpH("Flux annuels consolidés (MMAD)") + rpTable(["Année", "Coupons", "Principal", "Total"], scnYearRows(r), [1, 2, 3]) + rpH("Échéancier par tranche (MAD)") + rpTable(["Tranche", "Date", "Capital restant dû", "Taux", "Coupon", "Principal", "Flux"],
        scnSchedule(r.tranches, r.base.jouissance).rows.map(x => ["T" + x.lettre, shortDate(x.date), nfd(x.crd, 0), scnPct(x.taux), nfd(x.coupon, 0), nfd(x.principal, 0), nfd(x.coupon + x.principal, 0)]), [2, 3, 4, 5, 6]);
      const mark = '<div style="padding:10px 24px;border-top:1px solid #e2e8f0;';
      const i = rep.html.lastIndexOf(mark);
      rep.html = rep.html.slice(0, i) + '<div style="padding:0 24px 18px;">' + add + "</div>" + rep.html.slice(i);
      return rep;
    }
    /* CSV générique : chaque section et tableau du rapport */
    function scnReportCsv(rep) {
      const doc = new DOMParser().parseFromString(rep.html, "text/html"), rows = [[rep.title], ["Généré le", new Date().toLocaleDateString("fr-FR") + " " + timeHM()]];
      doc.querySelectorAll("h3, table, p").forEach(n => {
        if (n.tagName === "H3") rows.push([], [n.textContent]);
        else if (n.tagName === "P") rows.push([n.textContent]);
        else n.querySelectorAll("tr").forEach(tr => rows.push(Array.from(tr.children).map(c => c.textContent)));
      });
      return rows;
    }
    function scnCommuniqueRef(r) {
      const sig = String(r.base.emetteur).replace(/[^A-Za-zÀ-ÿ0-9 ]/g, "").split(/\s+/).filter(Boolean)[0] || "EM";
      return "CP-" + sig.toUpperCase().slice(0, 8) + "-" + new Date().getFullYear() + "-" + String(r.maturite).padStart(2, "0") + (r.id === "central" ? "C" : r.id === "mixte" ? "M" : r.id === "stress" ? "S" : "R");
    }
    function scnRenderCommunique() {
      const box = $("#cpScenario"), ref = $("#cpRef"); if (!box) return;
      const r = scnLive();
      if (!r) { box.classList.add("hidden"); box.innerHTML = ""; ref.textContent = "RÉF. CP-028/2024"; return; }
      ref.textContent = "RÉF. " + scnCommuniqueRef(r);
      const types = Array.from(new Set(r.tranches.map(t => t.type)));
      setTok("tauxtype", types.length > 1 ? "mixte (fixe et révisable), en moyenne pondérée initiale," : r.tranches.length > 1 ? types[0] + ", en moyenne pondérée," : types[0]);
      const mats = Array.from(new Set(r.tranches.map(t => t.mat))).sort((a, b) => a - b);
      setTok("maturite", mats.length > 1 ? mats.slice(0, -1).join(", ") + " et " + mats[mats.length - 1] : String(mats[0]));
      const th = 'style="border:1px solid #d9e2ec;padding:3px 6px;background:#f0f4f8;text-align:left"', td = 'style="border:1px solid #e2e8f0;padding:3px 6px"';
      const table = (head, rows) => '<table style="width:100%;border-collapse:collapse;font:11px Inter,Arial,sans-serif;margin-top:6px"><tr>' + head.map(h => "<th " + th + ">" + h + "</th>").join("") + "</tr>" + rows.map(x => '<tr style="page-break-inside:avoid">' + x.map(c => "<td " + td + ">" + c + "</td>").join("") + "</tr>").join("") + "</table>";
      const title = t => '<h5 style="font:700 12px Inter,Arial,sans-serif;color:#102a43;text-transform:uppercase;margin-top:16px">' + t + "</h5>";
      let h = title("Caractéristiques des tranches") + table(["Tranche", "Montant (MMAD)", "Maturité", "Taux", "Facial", "Remboursement"],
        r.tranches.map(t => [t.lettre, scnM(t.montant), t.mat + " ans", escapeHtml(t.type + " · " + t.ref + " + " + t.spread + " pb"), scnPct(t.taux), t.amort]));
      if ($("#optAmort").checked) {
        let crd = r.montant;
        h += title("Annexe — Tableau d'amortissement (MMAD)") + table(["Année", "Capital restant dû", "Coupons", "Principal", "Annuité"],
          r.years.map(y => { const row = [y.year, scnM(crd), scnM(y.coupon), scnM(y.principal), scnM(y.coupon + y.principal)]; crd -= y.principal; return row; })) +
          (r.partRev > 0 ? '<p style="font-size:10.5px;margin-top:4px">Coupons révisables au-delà de la première année : estimation selon l\'hypothèse de taux ' + r.hypNom.toLowerCase() + ", non garantie.</p>" : "");
      }
      if ($("#optAmmc").checked) h += title("Mentions légales AMMC") + '<p style="font-size:11px">' + (r.base.refVisa
        ? "Référence de visa AMMC relevée dans le document importé : " + escapeHtml(r.base.refVisa) + (r.base.visaDate ? " du " + frDate(r.base.visaDate) : "") + ". Ce visa ne vaut que pour les conditions du prospectus visé ; toute modification de structure doit être soumise à l'AMMC."
        : "PROJET — ce document n'a pas reçu le visa de l'Autorité Marocaine du Marché des Capitaux (AMMC) et ne constitue pas une offre au public.") +
        " Le visa de l'AMMC n'implique ni approbation de l'opportunité de l'opération ni authentification des informations présentées. Les investisseurs sont invités à consulter la note d'information avant toute souscription.</p>";
      box.innerHTML = h; box.classList.remove("hidden");
      $("#previewSkeleton").classList.add("hidden");
    }

    /* ---------- Orchestration : import → génération → affichage ---------- */
    function scnOnState() {
      if (scnBusy) return;
      scnBusy = true;
      try {
        const S = scnState();
        if (!usableRecs().length) {
          if ((S.scenarios || []).length || S.selectedScenarioId) {
            S.scenarios = []; S.selectedScenarioId = null; S.retained = null; scnSig = null; S.scnSig = null;
            scnFillPanel({ spread: null, prix: null, frequence: "Annuelle" });
            window.facgSave();
            scnStatus("Documents retirés : scénarios réinitialisés.", "warn");
          }
        } else {
          const b = scnBaseParams();
          const sig = JSON.stringify(b);
          if (b.docs.length && sig !== scnSig) {
            const restored = scnSig === null && S.scnSig === sig && (S.scenarios || []).length;
            scnSig = sig; S.scnSig = sig;
            if (restored) { scnFillPanel(b); scnStatus(S.scenarios.length + " scénarios restaurés.", "info"); }
            else {
              scnGenerate(false);
              /* un nouvel import a pré-rempli le formulaire : le scénario retenu reste la référence */
              const r = scnRetained();
              if (r && currentRole === "emetteur" && !emitterLocked()) { setTimeout(() => { const cur = scnRetained(); if (cur) { scnFillForm(cur); commitOperation(); } }, 0); }
            }
          }
        }
      } finally { scnBusy = false; }
      scnRender(); scnRenderPrevisions();
    }
    $("#scnCards").addEventListener("click", e => { const b = e.target.closest("[data-scn]"); if (b) scnChoose(b.dataset.scn); });
    $("#scnRegen").addEventListener("click", () => { if (scnGenerate(true)) showToast("Scénarios régénérés.", "success"); scnRender(); });
    ["optAmmc", "optAmort"].forEach(id => $("#" + id).addEventListener("change", () => updatePreview()));
    document.addEventListener("DOMContentLoaded", () => {
      if (!window.facgSubscribe) return;
      window.facgSubscribe(scnOnState);
      updatePreview();
    });
    window.addEventListener("load", () => setTimeout(scnOnState, 600));

    /* ---------- Initialisation ---------- */
    syncDevise();
    updateNominal();
    updatePreview();
    refreshCount();
  })();
