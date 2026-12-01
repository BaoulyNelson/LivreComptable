from django.db import transaction
from rest_framework import serializers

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


class ProduitSerializer(serializers.ModelSerializer):
    class Meta:
        model = Produit
        fields = "__all__"
        read_only_fields = ["entreprise"]


class MouvementStockSerializer(serializers.ModelSerializer):
    class Meta:
        model = MouvementStock
        fields = "__all__"
        read_only_fields = ["entreprise"]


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


class DocumentVenteSerializer(serializers.ModelSerializer):
    lines = LigneDocumentVenteSerializer(many=True)

    class Meta:
        model = DocumentVente
        fields = "__all__"
        read_only_fields = ["entreprise", "share_token", "created_at"]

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
        read_only_fields = ["entreprise"]


class OpportuniteCrmSerializer(serializers.ModelSerializer):
    class Meta:
        model = OpportuniteCrm
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]


class ContratClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContratClient
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]


class AvisClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = AvisClient
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]
