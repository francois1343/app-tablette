import { WP_API_BASE, state } from "./config.js";
import { authenticateApp, requestJson } from "./api.js";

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
  console.log("🔄 Initialisation de l'admin...");
  await authenticateApp();
  console.log(
    "🔑 Token JWT disponible :",
    state.jwtToken ? "Oui" : "NON (Attention !)",
  );
  await loadAdminData();
});

async function loadAdminData() {
  try {
    await fetchAndPopulatePersonnel();
    await fetchAndPopulateFormations();
  } catch (err) {
    console.error("❌ Erreur d'initialisation des données Admin:", err);
  }
}

/* ==========================================================================
   3. GESTION DES ONGLETS ADMIN
   ========================================================================== */
export function showAdminTab(tabName) {
  document
    .querySelectorAll(".admin-tab-content")
    .forEach((el) => el.classList.add("hidden"));
  document
    .querySelectorAll(".admin-tab-btn")
    .forEach((btn) => btn.classList.remove("active"));

  const activeTab = document.getElementById(`tab-${tabName}`);
  const activeBtn = document.getElementById(`btn-tab-${tabName}`);

  if (activeTab && activeBtn) {
    activeTab.classList.remove("hidden");
    activeBtn.classList.add("active");
  }
}
window.showAdminTab = showAdminTab;

/* ==========================================================================
   4. CHARGEMENT & AFFICHAGE DU PERSONNEL
   ========================================================================== */
async function fetchAndPopulatePersonnel() {
  const tbody = document.getElementById("personnel-body");
  const selectFormateur = document.getElementById("form-formateur");

  if (!tbody) {
    console.error(
      "❌ Élément HTML '#personnel-body' introuvable dans admin.html !",
    );
    return;
  }

  try {
    const res = await requestJson(`${WP_API_BASE}/personnels?per_page=100`);

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      console.error("❌ Réponse API Personnel non OK:", res.status, errData);
      throw new Error(`Erreur HTTP ${res.status}`);
    }

    state.personnelData = await res.json();
    console.log("📋 Personnel récupéré :", state.personnelData);

    // A. Remplir le select "Formateur" s'il existe
    if (selectFormateur) {
      selectFormateur.innerHTML =
        '<option value="">Sélectionner un formateur</option>';
      state.personnelData.forEach((p) => {
        const acf = p.acf || {};
        const nom =
          acf["personnel-nom"] || acf.nom || p.title?.rendered || "Inconnu";
        const prenom = acf["personnel-prenom"] || acf.prenom || "";
        const fonction = (acf.fonction || "").toLowerCase();

        if (fonction.includes("formateur") || fonction === "") {
          const opt = document.createElement("option");
          opt.value = p.id;
          opt.textContent = `${nom} ${prenom}`.trim();
          selectFormateur.appendChild(opt);
        }
      });
    } else {
      console.warn("⚠️ Élément '#form-formateur' introuvable dans le HTML.");
    }

    // B. Remplir le tableau du personnel
    if (
      !Array.isArray(state.personnelData) ||
      state.personnelData.length === 0
    ) {
      tbody.innerHTML =
        '<tr><td colspan="7" class="text-center">Aucun membre du personnel trouvé.</td></tr>';
      return;
    }

    tbody.innerHTML = state.personnelData
      .map((p) => {
        const acf = p.acf || {};
        const fonctionVal = acf.fonction || "Administration";
        const nomVal =
          acf["personnel-nom"] || acf.nom || p.title?.rendered || "";
        const prenomVal = acf["personnel-prenom"] || acf.prenom || "";
        const emailVal =
          acf["personnel-e-mail"] || acf.email || acf["visiteur-e-mail"] || "";
        const telVal = acf.tel_interne || acf.telephone || acf.tel || "";
        const localVal = acf["personnel-local"] || acf.local || "";

        return `
        <tr data-id="${p.id}">
          <td contenteditable="false" data-field="fonction">${fonctionVal}</td>
          <td contenteditable="false" data-field="personnel-nom">${nomVal}</td>
          <td contenteditable="false" data-field="personnel-prenom">${prenomVal}</td>
          <td contenteditable="false" data-field="personnel-e-mail">${emailVal}</td>
          <td contenteditable="false" data-field="tel_interne">${telVal}</td>
          <td contenteditable="false" data-field="personnel-local">${localVal}</td>
          <td>
            <button type="button" onclick="editRow(this)" class="btn-action">✏️</button>
            <button type="button" onclick="deleteItem('${p.id}', 'personnels')" class="btn-action">🗑️</button>
          </td>
        </tr>
      `;
      })
      .join("");
  } catch (err) {
    console.error("❌ Erreur dans fetchAndPopulatePersonnel:", err);
    tbody.innerHTML =
      '<tr><td colspan="7" class="text-center text-danger">Erreur de chargement du personnel. Regardez la console (F12).</td></tr>';
  }
}

