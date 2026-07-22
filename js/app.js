import { state } from './config.js';
import {
  authenticateApp,
  fetchPersonnel,
  fetchFormations,
  createVisiteur,
  createMouvement,
  searchVisiteur
} from './api.js';

/* ==========================================================================
   INITIALISATION
   ========================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
  await authenticateApp();
  await Promise.all([initPersonnelSelect(), initFormationsSelect()]);
});

/* ==========================================================================
   GESTION DES ONGLETS ET DE L'INTERFACE
   ========================================================================== */
export function showTab(tabName) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));

  const activeTab = document.getElementById(`tab-${tabName}`);
  const activeBtn = document.getElementById(`btn-tab-${tabName}`);

  if (activeTab && activeBtn) {
    activeTab.classList.remove('hidden');
    activeBtn.classList.add('active');
  }
}
window.showTab = showTab;

export function toggleMotif() {
  const motifVisite = document.querySelector('input[name="motif"][value="visite"]').checked;
  const divVisite = document.getElementById('choix-visite');
  const divFormation = document.getElementById('choix-formation');

  divVisite.classList.toggle('hidden', !motifVisite);
  divFormation.classList.toggle('hidden', motifVisite);

  document.getElementById('visite-select').required = motifVisite;
  document.getElementById('formation-select').required = !motifVisite;
}
window.toggleMotif = toggleMotif;

/* ==========================================================================
   REMPLISSAGE DES SÉLECTEURS
   ========================================================================== */
async function initPersonnelSelect() {
  await fetchPersonnel();
  const select = document.getElementById('visite-select');
  select.innerHTML = '<option value="">Choisir un membre du personnel</option>';

  state.personnelData.forEach(item => {
    const opt = document.createElement('option');
    opt.value = item.id;
    const nom = item.acf?.nom || item.title?.rendered || 'Membre';
    const prenom = item.acf?.prenom || '';
    const local = item.acf?.local ? ` - Local : ${item.acf.local}` : '';
    opt.textContent = `${nom} ${prenom}${local}`;
    select.appendChild(opt);
  });
}

async function initFormationsSelect() {
  await fetchFormations();
  const select = document.getElementById('formation-select');
  select.innerHTML = '<option value="">Choisir une formation</option>';

  state.formationsData.forEach(item => {
    const opt = document.createElement('option');
    opt.value = item.id;
    const intitule = item.title?.rendered || 'Formation';
    const local = item.acf?.local ? ` - Local : ${item.acf.local}` : '';
    opt.textContent = `${intitule}${local}`;
    select.appendChild(opt);
  });
}

/* ==========================================================================
   GESTION DES FORMULAIRES (ENTRÉE, SORTIE, RETOUR)
   ========================================================================== */
async function handleEntree(event) {
  event.preventDefault();

  const nom = document.getElementById('nom').value.trim();
  const prenom = document.getElementById('prenom').value.trim();
  const email = document.getElementById('email').value.trim();
  const motif = document.querySelector('input[name="motif"]:checked').value;
  const idVisiteur = 'VIS-' + Math.floor(1000 + Math.random() * 9000);

  let targetLabel = '';
  let localText = '-';
  let hoteId = null;
  let formationId = null;

  if (motif === 'visite') {
    const select = document.getElementById('visite-select');
    const selected = state.personnelData.find(p => p.id == select.value);
    hoteId = select.value;
    targetLabel = `Visite : ${select.options[select.selectedIndex].text}`;
    localText = selected?.acf?.local || 'Accueil';
  } else {
    const select = document.getElementById('formation-select');
    const selected = state.formationsData.find(f => f.id == select.value);
    formationId = select.value;
    targetLabel = `Formation : ${select.options[select.selectedIndex].text}`;
    localText = selected?.acf?.local || 'Salle de cours';
  }

  try {
    const newVisitor = await createVisiteur(nom, prenom, email, idVisiteur);
    await createMouvement(`Entrée - ${nom} ${prenom}`, 'entree', newVisitor.id, motif, hoteId, formationId);

    afficherEtiquette(nom, prenom, targetLabel, localText, idVisiteur);
    document.getElementById('form-entree').reset();
    alert(`Entrée enregistrée avec succès ! Votre ID est : ${idVisiteur}`);

  } catch (err) {
    console.error(err);
    alert("Problème lors de l'enregistrement de l'entrée.");
  }
}
window.handleEntree = handleEntree;

