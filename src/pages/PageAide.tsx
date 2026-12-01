// ============================================================================
// MODULE 3.16 — CENTRE D'AIDE & GLOSSAIRE COMPTABLE
// ============================================================================

import React from 'react';
import { HelpCircle } from 'lucide-react';
import { Carte, EntetePage } from '../composants/interface/ComposantsCommuns';
import {
  AVERTISSEMENT_FISCAL_GLOBAL,
  VERSION_REGLES_FISCALES_HT,
} from '../configuration/regles_fiscales_ht';

export function PageAide() {
  const glossary = [
    [
      'Comptabilité en partie double',
      'Principe fondamental selon lequel chaque opération affecte au moins deux comptes avec une égalité stricte : Total Débits = Total Crédits.',
    ],
    [
      'Extourne (Contre-passation)',
      "Méthode légale d'annulation d'une écriture comptable validée en créant une écriture strictement inverse, garantissant l'inaltérabilité du grand livre.",
    ],
    [
      "TCA (Taxe sur le Chiffre d'Affaires)",
      'Taxe indirecte de 10 % en Haïti : la TCA collectée sur vos ventes est déduite de la TCA payée sur vos achats pour obtenir le solde à reverser à la DGI.',
    ],
    [
      'Rapprochement bancaire',
      'Vérification ligne par ligne entre votre relevé bancaire réel et le solde de votre compte banque dans le grand livre jusqu’à obtenir un écart nul.',
    ],
    [
      'Balance âgée',
      "Classement des créances clients ou dettes fournisseurs par tranche d'ancienneté (0-30 j, 31-60 j, 61-90 j, +90 j) pour anticiper les relances.",
    ],
    [
      'CMUP (Coût Moyen Unitaire Pondéré)',
      'Méthode de valorisation des stocks recalculant le coût moyen des articles après chaque entrée en magasin.',
    ],
  ];

  const shortcuts = [
    ['Ctrl + K / Cmd + K', 'Ouvrir la recherche globale et palette de commandes'],
    ["Entrée (dans une ligne de facture)", "Ajouter instantanément une nouvelle ligne d'article"],
    ["Ctrl + S (dans l'éditeur de facture)", 'Valider et comptabiliser le document'],
    ['Tab / Maj + Tab', 'Naviguer rapidement entre les champs numériques'],
  ];

  return (
    <div className="space-y-6">
      <EntetePage
        title="Centre d'aide & glossaire comptable"
        subtitle="Comprendre la comptabilité simplement, maîtriser les raccourcis clavier et les bonnes pratiques"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Carte className="lg:col-span-7" title="Glossaire comptable en langage simple">
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {glossary.map(([term, def]) => (
              <div key={term} className="py-3">
                <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {term}
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">{def}</p>
              </div>
            ))}
          </div>
        </Carte>

        <div className="lg:col-span-5 space-y-4">
          <Carte title="Raccourcis clavier productivité">
            <div className="space-y-2.5 text-xs">
              {shortcuts.map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                  <kbd className="px-2 py-0.5 font-mono text-[11px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shrink-0">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </Carte>

          <Carte title="Parcours de démonstration complet (8 étapes)">
            <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-400 list-decimal pl-4">
              <li>
                Créez un devis dans <strong>Ventes</strong> puis convertissez-le en facture.
              </li>
              <li>Validez la facture (l'écriture est générée dans le grand livre).</li>
              <li>
                Enregistrez l'encaissement client (ou testez le <strong>Lien public client</strong>).
              </li>
              <li>
                Dans <strong>Banque</strong>, catégorisez une ligne et pointez-la dans le{' '}
                <strong>Rapprochement</strong>.
              </li>
              <li>
                Dans <strong>Taxes &amp; TCA</strong>, vérifiez la déclaration préparée et payez-la.
              </li>
              <li>
                Consultez le <strong>Bilan</strong> et le <strong>Compte de résultat</strong> mis à jour en temps réel !
              </li>
            </ol>
          </Carte>

          <Carte title="Limites du mode local & règles fiscales">
            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <p>
                <strong>Mode local navigateur :</strong> toutes les données sont enregistrées localement dans votre
                navigateur. Les écritures et la piste d'audit sont scellées par une chaîne SHA-256 (vérifiable dans{' '}
                <strong>Utilisateurs &amp; Audit → Vérifier l'intégrité</strong>) afin de détecter toute altération
                accidentelle ou silencieuse. Ce mécanisme local ne remplace toutefois pas un serveur WORM externe
                certifié.
              </p>
              <p>
                <strong>Sauvegardes :</strong> exportez régulièrement une sauvegarde JSON (contrôlée par somme SHA-256)
                et conservez-la sur un support externe.
              </p>
              <p>
                <strong>Barèmes fiscaux et sociaux ({VERSION_REGLES_FISCALES_HT}) :</strong>{' '}
                {AVERTISSEMENT_FISCAL_GLOBAL}
              </p>
            </div>
          </Carte>
        </div>
      </div>
    </div>
  );
}
