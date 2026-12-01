from rest_framework import serializers
from .models import (
    CalendrierEtalement,
    CommentaireComptable,
    CompteComptable,
    EcritureComptable,
    Immobilisation,
    LigneBudget,
    LigneEcriture,
    TacheRevisionComptable,
    VueRapportEnregistree,
)


class CompteComptableSerializer(serializers.ModelSerializer):
    class Meta:
        model = CompteComptable
        fields = "__all__"
        read_only_fields = ["entreprise"]


class LigneEcritureSerializer(serializers.ModelSerializer):
    class Meta:
        model = LigneEcriture
        fields = [
            "id",
            "account",
            "account_code",
            "account_name",
            "description",
            "debit_cents",
            "credit_cents",
            "currency",
            "foreign_amount_cents",
            "exchange_rate",
            "contact_id",
            "contact_name",
            "cost_center_id",
            "location_id",
            "project_id",
            "tax_rate_id",
        ]


class EcritureComptableSerializer(serializers.ModelSerializer):
    lines = LigneEcritureSerializer(many=True)

    class Meta:
        model = EcritureComptable
        fields = [
            "id",
            "entry_number",
            "date",
            "journal",
            "reference",
            "memo",
            "status",
            "reversed_by_id",
            "reverses_entry_id",
            "source_type",
            "source_id",
            "is_recurring",
            "recurring_frequency",
            "created_by",
            "created_at",
            "chain_index",
            "previous_hash",
            "hash",
            "lines",
        ]
        read_only_fields = ["id", "created_at", "chain_index", "previous_hash", "hash", "status"]

    def create(self, validated_data):
        lignes = validated_data.pop("lines", [])
        entreprise = validated_data.pop("entreprise")
        return EcritureComptable.comptabiliser_avec_lignes(
            entreprise=entreprise,
            lignes_data=lignes,
            **validated_data,
        )


class ImmobilisationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Immobilisation
        fields = "__all__"
        read_only_fields = ["entreprise"]


class LigneBudgetSerializer(serializers.ModelSerializer):
    class Meta:
        model = LigneBudget
        fields = "__all__"
        read_only_fields = ["entreprise"]


class CalendrierEtalementSerializer(serializers.ModelSerializer):
    class Meta:
        model = CalendrierEtalement
        fields = "__all__"
        read_only_fields = ["entreprise"]


class TacheRevisionSerializer(serializers.ModelSerializer):
    class Meta:
        model = TacheRevisionComptable
        fields = "__all__"
        read_only_fields = ["entreprise"]


class CommentaireComptableSerializer(serializers.ModelSerializer):
    class Meta:
        model = CommentaireComptable
        fields = "__all__"
        read_only_fields = ["entreprise"]


class VueRapportSerializer(serializers.ModelSerializer):
    class Meta:
        model = VueRapportEnregistree
        fields = "__all__"
        read_only_fields = ["entreprise"]
