from rest_framework import serializers

from .models import (
    ChequeEmis,
    CompteBancaire,
    RapprochementBancaire,
    RegleBancaire,
    TransactionBancaire,
)


class CompteBancaireSerializer(serializers.ModelSerializer):
    class Meta:
        model = CompteBancaire
        fields = "__all__"
        read_only_fields = ["entreprise"]


class TransactionBancaireSerializer(serializers.ModelSerializer):
    class Meta:
        model = TransactionBancaire
        fields = "__all__"
        read_only_fields = ["entreprise"]


class RegleBancaireSerializer(serializers.ModelSerializer):
    class Meta:
        model = RegleBancaire
        fields = "__all__"
        read_only_fields = ["entreprise"]


class RapprochementBancaireSerializer(serializers.ModelSerializer):
    class Meta:
        model = RapprochementBancaire
        fields = "__all__"
        read_only_fields = ["entreprise", "closed_at", "closed_by"]


class ChequeEmisSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChequeEmis
        fields = "__all__"
        read_only_fields = ["entreprise"]
