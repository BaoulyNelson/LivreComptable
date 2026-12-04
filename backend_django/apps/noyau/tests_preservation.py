"""Tests de non-régression pour les fonctionnalités propres à LivreComptable (packs pays, devises, géo, fuseaux)."""
from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.test import APITestCase

from apps.noyau.devises import obtenir_decimales_devise, valider_code_devise_iso
from apps.noyau.packs_pays import lister_packs_pays, resoudre_geo_depuis_requete
from apps.noyau.utils_timezone import normaliser_fuseau_horaire


class PreservationFonctionnalitesLivreComptableTests(APITestCase):
    def test_packs_pays_et_geo_defaults_conserves(self):
        packs = {p["code"]: p for p in lister_packs_pays()}
        for attendu in ("HT_PCGH", "FR_PCG", "OHADA_SYSCOHADA", "US_GAAP", "CA_ASPE", "DO_NIIF", "INTL_IFRS"):
            self.assertIn(attendu, packs)

        geo_ht = resoudre_geo_depuis_requete("HT")
        self.assertEqual(geo_ht["country_pack_code"], "HT_PCGH")
        self.assertEqual(geo_ht["primary_currency"], "HTG")
        self.assertEqual(geo_ht["timezone"], "America/Port-au-Prince")

        resp = self.client.get("/api/v1/geo-defaults/", HTTP_CF_IPCOUNTRY="SN")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["country_pack_code"], "OHADA_SYSCOHADA")
        self.assertEqual(resp.data["primary_currency"], "XOF")

    def test_validation_devises_iso_et_fuseaux_horaires(self):
        self.assertEqual(valider_code_devise_iso("htg"), "HTG")
        self.assertEqual(obtenir_decimales_devise("XOF"), 0)
        self.assertEqual(obtenir_decimales_devise("TND"), 3)
        self.assertEqual(obtenir_decimales_devise("USD"), 2)
        with self.assertRaises(ValidationError):
            valider_code_devise_iso("XXX_INVALIDE")

        self.assertEqual(normaliser_fuseau_horaire("America/Port-au-Prince"), "America/Port-au-Prince")
        self.assertEqual(normaliser_fuseau_horaire("Fuseau/Inexistant"), "UTC")
