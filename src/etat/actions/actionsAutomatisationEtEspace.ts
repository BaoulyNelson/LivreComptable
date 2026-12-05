// ============================================================================
// ACTIONS AUTOMATISATION, ÉTALEMENTS, DOCUMENTS & ESPACE DE TRAVAIL
// ============================================================================

import {
  avancerDateRecurrente,
  comptabiliserEcheanceEtalement,
} from '../../moteur/moteurAvance';
import {
  ajouterEcritureScellee,
  ajouterJournalAuditScelle,
  identifiantSuivantMoteur,
} from '../../moteur/moteurComptable';
import { clientApi } from '../../services/clientApi';
import {
  verifierAccesFonctionnalite,
  verifierLimiteUtilisateurs,
} from '../../services/serviceAbonnement';
import { definirLangueActive, obtenirDictionnaire, traduire } from '../../traductions';
import type {
  DocumentAchat,
  DocumentVente,
  InvitationUtilisateur,
  LigneEcriture,
  PlanificationRapport,
  TacheInterne,
  VueRapportEnregistree,
} from '../../types/comptabilite';
import type { ContexteActionsMagasin, EtatMagasinApplication } from '../typesMagasin';

type ActionsAutomatisationEtEspace = Pick<
  EtatMagasinApplication,
  | 'ajouterPieceJointe'
  | 'supprimerPieceJointeLocal'
  | 'definirRapportsPlanifies'
  | 'basculerIntegration'
  | 'basculerChecklistComptable'
  | 'ajouterCommentaireComptable'
  | 'resoudreCommentaireComptable'
  | 'enregistrerCompteUtilisateur'
  | 'mettreAJourProfilUtilisateur'
  | 'creerInvitationUtilisateur'
  | 'revoquerInvitationUtilisateur'
  | 'enregistrerSuccursale'
  | 'enregistrerEntrepot'
  | 'enregistrerCentreCout'
  | 'enregistrerChampPersonnalise'
  | 'enregistrerModeleRecurrent'
  | 'basculerStatutModeleRecurrent'
  | 'executerModeleRecurrentMaintenant'
  | 'executerTousModelesRecurrentsEchus'
  | 'enregistrerRegleAutomatisation'
  | 'basculerRegleAutomatisation'
  | 'creerCalendrierEtalement'
  | 'comptabiliserTrancheEtalement'
  | 'enregistrerVueRapport'
  | 'supprimerVueRapport'
  | 'enregistrerTacheInterne'
  | 'basculerStatutTacheInterne'
  | 'supprimerTacheInterne'
>;

