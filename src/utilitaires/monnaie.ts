// ============================================================================
// ARITHMÉTIQUE FINANCIÈRE EXACTE EN CENTIMES (ENTIERS UNIQUEMENT)
// Évite toute erreur d'arrondi en virgule flottante IEEE 754.
// ============================================================================

import type { CodeDevise } from '../types/comptabilite';

/** Convertit un montant décimal saisi (ex: 1250.50) en centimes entiers (125050). */
export function versCentimes(montant: number): number {
  if (!Number.isFinite(montant)) return 0;
  return Math.round((montant + Number.EPSILON) * 100);
}

/** Convertit des centimes entiers (125050) en nombre décimal pour affichage/saisie. */
export function depuisCentimes(centimes: number): number {
  return Math.round(centimes) / 100;
}

/** Multiplie des centimes par un facteur (quantité, taux) avec arrondi bancaire standard. */
export function multiplierCentimes(centimes: number, facteur: number): number {
  return Math.round(centimes * facteur);
}

/** Calcule un pourcentage exact sur des centimes. */
export function pourcentageDeCentimes(centimes: number, pourcent: number): number {
  return Math.round((centimes * pourcent) / 100);
}

/** Convertit des centimes d'une devise étrangère vers la devise de base (HTG). */
export function convertirCentimesVersBase(centimesDevise: number, tauxChange: number): number {
  return Math.round(centimesDevise * tauxChange);
}

/** Calcule les montants exacts d'une ligne de document (sous-total, remise, taxe, TTC). */
export function calculerLigneDocument(parametres: {
  quantity: number;
  unitPriceCents: number;
  discountPercent: number;
  taxRatePercent: number;
  isWithholding?: boolean;
}): {
  grossCents: number;
  discountCents: number;
  subtotalCents: number;
  taxCents: number;
  withholdingCents: number;
  totalCents: number;
} {
  const grossCents = multiplierCentimes(parametres.unitPriceCents, parametres.quantity);
  const discountCents = pourcentageDeCentimes(grossCents, parametres.discountPercent || 0);
  const subtotalCents = grossCents - discountCents;
  const taxeBruteCentimes = pourcentageDeCentimes(subtotalCents, parametres.taxRatePercent || 0);
  const taxCents = parametres.isWithholding ? 0 : taxeBruteCentimes;
  const withholdingCents = parametres.isWithholding ? taxeBruteCentimes : 0;
  const totalCents = subtotalCents + taxCents;
  return {
    grossCents,
    discountCents,
    subtotalCents,
    taxCents,
    withholdingCents,
    totalCents,
  };
}

/**
 * Calcule une ligne de document avec une ou plusieurs taxes (dont taxes composées et retenues).
 * - Les taxes non composées et non retenues s'appliquent sur le sous-total HT.
 * - Les taxes composées (`isCompound: true`) s'appliquent sur (sous-total HT + taxes simples).
 * - Les retenues (`isWithholding: true`) s'appliquent sur le sous-total HT et réduisent le net à encaisser/payer.
 */
