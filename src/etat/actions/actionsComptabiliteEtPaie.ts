// ============================================================================
// ACTIONS COMPTABILITÉ, IMMOBILISATIONS, PAIE, NOTES DE FRAIS & PROJETS
// ============================================================================

import {
  comptabiliserProvisionNoteFrais,
  comptabiliserRemboursementNoteFrais,
} from '../../moteur/moteurAvance';
import {
  ajouterEcritureScellee,
  ajouterJournalAuditScelle,
  calculerMontantsBulletinPaie,
  comptabiliserAmortissement,
  comptabiliserCessionImmobilisation,
  comptabiliserCyclePaie,
  construireEcritureValidee,
  creerEcritureExtourne,
  identifiantSuivantMoteur,
} from '../../moteur/moteurComptable';
import type {
  BulletinPaie,
  CyclePaie,
  DocumentVente,
  NoteFraisEmploye,
  SaisieTemps,
} from '../../types/comptabilite';
import { verifierAccesFonctionnalite } from '../../services/serviceAbonnement';
import { obtenirDictionnaire, traduire } from '../../traductions';
import { pourcentageDeCentimes } from '../../utilitaires/monnaie';
import type { ContexteActionsMagasin, EtatMagasinApplication } from '../typesMagasin';

type ActionsComptabiliteEtPaie = Pick<
  EtatMagasinApplication,
  | 'enregistrerCompte'
  | 'fusionnerComptes'
  | 'comptabiliserEcritureManuelle'
  | 'extournerEcriture'
  | 'basculerVerrouillagePeriode'
  | 'ajouterImmobilisation'
  | 'executerAmortissementImmobilisation'
  | 'cederImmobilisation'
  | 'enregistrerLigneBudget'
  | 'ajouterEmploye'
  | 'executerPaieMensuelle'
  | 'mettreAJourStatutConge'
  | 'soumettreNoteFrais'
  | 'approuverNoteFrais'
  | 'rembourserNoteFrais'
  | 'refuserNoteFrais'
  | 'ajouterProjet'
  | 'enregistrerTempsPasse'
  | 'facturerTempsEnFacture'
  | 'enregistrerFeuilleTempsHebdo'
  | 'ajouterTacheProjet'
>;

