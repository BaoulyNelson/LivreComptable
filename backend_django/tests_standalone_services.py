"""Tests unitaires Python autonomes pour les services purs (calcul de paie Decimal & numérotation factures).

Exécution directe sans dépendance Django requise :
    python3 -m unittest backend_django/tests_standalone_services.py
"""
from decimal import Decimal
import sys
from pathlib import Path
import unittest

BASE_BACKEND = Path(__file__).resolve().parent
if str(BASE_BACKEND) not in sys.path:
    sys.path.insert(0, str(BASE_BACKEND))

from apps.noyau.matrice_rbac import calculer_permissions_role  # noqa: E402
from apps.noyau.regles_arrondi import (  # noqa: E402
    calculer_ligne_montant_brut_centimes,
    calculer_remise_centimes,
    calculer_taxe_centimes,
    convertir_devise_centimes,
)
from apps.paie_projets.services_paie import (  # noqa: E402
    AVERTISSEMENT_REGLES_PAIE,
    PACKS_REGLES_PAIE,
    calculer_impot_revenu_mensuel_selon_pack,
    calculer_montants_bulletin_paie,
)
from apps.ventes.services import (  # noqa: E402
    calculer_montant_temps_decimal,
    selectionner_prochain_numero_libre,
)


class ServicesPaieEtFacturationStandaloneTests(unittest.TestCase):
    def test_numerotation_evite_collision_avec_numero_intermediaire_et_trou(self):
        # Si count() == 2 (0001 et 0003 existants), count()+1 donnerait FAC-2026-0003 en collision !
        existants = ["FAC-2026-0001", "FAC-2026-0003"]
        prochain = selectionner_prochain_numero_libre("FAC", 2026, existants)
        self.assertEqual(prochain, "FAC-2026-0004")

        # Autre année ou préfixe vide
        self.assertEqual(selectionner_prochain_numero_libre("FAC", 2026, []), "FAC-2026-0001")
        self.assertEqual(
            selectionner_prochain_numero_libre("INV", 2026, ["INV-2026-0002", "FAC-2026-0099"]),
            "INV-2026-0003",
        )

    def test_regles_arrondi_decimal_tca_remise_et_change(self):
        # 2.5 * 333 = 832.5 -> 833 (ROUND_HALF_UP)
        self.assertEqual(calculer_ligne_montant_brut_centimes(Decimal("2.5"), 333), 833)
        # Remise 15% sur 333 = 49.95 -> 50
        self.assertEqual(calculer_remise_centimes(333, Decimal("15")), 50)
        # TCA 10% sur 1005 = 100.5 -> 101 (ROUND_HALF_UP, pas ROUND_HALF_EVEN)
        self.assertEqual(calculer_taxe_centimes(1005, Decimal("10")), 101)
        # Conversion USD -> HTG (10.00 USD * 131.55 = 1315.50 HTG -> 131550 centimes)
        self.assertEqual(convertir_devise_centimes(1000, Decimal("131.55"), 2, 2), 131550)
        with self.assertRaises(ValueError):
            calculer_taxe_centimes(-10, Decimal("10"))
        with self.assertRaises(ValueError):
            convertir_devise_centimes(1000, Decimal("0"))

    def test_matrice_rbac_canonique(self):
        lecture = calculer_permissions_role("Lecture seule")
        self.assertTrue(lecture["estLectureSeule"])
        for k, val in lecture.items():
            if k != "estLectureSeule":
                self.assertFalse(val, f"Lecture seule ne doit pas avoir {k}")

        caissier = calculer_permissions_role("Caissier")
        self.assertTrue(caissier["peutEcrireVentes"])
        self.assertFalse(caissier["peutGererParametres"])
        self.assertFalse(caissier["peutGererUtilisateurs"])
        self.assertFalse(caissier["peutApprouverAchats"])
        self.assertFalse(caissier["peutEcrirePaie"])
        self.assertFalse(caissier["peutReinitialiserEspace"])

        proprio = calculer_permissions_role("Propriétaire")
        self.assertTrue(proprio["peutGererParametres"])
        self.assertTrue(proprio["peutApprouverAchats"])
        self.assertFalse(proprio["estLectureSeule"])

    def test_calcul_montant_temps_decimal_sans_derive_float(self):
        # 1.50 * 3333 = 4999.5 -> 5000 en ROUND_HALF_UP
        self.assertEqual(calculer_montant_temps_decimal(Decimal("1.50"), 3333), 5000)
        # 0.10 + 0.20 type cas binaire float problématique : Decimal("0.30") * 1005 = 301.5 -> 302
        self.assertEqual(calculer_montant_temps_decimal(Decimal("0.30"), 1005), 302)
        # Rejet des saisies <= 0 ou taux négatif
        with self.assertRaises(ValueError):
            calculer_montant_temps_decimal(Decimal("0"), 1000)
        with self.assertRaises(ValueError):
            calculer_montant_temps_decimal(Decimal("-1.5"), 1000)
        with self.assertRaises(ValueError):
            calculer_montant_temps_decimal(Decimal("1.0"), -100)

    def test_calcul_bulletin_paie_ht_indicatif_et_rejets_negatifs(self):
        res = calculer_montants_bulletin_paie(
            base_salary_cents=3_000_000,
            overtime_cents=200_000,
            bonus_cents=100_000,
            allowance_cents=500_000,
            other_deductions_cents=50_000,
            country_pack_code="HT_PCGH",
            base_currency="HTG",
        )
        self.assertEqual(res["gross_salary_cents"], 3_800_000)
        self.assertEqual(res["ona_employee_cents"], 180_000)  # 6% de 30_000 HTG
        self.assertEqual(res["ona_employer_cents"], 180_000)
        self.assertEqual(res["ofatma_employer_cents"], 60_000)  # 2% de 30_000 HTG
        self.assertEqual(res["net_payable_cents"], res["gross_salary_cents"] - res["ona_employee_cents"] - res["iri_tax_cents"] - 50_000)
        self.assertEqual(res["total_employer_cost_cents"], res["gross_salary_cents"] + res["ona_employer_cents"] + res["ofatma_employer_cents"])
        self.assertIn("indicatif", res["tax_disclaimer"].lower())
        self.assertEqual(res["tax_disclaimer"], AVERTISSEMENT_REGLES_PAIE)

        # Tranche exonérée HTG (<= 5 000 HTG/mois) => IRI = 0
        self.assertEqual(calculer_impot_revenu_mensuel_selon_pack(500_000, "HT_PCGH", "HTG"), 0)

        # Montants négatifs ou net négatif refusés
        with self.assertRaises(ValueError):
            calculer_montants_bulletin_paie(base_salary_cents=-1)
        with self.assertRaises(ValueError):
            calculer_montants_bulletin_paie(base_salary_cents=100_000, other_deductions_cents=500_000)

    def test_tous_les_packs_pays_presents(self):
        for code in ("HT_PCGH", "FR_PCG", "OHADA_SYSCOHADA", "US_GAAP", "CA_ASPE", "DO_NIIF", "INTL_IFRS"):
            self.assertIn(code, PACKS_REGLES_PAIE)
            res = calculer_montants_bulletin_paie(
                base_salary_cents=500_000,
                country_pack_code=code,
                base_currency=PACKS_REGLES_PAIE[code]["primary_currency"],
            )
            self.assertGreater(res["net_payable_cents"], 0)
            self.assertGreaterEqual(res["total_employer_cost_cents"], res["gross_salary_cents"])


if __name__ == "__main__":
    unittest.main()
