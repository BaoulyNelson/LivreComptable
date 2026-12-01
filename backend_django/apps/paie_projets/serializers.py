from django.db import transaction
from rest_framework import serializers

from .models import (
    BulletinPaie,
    CyclePaie,
    DemandeConge,
    Employe,
    Projet,
    SaisieTemps,
    TacheInterne,
    TacheProjet,
)


class EmployeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Employe
        fields = "__all__"
        read_only_fields = ["entreprise"]


class BulletinPaieSerializer(serializers.ModelSerializer):
    class Meta:
        model = BulletinPaie
        fields = [
            "id",
            "employee",
            "employee_name",
            "period_label",
            "base_salary_cents",
            "overtime_cents",
            "bonus_cents",
            "allowance_cents",
            "gross_salary_cents",
            "ona_employee_cents",
            "iri_tax_cents",
            "other_deductions_cents",
            "net_payable_cents",
            "ona_employer_cents",
            "ofatma_employer_cents",
            "total_employer_cost_cents",
            "status",
        ]


class CyclePaieSerializer(serializers.ModelSerializer):
    payslips = BulletinPaieSerializer(many=True)

    class Meta:
        model = CyclePaie
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]

    @transaction.atomic
    def create(self, validated_data):
        bulletins = validated_data.pop("payslips", [])
        cycle = CyclePaie.objects.create(**validated_data)
        for bulletin in bulletins:
            BulletinPaie.objects.create(pay_run=cycle, **bulletin)
        return cycle


class DemandeCongeSerializer(serializers.ModelSerializer):
    class Meta:
        model = DemandeConge
        fields = "__all__"
        read_only_fields = ["entreprise"]


class TacheProjetSerializer(serializers.ModelSerializer):
    class Meta:
        model = TacheProjet
        fields = [
            "id",
            "title",
            "assignee_name",
            "estimated_hours",
            "logged_hours",
            "status",
        ]


class ProjetSerializer(serializers.ModelSerializer):
    tasks = TacheProjetSerializer(many=True, required=False)

    class Meta:
        model = Projet
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]

    @transaction.atomic
    def create(self, validated_data):
        taches = validated_data.pop("tasks", [])
        projet = Projet.objects.create(**validated_data)
        for tache in taches:
            TacheProjet.objects.create(project=projet, **tache)
        return projet

    @transaction.atomic
    def update(self, instance, validated_data):
        taches = validated_data.pop("tasks", None)
        for attr, valeur in validated_data.items():
            setattr(instance, attr, valeur)
        instance.save()
        if taches is not None:
            instance.tasks.all().delete()
            for tache in taches:
                TacheProjet.objects.create(project=instance, **tache)
        return instance


class SaisieTempsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaisieTemps
        fields = "__all__"
        read_only_fields = ["entreprise"]


class TacheInterneSerializer(serializers.ModelSerializer):
    class Meta:
        model = TacheInterne
        fields = "__all__"
        read_only_fields = ["entreprise", "created_at"]
