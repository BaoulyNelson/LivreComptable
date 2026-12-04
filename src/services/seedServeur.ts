// ============================================================================
// POINT D'ENTRÉE MÉTIER CÔTÉ SERVEUR — CLAIRLIVRE
// Expose les fonctions de création de données initiales, modèles sectoriels,
// hachage et journal d'audit SHA-256 pour le serveur API Node/Express.
// ============================================================================

export {
  CONFIG_PLATEFORME_DEFAUT,
  creerEspaceInitial,
  migrerInstantaneEspace,
  type InstantaneEspace,
} from './serviceDonnees';
export { creerEntrepriseDepuisModele } from '../donnees/modelesSectoriels';
export {
  ajouterJournalAuditScelle,
  identifiantSuivantMoteur,
} from '../moteur/moteurComptable';
export { hacherMotDePasseLocal } from '../utilitaires/hachage';
export {
  ajouterJoursIso,
  ajouterMoisIso,
  calculerDevisSouscription,
  construireAbonnementLegacyDepuisDossier,
  construirePlansAbonnementParDefaut,
  creerAbonnementInitial,
  evaluerExpirationAbonnement,
  obtenirAlertePreExpiration,
  obtenirCataloguePlans,
  resoudreChoixDepuisLegacy,
  trouverPlanParCode,
  verifierAccesFonctionnalite,
  verifierLimiteUtilisateurs,
} from './serviceAbonnement';
export {
  genererSignatureWebhookHmac,
  obtenirPasserellePaiementServeur,
  PasserelleNonConfigureeAdapter,
  PasserelleWebhookHmacAdapter,
} from './passerellePaiement';
export {
  masquerTelephoneE164,
  normaliserTelephoneE164,
  validerNomUtilisateur,
} from '../utilitaires/telephone';
export {
  calculerPeriodesDynamiques,
  construireContexteAssistantEntreprise,
  determinerPorteeRoleAssistant,
  type ContexteAssistantServeur,
  type DiagnosticsEquilibreAssistant,
  type HistoriqueMessageAssistant,
  type PorteeAssistantRole,
} from './assistantComptableServeur';
export {
  estDeviseValideIso,
  normaliserCodeDevise,
  obtenirDecimalesDevise,
} from '../configuration/devises';
export {
  DEVISES_PAR_DEFAUT_PAR_PAYS,
  FUSEAUX_PAR_DEFAUT_PAR_PAYS,
  listerPacksPays,
  obtenirPackPays,
  resoudrePackPaysPourPays,
} from '../configuration/packsPays';
