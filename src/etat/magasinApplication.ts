// ============================================================================
// ÉTAT GLOBAL TYPÉ (ZUSTAND) — CLAIRLIVRE (100 % API, ZÉRO localStorage)
// Assemble les modules d'actions atomiques validées en partie double et
// synchronise toute session et persistance avec l'API REST (/api/v1/...).
// ============================================================================

import { create } from 'zustand';
import { creerEntrepriseDepuisModele } from '../donnees/modelesSectoriels';
import { ajouterJournalAuditScelle, identifiantSuivantMoteur } from '../moteur/moteurComptable';
import { clientApi, definirContexteApi } from '../services/clientApi';
import {
  CONFIG_PLATEFORME_DEFAUT,
  creerEspaceInitial,
  serviceDonnees,
  type InstantaneEspace,
} from '../services/serviceDonnees';
import { obtenirCataloguePlans } from '../services/serviceAbonnement';
import type { ConfigPlateforme } from '../types/comptabilite';
import { creerActionsAchatsEtStocks } from './actions/actionsAchatsEtStocks';
import { creerActionsAutomatisationEtEspace } from './actions/actionsAutomatisationEtEspace';
import { creerActionsBanqueEtTaxes } from './actions/actionsBanqueEtTaxes';
import { creerActionsComptabiliteEtPaie } from './actions/actionsComptabiliteEtPaie';
import { creerActionsVentes } from './actions/actionsVentes';
import {
  construireAudit,
  obtenirRouteInitialeDepuisHash,
  synchroniserClasseModeSombre,
} from './actions/utilitairesMagasin';
import type { ContexteActionsMagasin, EtatMagasinApplication } from './typesMagasin';

export type { EtatMagasinApplication, MessageNotification, TypeModaleRapide } from './typesMagasin';

const espaceInitialMemoire = creerEspaceInitial();
synchroniserClasseModeSombre(espaceInitialMemoire.darkMode);
const entrepriseInitiale = espaceInitialMemoire.companies[espaceInitialMemoire.activeCompanyId];
const utilisateurInitial =
  entrepriseInitiale?.users.find((u) => u.isActive) || entrepriseInitiale?.users[0];

