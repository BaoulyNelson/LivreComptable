// ============================================================================
// MOTEUR D'INTERNATIONALISATION (i18n) MULTI-LANGUES — CLAIRLIVRE
// Supporte Français (fr), English (en), Kreyòl Ayisyen (ht), Español (es).
// ============================================================================

import { useEffect, useState } from 'react';
import type { CodeLangue } from '../types/comptabilite';
import { EN } from './en';
import { ES } from './es';
import { FR, type DictionnaireTraduction } from './fr';
import { HT } from './ht';

export const LANGUES_SUPPORTEES: { code: CodeLangue; label: string; shortLabel: string }[] = [
  { code: 'fr', label: 'Français', shortLabel: 'FR' },
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'ht', label: 'Kreyòl Ayisyen', shortLabel: 'HT' },
  { code: 'es', label: 'Español', shortLabel: 'ES' },
];

const DICTIONNAIRES: Record<CodeLangue, DictionnaireTraduction> = {
  fr: FR,
  en: EN,
  ht: HT,
  es: ES,
};

export function detecterLangueNavigateur(): CodeLangue {
  if (typeof navigator !== 'undefined') {
    const langues = navigator.languages && navigator.languages.length > 0 ? navigator.languages : [navigator.language];
    for (const loc of langues) {
      if (!loc) continue;
      const base = loc.split(/[-_]/)[0].toLowerCase();
      if (base === 'fr' || base === 'en' || base === 'ht' || base === 'es') {
        return base;
      }
    }
  }
  return 'fr';
}

let langueActive: CodeLangue = detecterLangueNavigateur();
const ecouteurs = new Set<(langue: CodeLangue) => void>();

export function obtenirLangueActive(): CodeLangue {
  return langueActive;
}

export function obtenirDictionnaire(langue: CodeLangue = langueActive): DictionnaireTraduction {
  return DICTIONNAIRES[langue] || FR;
}

export function definirLangueActive(langue?: string | null): void {
  const norm = (langue || '').trim().toLowerCase();
  const valide: CodeLangue =
    norm === 'fr' || norm === 'en' || norm === 'ht' || norm === 'es' ? norm : 'fr';
  if (typeof document !== 'undefined') {
    document.documentElement.lang = valide;
  }
  if (valide === langueActive) return;
  langueActive = valide;
  for (const fn of ecouteurs) {
    fn(langueActive);
  }
}

export type { DictionnaireTraduction };

export function traduire(
  cle: string,
  fallbackOuVariables?: string | Record<string, string | number>,
  variables?: Record<string, string | number>,
  langue: CodeLangue = langueActive
): string {
  const fallback = typeof fallbackOuVariables === 'string' ? fallbackOuVariables : undefined;
  const vars =
    fallbackOuVariables && typeof fallbackOuVariables === 'object'
      ? fallbackOuVariables
      : variables;

  const resoudre = (obj: unknown, chemin: string): unknown => {
    return chemin.split('.').reduce<unknown>((acc, part) => {
      if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
        return (acc as Record<string, unknown>)[part];
      }
      return undefined;
    }, obj);
  };

  const valeur = resoudre(obtenirDictionnaire(langue), cle) ?? resoudre(FR, cle);
  let texte = typeof valeur === 'string' ? valeur : fallback || cle;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      texte = texte.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'g'), String(v));
    }
  }
  return texte;
}

export function utiliserTraduction() {
  const [langue, setEtatLangue] = useState<CodeLangue>(langueActive);

  useEffect(() => {
    const onChange = (nouvelle: CodeLangue) => setEtatLangue(nouvelle);
    ecouteurs.add(onChange);
    return () => {
      ecouteurs.delete(onChange);
    };
  }, []);

  return {
    langue,
    dict: obtenirDictionnaire(langue),
    setLangue: definirLangueActive,
    t: (
      cle: string,
      fallbackOuVariables?: string | Record<string, string | number>,
      variables?: Record<string, string | number>
    ) => traduire(cle, fallbackOuVariables, variables, langue),
  };
}