export function creerActionsAutomatisationEtEspace(
  ctx: ContexteActionsMagasin
): ActionsAutomatisationEtEspace {
  return {
    ajouterPieceJointe: (piece) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        attachments: [piece, ...(c.attachments || []).filter((a) => a.id !== piece.id)],
      }));
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.pieceJointeAjoutee', { nom: piece.fileName }),
        variant: 'succes',
      });
    },

    supprimerPieceJointeLocal: (pieceId) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        attachments: (c.attachments || []).filter((a) => a.id !== pieceId),
      }));
    },

    definirRapportsPlanifies: (schedules: PlanificationRapport[]) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        reportSchedules: schedules,
      }));
    },

    basculerIntegration: (id) => {
      const notifDict = obtenirDictionnaire().notifications;
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        integrations: c.integrations.map((intg) =>
          intg.id === id
            ? {
                ...intg,
                status: intg.status === 'connectée' ? 'déconnectée' : 'connectée',
                lastSyncAt: new Date().toISOString(),
                syncLogs: [
                  {
                    date: new Date().toISOString(),
                    message:
                      intg.status === 'connectée'
                        ? notifDict.integrationDeconnecteeSim
                        : notifDict.integrationConnecteeSim,
                    status: 'info',
                  },
                  ...intg.syncLogs,
                ],
              }
            : intg
        ),
      }));
      ctx.lireEtat().afficherNotification({
        title: notifDict.etatIntegrationMaj,
        variant: 'info',
      });
    },

    basculerChecklistComptable: (id) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        accountantChecklist: c.accountantChecklist.map((item) =>
          item.id === id ? { ...item, isCompleted: !item.isCompleted } : item
        ),
      }));
    },

    ajouterCommentaireComptable: (commentaire) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        accountantComments: [
          {
            ...commentaire,
            id: identifiantSuivantMoteur('acm'),
            createdAt: new Date().toISOString(),
            isResolved: false,
          },
          ...c.accountantComments,
        ],
      }));
      ctx.lireEtat().afficherNotification({
        title: obtenirDictionnaire().notifications.commentaireComptableAjoute,
        variant: 'succes',
      });
    },

    resoudreCommentaireComptable: (id) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        accountantComments: c.accountantComments.map((cm) =>
          cm.id === id ? { ...cm, isResolved: !cm.isResolved } : cm
        ),
      }));
    },

    enregistrerCompteUtilisateur: (utilisateur) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const existeAvant = entreprise.users.some((u) => u.id === utilisateur.id);
      if (!existeAvant && utilisateur.isActive) {
        const controle = verifierLimiteUtilisateurs(entreprise, etat.workspace.plans);
        if (!controle.allowed) {
          etat.afficherNotification({
            title: obtenirDictionnaire().notifications.limiteUtilisateursAtteinte,
            description: controle.reason,
            variant: 'erreur',
          });
          return;
        }
      }
      ctx.modifierEntrepriseActive((c) => {
        const existe = c.users.some((u) => u.id === utilisateur.id);
        return {
          ...c,
          users: existe
            ? c.users.map((u) => (u.id === utilisateur.id ? utilisateur : u))
            : [...c.users, utilisateur],
          auditLogs: ajouterJournalAuditScelle(
            c.auditLogs,
            ctx.creerAudit(
              existe ? 'modification' : 'création',
              'Utilisateur',
              utilisateur.id,
              utilisateur.name,
              `Rôle : ${utilisateur.role}`
            )
          ),
        };
      });
      if (utilisateur.id === ctx.lireEtat().currentUserId) {
        ctx.ecrireEtat({
          currentUserName: utilisateur.name,
          currentUserRole: utilisateur.role,
        });
      }
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.utilisateurEnregistre', { nom: utilisateur.name }),
        variant: 'succes',
      });
    },

    mettreAJourProfilUtilisateur: (utilisateurId, modifs) => {
      let nomMisAJour = '';
      ctx.modifierEntrepriseActive((c) => {
        const cible = c.users.find((u) => u.id === utilisateurId);
        if (!cible) return c;
        const telephoneModifie =
          ('phoneE164' in modifs && modifs.phoneE164 !== cible.phoneE164) ||
          ('phone' in modifs && modifs.phone !== cible.phone);
        const reinitialiserVerif = telephoneModifie && modifs.phoneVerified !== true;
        const maj = {
          ...cible,
          ...modifs,
          ...(reinitialiserVerif ? { phoneVerified: false, phoneVerifiedAt: undefined } : {}),
        };
        nomMisAJour = maj.name;
        const detail =
          'passwordHash' in modifs && Object.keys(modifs).length === 1
            ? 'Mot de passe de connexion locale mis à jour'
            : 'avatarDataUrl' in modifs && Object.keys(modifs).length === 1
              ? modifs.avatarDataUrl
                ? 'Photo de profil mise à jour'
                : 'Photo de profil supprimée'
              : 'Profil utilisateur mis à jour';
        return {
          ...c,
          users: c.users.map((u) => (u.id === utilisateurId ? maj : u)),
          auditLogs: ajouterJournalAuditScelle(
            c.auditLogs,
            ctx.creerAudit('modification', 'Profil utilisateur', maj.id, maj.name, detail)
          ),
        };
      });
      if (utilisateurId === ctx.lireEtat().currentUserId) {
        if (modifs.name) {
          ctx.ecrireEtat({ currentUserName: modifs.name });
        }
        if (modifs.preferredLanguage) {
          definirLangueActive(modifs.preferredLanguage);
        }
      }
      if (nomMisAJour) {
        ctx.lireEtat().afficherNotification({
          title: obtenirDictionnaire().notifications.profilMisAJour,
          description: traduire('notifications.modifsPourNom', { nom: nomMisAJour }),
          variant: 'succes',
        });
      }
    },

    creerInvitationUtilisateur: ({ recipientName, email, role }) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const notifDict = obtenirDictionnaire().notifications;
      const controleLimite = verifierLimiteUtilisateurs(entreprise, etat.workspace.plans);
      if (!controleLimite.allowed) {
        const error = controleLimite.reason || notifDict.limiteAtteinteForfaitActuel;
        etat.afficherNotification({
          title: notifDict.forfaitLimite1User,
          description: error,
          variant: 'erreur',
        });
        return { ok: false, error };
      }
      const nomNet = recipientName.trim();
      const emailNet = email.trim().toLowerCase();
      if (!nomNet || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNet)) {
        const error = notifDict.invitationInvalideReq;
        etat.afficherNotification({
          title: notifDict.invitationInvalide,
          description: error,
          variant: 'erreur',
        });
        return { ok: false, error };
      }

      const utilisateurExistant = entreprise.users.some(
        (u) => u.email.trim().toLowerCase() === emailNet && u.isActive
      );
      if (utilisateurExistant) {
        const error = traduire('notifications.membreDejaActif', { email: emailNet });
        etat.afficherNotification({
          title: notifDict.compteDejaMembre,
          description: error,
          variant: 'erreur',
        });
        return { ok: false, error };
      }

      const invitationEnAttente = (entreprise.invitations || []).some(
        (inv) => inv.email.trim().toLowerCase() === emailNet && inv.status === 'en_attente'
      );
      if (invitationEnAttente) {
        const error = traduire('notifications.invitationDejaAttente', { email: emailNet });
        etat.afficherNotification({
          title: notifDict.invitationDejaEmise,
          description: error,
          variant: 'erreur',
        });
        return { ok: false, error };
      }

      const maintenant = new Date();
      const expiration = new Date(maintenant.getTime() + 30 * 24 * 60 * 60 * 1000);
      const suffixeAlea = Math.random().toString(36).slice(2, 6).toUpperCase();
      const horodatageCode = Date.now().toString(36).slice(-4).toUpperCase();
      const invitation: InvitationUtilisateur = {
        id: identifiantSuivantMoteur('inv'),
        code: `INV-${suffixeAlea}-${horodatageCode}`,
        email: emailNet,
        recipientName: nomNet,
        role,
        companyId: entreprise.settings.id,
        companyName: entreprise.settings.name,
        invitedByName: etat.currentUserName,
        createdAt: maintenant.toISOString(),
        expiresAt: expiration.toISOString(),
        status: 'en_attente',
      };

      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        invitations: [invitation, ...(c.invitations || [])],
        auditLogs: ajouterJournalAuditScelle(
          c.auditLogs,
          ctx.creerAudit(
            'création',
            'Invitation collaborateur',
            invitation.id,
            invitation.code,
            `${nomNet} (${emailNet}) · Rôle : ${role}`
          )
        ),
      }));

      if (etat.isAuthenticated) {
        void clientApi.creerInvitationServeur({
          id: invitation.id,
          code: invitation.code,
          email: invitation.email,
          recipientName: invitation.recipientName,
          role: invitation.role,
          expiresAt: invitation.expiresAt,
        });
      }

      etat.afficherNotification({
        title: traduire('notifications.invitationCreee', { code: invitation.code }),
        description: traduire('notifications.invitationCreeeDesc', {
          nom: nomNet,
          entreprise: entreprise.settings.name,
        }),
        variant: 'succes',
      });
      return { ok: true, invitation };
    },

    revoquerInvitationUtilisateur: (invitationId) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const cible = (entreprise.invitations || []).find((i) => i.id === invitationId);
      if (!cible || cible.status !== 'en_attente') return;
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        invitations: (c.invitations || []).map((inv) =>
          inv.id === invitationId ? { ...inv, status: 'révoquée' } : inv
        ),
        auditLogs: ajouterJournalAuditScelle(
          c.auditLogs,
          ctx.creerAudit(
            'modification',
            'Invitation collaborateur',
            cible.id,
            cible.code,
            `Invitation révoquée pour ${cible.email}`
          )
        ),
      }));
      if (etat.isAuthenticated) {
        void clientApi.revoquerInvitationServeur(invitationId);
      }
      etat.afficherNotification({
        title: traduire('notifications.invitationRevoquee', { code: cible.code }),
        variant: 'info',
      });
    },

    enregistrerSuccursale: (etablissement) => {
      ctx.modifierEntrepriseActive((c) => {
        const existe = (c.locations || []).some((x) => x.id === etablissement.id);
        return {
          ...c,
          locations: existe
            ? c.locations.map((x) => (x.id === etablissement.id ? etablissement : x))
            : [...(c.locations || []), etablissement],
        };
      });
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.succursaleEnregistree', { nom: etablissement.name }),
        variant: 'succes',
      });
    },

    enregistrerEntrepot: (entrepot) => {
      ctx.modifierEntrepriseActive((c) => {
        const existe = (c.warehouses || []).some((x) => x.id === entrepot.id);
        return {
          ...c,
          warehouses: existe
            ? c.warehouses.map((x) => (x.id === entrepot.id ? entrepot : x))
            : [...(c.warehouses || []), entrepot],
        };
      });
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.entrepotEnregistre', { nom: entrepot.name }),
        variant: 'succes',
      });
    },

    enregistrerCentreCout: (centreCout) => {
      ctx.modifierEntrepriseActive((c) => {
        const existe = c.costCenters.some((x) => x.id === centreCout.id);
        return {
          ...c,
          costCenters: existe
            ? c.costCenters.map((x) => (x.id === centreCout.id ? centreCout : x))
            : [...c.costCenters, centreCout],
        };
      });
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.centreCoutEnregistre', { nom: centreCout.name }),
        variant: 'succes',
      });
    },

    enregistrerChampPersonnalise: (champ) => {
      ctx.modifierEntrepriseActive((c) => {
        const existe = (c.customFieldDefs || []).some((x) => x.id === champ.id);
        return {
          ...c,
          customFieldDefs: existe
            ? c.customFieldDefs.map((x) => (x.id === champ.id ? champ : x))
            : [...(c.customFieldDefs || []), champ],
        };
      });
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.champPersoEnregistre', { label: champ.label }),
        variant: 'succes',
      });
    },

    enregistrerModeleRecurrent: (modele) => {
      ctx.modifierEntrepriseActive((c) => {
        const existe = (c.recurringTemplates || []).some((r) => r.id === modele.id);
        return {
          ...c,
          recurringTemplates: existe
            ? c.recurringTemplates.map((r) => (r.id === modele.id ? modele : r))
            : [modele, ...(c.recurringTemplates || [])],
          auditLogs: ajouterJournalAuditScelle(
            c.auditLogs,
            ctx.creerAudit(existe ? 'modification' : 'création', 'Modèle récurrent', modele.id, modele.name)
          ),
        };
      });
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.modeleRecurrentEnregistre', { nom: modele.name }),
        variant: 'succes',
      });
    },

    basculerStatutModeleRecurrent: (id) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        recurringTemplates: (c.recurringTemplates || []).map((r) =>
          r.id === id ? { ...r, status: r.status === 'actif' ? 'en_pause' : 'actif' } : r
        ),
      }));
    },

    executerModeleRecurrentMaintenant: (id, dateExecution) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const acces = verifierAccesFonctionnalite(entreprise, etat.workspace.plans, 'automation');
      if (!acces.allowed) {
        etat.afficherNotification({
          title: obtenirDictionnaire().notifications.fonctionProRequise,
          description: acces.reason,
          variant: 'erreur',
        });
        return { ok: false, error: acces.reason };
      }
      const tpl = (entreprise.recurringTemplates || []).find((r) => r.id === id);
      if (!tpl) {
        return { ok: false, error: obtenirDictionnaire().notifications.modeleRecurrentIntrouvable };
      }
      const dateAUtiliser = dateExecution || tpl.nextRunDate || '2026-11-22';

      if (tpl.docCategory === 'facture') {
        const num = `${entreprise.settings.invoicePrefix}-REC-${String(entreprise.salesDocuments.length + 1).padStart(4, '0')}`;
        const sub = tpl.lines.reduce((s, l) => s + l.subtotalCents, 0);
        const taxe = tpl.lines.reduce((s, l) => s + l.taxCents, 0);
        const tot = tpl.lines.reduce((s, l) => s + l.totalCents, 0);
        const doc: DocumentVente = {
          id: identifiantSuivantMoteur('inv'),
          type: 'facture',
          number: num,
          customerId: tpl.contactId || entreprise.customers[0]?.id || '',
          date: dateAUtiliser,
          dueDate: avancerDateRecurrente(dateAUtiliser, 'mensuel'),
          currency: tpl.currency,
          exchangeRate: tpl.exchangeRate || 1,
          lines: tpl.lines.map((l) => ({ ...l, id: identifiantSuivantMoteur('sl') })),
          shippingCents: 0,
          depositAppliedCents: 0,
          subtotalCents: sub,
          discountTotalCents: 0,
          taxTotalCents: taxe,
          withholdingCents: 0,
          totalCents: tot,
          paidCents: 0,
          status: 'envoyée',
          notes: `${tpl.memo} (Généré depuis modèle récurrent : ${tpl.name})`,
          templateStyle: 'moderne',
          shareToken: `pub_${Date.now().toString(36)}`,
          createdAt: new Date().toISOString(),
        };
        const res = etat.enregistrerDocumentVente(doc, true);
        if (!res.ok) return res;
      } else if (tpl.docCategory === 'depense' || tpl.docCategory === 'facture_fournisseur') {
        const estDepense = tpl.docCategory === 'depense';
        const num = `${estDepense ? 'DEP' : entreprise.settings.billPrefix}-REC-${String(entreprise.purchaseDocuments.length + 1).padStart(4, '0')}`;
        const sub = tpl.lines.reduce((s, l) => s + l.subtotalCents, 0);
        const taxe = tpl.lines.reduce((s, l) => s + l.taxCents, 0);
        const tot = tpl.lines.reduce((s, l) => s + l.totalCents, 0);
        const pdoc: DocumentAchat = {
          id: identifiantSuivantMoteur(estDepense ? 'exp' : 'bill'),
          type: estDepense ? 'depense' : 'facture_fournisseur',
          number: num,
          vendorId: tpl.contactId || entreprise.vendors[0]?.id || '',
          date: dateAUtiliser,
          dueDate: estDepense ? dateAUtiliser : avancerDateRecurrente(dateAUtiliser, 'mensuel'),
          currency: tpl.currency,
          exchangeRate: tpl.exchangeRate || 1,
          paymentMethod: estDepense ? 'virement' : undefined,
          bankAccountId: estDepense ? tpl.bankAccountId || entreprise.bankAccounts[0]?.id : undefined,
          lines: tpl.lines.map((l) => ({ ...l, id: identifiantSuivantMoteur('pl') })),
          subtotalCents: sub,
          taxTotalCents: taxe,
          withholdingCents: 0,
          totalCents: tot,
          paidCents: estDepense ? tot : 0,
          status: estDepense ? 'payée' : 'approuvée',
          notes: `${tpl.memo} (Récurrence : ${tpl.name})`,
          createdAt: new Date().toISOString(),
        };
        const res = etat.enregistrerDocumentAchat(pdoc, true);
        if (!res.ok) return res;
      } else if (tpl.docCategory === 'ecriture' && tpl.journalLines && tpl.journalLines.length >= 2) {
        const jLines: LigneEcriture[] = tpl.journalLines.map((jl) => {
          const acc = entreprise.accounts.find((a) => a.id === jl.accountId) || entreprise.accounts[0];
          return {
            id: identifiantSuivantMoteur('jl'),
            accountId: acc.id,
            accountCode: acc.code,
            accountName: acc.name,
            description: jl.description,
            debitCents: jl.debitCents,
            creditCents: jl.creditCents,
            currency: tpl.currency || entreprise.settings.primaryCurrency,
          };
        });
        const res = etat.comptabiliserEcritureManuelle({
          date: dateAUtiliser,
          journal: 'OD',
          reference: `REC-${tpl.id.slice(-4)}`,
          memo: tpl.memo || tpl.name,
          lines: jLines,
        });
        if (!res.ok) return res;
      }

      const prochaineDate = avancerDateRecurrente(dateAUtiliser, tpl.frequency);
      ctx.modifierEntrepriseActive((comp) => ({
        ...comp,
        recurringTemplates: (comp.recurringTemplates || []).map((r) =>
          r.id === id
            ? {
                ...r,
                nextRunDate: prochaineDate,
                occurrencesGenerated: r.occurrencesGenerated + 1,
                lastRunAt: dateAUtiliser,
                status: r.endDate && prochaineDate > r.endDate ? 'terminé' : r.status,
              }
            : r
        ),
      }));
      return { ok: true };
    },

    executerTousModelesRecurrentsEchus: (dateReference = '2026-11-22') => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const echus = (entreprise.recurringTemplates || []).filter(
        (r) => r.status === 'actif' && r.nextRunDate <= dateReference
      );
      let compteurGenerees = 0;
      for (const tpl of echus) {
        const res = etat.executerModeleRecurrentMaintenant(tpl.id, tpl.nextRunDate);
        if (res.ok) compteurGenerees += 1;
      }
      if (compteurGenerees > 0) {
        etat.afficherNotification({
          title: traduire('notifications.operationsRecurrentesGenerees', { count: compteurGenerees }),
          variant: 'succes',
        });
      } else {
        etat.afficherNotification({
          title: obtenirDictionnaire().notifications.aucuneEcheanceRecurrente,
          variant: 'info',
        });
      }
      return { generatedCount: compteurGenerees };
    },

    enregistrerRegleAutomatisation: (regle) => {
      ctx.modifierEntrepriseActive((c) => {
        const existe = (c.workflowRules || []).some((x) => x.id === regle.id);
        return {
          ...c,
          workflowRules: existe
            ? c.workflowRules.map((x) => (x.id === regle.id ? regle : x))
            : [...(c.workflowRules || []), regle],
        };
      });
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.regleAutoEnregistree', { nom: regle.name }),
        variant: 'succes',
      });
    },

    basculerRegleAutomatisation: (id) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        workflowRules: (c.workflowRules || []).map((w) =>
          w.id === id ? { ...w, isActive: !w.isActive } : w
        ),
      }));
    },

    creerCalendrierEtalement: (calendrier) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        deferredSchedules: [calendrier, ...(c.deferredSchedules || [])],
      }));
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.echeancierEtalementCree', { code: calendrier.code }),
        variant: 'succes',
      });
    },

    comptabiliserTrancheEtalement: (calendrierId, indiceTranche) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const cal = (entreprise.deferredSchedules || []).find((s) => s.id === calendrierId);
      if (!cal) return { ok: false, error: obtenirDictionnaire().notifications.echeancierIntrouvable };
      try {
        const je = comptabiliserEcheanceEtalement({
          schedule: cal,
          installmentIndex: indiceTranche,
          accounts: entreprise.accounts,
          periods: entreprise.fiscalPeriods,
          entryNumber: `OD-${String(entreprise.journalEntries.length + 1).padStart(4, '0')}`,
          createdBy: etat.currentUserName,
        });
        ctx.modifierEntrepriseActive((comp) => ({
          ...comp,
          deferredSchedules: (comp.deferredSchedules || []).map((s) => {
            if (s.id !== calendrierId) return s;
            const echeancesMaj = s.installments.map((inst) =>
              inst.index === indiceTranche ? { ...inst, posted: true, journalEntryId: je.id } : inst
            );
            const toutComptabilise = echeancesMaj.every((i) => i.posted);
            return {
              ...s,
              installments: echeancesMaj,
              status: toutComptabilise ? 'terminé' : 'en_cours',
            };
          }),
          journalEntries: ajouterEcritureScellee(comp.journalEntries, je),
          auditLogs: ajouterJournalAuditScelle(
            comp.auditLogs,
            ctx.creerAudit('validation', 'Étalement différé', cal.id, `${cal.code} #${indiceTranche}`)
          ),
        }), true);
        etat.afficherNotification({
          title: traduire('notifications.trancheEtalementComptabilisee', {
            index: indiceTranche,
            total: cal.monthsCount,
          }),
          variant: 'succes',
          canUndo: true,
        });
        return { ok: true };
      } catch (err) {
        const notifDict = obtenirDictionnaire().notifications;
        const msg = err instanceof Error ? err.message : notifDict.erreurGenerique;
        etat.afficherNotification({
          title: notifDict.etalementRefuse,
          description: msg,
          variant: 'erreur',
        });
        return { ok: false, error: msg };
      }
    },

    enregistrerVueRapport: (vue) => {
      const creee: VueRapportEnregistree = {
        ...vue,
        id: identifiantSuivantMoteur('rep'),
        createdAt: new Date().toISOString(),
      };
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        savedReports: [creee, ...(c.savedReports || [])],
      }));
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.vueRapportMemorisee', { nom: vue.name }),
        variant: 'succes',
      });
    },

    supprimerVueRapport: (id) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        savedReports: (c.savedReports || []).filter((r) => r.id !== id),
      }));
    },

    enregistrerTacheInterne: (tache: TacheInterne) => {
      ctx.modifierEntrepriseActive((c) => {
        const liste = c.internalTasks || [];
        const existe = liste.some((t) => t.id === tache.id);
        return {
          ...c,
          internalTasks: existe ? liste.map((t) => (t.id === tache.id ? tache : t)) : [tache, ...liste],
        };
      });
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.tacheInterneEnregistree', { titre: tache.title }),
        variant: 'succes',
      });
    },

    basculerStatutTacheInterne: (tacheId: string) => {
      const ordre: TacheInterne['status'][] = ['à_faire', 'en_cours', 'terminée'];
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        internalTasks: (c.internalTasks || []).map((t) => {
          if (t.id !== tacheId) return t;
          const idx = ordre.indexOf(t.status);
          return { ...t, status: ordre[(idx + 1) % ordre.length] };
        }),
      }));
    },

    supprimerTacheInterne: (tacheId: string) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        internalTasks: (c.internalTasks || []).filter((t) => t.id !== tacheId),
      }));
    },
  };
}