export const utiliserMagasinApplication = create<EtatMagasinApplication>((set, get) => {
  const modifierEntrepriseActive: ContexteActionsMagasin['modifierEntrepriseActive'] = (
    modificateur,
    enregistrerAnnulation = false
  ) => {
    const precedent = get().workspace;
    const active = precedent.companies[precedent.activeCompanyId];
    const entrepriseMaj = modificateur(active);
    const espaceSuivant: InstantaneEspace = {
      ...precedent,
      companies: {
        ...precedent.companies,
        [precedent.activeCompanyId]: entrepriseMaj,
      },
    };
    set({
      workspace: espaceSuivant,
      undoSnapshot: enregistrerAnnulation ? precedent : get().undoSnapshot,
    });
    void serviceDonnees.sauvegarderVersApi(espaceSuivant);
  };

  const contexte: ContexteActionsMagasin = {
    lireEtat: get,
    ecrireEtat: set,
    modifierEntrepriseActive,
    creerAudit: (action, typeEntite, entiteId, libelleEntite, resumeApres, resumeAvant) =>
      construireAudit(get(), action, typeEntite, entiteId, libelleEntite, resumeApres, resumeAvant),
  };

  return {
    workspace: espaceInitialMemoire,
    activeRoute: obtenirRouteInitialeDepuisHash(),
    activeSubTab: null,
    sidebarCollapsed: false,
    searchOpen: false,
    assistantOpen: false,
    onboardingOpen: false,
    quickModal: null,
    publicInvoiceToken: null,
    drillDownAccountId: null,
    isAuthenticated: false,
    apiReady: false,
    viewingPublicLanding: false,
    logoutModalOpen: false,
    newCompanyModalOpen: false,
    pendingPhoneChallenge: null,
    currentUserId: utilisateurInitial?.id || 'usr_1',
    currentUserRole: utilisateurInitial?.role || 'Propriétaire',
    currentUserName: utilisateurInitial?.name || 'Nadège Jean-Louis',
    isSuperuser: false,
    isStaff: false,
    attachedCompaniesCount: 0,
    platformAdminOverview: null,
    platformAdminLoading: false,
    toasts: [],
    undoSnapshot: null,
    subscriptionSummary: null,

    initialiserDepuisApi: async () => {
      try {
        const res = await serviceDonnees.chargerDepuisApi();
        const wsBrut = res.workspace || get().workspace;
        const wsAvecPlans: InstantaneEspace = {
          ...wsBrut,
          plans: obtenirCataloguePlans(wsBrut.plans),
        };
        const wsAvecPlateforme: InstantaneEspace = res.platform
          ? {
              ...wsAvecPlans,
              platform: { ...CONFIG_PLATEFORME_DEFAUT, ...(wsAvecPlans.platform || {}), ...res.platform },
            }
          : wsAvecPlans;
        synchroniserClasseModeSombre(wsAvecPlateforme.darkMode);

        const authentifie = Boolean(res.authenticated);
        const isSuperuser = authentifie && Boolean(res.isSuperuser);
        const isStaff = authentifie && Boolean(res.isStaff);
        const attachedCompaniesCount = authentifie
          ? res.attachedCompaniesCount ??
            Object.values(wsAvecPlateforme.companies || {}).filter((c) =>
              (c.users || []).some((u) => u.id === res.currentUserId)
            ).length
          : 0;
        const estSuperuserSansDossier = isSuperuser && attachedCompaniesCount === 0;

        if (res.sessionToken) {
          definirContexteApi({
            token: res.sessionToken,
            companyId: estSuperuserSansDossier ? null : wsAvecPlateforme.activeCompanyId,
          });
        } else {
          definirContexteApi({
            companyId: estSuperuserSansDossier ? null : wsAvecPlateforme.activeCompanyId,
          });
        }

        const compActive = wsAvecPlateforme.companies[wsAvecPlateforme.activeCompanyId];
        const userActif =
          compActive?.users.find((u) => u.id === res.currentUserId) ||
          compActive?.users.find((u) => u.isActive) ||
          compActive?.users[0];

        const routeActuelle = get().activeRoute;
        const routeInitiale =
          estSuperuserSansDossier && routeActuelle !== 'aide' && routeActuelle !== 'profil'
            ? 'admin-plateforme'
            : routeActuelle;
        if (estSuperuserSansDossier && routeInitiale === 'admin-plateforme' && typeof window !== 'undefined') {
          window.location.hash = '#/admin-plateforme';
        }

        set({
          workspace: wsAvecPlateforme,
          isAuthenticated: authentifie,
          apiReady: true,
          currentUserId: res.currentUserId || userActif?.id || get().currentUserId,
          currentUserName: res.currentUserName || userActif?.name || get().currentUserName,
          currentUserRole: res.currentUserRole || userActif?.role || get().currentUserRole,
          isSuperuser,
          isStaff,
          attachedCompaniesCount,
          activeRoute: routeInitiale,
        });
        if (authentifie) {
          if (estSuperuserSansDossier) {
            void get().chargerApercuPlateformeAdmin();
          } else {
            void get().rafraichirMonAbonnement();
          }
        } else {
          void get().chargerPlansPublics();
        }
      } catch {
        set({ apiReady: true });
      }
    },

    obtenirEntrepriseActive: () => {
      const ws = get().workspace;
      return ws.companies[ws.activeCompanyId];
    },

    obtenirUtilisateurConnecte: () => {
      const etat = get();
      if (etat.isSuperuser && etat.attachedCompaniesCount === 0) {
        return undefined;
      }
      const comp = etat.obtenirEntrepriseActive();
      const uid = etat.currentUserId;
      const trouve = comp?.users.find((u) => u.id === uid);
      if (trouve) return trouve;
      const estSuperuserPlateforme = (etat.workspace.platformSuperusers || []).some(
        (su) => su.id === uid
      );
      if (estSuperuserPlateforme) return undefined;
      return comp?.users.find((u) => u.isActive) || comp?.users[0];
    },

    obtenirConfigPlateforme: (): ConfigPlateforme => {
      return {
        ...CONFIG_PLATEFORME_DEFAUT,
        ...(get().workspace.platform || {}),
      };
    },

    definirRoute: (route, sousOnglet = null) => {
      if (typeof window !== 'undefined') {
        window.location.hash = `#/${route}`;
      }
      set({ activeRoute: route, activeSubTab: sousOnglet });
    },

    definirSousOnglet: (onglet) => set({ activeSubTab: onglet }),
    basculerBarreLaterale: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

    basculerModeSombre: () => {
      const ws = get().workspace;
      const suivant: InstantaneEspace = { ...ws, darkMode: !ws.darkMode };
      synchroniserClasseModeSombre(suivant.darkMode);
      set({ workspace: suivant });
      void serviceDonnees.sauvegarderVersApi(suivant);
    },

    definirRechercheOuverte: (ouverte) => set({ searchOpen: ouverte }),
    definirAssistantOuvert: (ouvert) => set({ assistantOpen: ouvert }),
    definirDemarrageOuvert: (ouvert) => set({ onboardingOpen: ouvert }),
    definirModaleRapide: (modale) => set({ quickModal: modale }),
    definirJetonFacturePublique: (jeton) => set({ publicInvoiceToken: jeton }),
    definirCompteDetailId: (compteId) => set({ drillDownAccountId: compteId }),

    definirRoleUtilisateurActuel: (role, nom) =>
      set((s) => ({
        currentUserRole: role,
        currentUserName:
          nom || (role === 'Comptable externe' ? 'Me Réginald Saint-Cyr (CPA)' : s.currentUserName),
      })),

    changerUtilisateurConnecte: (utilisateurId) => {
      const comp = get().obtenirEntrepriseActive();
      const cible = comp.users.find((u) => u.id === utilisateurId);
      if (!cible) return;
      const maintenant = new Date().toISOString();
      set({
        currentUserId: cible.id,
        currentUserName: cible.name,
        currentUserRole: cible.role,
      });
      modifierEntrepriseActive((c) => ({
        ...c,
        users: c.users.map((u) => (u.id === cible.id ? { ...u, lastLoginAt: maintenant } : u)),
        auditLogs: ajouterJournalAuditScelle(
          c.auditLogs,
          contexte.creerAudit('connexion', 'Session utilisateur', cible.id, cible.name, `Rôle : ${cible.role}`)
        ),
      }));
      get().afficherNotification({
        title: `Session ouverte : ${cible.name}`,
        description: `Rôle actif : ${cible.role}`,
        variant: 'info',
      });
    },

    definirModaleDeconnexionOuverte: (ouverte) => set({ logoutModalOpen: ouverte }),
    definirModaleNouvelleEntrepriseOuverte: (ouverte) => set({ newCompanyModalOpen: ouverte }),

    seConnecterEspace: async (utilisateurId) => {
      try {
        const res = await clientApi.connexionRapide(utilisateurId);
        if (!res.ok || !res.workspace) {
          get().afficherNotification({
            title: 'Connexion API impossible',
            description: res.error || 'Vérifiez la disponibilité du serveur API.',
            variant: 'erreur',
          });
          return;
        }
        const isSuperuser = Boolean(res.isSuperuser);
        const isStaff = Boolean(res.isStaff || res.isSuperuser);
        const attachedCompaniesCount =
          res.attachedCompaniesCount ??
          Object.values(res.workspace.companies || {}).filter((c) =>
            (c.users || []).some((u) => u.id === (res.currentUserId || utilisateurId))
          ).length;
        const estSuperuserSansDossier = isSuperuser && attachedCompaniesCount === 0;
        const comp = res.workspace.companies[res.workspace.activeCompanyId];
        if (res.sessionToken) {
          definirContexteApi({
            token: res.sessionToken,
            companyId: estSuperuserSansDossier ? null : res.workspace.activeCompanyId,
          });
        }
        const nouvelleRoute = estSuperuserSansDossier ? 'admin-plateforme' : 'tableau-de-bord';
        if (typeof window !== 'undefined') {
          window.location.hash = `#/${nouvelleRoute}`;
        }
        set({
          workspace: res.workspace,
          isAuthenticated: true,
          viewingPublicLanding: false,
          logoutModalOpen: false,
          currentUserId: res.currentUserId || get().currentUserId,
          currentUserName: res.currentUserName || get().currentUserName,
          currentUserRole: res.currentUserRole || get().currentUserRole,
          isSuperuser,
          isStaff,
          attachedCompaniesCount,
          activeRoute: nouvelleRoute,
        });
        if (estSuperuserSansDossier) {
          void get().chargerApercuPlateformeAdmin();
        } else {
          void get().rafraichirMonAbonnement();
        }
        get().afficherNotification({
          title: `Bienvenue, ${res.currentUserName || get().currentUserName}`,
          description: estSuperuserSansDossier
            ? 'Console superutilisateur plateforme active'
            : `Espace actif : ${comp?.settings.name || 'ClairLivre'} (API)`,
          variant: 'succes',
        });
      } catch {
        get().afficherNotification({
          title: 'Erreur réseau API',
          description: 'Impossible de joindre le serveur d’authentification.',
          variant: 'erreur',
        });
      }
    },

    connecterParIdentifiants: async ({ identifier, email, password, twoFactorCode }) => {
      try {
        const res = await clientApi.connexionIdentifiants({
          identifier: identifier ?? email ?? '',
          password,
          twoFactorCode,
        });
        if (res.requires2FA) {
          return {
            ok: false,
            requires2FA: true,
            userPreview: res.userPreview,
            error: res.error,
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            error: res.error || 'Identifiants invalides.',
            retryAfterSeconds: res.retryAfterSeconds,
          };
        }
        const ws = res.workspace || (await serviceDonnees.chargerDepuisApi()).workspace || get().workspace;
        const isSuperuser = Boolean(res.isSuperuser);
        const isStaff = Boolean(res.isStaff);
        const attachedCompaniesCount =
          res.attachedCompaniesCount ??
          Object.values(ws.companies || {}).filter((c) =>
            (c.users || []).some((u) => u.id === res.currentUserId)
          ).length;
        const estSuperuserSansDossier = isSuperuser && attachedCompaniesCount === 0;
        const compActive = ws.companies[ws.activeCompanyId];
        const routeCible = estSuperuserSansDossier ? 'admin-plateforme' : 'tableau-de-bord';
        if (estSuperuserSansDossier) {
          definirContexteApi({
            ...(res.sessionToken ? { token: res.sessionToken } : {}),
            companyId: null,
          });
          if (typeof window !== 'undefined') window.location.hash = '#/admin-plateforme';
        } else if (res.sessionToken) {
          definirContexteApi({ token: res.sessionToken, companyId: ws.activeCompanyId });
        }
        set({
          workspace: ws,
          isAuthenticated: true,
          viewingPublicLanding: false,
          logoutModalOpen: false,
          pendingPhoneChallenge: null,
          currentUserId: res.currentUserId || get().currentUserId,
          currentUserName: res.currentUserName || get().currentUserName,
          currentUserRole: res.currentUserRole || get().currentUserRole,
          isSuperuser,
          isStaff,
          attachedCompaniesCount,
          activeRoute: routeCible,
          activeSubTab: null,
        });
        if (estSuperuserSansDossier) {
          void get().chargerApercuPlateformeAdmin();
        } else {
          void get().rafraichirMonAbonnement();
        }
        get().afficherNotification({
          title: `Bienvenue, ${res.currentUserName || get().currentUserName}`,
          description: estSuperuserSansDossier
            ? 'Session superutilisateur ouverte sur la console générale de la plateforme.'
            : `Session API ouverte sur ${compActive?.settings.name || 'ClairLivre'}.`,
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Impossible de contacter le serveur API.' };
      }
    },

    demanderConnexionTelephone: async ({ phone, countryCode, password }) => {
      try {
        const res = await clientApi.demanderConnexionTelephone({ phone, countryCode, password });
        if (!res.ok || !res.challengeId) {
          return {
            ok: false,
            error: res.error || 'Numéro de téléphone ou mot de passe incorrect.',
            retryAfterSeconds: res.retryAfterSeconds,
          };
        }
        const maintenant = Date.now();
        const expiresIn = res.expiresInSeconds || 300;
        const resendIn = res.resendCooldownSeconds || 60;
        set({
          pendingPhoneChallenge: {
            challengeId: res.challengeId,
            maskedPhone: res.maskedPhone || '••••',
            expiresInSeconds: expiresIn,
            resendCooldownSeconds: resendIn,
            expiresAtMs: maintenant + expiresIn * 1000,
            resendAvailableAtMs: maintenant + resendIn * 1000,
          },
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Impossible de contacter le serveur API.' };
      }
    },

    verifierOtpTelephone: async ({ code, challengeId }) => {
      const actif = get().pendingPhoneChallenge;
      const cid = challengeId || actif?.challengeId || '';
      if (!cid) {
        return { ok: false, error: 'Aucune vérification SMS en cours. Recommencez la connexion.' };
      }
      try {
        const res = await clientApi.verifierOtpTelephone({ challengeId: cid, code });
        if (!res.ok) {
          return {
            ok: false,
            error: res.error || 'Code de vérification invalide.',
            retryAfterSeconds: res.retryAfterSeconds,
          };
        }
        const ws = res.workspace || (await serviceDonnees.chargerDepuisApi()).workspace || get().workspace;
        const isSuperuser = Boolean(res.isSuperuser);
        const isStaff = Boolean(res.isStaff);
        const attachedCompaniesCount =
          res.attachedCompaniesCount ??
          Object.values(ws.companies || {}).filter((c) =>
            (c.users || []).some((u) => u.id === res.currentUserId)
          ).length;
        const estSuperuserSansDossier = isSuperuser && attachedCompaniesCount === 0;
        const compActive = ws.companies[ws.activeCompanyId];
        const routeCible = estSuperuserSansDossier ? 'admin-plateforme' : 'tableau-de-bord';
        if (estSuperuserSansDossier) {
          definirContexteApi({ companyId: null });
          if (typeof window !== 'undefined') window.location.hash = '#/admin-plateforme';
        }
        set({
          workspace: ws,
          isAuthenticated: true,
          viewingPublicLanding: false,
          logoutModalOpen: false,
          pendingPhoneChallenge: null,
          currentUserId: res.currentUserId || get().currentUserId,
          currentUserName: res.currentUserName || get().currentUserName,
          currentUserRole: res.currentUserRole || get().currentUserRole,
          isSuperuser,
          isStaff,
          attachedCompaniesCount,
          activeRoute: routeCible,
          activeSubTab: null,
        });
        if (estSuperuserSansDossier) {
          void get().chargerApercuPlateformeAdmin();
        } else {
          void get().rafraichirMonAbonnement();
        }
        get().afficherNotification({
          title: `Bienvenue, ${res.currentUserName || get().currentUserName}`,
          description: estSuperuserSansDossier
            ? 'Connexion par SMS validée sur la console générale de la plateforme.'
            : `Connexion par SMS validée sur ${compActive?.settings.name || 'ClairLivre'}.`,
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la vérification du code SMS.' };
      }
    },

    renvoyerOtpTelephone: async () => {
      const actif = get().pendingPhoneChallenge;
      if (!actif) {
        return { ok: false, error: 'Aucune vérification SMS active.' };
      }
      try {
        const res = await clientApi.renvoyerOtpTelephone({ challengeId: actif.challengeId });
        if (!res.ok || !res.challengeId) {
          return {
            ok: false,
            error: res.error || 'Impossible de renvoyer le code SMS.',
            retryAfterSeconds: res.retryAfterSeconds,
          };
        }
        const maintenant = Date.now();
        const expiresIn = res.expiresInSeconds || 300;
        const resendIn = res.resendCooldownSeconds || 60;
        set({
          pendingPhoneChallenge: {
            challengeId: res.challengeId,
            maskedPhone: res.maskedPhone || actif.maskedPhone,
            expiresInSeconds: expiresIn,
            resendCooldownSeconds: resendIn,
            expiresAtMs: maintenant + expiresIn * 1000,
            resendAvailableAtMs: maintenant + resendIn * 1000,
          },
        });
        get().afficherNotification({
          title: 'Nouveau code SMS envoyé',
          description: `Vérifiez vos SMS au ${res.maskedPhone || actif.maskedPhone}.`,
          variant: 'info',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors du renvoi du code SMS.' };
      }
    },

    annulerDefiOtpTelephone: () => set({ pendingPhoneChallenge: null }),

    demanderVerificationTelephoneProfil: async ({ phone, countryCode }) => {
      try {
        const res = await clientApi.demanderOtpVerificationTelephoneProfil({ phone, countryCode });
        if (res.workspace) {
          set({ workspace: res.workspace });
        }
        if (!res.ok || !res.challengeId) {
          return {
            ok: false,
            error: res.error || "Impossible d'envoyer le code SMS.",
            retryAfterSeconds: res.retryAfterSeconds,
          };
        }
        get().afficherNotification({
          title: 'Code SMS de vérification envoyé',
          description: `Saisissez le code à 6 chiffres reçu au ${res.maskedPhone || ''}.`,
          variant: 'info',
        });
        return {
          ok: true,
          challengeId: res.challengeId,
          maskedPhone: res.maskedPhone,
          phoneE164: res.phoneE164,
          expiresInSeconds: res.expiresInSeconds || 300,
          resendCooldownSeconds: res.resendCooldownSeconds || 60,
        };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la demande de vérification SMS.' };
      }
    },

    confirmerVerificationTelephoneProfil: async ({ challengeId, code }) => {
      try {
        const res = await clientApi.verifierOtpTelephoneProfil({ challengeId, code });
        if (!res.ok) {
          return { ok: false, error: res.error || 'Code de vérification invalide.' };
        }
        if (res.workspace) {
          set({ workspace: res.workspace });
        }
        get().afficherNotification({
          title: 'Numéro de téléphone vérifié',
          description: 'Vous pouvez désormais vous connecter avec votre numéro et votre mot de passe.',
          variant: 'succes',
        });
        return {
          ok: true,
          phoneE164: res.phoneE164,
          phoneVerifiedAt: res.phoneVerifiedAt,
        };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la validation du code SMS.' };
      }
    },

    inscrireNouvelEspace: async (parametres) => {
      try {
        const res = await clientApi.inscriptionEspace(parametres);
        if (!res.ok) {
          return { ok: false, error: res.error || "Impossible de créer l'espace." };
        }
        const ws = res.workspace || (await serviceDonnees.chargerDepuisApi()).workspace || get().workspace;
        const statutSub = res.subscription?.status || ws.companies[ws.activeCompanyId]?.subscription?.status;
        const attentePaiement = Boolean(res.payment) || statutSub === 'en_attente_paiement';
        set({
          workspace: ws,
          isAuthenticated: true,
          viewingPublicLanding: false,
          logoutModalOpen: false,
          currentUserId: res.currentUserId || get().currentUserId,
          currentUserName: res.currentUserName || parametres.fullName,
          currentUserRole: res.currentUserRole || 'Propriétaire',
          activeRoute: attentePaiement ? 'abonnement' : 'tableau-de-bord',
          activeSubTab: null,
          onboardingOpen: !attentePaiement,
        });
        void get().rafraichirMonAbonnement();
        const libellePlan =
          parametres.planCode === 'gratuit_limite' || parametres.planTier === 'gratuit_limite'
            ? 'Gratuit limité'
            : parametres.modality === 'achat' || parametres.planTier === 'pro'
              ? 'Formule Pro PME — Paiement en attente'
              : 'Formule Pro PME — Essai gratuit 30 jours';
        const rappelTel = parametres.phone?.trim()
          ? ' Pensez à vérifier votre numéro par SMS dans Mon profil pour activer la connexion par téléphone.'
          : '';
        get().afficherNotification({
          title: `Espace « ${parametres.companyName} » créé`,
          description: attentePaiement
            ? 'Finalisez la confirmation de paiement pour activer votre Formule Pro PME.'
            : `${libellePlan} · Enregistré via API.${rappelTel}`,
          variant: attentePaiement ? 'info' : 'succes',
        });
        return { ok: true, requiresPayment: attentePaiement, subscriptionStatus: statutSub };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la création de compte API.' };
      }
    },

    accepterInvitation: async (parametres) => {
      try {
        const res = await clientApi.accepterInvitation(parametres);
        if (!res.ok) {
          return { ok: false, error: res.error || "Impossible de valider l'invitation." };
        }
        const ws = res.workspace || (await serviceDonnees.chargerDepuisApi()).workspace || get().workspace;
        const comp = ws.companies[ws.activeCompanyId];
        set({
          workspace: ws,
          isAuthenticated: true,
          viewingPublicLanding: false,
          logoutModalOpen: false,
          currentUserId: res.currentUserId || get().currentUserId,
          currentUserName: res.currentUserName || parametres.fullName,
          currentUserRole: res.currentUserRole || get().currentUserRole,
          activeRoute: 'tableau-de-bord',
          activeSubTab: null,
        });
        void get().rafraichirMonAbonnement();
        const rappelTel = parametres.phone?.trim()
          ? ' Pensez à vérifier votre numéro par SMS dans Mon profil pour activer la connexion par téléphone.'
          : '';
        get().afficherNotification({
          title: `Invitation acceptée : ${comp?.settings.name || 'ClairLivre'}`,
          description: `Accès ${res.currentUserRole || ''} activé via API.${rappelTel}`,
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la validation de l’invitation.' };
      }
    },

    connecterAvecGoogle: async (parametres) => {
      try {
        const res = await clientApi.connexionGoogle(parametres);
        if (res.status === 'onboarding_required') {
          return {
            ok: true,
            status: 'onboarding_required',
            email: res.email,
            name: res.name,
            googleSub: res.googleSub,
            googleIdToken: res.googleIdToken,
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            error: res.error || 'Connexion Google impossible.',
            code: res.code,
            invitedEmail: res.invitedEmail,
            googleEmail: res.googleEmail,
          };
        }
        const ws = res.workspace || (await serviceDonnees.chargerDepuisApi()).workspace || get().workspace;
        const isSuperuser = Boolean(res.isSuperuser);
        const isStaff = Boolean(res.isStaff);
        const attachedCompaniesCount =
          res.attachedCompaniesCount ??
          Object.values(ws.companies || {}).filter((c) =>
            (c.users || []).some((u) => u.id === res.currentUserId)
          ).length;
        const estSuperuserSansDossier = isSuperuser && attachedCompaniesCount === 0;
        const comp = ws.companies[ws.activeCompanyId];
        const statutSub = res.subscription?.status || comp?.subscription?.status;
        const attentePaiement =
          res.mode === 'created' && (Boolean(res.payment) || statutSub === 'en_attente_paiement');
        const routeCible = estSuperuserSansDossier
          ? 'admin-plateforme'
          : attentePaiement
            ? 'abonnement'
            : 'tableau-de-bord';
        if (estSuperuserSansDossier) {
          definirContexteApi({
            ...(res.sessionToken ? { token: res.sessionToken } : {}),
            companyId: null,
          });
          if (typeof window !== 'undefined') window.location.hash = '#/admin-plateforme';
        } else if (res.sessionToken) {
          definirContexteApi({ token: res.sessionToken, companyId: ws.activeCompanyId });
        }
        set({
          workspace: ws,
          isAuthenticated: true,
          viewingPublicLanding: false,
          logoutModalOpen: false,
          currentUserId: res.currentUserId || get().currentUserId,
          currentUserName: res.currentUserName || parametres.fullName || get().currentUserName,
          currentUserRole: res.currentUserRole || get().currentUserRole,
          isSuperuser,
          isStaff,
          attachedCompaniesCount,
          activeRoute: routeCible,
          activeSubTab: null,
          ...(res.mode === 'created' && !attentePaiement ? { onboardingOpen: true } : {}),
        });
        if (estSuperuserSansDossier) {
          void get().chargerApercuPlateformeAdmin();
        } else {
          void get().rafraichirMonAbonnement();
        }
        const rappelTel =
          (res.mode === 'created' || res.mode === 'invitation') && parametres.phone?.trim()
            ? ' Vérifiez votre numéro par SMS dans Mon profil pour activer la connexion par téléphone.'
            : '';
        get().afficherNotification({
          title: `Connecté avec Google (${res.email || parametres.email || ''})`,
          description: estSuperuserSansDossier
            ? 'Session superutilisateur ouverte sur la console générale de la plateforme.'
            : attentePaiement
              ? 'Finalisez la confirmation de paiement pour activer votre Formule Pro PME.'
              : `Dossier actif : ${comp?.settings.name || 'ClairLivre'} (API).${rappelTel}`,
          variant: attentePaiement ? 'info' : 'succes',
        });
        return {
          ok: true,
          status: 'authenticated',
          mode: res.mode,
          requiresPayment: attentePaiement,
        };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la connexion Google API.' };
      }
    },

    chargerPlansPublics: async () => {
      try {
        const res = await clientApi.obtenirPlansAbonnement();
        if (res.ok && res.plans.length > 0) {
          set((s) => ({
            workspace: { ...s.workspace, plans: res.plans },
          }));
          return res.plans;
        }
      } catch {
        // Fallback catalogue actuel
      }
      return obtenirCataloguePlans(get().workspace.plans);
    },

    rafraichirMonAbonnement: async () => {
      try {
        const res = await clientApi.chargerMonAbonnement();
        if (res.ok) {
          set((s) => {
            const comp = s.workspace.companies[s.workspace.activeCompanyId];
            if (!comp) return { subscriptionSummary: res };
            const compMaj = {
              ...comp,
              ...(res.subscription ? { subscription: res.subscription } : {}),
              payments: res.payments || comp.payments || [],
              subscriptionHistory: res.history || comp.subscriptionHistory || [],
            };
            return {
              subscriptionSummary: res,
              workspace: {
                ...s.workspace,
                plans: res.plans && res.plans.length > 0 ? res.plans : s.workspace.plans,
                companies: {
                  ...s.workspace.companies,
                  [s.workspace.activeCompanyId]: compMaj,
                },
              },
            };
          });
          return res;
        }
      } catch {
        // Ignorer en cas d'erreur réseau transitoire
      }
      return null;
    },

    changerForfaitOuFrequence: async (parametres) => {
      try {
        const res = await clientApi.changerAbonnement(parametres);
        if (!res.ok) {
          get().afficherNotification({
            title: "Modification d'abonnement refusée",
            description: res.error || 'Action impossible.',
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        if (res.workspace) {
          set({ workspace: res.workspace });
        }
        await get().rafraichirMonAbonnement();
        get().afficherNotification({
          title: res.requiresPayment ? 'Paiement requis pour activer le forfait' : 'Abonnement mis à jour',
          description: res.requiresPayment
            ? `Transaction ${res.payment?.transactionReference || ''} en attente de confirmation.`
            : `Forfait actuel : ${res.subscription?.planNameSnapshot || parametres.planCode}.`,
          variant: res.requiresPayment ? 'info' : 'succes',
        });
        return { ok: true, requiresPayment: res.requiresPayment, payment: res.payment };
      } catch {
        return { ok: false, error: 'Erreur réseau lors du changement de forfait.' };
      }
    },

    basculerRenouvellementAuto: async (cancel) => {
      try {
        const res = await clientApi.annulerRenouvellementAbonnement(cancel);
        if (!res.ok) {
          get().afficherNotification({
            title: 'Mise à jour du renouvellement impossible',
            description: res.error,
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        if (res.workspace) {
          set({ workspace: res.workspace });
        }
        await get().rafraichirMonAbonnement();
        get().afficherNotification({
          title: cancel ? 'Renouvellement automatique annulé' : 'Renouvellement automatique réactivé',
          description: cancel
            ? "Votre accès reste maintenu jusqu'à la fin de la période en cours."
            : 'Votre abonnement sera renouvelé à la prochaine échéance.',
          variant: 'info',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },

    initierPaiementAbonnementAction: async (parametres) => {
      try {
        const res = await clientApi.initierPaiementAbonnement(parametres);
        if (!res.ok) {
          get().afficherNotification({
            title: 'Initiation du paiement impossible',
            description: res.error,
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        if (res.workspace) {
          set({ workspace: res.workspace });
        }
        await get().rafraichirMonAbonnement();
        get().afficherNotification({
          title: 'Session de paiement créée',
          description: `Référence : ${res.payment?.transactionReference || ''}`,
          variant: 'info',
        });
        return { ok: true, payment: res.payment };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },

    confirmerPaiementDevAction: async (parametres) => {
      try {
        const res = await clientApi.confirmerPaiementDev(parametres);
        if (!res.ok) {
          get().afficherNotification({
            title: 'Confirmation refusée',
            description: res.error,
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        if (res.workspace) {
          set({ workspace: res.workspace });
        }
        await get().rafraichirMonAbonnement();
        get().afficherNotification({
          title:
            parametres.outcome === 'REUSSI'
              ? 'Paiement confirmé — Formule Pro PME activée'
              : 'Paiement marqué en échec',
          description:
            parametres.outcome === 'REUSSI'
              ? 'Toutes les fonctionnalités Pro PME sont maintenant actives.'
              : 'Votre abonnement payant n’a pas été activé.',
          variant: parametres.outcome === 'REUSSI' ? 'succes' : 'erreur',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },

    mettreAJourTarifPlanAction: async (code, partiel) => {
      try {
        const res = await clientApi.mettreAJourPlanAdmin(code, partiel);
        if (!res.ok) {
          get().afficherNotification({
            title: 'Mise à jour du tarif refusée',
            description: res.error,
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        if (res.workspace) {
          set({ workspace: res.workspace });
        } else if (res.plans) {
          set((s) => ({ workspace: { ...s.workspace, plans: res.plans! } }));
        }
        if (get().isSuperuser && get().attachedCompaniesCount === 0) {
          await get().chargerApercuPlateformeAdmin();
        } else {
          await get().rafraichirMonAbonnement();
          if (get().platformAdminOverview) {
            void get().chargerApercuPlateformeAdmin();
          }
        }
        get().afficherNotification({
          title: 'Tarif du forfait enregistré',
          description: 'Les nouveaux montants seront appliqués aux prochains devis et souscriptions.',
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },

    definirMotDePasse: async ({ currentPassword, newPassword }) => {
      try {
        const res = await clientApi.definirMotDePasse({ currentPassword, newPassword });
        if (!res.ok) {
          return { ok: false, error: res.error || 'Impossible de mettre à jour le mot de passe.' };
        }
        if (res.workspace) {
          set({ workspace: res.workspace });
        } else {
          const uid = get().currentUserId;
          modifierEntrepriseActive((c) => ({
            ...c,
            users: c.users.map((u) => (u.id === uid ? { ...u, hasUsablePassword: true } : u)),
          }));
        }
        get().afficherNotification({
          title: 'Mot de passe enregistré',
          description: 'Votre mot de passe de connexion locale est maintenant actif.',
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la mise à jour du mot de passe.' };
      }
    },

    chargerApercuPlateformeAdmin: async () => {
      set({ platformAdminLoading: true });
      try {
        const res = await clientApi.obtenirApercuPlateformeAdmin();
        if (!res.ok || !res.data) {
          set({ platformAdminLoading: false });
          return null;
        }
        const apercu = res.data;
        set((s) => ({
          platformAdminLoading: false,
          platformAdminOverview: apercu,
          workspace: {
            ...s.workspace,
            platform: { ...CONFIG_PLATEFORME_DEFAUT, ...(s.workspace.platform || {}), ...(apercu.platform || {}) },
            plans: apercu.plans?.length ? apercu.plans : s.workspace.plans,
          },
        }));
        return apercu;
      } catch {
        set({ platformAdminLoading: false });
        return null;
      }
    },

    majAbonnementEntreprisePlateforme: async (companyId, payload) => {
      try {
        const res = await clientApi.majAbonnementEntreprisePlateformeAdmin(companyId, payload);
        if (!res.ok) {
          get().afficherNotification({
            title: "Mise à jour de l'abonnement refusée",
            description: res.error,
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        await get().chargerApercuPlateformeAdmin();
        get().afficherNotification({
          title: 'Abonnement entreprise mis à jour',
          description: res.company
            ? `${res.company.name} · ${res.company.subscription?.planNameSnapshot || ''} (${res.company.subscription?.status || ''})`
            : 'Modifications enregistrées.',
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },

    majUtilisateurPlateforme: async (userId, payload) => {
      try {
        const res = await clientApi.majUtilisateurPlateformeAdmin(userId, payload);
        if (!res.ok) {
          get().afficherNotification({
            title: 'Modification du compte refusée',
            description: res.error,
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        await get().chargerApercuPlateformeAdmin();
        get().afficherNotification({
          title: 'Compte utilisateur mis à jour',
          description: res.user ? `${res.user.fullName} (${res.user.email})` : 'Modifications enregistrées.',
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },

    majProfilSuperuserPlateforme: async (payload) => {
      try {
        const res = await clientApi.majProfilSuperuserPlateforme(payload);
        if (!res.ok) {
          get().afficherNotification({
            title: 'Mise à jour du profil refusée',
            description: res.error,
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        set((s) => ({
          ...(res.workspace ? { workspace: res.workspace } : {}),
          ...(res.superuser?.name ? { currentUserName: res.superuser.name } : {}),
        }));
        const message =
          'avatarDataUrl' in payload && Object.keys(payload).length === 1
            ? payload.avatarDataUrl
              ? 'Photo de profil mise à jour.'
              : 'Photo de profil supprimée.'
            : 'Profil superutilisateur mis à jour.';
        get().afficherNotification({
          title: 'Profil superutilisateur enregistré',
          description: message,
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },

    seDeconnecter: async () => {
      const nom = get().currentUserName;
      await clientApi.deconnexion();
      definirContexteApi({ token: null, companyId: null });
      if (typeof window !== 'undefined') {
        window.location.hash = '#/';
      }
      set({
        isAuthenticated: false,
        viewingPublicLanding: false,
        logoutModalOpen: false,
        pendingPhoneChallenge: null,
        searchOpen: false,
        assistantOpen: false,
        quickModal: null,
        isSuperuser: false,
        isStaff: false,
        attachedCompaniesCount: 0,
        platformAdminOverview: null,
        platformAdminLoading: false,
        subscriptionSummary: null,
      });
      get().afficherNotification({
        title: 'Vous êtes déconnecté',
        description: `Session API de ${nom} fermée proprement.`,
        variant: 'info',
      });
    },

    afficherAccueilPublic: (afficher) => set({ viewingPublicLanding: afficher }),

    afficherNotification: (notification) => {
      const id = identifiantSuivantMoteur('toast');
      set((s) => ({ toasts: [...s.toasts.slice(-3), { ...notification, id }] }));
      setTimeout(() => {
        get().fermerNotification(id);
      }, 6000);
    },

    fermerNotification: (id) =>
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    annulerDerniereAction: () => {
      const instantane = get().undoSnapshot;
      if (!instantane) return;
      synchroniserClasseModeSombre(instantane.darkMode);
      set({ workspace: instantane, undoSnapshot: null });
      void serviceDonnees.sauvegarderVersApi(instantane);
      get().afficherNotification({
        title: 'Action annulée',
        description: "L'état précédent a été restauré via l'API.",
        variant: 'info',
      });
    },

    changerEntreprise: (entrepriseId) => {
      const ws = get().workspace;
      if (!ws.companies[entrepriseId]) return;
      const cibleComp = ws.companies[entrepriseId];
      const estSu = get().isSuperuser;
      const uid = get().currentUserId;
      const membreSu = estSu ? cibleComp.users.find((u) => u.id === uid && u.isActive) : undefined;
      if (estSu && !membreSu) {
        get().afficherNotification({
          title: 'Accès isolé',
          description: "Vous n'êtes pas membre comptable de cette entreprise.",
          variant: 'erreur',
        });
        return;
      }
      const suivant = { ...ws, activeCompanyId: entrepriseId };
      const premierUser = membreSu || cibleComp.users.find((u) => u.isActive) || cibleComp.users[0];
      definirContexteApi({ companyId: entrepriseId });
      set({
        workspace: suivant,
        activeRoute: 'tableau-de-bord',
        activeSubTab: null,
        ...(premierUser
          ? {
              currentUserId: estSu ? uid : premierUser.id,
              currentUserName: estSu ? get().currentUserName : premierUser.name,
              currentUserRole: premierUser.role,
            }
          : {}),
      });
      void get().rafraichirMonAbonnement();
      if (!estSu) {
        void serviceDonnees.sauvegarderVersApi(suivant);
      }
      get().afficherNotification({
        title: 'Entreprise active modifiée',
        description: ws.companies[entrepriseId].settings.name,
        variant: 'info',
      });
    },

    creerEntreprise: async (parametres) => {
      try {
        const res = await clientApi.creerEntrepriseServeur(parametres);
        if (!res.ok || !res.workspace || !res.companyId) {
          get().afficherNotification({
            title: "Impossible de créer l'entreprise",
            description: res.error || 'Vérifiez votre connexion au serveur.',
            variant: 'erreur',
          });
          return { ok: false, error: res.error };
        }
        definirContexteApi({ companyId: res.companyId });
        if (typeof window !== 'undefined') {
          window.location.hash = '#/tableau-de-bord';
        }
        const compCreee = res.workspace.companies[res.companyId];
        const membreActuel = compCreee?.users.find((u) => u.id === get().currentUserId);
        set({
          workspace: res.workspace,
          activeRoute: 'tableau-de-bord',
          activeSubTab: null,
          newCompanyModalOpen: false,
          attachedCompaniesCount:
            res.attachedCompaniesCount ?? Math.max(1, get().attachedCompaniesCount),
          ...(membreActuel
            ? {
                currentUserRole: membreActuel.role,
                currentUserName: membreActuel.name,
              }
            : {}),
        });
        void get().rafraichirMonAbonnement();
        if (get().isSuperuser) {
          void get().chargerApercuPlateformeAdmin();
        }
        get().afficherNotification({
          title: 'Nouvelle entreprise créée',
          description: parametres.name,
          variant: 'succes',
        });
        return { ok: true };
      } catch {
        get().afficherNotification({
          title: 'Erreur réseau API',
          description: "Impossible de créer l'entreprise pour le moment.",
          variant: 'erreur',
        });
        return { ok: false, error: 'Erreur réseau.' };
      }
    },

    mettreAJourParametresEntreprise: (partiel) => {
      modifierEntrepriseActive((c) => ({
        ...c,
        settings: { ...c.settings, ...partiel },
        auditLogs: ajouterJournalAuditScelle(
          c.auditLogs,
          contexte.creerAudit(
            'modification',
            'Paramètres entreprise',
            c.settings.id,
            c.settings.name,
            'Mise à jour configuration'
          )
        ),
      }));
      get().afficherNotification({ title: 'Paramètres entreprise enregistrés', variant: 'succes' });
    },

    mettreAJourConfigPlateforme: (partiel) => {
      const ws = get().workspace;
      const actuelle = { ...CONFIG_PLATEFORME_DEFAUT, ...(ws.platform || {}) };
      const maj: ConfigPlateforme = { ...actuelle, ...partiel };
      const suivant: InstantaneEspace = { ...ws, platform: maj };
      const apercuActuel = get().platformAdminOverview;
      set({
        workspace: suivant,
        ...(apercuActuel ? { platformAdminOverview: { ...apercuActuel, platform: maj } } : {}),
      });
      void clientApi.mettreAJourPlateforme(partiel);
      const activeComp = ws.companies[ws.activeCompanyId];
      const estMembreEntrepriseActive = Boolean(
        activeComp && (activeComp.users || []).some((u) => u.id === get().currentUserId)
      );
      if (!(get().isSuperuser && get().attachedCompaniesCount === 0) && estMembreEntrepriseActive) {
        modifierEntrepriseActive((c) => ({
          ...c,
          auditLogs: ajouterJournalAuditScelle(
            c.auditLogs,
            contexte.creerAudit(
              'modification',
              'Paramétrage plateforme',
              'platform',
              maj.platformName,
              'Identité ou paramètres plateforme mis à jour'
            )
          ),
        }));
      }
      get().afficherNotification({
        title: 'Configuration de la plateforme enregistrée',
        description: `${maj.platformName} mis à jour via API.`,
        variant: 'succes',
      });
    },

    reinitialiserConfigPlateforme: () => {
      const ws = get().workspace;
      const maj = { ...CONFIG_PLATEFORME_DEFAUT };
      const suivant: InstantaneEspace = {
        ...ws,
        platform: maj,
      };
      const apercuActuel = get().platformAdminOverview;
      set({
        workspace: suivant,
        ...(apercuActuel ? { platformAdminOverview: { ...apercuActuel, platform: maj } } : {}),
      });
      void clientApi.mettreAJourPlateforme(CONFIG_PLATEFORME_DEFAUT);
      if (!(get().isSuperuser && get().attachedCompaniesCount === 0)) {
        void serviceDonnees.sauvegarderVersApi(suivant);
      }
      get().afficherNotification({
        title: 'Paramètres plateforme rétablis par défaut',
        variant: 'info',
      });
    },

    reinitialiserDonneesDemo: async () => {
      const precedent = get().workspace;
      try {
        const res = await serviceDonnees.reinitialiserViaApi();
        const frais = res.workspace || creerEspaceInitial();
        synchroniserClasseModeSombre(frais.darkMode);
        const compFrais = frais.companies[frais.activeCompanyId];
        const userFrais = compFrais?.users.find((u) => u.isActive) || compFrais?.users[0];
        set({
          workspace: frais,
          undoSnapshot: precedent,
          activeRoute: 'tableau-de-bord',
          ...(userFrais
            ? {
                currentUserId: userFrais.id,
                currentUserName: userFrais.name,
                currentUserRole: userFrais.role,
              }
            : {}),
        });
        get().afficherNotification({
          title: 'Données de démonstration réinitialisées',
          variant: 'info',
          canUndo: true,
        });
      } catch {
        get().afficherNotification({
          title: 'Erreur réseau API',
          description: 'Impossible de réinitialiser les données côté serveur.',
          variant: 'erreur',
        });
      }
    },

    restaurerSauvegardeEspace: (instantane) => {
      synchroniserClasseModeSombre(instantane.darkMode);
      set({ workspace: instantane });
      void serviceDonnees.sauvegarderVersApi(instantane);
      get().afficherNotification({
        title: 'Sauvegarde restaurée avec succès via API',
        variant: 'succes',
      });
    },

    marquerSauvegardeTelechargee: () => {
      const ws = get().workspace;
      const suivant: InstantaneEspace = {
        ...ws,
        lastBackupAt: new Date().toISOString(),
      };
      set({ workspace: suivant });
      void serviceDonnees.sauvegarderVersApi(suivant);
    },

    ...creerActionsVentes(contexte),
    ...creerActionsAchatsEtStocks(contexte),
    ...creerActionsBanqueEtTaxes(contexte),
    ...creerActionsComptabiliteEtPaie(contexte),
    ...creerActionsAutomatisationEtEspace(contexte),
  };
});
