// Configuration globale
export const WP_API_BASE = 'https://ingrwf13.cepegra-frontend.xyz/wp_1/wp-json/wp/v2';
export const WP_AUTH_URL = 'https://ingrwf13.cepegra-frontend.xyz/wp_1/wp-json/jwt-auth/v1/token';

// Identifiants WP
export const WP_USER = 'admin';
export const WP_PASS = 'ingrwf13-pass';

// État de l'application (Cache local)
export const state = {
  jwtToken: '',
  personnelData: [],
  formationsData: [],
  currentVisitorForRetour: null
};