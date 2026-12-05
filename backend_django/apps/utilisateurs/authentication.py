"""Authentification JWT avec révocation globale via credential_version et blocage mot de passe temporaire."""
from django.contrib.auth import get_user_model
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

Utilisateur = get_user_model()


def _lire_version_jeton(jeton) -> int:
    try:
        return int(jeton.get("credential_version", 0))
    except (TypeError, ValueError) as exc:
        raise AuthenticationFailed(
            "Le jeton de session est invalide.",
            code="token_not_valid",
        ) from exc


class ClairLivreJWTAuthentication(JWTAuthentication):
    """Vérifie credential_version et restreint les routes si un changement de mot de passe est requis."""

    def authenticate(self, request):
        resultat = super().authenticate(request)
        if resultat is None:
            return None
        utilisateur, jeton = resultat
        version_jeton = _lire_version_jeton(jeton)
        version_courante = int(getattr(utilisateur, "credential_version", 0) or 0)
        if version_jeton != version_courante:
            raise AuthenticationFailed(
                "La session a été révoquée après une modification du mot de passe.",
                code="session_revoked",
            )
        if getattr(utilisateur, "must_change_password", False) and not self._chemin_autorise_pour_mot_de_passe(
            request
        ):
            raise AuthenticationFailed(
                "Vous devez changer votre mot de passe temporaire avant de continuer.",
                code="password_change_required",
            )
        return resultat

    @staticmethod
    def _chemin_autorise_pour_mot_de_passe(request) -> bool:
        chemin = (request.path_info or "").rstrip("/") + "/"
        chemins_autorises = {
            "/api/v1/auth/mot-de-passe/",
            "/api/v1/auth/deconnexion/",
            "/api/v1/auth/jeton/rafraichir/",
        }
        return chemin in chemins_autorises or (
            request.method == "GET"
            and chemin
            in {
                "/api/v1/auth/profil/",
                "/api/v1/noyau/espace/",
                "/api/v1/noyau/plateforme/",
            }
        )


class ClairLivreTokenRefreshSerializer(TokenRefreshSerializer):
    """Empêche le renouvellement d'un refresh token révoqué par credential_version ou mot de passe expiré."""

    def validate(self, attrs):
        try:
            refresh = RefreshToken(attrs["refresh"])
            utilisateur = Utilisateur.objects.get(pk=refresh["user_id"], is_active=True)
            version_jeton = int(refresh.get("credential_version", 0))
        except (KeyError, TypeError, ValueError, Utilisateur.DoesNotExist) as exc:
            raise InvalidToken("Le jeton de session est invalide.") from exc

        version_courante = int(getattr(utilisateur, "credential_version", 0) or 0)
        if version_jeton != version_courante:
            raise InvalidToken("La session a été révoquée après une modification du mot de passe.")
        if getattr(utilisateur, "must_change_password", False):
            raise InvalidToken("Vous devez changer votre mot de passe temporaire.")
        return super().validate(attrs)


class ClairLivreTokenRefreshView(TokenRefreshView):
    """Vue SimpleJWT utilisant ClairLivreTokenRefreshSerializer."""

    serializer_class = ClairLivreTokenRefreshSerializer
