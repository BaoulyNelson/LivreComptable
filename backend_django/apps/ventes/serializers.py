from decimal import Decimal
import uuid
from django.db import transaction
from rest_framework import serializers

from apps.banque.models import CompteBancaire
from apps.comptabilite.models import CompteComptable
from apps.noyau.models import CentreCout, Entrepot, Etablissement, TauxTaxe
from apps.noyau.validators import (
    obtenir_entreprise_contexte,
    valider_appartenance_entreprise,
    valider_uuid_appartenance,
)
from apps.paie_projets.models import Projet
from .models import (
    AvisClient,
    Client,
    ContratClient,
    DocumentVente,
    EncaissementClient,
    LigneDocumentVente,
    MouvementStock,
    OpportuniteCrm,
    Produit,
)


class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = "__all__"
        read_only_fields = ["entreprise"]

    def validate(self, attrs: dict) -> dict:
        entreprise = obtenir_entreprise_contexte(self)
        valider_uuid_appartenance(TauxTaxe, attrs.get("default_tax_id"), entreprise, "default_tax_id", "La taxe par défaut")
        return attrs


class ProduitSerializer(serializers.ModelSerializer):
    class Meta:
        model = Produit
        fields = "__all__"
        read_only_fields = ["entreprise"]

    def validate(self, attrs: dict) -> dict:
        entreprise = obtenir_entreprise_contexte(self)
        valider_uuid_appartenance(TauxTaxe, attrs.get("tax_rate_id"), entreprise, "tax_rate_id", "Le taux de taxe")
        valider_uuid_appartenance(CompteComptable, attrs.get("sales_account_id"), entreprise, "sales_account_id", "Le compte de ventes")
        valider_uuid_appartenance(CompteComptable, attrs.get("cogs_account_id"), entreprise, "cogs_account_id", "Le compte de coût des ventes")
        valider_uuid_appartenance(CompteComptable, attrs.get("inventory_account_id"), entreprise, "inventory_account_id", "Le compte de stock")
        for champ in ("sale_price_cents", "purchase_cost_cents"):
            if attrs.get(champ, 0) < 0:
                raise serializers.ValidationError({champ: "Les montants ne peuvent pas être négatifs."})
        return attrs


class MouvementStockSerializer(serializers.ModelSerializer):
    class Meta:
        model = MouvementStock
        fields = "__all__"
        read_only_fields = ["entreprise", "journal_entry_id"]

    def validate(self, attrs: dict) -> dict:
        entreprise = obtenir_entreprise_contexte(self)
        valider_appartenance_entreprise(attrs.get("product"), entreprise, "product", "Le produit")
        valider_uuid_appartenance(Entrepot, attrs.get("warehouse_id"), entreprise, "warehouse_id", "L'entrepôt")
        return attrs


class LigneDocumentVenteSerializer(serializers.ModelSerializer):
    class Meta:
        model = LigneDocumentVente
        fields = [
            "id",
            "product",
            "description",
            "quantity",
            "unit_price_cents",
            "discount_percent",
            "tax_rate_id",
            "account_id",
            "cost_center_id",
            "location_id",
            "project_id",
            "billable_customer_id",
            "subtotal_cents",
            "tax_cents",
            "total_cents",
        ]

    def validate(self, attrs: dict) -> dict:
        if attrs.get("quantity", Decimal("1")) <= 0:
            raise serializers.ValidationError({"quantity": "La quantité doit être strictement positive."})
        if attrs.get("unit_price_cents", 0) < 0:
            raise serializers.ValidationError({"unit_price_cents": "Le prix unitaire ne peut pas être négatif."})
        remise = attrs.get("discount_percent", Decimal("0"))
        if remise < 0 or remise > 100:
            raise serializers.ValidationError({"discount_percent": "La remise doit être comprise entre 0 et 100 %."})
        for champ in ("subtotal_cents", "tax_cents", "total_cents"):
            if attrs.get(champ, 0) < 0:
                raise serializers.ValidationError({champ: "Les montants de ligne ne peuvent pas être négatifs."})
        return attrs


