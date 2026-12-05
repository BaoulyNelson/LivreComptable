"""Tests d'isolation multi-entreprises par jeton de session, RBAC strict et absence de snapshot."""
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from apps.noyau.models import Entreprise
from apps.utilisateurs.models import MembreEntreprise, Utilisateur


class IsolationSessionEtRbacTests(APITestCase):
    def setUp(self):
        self.client = APIClient()
        self.ent_a = Entreprise.objects.create(name="Entreprise Alpha", primary_currency="HTG")
        self.ent_b = Entreprise.objects.create(name="Entreprise Beta", primary_currency="USD")

        self.proprio_a = Utilisateur.objects.create_user(
            email="proprio@alpha.test", full_name="Propriétaire Alpha"
        )
        MembreEntreprise.objects.create(
            utilisateur=self.proprio_a, entreprise=self.ent_a, role=MembreEntreprise.Role.PROPRIETAIRE
        )

        self.lecture_a = Utilisateur.objects.create_user(
            email="lecture@alpha.test", full_name="Lecteur Alpha"
        )
        MembreEntreprise.objects.create(
            utilisateur=self.lecture_a, entreprise=self.ent_a, role=MembreEntreprise.Role.LECTURE_SEULE
        )

        self.caissier_a = Utilisateur.objects.create_user(
            email="caissier@alpha.test", full_name="Caissier Alpha"
        )
        MembreEntreprise.objects.create(
            utilisateur=self.caissier_a, entreprise=self.ent_a, role=MembreEntreprise.Role.CAISSIER
        )

    def test_snapshot_et_reset_http_supprimes(self):
        self.client.force_authenticate(user=self.proprio_a, token={"company_id": str(self.ent_a.id)})
        resp_get = self.client.get("/api/v1/noyau/espace/")
        resp_put = self.client.put("/api/v1/noyau/espace/", {"workspace": {}}, format="json")
        resp_reset = self.client.post("/api/v1/noyau/espace/reinitialiser/", {}, format="json")
        self.assertEqual(resp_get.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(resp_put.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(resp_reset.status_code, status.HTTP_404_NOT_FOUND)

    def test_isolation_entreprise_ignore_entete_et_verifie_appartenance(self):
        self.client.force_authenticate(user=self.proprio_a, token={"company_id": str(self.ent_a.id)})
        # Un en-tête X-Company-Id arbitraire ne bascule pas vers ent_b
        resp_perms = self.client.get(
            "/api/v1/noyau/permissions/",
            HTTP_X_COMPANY_ID=str(self.ent_b.id),
        )
        self.assertEqual(resp_perms.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_perms.data["companyId"], str(self.ent_a.id))

        # Changement explicite vers une entreprise dont on n'est pas membre -> 403
        resp_switch = self.client.post(
            "/api/v1/noyau/entreprise-active/",
            {"companyId": str(self.ent_b.id)},
            format="json",
        )
        self.assertEqual(resp_switch.status_code, status.HTTP_403_FORBIDDEN)

    def test_lecture_seule_et_caissier_bloques_en_ecriture_interdite(self):
        self.client.force_authenticate(user=self.lecture_a, token={"company_id": str(self.ent_a.id)})
        resp_plan = self.client.post(
            "/api/v1/noyau/rapports-planifies/",
            {"report_type": "bilan", "recipient_email": "c@alpha.test", "frequency": "mensuel"},
            format="json",
        )
        self.assertEqual(resp_plan.status_code, status.HTTP_403_FORBIDDEN)

        resp_piece = self.client.post(
            "/api/v1/noyau/pieces-jointes/",
            {
                "file_name": "test.pdf",
                "file_type": "application/pdf",
                "size_bytes": 1200,
                "fiscal_year": "2026",
                "uploaded_by": "Lecteur Alpha",
            },
            format="json",
        )
        self.assertEqual(resp_piece.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.caissier_a, token={"company_id": str(self.ent_a.id)})
        resp_param = self.client.patch(
            f"/api/v1/noyau/entreprises/{self.ent_a.id}/",
            {"expense_approval_threshold_cents": 1},
            format="json",
        )
        self.assertEqual(resp_param.status_code, status.HTTP_403_FORBIDDEN)
