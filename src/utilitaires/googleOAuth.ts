// ============================================================================
// UTILITAIRE GOOGLE IDENTITY SERVICES (GIS) — CLAIRLIVRE
// Charge dynamiquement https://accounts.google.com/gsi/client lorsqu'un
// VITE_GOOGLE_CLIENT_ID est configuré ; bascule proprement sur la sélection
// d'aperçu locale lorsque VITE_GOOGLE_CLIENT_ID est absent.
// ============================================================================

export interface IdentiteGoogleClient {
  idToken?: string;
  email: string;
  name: string;
  sub?: string;
  mode: 'google_gis' | 'preview';
}

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  prompt: (
    momentListener?: (notification: {
      isNotDisplayed?: () => boolean;
      isSkippedMoment?: () => boolean;
      isDismissedMoment?: () => boolean;
    }) => void
  ) => void;
  renderButton?: (
    parent: HTMLElement,
    options: Record<string, string | number | boolean>
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsIdApi;
      };
    };
  }
}

export function obtenirGoogleClientId(): string {
  const env =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      : undefined;
  return (env?.VITE_GOOGLE_CLIENT_ID || '').trim();
}

export function estGoogleOAuthReelConfigure(): boolean {
  return obtenirGoogleClientId().length > 0;
}

let promesseChargementGis: Promise<void> | null = null;

export function chargerScriptGoogleGis(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Environnement navigateur requis.'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve();
  }
  if (promesseChargementGis) return promesseChargementGis;

  promesseChargementGis = new Promise<void>((resolve, reject) => {
    const existant = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existant) {
      existant.addEventListener('load', () => resolve(), { once: true });
      existant.addEventListener('error', () => reject(new Error('Échec de chargement Google Identity Services.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      promesseChargementGis = null;
      reject(new Error('Impossible de charger Google Identity Services.'));
    };
    document.head.appendChild(script);
  });

  return promesseChargementGis;
}

/** Décode uniquement la charge utile JWT pour pré-remplir l'interface ;
 * la vérification cryptographique fait toujours foi côté serveur. */
export function decoderPayloadJwtGoogle(idToken: string): {
  email: string;
  name: string;
  sub: string;
} {
  try {
    const parts = idToken.split('.');
    if (parts.length < 2) return { email: '', name: '', sub: '' };
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = decodeURIComponent(
      Array.from(atob(pad))
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join('')
    );
    const payload = JSON.parse(json) as Record<string, unknown>;
    return {
      email: String(payload.email || '').trim().toLowerCase(),
      name: String(payload.name || '').trim(),
      sub: String(payload.sub || '').trim(),
    };
  } catch {
    return { email: '', name: '', sub: '' };
  }
}

export async function demanderIdTokenGoogleGis(): Promise<IdentiteGoogleClient> {
  const clientId = obtenirGoogleClientId();
  if (!clientId) {
    throw new Error('VITE_GOOGLE_CLIENT_ID non configuré.');
  }
  await chargerScriptGoogleGis();
  const gis = window.google?.accounts?.id;
  if (!gis) {
    throw new Error('Google Identity Services indisponible.');
  }

  return new Promise<IdentiteGoogleClient>((resolve, reject) => {
    let regle = false;
    gis.initialize({
      client_id: clientId,
      auto_select: false,
      cancel_on_tap_outside: true,
      callback: (res) => {
        if (regle) return;
        const token = res.credential?.trim();
        if (!token) {
          regle = true;
          reject(new Error('Aucun jeton Google reçu.'));
          return;
        }
        regle = true;
        const decoded = decoderPayloadJwtGoogle(token);
        resolve({
          idToken: token,
          email: decoded.email,
          name: decoded.name || decoded.email.split('@')[0],
          sub: decoded.sub,
          mode: 'google_gis',
        });
      },
    });

    gis.prompt((notification) => {
      if (regle) return;
      if (notification.isNotDisplayed?.() || notification.isSkippedMoment?.()) {
        regle = true;
        reject(new Error('FENETRE_GOOGLE_BLOQUEE'));
      } else if (notification.isDismissedMoment?.()) {
        regle = true;
        reject(new Error('CONNEXION_GOOGLE_ANNULEE'));
      }
    });
  });
}