export function creerActionsComptabiliteEtPaie(
  ctx: ContexteActionsMagasin
): ActionsComptabiliteEtPaie {
  return {
    enregistrerCompte: (compte) => {
      ctx.modifierEntrepriseActive((c) => {
        const existe = c.accounts.some((a) => a.id === compte.id);
        return {
          ...c,
          accounts: existe ? c.accounts.map((a) => (a.id === compte.id ? compte : a)) : [...c.accounts, compte],
          auditLogs: ajouterJournalAuditScelle(
            c.auditLogs,
            ctx.creerAudit(
              existe ? 'modification' : 'création',
              'Compte comptable',
              compte.id,
              `${compte.code} ${compte.name}`
            )
          ),
        };
      });
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.compteEnregistre', { code: compte.code }),
        variant: 'succes',
      });
    },

    fusionnerComptes: (sourceId, cibleId) => {
      if (sourceId === cibleId) return;
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const cible = entreprise.accounts.find((a) => a.id === cibleId);
      if (!cible) return;
      const possedeEcritures = entreprise.journalEntries.some((je) =>
        je.lines.some((l) => l.accountId === sourceId)
      );
      if (possedeEcritures) {
        const notifDict = obtenirDictionnaire().notifications;
        etat.afficherNotification({
          title: notifDict.fusionRefuseeImmuabilite,
          description: notifDict.fusionRefuseeDesc,
          variant: 'erreur',
        });
        return;
      }
      ctx.modifierEntrepriseActive((comp) => ({
        ...comp,
        accounts: comp.accounts.filter((a) => a.id !== sourceId),
        auditLogs: ajouterJournalAuditScelle(
          comp.auditLogs,
          ctx.creerAudit('modification', 'Fusion comptes', sourceId, `Fusionné vers ${cible.code}`)
        ),
      }), true);
      etat.afficherNotification({
        title: obtenirDictionnaire().notifications.comptesFusionnesSucces,
        variant: 'succes',
        canUndo: true,
      });
    },

    comptabiliserEcritureManuelle: ({ date, journal, reference, memo, lines }) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      try {
        const je = construireEcritureValidee({
          entryNumber: `${journal}-${date.slice(0, 4)}-${String(entreprise.journalEntries.length + 1).padStart(4, '0')}`,
          date,
          journal,
          reference,
          memo,
          lines,
          sourceType: 'ecriture_manuelle',
          createdBy: etat.currentUserName,
          periods: entreprise.fiscalPeriods,
        });
        ctx.modifierEntrepriseActive((comp) => ({
          ...comp,
          journalEntries: ajouterEcritureScellee(comp.journalEntries, je),
          auditLogs: ajouterJournalAuditScelle(
            comp.auditLogs,
            ctx.creerAudit('création', 'Écriture manuelle', je.id, je.entryNumber, memo)
          ),
        }), true);
        etat.afficherNotification({
          title: traduire('notifications.ecritureValidee', { num: je.entryNumber }),
          variant: 'succes',
          canUndo: true,
        });
        return { ok: true };
      } catch (err) {
        const notifDict = obtenirDictionnaire().notifications;
        const msg = err instanceof Error ? err.message : notifDict.erreurGenerique;
        etat.afficherNotification({
          title: notifDict.ecritureRefusee,
          description: msg,
          variant: 'erreur',
        });
        return { ok: false, error: msg };
      }
    },

    extournerEcriture: (ecritureId, motif) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const orig = entreprise.journalEntries.find((j) => j.id === ecritureId);
      if (!orig) return { ok: false, error: obtenirDictionnaire().notifications.ecritureIntrouvable };
      if (orig.status === 'extournée') {
        return { ok: false, error: obtenirDictionnaire().notifications.ecritureDejaExtournee };
      }
      try {
        const aujourdhui = '2026-11-22';
        const ext = creerEcritureExtourne({
          original: orig,
          reversalDate: aujourdhui,
          entryNumber: `OD-EXT-${String(entreprise.journalEntries.length + 1).padStart(4, '0')}`,
          reason: motif,
          createdBy: etat.currentUserName,
          periods: entreprise.fiscalPeriods,
        });
        ctx.modifierEntrepriseActive((comp) => {
          const maj = comp.journalEntries.map((j) =>
            j.id === ecritureId ? { ...j, status: 'extournée' as const, reversedById: ext.id } : j
          );
          return {
            ...comp,
            journalEntries: ajouterEcritureScellee(maj, ext),
            auditLogs: ajouterJournalAuditScelle(
              comp.auditLogs,
              ctx.creerAudit('extourne', 'Écriture comptable', orig.id, orig.entryNumber, motif)
            ),
          };
        }, true);
        etat.afficherNotification({
          title: traduire('notifications.ecritureExtournee', { num: orig.entryNumber }),
          description: traduire('notifications.contrePassationGeneree', { num: ext.entryNumber }),
          variant: 'info',
          canUndo: true,
        });
        return { ok: true };
      } catch (err) {
        const notifDict = obtenirDictionnaire().notifications;
        const msg = err instanceof Error ? err.message : notifDict.erreurGenerique;
        etat.afficherNotification({
          title: notifDict.extourneImpossible,
          description: msg,
          variant: 'erreur',
        });
        return { ok: false, error: msg };
      }
    },

    basculerVerrouillagePeriode: (periodeId) => {
      const etat = ctx.lireEtat();
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        fiscalPeriods: c.fiscalPeriods.map((p) =>
          p.id === periodeId
            ? {
                ...p,
                isLocked: !p.isLocked,
                lockedAt: !p.isLocked ? new Date().toISOString() : undefined,
                lockedBy: !p.isLocked ? etat.currentUserName : undefined,
              }
            : p
        ),
        auditLogs: ajouterJournalAuditScelle(
          c.auditLogs,
          ctx.creerAudit('verrouillage', 'Période fiscale', periodeId, 'Bascule verrouillage')
        ),
      }));
      etat.afficherNotification({
        title: obtenirDictionnaire().notifications.statutPeriodeMaj,
        variant: 'info',
      });
    },

    ajouterImmobilisation: (immobilisation) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        fixedAssets: [immobilisation, ...c.fixedAssets],
      }));
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.immoAjoutee', { nom: immobilisation.name }),
        variant: 'succes',
      });
    },

    executerAmortissementImmobilisation: (immobilisationId, date) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const immo = entreprise.fixedAssets.find((a) => a.id === immobilisationId);
      if (!immo) return { ok: false, error: obtenirDictionnaire().notifications.immoIntrouvable };
      if (immo.status === 'cédée') {
        return { ok: false, error: obtenirDictionnaire().notifications.immoDejaCedee };
      }
      const amortissable = Math.max(
        0,
        immo.acquisitionCostCents - immo.residualValueCents - immo.accumulatedDepCents
      );
      if (amortissable <= 0) {
        return { ok: false, error: obtenirDictionnaire().notifications.immoTotalementAmortie };
      }
      const mensuel = Math.min(
        amortissable,
        Math.round((immo.acquisitionCostCents - immo.residualValueCents) / (immo.usefulLifeYears * 12))
      );
      try {
        const je = comptabiliserAmortissement({
          asset: immo,
          amountCents: mensuel,
          date,
          accounts: entreprise.accounts,
          periods: entreprise.fiscalPeriods,
          entryNumber: `IM-${date.slice(0, 4)}-${String(entreprise.journalEntries.length + 1).padStart(4, '0')}`,
          createdBy: etat.currentUserName,
        });
        ctx.modifierEntrepriseActive((comp) => ({
          ...comp,
          fixedAssets: comp.fixedAssets.map((a) =>
            a.id === immobilisationId ? { ...a, accumulatedDepCents: a.accumulatedDepCents + mensuel } : a
          ),
          journalEntries: ajouterEcritureScellee(comp.journalEntries, je),
          auditLogs: ajouterJournalAuditScelle(
            comp.auditLogs,
            ctx.creerAudit('validation', 'Amortissement', immo.id, immo.code, `${mensuel} cts`)
          ),
        }), true);
        etat.afficherNotification({
          title: traduire('notifications.amortissementComptabilise', { code: immo.code }),
          variant: 'succes',
          canUndo: true,
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : obtenirDictionnaire().notifications.erreurGenerique,
        };
      }
    },

    cederImmobilisation: ({ assetId, disposalDate, disposalAmountCents, bankAccountId }) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const immo = entreprise.fixedAssets.find((a) => a.id === assetId);
      if (!immo) return { ok: false, error: obtenirDictionnaire().notifications.immoIntrouvable };
      const compteBanque = bankAccountId
        ? entreprise.bankAccounts.find((b) => b.id === bankAccountId)
        : entreprise.bankAccounts[0];
      try {
        const je = comptabiliserCessionImmobilisation({
          asset: immo,
          disposalDate,
          disposalAmountCents,
          bankAccount: compteBanque,
          accounts: entreprise.accounts,
          periods: entreprise.fiscalPeriods,
          entryNumber: `IM-${disposalDate.slice(0, 4)}-${String(entreprise.journalEntries.length + 1).padStart(4, '0')}`,
          createdBy: etat.currentUserName,
        });
        ctx.modifierEntrepriseActive((comp) => ({
          ...comp,
          fixedAssets: comp.fixedAssets.map((a) =>
            a.id === assetId ? { ...a, status: 'cédée', disposalDate, disposalAmountCents } : a
          ),
          journalEntries: ajouterEcritureScellee(comp.journalEntries, je),
          auditLogs: ajouterJournalAuditScelle(
            comp.auditLogs,
            ctx.creerAudit('validation', 'Cession immobilisation', immo.id, immo.code, `Prix : ${disposalAmountCents} cts`)
          ),
        }), true);
        etat.afficherNotification({
          title: traduire('notifications.cessionComptabilisee', { code: immo.code }),
          variant: 'succes',
          canUndo: true,
        });
        return { ok: true };
      } catch (err) {
        const notifDict = obtenirDictionnaire().notifications;
        const msg = err instanceof Error ? err.message : notifDict.erreurGenerique;
        etat.afficherNotification({
          title: notifDict.cessionRefusee,
          description: msg,
          variant: 'erreur',
        });
        return { ok: false, error: msg };
      }
    },

    enregistrerLigneBudget: (ligne) => {
      ctx.modifierEntrepriseActive((c) => {
        const existe = c.budgets.some((b) => b.id === ligne.id);
        return {
          ...c,
          budgets: existe ? c.budgets.map((b) => (b.id === ligne.id ? ligne : b)) : [...c.budgets, ligne],
        };
      });
      ctx.lireEtat().afficherNotification({
        title: obtenirDictionnaire().notifications.budgetEnregistre,
        variant: 'succes',
      });
    },

    ajouterEmploye: (employe) => {
      const etat = ctx.lireEtat();
      const acces = verifierAccesFonctionnalite(
        etat.obtenirEntrepriseActive(),
        etat.workspace.plans,
        'payroll'
      );
      if (!acces.allowed) {
        etat.afficherNotification({
          title: obtenirDictionnaire().notifications.paieReserveePro,
          description: acces.reason,
          variant: 'erreur',
        });
        return;
      }
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        employees: [employe, ...c.employees],
      }));
      etat.afficherNotification({
        title: traduire('notifications.employeAjoute', {
          nom: `${employe.firstName} ${employe.lastName}`,
        }),
        variant: 'succes',
      });
    },

    executerPaieMensuelle: (libellePeriode, datePaiement, payerImmediatement, compteBancaireId) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const acces = verifierAccesFonctionnalite(entreprise, etat.workspace.plans, 'payroll');
      if (!acces.allowed) {
        etat.afficherNotification({
          title: obtenirDictionnaire().notifications.paieVerrouilleeForfait,
          description: acces.reason,
          variant: 'erreur',
        });
        return { ok: false, error: acces.reason };
      }
      const employesActifs = entreprise.employees.filter((e) => e.isActive);
      if (employesActifs.length === 0) {
        return { ok: false, error: obtenirDictionnaire().notifications.aucunEmployeActif };
      }
      const cycleId = identifiantSuivantMoteur('pr');

      const bulletins: BulletinPaie[] = employesActifs.map((emp) =>
        calculerMontantsBulletinPaie({
          payRunId: cycleId,
          employeeId: emp.id,
          employeeName: `${emp.firstName} ${emp.lastName}`,
          periodLabel: libellePeriode,
          baseSalaryCents: emp.baseSalaryCents,
          allowanceCents: emp.transportAllowanceCents,
          status: payerImmediatement ? 'payé' : 'calculé',
          countryPackCode: entreprise.settings.countryPackCode,
          baseCurrency: entreprise.settings.primaryCurrency,
        })
      );

      const pr: CyclePaie = {
        id: cycleId,
        periodLabel: libellePeriode,
        payDate: datePaiement,
        startDate: datePaiement.slice(0, 7) + '-01',
        endDate: datePaiement,
        payslips: bulletins,
        totalGrossCents: bulletins.reduce((s, p) => s + p.grossSalaryCents, 0),
        totalNetCents: bulletins.reduce((s, p) => s + p.netPayableCents, 0),
        totalEmployerCostCents: bulletins.reduce((s, p) => s + p.totalEmployerCostCents, 0),
        status: payerImmediatement ? 'payé' : 'validé',
        bankAccountId: compteBancaireId,
      };

      const compteBanque = compteBancaireId
        ? entreprise.bankAccounts.find((b) => b.id === compteBancaireId)
        : undefined;
      try {
        const je = comptabiliserCyclePaie({
          payRun: pr,
          bankAccount: payerImmediatement ? compteBanque : undefined,
          accounts: entreprise.accounts,
          periods: entreprise.fiscalPeriods,
          entryNumber: `PA-${datePaiement.slice(0, 4)}-${String(entreprise.journalEntries.length + 1).padStart(4, '0')}`,
          createdBy: etat.currentUserName,
          countryPackCode: entreprise.settings.countryPackCode,
        });
        pr.journalEntryId = je.id;
        ctx.modifierEntrepriseActive((comp) => ({
          ...comp,
          payRuns: [pr, ...comp.payRuns],
          journalEntries: ajouterEcritureScellee(comp.journalEntries, je),
          auditLogs: ajouterJournalAuditScelle(
            comp.auditLogs,
            ctx.creerAudit('validation', 'Cycle de paie', pr.id, libellePeriode, `${bulletins.length} bulletins comptabilisés`)
          ),
        }), true);
        etat.afficherNotification({
          title: traduire('notifications.paieComptabilisee', { periode: libellePeriode }),
          variant: 'succes',
          canUndo: true,
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : obtenirDictionnaire().notifications.erreurGenerique,
        };
      }
    },

    mettreAJourStatutConge: (congeId, statut) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        leaveRequests: c.leaveRequests.map((l) => (l.id === congeId ? { ...l, status: statut } : l)),
      }));
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.demandeCongeStatut', {
          statut: traduire(`statuts.${statut}`, statut),
        }),
        variant: 'info',
      });
    },

    soumettreNoteFrais: (note) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const creee: NoteFraisEmploye = {
        ...note,
        id: identifiantSuivantMoteur('ec'),
        number: `NDF-2026-${String((entreprise.expenseClaims || []).length + 16).padStart(3, '0')}`,
        status: 'soumise',
      };
      ctx.modifierEntrepriseActive((comp) => ({
        ...comp,
        expenseClaims: [creee, ...(comp.expenseClaims || [])],
      }));
      etat.afficherNotification({
        title: traduire('notifications.ndfSoumise', { num: creee.number }),
        variant: 'succes',
      });
    },

    approuverNoteFrais: (noteId) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const note = (entreprise.expenseClaims || []).find((x) => x.id === noteId);
      if (!note) return { ok: false, error: obtenirDictionnaire().notifications.ndfIntrouvable };
      try {
        const je = comptabiliserProvisionNoteFrais({
          claim: note,
          accounts: entreprise.accounts,
          taxRates: entreprise.taxRates,
          periods: entreprise.fiscalPeriods,
          entryNumber: `OD-${note.date.slice(0, 4)}-${String(entreprise.journalEntries.length + 1).padStart(4, '0')}`,
          createdBy: etat.currentUserName,
        });
        ctx.modifierEntrepriseActive((comp) => ({
          ...comp,
          expenseClaims: (comp.expenseClaims || []).map((x) =>
            x.id === noteId ? { ...x, status: 'approuvée', accrualEntryId: je.id } : x
          ),
          journalEntries: ajouterEcritureScellee(comp.journalEntries, je),
          auditLogs: ajouterJournalAuditScelle(
            comp.auditLogs,
            ctx.creerAudit('validation', 'Note de frais employé', note.id, note.number)
          ),
        }), true);
        etat.afficherNotification({
          title: traduire('notifications.ndfApprouvee', { num: note.number }),
          variant: 'succes',
          canUndo: true,
        });
        return { ok: true };
      } catch (err) {
        const notifDict = obtenirDictionnaire().notifications;
        const msg = err instanceof Error ? err.message : notifDict.erreurGenerique;
        etat.afficherNotification({
          title: notifDict.approbationRefusee,
          description: msg,
          variant: 'erreur',
        });
        return { ok: false, error: msg };
      }
    },

    rembourserNoteFrais: (noteId, compteBancaireId, date) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const note = (entreprise.expenseClaims || []).find((x) => x.id === noteId);
      const banque = entreprise.bankAccounts.find((b) => b.id === compteBancaireId);
      if (!note || !banque) {
        return { ok: false, error: obtenirDictionnaire().notifications.ndfOuBanqueIntrouvable };
      }
      try {
        const je = comptabiliserRemboursementNoteFrais({
          claim: note,
          bankAccount: banque,
          date,
          accounts: entreprise.accounts,
          periods: entreprise.fiscalPeriods,
          entryNumber: `BQ-${date.slice(0, 4)}-${String(entreprise.journalEntries.length + 1).padStart(4, '0')}`,
          createdBy: etat.currentUserName,
        });
        ctx.modifierEntrepriseActive((comp) => ({
          ...comp,
          expenseClaims: (comp.expenseClaims || []).map((x) =>
            x.id === noteId
              ? {
                  ...x,
                  status: 'remboursée',
                  reimbursementEntryId: je.id,
                  reimbursedBankAccountId: compteBancaireId,
                  reimbursedAt: date,
                }
              : x
          ),
          journalEntries: ajouterEcritureScellee(comp.journalEntries, je),
          auditLogs: ajouterJournalAuditScelle(
            comp.auditLogs,
            ctx.creerAudit('validation', 'Remboursement frais', note.id, note.number)
          ),
        }), true);
        etat.afficherNotification({
          title: traduire('notifications.ndfRemboursee', { num: note.number }),
          variant: 'succes',
          canUndo: true,
        });
        return { ok: true };
      } catch (err) {
        const notifDict = obtenirDictionnaire().notifications;
        const msg = err instanceof Error ? err.message : notifDict.erreurGenerique;
        etat.afficherNotification({
          title: notifDict.remboursementRefuse,
          description: msg,
          variant: 'erreur',
        });
        return { ok: false, error: msg };
      }
    },

    refuserNoteFrais: (noteId) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        expenseClaims: (c.expenseClaims || []).map((x) =>
          x.id === noteId ? { ...x, status: 'refusée' } : x
        ),
      }));
      ctx.lireEtat().afficherNotification({
        title: obtenirDictionnaire().notifications.ndfRefusee,
        variant: 'info',
      });
    },

    ajouterProjet: (projet) => {
      const etat = ctx.lireEtat();
      const acces = verifierAccesFonctionnalite(
        etat.obtenirEntrepriseActive(),
        etat.workspace.plans,
        'projects'
      );
      if (!acces.allowed) {
        etat.afficherNotification({
          title: obtenirDictionnaire().notifications.projetsReservesPro,
          description: acces.reason,
          variant: 'erreur',
        });
        return;
      }
      ctx.modifierEntrepriseActive((c) => ({ ...c, projects: [projet, ...c.projects] }));
      etat.afficherNotification({
        title: traduire('notifications.projetCree', { nom: projet.name }),
        variant: 'succes',
      });
    },

    enregistrerTempsPasse: (saisie) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        timeEntries: [{ ...saisie, id: identifiantSuivantMoteur('te') }, ...c.timeEntries],
      }));
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.heuresEnregistrees', { heures: saisie.hours }),
        variant: 'succes',
      });
    },

    facturerTempsEnFacture: (projetId, saisieIds) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const acces = verifierAccesFonctionnalite(entreprise, etat.workspace.plans, 'projects');
      if (!acces.allowed) {
        etat.afficherNotification({
          title: obtenirDictionnaire().notifications.factuProjetsReserveePro,
          description: acces.reason,
          variant: 'erreur',
        });
        return { ok: false, error: acces.reason };
      }
      const proj = entreprise.projects.find((p) => p.id === projetId);
      if (!proj) return { ok: false, error: obtenirDictionnaire().notifications.projetIntrouvable };
      const saisies = entreprise.timeEntries.filter((t) => saisieIds.includes(t.id) && !t.isBilled);
      if (saisies.length === 0) {
        return { ok: false, error: obtenirDictionnaire().notifications.aucuneHeureFacturable };
      }

      const client = entreprise.customers.find((cu) => cu.id === proj.customerId);
      const compteProduit = entreprise.accounts.find((a) => a.code === '4120') || entreprise.accounts[0];
      const numFacture = `${entreprise.settings.invoicePrefix}-2026-${String(entreprise.salesDocuments.length + 1).padStart(4, '0')}`;
      const lignes = saisies.map((te) => {
        const sub = Math.round(te.hours * te.hourlyRateCents);
        const taxe = pourcentageDeCentimes(sub, 10);
        return {
          id: identifiantSuivantMoteur('sl'),
          description: `${proj.code} — ${te.description} (${te.hours} h)`,
          quantity: te.hours,
          unitPriceCents: te.hourlyRateCents,
          discountPercent: 0,
          taxRateId: 'tax_tca10',
          accountId: compteProduit.id,
          projectId: proj.id,
          subtotalCents: sub,
          taxCents: taxe,
          totalCents: sub + taxe,
        };
      });

      const doc: DocumentVente = {
        id: identifiantSuivantMoteur('inv'),
        type: 'facture',
        number: numFacture,
        customerId: proj.customerId,
        date: '2026-11-22',
        dueDate: '2026-12-22',
        currency: client?.currency || entreprise.settings.primaryCurrency,
        exchangeRate: 1,
        lines: lignes,
        shippingCents: 0,
        depositAppliedCents: 0,
        subtotalCents: lignes.reduce((s, l) => s + l.subtotalCents, 0),
        discountTotalCents: 0,
        taxTotalCents: lignes.reduce((s, l) => s + l.taxCents, 0),
        withholdingCents: 0,
        totalCents: lignes.reduce((s, l) => s + l.totalCents, 0),
        paidCents: 0,
        status: 'envoyée',
        templateStyle: 'moderne',
        shareToken: `pub_${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
      };

      const res = etat.enregistrerDocumentVente(doc, true);
      if (!res.ok) return res;

      ctx.modifierEntrepriseActive((comp) => ({
        ...comp,
        timeEntries: comp.timeEntries.map((te) =>
          saisieIds.includes(te.id) ? { ...te, isBilled: true, invoiceId: doc.id } : te
        ),
      }));
      return { ok: true, invoiceNumber: numFacture };
    },

    enregistrerFeuilleTempsHebdo: ({ projectId, employeeId, entries }) => {
      const etat = ctx.lireEtat();
      const entreprise = etat.obtenirEntrepriseActive();
      const proj = entreprise.projects.find((p) => p.id === projectId);
      const tauxHoraire = proj?.hourlyRateCents || 300_000;
      const saisiesValides = entries.filter((e) => e.hours > 0);
      if (saisiesValides.length === 0) return;

      const creees: SaisieTemps[] = saisiesValides.map((e) => ({
        id: identifiantSuivantMoteur('te'),
        projectId,
        employeeId,
        date: e.date,
        hours: e.hours,
        hourlyRateCents: tauxHoraire,
        description: e.description || 'Feuille de temps hebdomadaire',
        isBillable: e.isBillable,
        isBilled: false,
      }));
      ctx.modifierEntrepriseActive((comp) => ({
        ...comp,
        timeEntries: [...creees, ...comp.timeEntries],
      }));
      const totalHeures = saisiesValides.reduce((s, e) => s + e.hours, 0);
      etat.afficherNotification({
        title: traduire('notifications.feuilleHebdoEnregistree', { heures: totalHeures }),
        variant: 'succes',
      });
    },

    ajouterTacheProjet: (projetId, tache) => {
      ctx.modifierEntrepriseActive((c) => ({
        ...c,
        projects: c.projects.map((p) =>
          p.id === projetId
            ? { ...p, tasks: [...p.tasks, { ...tache, id: identifiantSuivantMoteur('pt') }] }
            : p
        ),
      }));
      ctx.lireEtat().afficherNotification({
        title: traduire('notifications.tacheProjetAjoutee', { titre: tache.title }),
        variant: 'succes',
      });
    },
  };
}
