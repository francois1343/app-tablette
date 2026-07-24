import { WP_API_BASE } from "./config.js";
import {
  authenticateApp,
  requestJson,
  fetchAllVisiteurs,
  fetchAllMouvements,
  createMouvement,
} from "./api.js";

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
   2. INITIALISATION
   ========================================================================== */
document.addEventListener("DOMContentLoaded", async () => {
  await authenticateApp();
  await loadVisiteursPresents();
});

/* ==========================================================================
   3. HELPERS
   ========================================================================== */
function getNomPersonnel(id, personnelList) {
  const p = personnelList.find((x) => x.id == id);
  if (!p) return "-";
  const acf = p.acf || {};
  const nom = acf["personnel-nom"] || acf.nom || "";
  const prenom = acf["personnel-prenom"] || acf.prenom || "";
  return `${nom} ${prenom}`.trim() || "-";
}

function getIntituleFormation(id, formationsList) {
  const f = formationsList.find((x) => x.id == id);
  return f ? f.title?.rendered || "-" : "-";
}

/* ==========================================================================
   4. CALCUL DES VISITEURS PRÉSENTS
   Un visiteur est "présent" si son DERNIER mouvement est de type
   "entree" ou "retour" (c-à-d pas encore suivi d'une "sortie").
   ========================================================================== */
async function loadVisiteursPresents() {
  const tbody = document.getElementById("visiteurs-body");
  if (!tbody) {
    console.error("❌ Élément '#visiteurs-body' introuvable.");
    return;
  }

  try {
    const [visiteurs, mouvements, personnelRes, formationsRes] =
      await Promise.all([
        fetchAllVisiteurs(),
        fetchAllMouvements(),
        requestJson(`${WP_API_BASE}/personnels?per_page=100`),
        requestJson(`${WP_API_BASE}/formation?per_page=100`),
      ]);

    if (!personnelRes.ok || !formationsRes.ok) {
      throw new Error("Erreur chargement personnel/formations");
    }

    const personnelList = await personnelRes.json();
    const formationsList = await formationsRes.json();

    // Regrouper le dernier mouvement par visiteur (par date la plus récente)
    const dernierMouvementParVisiteur = {};
    mouvements.forEach((m) => {
      const vId = m.acf?.visiteur_associe;
      if (!vId) return;

      const existant = dernierMouvementParVisiteur[vId];
      if (!existant || new Date(m.date) > new Date(existant.date)) {
        dernierMouvementParVisiteur[vId] = m;
      }
    });

    // Ne garder que les visiteurs encore présents
    const presents = visiteurs.filter((v) => {
      const dernier = dernierMouvementParVisiteur[v.id];
      return (
        dernier &&
        (dernier.acf?.type_mouvement === "entree" ||
          dernier.acf?.type_mouvement === "retour")
      );
    });

    if (presents.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="text-center">Aucun visiteur présent actuellement.</td></tr>';
      return;
    }

    tbody.innerHTML = presents
      .map((v) => {
        const acf = v.acf || {};
        const nom = acf["visiteur-nom"] || "";
        const prenom = acf["visiteur-prenom"] || "";
        const email = acf["visiteur-e-mail"] || "";
        const idVisiteur = acf.id_visiteur || "-";

        const dernier = dernierMouvementParVisiteur[v.id];
        const dernierAcf = dernier.acf || {};

        let motifText = "-";
        let localText = "-";

        if (dernierAcf.motif === "visite" && dernierAcf.hote_visite) {
          motifText = `Visite : ${getNomPersonnel(dernierAcf.hote_visite, personnelList)}`;
          const hote = personnelList.find(
            (p) => p.id == dernierAcf.hote_visite,
          );
          localText = hote?.acf?.["personnel-local"] || hote?.acf?.local || "-";
        } else if (
          dernierAcf.motif === "formation" &&
          dernierAcf.formation_suivie
        ) {
          motifText = `Formation : ${getIntituleFormation(dernierAcf.formation_suivie, formationsList)}`;
          const formation = formationsList.find(
            (f) => f.id == dernierAcf.formation_suivie,
          );
          localText =
            formation?.acf?.local_formation || formation?.acf?.local || "-";
        }

        const heureEntree = new Date(dernier.date).toLocaleString("fr-BE", {
          dateStyle: "short",
          timeStyle: "short",
        });

        return `
        <tr data-visiteur-id="${v.id}">
          <td>${idVisiteur}</td>
          <td>${nom}</td>
          <td>${prenom}</td>
          <td>${email}</td>
          <td>${motifText}</td>
          <td>${localText}</td>
          <td>${heureEntree}</td>
          <td>
            <button type="button" class="btn-action" onclick="enregistrerSortie('${v.id}', '${idVisiteur}')">🚪 Sortie</button>
          </td>
        </tr>
      `;
      })
      .join("");
  } catch (err) {
    console.error("❌ Erreur dans loadVisiteursPresents:", err);
    tbody.innerHTML =
      '<tr><td colspan="8" class="text-center text-danger">Erreur de chargement. Regardez la console (F12).</td></tr>';
  }
}

/* ==========================================================================
   5. ENREGISTRER UNE SORTIE DEPUIS CETTE PAGE
   ========================================================================== */
async function enregistrerSortie(visiteurId, idVisiteur) {
  if (!confirm(`Confirmer la sortie du visiteur ${idVisiteur} ?`)) return;

  try {
    await createMouvement(`Sortie - ${idVisiteur}`, "sortie", visiteurId);
    alert("Sortie enregistrée avec succès !");
    await loadVisiteursPresents();
  } catch (err) {
    console.error(err);
    alert("Impossible d'enregistrer la sortie.");
  }
}
window.enregistrerSortie = enregistrerSortie;
