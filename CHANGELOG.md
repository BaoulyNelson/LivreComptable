# Changelog — Harmonisation Sécurité, RBAC et Qualité LivreComptable

## Sécurité & Isolation multi-entreprises
- Durcissement des permissions et de la résolution d'entreprise active côté `backend_django/` et `server.ts` (isolation stricte par session utilisateur et contrôle d'appartenance).
- Protection serveur des seuils d'approbation achats, des transitions de statut, et interdiction d'allouer un paiement sur un achat non approuvé.
- Exposition de `GET /api/v1/noyau/permissions/` et application homogène des permissions sur les APIs Express et Django.
- Suppression des contrôles d'élévation de privilèges / changement de rôle côté interface et garde des modales rapides et routes par rôle effectif.

## Fonctionnalités réelles (suppression des simulations)
- **Contact public** : `PageAccueilPublique` appelle `POST /api/v1/noyau/contact/` avec validation inline et confirmation réelle.
- **Rapports planifiés** : `PageRapports` liste, crée et supprime les planifications persistées via `/api/v1/noyau/rapports-planifies/`.
- **Pièces jointes & aperçu** : `PageDocuments` téléverse de vrais fichiers (contrôle MIME/taille 5 Mo), télécharge les `Blob` avec jeton Bearer, affiche un aperçu PDF/image/texte en modale et supprime côté serveur.
- **Espace comptable** : `PageEspaceComptable` permet l'invitation réelle de cabinet externe (`/api/v1/auth/invitations/`) avec suivi des invitations en attente et validation inline des commentaires.

## Ergonomie, Validation & Responsive
- Fermeture par touche `Escape` ajoutée sur `Modale` et les menus/tiroir mobile de `CadreApplication`.
- Synchronisation directe des sous-onglets URL (`#/parametres?onglet=systeme` / `entreprise`) dans `PageParametres`.
- Passage des formulaires critiques (`ModalesTransactions`, `PageParametres`, `PageAccueilPublique`, `PageEspaceComptable`, `PageDocuments`, `PageRapports`) en validation explicite (`noValidate` + alertes `role="alert"`).
- Corrections responsive pour éviter tout débordement horizontal sur mobile (`375px`), tablette (`768px`) et bureau (`1440px`).
