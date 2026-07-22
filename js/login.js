import { WP_API_BASE, state } from './config.js';
import { authenticateApp } from './api.js';

document.addEventListener('DOMContentLoaded', async () => {
  // 1. Initialiser le token API si nécessaire pour le reste de l'app
  await authenticateApp();

  // 2. Si déjà connecté, rediriger automatiquement vers l'admin
  if (sessionStorage.getItem('admin_logged_in') === 'true') {
    window.location.href = 'admin.html';
  }
});

async function handleLogin(event) {
  if (event) event.preventDefault();

  // ⚠️ LOGIN DÉSACTIVÉ / BYPASS ⚠️
  // On récupère le nom saisi ou on met un nom par défaut
  const userInput = document.getElementById('username')?.value.trim() || 'Admin Dev';

  // On simule une connexion réussie
  sessionStorage.setItem('admin_logged_in', 'true');
  sessionStorage.setItem('admin_user_name', userInput);

  // Redirection immédiate vers le panneau d'administration
  window.location.href = 'admin.html';
}

// Rendre la fonction accessible au formulaire HTML
window.handleLogin = handleLogin;