// ============================================================================
// CADRE PRINCIPAL DE L'APPLICATION — BARRE LATÉRALE + BARRE SUPÉRIEURE + MOBILE
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BadgePercent,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  Check,
  CheckSquare,
  ChevronDown,
  CircleHelp,
  Clock,
  Coins,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  Grid2x2,
  Landmark,
  Layers,
  LayoutDashboard,
  LogOut,
  MailPlus,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sun,
  TrendingUp,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { obtenirAlertePreExpiration } from '../../services/serviceAbonnement';
import {
  obtenirInfoQuotaStockage,
  sauvegardeHebdomadaireRequise,
  serviceDonnees,
} from '../../services/serviceDonnees';
import { FR } from '../../traductions/fr';
import type { CodeDevise, ParametresEntreprise, RouteApplication } from '../../types/comptabilite';
import { telechargerBlob } from '../../utilitaires/exportations';
import { peutAccederRoute } from '../../utilitaires/permissionsRoutes';
import {
  AvatarUtilisateur,
  BoutonPrincipal,
  BoutonSecondaire,
  Modale,
} from '../interface/ComposantsCommuns';

interface GroupeNavigation {
  label: string;
  items: { id: RouteApplication; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const GROUPES_NAVIGATION: GroupeNavigation[] = [
  {
    label: FR.groupesNavigation.principal,
    items: [
      { id: 'tableau-de-bord', label: FR.navigation.tableauDeBord, icon: LayoutDashboard },
      { id: 'banque', label: FR.navigation.banque, icon: Landmark },
    ],
  },
  {
    label: FR.groupesNavigation.operations,
    items: [
      { id: 'ventes', label: FR.navigation.ventes, icon: TrendingUp },
      { id: 'depenses', label: FR.navigation.depenses, icon: Receipt },
      { id: 'projets', label: FR.navigation.projets, icon: Clock },
      { id: 'paie', label: FR.navigation.paie, icon: Users },
    ],
  },
  {
    label: FR.groupesNavigation.finance,
    items: [
      { id: 'comptabilite', label: FR.navigation.comptabilite, icon: Calculator },
      { id: 'taxes', label: FR.navigation.taxes, icon: BadgePercent },
      { id: 'multi-devises', label: FR.navigation.multiDevises, icon: Coins },
      { id: 'rapports', label: FR.navigation.rapports, icon: BarChart3 },
      { id: 'automatisation', label: FR.navigation.automatisation, icon: Zap },
      { id: 'documents', label: FR.navigation.documents, icon: FolderOpen },
    ],
  },
  {
    label: FR.groupesNavigation.organisation,
    items: [
      { id: 'espace-comptable', label: FR.navigation.espaceComptable, icon: Briefcase },
      { id: 'integrations', label: FR.navigation.integrations, icon: Grid2x2 },
      { id: 'abonnement', label: FR.navigation.abonnement, icon: CreditCard },
      { id: 'profil', label: FR.navigation.profil, icon: User },
      { id: 'utilisateurs', label: FR.navigation.utilisateurs, icon: ShieldCheck },
      { id: 'parametres', label: FR.navigation.parametres, icon: Settings },
      { id: 'aide', label: FR.navigation.aide, icon: CircleHelp },
    ],
  },
];

export function CadreApplication({ children }: { children: React.ReactNode }) {
  const {
    workspace,
    subscriptionSummary,
    activeRoute,
    sidebarCollapsed,
    definirRoute,
    basculerBarreLaterale,
    basculerModeSombre,
    definirRechercheOuverte,
    definirAssistantOuvert,
    definirModaleRapide,
    definirDemarrageOuvert,
    changerEntreprise,
    creerEntreprise,
    marquerSauvegardeTelechargee,
    afficherNotification,
    obtenirUtilisateurConnecte,
    obtenirConfigPlateforme,
    definirModaleDeconnexionOuverte,
    afficherAccueilPublic,
    currentUserId,
    currentUserName,
    currentUserRole,
    isSuperuser,
    attachedCompaniesCount,
    pendingInvitations,
    repondreInvitation,
    newCompanyModalOpen,
    definirModaleNouvelleEntrepriseOuverte,
  } = utiliserMagasinApplication();

  const estSuperuserSansDossier = isSuperuser && attachedCompaniesCount === 0;
  const entreprise = workspace.companies[workspace.activeCompanyId];
  const abonnementActif = !estSuperuserSansDossier
    ? subscriptionSummary?.subscription || entreprise?.subscription
    : undefined;
  const alerteEssai =
    !estSuperuserSansDossier && abonnementActif
      ? subscriptionSummary?.trialAlert || obtenirAlertePreExpiration(abonnementActif)
      : { isWarning: false, daysRemaining: null, message: null };
  const utilisateurConnecte = estSuperuserSansDossier ? undefined : obtenirUtilisateurConnecte();
  const utilisateurSuperuser = isSuperuser
    ? (workspace.platformSuperusers || []).find((u) => u.id === currentUserId)
    : undefined;
  const nomUtilisateurActif = utilisateurConnecte?.name || utilisateurSuperuser?.name || currentUserName;
  const avatarUtilisateurActif = utilisateurConnecte?.avatarDataUrl || utilisateurSuperuser?.avatarDataUrl;
  const emailActifNorm = (
    utilisateurConnecte?.email ||
    utilisateurSuperuser?.email ||
    ''
  )
    .trim()
    .toLowerCase();
  const estCompteDemoSandbox = new Set([
    'usr_1',
    'usr_2',
    'usr_3',
    'usr_4',
    'usr_5',
    'usr_owner_comp_kreyol_btp',
  ]).has(currentUserId);
  const plateforme = obtenirConfigPlateforme();
  const listeEntreprises = estSuperuserSansDossier
    ? []
    : Object.values(workspace.companies).filter((c) => {
        if (
          c.users.some(
            (u) =>
              u.isActive &&
              (u.id === currentUserId ||
                (emailActifNorm !== '' && u.email.trim().toLowerCase() === emailActifNorm))
          )
        ) {
          return true;
        }
        return (
          !isSuperuser &&
          estCompteDemoSandbox &&
          (c.settings.id === 'comp_caraibe' || c.settings.id === 'comp_kreyol_btp')
        );
      });

  const classeCouleurMarque =
    plateforme.accentColor === '#2563EB'
      ? 'bg-blue-600'
      : plateforme.accentColor === '#0F172A'
        ? 'bg-slate-900 dark:bg-slate-700'
        : plateforme.accentColor === '#4F46E5'
          ? 'bg-indigo-600'
          : plateforme.accentColor === '#D97706'
            ? 'bg-amber-600'
            : plateforme.accentColor === '#E11D48'
              ? 'bg-rose-600'
              : 'bg-emerald-600';

  const monogrammePlateforme =
    plateforme.platformName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((m) => m[0])
      .join('')
      .toUpperCase() || 'CL';

  const [menuNouveauOuvert, setMenuNouveauOuvert] = useState(false);
  const [menuEntrepriseOuvert, setMenuEntrepriseOuvert] = useState(false);
  const [notifOuvertes, setNotifOuvertes] = useState(false);
  const [menuProfilOuvert, setMenuProfilOuvert] = useState(false);
  const [menuMobileOuvert, setMenuMobileOuvert] = useState(false);
  const [creationEntrepriseEnCours, setCreationEntrepriseEnCours] = useState(false);
  const [banniereSauvegardeMasquee, setBanniereSauvegardeMasquee] = useState(false);
  const [actionInvitationEnCours, setActionInvitationEnCours] = useState<string | null>(null);

  const infoQuota = obtenirInfoQuotaStockage(workspace);
  const sauvegardeHebdoDue = sauvegardeHebdomadaireRequise(workspace);

  const gererSauvegardeRapide = () => {
    const json = serviceDonnees.exporterSauvegardeJson(workspace);
    const blob = new Blob([json], { type: 'application/json' });
    telechargerBlob(blob, `clairlivre_sauvegarde_${new Date().toISOString().slice(0, 10)}.json`);
    marquerSauvegardeTelechargee();
    afficherNotification({
      title: 'Sauvegarde JSON téléchargée',
      description: 'Fichier contrôlé par empreinte SHA-256 prêt à être archivé.',
      variant: 'succes',
    });
  };

  // Formulaire création d'entreprise
  const [nomNouvelleEnt, setNomNouvelleEnt] = useState('');
  const [secteurNouvelleEnt, setSecteurNouvelleEnt] = useState<ParametresEntreprise['sector']>('services');
  const [villeNouvelleEnt, setVilleNouvelleEnt] = useState('Port-au-Prince');
  const [deviseNouvelleEnt, setDeviseNouvelleEnt] = useState<CodeDevise>('HTG');
  const [nifNouvelleEnt, setNifNouvelleEnt] = useState('');

  // Raccourci clavier Ctrl+K / Cmd+K pour la recherche globale
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        definirRechercheOuverte(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [definirRechercheOuverte]);

  // Calcul des alertes réelles pour les notifications (inclut invitations en attente pour tout utilisateur)
  const facturesEnRetard =
    !estSuperuserSansDossier && entreprise
      ? entreprise.salesDocuments.filter((d) => d.type === 'facture' && d.status === 'en_retard').length
      : 0;
  const txBancairesEnAttente =
    !estSuperuserSansDossier && entreprise
      ? entreprise.bankTransactions.filter((t) => t.status === 'à_catégoriser').length
      : 0;
  const taxesEnAttente =
    !estSuperuserSansDossier && entreprise
      ? entreprise.taxDeclarations.filter((t) => t.status === 'préparée').length
      : 0;
  const congesEnAttente =
    !estSuperuserSansDossier && entreprise
      ? entreprise.leaveRequests.filter((l) => l.status === 'en_attente').length
      : 0;
  const nbInvitations = pendingInvitations.length;
  const nbNotifs =
    nbInvitations +
    (facturesEnRetard > 0 ? 1 : 0) +
    (txBancairesEnAttente > 0 ? 1 : 0) +
    (taxesEnAttente > 0 ? 1 : 0) +
    (congesEnAttente > 0 ? 1 : 0);

  const gererActionInvitation = async (identifiant: string, action: 'accepter' | 'refuser') => {
    setActionInvitationEnCours(identifiant);
    try {
      const res = await repondreInvitation(identifiant, action);
      if (res.ok && action === 'accepter') {
        setNotifOuvertes(false);
      }
    } finally {
      setActionInvitationEnCours(null);
    }
  };

  const gererCreationEntreprise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomNouvelleEnt.trim() || creationEntrepriseEnCours) return;
    setCreationEntrepriseEnCours(true);
    const res = await creerEntreprise({
      name: nomNouvelleEnt.trim(),
      sector: secteurNouvelleEnt,
      city: villeNouvelleEnt.trim() || 'Port-au-Prince',
      primaryCurrency: deviseNouvelleEnt,
      nif: nifNouvelleEnt.trim() || '000-000-000-0',
    });
    setCreationEntrepriseEnCours(false);
    if (res.ok) {
      setNomNouvelleEnt('');
      setNifNouvelleEnt('');
      definirModaleNouvelleEntrepriseOuverte(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Barre latérale gauche (Desktop) */}
      <aside
        className={`no-print hidden md:flex flex-col shrink-0 sticky top-0 h-screen overflow-hidden border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-150 ${
          sidebarCollapsed ? 'w-[70px]' : 'w-[248px]'
        }`}
      >
        {/* Logo marque */}
        <div className="h-14 shrink-0 flex items-center justify-between px-3.5 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => definirRoute(estSuperuserSansDossier ? 'admin-plateforme' : 'tableau-de-bord')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            {plateforme.logoDataUrl ? (
              <img
                src={plateforme.logoDataUrl}
                alt={plateforme.platformName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-contain bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
              />
            ) : (
              <div
                className={`w-8 h-8 rounded-lg ${classeCouleurMarque} text-white flex items-center justify-center shrink-0 font-display font-bold text-sm`}
              >
                {monogrammePlateforme}
              </div>
            )}
            {!sidebarCollapsed && (
              <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-slate-100 truncate">
                {plateforme.platformName}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={basculerBarreLaterale}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title={sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu'}
            aria-label="Basculer le menu latéral"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Bouton rapide + Nouveau dans la barre latérale */}
        {!estSuperuserSansDossier && (
          <div className="p-3 shrink-0">
            <button
              type="button"
              onClick={() => definirModaleRapide('invoice')}
              className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer ${
                sidebarCollapsed ? 'px-0' : ''
              }`}
              title={FR.barreSuperieure.boutonNouveau}
            >
              <Plus className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>{FR.barreSuperieure.boutonNouveau}</span>}
            </button>
          </div>
        )}

        {/* Groupes de navigation */}
        <nav className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 pb-4 space-y-5 ${estSuperuserSansDossier ? 'pt-3' : ''}`}>
          {estSuperuserSansDossier ? (
            <div>
              {!sidebarCollapsed && (
                <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 tracking-wide">
                  Supervision plateforme
                </div>
              )}
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => definirRoute('admin-plateforme')}
                  title={sidebarCollapsed ? 'Console plateforme' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    activeRoute === 'admin-plateforme'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  } ${sidebarCollapsed ? 'justify-center' : ''}`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Console plateforme</span>}
                </button>
                <button
                  type="button"
                  onClick={() => definirModaleNouvelleEntrepriseOuverte(true)}
                  title={sidebarCollapsed ? 'Créer mon entreprise' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer ${
                    sidebarCollapsed ? 'justify-center' : ''
                  }`}
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Créer mon entreprise</span>}
                </button>
                <a
                  href="/admin/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title={sidebarCollapsed ? 'Django Admin' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors ${
                    sidebarCollapsed ? 'justify-center' : ''
                  }`}
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Django Admin (/admin/)</span>}
                </a>
                <button
                  type="button"
                  onClick={() => definirRoute('profil')}
                  title={sidebarCollapsed ? 'Mon profil & photo' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    activeRoute === 'profil'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  } ${sidebarCollapsed ? 'justify-center' : ''}`}
                >
                  <User className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Mon profil &amp; photo</span>}
                </button>
                <button
                  type="button"
                  onClick={() => definirRoute('aide')}
                  title={sidebarCollapsed ? FR.navigation.aide : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    activeRoute === 'aide'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  } ${sidebarCollapsed ? 'justify-center' : ''}`}
                >
                  <CircleHelp className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{FR.navigation.aide}</span>}
                </button>
              </div>
            </div>
          ) : (
            <>
              {isSuperuser && (
                <div>
                  {!sidebarCollapsed && (
                    <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 tracking-wide">
                      Administration plateforme
                    </div>
                  )}
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => definirRoute('admin-plateforme')}
                      title={sidebarCollapsed ? 'Console plateforme' : undefined}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                        activeRoute === 'admin-plateforme'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                      } ${sidebarCollapsed ? 'justify-center' : ''}`}
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">Console plateforme</span>}
                    </button>
                  </div>
                </div>
              )}
              {GROUPES_NAVIGATION.map((groupe) => {
                const itemsAutorises = groupe.items.filter((item) =>
                  peutAccederRoute(currentUserRole, item.id, isSuperuser)
                );
                if (itemsAutorises.length === 0) return null;
                return (
                  <div key={groupe.label}>
                    {!sidebarCollapsed && (
                      <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 tracking-wide">
                        {groupe.label}
                      </div>
                    )}
                    <div className="space-y-0.5">
                      {itemsAutorises.map((item) => {
                        const Icone = item.icon;
                        const actif = activeRoute === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => definirRoute(item.id)}
                            title={sidebarCollapsed ? item.label : undefined}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                              actif
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                            } ${sidebarCollapsed ? 'justify-center' : ''}`}
                          >
                            <Icone className="w-4 h-4 shrink-0" />
                            {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                            {!sidebarCollapsed && item.id === 'banque' && txBancairesEnAttente > 0 && (
                              <span className="ml-auto text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                                {txBancairesEnAttente}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </nav>

        {/* Bouton Premiers pas / Assistant configuration + Déconnexion */}
        <div className="p-3 shrink-0 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {!sidebarCollapsed && !estSuperuserSansDossier && entreprise && (
            <button
              type="button"
              onClick={() => definirDemarrageOuvert(true)}
              className="w-full text-left px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
                <span>Premiers pas</span>
                <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {Object.values(entreprise.settings.onboardingSteps).filter(Boolean).length}/5
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{
                    width: `${(Object.values(entreprise.settings.onboardingSteps).filter(Boolean).length / 5) * 100}%`,
                  }}
                />
              </div>
            </button>
          )}
          <button
            type="button"
            onClick={() => definirModaleDeconnexionOuverte(true)}
            title="Se déconnecter"
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="whitespace-nowrap">Se déconnecter</span>}
          </button>
        </div>
      </aside>

      {/* Contenu principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Barre supérieure */}
        <header className="no-print h-14 sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-3">
          {/* Gauche : Sélecteur d'entreprise + Menu "+ Nouveau" (ou libellé Console plateforme) */}
          {estSuperuserSansDossier ? (
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">Console plateforme · {plateforme.platformName}</span>
              </div>
              <button
                type="button"
                onClick={() => definirModaleNouvelleEntrepriseOuverte(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Créer mon entreprise</span>
                <span className="sm:hidden">Mon entreprise</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              {/* Sélecteur d'entreprise */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMenuEntrepriseOuvert((o) => !o);
                    setMenuNouveauOuvert(false);
                    setNotifOuvertes(false);
                    setMenuProfilOuvert(false);
                  }}
                  className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold max-w-[132px] sm:max-w-[260px] cursor-pointer"
                >
                  {entreprise.settings.logoDataUrl ? (
                    <img
                      src={entreprise.settings.logoDataUrl}
                      alt={entreprise.settings.name}
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 rounded object-contain shrink-0"
                    />
                  ) : (
                    <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <span className="truncate">{entreprise.settings.name}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>

                {menuEntrepriseOuvert && (
                  <div className="absolute left-0 mt-1.5 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-40">
                    <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400">
                      {FR.barreSuperieure.changerEntreprise}
                    </div>
                    {listeEntreprises.map((comp) => (
                      <button
                        key={comp.settings.id}
                        type="button"
                        onClick={() => {
                          changerEntreprise(comp.settings.id);
                          setMenuEntrepriseOuvert(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 cursor-pointer ${
                          comp.settings.id === entreprise.settings.id
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {comp.settings.logoDataUrl ? (
                          <img
                            src={comp.settings.logoDataUrl}
                            alt={comp.settings.name}
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded object-contain bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{comp.settings.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {comp.settings.city} · {comp.settings.primaryCurrency}
                          </div>
                        </div>
                      </button>
                    ))}
                    <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuEntrepriseOuvert(false);
                        definirModaleNouvelleEntrepriseOuverte(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      {FR.barreSuperieure.nouvelleEntreprise}
                    </button>
                  </div>
                )}
              </div>

              {/* Menu rapide "+ Nouveau" */}
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => {
                    setMenuNouveauOuvert((o) => !o);
                    setMenuEntrepriseOuvert(false);
                    setNotifOuvertes(false);
                    setMenuProfilOuvert(false);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nouveau</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                </button>

                {menuNouveauOuvert && (
                  <div className="absolute left-0 mt-1.5 w-72 max-h-[75vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-40 grid grid-cols-1 gap-0.5">
                    {(
                      [
                        ['invoice', FR.creationRapide.facture, FileText],
                        ['prefacture', FR.creationRapide.prefacture, FileText],
                        ['quote', FR.creationRapide.devis, BookOpen],
                        ['customer_order', FR.creationRapide.commandeClient, ShoppingCart],
                        ['sales_receipt', FR.creationRapide.recuVente, Receipt],
                        ['payment_in', FR.creationRapide.encaissement, Coins],
                        ['customer_refund', FR.creationRapide.remboursementClient, RotateCcw],
                        ['expense', FR.creationRapide.depense, Receipt],
                        ['bill', FR.creationRapide.factureFournisseur, FileText],
                        ['purchase_order', FR.creationRapide.bonCommande, ShoppingCart],
                        ['batch_entry', FR.creationRapide.saisieLot, Layers],
                        ['recurring_tpl', FR.creationRapide.modeleRecurrent, Repeat],
                        ['customer', FR.creationRapide.client, Users],
                        ['vendor', FR.creationRapide.fournisseur, Building2],
                        ['product', FR.creationRapide.produit, Grid2x2],
                        ['journal', FR.creationRapide.ecriture, Calculator],
                        ['transfer', FR.creationRapide.virement, ArrowLeftRight],
                        ['bank_deposit', FR.creationRapide.depotBancaire, Landmark],
                        ['internal_task', FR.creationRapide.tacheInterne, CheckSquare],
                      ] as const
                    ).map(([cle, libelle, Icone]) => (
                      <button
                        key={cle}
                        type="button"
                        onClick={() => {
                          setMenuNouveauOuvert(false);
                          definirModaleRapide(cle);
                        }}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                      >
                        <Icone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{libelle}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Centre : Recherche globale Ctrl+K */}
          {!estSuperuserSansDossier && (
            <button
              type="button"
              onClick={() => definirRechercheOuverte(true)}
              className="hidden lg:flex items-center gap-2.5 flex-1 max-w-md px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1 text-left">{FR.barreSuperieure.recherchePlaceholder}</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                Ctrl+K
              </kbd>
            </button>
          )}

          {/* Droite : Actions barre supérieure */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!estSuperuserSansDossier && (
              <>
                <button
                  type="button"
                  onClick={() => definirRechercheOuverte(true)}
                  className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Recherche globale"
                >
                  <Search className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => definirAssistantOuvert(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Assistant financier IA"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">{FR.barreSuperieure.assistant}</span>
                </button>
              </>
            )}

            {/* Notifications (alertes entreprise + invitations en attente pour tout utilisateur) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOuvertes((o) => !o);
                  setMenuEntrepriseOuvert(false);
                  setMenuNouveauOuvert(false);
                  setMenuProfilOuvert(false);
                }}
                className="relative p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={FR.barreSuperieure.notifications}
              >
                <Bell className="w-4 h-4" />
                {nbNotifs > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-600 text-white text-[10px] font-mono flex items-center justify-center">
                    {nbNotifs}
                  </span>
                )}
              </button>

              {notifOuvertes && (
                <div className="absolute right-0 mt-1.5 w-80 sm:w-96 max-h-[75vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-3 z-40">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold">
                      Alertes &amp; invitations{nbNotifs > 0 ? ` (${nbNotifs})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOuvertes(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 space-y-2 text-xs">
                    {pendingInvitations.map((inv) => {
                      const cleInv = inv.id || inv.code;
                      const occupe = actionInvitationEnCours === cleInv;
                      return (
                        <div
                          key={cleInv}
                          className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2"
                        >
                          <div className="flex items-start gap-2">
                            <MailPlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                Invitation : {inv.companyName || 'Entreprise ClairLivre'}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                                Rôle proposé : <strong>{inv.role}</strong> · Code{' '}
                                <span className="font-mono">{inv.code}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={occupe}
                              onClick={() => void gererActionInvitation(cleInv, 'refuser')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                            >
                              <X className="w-3 h-3" /> Refuser
                            </button>
                            <button
                              type="button"
                              disabled={occupe}
                              onClick={() => void gererActionInvitation(cleInv, 'accepter')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" /> {occupe ? 'Traitement…' : 'Accepter'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {facturesEnRetard > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOuvertes(false);
                          definirRoute('ventes', 'factures');
                        }}
                        className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <div className="font-semibold text-red-600 dark:text-red-400">
                          {facturesEnRetard} facture(s) en retard de paiement
                        </div>
                        <div className="text-slate-500">Cliquer pour relancer les clients</div>
                      </button>
                    )}
                    {txBancairesEnAttente > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOuvertes(false);
                          definirRoute('banque', 'flux');
                        }}
                        className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <div className="font-semibold text-amber-700 dark:text-amber-400">
                          {txBancairesEnAttente} transactions bancaires à catégoriser
                        </div>
                        <div className="text-slate-500">Ouvrir le flux bancaire</div>
                      </button>
                    )}
                    {taxesEnAttente > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOuvertes(false);
                          definirRoute('taxes');
                        }}
                        className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Déclaration TCA prête à payer
                        </div>
                        <div className="text-slate-500">Consulter l'onglet Taxes &amp; TCA</div>
                      </button>
                    )}
                    {congesEnAttente > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOuvertes(false);
                          definirRoute('paie');
                        }}
                        className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {congesEnAttente} demande(s) de congé en attente
                        </div>
                        <div className="text-slate-500">Ouvrir Paie &amp; Employés</div>
                      </button>
                    )}
                    {nbNotifs === 0 && (
                      <div className="py-4 text-center text-slate-500 dark:text-slate-400">
                        Aucune alerte ni invitation en attente.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={basculerModeSombre}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={workspace.darkMode ? FR.barreSuperieure.modeClair : FR.barreSuperieure.modeSombre}
              aria-label="Changer de thème"
            >
              {workspace.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setMenuProfilOuvert((o) => !o);
                  setMenuEntrepriseOuvert(false);
                  setMenuNouveauOuvert(false);
                  setNotifOuvertes(false);
                }}
                className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                title="Compte connecté et déconnexion"
                aria-label="Compte connecté et déconnexion"
              >
                <AvatarUtilisateur
                  name={nomUtilisateurActif}
                  avatarDataUrl={avatarUtilisateurActif}
                  size="xs"
                />
                <div className="text-left leading-tight hidden xl:block">
                  <div className="text-xs font-semibold truncate max-w-[130px]">
                    {nomUtilisateurActif}
                  </div>
                  <div className="text-[10px] text-slate-500">{currentUserRole}</div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
              </button>

              {menuProfilOuvert && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-40">
                  <div className="px-2.5 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
                    <AvatarUtilisateur
                      name={nomUtilisateurActif}
                      avatarDataUrl={avatarUtilisateurActif}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {nomUtilisateurActif}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{currentUserRole}</div>
                    </div>
                  </div>
                  <div className="pt-1 space-y-0.5">
                    {isSuperuser && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuProfilOuvert(false);
                            definirRoute('admin-plateforme');
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Console plateforme</span>
                        </button>
                        <a
                          href="/admin/"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMenuProfilOuvert(false)}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>Admin Django (/admin/)</span>
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuProfilOuvert(false);
                        definirRoute('profil');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Mon profil &amp; photo</span>
                    </button>
                    {!estSuperuserSansDossier &&
                      peutAccederRoute(currentUserRole, 'utilisateurs', isSuperuser) && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuProfilOuvert(false);
                          definirRoute('utilisateurs');
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>Utilisateurs &amp; audit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuProfilOuvert(false);
                        afficherAccueilPublic(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Page d'accueil publique</span>
                    </button>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuProfilOuvert(false);
                        definirModaleDeconnexionOuverte(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-left cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      <span>Se déconnecter…</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Bannière discrète de quota local ou rappel de sauvegarde hebdomadaire */}
        {!estSuperuserSansDossier && !banniereSauvegardeMasquee && (infoQuota.isWarning || sauvegardeHebdoDue) && (
          <div className="no-print border-b border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-100">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">
                {infoQuota.isWarning
                  ? `Stockage navigateur à ${infoQuota.percentUsed} % de la limite (~5 Mo). Sauvegardez vos données.`
                  : 'Rappel hebdomadaire : exportez une sauvegarde JSON de vos données comptables locales.'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={gererSauvegardeRapide}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Sauvegarder JSON
              </button>
              <button
                type="button"
                onClick={() => setBanniereSauvegardeMasquee(true)}
                className="p-1 rounded text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                aria-label="Masquer le rappel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Bannière d'abonnement (pré-expiration essai, essai expiré, paiement en attente) */}
        {abonnementActif &&
          (alerteEssai.isWarning ||
            abonnementActif.status === 'expire' ||
            abonnementActif.status === 'en_attente_paiement') && (
            <div
              className={`no-print border-b px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                abonnementActif.status === 'expire'
                  ? 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/35 text-red-900 dark:text-red-100'
                  : 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-100'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {abonnementActif.status === 'expire'
                    ? 'Période d’essai ou abonnement expiré — vos données comptables sont conservées.'
                    : abonnementActif.status === 'en_attente_paiement'
                      ? 'Souscription en attente de confirmation de paiement.'
                      : alerteEssai.message}
                </span>
              </div>
              {activeRoute !== 'abonnement' && (
                <button
                  type="button"
                  onClick={() => definirRoute('abonnement')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-slate-200 text-white dark:text-slate-900 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" /> Gérer l'abonnement
                </button>
              )}
            </div>
          )}

        {/* Corps principal */}
        <main className="flex-1 p-4 sm:p-6 pb-24 md:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Navigation inférieure Mobile (< md) */}
      {estSuperuserSansDossier ? (
        <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3">
          <button
            type="button"
            onClick={() => definirRoute('admin-plateforme')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeRoute === 'admin-plateforme'
                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span>Plateforme</span>
          </button>
          <button
            type="button"
            onClick={() => definirRoute('aide')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeRoute === 'aide'
                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <CircleHelp className="w-5 h-5" />
            <span>Aide</span>
          </button>
          <button
            type="button"
            onClick={() => setMenuMobileOuvert(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"
          >
            <Menu className="w-5 h-5" />
            <span>{FR.navigation.plus}</span>
          </button>
        </nav>
      ) : (
        <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
          {(
            [
              ['tableau-de-bord', 'Accueil', LayoutDashboard],
              ['ventes', 'Ventes', TrendingUp],
              ['depenses', 'Dépenses', Receipt],
              ['banque', 'Banque', Landmark],
            ] as const
          ).map(([id, libelle, Icone]) => {
            const actif = activeRoute === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => definirRoute(id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  actif ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icone className="w-5 h-5" />
                <span>{libelle}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuMobileOuvert(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"
          >
            <Menu className="w-5 h-5" />
            <span>{FR.navigation.plus}</span>
          </button>
        </nav>
      )}

      {/* Panneau "Plus" Mobile */}
      {menuMobileOuvert && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end md:hidden">
          <div className="w-80 max-w-full bg-white dark:bg-slate-900 h-full overflow-y-auto overscroll-contain p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                {plateforme.logoDataUrl && (
                  <img
                    src={plateforme.logoDataUrl}
                    alt={plateforme.platformName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-md object-contain bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                  />
                )}
                <span className="font-display font-bold text-base truncate">{plateforme.platformName}</span>
              </div>
              <button
                type="button"
                onClick={() => setMenuMobileOuvert(false)}
                className="p-1.5 rounded-lg text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!estSuperuserSansDossier && (
              <div className="grid grid-cols-2 gap-2">
                <BoutonPrincipal
                  onClick={() => {
                    setMenuMobileOuvert(false);
                    definirModaleRapide('expense');
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> Dépense
                </BoutonPrincipal>
                <BoutonSecondaire
                  onClick={() => {
                    setMenuMobileOuvert(false);
                    definirModaleRapide('invoice');
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> Facture
                </BoutonSecondaire>
              </div>
            )}

            {isSuperuser && (
              <div>
                <div className="text-[11px] font-semibold text-slate-400 mb-1.5">Administration plateforme</div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      definirRoute('admin-plateforme');
                      setMenuMobileOuvert(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      activeRoute === 'admin-plateforme'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Console plateforme</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuMobileOuvert(false);
                      definirModaleNouvelleEntrepriseOuverte(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold text-emerald-700 dark:text-emerald-300"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Créer mon entreprise</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      definirRoute('profil');
                      setMenuMobileOuvert(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      activeRoute === 'profil'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span>Mon profil &amp; photo</span>
                  </button>
                  <a
                    href="/admin/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Django Admin (/admin/)</span>
                  </a>
                </div>
              </div>
            )}

            {!estSuperuserSansDossier &&
              GROUPES_NAVIGATION.map((g) => {
                const itemsAutorises = g.items.filter((item) =>
                  peutAccederRoute(currentUserRole, item.id, isSuperuser)
                );
                if (itemsAutorises.length === 0) return null;
                return (
                  <div key={g.label}>
                    <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{g.label}</div>
                    <div className="space-y-1">
                      {itemsAutorises.map((item) => {
                        const Icone = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              definirRoute(item.id);
                              setMenuMobileOuvert(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                              activeRoute === item.id
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Icone className="w-4 h-4" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

            <div className="pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMenuMobileOuvert(false);
                  afficherAccueilPublic(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Globe className="w-4 h-4" />
                <span>Page d'accueil publique</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuMobileOuvert(false);
                  definirModaleDeconnexionOuverte(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30"
              >
                <LogOut className="w-4 h-4" />
                <span>Se déconnecter</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de création d'entreprise par secteur */}
      <Modale
        open={newCompanyModalOpen}
        onClose={() => {
          if (!creationEntrepriseEnCours) definirModaleNouvelleEntrepriseOuverte(false);
        }}
        title="Créer une nouvelle entreprise"
        subtitle="Les données sont isolées par entreprise avec plan comptable pré-configuré."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={gererCreationEntreprise} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Raison sociale *</label>
            <input
              type="text"
              required
              value={nomNouvelleEnt}
              onChange={(e) => setNomNouvelleEnt(e.target.value)}
              placeholder="Ex : École Nouvelle Horizon"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Secteur d'activité</label>
              <select
                value={secteurNouvelleEnt}
                onChange={(e) => setSecteurNouvelleEnt(e.target.value as ParametresEntreprise['sector'])}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="commerce">Commerce & distribution</option>
                <option value="services">Prestations de services</option>
                <option value="ong">ONG / Association</option>
                <option value="ecole">École / Université</option>
                <option value="construction">Construction / BTP</option>
                <option value="restaurant">Restaurant / Hôtellerie</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Devise principale</label>
              <select
                value={deviseNouvelleEnt}
                onChange={(e) => setDeviseNouvelleEnt(e.target.value as CodeDevise)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="HTG">Gourde (HTG)</option>
                <option value="USD">Dollar US (USD)</option>
                <option value="EUR">Euro (EUR)</option>
                <option value="CAD">Dollar canadien (CAD)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Ville</label>
              <input
                type="text"
                value={villeNouvelleEnt}
                onChange={(e) => setVilleNouvelleEnt(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">NIF / Matricule fiscal</label>
              <input
                type="text"
                value={nifNouvelleEnt}
                onChange={(e) => setNifNouvelleEnt(e.target.value)}
                placeholder="004-000-000-0"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <BoutonSecondaire
              onClick={() => definirModaleNouvelleEntrepriseOuverte(false)}
              disabled={creationEntrepriseEnCours}
            >
              Annuler
            </BoutonSecondaire>
            <BoutonPrincipal type="submit" disabled={creationEntrepriseEnCours}>
              {creationEntrepriseEnCours ? 'Création…' : "Créer l'entreprise"}
            </BoutonPrincipal>
          </div>
        </form>
      </Modale>
    </div>
  );
}
