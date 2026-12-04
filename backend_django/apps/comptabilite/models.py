"""Modèles comptables : plan comptable, écritures scellées SHA-256, immobilisations, budgets et étalements."""
import hashlib
import json
import uuid
from django.core.exceptions import ValidationError
from django.db import models, transaction
from apps.noyau.devises import valider_code_devise_iso
from apps.noyau.models import Entreprise, ModeleEntreprise, PeriodeFiscale


class CompteComptable(ModeleEntreprise):
    class Nature(models.TextChoices):
        ACTIF = "actif", "Actif"
        PASSIF = "passif", "Passif"
        CAPITAUX = "capitaux", "Capitaux propres"
        PRODUITS = "produits", "Produits"
        CHARGES = "charges", "Charges"

    code = models.CharField(max_length=20)
    name = models.CharField(max_length=160)
    type = models.CharField(max_length=32)
    nature = models.CharField(max_length=16, choices=Nature.choices)
    normal_balance = models.CharField(max_length=8, default="debit")
    parent_code = models.CharField(max_length=20, blank=True, default="")
    currency = models.CharField(max_length=3, default="USD", validators=[valider_code_devise_iso])
    is_active = models.BooleanField(default=True)
    is_system = models.BooleanField(default=False)
    description = models.TextField(blank=True, default="")

    class Meta:
        unique_together = [("entreprise", "code")]
        ordering = ["code"]


class EcritureComptable(ModeleEntreprise):
    class Journal(models.TextChoices):
        VE = "VE", "Ventes"
        AC = "AC", "Achats"
        BQ = "BQ", "Banque & Caisse"
        OD = "OD", "Opérations Diverses"
        PA = "PA", "Paie"
        IM = "IM", "Immobilisations & Stocks"
        AN = "AN", "À-Nouveaux"

    class Statut(models.TextChoices):
        VALIDEE = "validée", "Validée"
        EXTOURNEE = "extournée", "Extournée"

    entry_number = models.CharField(max_length=40)
    date = models.DateField()
    journal = models.CharField(max_length=4, choices=Journal.choices)
    reference = models.CharField(max_length=120, blank=True, default="")
    memo = models.TextField(blank=True, default="")
    status = models.CharField(max_length=16, choices=Statut.choices, default=Statut.VALIDEE)
    reversed_by_id = models.UUIDField(null=True, blank=True)
    reverses_entry_id = models.UUIDField(null=True, blank=True)
    source_type = models.CharField(max_length=40, default="ecriture_manuelle")
    source_id = models.CharField(max_length=64, blank=True, default="")
    is_recurring = models.BooleanField(default=False)
    recurring_frequency = models.CharField(max_length=24, blank=True, default="")
    created_by = models.CharField(max_length=120)
    chain_index = models.PositiveIntegerField(default=0)
    previous_hash = models.CharField(max_length=64, default="GENESIS")
    hash = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        unique_together = [("entreprise", "entry_number")]
        ordering = ["-date", "-chain_index"]

    @classmethod
    def verifier_periode_ouverte(cls, entreprise: Entreprise, date_ecriture):
        periode_bloquee = PeriodeFiscale.objects.filter(
            entreprise=entreprise,
            is_locked=True,
            start_date__lte=date_ecriture,
            end_date__gte=date_ecriture,
        ).first()
        if periode_bloquee:
            raise ValidationError(f"Écriture refusée : la période « {periode_bloquee.name} » est verrouillée.")

    @classmethod
    @transaction.atomic
    def comptabiliser_avec_lignes(cls, *, entreprise: Entreprise, lignes_data: list[dict], **kwargs) -> "EcritureComptable":
        cls.verifier_periode_ouverte(entreprise, kwargs["date"])
        lignes_actives = [l for l in lignes_data if (l.get("debit_cents", 0) > 0 or l.get("credit_cents", 0) > 0)]
        if len(lignes_actives) < 2:
            raise ValidationError("Une écriture comptable valide doit comporter au moins deux lignes non nulles.")
        total_debit = sum(int(l.get("debit_cents", 0)) for l in lignes_actives)
        total_credit = sum(int(l.get("credit_cents", 0)) for l in lignes_actives)
        if total_debit <= 0 or total_debit != total_credit:
            raise ValidationError(f"Écriture déséquilibrée : débit={total_debit} cts, crédit={total_credit} cts.")

        dernier = cls.objects.select_for_update().filter(entreprise=entreprise).order_by("-chain_index").first()
        index_suivant = (dernier.chain_index + 1) if dernier else 0
        prev_hash = dernier.hash if dernier and dernier.hash else "GENESIS"

        ecriture = cls.objects.create(
            entreprise=entreprise,
            chain_index=index_suivant,
            previous_hash=prev_hash,
            **kwargs,
        )
        for ligne in lignes_actives:
            LigneEcriture.objects.create(ecriture=ecriture, **ligne)

        charge = json.dumps(
            {
                "chain_index": index_suivant,
                "previous_hash": prev_hash,
                "entry_number": ecriture.entry_number,
                "date": str(ecriture.date),
                "journal": ecriture.journal,
                "lines": [
                    {
                        "account_code": l["account_code"],
                        "debit_cents": int(l.get("debit_cents", 0)),
                        "credit_cents": int(l.get("credit_cents", 0)),
                    }
                    for l in lignes_actives
                ],
            },
            sort_keys=True,
            ensure_ascii=False,
        )
        ecriture.hash = hashlib.sha256(charge.encode("utf-8")).hexdigest()
        ecriture.save(update_fields=["hash"])
        return ecriture


