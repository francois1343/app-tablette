import { WP_API_BASE, WP_AUTH_URL, WP_USER, WP_PASS, state } from "./config.js";

/**
 * Prépare les en-têtes HTTP (avec nettoyage du Token JWT)
 */
export function getAuthHeaders({
  includeAuth = false,
  contentType = null,
} = {}) {
  const headers = {};

  if (contentType) {
    headers["Content-Type"] = contentType;
  }

  // .trim() supprime les espaces et sauts de ligne parasites
  if (includeAuth && state.jwtToken) {
    headers["Authorization"] = `Bearer ${state.jwtToken.trim()}`;
  }

  return headers;
}

/**
 * Effectue les requêtes HTTP JSON vers l'API WordPress
 */
export async function requestJson(
  url,
  { method = "GET", body = null, includeAuth = false, contentType = null } = {},
) {
  const headers = getAuthHeaders({ includeAuth, contentType });
  const options = { method, headers };

  if (body !== null) {
    options.body = JSON.stringify(body);
  }

  let res = await fetch(url, options);

  // La bascule de secours sans token ne doit s'appliquer QU'EN LECTURE (GET)
  // Sur un POST, retenter sans token déclenche systématiquement une erreur 401
  if (method === "GET" && includeAuth && res.status === 403 && state.jwtToken) {
    const errText = await res.text().catch(() => "");
    if (
      errText.includes("jwt_auth_bad_config") ||
      errText.includes("JWT is not configured properly")
    ) {
      const fallbackHeaders = getAuthHeaders({
        includeAuth: false,
        contentType,
      });
      const fallbackOptions = { ...options, headers: fallbackHeaders };
      res = await fetch(url, fallbackOptions);
    }
  }

  return res;
}

/**
 * Authentification JWT auprès de WordPress
 */
export async function authenticateApp() {
  try {
    const res = await fetch(WP_AUTH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: WP_USER, password: WP_PASS }),
    });
    const data = await res.json();
    if (data.token) {
      // Nettoyage impératif du jeton à la réception
      state.jwtToken = data.token.trim();
      console.log("✅ Authentification JWT réussie !");
    } else {
      console.error("❌ Erreur authentification JWT:", data);
    }
  } catch (err) {
    console.error("Erreur lors de la récupération du Token JWT:", err);
  }
}

/**
 * Récupère la liste du personnel
 */
export async function fetchPersonnel() {
  try {
    const res = await requestJson(`${WP_API_BASE}/personnels?per_page=100`);
    if (!res.ok) throw new Error("Erreur chargement personnel");
    state.personnelData = await res.json();
  } catch (err) {
    console.error("Erreur API Personnel:", err);
  }
}

/**
 * Récupère la liste des formations
 */
export async function fetchFormations() {
  try {
    const res = await requestJson(`${WP_API_BASE}/formation?per_page=100`);
    if (!res.ok) throw new Error("Erreur chargement formations");
    state.formationsData = await res.json();
  } catch (err) {
    console.error("Erreur API Formations:", err);
  }
}

/**
 * Crée un nouveau visiteur dans WordPress
 */
export async function createVisiteur(nom, prenom, email, idVisiteur) {
  const fieldsData = {
    "visiteur-nom": nom,
    "visiteur-prenom": prenom,
    "visiteur-e-mail": email,
    id_visiteur: idVisiteur,
  };

  const res = await requestJson(`${WP_API_BASE}/visiteurs`, {
    method: "POST",
    body: {
      title: `${prenom} ${nom}`.trim(),
      status: "publish",
      acf: fieldsData,
    },
    includeAuth: true,
    contentType: "application/json",
  });

  if (!res.ok) {
    // Affiche la réponse exacte de WP dans la console pour un débogage précis
    const errDetails = await res.json().catch(() => ({}));
    console.error("❌ Détails du refus WordPress (Visiteur) :", errDetails);
    throw new Error(`Échec de la création du visiteur (${res.status})`);
  }

  return await res.json();
}

/**
 * Enregistre un mouvement (Entrée, Sortie, Retour)
 */
export async function createMouvement(
  title,
  typeMouvement,
  visiteurId,
  motif = null,
  hoteId = null,
  formationId = null,
) {
  // Conversion des identifiants en nombres et correction de la clé 'hote_visite'
  const acfPayload = {
    type_mouvement: typeMouvement,
    visiteur_associe: visiteurId ? Number(visiteurId) : null,
    motif: motif || "",
    hote_visite: hoteId ? Number(hoteId) : null, // Clé sans accent
    formation_suivie: formationId ? Number(formationId) : null,
  };

  const res = await requestJson(`${WP_API_BASE}/mouvement`, {
    method: "POST",
    body: {
      title: title,
      status: "publish",
      acf: acfPayload,
    },
    includeAuth: true,
    contentType: "application/json",
  });

  if (!res.ok) {
    // Affiche la réponse exacte de WP dans la console pour un débogage précis
    const errDetails = await res.json().catch(() => ({}));
    console.error("❌ Détails du refus WordPress (Mouvement) :", errDetails);
    throw new Error(`Échec de la création du mouvement (${res.status})`);
  }

  return await res.json();
}

/**
 * Récupère la liste complète des visiteurs (pour visiteurs.html / historique.html)
 */
export async function fetchAllVisiteurs() {
  const res = await requestJson(`${WP_API_BASE}/visiteurs?per_page=100`);
  if (!res.ok) throw new Error("Erreur chargement des visiteurs");
  return await res.json();
}

/**
 * Récupère la liste complète des mouvements (pour visiteurs.html / historique.html)
 */
export async function fetchAllMouvements() {
  const res = await requestJson(`${WP_API_BASE}/mouvement?per_page=100`);
  if (!res.ok) throw new Error("Erreur chargement des mouvements");
  return await res.json();
}

/**
 * Recherche un visiteur par son ID Visiteur ou son Email (ACF)
 */
export async function searchVisiteur(query) {
  const cleanQuery = query.trim().toLowerCase();
  try {
    const res = await requestJson(`${WP_API_BASE}/visiteurs?per_page=100`);
    if (!res.ok)
      throw new Error("Erreur lors de la récupération des visiteurs");
    const visitors = await res.json();

    const match = visitors.filter((v) => {
      const idVisiteur = (v.acf?.["id_visiteur"] || "").toLowerCase();
      const email = (
        v.acf?.["visiteur-e-mail"] ||
        v.acf?.["email"] ||
        ""
      ).toLowerCase();
      const nomComplet = (v.title?.rendered || "").toLowerCase();
      return (
        idVisiteur === cleanQuery ||
        email === cleanQuery ||
        nomComplet.includes(cleanQuery)
      );
    });
    return match;
  } catch (err) {
    console.error("Erreur searchVisiteur:", err);
    return [];
  }
}
