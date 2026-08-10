import { WP_API_BASE, WP_AUTH_URL, WP_USER, WP_PASS, state } from './config.js';

export function getAuthHeaders({ includeAuth = false, contentType = null } = {}) {
  const headers = {};

  if (contentType) {
    headers['Content-Type'] = contentType;
  }

  if (includeAuth && state.jwtToken) {
    headers['Authorization'] = `Bearer ${state.jwtToken}`;
  }

  return headers;
}

export async function requestJson(url, { method = 'GET', body = null, includeAuth = false, contentType = null } = {}) {
  const headers = getAuthHeaders({ includeAuth, contentType });
  const options = { method, headers };

  if (body !== null) {
    options.body = JSON.stringify(body);
  }

  let res = await fetch(url, options);

  if (includeAuth && res.status === 403 && state.jwtToken) {
    const errText = await res.text().catch(() => '');
    if (errText.includes('jwt_auth_bad_config') || errText.includes('JWT is not configured properly')) {
      const fallbackHeaders = getAuthHeaders({ includeAuth: false, contentType });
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
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: WP_USER, password: WP_PASS })
    });
    const data = await res.json();
    if (data.token) {
      state.jwtToken = data.token;
      console.log('✅ Authentification JWT réussie !');
    } else {
      console.error('❌ Erreur authentification JWT:', data);
    }
  } catch (err) {
    console.error('Erreur lors de la récupération du Token JWT:', err);
  }
}

/**
 * Récupère la liste du personnel
 */
export async function fetchPersonnel() {
  try {
    const res = await requestJson(`${WP_API_BASE}/personnels?per_page=100`);
    if (!res.ok) throw new Error('Erreur chargement personnel');
    state.personnelData = await res.json();
  } catch (err) {
    console.error('Erreur API Personnel:', err);
  }
}

/**
 * Récupère la liste des formations
 */
export async function fetchFormations() {
  try {
    const res = await requestJson(`${WP_API_BASE}/formation?per_page=100`);
    if (!res.ok) throw new Error('Erreur chargement formations');
    state.formationsData = await res.json();
  } catch (err) {
    console.error('Erreur API Formations:', err);
  }
}

/**
 * Récupère tous les visiteurs
 */
export async function fetchAllVisiteurs() {
  const res = await requestJson(`${WP_API_BASE}/visiteurs?per_page=100`, {
    includeAuth: true,
    contentType: 'application/json',
  });
  if (!res.ok) throw new Error('Erreur chargement visiteurs');
  return await res.json();
}

/**
 * Récupère tous les mouvements
 */
export async function fetchAllMouvements() {
  const res = await requestJson(`${WP_API_BASE}/mouvement?per_page=100`, {
    includeAuth: true,
    contentType: 'application/json',
  });
  if (!res.ok) throw new Error('Erreur chargement mouvements');
  return await res.json();
}

/**
 * Crée un nouveau visiteur dans WordPress
 */
export async function createVisiteur(nom, prenom, email, idVisiteur) {
  const fieldsData = {
    'visiteur-nom': nom,
    'visiteur-prenom': prenom,
    'visiteur-e-mail': email,
    'id_visiteur': idVisiteur
  };
  const res = await requestJson(`${WP_API_BASE}/visiteurs`, {
    method: 'POST',
    body: {
      title: `${prenom} ${nom}`,
      status: 'publish',
      acf: fieldsData,
      fields: fieldsData
    },
    includeAuth: true,
    contentType: 'application/json'
  });
  if (!res.ok) throw new Error('Échec de la création du visiteur');
  return await res.json();
}

/**
 * Enregistre un mouvement (Entrée, Sortie, Retour)
 */
export async function createMouvement(title, typeMouvement, visiteurId, motif = null, hoteId = null, formationId = null) {
  const res = await requestJson(`${WP_API_BASE}/mouvement`, {
    method: 'POST',
    body: {
      title: title,
      status: 'publish',
      acf: {
        type_mouvement: typeMouvement,
        visiteur_associe: visiteurId,
        motif: motif,
        hote_visite: hoteId,
        formation_suivie: formationId
      }
    },
    includeAuth: true,
    contentType: 'application/json'
  });
  if (!res.ok) throw new Error('Échec de la création du mouvement');
  return await res.json();
}

/**
 * Recherche un visiteur par son ID Visiteur ou son Email (ACF)
 */
export async function searchVisiteur(query) {
  const cleanQuery = query.trim().toLowerCase();
  try {
    // 1. On récupère les visiteurs récents
    const res = await requestJson(`${WP_API_BASE}/visiteurs?per_page=100`);
    if (!res.ok) throw new Error('Erreur lors de la récupération des visiteurs');
    const visitors = await res.json();

    // 2. On filtre directement dans les champs ACF côté JS
    const match = visitors.filter(v => {
      const idVisiteur = (v.acf?.['id_visiteur'] || '').toLowerCase();
      const email = (v.acf?.['visiteur-e-mail'] || v.acf?.['email'] || '').toLowerCase();
      const nomComplet = (v.title?.rendered || '').toLowerCase();
      return idVisiteur === cleanQuery || email === cleanQuery || nomComplet.includes(cleanQuery);
    });
    return match;
  } catch (err) {
    console.error('Erreur searchVisiteur:', err);
    return [];
  }
}
