# Registre des données créées pendant l'audit (`AUDIT-`)

- **Date de l'audit** : 2026-11-25
- **Stockage actif audité** : `.clairlivre-api-data/espace.json` (API Express locale sur `http://127.0.0.1:3000`, `mode: "express-local-persist"` — MySQL/Django non actif dans ce conteneur)
- **Sauvegarde préalable vérifiée** : `backups/avant_audit_20261125_1949/espace.json` (SHA-256 : `491cd74d92b6b0ad6fc1c667428e76ac9e0c394701fc9c44aa1f260a351fee08`)
- **Intégrité des dossiers existants** : Vérifiée par empreinte SHA-256 (`[EXÉCUTÉ]`) — `comp_caraibe` et `comp_kreyol_btp` sont **strictement identiques** à la sauvegarde d'origine (`IDENTICAL_TO_BACKUP: True`).
- **Statut du nettoyage** : **NON EXÉCUTÉ** (en attente de validation explicite). Toutes les données créées ci-dessous sont isolées dans la société dédiée `comp_mwx0xc2j` (`AUDIT-Société Test`).

> **Note de sécurité** : Aucun mot de passe, jeton de session ni hash complet n'est reproduit dans ce registre. Notez également que `activeCompanyId` dans `.clairlivre-api-data/espace.json` pointe actuellement vers `comp_mwx0xc2j` suite à l'inscription de test (la restauration à `comp_caraibe` est incluse dans le script de nettoyage proposé en annexe de `RAPPORT_AUDIT.md`).

---

## 1. Société de test créée

| Collection / Table logique | ID | Description |
|---|---|---|
| `companies` (clé `comp_mwx0xc2j`) | `comp_mwx0xc2j` | `AUDIT-Société Test` (Commerce général, HTG, exercice Octobre–Septembre, NIF `AUDIT-001-999-0`) |

*(Modèle initial généré automatiquement à l'inscription : 50 comptes PCGH, 1 période fiscale `fp_comp_mwx0xc2j_1`, 5 taux de taxe par défaut `tax_tca10`, `tax_ret2`, `tax_ret10`, `tax_acomp1`, `tax_exo`, 2 comptes bancaires/caisses `ba_comp_mwx0xc2j_1` et `ba_comp_mwx0xc2j_2`, 1 écriture d'ouverture `AN-2026-0001`, 1 client modèle `cust_comp_mwx0xc2j_1`, 1 fournisseur modèle `vend_comp_mwx0xc2j_1`, 1 produit modèle `prod_comp_mwx0xc2j_1`, 4 taux de change, 1 centre de coût, 1 établissement, 1 entrepôt.)*

---

## 2. Utilisateurs & Invitations (`comp_mwx0xc2j`)

| Collection | ID | Description |
|---|---|---|
| `users` | `usr_mwx0xc2j` | `AUDIT-Propriétaire Principal` (Rôle : `Propriétaire`, email `audit.owner.1795665583925@audit-test.ht`) |
| `invitations` | `inv_mwx0xcab_3723_ydq8` | Invitation `INV-7VSY-XCAB` pour `AUDIT-Lecteur Seul` (Rôle : `Lecture seule`, email `audit.ro.1795665584242@audit-test.ht`, statut `en_attente` au moment du dernier snapshot avant acceptation directe sur serveur) |

---

## 3. Référentiels créés (`comp_mwx0xc2j`)