/* ==========================================================================
   5. CHARGEMENT & AFFICHAGE DES FORMATIONS
   ========================================================================== */
async function fetchAndPopulateFormations() {
  const tbody = document.getElementById("formations-body");

  if (!tbody) {
    console.error(
      "❌ Élément HTML '#formations-body' introuvable dans admin.html !",
    );
    return;
  }

  try {
    // Tester d'abord /formation, sinon basculer si besoin
    const res = await requestJson(`${WP_API_BASE}/formation?per_page=100`);

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      console.error("❌ Réponse API Formations non OK:", res.status, errData);
      throw new Error(`Erreur HTTP ${res.status}`);
    }

    state.formationsData = await res.json();
    console.log("📚 Formations récupérées :", state.formationsData);

    if (
      !Array.isArray(state.formationsData) ||
      state.formationsData.length === 0
    ) {
      tbody.innerHTML =
        '<tr><td colspan="5" class="text-center">Aucune formation trouvée.</td></tr>';
      return;
    }

    tbody.innerHTML = state.formationsData
      .map((f) => {
        const acf = f.acf || {};
        const dateVal = acf.date_formation || acf.date || "-";
        const localVal = acf.local_formation || acf.local || "-";

        let formateurNom = "-";
        let rawFormateur = acf.formateur;

        if (Array.isArray(rawFormateur) && rawFormateur.length > 0) {
          rawFormateur = rawFormateur[0];
        }

        if (typeof rawFormateur === "object" && rawFormateur !== null) {
          formateurNom =
            rawFormateur.post_title ||
            `${rawFormateur.acf?.["personnel-nom"] || rawFormateur.acf?.nom || ""} ${rawFormateur.acf?.["personnel-prenom"] || rawFormateur.acf?.prenom || ""}`.trim() ||
            "-";
        } else if (rawFormateur && state.personnelData) {
          const formateurObj = state.personnelData.find(
            (p) => p.id == rawFormateur,
          );
          if (formateurObj) {
            const nom =
              formateurObj.acf?.["personnel-nom"] ||
              formateurObj.acf?.nom ||
              formateurObj.title?.rendered ||
              "";
            const prenom =
              formateurObj.acf?.["personnel-prenom"] ||
              formateurObj.acf?.prenom ||
              "";
            formateurNom = `${nom} ${prenom}`.trim();
          }
        }

        return `
        <tr data-id="${f.id}">
          <td contenteditable="false" data-field="intitule">${f.title?.rendered || ""}</td>
          <td contenteditable="false" data-field="date_formation">${dateVal}</td>
          <td contenteditable="false" data-field="local_formation">${localVal}</td>
          <td>${formateurNom}</td>
          <td>
            <button type="button" onclick="editRow(this)" class="btn-action">✏️</button>
            <button type="button" onclick="deleteItem('${f.id}', 'formation')" class="btn-action">🗑️</button>
          </td>
        </tr>
      `;
      })
      .join("");
  } catch (err) {
    console.error("❌ Erreur dans fetchAndPopulateFormations:", err);
    tbody.innerHTML =
      '<tr><td colspan="5" class="text-center text-danger">Erreur de chargement des formations. Regardez la console (F12).</td></tr>';
  }
}

/* ==========================================================================
   6. AJOUT D'UNE FORMATION (POST)
   ========================================================================== */