export function calculerLigneDocumentComposee(parametres: {
  quantity: number;
  unitPriceCents: number;
  discountPercent: number;
  taxes: { ratePercent: number; isCompound?: boolean; isWithholding?: boolean }[];
}): {
  grossCents: number;
  discountCents: number;
  subtotalCents: number;
  taxCents: number;
  withholdingCents: number;
  totalCents: number;
  netPayableCents: number;
  breakdown: { ratePercent: number; isCompound: boolean; isWithholding: boolean; amountCents: number }[];
} {
  const grossCents = multiplierCentimes(parametres.unitPriceCents, parametres.quantity);
  const discountCents = pourcentageDeCentimes(grossCents, parametres.discountPercent || 0);
  const subtotalCents = grossCents - discountCents;

  let taxeSimpleCentimes = 0;
  let taxeComposeeCentimes = 0;
  let withholdingCents = 0;
  const breakdown: { ratePercent: number; isCompound: boolean; isWithholding: boolean; amountCents: number }[] = [];

  for (const t of parametres.taxes.filter((x) => !x.isCompound && !x.isWithholding)) {
    const montant = pourcentageDeCentimes(subtotalCents, t.ratePercent || 0);
    taxeSimpleCentimes += montant;
    breakdown.push({ ratePercent: t.ratePercent, isCompound: false, isWithholding: false, amountCents: montant });
  }

  const baseComposeeCentimes = subtotalCents + taxeSimpleCentimes;
  for (const t of parametres.taxes.filter((x) => x.isCompound && !x.isWithholding)) {
    const montant = pourcentageDeCentimes(baseComposeeCentimes, t.ratePercent || 0);
    taxeComposeeCentimes += montant;
    breakdown.push({ ratePercent: t.ratePercent, isCompound: true, isWithholding: false, amountCents: montant });
  }

  for (const t of parametres.taxes.filter((x) => x.isWithholding)) {
    const montant = pourcentageDeCentimes(subtotalCents, t.ratePercent || 0);
    withholdingCents += montant;
    breakdown.push({ ratePercent: t.ratePercent, isCompound: false, isWithholding: true, amountCents: montant });
  }

  const taxCents = taxeSimpleCentimes + taxeComposeeCentimes;
  const totalCents = subtotalCents + taxCents;
  const netPayableCents = totalCents - withholdingCents;

  return {
    grossCents,
    discountCents,
    subtotalCents,
    taxCents,
    withholdingCents,
    totalCents,
    netPayableCents,
    breakdown,
  };
}

/** Formate un nombre selon la locale française sans espace fine insécable U+202F (incompatible PDF WinAnsi). */
export function formaterNombreFr(
  valeur: number,
  minimumFractionDigits = 2,
  maximumFractionDigits = 2
): string {
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits,
    maximumFractionDigits,
  })
    .format(valeur)
    .replace(/[\u202F\u2009\u2007]/g, '\u00A0');
}

/** Formate un montant en centimes selon la locale française (espace insécable, virgule, devise). */
export function formaterMontant(
  centimes: number,
  devise: CodeDevise = 'HTG',
  afficherCode = true
): string {
  const valeur = depuisCentimes(centimes);
  const formate = formaterNombreFr(valeur, 2, 2);

  if (!afficherCode) return formate;
  const carteSymboles: Record<CodeDevise, string> = {
    HTG: 'HTG',
    USD: '$ USD',
    EUR: '€',
    CAD: '$ CAD',
  };
  return `${formate}\u00A0${carteSymboles[devise] ?? devise}`;
}

/** Formate un montant compact pour les graphiques et cartes étroites. */
export function formaterMontantCompact(centimes: number, devise: CodeDevise = 'HTG'): string {
  const valeur = depuisCentimes(centimes);
  const abs = Math.abs(valeur);
  const signe = valeur < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${signe}${(abs / 1_000_000).toFixed(2).replace('.', ',')}\u00A0M\u00A0${devise}`;
  }
  if (abs >= 10_000) {
    return `${signe}${(abs / 1_000).toFixed(1).replace('.', ',')}\u00A0k\u00A0${devise}`;
  }
  return formaterMontant(centimes, devise);
}

/** Formate une date ISO (AAAA-MM-JJ) au format français JJ/MM/AAAA. */
export function formaterDateFr(dateIso: string): string {
  if (!dateIso) return '—';
  const propre = dateIso.slice(0, 10);
  const parties = propre.split('-');
  if (parties.length !== 3) return dateIso;
  return `${parties[2]}/${parties[1]}/${parties[0]}`;
}

/** Formate une date ISO en forme lisible (ex: 22 nov. 2026). */
export function formaterDateLongueFr(dateIso: string): string {
  if (!dateIso) return '—';
  const d = new Date(dateIso.length === 10 ? `${dateIso}T12:00:00` : dateIso);
  if (Number.isNaN(d.getTime())) return dateIso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

/** Calcule le nombre de jours entre deux dates ISO (fin - debut). */
export function joursEntre(debutIso: string, finIso: string): number {
  const a = new Date(`${debutIso.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${finIso.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}
