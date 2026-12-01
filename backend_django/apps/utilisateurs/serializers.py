import re
from rest_framework import serializers
from apps.noyau.models import CodeDevise, Entreprise
from .models import InvitationUtilisateur, MembreEntreprise, Utilisateur
from .services_telephone import normaliser_telephone_e164


MOTIF_USERNAME = re.compile(r"^[a-zA-Z0-9._-]{3,50}$")


def valider_format_username(valeur: str) -> str:
    val = (valeur or "").strip()
    if "@" in val:
        raise serializers.ValidationError("Le nom d'utilisateur ne peut pas contenir le caractère '@'.")
    if not MOTIF_USERNAME.match(val):
        raise serializers.ValidationError(
            "Le nom d'utilisateur doit contenir entre 3 et 50 caractères (lettres, chiffres, '.', '_' ou '-')."
        )
    return val


class UtilisateurSerializer(serializers.ModelSerializer):
    has_usable_password = serializers.SerializerMethodField()

    class Meta:
        model = Utilisateur
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "avatar_data_url",
            "job_title",
            "phone",
            "phone_e164",
            "phone_verified",
            "phone_verified_at",
            "bio",
            "two_factor_enabled",
            "auth_provider",
            "google_sub",
            "google_email",
            "has_usable_password",
            "is_staff",
            "is_superuser",
            "last_active_company",
            "last_login",
        ]
        read_only_fields = [
            "id",
            "phone_verified",
            "phone_verified_at",
            "google_sub",
            "has_usable_password",
            "is_staff",
            "is_superuser",
            "last_login",
        ]

    def get_has_usable_password(self, obj: Utilisateur) -> bool:
        return obj.has_usable_password()

    def validate_username(self, value: str) -> str:
        val = valider_format_username(value)
        qs = Utilisateur.objects.filter(username__iexact=val)
        if self.instance is not None:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError("Ce nom d'utilisateur est déjà utilisé.")
        return val

    def update(self, instance: Utilisateur, validated_data: dict) -> Utilisateur:
        ancien_tel = instance.phone_e164
        nouveau_tel_e164 = validated_data.get("phone_e164", ancien_tel)
        nouveau_tel_brut = validated_data.get("phone", instance.phone)

        if "phone" in validated_data and "phone_e164" not in validated_data:
            brut = (nouveau_tel_brut or "").strip()
            if not brut:
                nouveau_tel_e164 = None
                validated_data["phone_e164"] = None
            else:
                try:
                    nouveau_tel_e164 = normaliser_telephone_e164(brut)
                except ValueError as exc:
                    raise serializers.ValidationError({"phone": str(exc)}) from exc
                if Utilisateur.objects.filter(phone_e164=nouveau_tel_e164).exclude(id=instance.id).exists():
                    raise serializers.ValidationError(
                        {"phone": "Ce numéro de téléphone est déjà associé à un autre compte."}
                    )
                validated_data["phone_e164"] = nouveau_tel_e164

        if nouveau_tel_e164 != ancien_tel:
            instance.phone_verified = False
            instance.phone_verified_at = None

        return super().update(instance, validated_data)


class MembreEntrepriseSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="utilisateur.email", read_only=True)
    username = serializers.CharField(source="utilisateur.username", read_only=True)
    full_name = serializers.CharField(source="utilisateur.full_name", read_only=True)
    avatar_data_url = serializers.CharField(source="utilisateur.avatar_data_url", read_only=True)
    two_factor_enabled = serializers.BooleanField(source="utilisateur.two_factor_enabled", read_only=True)
    phone_e164 = serializers.CharField(source="utilisateur.phone_e164", read_only=True)
    phone_verified = serializers.BooleanField(source="utilisateur.phone_verified", read_only=True)

    class Meta:
        model = MembreEntreprise
        fields = [
            "id",
            "utilisateur",
            "username",
            "email",
            "full_name",
            "avatar_data_url",
            "two_factor_enabled",
            "phone_e164",
            "phone_verified",
            "role",
            "approval_limit_cents",
            "plan_tier",
            "is_active",
            "joined_at",
        ]
        read_only_fields = ["id", "utilisateur", "joined_at"]


class InvitationSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvitationUtilisateur
        fields = "__all__"
        read_only_fields = ["id", "entreprise", "code", "invited_by_name", "created_at", "status", "accepted_at"]


class InscriptionEspaceSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=160)
    email = serializers.EmailField()
    username = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    country_code = serializers.CharField(max_length=8, required=False, allow_blank=True, default="HT")
    countryCode = serializers.CharField(max_length=8, required=False, allow_blank=True, default="")
    password = serializers.CharField(min_length=8, write_only=True)
    company_name = serializers.CharField(max_length=180)
    sector = serializers.ChoiceField(choices=Entreprise.Secteur.choices, default=Entreprise.Secteur.COMMERCE)
    country = serializers.CharField(max_length=80, default="Haïti")
    city = serializers.CharField(max_length=80, default="Port-au-Prince")
    primary_currency = serializers.ChoiceField(choices=CodeDevise.choices, default=CodeDevise.HTG)
    nif = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")
    fiscal_year_start_month = serializers.IntegerField(min_value=1, max_value=12, default=10)
    plan_tier = serializers.ChoiceField(
        choices=MembreEntreprise.Formule.choices,
        required=False,
        default=MembreEntreprise.Formule.ESSAI_30J,
    )
    plan_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    planCode = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    modality = serializers.ChoiceField(
        choices=["gratuit", "essai", "achat"],
        required=False,
        allow_blank=True,
        default="",
    )
    billing_cycle = serializers.ChoiceField(
        choices=["aucun", "mensuel", "annuel"],
        required=False,
        allow_blank=True,
        default="",
    )
    billingCycle = serializers.ChoiceField(
        choices=["aucun", "mensuel", "annuel"],
        required=False,
        allow_blank=True,
        default="",
    )
    idempotency_key = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    idempotencyKey = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    two_factor_enabled = serializers.BooleanField(default=False)

    def validate_username(self, value: str) -> str:
        val = (value or "").strip()
        if not val:
            return ""
        return valider_format_username(val)


class ConnexionSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=160, required=False, allow_blank=True)
    email = serializers.CharField(max_length=160, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs: dict) -> dict:
        identifiant = (attrs.get("identifier") or attrs.get("email") or "").strip()
        if not identifiant:
            raise serializers.ValidationError({"identifier": "Veuillez saisir votre adresse e-mail ou nom d'utilisateur."})
        attrs["identifier"] = identifiant
        return attrs


class ConnexionTelephoneSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=40)
    country_code = serializers.CharField(max_length=8, required=False, allow_blank=True, default="HT")
    password = serializers.CharField(write_only=True)


class VerifierOtpTelephoneSerializer(serializers.Serializer):
    challenge_id = serializers.UUIDField(required=False)
    challengeId = serializers.UUIDField(required=False)
    code = serializers.CharField(max_length=12)

    def validate(self, attrs: dict) -> dict:
        cid = attrs.get("challenge_id") or attrs.get("challengeId")
        if not cid:
            raise serializers.ValidationError({"challenge_id": "Identifiant de vérification manquant."})
        attrs["challenge_id"] = str(cid)
        return attrs


class RenvoyerOtpTelephoneSerializer(serializers.Serializer):
    challenge_id = serializers.UUIDField(required=False)
    challengeId = serializers.UUIDField(required=False)

    def validate(self, attrs: dict) -> dict:
        cid = attrs.get("challenge_id") or attrs.get("challengeId")
        if not cid:
            raise serializers.ValidationError({"challenge_id": "Identifiant de vérification manquant."})
        attrs["challenge_id"] = str(cid)
        return attrs


class ProfilTelephoneDemanderOtpSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=40)
    country_code = serializers.CharField(max_length=8, required=False, allow_blank=True, default="HT")


class ProfilTelephoneVerifierOtpSerializer(VerifierOtpTelephoneSerializer):
    pass


class AccepterInvitationSerializer(serializers.Serializer):
    code_or_email = serializers.CharField(max_length=160)
    full_name = serializers.CharField(max_length=160)
    email = serializers.EmailField()
    username = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    country_code = serializers.CharField(max_length=8, required=False, allow_blank=True, default="HT")
    countryCode = serializers.CharField(max_length=8, required=False, allow_blank=True, default="")
    password = serializers.CharField(min_length=8, write_only=True)
    two_factor_enabled = serializers.BooleanField(default=False)

    def validate_username(self, value: str) -> str:
        val = (value or "").strip()
        if not val:
            return ""
        return valider_format_username(val)


class GoogleAuthSerializer(serializers.Serializer):
    id_token = serializers.CharField()
    flow = serializers.ChoiceField(choices=["login", "register", "invite"], default="login")
    invitation_code = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    country_code = serializers.CharField(max_length=8, required=False, allow_blank=True, default="HT")
    countryCode = serializers.CharField(max_length=8, required=False, allow_blank=True, default="")
    company_name = serializers.CharField(max_length=180, required=False, allow_blank=True, default="")
    sector = serializers.ChoiceField(choices=Entreprise.Secteur.choices, default=Entreprise.Secteur.COMMERCE)
    country = serializers.CharField(max_length=80, required=False, default="Haïti")
    city = serializers.CharField(max_length=80, required=False, default="Port-au-Prince")
    primary_currency = serializers.ChoiceField(choices=CodeDevise.choices, required=False, default=CodeDevise.HTG)
    nif = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")
    fiscal_year_start_month = serializers.IntegerField(min_value=1, max_value=12, required=False, default=10)
    plan_tier = serializers.ChoiceField(
        choices=MembreEntreprise.Formule.choices,
        required=False,
        default=MembreEntreprise.Formule.ESSAI_30J,
    )
    plan_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    planCode = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    modality = serializers.ChoiceField(
        choices=["gratuit", "essai", "achat"],
        required=False,
        allow_blank=True,
        default="",
    )
    billing_cycle = serializers.ChoiceField(
        choices=["aucun", "mensuel", "annuel"],
        required=False,
        allow_blank=True,
        default="",
    )
    billingCycle = serializers.ChoiceField(
        choices=["aucun", "mensuel", "annuel"],
        required=False,
        allow_blank=True,
        default="",
    )
    idempotency_key = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    idempotencyKey = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    two_factor_enabled = serializers.BooleanField(required=False, default=False)


class DefinirMotDePasseSerializer(serializers.Serializer):
    current_password = serializers.CharField(required=False, allow_blank=True, default="", write_only=True)
    new_password = serializers.CharField(min_length=8, write_only=True)