| Collection | ID | Description |
|---|---|---|
| `customers` | `cust_audit_alpha` | `AUDIT-Client Alpha` (`AUDIT-CLI-001`, HTG, 30j) |
| `customers` | `cust_audit_xss` | `AUDIT-<script>alert(1)</script>` (`AUDIT-CLI-XSS`, test d'injection XSS) |
| `vendors` | `vend_audit_beta` | `AUDIT-Fournisseur Beta` (`AUDIT-FRN-001`, HTG, 30j) |
| `products` | `prod_audit_test` | `AUDIT-Produit Test` (`AUDIT-SKU-01`, PV `1 000,00 HTG`, coût `500,00 HTG`, stock initial 10 -> 6 unités) |
| `taxRates` | `tax_audit_10` | `AUDIT-TCA10` (`AUDIT-TCA 10%`, collectée et déductible) |

---

## 4. Ventes & Encaissements (`comp_mwx0xc2j`)

| Collection | ID | Description |
|---|---|---|
| `salesDocuments` | `doc_audit_dev_001` | Devis `AUDIT-DEV-001` (`2 200,00 HTG` TTC, statut `converti`) |
| `salesDocuments` | `inv_mwx0xc99_3571_guw9` | Facture `FAC-2026-0002` (convertie depuis `AUDIT-DEV-001`, `2 200,00 HTG` TTC, statut `payée`) |
| `salesDocuments` | `doc_audit_fac_002` | Facture `AUDIT-FAC-002` (`1 100,00 HTG` TTC, statut `partiellement_payée`, payé `550,00 HTG` par avoir) |
| `salesDocuments` | `doc_audit_av_001` | Note de crédit `AUDIT-AV-001` (`550,00 HTG` TTC, statut `payée` suite à imputation) |
| `salesDocuments` | `doc_audit_rec_001` | Reçu de vente comptoir `AUDIT-REC-001` (`440,00 HTG` TTC, statut `payée`) |
| `salesDocuments` | `doc_audit_dup` | Facture `AUDIT-FAC-002` (doublon de numéro accepté à tort, `100,00 HTG`, statut `envoyée`) |
| `customerPayments` | `cpay_audit_1` | `AUDIT-ENC-001` (Paiement partiel `1 000,00 HTG` sur `FAC-2026-0002`) |
| `customerPayments` | `cpay_audit_2` | `AUDIT-ENC-002` (Paiement solde `1 200,00 HTG` sur `FAC-2026-0002`) |
| `customerPayments` | `cpay_mwx0xc9r_3621_4y8h` | `ENC-CPT-0003` (Encaissement comptoir automatique `440,00 HTG` sur `AUDIT-REC-001`) |
| `inventoryMovements` | `im_mwx0xc99_3578_0egp` | Sortie de stock liée à `FAC-2026-0002` |

---

## 5. Achats, Dépenses & Paiements fournisseurs (`comp_mwx0xc2j`)

| Collection | ID | Description |
|---|---|---|
| `purchaseDocuments` | `pur_audit_dep_001` | Dépense directe `AUDIT-DEP-001` (`330,00 HTG` TTC, payée) |
| `purchaseDocuments` | `pur_audit_ach_001` | Facture fournisseur `AUDIT-ACH-001` (`880,00 HTG` TTC, payée) |
| `vendorPayments` | `vpay_audit_1` | Paiement fournisseur `AUDIT-PAIF-001` (`880,00 HTG` sur `AUDIT-ACH-001`) |

---

## 6. Banque, Rapprochement & Taxes (`comp_mwx0xc2j`)

| Collection | ID | Description |
|---|---|---|
| `bankTransactions` | `bt_mwx0xc9d_3584_96z3` | Mouvement bancaire `Encaissement AUDIT-ENC-001 — AUDIT-Client Alpha` (`+1 000,00 HTG`, `rapprochée`) |
| `bankTransactions` | `bt_mwx0xc9f_3590_cgsc` | Mouvement bancaire `Encaissement AUDIT-ENC-002 — AUDIT-Client Alpha` (`+1 200,00 HTG`, `rapprochée`) |
| `bankTransactions` | `bt_mwx0xc9r_3625_vok2` | Mouvement bancaire `Encaissement ENC-CPT-0003 — AUDIT-Client Alpha` (`+440,00 HTG`, `rapprochée`) |
| `bankTransactions` | `bt_mwx0xc9s_3632_x6z6` | Mouvement bancaire `AUDIT-Fournitures bureau — AUDIT-Fournisseur Beta` (`-330,00 HTG`, `rapprochée`) |
| `bankTransactions` | `bt_mwx0xc9u_3644_j9w8` | Mouvement bancaire `Paiement fournisseur AUDIT-PAIF-001 — AUDIT-Fournisseur Beta` (`-880,00 HTG`, `rapprochée`) |
| `bankTransactions` | `bt_mwx0xc9v_3650_a9ld` | Mouvement bancaire `Virement vers Caisse Principale` (`-250,00 HTG`, `rapprochée`) |
| `bankTransactions` | `bt_mwx0xc9v_3651_7xee` | Mouvement bancaire `Virement depuis Compte Principal (HTG)` (`+250,00 HTG`, `catégorisée`) |
| `bankTransactions` | `bt_imp_mwx0xc9w_3654_9uro` | Import CSV `AUDIT-Frais bancaires relevé` (`-50,00 HTG`, `rapprochée`) |
| `bankTransactions` | `bt_imp_mwx0xc9w_3655_pqil` | Import CSV `AUDIT-Vente comptoir CSV` (`+150,00 HTG`, `rapprochée`) |
| `bankReconciliations` | `rec_mwx0xc9z_3669_z7bw` | Rapprochement bancaire `Compte Principal (HTG)` au `2026-11-21` (statut `clôturé`) |
| `taxDeclarations` | `td_mwx0xca3_3677_ic7r` | Déclaration fiscale `AUDIT-TCA-Nov2026` (collectée `290,00`, déductible `110,00`, net payé `180,00 HTG`, statut `payée`) |

---

## 7. Immobilisations, Paie, Écritures comptables & Piste d'audit (`comp_mwx0xc2j`)

| Collection | ID | Description |
|---|---|---|
| `fixedAssets` | `ast_audit_001` | Immobilisation `AUDIT-IMMO-01` (`AUDIT-Serveur test`, `1 200,00 HTG`, durée 1 an, amorti à tort 2 fois le `2026-11-21`) |
| `employees` | `emp_audit_01` | Employé `AUDIT-EMP-01` (`AUDIT-Jean Test`, salaire base `50 000 HTG` + transport `5 000 HTG`) |
| `payRuns` | `pr_mwx0xca7_3698_nn4e` | Cycle de paie `AUDIT-Novembre 2026` (`payé`, brut `55 000,00 HTG`, net `44 500,00 HTG`, coût employeur `59 000,00 HTG`) |
| `journalEntries` (21 entrées) | `je_mwx0xc2j_3578_z9e7` | `AN-2026-0001` — Constitution du capital (`900 000,00 HTG`) |
| `journalEntries` | `je_mwx0xc99_3577_btpa` | `VE-2026-0002` — Facture `FAC-2026-0002` (`3 200,00 HTG` débit/crédit total lignes) |
| `journalEntries` | `je_mwx0xc9c_3583_lmaw` | `BQ-2026-0003` — Encaissement `AUDIT-ENC-001` (`1 000,00 HTG`) |
| `journalEntries` | `je_mwx0xc9f_3589_insb` | `BQ-2026-0004` — Encaissement `AUDIT-ENC-002` (`1 200,00 HTG`) |
| `journalEntries` | `je_mwx0xc9h_3596_g620` | `VE-2026-0005` — Facture `AUDIT-FAC-002` (`1 100,00 HTG`) |
| `journalEntries` | `je_mwx0xc9j_3602_n4vf` | `VE-2026-0006` — Note de crédit `AUDIT-AV-001` (`550,00 HTG`) |
| `journalEntries` | `je_mwx0xc9n_3612_f2dh` | `VE-2026-0007` — **Doublon d'écriture** suite à ré-enregistrement de `FAC-2026-0002` payée (`3 200,00 HTG`) |
| `journalEntries` | `je_mwx0xc9q_3618_wchd` | `VE-2026-0008` — Reçu comptoir `AUDIT-REC-001` (`440,00 HTG`) |
| `journalEntries` | `je_mwx0xc9r_3624_2uf7` | `BQ-2026-0009` — Encaissement comptoir `ENC-CPT-0003` (`440,00 HTG`) |
| `journalEntries` | `je_mwx0xc9s_3631_3x2c` | `BQ-2026-0010` — Dépense `AUDIT-DEP-001` (`330,00 HTG`) |
| `journalEntries` | `je_mwx0xc9t_3638_1woa` | `AC-2026-0011` — Facture fournisseur `AUDIT-ACH-001` (`880,00 HTG`) |
| `journalEntries` | `je_mwx0xc9t_3643_cz31` | `BQ-2026-0012` — Paiement fournisseur `AUDIT-PAIF-001` (`880,00 HTG`) |
| `journalEntries` | `je_mwx0xc9v_3649_dqjm` | `BQ-2026-0013` — Virement interne `VIR-0013` (`250,00 HTG`) |
| `journalEntries` | `je_mwx0xc9x_3660_p097` | `BQ-2026-0014` — Catégorisation `AUDIT-CSV-1` (`50,00 HTG`) |
| `journalEntries` | `je_mwx0xc9y_3666_01mu` | `BQ-2026-0015` — Ventilation 2 lignes `AUDIT-CSV-2` (`150,00 HTG`) |
| `journalEntries` | `je_mwx0xca3_3674_vkve` | `OD-2026-0016` — Écriture manuelle `AUDIT-OD-001` (`200,00 HTG`) |
| `journalEntries` | `je_mwx0xca4_3683_09e2` | `OD-TAX-0017` — Règlement TCA `AUDIT-TCA-Nov2026` (`290,00 HTG`) |
| `journalEntries` | `je_mwx0xca6_3689_08by` | `IM-2026-0018` — Amortissement #1 `AUDIT-IMMO-01` (`100,00 HTG`) |
| `journalEntries` | `je_mwx0xca6_3694_7egh` | `IM-2026-0019` — **Doublon d'amortissement #2 même date** `AUDIT-IMMO-01` (`100,00 HTG`) |
| `journalEntries` | `je_mwx0xca7_3705_umtl` | `PA-2026-0020` — Paie `AUDIT-Novembre 2026` (`59 000,00 HTG`) |
| `journalEntries` | `je_mwx0xca9_3718_3tun` | `VE-2026-0021` — Facture doublon `AUDIT-FAC-002` (`100,00 HTG`) |
| `auditLogs` (33 entrées) | `aud_comp_mwx0xc2j_1` → `aud_mwx0xcab_3724_a26x` | Chaîne d'audit scellée SHA-256 complète des 33 opérations sur `comp_mwx0xc2j` |
