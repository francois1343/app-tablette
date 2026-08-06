import { WP_API_BASE } from "./config.js";
import { authenticateApp, requestJson, fetchAllMouvements } from "./api.js";

/* ==========================================================================
   1. SÉCURITÉ & DÉCONNEXION
   ========================================================================== */
if (sessionStorage.getItem("admin_logged_in") !== "true") {
  alert("Accès refusé ! Veuillez vous connecter.");
  window.location.href = "login.html";
}

export function logoutAdmin() {
  sessionStorage.removeItem("admin_logged_in");
  sessionStorage.removeItem("admin_user_name");
  window.location.href = "login.html";
}
window.logoutAdmin = logoutAdmin;

/* ==========================================================================
   2. CACHE LOCAL (pour filtrage instantané côté client)
   ========================================================================== */
let mouvementsCache = [];
let visiteursCache = [];
let personnelCache = [];
let formationsCache = [];

const TYPE_LABELS = {
  entree: { label: "Entrée", cls: "text-success" },
  sortie: { label: "Sortie", cls: "text-danger" },
  retour: { label: "Retour", cls: "text-success" },
};

/* ==========================================================================
   3. INITIALISATION
   ========================================================================== */
document.addEventListener("DOMContentLoaded", async () => {
  await authenticateApp();
  await loadHistorique();

  const filtreInput = document.getElementById("historique-filtre");
  if (filtreInput) {
    filtreInput.addEventListener("input", () =>
      renderHistorique(filtreInput.value),
    );
  }
});

async function loadHistorique() {
  const tbody = document.getElementById("historique-body");
  if (!tbody) {
    console.error("❌ Élément '#historique-body' introuvable.");
    return;
  }

  try {
    const [mouvements, visiteursRes, personnelRes, formationsRes] =
      await Promise.all([
        fetchAllMouvements(),
        requestJson(`${WP_API_BASE}/visiteurs?per_page=100`),
        requestJson(`${WP_API_BASE}/personnels?per_page=100`),
        requestJson(`${WP_API_BASE}/formation?per_page=100`),
      ]);

    if (!visiteursRes.ok || !personnelRes.ok || !formationsRes.ok) {
      throw new Error("Erreur chargement des données annexes");
    }

    visiteursCache = await visiteursRes.json();
    personnelCache = await personnelRes.json();
    formationsCache = await formationsRes.json();

    // Du plus récent au plus ancien
    mouvementsCache = mouvements.sort(
      (a, b) => new Date(b.date) - new Date(a.date),
    );

    renderHistorique("");
  } catch (err) {
    console.error("❌ Erreur dans loadHistorique:", err);
    tbody.innerHTML =
      '<tr><td colspan="4" class="text-center text-danger">Erreur de chargement. Regardez la console (F12).</td></tr>';
  }
}

/* ==========================================================================
   4. HELPERS D'AFFICHAGE
   ========================================================================== */
function getVisiteurNomComplet(id) {
  const v = visiteursCache.find((x) => x.id == id);
  if (!v) return "Visiteur inconnu";
  const acf = v.acf || {};
  const nom = acf["visiteur-nom"] || "";
  const prenom = acf["visiteur-prenom"] || "";
  return `${nom} ${prenom}`.trim() || v.title?.rendered || "-";
}

function getDetailsMouvement(m) {
  const acf = m.acf || {};

  if (acf.motif === "visite" && acf.hote_visite) {
    const p = personnelCache.find((x) => x.id == acf.hote_visite);
    const nom = p?.acf?.["personnel-nom"] || "";
    const prenom = p?.acf?.["personnel-prenom"] || "";
    return `Visite : ${nom} ${prenom}`.trim();
  }

  if (acf.motif === "formation" && acf.formation_suivie) {
    const f = formationsCache.find((x) => x.id == acf.formation_suivie);
    return `Formation : ${f?.title?.rendered || "-"}`;
  }

  return "-";
}

/* ==========================================================================
   5. RENDU DU TABLEAU (avec filtrage optionnel par nom)
   ========================================================================== */
function renderHistorique(filtre) {
  const tbody = document.getElementById("historique-body");
  const filtreLower = filtre.trim().toLowerCase();

  const filtered = mouvementsCache.filter((m) => {
    if (!filtreLower) return true;
    const nomComplet = getVisiteurNomComplet(
      m.acf?.visiteur_associe,
    ).toLowerCase();
    return nomComplet.includes(filtreLower);
  });

  if (filtered.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="4" class="text-center">Aucun mouvement trouvé.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((m) => {
      const acf = m.acf || {};
      const typeInfo = TYPE_LABELS[acf.type_mouvement] || {
        label: acf.type_mouvement || "-",
        cls: "",
      };
      const dateFormatee = new Date(m.date).toLocaleString("fr-BE", {
        dateStyle: "short",
        timeStyle: "short",
      });
      const nomVisiteur = getVisiteurNomComplet(acf.visiteur_associe);
      const details = getDetailsMouvement(m);

      return `
        <tr>
          <td>${dateFormatee}</td>
          <td class="${typeInfo.cls}"><strong>${typeInfo.label}</strong></td>
          <td>${nomVisiteur}</td>
          <td>${details}</td>
        </tr>
      `;
    })
    .join("");
}