class DocumentVenteSerializer(serializers.ModelSerializer):
    lines = LigneDocumentVenteSerializer(many=True)

    class Meta:
        model = DocumentVente
        fields = "__all__"
        read_only_fields = ["entreprise", "paid_cents", "journal_entry_id", "converted_from_id", "share_token", "created_at"]

    def validate(self, attrs: dict) -> dict:
        entreprise = obtenir_entreprise_contexte(self)
        customer = attrs.get("customer", getattr(self.instance, "customer", None))
        valider_appartenance_entreprise(customer, entreprise, "customer", "Le client")
        valider_uuid_appartenance(Etablissement, attrs.get("location_id"), entreprise, "location_id", "L'établissement")
        valider_uuid_appartenance(CentreCout, attrs.get("cost_center_id"), entreprise, "cost_center_id", "Le centre de coût")

        if self.instance is not None and (
            self.instance.status in {
                DocumentVente.Statut.PAYEE,
                DocumentVente.Statut.PARTIELLEMENT_PAYEE,
                DocumentVente.Statut.ANNULEE,
                DocumentVente.Statut.CONVERTI,
            }
            or self.instance.journal_entry_id is not None
        ):
            raise serializers.ValidationError(
                "Ce document de vente est verrouillé (payé, comptabilisé, annulé ou converti)."
            )

        if attrs.get("exchange_rate", Decimal("1")) <= 0:
            raise serializers.ValidationError({"exchange_rate": "Le taux de change doit être strictement positif."})
        for champ in ("shipping_cents", "deposit_applied_cents", "subtotal_cents", "discount_total_cents", "tax_total_cents", "withholding_cents", "total_cents"):
            if attrs.get(champ, 0) < 0:
                raise serializers.ValidationError({champ: "Les montants ne peuvent pas être négatifs."})

        for ligne in attrs.get("lines") or []:
            valider_appartenance_entreprise(ligne.get("product"), entreprise, "product", "Le produit")
            valider_uuid_appartenance(TauxTaxe, ligne.get("tax_rate_id"), entreprise, "tax_rate_id", "Le taux de taxe")
            valider_uuid_appartenance(CompteComptable, ligne.get("account_id"), entreprise, "account_id", "Le compte comptable")
            valider_uuid_appartenance(CentreCout, ligne.get("cost_center_id"), entreprise, "cost_center_id", "Le centre de coût")
            valider_uuid_appartenance(Etablissement, ligne.get("location_id"), entreprise, "location_id", "L'établissement")
            valider_uuid_appartenance(Projet, ligne.get("project_id"), entreprise, "project_id", "Le projet")
            valider_uuid_appartenance(Client, ligne.get("billable_customer_id"), entreprise, "billable_customer_id", "Le client")

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        lignes_data = validated_data.pop("lines", [])
        doc = DocumentVente.objects.create(**validated_data)
        for ligne in lignes_data:
            LigneDocumentVente.objects.create(document=doc, **ligne)
        return doc

    @transaction.atomic
    def update(self, instance, validated_data):
        lignes_data = validated_data.pop("lines", None)
        for attr, valeur in validated_data.items():
            setattr(instance, attr, valeur)
        instance.save()
        if lignes_data is not None:
            instance.lines.all().delete()
            for ligne in lignes_data:
                LigneDocumentVente.objects.create(document=instance, **ligne)
        return instance


class EncaissementClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = EncaissementClient
        fields = "__all__"
        read_only_fields = ["entreprise", "journal_entry_id"]

    def validate(self, attrs: dict) -> dict:
        entreprise = obtenir_entreprise_contexte(self)
        customer = attrs.get("customer")
        valider_appartenance_entreprise(customer, entreprise, "customer", "Le client")
        valider_uuid_appartenance(CompteBancaire, attrs.get("bank_account_id"), entreprise, "bank_account_id", "Le compte bancaire")
        if int(attrs.get("amount_cents") or 0) <= 0:
            raise serializers.ValidationError({"amount_cents": "Le montant encaissé doit être strictement positif."})
        if attrs.get("exchange_rate", Decimal("1")) <= 0:
            raise serializers.ValidationError({"exchange_rate": "Le taux de change doit être strictement positif."})
        allocs = attrs.get("allocations") or []
        if isinstance(allocs, list):
            for item in allocs:
                if not isinstance(item, dict):
                    raise serializers.ValidationError({"allocations": "Format d'imputation invalide."})
                raw_id = item.get("documentId") or item.get("document_id")
                if raw_id:
                    try:
                        doc_uuid = uuid.UUID(str(raw_id))
                    except (ValueError, TypeError) as exc:
                        raise serializers.ValidationError({"allocations": "Identifiant de document invalide."}) from exc
                    doc = DocumentVente.objects.filter(entreprise=entreprise, id=doc_uuid).first()
                    if doc is None or (customer and doc.customer_id != customer.id):
                        raise serializers.ValidationError({"allocations": "Document de vente introuvable dans l'entreprise active ou client incohérent."})
        return attrs


class OpportuniteCrmSerializer(serializers.ModelSerializer):
    class Meta:
        model = OpportuniteCrm
        fields = "__all__"
        read_only_fields = ["entreprise", "converted_doc_id", "created_at"]

    def validate(self, attrs: dict) -> dict:
        entreprise = obtenir_entreprise_contexte(self)
        valider_appartenance_entreprise(attrs.get("customer"), entreprise, "customer", "Le client")
        if attrs.get("estimated_amount_cents", 0) < 0:
            raise serializers.ValidationError({"estimated_amount_cents": "Le montant estimé ne peut pas être négatif."})
        return attrs


class ContratClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContratClient
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]

    def validate(self, attrs: dict) -> dict:
        entreprise = obtenir_entreprise_contexte(self)
        valider_appartenance_entreprise(attrs.get("customer"), entreprise, "customer", "Le client")
        return attrs


class AvisClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = AvisClient
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]

    def validate(self, attrs: dict) -> dict:
        entreprise = obtenir_entreprise_contexte(self)
        valider_appartenance_entreprise(attrs.get("customer"), entreprise, "customer", "Le client")
        return attrs