export async function handleAddFormation(event) {
  event.preventDefault();

  const intitule = document.getElementById("form-intitule").value.trim();
  const date = document.getElementById("form-date").value;
  const local = document.getElementById("form-local").value.trim();
  const formateurId = document.getElementById("form-formateur").value;

  try {
    const res = await requestJson(`${WP_API_BASE}/formation`, {
      method: "POST",
      body: {
        title: intitule,
        status: "publish",
        acf: {
          date_formation: date,
          formateur: formateurId ? [parseInt(formateurId)] : [],
          local_formation: local,
        },
      },
      includeAuth: true,
      contentType: "application/json",
    });

    if (!res.ok) throw new Error("Erreur lors de la création de la formation");

    alert("Formation ajoutée avec succès !");
    document.getElementById("form-add-formation").reset();
    await loadAdminData();
  } catch (err) {
    console.error(err);
    alert("Impossible d'ajouter la formation.");
  }
}
window.handleAddFormation = handleAddFormation;

/* ==========================================================================
   7. AJOUT D'UN MEMBRE DU PERSONNEL (POST)
   ========================================================================== */
export async function handleAddPersonnel(event) {
  event.preventDefault();

  const fonction = document.getElementById("pers-fonction").value;
  const nom = document.getElementById("pers-nom").value.trim();
  const prenom = document.getElementById("pers-prenom").value.trim();
  const email = document.getElementById("pers-email").value.trim();
  const tel = document.getElementById("pers-tel").value.trim();
  const local = document.getElementById("pers-local").value.trim();

  try {
    const res = await requestJson(`${WP_API_BASE}/personnels`, {
      method: "POST",
      body: {
        title: `${nom} ${prenom}`.trim(),
        status: "publish",
        acf: {
          fonction: fonction,
          "personnel-nom": nom,
          "personnel-prenom": prenom,
          "personnel-e-mail": email,
          tel_interne: tel,
          "personnel-local": local,
        },
      },
      includeAuth: true,
      contentType: "application/json",
    });

    if (!res.ok) throw new Error("Erreur création personnel");

    alert("Membre du personnel ajouté avec succès !");
    document.getElementById("form-add-personnel").reset();
    await loadAdminData();
  } catch (err) {
    console.error(err);
    alert("Impossible d'ajouter le membre du personnel.");
  }
}
window.handleAddPersonnel = handleAddPersonnel;

/* ==========================================================================
   8. ÉDITION & SUPPRESSION (LIGNES TABLEAU)
   ========================================================================== */
export function editRow(btn) {
  const row = btn.closest("tr");
  const editableCells = row.querySelectorAll("td[contenteditable]");
  const isEditing = row.classList.toggle("editing");

  editableCells.forEach((td) => {
    td.contentEditable = isEditing ? "true" : "false";
  });

  btn.textContent = isEditing ? "💾" : "✏️";

  if (!isEditing) {
    const id = row.dataset.id;
    const isPersonnel = row.closest("tbody").id === "personnel-body";
    const endpoint = isPersonnel ? "personnels" : "formation";

    const updatedData = {};
    editableCells.forEach((td) => {
      const field = td.dataset.field;
      if (field) updatedData[field] = td.textContent.trim();
    });

    updateItem(id, endpoint, updatedData);
  }
}
window.editRow = editRow;

async function updateItem(id, endpoint, data) {
  try {
    const bodyObj = { acf: data };
    const nom = data["personnel-nom"] || data.nom || "";
    const prenom = data["personnel-prenom"] || data.prenom || "";

    if (nom || data.intitule) {
      bodyObj.title = data.intitule || `${nom} ${prenom}`.trim();
    }

    const res = await requestJson(`${WP_API_BASE}/${endpoint}/${id}`, {
      method: "POST",
      body: bodyObj,
      includeAuth: true,
      contentType: "application/json",
    });

    if (!res.ok) throw new Error("Échec mise à jour");
    console.log("Mise à jour réussie !");
  } catch (err) {
    console.error(err);
    alert("Erreur lors de la mise à jour.");
  }
}

export async function deleteItem(id, endpoint) {
  if (!confirm("Voulez-vous vraiment supprimer cet élément ?")) return;

  try {
    const res = await requestJson(
      `${WP_API_BASE}/${endpoint}/${id}?force=true`,
      {
        method: "DELETE",
        includeAuth: true,
      },
    );

    if (!res.ok) throw new Error("Erreur lors de la suppression");

    alert("Élément supprimé !");
    await loadAdminData();
  } catch (err) {
    console.error(err);
    alert("Impossible de supprimer cet élément.");
  }
}
window.deleteItem = deleteItem;
