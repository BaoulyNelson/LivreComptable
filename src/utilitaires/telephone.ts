// ============================================================================
// UTILITAIRES TÉLÉPHONE INTERNATIONAL (E.164) & NOM D'UTILISATEUR — CLAIRLIVRE
// Partagé entre le frontend React et le serveur Express.
// ============================================================================

import {
  AsYouType,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js';

export interface PaysTelephone {
  code: CountryCode;
  nom: string;
  indicatif: string;
  drapeau: string;
  exempleLocal: string;
  longueurMin: number;
  longueurMax: number;
}

export const PAYS_TELEPHONE: PaysTelephone[] = [
  { code: 'HT', nom: 'Haïti', indicatif: '+509', drapeau: '🇭🇹', exempleLocal: '3456 7890', longueurMin: 8, longueurMax: 8 },
  { code: 'US', nom: 'États-Unis', indicatif: '+1', drapeau: '🇺🇸', exempleLocal: '305 555 0199', longueurMin: 10, longueurMax: 10 },
  { code: 'CA', nom: 'Canada', indicatif: '+1', drapeau: '🇨🇦', exempleLocal: '514 555 0142', longueurMin: 10, longueurMax: 10 },
  { code: 'DO', nom: 'Rép. Dominicaine', indicatif: '+1', drapeau: '🇩🇴', exempleLocal: '809 555 0123', longueurMin: 10, longueurMax: 10 },
  { code: 'FR', nom: 'France', indicatif: '+33', drapeau: '🇫🇷', exempleLocal: '6 12 34 56 78', longueurMin: 9, longueurMax: 9 },
  { code: 'GP', nom: 'Guadeloupe', indicatif: '+590', drapeau: '🇬🇵', exempleLocal: '690 12 34 56', longueurMin: 9, longueurMax: 9 },
  { code: 'MQ', nom: 'Martinique', indicatif: '+596', drapeau: '🇲🇶', exempleLocal: '696 12 34 56', longueurMin: 9, longueurMax: 9 },
  { code: 'GF', nom: 'Guyane française', indicatif: '+594', drapeau: '🇬🇫', exempleLocal: '694 12 34 56', longueurMin: 9, longueurMax: 9 },
  { code: 'BR', nom: 'Brésil', indicatif: '+55', drapeau: '🇧🇷', exempleLocal: '11 91234 5678', longueurMin: 10, longueurMax: 11 },
  { code: 'CL', nom: 'Chili', indicatif: '+56', drapeau: '🇨🇱', exempleLocal: '9 1234 5678', longueurMin: 9, longueurMax: 9 },
  { code: 'MX', nom: 'Mexique', indicatif: '+52', drapeau: '🇲🇽', exempleLocal: '55 1234 5678', longueurMin: 10, longueurMax: 10 },
  { code: 'GB', nom: 'Royaume-Uni', indicatif: '+44', drapeau: '🇬🇧', exempleLocal: '7700 900123', longueurMin: 10, longueurMax: 10 },
  { code: 'BE', nom: 'Belgique', indicatif: '+32', drapeau: '🇧🇪', exempleLocal: '470 12 34 56', longueurMin: 9, longueurMax: 9 },
  { code: 'CH', nom: 'Suisse', indicatif: '+41', drapeau: '🇨🇭', exempleLocal: '79 123 45 67', longueurMin: 9, longueurMax: 9 },
  { code: 'DE', nom: 'Allemagne', indicatif: '+49', drapeau: '🇩🇪', exempleLocal: '151 23456789', longueurMin: 10, longueurMax: 11 },
  { code: 'ES', nom: 'Espagne', indicatif: '+34', drapeau: '🇪🇸', exempleLocal: '612 34 56 78', longueurMin: 9, longueurMax: 9 },
];

export function obtenirPaysParCode(code?: string): PaysTelephone {
  const norm = (code || 'HT').trim().toUpperCase();
  return PAYS_TELEPHONE.find((p) => p.code === norm) || PAYS_TELEPHONE[0];
}

export function extraireChiffresTelephone(brut: string): string {
  return (brut || '').replace(/\D+/g, '');
}

export function formaterSaisieLocale(chiffres: string, countryCode: CountryCode = 'HT'): string {
  const propre = extraireChiffresTelephone(chiffres);
  if (!propre) return '';
  const formateur = new AsYouType(countryCode);
  return formateur.input(propre);
}

const MOTIF_CARACTERES_AUTORISES = /^[\d\s+\-().]+$/;

export function normaliserTelephoneE164(
  numeroBrut: string,
  regionParDefaut: CountryCode | string = 'HT'
): { ok: true; e164: string; country: CountryCode } | { ok: false; error: string } {
  let texte = (numeroBrut || '').trim();
  if (!texte) {
    return { ok: false, error: 'Veuillez saisir un numéro de téléphone.' };
  }
  if (!MOTIF_CARACTERES_AUTORISES.test(texte)) {
    return {
      ok: false,
      error: 'Le numéro de téléphone ne doit contenir que des chiffres et séparateurs standards.',
    };
  }
  if (texte.startsWith('00')) {
    texte = `+${texte.slice(2)}`;
  }

  const region = ((regionParDefaut || 'HT').trim().toUpperCase() || 'HT') as CountryCode;
  const parsed = parsePhoneNumberFromString(texte, texte.startsWith('+') ? undefined : region);
  if (!parsed || !parsed.isPossible() || !parsed.isValid()) {
    const pays = obtenirPaysParCode(region);
    return {
      ok: false,
      error: `Numéro invalide pour ${pays.nom} (${pays.indicatif}). Exemple attendu : ${pays.exempleLocal}.`,
    };
  }

  return {
    ok: true,
    e164: parsed.number,
    country: (parsed.country || region) as CountryCode,
  };
}

export function masquerTelephoneE164(e164: string): string {
  const net = (e164 || '').trim();
  if (net.length <= 6) return '••••';
  const prefixe = net.startsWith('+') ? net.slice(0, 4) : net.slice(0, 2);
  const suffixe = net.slice(-4);
  return `${prefixe} •••• ${suffixe}`;
}

const MOTIF_USERNAME = /^[a-zA-Z0-9._-]{3,50}$/;

export function validerNomUtilisateur(
  brut: string
): { ok: true; username: string } | { ok: false; error: string } {
  const username = (brut || '').trim();
  if (username.includes('@')) {
    return { ok: false, error: "Le nom d'utilisateur ne peut pas contenir le caractère « @ »." };
  }
  if (!MOTIF_USERNAME.test(username)) {
    return {
      ok: false,
      error: "Le nom d'utilisateur doit comporter 3 à 50 caractères (lettres, chiffres, '.', '_' ou '-').",
    };
  }
  return { ok: true, username };
}
