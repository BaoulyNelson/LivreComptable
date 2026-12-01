// ============================================================================
// POINT D'ENTRÉE APPLICATIF — CLAIRLIVRE
// ============================================================================

import React, { useEffect } from 'react';
import { ConteneurNotifications } from './composants/interface/ComposantsCommuns';
import { CadreApplication } from './composants/miseEnPage/CadreApplication';
import { ModaleDeconnexion } from './composants/superpositions/ModaleDeconnexion';
import { SuperpositionsGlobales } from './composants/superpositions/SuperpositionsGlobales';
import { ModalesCreationRapide } from './composants/transactions/ModalesTransactions';
import { utiliserMagasinApplication } from './etat/magasinApplication';
import { PageAbonnement } from './pages/PageAbonnement';
import { PageAccueilPublique } from './pages/PageAccueilPublique';
import { PageAdminPlateforme } from './pages/PageAdminPlateforme';
import { PageAide } from './pages/PageAide';
import { PageAutomatisation } from './pages/PageAutomatisation';
import { PageBanque } from './pages/PageBanque';
import { PageComptabilite } from './pages/PageComptabilite';
import { PageDepenses } from './pages/PageDepenses';
import { PageDocuments } from './pages/PageDocuments';
import { PageEspaceComptable } from './pages/PageEspaceComptable';
import { PageIntegrations } from './pages/PageIntegrations';
import { PageMultiDevises } from './pages/PageMultiDevises';
import { PagePaie } from './pages/PagePaie';
import { PageParametres } from './pages/PageParametres';
import { PageProfil } from './pages/PageProfil';
import { PageProjets } from './pages/PageProjets';
import { PageRapports } from './pages/PageRapports';
import { PageTableauDeBord } from './pages/PageTableauDeBord';
import { PageTaxes } from './pages/PageTaxes';
import { PageUtilisateurs } from './pages/PageUtilisateurs';
import { PageVentes } from './pages/PageVentes';
import type { RouteApplication } from './types/comptabilite';

export default function Application() {
  const activeRoute = utiliserMagasinApplication((s) => s.activeRoute);
  const definirRoute = utiliserMagasinApplication((s) => s.definirRoute);
  const isAuthenticated = utiliserMagasinApplication((s) => s.isAuthenticated);
  const isSuperuser = utiliserMagasinApplication((s) => s.isSuperuser);
  const attachedCompaniesCount = utiliserMagasinApplication((s) => s.attachedCompaniesCount);
  const apiReady = utiliserMagasinApplication((s) => s.apiReady);
  const initialiserDepuisApi = utiliserMagasinApplication((s) => s.initialiserDepuisApi);
  const viewingPublicLanding = utiliserMagasinApplication((s) => s.viewingPublicLanding);
  const obtenirConfigPlateforme = utiliserMagasinApplication((s) => s.obtenirConfigPlateforme);
  const platformState = utiliserMagasinApplication((s) => s.workspace.platform);
  const plateforme = platformState ?? obtenirConfigPlateforme();
  const estSuperuserSansDossier = isAuthenticated && isSuperuser && attachedCompaniesCount === 0;

  useEffect(() => {
    void initialiserDepuisApi();
  }, [initialiserDepuisApi]);

  useEffect(() => {
    document.title = `${plateforme.platformName} — ${plateforme.tagline}`;
  }, [plateforme.platformName, plateforme.tagline]);

  // Synchronisation avec la navigation navigateur (boutons Précédent / Suivant)
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#\/?/, '') as RouteApplication;
      if (hash && hash !== activeRoute) {
        if (estSuperuserSansDossier && hash !== 'admin-plateforme' && hash !== 'aide' && hash !== 'profil') {
          definirRoute('admin-plateforme');
          return;
        }
        definirRoute(hash);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [activeRoute, definirRoute, estSuperuserSansDossier]);

  useEffect(() => {
    if (
      estSuperuserSansDossier &&
      activeRoute !== 'admin-plateforme' &&
      activeRoute !== 'aide' &&
      activeRoute !== 'profil'
    ) {
      definirRoute('admin-plateforme');
    }
  }, [estSuperuserSansDossier, activeRoute, definirRoute]);

  const afficherPage = () => {
    if (estSuperuserSansDossier) {
      if (activeRoute === 'aide') return <PageAide />;
      if (activeRoute === 'profil') return <PageProfil />;
      return <PageAdminPlateforme />;
    }
    switch (activeRoute) {
      case 'tableau-de-bord':
        return <PageTableauDeBord />;
      case 'banque':
        return <PageBanque />;
      case 'ventes':
        return <PageVentes />;
      case 'depenses':
        return <PageDepenses />;
      case 'comptabilite':
        return <PageComptabilite />;
      case 'multi-devises':
        return <PageMultiDevises />;
      case 'taxes':
        return <PageTaxes />;
      case 'paie':
        return <PagePaie />;
      case 'projets':
        return <PageProjets />;
      case 'rapports':
        return <PageRapports />;
      case 'automatisation':
        return <PageAutomatisation />;
      case 'documents':
        return <PageDocuments />;
      case 'integrations':
        return <PageIntegrations />;
      case 'espace-comptable':
        return <PageEspaceComptable />;
      case 'abonnement':
        return <PageAbonnement />;
      case 'profil':
        return <PageProfil />;
      case 'utilisateurs':
        return <PageUtilisateurs />;
      case 'parametres':
        return <PageParametres />;
      case 'admin-plateforme':
        return isSuperuser ? <PageAdminPlateforme /> : <PageTableauDeBord />;
      case 'aide':
        return <PageAide />;
      default:
        return <PageTableauDeBord />;
    }
  };

  if (!apiReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 mx-auto rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
          <p className="text-sm font-medium">Connexion à l'API {plateforme.platformName}…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {!isAuthenticated || viewingPublicLanding ? (
        <PageAccueilPublique />
      ) : (
        <>
          <CadreApplication>{afficherPage()}</CadreApplication>
          <ModalesCreationRapide />
          <SuperpositionsGlobales />
        </>
      )}
      <ModaleDeconnexion />
      <ConteneurNotifications />
    </>
  );
}
