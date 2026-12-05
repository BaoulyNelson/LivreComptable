# Décisions techniques — LivreComptable / ClairLivre

## 1. Isolation multi-entreprises et sessions serveur
- **Source d'autorité unique sur l'entreprise active** : L'entreprise active est liée à la session authentifiée côté serveur (`activeCompanyId` en session Express et en session/payload Django), avec contrôle strict d'appartenance utilisateur (`CompanyAccess` / `Entreprise.membres`).
- **Suppression du contournement par en-tête / paramètre** : Les résolutions non autorisées par `X-Company-Id` ou `?entreprise=` sans appartenance vérifiée ont été bloquées (`403 Forbidden`), et le changement d'entreprise passe par l'endpoint dédié `/api/v1/noyau/changer-entreprise/`.
- **Nettoyage des réponses publiques et authentifiées** : Aucun secret ou `passwordHash` n'est retourné dans les réponses API ; `GET /api/v1/noyau/espace/` exige une session authentifiée et filtre les sociétés autorisées pour l'utilisateur courant.

## 2. Contrôle d'accès par rôles (RBAC) côté serveur et interface
- **Suppression de toute élévation de privilèges en UI** : Les sélecteurs de rôle arbitraires (`changerRoleActif`) et bascules directes de comptes sans ré-authentification ont été retirés de l'interface.
- **Permissions calculées côté serveur** : `GET /api/v1/noyau/permissions/` expose les droits effectifs dérivés du rôle serveur (et `isSuperuser`), et chaque mutation Express et Django applique les permissions métier correspondantes (`Caissier` bloqué sur achats/paramètres, `Lecture seule` bloqué sur toute écriture, approbation achats et seuils réservés aux rôles autorisés).
- **Garde de navigation et modales** : Les routes protégées (`peutAccederRoute`) et toutes les branches de `ModalesCreationRapide` vérifient `perms` afin qu'aucune action non autorisée ne reste déclenchable.

## 3. Intégrité comptable et métier
- **Achats et approbations** : Blocage des paiements/allocations sur un document `à_approuver`, protection du seuil d'approbation par rôle, et interdiction de contourner les transitions d'approbation/comptabilisation via une modification directe du statut.
- **Verrouillage des documents et conservation des packs pays** : Préservation des règles d'immuabilité des documents approuvés/comptabilisés/payés ainsi que de l'intégralité des packs pays, localisations, devises multiples et fuseaux horaires propres à `LivreComptable`.

## 4. Fonctionnalités réelles vs simulations et ergonomie
- **Endpoints réels** :
  - Contact public : `POST /api/v1/noyau/contact/` avec persistance et validation.
  - Rapports planifiés : `GET` / `POST` / `DELETE /api/v1/noyau/rapports-planifies/`.
  - Pièces jointes : upload réel (validation MIME et taille 5 Mo), téléchargement authentifié en `Blob` (`/telecharger/`), aperçu en modale avec révocation des URLs objet, et suppression serveur.
- **Ergonomie, validation et accessibilité** :
  - Fermeture clavier (`Escape`) sur `Modale`, menus déroulants et tiroir mobile.
  - Synchronisation des sous-onglets URL (`#/parametres?onglet=systeme` / `entreprise`).
  - Formulaires en `noValidate` avec messages d'erreur accessibles `role="alert"`.
  - Correction des débordements horizontaux (`375px`, `768px`, `1440px`).

## 5. Périmètre d'exécution dans cet environnement
- **Vérifié localement** : TypeScript (`tsc --noEmit`), build Vite/esbuild, tests unitaires moteur comptable / parcours / paie, `python3 -m compileall`, `unittest` sur services Python autonomes, tests HTTP et navigateur Chromium headless contre le serveur Express local.
- **Non vérifié dans ce conteneur** : `django` et PostgreSQL/MySQL ne sont pas installés dans ce runtime ; `ruff`, `pytest`, `makemigrations --check`, `migrate` et les tests d'intégration Django/DB doivent être exécutés dans l'environnement cible avant déploiement.
