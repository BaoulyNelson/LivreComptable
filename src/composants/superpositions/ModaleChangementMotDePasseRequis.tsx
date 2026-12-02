// ============================================================================
// MODALE BLOQUANTE DE RENOUVELLEMENT OBLIGATOIRE DE MOT DE PASSE — CLAIRLIVRE
// Affichée lorsque mustChangePassword === true après attribution d'un mot de
// passe temporaire par un administrateur.
// ============================================================================

import React, { useEffect, useState } from 'react';
import { KeyRound, LogOut, ShieldAlert } from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { evaluerRobustesseMotDePasse } from '../../utilitaires/validationMotDePasse';
import { ChampMotDePasse } from '../interface/ChampMotDePasse';
import { BoutonPrincipal } from '../interface/ComposantsCommuns';
import { IndicateurRobustesseMotDePasse } from '../interface/IndicateurRobustesseMotDePasse';

export function ModaleChangementMotDePasseRequis() {
  const {
    workspace,
    isAuthenticated,
    mustChangePassword,
    isSuperuser,
    attachedCompaniesCount,
    currentUserId,
    obtenirUtilisateurConnecte,
    definirMotDePasse,
    seDeconnecter,
  } = utiliserMagasinApplication();

  const [motDePasseActuel, setMotDePasseActuel] = useState('');
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  const utilisateur = obtenirUtilisateurConnecte();
  const superuser = isSuperuser
    ? (workspace.platformSuperusers || []).find((su) => su.id === currentUserId)
    : undefined;
  const estSuperuserSansDossier = isSuperuser && attachedCompaniesCount === 0;
  const compte = estSuperuserSansDossier ? superuser : utilisateur || superuser;

  const aMotDePasseActuel = compte?.hasUsablePassword ?? true;

  useEffect(() => {
    if (!mustChangePassword) return;
    setMotDePasseActuel('');
    setNouveauMotDePasse('');
    setConfirmation('');
    setErreur(null);
  }, [mustChangePassword, currentUserId]);

  if (!isAuthenticated || !mustChangePassword) return null;

  const evalMdp = evaluerRobustesseMotDePasse(nouveauMotDePasse, {
    email: compte?.email,
    username: compte?.username,
    fullName: compte?.name,
  });

  const gererSoumission = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);

    if (aMotDePasseActuel && !motDePasseActuel) {
      setErreur('Saisissez votre mot de passe temporaire actuel.');
      return;
    }
    if (!evalMdp.valide) {
      setErreur(evalMdp.erreurs[0] || 'Votre nouveau mot de passe est insuffisamment robuste.');
      return;
    }
    if (nouveauMotDePasse !== confirmation) {
      setErreur('Les deux nouveaux mots de passe ne correspondent pas.');
      return;
    }
    if (aMotDePasseActuel && motDePasseActuel === nouveauMotDePasse) {
      setErreur('Choisissez un nouveau mot de passe différent du mot de passe temporaire.');
      return;
    }

    setEnvoiEnCours(true);
    try {
      const res = await definirMotDePasse({
        currentPassword: aMotDePasseActuel ? motDePasseActuel : undefined,
        newPassword: nouveauMotDePasse,
        revokeOtherSessions: true,
      });
      if (!res.ok) {
        setErreur(res.error || 'Impossible de mettre à jour votre mot de passe.');
      }
    } finally {
      setEnvoiEnCours(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titre-mdp-requis"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden my-auto">
        <div className="px-6 pt-6 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2
              id="titre-mdp-requis"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Changement de mot de passe requis
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Un administrateur a défini un mot de passe temporaire pour votre compte
              {compte?.email ? ` (${compte.email})` : ''}. Définissez un mot de passe personnel robuste avant
              d'accéder à l'application.
            </p>
          </div>
        </div>

        <form onSubmit={gererSoumission} className="px-6 py-5 space-y-4">
          {aMotDePasseActuel && (
            <div>
              <label htmlFor="req-mdp-actuel" className="block text-xs font-semibold mb-1">
                Mot de passe temporaire actuel *
              </label>
              <ChampMotDePasse
                id="req-mdp-actuel"
                autoComplete="current-password"
                required
                autoFocus
                value={motDePasseActuel}
                onChange={(e) => setMotDePasseActuel(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}

          <div>
            <label htmlFor="req-mdp-nouveau" className="block text-xs font-semibold mb-1">
              Nouveau mot de passe personnel (8+ caractères) *
            </label>
            <ChampMotDePasse
              id="req-mdp-nouveau"
              autoComplete="new-password"
              required
              minLength={8}
              value={nouveauMotDePasse}
              onChange={(e) => setNouveauMotDePasse(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="req-mdp-confirm" className="block text-xs font-semibold mb-1">
              Confirmer le nouveau mot de passe *
            </label>
            <ChampMotDePasse
              id="req-mdp-confirm"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <IndicateurRobustesseMotDePasse
            password={nouveauMotDePasse}
            confirmation={confirmation}
            email={compte?.email}
            username={compte?.username}
            fullName={compte?.name}
          />

          {erreur && (
            <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              {erreur}
            </div>
          )}

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => void seDeconnecter()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Se déconnecter
            </button>
            <BoutonPrincipal type="submit" disabled={envoiEnCours || !evalMdp.valide}>
              <KeyRound className="w-4 h-4" />
              {envoiEnCours ? 'Enregistrement…' : 'Enregistrer et continuer'}
            </BoutonPrincipal>
          </div>
        </form>
      </div>
    </div>
  );
}
