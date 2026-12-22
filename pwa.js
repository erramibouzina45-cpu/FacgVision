/* FACG-Vision — Module PWA & Statut Hors Ligne */
(function initFacgPwa() {
      // 1. Enregistrement du Service Worker pour le fonctionnement 100 % hors ligne
      if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
        window.addEventListener("load", function () {
          navigator.serviceWorker.register("./service-worker.js").catch(function (err) {
            console.warn("[FACG-Vision PWA] Service Worker non enregistré :", err);
          });
        });
      }

      // 2. Indicateur discret de statut Hors Ligne / En Ligne
      const toast = document.getElementById("pwaOfflineToast");
      const dot = document.getElementById("pwaOfflineDot");
      const msg = document.getElementById("pwaOfflineMsg");
      let hideTimer = null;

      function showStatus(isOnline) {
        if (!toast) return;
        clearTimeout(hideTimer);
        if (!isOnline) {
          dot.style.background = "#f59e0b";
          msg.textContent = "Mode hors ligne actif — Plateforme et données locales opérationnelles.";
          toast.style.display = "flex";
        } else {
          dot.style.background = "#10b981";
          msg.textContent = "Connexion Internet rétablie.";
          toast.style.display = "flex";
          hideTimer = setTimeout(function () { toast.style.display = "none"; }, 3500);
        }
      }

      window.addEventListener("offline", function () { showStatus(false); });
      window.addEventListener("online", function () { showStatus(true); });
      if (!navigator.onLine) showStatus(false);

      // 3. Bannière d'installation native (PC / Android)
      let deferredPrompt = null;
      const banner = document.getElementById("pwaInstallBanner");
      const installBtn = document.getElementById("pwaInstallBtn");
      const dismissBtn = document.getElementById("pwaDismissBtn");

      window.addEventListener("beforeinstallprompt", function (e) {
        e.preventDefault();
        deferredPrompt = e;
        if (banner && !sessionStorage.getItem("facg_pwa_dismissed")) {
          banner.style.display = "flex";
        }
      });

      if (installBtn) {
        installBtn.addEventListener("click", async function () {
          if (!deferredPrompt) return;
          deferredPrompt.prompt();
          try { await deferredPrompt.userChoice; } catch (_) {}
          deferredPrompt = null;
          if (banner) banner.style.display = "none";
        });
      }

      if (dismissBtn) {
        dismissBtn.addEventListener("click", function () {
          sessionStorage.setItem("facg_pwa_dismissed", "1");
          if (banner) banner.style.display = "none";
        });
      }

      window.addEventListener("appinstalled", function () {
        if (banner) banner.style.display = "none";
        deferredPrompt = null;
      });
    })();