class LigneEcriture(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ecriture = models.ForeignKey(EcritureComptable, on_delete=models.CASCADE, related_name="lines")
    account = models.ForeignKey(CompteComptable, on_delete=models.PROTECT)
    account_code = models.CharField(max_length=20)
    account_name = models.CharField(max_length=160)
    description = models.CharField(max_length=255, blank=True, default="")
    debit_cents = models.BigIntegerField(default=0)
    credit_cents = models.BigIntegerField(default=0)
    currency = models.CharField(max_length=3, default="USD", validators=[valider_code_devise_iso])
    foreign_amount_cents = models.BigIntegerField(null=True, blank=True)
    exchange_rate = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    contact_id = models.CharField(max_length=64, blank=True, default="")
    contact_name = models.CharField(max_length=160, blank=True, default="")
    cost_center_id = models.CharField(max_length=64, blank=True, default="")
    location_id = models.CharField(max_length=64, blank=True, default="")
    project_id = models.CharField(max_length=64, blank=True, default="")
    tax_rate_id = models.CharField(max_length=64, blank=True, default="")


class Immobilisation(ModeleEntreprise):
    code = models.CharField(max_length=32)
    name = models.CharField(max_length=160)
    category = models.CharField(max_length=80)
    acquisition_date = models.DateField()
    acquisition_cost_cents = models.BigIntegerField()
    residual_value_cents = models.BigIntegerField(default=0)
    useful_life_years = models.PositiveSmallIntegerField()
    method = models.CharField(max_length=16, default="lineaire")
    asset_account_id = models.CharField(max_length=64)
    accumulated_dep_account_id = models.CharField(max_length=64)
    expense_dep_account_id = models.CharField(max_length=64)
    accumulated_dep_cents = models.BigIntegerField(default=0)
    status = models.CharField(max_length=16, default="en_service")
    disposal_date = models.DateField(null=True, blank=True)
    disposal_amount_cents = models.BigIntegerField(null=True, blank=True)


class LigneBudget(ModeleEntreprise):
    fiscal_year = models.CharField(max_length=32)
    account = models.ForeignKey(CompteComptable, on_delete=models.CASCADE)
    cost_center_id = models.CharField(max_length=64, blank=True, default="")
    project_id = models.CharField(max_length=64, blank=True, default="")
    monthly_amounts_cents = models.JSONField(default=list)


class CalendrierEtalement(ModeleEntreprise):
    code = models.CharField(max_length=40)
    kind = models.CharField(max_length=32)
    label = models.CharField(max_length=180)
    source_doc_number = models.CharField(max_length=64, blank=True, default="")
    total_amount_cents = models.BigIntegerField()
    start_date = models.DateField()
    months_count = models.PositiveSmallIntegerField()
    balance_account_id = models.CharField(max_length=64)
    recognition_account_id = models.CharField(max_length=64)
    installments = models.JSONField(default=list)
    status = models.CharField(max_length=16, default="en_cours")


class TacheRevisionComptable(ModeleEntreprise):
    category = models.CharField(max_length=64)
    title = models.CharField(max_length=200)
    is_completed = models.BooleanField(default=False)
    assigned_to = models.CharField(max_length=120)
    due_date = models.DateField()


class CommentaireComptable(ModeleEntreprise):
    target_type = models.CharField(max_length=64)
    target_id = models.CharField(max_length=64)
    target_label = models.CharField(max_length=160)
    author_name = models.CharField(max_length=120)
    message = models.TextField()
    is_resolved = models.BooleanField(default=False)


class VueRapportEnregistree(ModeleEntreprise):
    name = models.CharField(max_length=160)
    report_tab = models.CharField(max_length=32)
    start_date = models.DateField()
    end_date = models.DateField()
    cost_center_id = models.CharField(max_length=64, blank=True, default="")
    location_id = models.CharField(max_length=64, blank=True, default="")
    compare_prior = models.BooleanField(default=False)
    show_percent_of_revenue = models.BooleanField(default=False)
