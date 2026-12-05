"""Commande Django d'initialisation de la plateforme et du superutilisateur optionnel."""
import os

from django.contrib.auth import get_user_model, password_validation
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.noyau.models import PlateformeConfig
from apps.utilisateurs.services_mot_de_passe import revoquer_jetons_utilisateur


class Command(BaseCommand):
    help = "Crée la configuration initiale et, si demandé via variables d'environnement, le superutilisateur ClairLivre."

    def handle(self, *args, **options):
        _, created = PlateformeConfig.objects.get_or_create(id=1)
        if created:
            self.stdout.write(self.style.SUCCESS("Configuration plateforme initialisée."))
        else:
            self.stdout.write("La configuration plateforme existe déjà; aucune modification effectuée.")

        email = os.environ.get("DJANGO_BOOTSTRAP_SUPERUSER_EMAIL", "").strip().lower()
        password = os.environ.get("DJANGO_BOOTSTRAP_SUPERUSER_PASSWORD", "")
        reset_password = os.environ.get("DJANGO_BOOTSTRAP_SUPERUSER_RESET_PASSWORD", "").strip().lower() in {
            "1",
            "true",
            "yes",
            "on",
        }
        if not email and not password and not reset_password:
            return

        if not email or not password:
            raise CommandError(
                "Les variables DJANGO_BOOTSTRAP_SUPERUSER_EMAIL et "
                "DJANGO_BOOTSTRAP_SUPERUSER_PASSWORD doivent être définies ensemble."
            )

        user_model = get_user_model()
        existing_user = user_model.objects.filter(email=email).first()
        if existing_user:
            if existing_user.is_superuser:
                if reset_password:
                    password_validation.validate_password(password, user=existing_user)
                    existing_user.set_password(password)
                    existing_user.password_updated_at = timezone.now()
                    existing_user.must_change_password = False
                    existing_user.credential_version = (
                        int(getattr(existing_user, "credential_version", 0) or 0) + 1
                    )
                    existing_user.save(
                        update_fields=[
                            "password",
                            "password_updated_at",
                            "must_change_password",
                            "credential_version",
                        ]
                    )
                    revoquer_jetons_utilisateur(existing_user)
                    self.stdout.write(
                        self.style.SUCCESS(
                            "Mot de passe administrateur mis à jour et anciennes sessions révoquées."
                        )
                    )
                    return
                self.stdout.write("Le superutilisateur existe déjà; aucune modification effectuée.")
                return
            raise CommandError(
                "Un compte non-superutilisateur utilise déjà cette adresse; aucun privilège n'a été modifié."
            )

        full_name = os.environ.get("DJANGO_BOOTSTRAP_SUPERUSER_NAME", "").strip() or "Administrateur ClairLivre"
        candidate = user_model(email=email, username=email, full_name=full_name)
        password_validation.validate_password(password, user=candidate)
        user_model.objects.create_superuser(
            email=email,
            password=password,
            full_name=full_name,
            password_updated_at=timezone.now(),
        )
        self.stdout.write(self.style.SUCCESS("Superutilisateur initialisé."))
