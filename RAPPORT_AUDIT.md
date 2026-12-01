# Rapport d'Audit Fonctionnel, Technique et Comptable — ClairLivre

**Périmètre audité** : Application « ClairLivre » (Frontend React + Vite + Zustand + Moteur comptable TypeScript, Serveur API local Express sur `:3000`, et dossier `backend_django/` pour Django/DRF/MySQL).  
**Date d'audit** : 2026-11-25  
**Méthodologie & Transparence sur les capacités réelles** :
- **Pilotage d'un vrai navigateur** : **NON DISPONIBLE** dans cet environnement (`playwright`, `chromium`, `google-chrome` absents). Aucune navigation par clics souris ou capture d'écran réelle n'a été simulée.
- **Serveur Django / MySQL en direct** : **NON DISPONIBLE** dans ce conteneur (`python3` ne possède pas le module `django` et aucun client/serveur `mysql` ou `mysqldump` n'est installé). Seule la compilation syntaxique Python (`py_compile`) et la lecture complète du code `backend_django/` ont été réalisées.
- **Ce qui a réellement été exécuté (`[EXÉCUTÉ]`)** :
  1. Sauvegarde préalable vérifiée de `.clairlivre-api-data/espace.json` vers `backups/avant_audit_20261125_1949/espace.json` (SHA-256 : `491cd74d92b6b0ad6fc1c667428e76ac9e0c394701fc9c44aa1f260a351fee08`).
  2. Vérification de type TypeScript (`npm run lint` → `tsc --noEmit`, code `0`) et compilation syntaxique Python (`python3 -m py_compile` sur `backend_django/`, code `0`).
  3. Appels HTTP réels (`fetch`) contre le serveur Express actif sur `http://127.0.0.1:3000` (tests d'authentification, sécurité, RBAC, persistance disque).
  4. Exécution de bout en bout des scénarios comptables A à G via `npx tsx` directement sur le magasin Zustand (`utiliserMagasinApplication`), le client API et le moteur comptable (`moteurComptable.ts`, `moteurAvance.ts`), avec vérification de la persistance réelle sur `.clairlivre-api-data/espace.json`.
  5. Vérification complète de l'intégrité des deux dossiers existants (`comp_caraibe` et `comp_kreyol_btp`) : empreinte SHA-256 strictement identique avant et après audit (`IDENTICAL_TO_BACKUP: True`).

---

## 1. Résumé exécutif

ClairLivre possède un moteur comptable frontend TypeScript très riche et globalement cohérent en partie double (facturation, avoirs, achats, stocks, rapprochement bancaire, paie, immobilisations, chaîne d'audit SHA-256). Toutefois, **l'application n'est pas prête pour un usage réel en production** pour trois raisons critiques : **(1)** en mode Express local, `GET /api/v1/noyau/espace/` expose toute la base comptable et les hashes de mots de passe sans authentification, le rôle `Lecture seule` peut écraser toute la base via `PUT /api/v1/noyau/espace/`, et la connexion rapide ou Google fonctionne sans mot de passe ni jeton vérifié ; **(2)** l'architecture frontend et le dossier `backend_django/` sont incompatibles sur leurs endpoints, contrats JSON et règles métier (Django n'a ni moteur comptable ni migrations générées) ; **(3)** plusieurs failles comptables graves ont été prouvées à l'exécution (la modification d'une facture déjà payée double l'écriture comptable et casse le rapprochement clients de `-2 200 HTG`, la création d'un produit stocké désynchronise le stock du grand livre, l'état des flux de trésorerie omet les actifs courants comme la TCA déductible avec un écart prouvé de `112 195 HTG` sur la démo, et aucune clôture annuelle de résultat n'existe).

---

## 2. Reconnaissance (Phase 1) & Architecture réelle

### 2.1 Base de données détectée & Sauvegarde
- `[EXÉCUTÉ]` Le serveur actif (`server.ts`, port `3000`, `GET /api/v1/sante/` → `200`, `mode: "express-local-persist"`) ne communique pas avec MySQL mais persiste tout l'état applicatif dans un fichier JSON unique : **`.clairlivre-api-data/espace.json`** (et les sessions dans `.clairlivre-api-data/sessions.json`).
- `[LU DANS LE CODE]` Le fichier `backend_django/config/settings.py:86-108` est configuré pour MySQL (`DB_ENGINE=django.db.backends.mysql`, `DB_NAME=ClairLivre`, `127.0.0.1:3306`), mais `DJANGO_API_TARGET` n'est pas défini sur le serveur actif (`server.ts:18,229`).
- `[EXÉCUTÉ]` Sauvegarde complète effectuée et vérifiée avant toute écriture : `backups/avant_audit_20261125_1949/espace.json`, SHA-256 `491cd74d92b6b0ad6fc1c667428e76ac9e0c394701fc9c44aa1f260a351fee08`.
- `[EXÉCUTÉ]` Migrations Django : **0 fichier de migration** trouvé (`find backend_django -path '*/migrations/*.py'` → vide). Le schéma MySQL réel n'existe pas dans ce conteneur.

### 2.2 Cartographie des écrans, routes API, modèles et rôles (`[LU DANS LE CODE]`)
- **Écrans frontend (19 routes hash dans `src/etat/actions/utilitairesMagasin.ts:42-61` + portail public)** : `PageAccueilPublique` (connexion/inscription/invitation/Google), `tableau-de-bord`, `banque`, `ventes`, `depenses`, `comptabilite`, `multi-devises`, `taxes`, `paie`, `projets`, `rapports`, `automatisation`, `documents`, `integrations`, `espace-comptable`, `profil`, `utilisateurs`, `parametres`, `aide`, plus vue publique de facture partagée (`publicInvoiceToken`).
- **Routes API utilisées par le frontend (`src/services/clientApi.ts`)** : uniquement `GET /api/v1/noyau/espace/`, `PUT /api/v1/noyau/espace/`, `POST /api/v1/noyau/espace/reinitialiser/`, `PATCH /api/v1/noyau/plateforme/`, `POST /api/v1/auth/connexion-rapide/`, `POST /api/v1/auth/connexion/`, `POST /api/v1/auth/inscription/`, `POST /api/v1/auth/invitation/`, `POST /api/v1/auth/google/`, `POST /api/v1/auth/deconnexion/`.
- **Modèles principaux (`src/types/comptabilite.ts` & `backend_django/apps/*/models.py`)** : `Entreprise`, `CompteComptable`, `EcritureComptable`, `LigneEcriture`, `PeriodeFiscale`, `TauxTaxe`, `DeclarationTaxe`, `Client`, `Fournisseur`, `Produit`, `MouvementStock`, `DocumentVente`, `EncaissementClient`, `DocumentAchat`, `PaiementFournisseur`, `BonCommandeAchat`, `ReceptionMarchandises`, `CompteBancaire`, `TransactionBancaire`, `RegleBancaire`, `RapprochementBancaire`, `ChequeEmis`, `Immobilisation`, `Employe`, `CyclePaie`, `Projet`, `SaisieTemps`, `JournalAudit`.
- **Rôles RBAC (9 rôles)** : `Propriétaire`, `Administrateur`, `Comptable`, `Comptable externe`, `Gestionnaire de ventes`, `Acheteur`, `Responsable paie`, `Caissier`, `Lecture seule`.

---

## 3. Matrice de couverture QuickBooks (Phase 2 — 16 modules)

> **Rappel pédagogique** : En comptabilité en **partie double**, chaque opération financière touche au moins deux comptes : un **Débit** (ce qui entre ou augmente un actif/une charge) et un **Crédit** (ce qui sort ou augmente une ressource/une dette/un produit), pour un total toujours égal (`Débit = Crédit`).

| # | Module | Statut | Détail et preuves (`[EXÉCUTÉ]` / `[LU DANS LE CODE]`) |
|---|---|---|---|
| 1 | **Configuration société** | **Partiel** | `[EXÉCUTÉ]` Société, devise de base, NIF, exercice fiscal et taxes créés à l'inscription (`server.ts:477-557`). `[LU DANS LE CODE]` Numérotation personnalisable en paramètres, mais **collision possible** : `convertirDevisEnFacture` génère `FAC-2026-0002` via `salesDocuments.length + 1` (`actionsVentes.ts:306`) et aucun contrôle d'unicité de numéro n'existe (`[EXÉCUTÉ]` doublon `AUDIT-FAC-002` accepté). RBAC présent côté UI (`PageUtilisateurs.tsx`) mais **absent** sur `PUT /espace/` en Express (`[EXÉCUTÉ]`). |
| 2 | **Plan comptable** | **Partiel** | `[EXÉCUTÉ]` 50 comptes PCGH (Actif `1xxx`, Passif `2xxx`, Capitaux propres `3xxx`, Produits `4xxx`, COGS `5xxx`, Charges `6xxx-7xxx`), sous-comptes (`parentCode`), activation/désactivation et protection contre la fusion si écritures existantes (`actionsComptabiliteEtPaie.ts:79-110`). `[LU DANS LE CODE]` **Manque** : aucun champ de **solde d'ouverture** lors de la création manuelle d'un compte dans `PageComptabilite.tsx:468-494`. |
| 3 | **Clients** | **Présent** | `[EXÉCUTÉ]` Fiche client complète (code, NIF, adresse, conditions de paiement, devise, taxe par défaut), calcul du solde ouvert exact hors brouillons/devis, historique et balance âgée. |
| 4 | **Fournisseurs** | **Présent** | `[EXÉCUTÉ]` Fiche fournisseur, compte de charge par défaut, conditions, retenue à la source paramétrable, solde dû et balance âgée fournisseurs. |
| 5 | **Produits & services** | **Partiel** | `[EXÉCUTÉ]` Articles, services, kits/nomenclatures, prix, compte de vente, coût d'achat, suivi de stock et sorties automatiques sur facture (`5100` COGS / `1300` Stock). `[EXÉCUTÉ]` **Faille** : créer un article avec un stock initial (`stockQty > 0`) ne génère aucune écriture d'ouverture en comptabilité (`inventory_subledger` en écart immédiat). Gestion multi-entrepôts déclarative sans valorisation séparée FIFO/CMUP dynamique par lot (`purchaseCostCents` fixe). |
| 6 | **Ventes** | **Partiel** | `[EXÉCUTÉ]` Devis → Facture, factures, reçus de vente comptoir immédiats, notes de crédit, lettrage/imputation d'avoir et d'acompte, encaissements partiels/totaux, factures récurrentes (`PageAutomatisation.tsx`). `[EXÉCUTÉ]` **Écart critique** : ré-enregistrer une facture déjà payée crée une **deuxième écriture comptable** et double la sortie de stock ; la conversion devis→facture fige la date au `'2026-11-22'` (`actionsVentes.ts:307`). **Dépôt bancaire groupé (Undeposited Funds)** absent (encaissement directement sur compte bancaire). |
| 7 | **Achats / Dépenses** | **Présent** | `[EXÉCUTÉ]` Dépenses directes comptant, factures fournisseurs (bills), paiements fournisseurs, bons de commande, réceptions de marchandises (rapprochement 3 voies), chèques, notes de débit/avoirs fournisseurs, notes de frais employés. |
| 8 | **Banque** | **Partiel** | `[EXÉCUTÉ]` Virements internes, import CSV/Excel, catégorisation, ventilation multi-lignes, règles automatiques, rapprochement bancaire avec verrouillage une fois clôturé (`closedRecProtectedAgainstToggle: true`). `[LU DANS LE CODE]` **Manque** : **aucun formulaire pour créer un nouveau compte bancaire** (`PageBanque.tsx`) ; la « synchronisation bancaire » est purement simulée (2 lignes codées en dur Digicel/Hôtel Kinam, `PageBanque.tsx:140-161`). |
| 9 | **Taxes** | **Partiel** | `[EXÉCUTÉ]` Taux collectés (`2410`), déductibles (`1410`), retenues à la source (`2420`), calcul automatique sur ventes/achats, création et règlement d'une déclaration TCA (`OD-TAX-0017`). `[LU DANS LE CODE]` Date de fin par défaut figée à `'2026-11-22'` (`PageTaxes.tsx:55`) ; pas de génération de formulaire officiel DGI ni de verrouillage automatique des écritures de taxe déjà déclarées. |
| 10 | **Écritures manuelles** | **Présent** | `[EXÉCUTÉ]` Journal général (`OD`), blocage strict si `Débit ≠ Crédit` (`unbalancedRejected: true`), respect des périodes verrouillées (`lockedPeriodBlockedPosting: true`), extourne (contre-passation) disponible dans `creerEcritureExtourne` (`EXTOURNE_TEST_OK`). |
| 11 | **Paie** | **Partiel** | `[EXÉCUTÉ]` Employés, génération de bulletins, retenues salariales (ONA 6 %, IRI) et cotisations patronales (ONA 6 %, OFATMA 2 %, TMS 2 %), écriture comptable globale et paiement net (`PA-2026-0020`). `[LU DANS LE CODE]` Barèmes fiscaux codés en dur (`moteurComptable.ts`), pas de déclarations sociales nominatives exportables ni de fiche de paie PDF dédiée par salarié vérifiée en navigateur. |
| 12 | **Rapports** | **Partiel** | `[EXÉCUTÉ]` Balance générale, Grand livre, Journal, Compte de résultat, Bilan, Balance âgée clients/fournisseurs, Ventes par client/produit, Réconciliation croisée à 7 points. `[EXÉCUTÉ]` **Écart majeur** : le tableau des **Flux de trésorerie** (`calculerFluxTresorerie`) est mathématiquement faux dès qu'un actif courant hors clients/stocks (comme la TCA déductible `1410`) varie (`112 195,00 HTG` d'écart prouvé sur `comp_caraibe`). |
| 13 | **Clôture** | **Partiel** | `[EXÉCUTÉ]` Verrouillage/déverrouillage de période fiscale fonctionnel (`basculerVerrouillagePeriode`). `[LU DANS LE CODE]` **Absent** : aucune procédure de **clôture d'exercice annuel** (virement des comptes de produits `4xxx` et charges `5xxx-7xxx` vers le compte de résultat reporté `3200`/`3300` et génération des à-nouveaux `AN` de l'exercice N+1). |
| 14 | **Pièces jointes & exports** | **Partiel** | `[LU DANS LE CODE]` Export PDF (`jsPDF` dans `exportations.ts`) et Excel/CSV (`xlsx`) implémentés côté client, sans `dangerouslySetInnerHTML`/`window.open` (`NO_XSS_SINKS`). **Simulations** : envoi de facture par courriel (`PageVentes.tsx:753`) et planification de rapports (`PageRapports.tsx`) sont uniquement des toasts simulés ; l'OCR de pièces jointes (`PageDocuments.tsx:30`) ne lit pas le contenu du fichier et met `'Extraction simulée'`, sans stocker les octets du fichier en base. |
| 15 | **Piste d'audit** | **Partiel** | `[EXÉCUTÉ]` Journal d'audit et écritures scellées par chaînage cryptographique SHA-256 (`journalChainValid: true`, `auditChainValid: true`), non-suppression des écritures validées dans le moteur. `[LU DANS LE CODE]` Côté serveur Express, rien n'empêche un `PUT /api/v1/noyau/espace/` authentifié (même en `Lecture seule`) d'écraser ou supprimer l'historique complet. |
| 16 | **Multi-devises / multi-utilisateurs** | **Partiel** | `[EXÉCUTÉ]` Taux de change configurables (HTG, USD, EUR, CAD), conversion en devise de base dans les écritures, 9 rôles définis, workflow d'invitation. `[LU DANS LE CODE]` **Lacune majeure** : en mode Express, les rôles ne sont pas vérifiés côté API (`[EXÉCUTÉ]`), et la fonction `calculerEcartChangeLatent` (`moteurComptable.ts`) n'a pas de comptabilisation automatique d'écart de change réalisé lors du paiement d'une facture en devise à un cours différent. |

---

## 4. Journal d'exécution des parcours A à G (Phase 3)

> **Légende des montants** : Le moteur stocke les montants en **centimes** (`100 centimes = 1,00 HTG`). Dans le journal ci-dessous, les montants sont indiqués en HTG et en centimes exacts vérifiés.

### Scénario A — Configuration initiale & Inscription
| Étape | Endpoint / Action exécutée | Résultat attendu | Résultat obtenu & Preuve | Certitude |
|---|---|---|---|---|
| A1 | `POST /api/v1/auth/inscription/` (`inscrireNouvelEspace`) pour `AUDIT-Société Test` (HTG, exercice oct–sept, NIF `AUDIT-001-999-0`) | Création société isolée, 50 comptes PCGH, 1 période, 5 taxes, 2 comptes bancaires | **OK (`201` / `ok: true`)** — Société `comp_mwx0xc2j` créée (`accountsCount: 50`, `ba_comp_mwx0xc2j_1` = `500 000 HTG`, `ba_comp_mwx0xc2j_2` = `50 000 HTG`, écriture `AN-2026-0001` de `900 000 HTG`, `taxRates: 5`, `fiscalPeriods: 1`). | `[EXÉCUTÉ]` |
| A2 | `enregistrerClient`, `enregistrerFournisseur`, `enregistrerProduit`, `enregistrerTauxTaxe` | Création de `AUDIT-Client Alpha`, `AUDIT-Fournisseur Beta`, `AUDIT-Produit Test` (stock 10 @ 500 HTG), `AUDIT-TCA10` (10 %) | **OK en base** — Enregistrements créés. **Anomalie comptable** : le stock initial de `10 × 500 = 5 000,00 HTG` (`500 000 cts`) augmente le sous-livre stocks sans générer d'écriture au compte `1300` (écart `inventory_subledger = 500 000 cts`). | `[EXÉCUTÉ]` |

### Scénario B — Cycle complet des Ventes
> *Explication simple* : Un **devis** est une proposition commerciale qui ne doit pas toucher la comptabilité. La **facture** constate la vente (créance client `1200`, produit `4100`, TCA collectée `2410`) et sort le coût du stock (`5100` / `1300`). L'**encaissement** solde la créance client en augmentant la banque (`1110`). La **note de crédit (avoir)** diminue la facture et la taxe collectée.

| Étape | Action exécutée | Résultat attendu | Résultat obtenu & Preuve | Certitude |
|---|---|---|---|---|
| B1 | Devis `AUDIT-DEV-001` (2 × `AUDIT-Produit Test` @ `1 000 HTG` + 10 % TCA = `2 200 HTG` TTC) | Aucune écriture comptable ni sortie de stock | **OK** — `quoteOk: true`, `entriesAfterQuote: 1` (seule `AN-2026-0001`), `stockAfterQuote: 10`. | `[EXÉCUTÉ]` |
| B2 | `convertirDevisEnFacture('doc_audit_dev_001')` | Facture datée du jour, stock à 8, écriture équilibrée | **Partiel / Anomalie date** — Facture `FAC-2026-0002` créée (`VE-2026-0002` équilibrée : `1200` D `220 000`, `4100` C `200 000`, `2410` C `20 000`, `5100` D `100 000`, `1300` C `100 000` ; `stockAfterInv: 8`). **Défaut** : `convertedDate: "2026-11-22"` (codé en dur) alors que `convertedDueDate: "2026-12-26"` (calculé sur l'horloge système 2026-11-26 + 30j). | `[EXÉCUTÉ]` |
| B3 | `enregistrerEncaissementClient` partiel (`1 000 HTG`) puis solde (`1 200 HTG`) | Statut `partiellement_payée` puis `payée` | **OK** — `AUDIT-ENC-001` (`BQ-2026-0003`) → `partiellement_payée` (`paidCents: 100000`) ; `AUDIT-ENC-002` (`BQ-2026-0004`) → `payée` (`paidCents: 220000`). | `[EXÉCUTÉ]` |
| B4 | Facture `AUDIT-FAC-002` (`1 100 HTG` TTC) + Note de crédit `AUDIT-AV-001` (`550 HTG` TTC) + `imputerAvoirSurFacture` | Réduction de la créance et de la TCA ; solde restant `550 HTG` | **OK** — `VE-2026-0006` (`1200` C `55 000`, `4100` D `50 000`, `2410` D `5 000`), `creditNoteImputeOk: true`, `inv2PaidAfterAv: 55000`, `inv2StatusAfterAv: "partiellement_payée"`. | `[EXÉCUTÉ]` |
| B5 | Modification de `FAC-2026-0002` déjà `payée` via `enregistrerDocumentVente(..., true)` | Modification bloquée ou extourne préalable | **CRITIQUE (Cassé)** — `editAlreadyPaidInvoiceAllowed: true`. Crée un **doublon d'écriture `VE-2026-0007`** (`+2 200 HTG` en `1200`, `+2 000 HTG` en `4100`, `+200 HTG` en `2410`, `+1 000 HTG` en `5100`/`1300`), passe le stock de `8` à `6` et crée un écart `ar_subledger = -220 000 cts`. | `[EXÉCUTÉ]` |
| B6 | `enregistrerRecuVenteImmediat` (`AUDIT-REC-001`, `440 HTG` TTC) | Vente + encaissement comptant immédiat | **OK** — `salesReceiptOk: true`, écritures `VE-2026-0008` et `BQ-2026-0009` générées, statut `payée`. | `[EXÉCUTÉ]` |

### Scénario C — Cycle complet des Achats & Dépenses
> *Explication simple* : Une **dépense directe** paye immédiatement par la banque (`6140` Charge + `1410` TCA déductible au Débit / `1110` Banque au Crédit). Une **facture fournisseur** constate d'abord une dette envers le fournisseur (`2100`), puis le **paiement fournisseur** solde cette dette (`2100` Débit / `1110` Crédit).

| Étape | Action exécutée | Résultat attendu | Résultat obtenu & Preuve | Certitude |
|---|---|---|---|---|
| C1 | Dépense directe `AUDIT-DEP-001` (`300 HTG` HT + `30 HTG` TCA = `330 HTG`) | Charge + TCA déductible + sortie banque | **OK** — `expenseOk: true`, `BQ-2026-0010` (`6140` D `30 000`, `1410` D `3 000`, `1110` C `33 000`). | `[EXÉCUTÉ]` |
| C2 | Facture fournisseur `AUDIT-ACH-001` (`880 HTG` TTC) + Paiement `AUDIT-PAIF-001` (`880 HTG`) | Dette `2100` créée puis soldée à 0 | **OK** — `billOk: true` (`AC-2026-0011` : `6140` D `80 000`, `1410` D `8 000`, `2100` C `88 000`), `vendorPayOk: true` (`BQ-2026-0012`), `billStatus: "payée"`, `ap2100BalanceCents: 0`. | `[EXÉCUTÉ]` |

### Scénario D — Banque & Rapprochement bancaire
> *Explication simple* : Le **rapprochement bancaire** consiste à cocher les opérations de votre comptabilité qui figurent réellement sur votre relevé bancaire afin de prouver que votre solde comptable correspond au solde de la banque (`Écart = 0,00`).

| Étape | Action exécutée | Résultat attendu | Résultat obtenu & Preuve | Certitude |
|---|---|---|---|---|
| D1 | Virement interne `250 HTG` (`Compte Principal` → `Caisse Principale`) | Mouvement neutre en trésorerie globale | **OK** — `transferOk: true`, écriture `BQ-2026-0013` (`25 000 cts`). | `[EXÉCUTÉ]` |
| D2 | Import 2 lignes CSV (`-50 HTG` frais, `+150 HTG` vente), catégorisation et ventilation 2 lignes (`100 + 50 HTG`) | Création transactions + écritures `BQ` équilibrées | **OK** — `csvImported: 2`, `categorizeOk: true` (`BQ-2026-0014`), `splitOk: true` (`BQ-2026-0015`). | `[EXÉCUTÉ]` |
| D3 | Rapprochement `Compte Principal`, pointage des 8 mouvements, clôture, puis tentative de modification | Statut `clôturé` + blocage de modification des cases cochées | **OK** — `reconciliationClosedOk: true`, `reconciliationStatus: "clôturé"`, `clearedBeforeMutateTest: 8`, `clearedAfterMutateTest: 8`, `closedRecProtectedAgainstToggle: true`. | `[EXÉCUTÉ]` |

### Scénario E — Opérations comptables, Taxes, Immobilisations, Paie & Verrouillage
| Étape | Action exécutée | Résultat attendu | Résultat obtenu & Preuve | Certitude |
|---|---|---|---|---|
| E1 | Écriture manuelle déséquilibrée (`100 HTG` D / `50 HTG` C) puis équilibrée `AUDIT-OD-001` (`200 HTG`) | Rejet de la première, validation de la seconde | **OK** — `unbalancedRejected: true` (`"Écriture déséquilibrée (AUDIT-UNBAL) : Débit 10000 cts ≠ Crédit 5000 cts"`), `balancedOk: true` (`OD-2026-0016`). | `[EXÉCUTÉ]` |
| E2 | Extourne (`creerEcritureExtourne`) sur `OD-2026-0016` | Contre-passation inversée (`6140` C `200 HTG`, `1110` D `200 HTG`) | **OK sur fonction moteur** (`EXTOURNE_TEST_OK`). *(Note : dans le script complet, l'action store n'a pas été déclenchée car `comptabiliserEcritureManuelle` ne renvoie pas l'ID créé).* | `[EXÉCUTÉ]` |
| E3 | Déclaration TCA `AUDIT-TCA-Nov2026` et paiement `OD-TAX-0017` | Collectée - Déductible = Net dû | **OK** — `collected: 29000` (`290 HTG`, incluant le doublon `VE-2026-0007`), `deductible: 11000` (`110 HTG`), `net: 18000` (`180 HTG`), `payTaxOk: true`. | `[EXÉCUTÉ]` |
| E4 | Immobilisation `AUDIT-IMMO-01` (`1 200 HTG` / 12 mois = `100 HTG`/mois) amortie **2 fois le même jour (`2026-11-21`)** | 1er amortissement OK, 2e le même jour bloqué | **MAJEUR (Défaut)** — `depreciation1Ok: true` (`IM-2026-0018`), **`depreciation2SameDateAllowed: true` (`IM-2026-0019`)** : aucune garde anti-doublon d'amortissement sur un même mois/date. | `[EXÉCUTÉ]` |
| E5 | Paie `AUDIT-Novembre 2026` (`AUDIT-Jean Test`, `50 000 HTG` + `5 000 HTG` transport) | Écriture paie complète et équilibrée | **OK** — `payrollOk: true` (`PA-2026-0020`), `gross: 5500000`, `net: 4450000`, `employerCost: 5900000`. | `[EXÉCUTÉ]` |
| E6 | Verrouillage période `Exercice 2026-2027` puis tentative d'écriture au `2026-10-01` | Rejet strict | **OK** — `lockedPeriodBlockedPosting: true` (`"Opération refusée : la date 2026-10-01 appartient à la période verrouillée..."`). | `[EXÉCUTÉ]` |

### Scénario F — Rapports & Réconciliation croisée (sur données persistées sur disque)
| Contrôle exécuté sur `.clairlivre-api-data/espace.json` | `comp_mwx0xc2j` (`AUDIT-Société Test`) | `comp_caraibe` (Démo d'origine intacte) | Certitude |
|---|---|---|---|
| Persistance disque (`journalEntries` / chaînes SHA-256) | `21` écritures, `journalChainValid: true`, `auditChainValid: true` | `journalChainValid: true`, `auditChainValid: true` | `[EXÉCUTÉ]` |
| Balance générale (`Débit = Crédit`) | `973 460,00 HTG = 973 460,00 HTG` (`isBalanced: true`) | `187 457 631,14 HTG` (`isBalanced: true`) | `[EXÉCUTÉ]` |
| Bilan (`Actif = Passif + Capitaux propres + Résultat`) | `857 300,00 HTG` (`isBalanced: true`) | `65 137 003,46 HTG` (`isBalanced: true`) | `[EXÉCUTÉ]` |
| Sous-livre Clients (`ar_subledger`) vs Compte `1200` | **ÉCHEC** : `650,00 HTG` vs `2 850,00 HTG` (**écart `-2 200,00 HTG`** dû à B5) | **OK** : `5 387 570,54 HTG` (`diff: 0`) | `[EXÉCUTÉ]` |
| Sous-livre Stocks (`inventory_subledger`) vs Compte `1300` | **ÉCHEC** : `354 000,00 HTG` vs `348 000,00 HTG` (**écart `+6 000,00 HTG`** : `+5 000` création produit + `+1 000` B5) | **OK** : `34 846 748,00 HTG` (`diff: 0`) | `[EXÉCUTÉ]` |
| Sous-livres Fournisseurs & Banque | **OK** (`ap: 0`, `bank: 506 650,00 HTG`, `diff: 0`) | **OK** (`ap: 1 610 496,10`, `bank: 18 901 071,59`, `diff: 0`) | `[EXÉCUTÉ]` |
| Flux de trésorerie (`Opérationnel + Invest. + Fin. = Variation trésorerie`) | `506 650 - 0 = 506 650` (`diff: 0`, car `1410` soldé à 0 par E3) | **ÉCHEC** : `483 746,39 HTG` vs `371 551,39 HTG` (**écart `112 195,00 HTG` = variation exacte des `actif_courant`**) | `[EXÉCUTÉ]` |

### Scénario G — Sécurité, Permissions & Cas limites
| Test exécuté | Résultat obtenu & Preuve | Certitude |
|---|---|---|
| Lecture sans authentification `GET /api/v1/noyau/espace/` | **`200 OK`** (`authenticated: false`) : **expose toute la base** (toutes les sociétés, écritures, clients, et les champs `passwordHash` des utilisateurs inscrits !). | `[EXÉCUTÉ]` |
| Écriture non authentifiée `PUT /api/v1/noyau/espace/` et `PATCH /api/v1/noyau/plateforme/` | **`401 Unauthorized`** (bloqué correctement si aucune session). | `[EXÉCUTÉ]` |
| Connexion rapide sans mot de passe `POST /api/v1/auth/connexion-rapide/` (`{}`) | **`200 OK`**, délivre un jeton de session valide avec rôle **`Propriétaire`** sans mot de passe. | `[EXÉCUTÉ]` |
| Connexion mauvais mot de passe `POST /api/v1/auth/connexion/` | **`401 Unauthorized`** (correct pour les comptes avec `passwordHash`, mais contournable si `passwordHash` absent sur les comptes de démo, `server.ts:405-411`). | `[EXÉCUTÉ]` |
| Connexion Google sans jeton `POST /api/v1/auth/google/` (`{ email, fullName }`) | **`200 OK`**, authentifie n'importe quel compte existant par simple email sans vérification OAuth Google (`server.ts:664-733`). | `[EXÉCUTÉ]` |
| Acceptation invitation `Lecture seule` (`201`) puis écriture `PUT /api/v1/noyau/espace/` et `PATCH /api/v1/noyau/plateforme/` | **CRITIQUE** : `readOnlyRoleAllowedPutEspaceStatus: 200` et `readOnlyRoleAllowedPatchPlatformStatus: 200`. Le serveur Express n'applique **aucun contrôle RBAC** ! | `[EXÉCUTÉ]` |
| Facture quantité négative (`-2`) | Rejetée (`negativeQtyInvoiceAccepted: false`). | `[EXÉCUTÉ]` |
| Facture numéro dupliqué (`AUDIT-FAC-002` créé 2 fois) | **Acceptée à tort** (`duplicateInvoiceNumberAccepted: true`). | `[EXÉCUTÉ]` |
| Injection `<script>alert(1)</script>` dans nom client | Stocké en base tel quel ; aucun `dangerouslySetInnerHTML` / `innerHTML` / `window.open` trouvé dans `src/` (`NO_XSS_SINKS`, React échappe par défaut à l'affichage). *(Rendu réel en navigateur non vérifiable sans Chromium).* | `[EXÉCUTÉ]` / `[LU DANS LE CODE]` |

---

## 5. Constats classés par gravité

### Critiques (bloquants pour toute mise en production)

1. **Fuite complète de la base et des hashes de mots de passe sans authentification** `[EXÉCUTÉ]` (`server.ts:260-275`)
   - `GET /api/v1/noyau/espace/` renvoie `200 OK` même lorsque `session === null`, exposant l'intégralité de `ws.companies` (clients, factures, soldes, salaires, emails et `passwordHash` des utilisateurs créés).
2. **Absence totale de contrôle de rôle (RBAC) côté serveur Express & Connexion sans mot de passe** `[EXÉCUTÉ]` (`server.ts:247-258, 277-312, 314-356, 664-733`)
   - Un utilisateur `Lecture seule` obtient `200 OK` sur `PUT /api/v1/noyau/espace/` (peut effacer ou falsifier toutes les sociétés) et `PATCH /api/v1/noyau/plateforme/`.
   - `POST /api/v1/auth/connexion-rapide/` octroie un jeton `Propriétaire` sans mot de passe ; `POST /api/v1/auth/google/` connecte par simple adresse email sans vérifier d'`id_token` Google ; `server.ts:426` valide n'importe quel code 2FA à 6 chiffres.
3. **Modification d'une facture déjà validée/payée duplique les écritures et corrompt les sous-livres** `[EXÉCUTÉ]` (`src/etat/actions/actionsVentes.ts:79-185`)
   - Ré-enregistrer `FAC-2026-0002` (statut `payée`) avec `validerEtComptabiliser = true` crée une deuxième écriture `VE-2026-0007`, double le chiffre d'affaires, double la TCA collectée, décrémente à nouveau le stock (`8 → 6`) et casse la réconciliation clients (`-2 200,00 HTG`).
4. **Déconnexion totale entre Frontend/Express et `backend_django/` (MySQL)** `[LU DANS LE CODE]` + `[EXÉCUTÉ]`
   - Le frontend utilise un modèle « snapshot JSON global » (`GET/PUT /api/v1/noyau/espace/`), ignore tous les ViewSets métier Django (`/api/v1/ventes/`, `/api/v1/comptabilite/`, etc.), envoie `{ email, fullName }` sur `/auth/google/` alors que Django exige `{ id_token }` (`backend_django/apps/utilisateurs/serializers.py:86`), et appelle `/auth/connexion-rapide/` qui n'existe pas dans Django.
   - Dans `backend_django/`, `0` migration n'est générée, les ViewSets ne passent aucune écriture comptable automatique lors d'une vente/achat/paiement (`ModelViewSet` standard autorisant même `PUT`/`DELETE`), `EspaceSnapshotView.put` (`backend_django/apps/noyau/views.py:118-130`) ne vérifie pas le rôle RBAC, et `comptabilite/views.py:114` mentionne encore PostgreSQL au lieu de MySQL.

### Majeurs

5. **Tableau des flux de trésorerie mathématiquement faux** `[EXÉCUTÉ]` (`src/moteur/moteurComptable.ts:1380-1473`)
   - L'omission des comptes `actif_courant` (dont `1410` TCA déductible) et `passif` associés provoque un écart prouvé de `112 195,00 HTG` sur `comp_caraibe` (`483 746,39 HTG ≠ 371 551,39 HTG`).
6. **Désynchronisation Stocks ↔ Grand Livre à la création d'un produit** `[EXÉCUTÉ]` (`src/etat/actions/actionsVentes.ts:57-77`)
   - Créer un article avec `stockQty > 0` ne génère pas d'écriture d'inventaire initial en `1300` (`inventory_subledger` en écart immédiat de `+5 000 HTG`).
7. **Absence de clôture d'exercice annuel et d'à-nouveaux** `[LU DANS LE CODE]`
   - Verrouiller une période empêche d'y poster, mais aucune opération ne solde les classes `4, 5, 6, 7` vers le report à nouveau `3200`/`3300` ni ne crée automatiquement l'exercice suivant.
8. **Double amortissement autorisé à la même date** `[EXÉCUTÉ]` (`src/etat/actions/actionsComptabiliteEtPaie.ts:229-274`)
   - `executerAmortissementImmobilisation` accepte plusieurs dotations pour la même immobilisation à la même date/période (`IM-2026-0018` et `IM-2026-0019` le `2026-11-21`).
9. **Doublons de numéros de factures acceptés & collision lors de la conversion de devis** `[EXÉCUTÉ]` (`actionsVentes.ts:79, 306`)
   - Deux factures distinctes portent le même numéro `AUDIT-FAC-002`.
10. **Risque de perte de concurrence (Last-Write-Wins) & absence d'API granulaire** `[LU DANS LE CODE]` (`server.ts:288`, `serviceDonnees.ts:221`)
    - Chaque clic sauvegarde tout le fichier JSON des entreprises (`PUT /espace/`). Deux utilisateurs simultanés s'écrasent mutuellement leurs écritures.
11. **Multiples simulations présentées dans l'UI** `[LU DANS LE CODE]`
    - Synchronisation bancaire (`PageBanque.tsx:140`), OCR (`PageDocuments.tsx:30` sans sauvegarde des octets uploadés), envoi email facture (`PageVentes.tsx:753`), planification rapports (`PageRapports.tsx`), intégrations externes.

### Mineurs

12. **Date `'2026-11-22'` codée en dur dans plus de 20 fichiers** `[LU DANS LE CODE]` + `[EXÉCUTÉ]` (`actionsVentes.ts:307`, `actionsComptabiliteEtPaie.ts:157`, `PageTaxes.tsx:55`, etc.) au lieu de la date du jour dynamique, causant des incohérences (`date: 2026-11-22` vs `dueDate: 2026-12-26`).
13. **Impossibilité de créer un nouveau compte bancaire ou un solde d'ouverture de compte GL depuis l'UI** `[LU DANS LE CODE]` (`PageBanque.tsx`, `PageComptabilite.tsx:468-494`).
14. **Usage d'assertions non-nulles (`!`) dans le moteur** `[LU DANS LE CODE]` (`actionsBanqueEtTaxes.ts:516`, `moteurComptable.ts`) pouvant provoquer un crash si un compte PCGH (`2100`, `1410`, `2410`, `1200`) est supprimé ou absent d'un plan personnalisé.
15. **Précision décimale `float(s.hours)` dans Django** `[LU DANS LE CODE]` (`backend_django/apps/paie_projets/views.py:98,113`) au lieu de `Decimal`.

---

## 6. Écarts de logique comptable (expliqués simplement)

1. **Double comptabilisation d'une facture déjà comptabilisée** : En comptabilité, une facture validée est « figée ». Si on doit la corriger, on passe un **avoir** ou une **extourne** (écriture miroir qui annule la première). Ici, modifier la facture déjà payée a laissé la première écriture intacte tout en créant une seconde écriture identique : le logiciel dit que le client doit encore `2 200 HTG` au grand livre alors que sa fiche facture indique `0 HTG` dû.
2. **Stock créé « ex nihilo » sans contrepartie au Bilan** : Si vous entrez `10 produits × 500 HTG = 5 000 HTG` dans le stock lors de la création de l'article, votre valeur de stock physique monte de `5 000 HTG`, mais le compte comptable `1300 (Stocks)` reste à `0`. Le bilan sous-estime donc l'actif tant qu'une écriture d'inventaire initial (ou d'achat) n'est pas passée.
3. **Tableau des Flux de Trésorerie incomplet (`112 195 HTG` d'écart)** : Le tableau des flux de trésorerie explique comment le résultat de l'entreprise s'est transformé en argent réel en banque. Pour cela, il doit ajouter ou retrancher la variation de **tous** les postes du besoin en fonds de roulement (clients, stocks, fournisseurs, **ET taxes/autres actifs courants comme la TCA déductible `1410`**). Comme `calculerFluxTresorerie` oublie les comptes de type `actif_courant`, toute TCA déductible non encore récupérée crée un trou dans l'explication de la trésorerie.
4. **Absence d'affectation du résultat en fin d'année** : À la fin d'un exercice fiscal, les comptes de revenus (`4xxx`) et de charges (`5xxx–7xxx`) doivent être remis à zéro et leur solde transféré dans les capitaux propres (`3200 Résultat / 3300 Report à nouveau`) pour repartir proprement sur l'exercice suivant.
5. **Amortissement répétable à la même date** : L'amortissement étale le coût d'un équipement (ex. serveur) mois par mois. Passer deux fois l'amortissement le `21/11` surestime les charges et réduit artificiellement la valeur nette du bien deux fois trop vite.
6. **Écarts de change sur paiements en devises** : Quand une facture est émise en USD à `131,50 HTG/$` et payée plus tard à `134,00 HTG/$`, la différence de `2,50 HTG/$` doit aller en **gain ou perte de change (`7180`/`6185`)** pour que le compte client en HTG retombe exactement à `0`.

---

## 7. Ce qui n'a pas pu être testé (`[NON TESTÉ]`)

1. **Interface graphique dans un vrai navigateur** (`[NON TESTÉ]`) : Aucun navigateur headless (`chromium`/`playwright`) n'est installé dans l'environnement. Le rendu visuel responsive, les modales, les graphiques `recharts`, la génération/téléchargement effectif des PDF (`jsPDF`) et fichiers Excel (`xlsx`), ainsi que la navigation PWA/Desktop/Mobile n'ont pas été testés par clics réels.
2. **Backend Django + Base MySQL `ClairLivre` en exécution réelle** (`[NON TESTÉ]`) : Les paquets Python (`django`, `djangorestframework`, `pymysql`, etc.) et le serveur MySQL ne sont pas installés dans le conteneur. Aucune migration (`makemigrations`/`migrate`) ni requête SQL réelle contre MySQL n'a pu être exécutée.
3. **Tests d'isolation multi-entreprises Django (`X-Company-Id`) et contraintes d'intégrité MySQL** (`[NON TESTÉ]`) : Non exécutés faute de serveur Django/MySQL actif.

---

## 8. Questions à poser au comptable

1. **Plan comptable & TCA (Haïti / PCGH)** : La TCA payée sur les immobilisations et les frais généraux doit-elle être ventilée dans des sous-comptes distincts (`1410` récupérable vs `141x` non récupérable / prorata) selon votre régime fiscal ?
2. **Valorisation des stocks** : Souhaitez-vous une méthode de coût moyen pondéré (**CMP/CMUP**) ou **FIFO** automatique à chaque réception de marchandises, plutôt qu'un coût d'achat fixe par fiche produit ?
3. **Retenues à la source (`RET2`, `RET10`, `ACOMP1`)** : Les retenues pratiquées sur factures fournisseurs ou retenues par les clients publics doivent-elles être exigibles à la **facturation** ou uniquement lors de l'**encaissement / paiement** ?
4. **Paie locale (ONA, OFATMA, IRI, TMS)** : Les taux et tranches d'IRI actuellement intégrés dans `moteurComptable.ts` correspondent-ils au barème DGI en vigueur pour votre entreprise, et faut-il gérer des avantages imposables/non imposables personnalisés ?
5. **Clôture annuelle** : Quel compte exact (`3200`, `3300` ou `120/110` selon PCGH adapté) doit recevoir le bénéfice ou la perte lors de la clôture de l'exercice fiscal ?

---

## 9. Plan de correction priorisé

| Priorité | Taille | Chantier | Actions concrètes |
|---|---|---|---|
| **P0 — Sécurité API Express** | **M** | Verrouiller `server.ts` | Supprimer `connexion-rapide` en prod ; exiger authentification sur `GET /noyau/espace/` et exclure `passwordHash` des réponses ; vérifier le rôle RBAC sur `PUT /espace/`, `POST /reinitialiser/` et `PATCH /plateforme/` ; vérifier un vrai `id_token` Google et un vrai TOTP 2FA. |
| **P0 — Verrouillage factures validées** | **S** | Empêcher double comptabilisation | Dans `actionsVentes.ts:79` (et `actionsAchatsEtStocks.ts`), interdire la ré-exécution comptable si une écriture existe déjà pour le document (`status !== 'brouillon'`), ou exiger une extourne préalable. |
| **P0 — Unicité numéros & Date du jour** | **S** | Fiabiliser la numérotation | Remplacer toutes les dates `'2026-11-22'` codées en dur par `new Date().toISOString().slice(0, 10)` ; valider l'unicité de `number` sur factures/devis/achats ; utiliser un compteur max plutôt que `length + 1`. |
| **P1 — Flux de trésorerie & Stock initial** | **M** | Corriger les écarts comptables | Inclure `'actif_courant'` (et `'passif_courant'` restants) dans `calculerFluxTresorerie` (`moteurComptable.ts:1423`) ; générer automatiquement une écriture d'ouverture stock (`1300` / `3900` ou `3100`) ou obliger une réception d'achat à la création d'un produit stocké. |
| **P1 — Garde anti-double amortissement & Clôture** | **M** | Compléter le cycle comptable | Bloquer `executerAmortissementImmobilisation` si déjà amorti pour la même période `AAAA-MM` ; ajouter un assistant de clôture d'exercice (virement classe 4/5/6/7 → résultat reporté + report à-nouveau). |
| **P1 — Unification Frontend ↔ Django/MySQL** | **L** | Basculer vers de vrais endpoints métier | Générer et tester les migrations Django sur MySQL `ClairLivre` ; porter la logique de `moteurComptable.ts` (écriture automatique sur facture/paiement/stock/paie, verrouillage immuable des documents postés, RBAC sur `EspaceSnapshotView`) côté Django ; aligner `clientApi.ts` sur les ViewSets REST unitaires au lieu d'un snapshot JSON global. |
| **P2 — Ergonomie & Fonctions réelles** | **M** | Remplacer les simulations | Ajouter la création de compte bancaire (`PageBanque.tsx`) et le solde d'ouverture des comptes GL (`PageComptabilite.tsx`) ; brancher un vrai stockage de pièces jointes (`multipart`) et l'envoi SMTP/PDF réel. |

---

## 10. Annexes

### 10.1 Registre des données `AUDIT-` créées
Voir le fichier complet dédié : **`/audit_donnees_creees.md`** (tous les IDs créés dans la société isolée `comp_mwx0xc2j` — les sociétés `comp_caraibe` et `comp_kreyol_btp` n'ont subi aucune modification).

### 10.2 Commandes réelles exécutées (preuves)
- `sha256sum .clairlivre-api-data/espace.json backups/avant_audit_20261125_1949/espace.json` → `491cd74d92b6b0ad6fc1c667428e76ac9e0c394701fc9c44aa1f260a351fee08`
- `npm run lint` (`tsc --noEmit`) → code de sortie `0`
- `python3 -m py_compile backend_django/manage.py backend_django/config/*.py backend_django/apps/*/*.py` → code de sortie `0` (`PY_COMPILE_OK`)
- `grep -rnE "dangerouslySetInnerHTML|innerHTML|window\.open" src/` → aucune occurrence (`NO_XSS_SINKS`)
- `npx tsx /tmp/audit_run.ts` (exécuté contre `http://127.0.0.1:3000`, sortie persistée vérifiée dans `.clairlivre-api-data/espace.json`)

### 10.3 Script de nettoyage des données `AUDIT-` (NON EXÉCUTÉ)

> **Conformément aux règles de sécurité (§1.6), ce script n'a PAS été exécuté.** Il supprime uniquement la société `AUDIT-Société Test` (`comp_mwx0xc2j`), les sessions temporaires, et restaure `activeCompanyId` vers `comp_caraibe`, sans toucher ni à `comp_caraibe` ni à `comp_kreyol_btp`.

```bash
# À exécuter uniquement après votre accord explicite depuis /app/applet :
python3 - << 'PY'
import json
from pathlib import Path

p = Path(".clairlivre-api-data/espace.json")
data = json.loads(p.read_text(encoding="utf-8"))

removed = []
for cid in list(data.get("companies", {}).keys()):
    comp = data["companies"][cid]
    name = (comp.get("settings") or {}).get("name", "")
    if name.startswith("AUDIT-"):
        del data["companies"][cid]
        removed.append((cid, name))

if data.get("activeCompanyId") not in data.get("companies", {}):
    data["activeCompanyId"] = "comp_caraibe" if "comp_caraibe" in data.get("companies", {}) else next(iter(data.get("companies", {})), "")

p.write_text(json.dumps(data), encoding="utf-8")
sess = Path(".clairlivre-api-data/sessions.json")
if sess.exists():
    sess.unlink()

print("Sociétés AUDIT supprimées :", removed)
print("activeCompanyId restauré :", data.get("activeCompanyId"))
PY
```
