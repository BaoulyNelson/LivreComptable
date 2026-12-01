from django.db import transaction
from rest_framework import serializers

from .models import (
    BonCommandeAchat,
    DocumentAchat,
    Fournisseur,
    LigneBonCommande,
    LigneDocumentAchat,
    NoteFraisEmploye,
    PaiementFournisseur,
    ReceptionMarchandise,
)


class FournisseurSerializer(serializers.ModelSerializer):
    class Meta:
        model = Fournisseur
        fields = "__all__"
        read_only_fields = ["entreprise"]


class LigneBonCommandeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LigneBonCommande
        fields = [
            "id",
            "product_id",
            "description",
            "qty_ordered",
            "qty_received",
            "unit_cost_cents",
            "tax_rate_id",
            "account_id",
        ]


class BonCommandeAchatSerializer(serializers.ModelSerializer):
    lines = LigneBonCommandeSerializer(many=True)

    class Meta:
        model = BonCommandeAchat
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]

    @transaction.atomic
    def create(self, validated_data):
        lignes = validated_data.pop("lines", [])
        po = BonCommandeAchat.objects.create(**validated_data)
        for ligne in lignes:
            LigneBonCommande.objects.create(purchase_order=po, **ligne)
        return po


class ReceptionMarchandiseSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReceptionMarchandise
        fields = "__all__"
        read_only_fields = ["entreprise"]


class LigneDocumentAchatSerializer(serializers.ModelSerializer):
    class Meta:
        model = LigneDocumentAchat
        fields = [
            "id",
            "product_id",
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


class DocumentAchatSerializer(serializers.ModelSerializer):
    lines = LigneDocumentAchatSerializer(many=True)

    class Meta:
        model = DocumentAchat
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]

    @transaction.atomic
    def create(self, validated_data):
        lignes = validated_data.pop("lines", [])
        doc = DocumentAchat.objects.create(**validated_data)
        for ligne in lignes:
            LigneDocumentAchat.objects.create(document=doc, **ligne)
        return doc

    @transaction.atomic
    def update(self, instance, validated_data):
        lignes = validated_data.pop("lines", None)
        for attr, valeur in validated_data.items():
            setattr(instance, attr, valeur)
        instance.save()
        if lignes is not None:
            instance.lines.all().delete()
            for ligne in lignes:
                LigneDocumentAchat.objects.create(document=instance, **ligne)
        return instance


class PaiementFournisseurSerializer(serializers.ModelSerializer):
    class Meta:
        model = PaiementFournisseur
        fields = "__all__"
        read_only_fields = ["entreprise"]


class NoteFraisEmployeSerializer(serializers.ModelSerializer):
    class Meta:
        model = NoteFraisEmploye
        fields = "__all__"
        read_only_fields = ["entreprise"]