async function handleSortie(event) {
  event.preventDefault();
  const idSaisi = document.getElementById('id-sortie').value.trim().toUpperCase();

  try {
    const visitors = await searchVisiteur(idSaisi);
    if (!visitors || visitors.length === 0) {
      alert("Aucun visiteur trouvé avec cet ID.");
      return;
    }

    const visitor = visitors[0];
    await createMouvement(`Sortie - ${visitor.title.rendered}`, 'sortie', visitor.id);

    alert(`Bonne journée ${visitor.title.rendered}, votre sortie est confirmée !`);
    document.getElementById('form-sortie').reset();

  } catch (err) {
    console.error(err);
    alert("Impossible d'enregistrer la sortie.");
  }
}
window.handleSortie = handleSortie;

async function handleRechercheRetour(event) {
  event.preventDefault();
  const query = document.getElementById('retour-id-email').value.trim();

  try {
    const visitors = await searchVisiteur(query);
    if (!visitors || visitors.length === 0) {
      alert("Aucun dossier trouvé.");
      return;
    }

    state.currentVisitorForRetour = visitors[0];

    document.getElementById('retour-nom-prenom').textContent = state.currentVisitorForRetour.title.rendered;
    document.getElementById('retour-email-confirm').textContent = state.currentVisitorForRetour.acf?.['visiteur-e-mail'] || query;

    const selectMotif = document.getElementById('retour-motif-select');
    selectMotif.innerHTML = '<option value="">Choisir la destination...</option>';

    state.personnelData.forEach(p => {
      const opt = document.createElement('option');
      opt.value = `pers_${p.id}`;
      opt.textContent = `Visite: ${p.title?.rendered || p.acf?.nom}`;
      selectMotif.appendChild(opt);
    });

    state.formationsData.forEach(f => {
      const opt = document.createElement('option');
      opt.value = `form_${f.id}`;
      opt.textContent = `Formation: ${f.title?.rendered}`;
      selectMotif.appendChild(opt);
    });

    document.getElementById('retour-confirmation').classList.remove('hidden');

  } catch (err) {
    console.error(err);
  }
}
window.handleRechercheRetour = handleRechercheRetour;

async function handleValiderRetour(event) {
  event.preventDefault();
  if (!state.currentVisitorForRetour) return;

  const choice = document.getElementById('retour-motif-select').value;
  const isPerson = choice.startsWith('pers_');
  const targetId = choice.split('_')[1];

  try {
    await createMouvement(
      `Retour - ${state.currentVisitorForRetour.title.rendered}`,
      'retour',
      state.currentVisitorForRetour.id,
      isPerson ? 'visite' : 'formation',
      isPerson ? targetId : null,
      !isPerson ? targetId : null
    );

    alert("Retour confirmé avec succès !");
    document.getElementById('retour-confirmation').classList.add('hidden');
    document.getElementById('form-retour-recherche').reset();
    state.currentVisitorForRetour = null;

  } catch (err) {
    console.error(err);
  }
}
window.handleValiderRetour = handleValiderRetour;

/* ==========================================================================
   IMPRESSION BADGE
   ========================================================================== */
function afficherEtiquette(nom, prenom, motifText, localText, idVisiteur) {
  document.getElementById('badge-nom').textContent = `${nom} ${prenom}`;
  document.getElementById('badge-motif').textContent = motifText;
  document.getElementById('badge-local').textContent = `Local : ${localText}`;
  document.getElementById('badge-id').textContent = idVisiteur;

  document.getElementById('badge').classList.remove('hidden');

  setTimeout(() => {
    window.print();
  }, 300);
}