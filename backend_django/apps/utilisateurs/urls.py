from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    AccepterInvitationView,
    ConnexionGoogleView,
    ConnexionJwtView,
    ConnexionTelephoneView,
    DeconnexionJwtView,
    DefinirMotDePasseView,
    InscriptionEspaceView,
    InvitationViewSet,
    MembreEntrepriseViewSet,
    ProfilTelephoneDemanderOtpView,
    ProfilTelephoneVerifierOtpView,
    ProfilUtilisateurView,
    RenvoyerOtpTelephoneView,
    VerifierOtpTelephoneView,
)

router = DefaultRouter()
router.register("membres", MembreEntrepriseViewSet, basename="membre-entreprise")
router.register("invitations", InvitationViewSet, basename="invitation")

urlpatterns = [
    path("connexion/", ConnexionJwtView.as_view(), name="auth-connexion"),
    path("telephone/connexion/", ConnexionTelephoneView.as_view(), name="auth-telephone-connexion"),
    path("telephone/verifier-otp/", VerifierOtpTelephoneView.as_view(), name="auth-telephone-verifier-otp"),
    path("telephone/renvoyer-otp/", RenvoyerOtpTelephoneView.as_view(), name="auth-telephone-renvoyer-otp"),
    path("deconnexion/", DeconnexionJwtView.as_view(), name="auth-deconnexion"),
    path("inscription/", InscriptionEspaceView.as_view(), name="auth-inscription"),
    path("invitation/", AccepterInvitationView.as_view(), name="auth-invitation"),
    path("accepter-invitation/", AccepterInvitationView.as_view(), name="auth-accepter-invitation"),
    path("google/", ConnexionGoogleView.as_view(), name="auth-google"),
    path("mot-de-passe/", DefinirMotDePasseView.as_view(), name="auth-mot-de-passe"),
    path("jeton/rafraichir/", TokenRefreshView.as_view(), name="auth-refresh"),
    path("profil/", ProfilUtilisateurView.as_view(), name="auth-profil"),
    path(
        "profil/telephone/demander-otp/",
        ProfilTelephoneDemanderOtpView.as_view(),
        name="auth-profil-telephone-demander-otp",
    ),
    path(
        "profil/telephone/verifier-otp/",
        ProfilTelephoneVerifierOtpView.as_view(),
        name="auth-profil-telephone-verifier-otp",
    ),
    path("", include(router.urls)),
]
