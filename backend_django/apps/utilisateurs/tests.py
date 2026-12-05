"""Tests isolés (sans e-mails réels) pour les invitations, le RBAC et la réinitialisation de mot de passe."""
import uuid
from datetime import timedelta

from django.core import mail
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.noyau.models import Entreprise, EspaceSnapshot
from apps.utilisateurs.models import InvitationUtilisateur, MembreEntreprise, Utilisateur


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    DEFAULT_FROM_EMAIL="noreply@clairlivre.test",
)
class InvitationsEtRbacTests(APITestCase):
    def setUp(self):
        self.entreprise_a = Entreprise.objects.create(
            name="Société Alpha",
            primary_currency="USD",
        )
        self.entreprise_b = Entreprise.objects.create(
            name="Société Beta",
            primary_currency="USD",
        )

        self.owner = Utilisateur.objects.create_user(
            email="owner@alpha.test",
            password="OwnerPassword!2026",
            full_name="Alice Propriétaire",
        )
        self.membre_owner = MembreEntreprise.objects.create(
            utilisateur=self.owner,
            entreprise=self.entreprise_a,
            role=MembreEntreprise.Role.PROPRIETAIRE,
            is_active=True,
        )

        self.admin = Utilisateur.objects.create_user(
            email="admin@alpha.test",
            password="AdminPassword!2026",
            full_name="Bruno Admin",
        )
        self.membre_admin = MembreEntreprise.objects.create(
            utilisateur=self.admin,
            entreprise=self.entreprise_a,
            role=MembreEntreprise.Role.ADMINISTRATEUR,
            is_active=True,
        )

        self.employe = Utilisateur.objects.create_user(
            email="employe@alpha.test",
            password="EmployePassword!2026",
            full_name="Claire Employée",
        )
        self.membre_employe = MembreEntreprise.objects.create(
            utilisateur=self.employe,
            entreprise=self.entreprise_a,
            role=MembreEntreprise.Role.EMPLOYE,
            is_active=True,
        )

        self.autre_user = Utilisateur.objects.create_user(
            email="membre@beta.test",
            password="BetaPassword!2026",
            full_name="David Beta",
        )
        self.membre_autre = MembreEntreprise.objects.create(
            utilisateur=self.autre_user,
            entreprise=self.entreprise_b,
            role=MembreEntreprise.Role.EMPLOYE,
            is_active=True,
        )

        # Snapshot initial avec un identifiant historique usr_... pour l'employé d'Alpha
        self.legacy_emp_id = "usr_legacy_alpha_001"
        self.legacy_beta_id = "usr_legacy_beta_999"
        EspaceSnapshot.objects.update_or_create(
            id=1,
            defaults={
                "schema_version": 3,
                "payload": {
                    "version": 3,
                    "schemaVersion": 3,
                    "activeCompanyId": str(self.entreprise_a.id),
                    "darkMode": False,
                    "companies": {
                        str(self.entreprise_a.id): {
                            "settings": {"id": str(self.entreprise_a.id), "name": "Société Alpha"},
                            "users": [
                                {
                                    "id": str(self.owner.id),
                                    "name": self.owner.full_name,
                                    "email": self.owner.email,
                                    "role": "Propriétaire",
                                    "isActive": True,
                                },
                                {
                                    "id": self.legacy_emp_id,
                                    "name": self.employe.full_name,
                                    "email": self.employe.email,
                                    "role": "Employé",
                                    "isActive": True,
                                },
                            ],
                            "invitations": [],
                            "salesDocuments": [],
                            "accountantComments": [],
                            "accountantChecklist": [],
                            "auditLogs": [],
                        },
                        str(self.entreprise_b.id): {
                            "settings": {"id": str(self.entreprise_b.id), "name": "Société Beta"},
                            "users": [
                                {
                                    "id": self.legacy_beta_id,
                                    "name": self.autre_user.full_name,
                                    "email": self.autre_user.email,
                                    "role": "Employé",
                                    "isActive": True,
                                }
                            ],
                            "invitations": [],
                            "salesDocuments": [],
                            "accountantComments": [],
                            "accountantChecklist": [],
                            "auditLogs": [],
                        },
                    },
                },
            },
        )

        self.client_owner = APIClient()
        self.client_owner.force_authenticate(user=self.owner)
        self.headers_a = {"HTTP_X_COMPANY_ID": str(self.entreprise_a.id)}

    def test_invitation_cabinet_persistee_email_locmem_et_doublon_bloque(self):
        mail.outbox.clear()
        res = self.client_owner.post(
            "/api/v1/auth/invitations/",
            {"email": "cabinet.cpa@example.test", "role": "Comptable externe"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res.status_code, 201)
        self.assertTrue(res.data.get("ok"))
        inv_data = res.data.get("invitation") or {}
        self.assertEqual(inv_data.get("role"), "Comptable externe")
        self.assertTrue(
            InvitationUtilisateur.objects.filter(
                entreprise=self.entreprise_a,
                email="cabinet.cpa@example.test",
                role="Comptable externe",
                status="en_attente",
            ).exists()
        )
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("cabinet.cpa@example.test", mail.outbox[0].to)

        # Doublon en attente refusé (400)
        res_dup = self.client_owner.post(
            "/api/v1/auth/invitations/",
            {"email": "cabinet.cpa@example.test", "role": "Comptable externe"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_dup.status_code, 400)

    def test_acceptation_invitation_simplifiee_2_champs_et_rbac_comptable_externe(self):
        res_inv = self.client_owner.post(
            "/api/v1/auth/invitations/",
            {
                "email": "cpa.externe@example.test",
                "recipientName": "Cabinet Révision",
                "role": "Comptable externe",
            },
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_inv.status_code, 201)
        code = res_inv.data["invitation"]["code"]

        anon = APIClient()
        # Mot de passe trop court (< 8 car.) refusé pour un nouveau compte
        res_short = anon.post(
            "/api/v1/auth/invitation/",
            {"codeOrEmail": code, "password": "Ab1!"},
            format="json",
        )
        self.assertEqual(res_short.status_code, 400)

        # Acceptation valide avec UNIQUEMENT codeOrEmail + password
        res_ok = anon.post(
            "/api/v1/auth/invitation/",
            {"codeOrEmail": code, "password": "CabinetSecure!2026"},
            format="json",
        )
        self.assertIn(res_ok.status_code, (200, 201))
        self.assertTrue(res_ok.data.get("ok"))

        cpa = Utilisateur.objects.get(email="cpa.externe@example.test")
        membre_cpa = MembreEntreprise.objects.get(utilisateur=cpa, entreprise=self.entreprise_a)
        self.assertEqual(membre_cpa.role, MembreEntreprise.Role.COMPTABLE_EXTERNE)

        client_cpa = APIClient()
        client_cpa.force_authenticate(user=cpa)

        # Comptable externe ne peut PAS inviter un utilisateur
        res_forbid_inv = client_cpa.post(
            "/api/v1/auth/invitations/",
            {"email": "intrus@example.test", "role": "Administrateur"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_forbid_inv.status_code, 403)

        # Comptable externe ne peut PAS modifier salesDocuments ni users via snapshot PUT
        snap = EspaceSnapshot.objects.get(id=1).payload
        snap_facture = {
            **snap,
            "companies": {
                **snap["companies"],
                str(self.entreprise_a.id): {
                    **snap["companies"][str(self.entreprise_a.id)],
                    "salesDocuments": [{"id": "inv_hack", "number": "FAC-HACK"}],
                },
            },
        }
        res_forbid_sales = client_cpa.put(
            "/api/v1/noyau/espace/",
            {"workspace": snap_facture},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_forbid_sales.status_code, 403)

        # Comptable externe PEUT ajouter un commentaire de révision
        snap_comment = {
            **snap,
            "companies": {
                **snap["companies"],
                str(self.entreprise_a.id): {
                    **snap["companies"][str(self.entreprise_a.id)],
                    "accountantComments": [
                        {
                            "id": "acm_1",
                            "targetType": "Transaction",
                            "targetId": "FAC-1",
                            "targetLabel": "FAC-1",
                            "authorName": "Cabinet Révision",
                            "message": "Pièce justificative demandée.",
                            "isResolved": False,
                        }
                    ],
                },
            },
        }
        res_allow_comment = client_cpa.put(
            "/api/v1/noyau/espace/",
            {"workspace": snap_comment},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_allow_comment.status_code, 200)

    def test_reinitialisation_mdp_uuid_et_identifiant_historique_usr(self):
        # 1. Par identifiant historique usr_... résolu dans l'entreprise active
        cv_avant = self.employe.credential_version
        res_legacy = self.client_owner.post(
            f"/api/v1/auth/membres/{self.legacy_emp_id}/reinitialiser-mot-de-passe/",
            {
                "mode": "temp_password",
                "temporaryPassword": "TempLegacy!2026",
                "mustChangePassword": True,
            },
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_legacy.status_code, 200)
        self.employe.refresh_from_db()
        self.assertTrue(self.employe.check_password("TempLegacy!2026"))
        self.assertEqual(self.employe.credential_version, cv_avant + 1)

        # 2. Par UUID de MembreEntreprise
        res_uuid = self.client_owner.post(
            f"/api/v1/auth/membres/{self.membre_employe.id}/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "TempMemberUuid!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_uuid.status_code, 200)
        self.employe.refresh_from_db()
        self.assertTrue(self.employe.check_password("TempMemberUuid!2026"))

        # 3. Par UUID d'Utilisateur
        res_user_uuid = self.client_owner.post(
            f"/api/v1/auth/membres/{self.employe.id}/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "TempUserUuid!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_user_uuid.status_code, 200)
        self.employe.refresh_from_db()
        self.assertTrue(self.employe.check_password("TempUserUuid!2026"))

    def test_reinitialisation_mdp_echecs_sans_500_ni_alteration(self):
        hash_emp_avant = self.employe.password
        cv_emp_avant = self.employe.credential_version
        hash_beta_avant = self.autre_user.password
        cv_beta_avant = self.autre_user.credential_version
        hash_owner_avant = self.owner.password
        cv_owner_avant = self.owner.credential_version

        # Identifiant malformé -> 400 (jamais 500)
        res_bad = self.client_owner.post(
            "/api/v1/auth/membres/bad$id!chars/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "ValidPass!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_bad.status_code, 400)

        # Identifiant usr_... inconnu -> 404 (jamais 500)
        res_unknown = self.client_owner.post(
            "/api/v1/auth/membres/usr_inexistant_123/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "ValidPass!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_unknown.status_code, 404)

        # Isolation multi-entreprises : UUID et usr_... de Beta refusés depuis Alpha -> 404
        res_cross_uuid = self.client_owner.post(
            f"/api/v1/auth/membres/{self.membre_autre.id}/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "ValidPass!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_cross_uuid.status_code, 404)

        res_cross_legacy = self.client_owner.post(
            f"/api/v1/auth/membres/{self.legacy_beta_id}/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "ValidPass!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_cross_legacy.status_code, 404)

        # UUID aléatoire -> 404
        res_rand = self.client_owner.post(
            f"/api/v1/auth/membres/{uuid.uuid4()}/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "ValidPass!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_rand.status_code, 404)

        # RBAC : un Administrateur ne peut pas réinitialiser le Propriétaire -> 403
        client_admin = APIClient()
        client_admin.force_authenticate(user=self.admin)
        res_admin_owner = client_admin.post(
            f"/api/v1/auth/membres/{self.owner.id}/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "HackOwner!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_admin_owner.status_code, 403)

        # RBAC : un Employé ne peut réinitialiser personne -> 403
        client_emp = APIClient()
        client_emp.force_authenticate(user=self.employe)
        res_emp = client_emp.post(
            f"/api/v1/auth/membres/{self.admin.id}/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "HackAdmin!2026"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_emp.status_code, 403)

        # Mot de passe faible -> 400
        res_weak = self.client_owner.post(
            f"/api/v1/auth/membres/{self.legacy_emp_id}/reinitialiser-mot-de-passe/",
            {"mode": "temp_password", "temporaryPassword": "123"},
            format="json",
            **self.headers_a,
        )
        self.assertEqual(res_weak.status_code, 400)

        # Aucun mot de passe ni credential_version n'a changé
        self.employe.refresh_from_db()
        self.autre_user.refresh_from_db()
        self.owner.refresh_from_db()
        self.assertEqual(self.employe.password, hash_emp_avant)
        self.assertEqual(self.employe.credential_version, cv_emp_avant)
        self.assertEqual(self.autre_user.password, hash_beta_avant)
        self.assertEqual(self.autre_user.credential_version, cv_beta_avant)
        self.assertEqual(self.owner.password, hash_owner_avant)
        self.assertEqual(self.owner.credential_version, cv_owner_avant)

    def test_acceptation_invitation_compte_existant_exige_bon_mot_de_passe(self):
        inv = InvitationUtilisateur.objects.create(
            entreprise=self.entreprise_a,
            code="INV-EXIST-2026",
            email=self.autre_user.email,
            recipient_name=self.autre_user.full_name,
            role=MembreEntreprise.Role.COMPTABLE_EXTERNE,
            invited_by=self.owner,
            expires_at=timezone.now() + timedelta(days=7),
            status="en_attente",
        )
        anon = APIClient()
        res_wrong = anon.post(
            "/api/v1/auth/invitation/",
            {"codeOrEmail": inv.code, "password": "MauvaisPassword!2026"},
            format="json",
        )
        self.assertEqual(res_wrong.status_code, 400)
        self.assertFalse(
            MembreEntreprise.objects.filter(
                utilisateur=self.autre_user, entreprise=self.entreprise_a
            ).exists()
        )
        res_right = anon.post(
            "/api/v1/auth/invitation/",
            {"codeOrEmail": inv.code, "password": "BetaPassword!2026"},
            format="json",
        )
        self.assertIn(res_right.status_code, (200, 201))
        self.assertTrue(
            MembreEntreprise.objects.filter(
                utilisateur=self.autre_user,
                entreprise=self.entreprise_a,
                role=MembreEntreprise.Role.COMPTABLE_EXTERNE,
            ).exists()
        )
