"""Vues REST dédiées aux forfaits, devis serveur, abonnements, renouvellements et paiements."""
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.utilisateurs.models import MembreEntreprise
from .models import (
    AbonnementEntreprise,
    Entreprise,
    HistoriqueAbonnement,
    JournalAudit,
    PaiementAbonnement,
    PlanAbonnement,
)
from .passerelles_paiement import obtenir_passerelle_paiement
from .serializers import (
    AbonnementEntrepriseSerializer,
    HistoriqueAbonnementSerializer,
    PaiementAbonnementSerializer,
    PlanAbonnementSerializer,
)
from .services_abonnement import (
    appliquer_transition_paiement,
    assurer_forfaits_par_defaut,
    calculer_devis_souscription,
    creer_paiement_abonnement_serveur,
    obtenir_alerte_pre_expiration,
    resoudre_choix_depuis_legacy,
    synchroniser_expiration_abonnement,
    verifier_absence_falsification_montant,
)


def _resoudre_entreprise_et_membre(request, company_id: str | None = None):
    cid = (
        company_id
        or request.headers.get("X-Company-Id")
        or request.query_params.get("entreprise")
        or ""
    ).strip()
    qs = MembreEntreprise.objects.select_related("entreprise").filter(
        utilisateur=request.user, is_active=True
    )
    if cid:
        membre = qs.filter(entreprise_id=cid).first()
    else:
        membre = (
            qs.filter(entreprise=request.user.last_active_company).first()
            if request.user.last_active_company_id
            else qs.first()
        )
    if not membre:
        return None, None
    return membre.entreprise, membre


def _verifier_ou_initialiser_abonnement(entreprise: Entreprise) -> AbonnementEntreprise:
    plans = assurer_forfaits_par_defaut()
    sub = getattr(entreprise, "abonnement", None)
    if sub is None:
        sub = AbonnementEntreprise.objects.filter(entreprise=entreprise).select_related("plan").first()
    if sub is None:
        plan_pro = next((p for p in plans if p.code == "pro"), plans[0])
        sub = AbonnementEntreprise.objects.create(
            entreprise=entreprise,
            plan=plan_pro,
            plan_code=plan_pro.code,
            plan_name_snapshot=plan_pro.name,
            status=AbonnementEntreprise.Statut.ESSAI,
            modality=AbonnementEntreprise.Modalite.ESSAI,
            billing_cycle=AbonnementEntreprise.Frequence.MENSUEL,
            unit_price_cents_snapshot=plan_pro.monthly_price_cents,
            currency_snapshot=plan_pro.currency,
            trial_days_snapshot=plan_pro.trial_duration_days,
            trial_start_at=timezone.now(),
            trial_end_at=timezone.now() + timezone.timedelta(days=plan_pro.trial_duration_days or 30),
            current_period_start=timezone.now(),
            current_period_end=timezone.now() + timezone.timedelta(days=plan_pro.trial_duration_days or 30),
            next_billing_at=timezone.now() + timezone.timedelta(days=plan_pro.trial_duration_days or 30),
            auto_renew=True,
        )
    return synchroniser_expiration_abonnement(sub)


class PlansCatalogueView(APIView):
    """GET public des forfaits actifs (?all=1 réservé aux comptes authentifiés)."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        plans = assurer_forfaits_par_defaut()
        inclure_inactifs = request.query_params.get("all") == "1" and bool(
            request.user and request.user.is_authenticated
        )
        if not inclure_inactifs:
            plans = [p for p in plans if p.is_active]
        return Response({"ok": True, "plans": PlanAbonnementSerializer(plans, many=True).data})


class PlanAdminDetailView(APIView):
    """PATCH réservé aux administrateurs/propriétaires pour configurer les tarifs officiels d'un forfait."""

    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, code: str):
        est_autorise = request.user.is_superuser or request.user.appartenances.filter(
            role=MembreEntreprise.Role.PROPRIETAIRE, is_active=True
        ).exists()
        if not est_autorise:
            return Response(
                {"detail": "Seul un administrateur ou propriétaire peut modifier les tarifs des forfaits."},
                status=status.HTTP_403_FORBIDDEN,
            )
        assurer_forfaits_par_defaut()
        plan = PlanAbonnement.objects.filter(code__iexact=code).first()
        if not plan:
            return Response({"detail": "Forfait introuvable."}, status=status.HTTP_404_NOT_FOUND)

        serializer = PlanAbonnementSerializer(plan, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        plans = assurer_forfaits_par_defaut()
        return Response(
            {
                "ok": True,
                "plan": PlanAbonnementSerializer(plan).data,
                "plans": PlanAbonnementSerializer(plans, many=True).data,
            }
        )


class DevisSouscriptionView(APIView):
    """Calcul autoritaire côté serveur du devis de souscription avant confirmation."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        plans = assurer_forfaits_par_defaut()
        body = request.data if isinstance(request.data, dict) else {}
        plan_code, modality, billing_cycle = resoudre_choix_depuis_legacy(
            plan_code=body.get("planCode") or body.get("plan_code"),
            plan_tier=body.get("planTier") or body.get("plan_tier"),
            modality=body.get("modality"),
            billing_cycle=body.get("billingCycle") or body.get("billing_cycle"),
        )
        plan = next((p for p in plans if p.code.lower() == plan_code.lower()), None)
        if not plan:
            return Response({"detail": "Forfait introuvable."}, status=status.HTTP_404_NOT_FOUND)
        try:
            devis = calculer_devis_souscription(
                plan=plan, modality=modality, billing_cycle=billing_cycle
            )
            verifier_absence_falsification_montant(body, devis["immediateAmountCents"])
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"ok": True, "quote": devis})


class MonAbonnementView(APIView):
    """Lecture complète de l'abonnement actif, alerte pré-expiration, paiements et historique."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        entreprise, membre = _resoudre_entreprise_et_membre(request)
        if not entreprise or not membre:
            return Response(
                {"detail": "Accès refusé à l'abonnement de cette entreprise."},
                status=status.HTTP_403_FORBIDDEN,
            )
        sub = _verifier_ou_initialiser_abonnement(entreprise)
        plans = assurer_forfaits_par_defaut()
        plan_actuel = sub.plan
        actifs_count = entreprise.membres.filter(is_active=True).count()
        max_users = (plan_actuel.limits or {}).get("maxUsers")
        passerelle = obtenir_passerelle_paiement()
        dev_sim = bool(
            getattr(settings, "DEBUG", False)
            and getattr(settings, "ALLOW_DEV_PAYMENT_SIMULATION", False)
        )

        return Response(
            {
                "ok": True,
                "canManage": membre.role == MembreEntreprise.Role.PROPRIETAIRE,
                "subscription": AbonnementEntrepriseSerializer(sub).data,
                "plan": PlanAbonnementSerializer(plan_actuel).data,
                "plans": PlanAbonnementSerializer([p for p in plans if p.is_active], many=True).data,
                "trialAlert": obtenir_alerte_pre_expiration(sub),
                "userLimit": {
                    "allowed": max_users is None or actifs_count < max_users,
                    "currentActiveUsers": actifs_count,
                    "maxUsers": max_users,
                },
                "payments": PaiementAbonnementSerializer(
                    entreprise.paiements_abonnement.all()[:30], many=True
                ).data,
                "history": HistoriqueAbonnementSerializer(
                    entreprise.historiques_abonnement.all()[:40], many=True
                ).data,
                "gateway": {
                    "code": passerelle.code,
                    "configured": passerelle.est_configuree,
                    "devSimulationAllowed": dev_sim,
                },
            }
        )


class ChangerAbonnementView(APIView):
    """Changement de forfait ou de fréquence (mensuel/annuel) avec devis et paiement serveur."""

    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        entreprise, membre = _resoudre_entreprise_et_membre(request, body.get("companyId"))
        if not entreprise or not membre:
            return Response({"detail": "Accès refusé à cette entreprise."}, status=status.HTTP_403_FORBIDDEN)
        if membre.role != MembreEntreprise.Role.PROPRIETAIRE:
            return Response(
                {"detail": "Seul le propriétaire de l'entreprise peut modifier l'abonnement."},
                status=status.HTTP_403_FORBIDDEN,
            )

        sub = _verifier_ou_initialiser_abonnement(entreprise)
        plans = assurer_forfaits_par_defaut()
        plan_code = (body.get("planCode") or body.get("plan_code") or "").strip().lower()
        plan_cible = next((p for p in plans if p.code.lower() == plan_code and p.is_active), None)
        if not plan_cible:
            return Response({"detail": "Forfait cible introuvable ou inactif."}, status=status.HTTP_404_NOT_FOUND)

        if plan_cible.is_free:
            modality = "gratuit"
            billing_cycle = "aucun"
        else:
            demande_essai = body.get("modality") == "essai"
            if demande_essai and (sub.status in {AbonnementEntreprise.Statut.ESSAI, AbonnementEntreprise.Statut.EXPIRE} or sub.trial_start_at is not None):
                return Response(
                    {"detail": "Cette entreprise a déjà utilisé sa période d'essai gratuit."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            modality = "essai" if demande_essai else "achat"
            billing_cycle = "annuel" if (body.get("billingCycle") or body.get("billing_cycle")) == "annuel" else "mensuel"

        try:
            devis = calculer_devis_souscription(plan=plan_cible, modality=modality, billing_cycle=billing_cycle)
            verifier_absence_falsification_montant(body, devis["immediateAmountCents"])
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        if plan_cible.is_free:
            prev_plan, prev_status, prev_cycle = sub.plan_code, sub.status, sub.billing_cycle
            sub.plan = plan_cible
            sub.plan_code = plan_cible.code
            sub.plan_name_snapshot = plan_cible.name
            sub.status = AbonnementEntreprise.Statut.GRATUIT
            sub.modality = AbonnementEntreprise.Modalite.GRATUIT
            sub.billing_cycle = AbonnementEntreprise.Frequence.AUCUN
            sub.unit_price_cents_snapshot = 0
            sub.currency_snapshot = plan_cible.currency
            sub.trial_days_snapshot = 0
            sub.current_period_start = now
            sub.current_period_end = None
            sub.next_billing_at = None
            sub.auto_renew = False
            sub.cancel_at_period_end = False
            sub.cancelled_at = None
            sub.pending_upgrade_plan_code = ""
            sub.pending_upgrade_cycle = ""
            sub.save()
            entreprise.membres.filter(role=MembreEntreprise.Role.PROPRIETAIRE).update(plan_tier="gratuit_limite")
            HistoriqueAbonnement.objects.create(
                entreprise=entreprise,
                abonnement=sub,
                action="changement_forfait",
                previous_plan_code=prev_plan,
                new_plan_code=plan_cible.code,
                previous_status=prev_status,
                new_status=sub.status,
                previous_cycle=prev_cycle,
                new_cycle="aucun",
                amount_cents=0,
                currency=plan_cible.currency,
                actor_user_id=str(request.user.id),
                actor_name=request.user.full_name or request.user.email,
                reason="Passage au forfait Gratuit limité (données comptables conservées)",
            )
            return Response(
                {"ok": True, "requiresPayment": False, "subscription": AbonnementEntrepriseSerializer(sub).data}
            )

        if sub.status == AbonnementEntreprise.Statut.ACTIF and sub.plan_code == plan_cible.code and sub.billing_cycle != billing_cycle:
            prev_cycle = sub.billing_cycle
            sub.billing_cycle = billing_cycle
            sub.unit_price_cents_snapshot = devis["unitPriceCents"]
            sub.currency_snapshot = devis["currency"]
            sub.save(update_fields=["billing_cycle", "unit_price_cents_snapshot", "currency_snapshot", "updated_at"])
            HistoriqueAbonnement.objects.create(
                entreprise=entreprise,
                abonnement=sub,
                action="changement_cycle",
                previous_plan_code=sub.plan_code,
                new_plan_code=plan_cible.code,
                previous_status=sub.status,
                new_status=sub.status,
                previous_cycle=prev_cycle,
                new_cycle=billing_cycle,
                amount_cents=devis["unitPriceCents"],
                currency=devis["currency"],
                actor_user_id=str(request.user.id),
                actor_name=request.user.full_name or request.user.email,
                reason=f"Fréquence modifiée ({prev_cycle} -> {billing_cycle}) pour le prochain renouvellement",
            )
            return Response(
                {"ok": True, "requiresPayment": False, "subscription": AbonnementEntrepriseSerializer(sub).data}
            )

        if not devis["pricingConfigured"]:
            return Response(
                {
                    "detail": "Le tarif de ce forfait n'est pas encore configuré par l'administrateur."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        idem_key = (
            body.get("idempotencyKey")
            or body.get("idempotency_key")
            or request.headers.get("X-Idempotency-Key")
            or ""
        ).strip() or None

        paiement = creer_paiement_abonnement_serveur(
            entreprise=entreprise,
            abonnement=sub,
            plan=plan_cible,
            billing_cycle=billing_cycle,
            amount_cents=devis["immediateAmountCents"],
            actor_user_id=str(request.user.id),
            actor_name=request.user.full_name or request.user.email,
            customer_email=request.user.email,
            target_action=(
                PaiementAbonnement.CibleAction.UPGRADE
                if sub.status in {AbonnementEntreprise.Statut.GRATUIT, AbonnementEntreprise.Statut.ESSAI, AbonnementEntreprise.Statut.EXPIRE}
                else PaiementAbonnement.CibleAction.RENEWAL
            ),
            idempotency_key=idem_key,
        )

        sub.pending_upgrade_plan_code = plan_cible.code
        sub.pending_upgrade_cycle = billing_cycle
        if sub.status not in {AbonnementEntreprise.Statut.ESSAI, AbonnementEntreprise.Statut.ACTIF}:
            sub.status = AbonnementEntreprise.Statut.EN_ATTENTE_PAIEMENT
        sub.save(update_fields=["pending_upgrade_plan_code", "pending_upgrade_cycle", "status", "updated_at"])

        HistoriqueAbonnement.objects.create(
            entreprise=entreprise,
            abonnement=sub,
            action="paiement_initie",
            previous_plan_code=sub.plan_code,
            new_plan_code=plan_cible.code,
            previous_status=sub.status,
            new_status=sub.status,
            previous_cycle=sub.billing_cycle,
            new_cycle=billing_cycle,
            amount_cents=devis["immediateAmountCents"],
            currency=devis["currency"],
            actor_user_id=str(request.user.id),
            actor_name=request.user.full_name or request.user.email,
            reason=f"Paiement {paiement.transaction_reference} initié pour {plan_cible.name} ({billing_cycle})",
        )
        return Response(
            {
                "ok": True,
                "requiresPayment": True,
                "subscription": AbonnementEntrepriseSerializer(sub).data,
                "payment": PaiementAbonnementSerializer(paiement).data,
                "quote": devis,
            }
        )


class AnnulerRenouvellementView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        entreprise, membre = _resoudre_entreprise_et_membre(request, body.get("companyId"))
        if not entreprise or not membre or membre.role != MembreEntreprise.Role.PROPRIETAIRE:
            return Response(
                {"detail": "Seul le propriétaire peut gérer le renouvellement."},
                status=status.HTTP_403_FORBIDDEN,
            )
        sub = _verifier_ou_initialiser_abonnement(entreprise)
        reactiver = body.get("cancel") is False
        now = timezone.now()
        sub.auto_renew = reactiver
        sub.cancel_at_period_end = not reactiver
        sub.cancelled_at = None if reactiver else now
        sub.save(update_fields=["auto_renew", "cancel_at_period_end", "cancelled_at", "updated_at"])

        HistoriqueAbonnement.objects.create(
            entreprise=entreprise,
            abonnement=sub,
            action="reactivation" if reactiver else "annulation_renouvellement",
            previous_plan_code=sub.plan_code,
            new_plan_code=sub.plan_code,
            previous_status=sub.status,
            new_status=sub.status,
            previous_cycle=sub.billing_cycle,
            new_cycle=sub.billing_cycle,
            amount_cents=0,
            currency=sub.currency_snapshot,
            actor_user_id=str(request.user.id),
            actor_name=request.user.full_name or request.user.email,
            reason=(
                "Renouvellement automatique réactivé"
                if reactiver
                else "Renouvellement automatique annulé (accès maintenu jusqu'à fin de période)"
            ),
        )
        return Response({"ok": True, "subscription": AbonnementEntrepriseSerializer(sub).data})


class InitierPaiementAbonnementView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        entreprise, membre = _resoudre_entreprise_et_membre(request, body.get("companyId"))
        if not entreprise or not membre or membre.role != MembreEntreprise.Role.PROPRIETAIRE:
            return Response(
                {"detail": "Seul le propriétaire peut initier un paiement."},
                status=status.HTTP_403_FORBIDDEN,
            )
        sub = _verifier_ou_initialiser_abonnement(entreprise)
        plans = assurer_forfaits_par_defaut()
        plan_code = (body.get("planCode") or sub.pending_upgrade_plan_code or sub.plan_code or "pro").strip().lower()
        plan = next((p for p in plans if p.code.lower() == plan_code), None)
        if not plan or plan.is_free:
            return Response({"detail": "Aucun paiement requis pour ce forfait."}, status=status.HTTP_400_BAD_REQUEST)

        billing_cycle = "annuel" if (body.get("billingCycle") or sub.pending_upgrade_cycle or sub.billing_cycle) == "annuel" else "mensuel"
        try:
            devis = calculer_devis_souscription(plan=plan, modality="achat", billing_cycle=billing_cycle)
            if not devis["pricingConfigured"]:
                raise ValueError("Le tarif commercial n'est pas encore configuré par l'administrateur.")
            verifier_absence_falsification_montant(body, devis["immediateAmountCents"])
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        idem_key = (
            body.get("idempotencyKey")
            or body.get("idempotency_key")
            or request.headers.get("X-Idempotency-Key")
            or ""
        ).strip() or None
        paiement = creer_paiement_abonnement_serveur(
            entreprise=entreprise,
            abonnement=sub,
            plan=plan,
            billing_cycle=billing_cycle,
            amount_cents=devis["immediateAmountCents"],
            actor_user_id=str(request.user.id),
            actor_name=request.user.full_name or request.user.email,
            customer_email=request.user.email,
            target_action=PaiementAbonnement.CibleAction.RENEWAL,
            idempotency_key=idem_key,
        )
        return Response(
            {
                "ok": True,
                "payment": PaiementAbonnementSerializer(paiement).data,
                "subscription": AbonnementEntrepriseSerializer(sub).data,
            },
            status=status.HTTP_201_CREATED,
        )


class WebhookPaiementAbonnementView(APIView):
    """Réception des confirmations signées par la passerelle de paiement (HMAC-SHA256)."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        passerelle = obtenir_passerelle_paiement()
        sig = request.headers.get("X-ClairLivre-Signature", "")
        if not passerelle.est_configuree or not passerelle.verifier_signature_webhook(request.body, sig):
            return Response(
                {"detail": "Signature webhook invalide ou passerelle non configurée."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        body = request.data if isinstance(request.data, dict) else {}
        ref = (body.get("transactionReference") or body.get("transaction_reference") or "").strip()
        statut_cible = (body.get("status") or "").strip().upper()
        if not ref or statut_cible not in {"REUSSI", "ECHOUE", "REMBOURSE"}:
            return Response({"detail": "Événement webhook invalide."}, status=status.HTTP_400_BAD_REQUEST)

        paiement = PaiementAbonnement.objects.filter(transaction_reference=ref).first()
        if not paiement:
            return Response({"detail": "Transaction introuvable."}, status=status.HTTP_404_NOT_FOUND)

        if body.get("amountCents") is not None and int(body["amountCents"]) != paiement.amount_cents:
            return Response(
                {"detail": "Montant webhook incohérent avec la transaction."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if body.get("currency") and str(body["currency"]).upper() != paiement.currency:
            return Response(
                {"detail": "Devise webhook incohérente."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        paiement_maj, idempotent = appliquer_transition_paiement(
            paiement=paiement,
            nouveau_statut=statut_cible,
            provider_transaction_id=str(body.get("providerTransactionId") or ""),
            reason=str(body.get("reason") or ""),
            actor_name=f"Webhook {passerelle.code}",
        )
        return Response(
            {
                "ok": True,
                "idempotent": idempotent,
                "payment": PaiementAbonnementSerializer(paiement_maj).data,
                "subscription": AbonnementEntrepriseSerializer(paiement_maj.abonnement).data,
            }
        )


class ConfirmerPaiementDevView(APIView):
    """Callback de test STRICTEMENT désactivé lorsque DEBUG=False ou ALLOW_DEV_PAYMENT_SIMULATION=False."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not getattr(settings, "DEBUG", False) or not getattr(settings, "ALLOW_DEV_PAYMENT_SIMULATION", False):
            return Response(
                {"detail": "La simulation de paiement est strictement désactivée en production."},
                status=status.HTTP_403_FORBIDDEN,
            )
        body = request.data if isinstance(request.data, dict) else {}
        entreprise, membre = _resoudre_entreprise_et_membre(request, body.get("companyId"))
        if not entreprise or not membre or membre.role != MembreEntreprise.Role.PROPRIETAIRE:
            return Response({"detail": "Action réservée au propriétaire."}, status=status.HTTP_403_FORBIDDEN)

        ref = (body.get("transactionReference") or body.get("paymentId") or "").strip()
        paiement = entreprise.paiements_abonnement.filter(transaction_reference=ref).first()
        if not paiement and ref:
            paiement = entreprise.paiements_abonnement.filter(id=ref).first()
        if not paiement:
            return Response({"detail": "Paiement introuvable."}, status=status.HTTP_404_NOT_FOUND)

        outcome = "ECHOUE" if body.get("outcome") == "ECHOUE" else "REUSSI"
        paiement_maj, idempotent = appliquer_transition_paiement(
            paiement=paiement,
            nouveau_statut=outcome,
            provider_transaction_id=f"dev_cb_{paiement.transaction_reference}",
            reason=str(body.get("reason") or "Paiement refusé (test développement)") if outcome == "ECHOUE" else "",
            actor_name=f"{request.user.full_name or request.user.email} (Callback dev)",
        )
        return Response(
            {
                "ok": True,
                "idempotent": idempotent,
                "payment": PaiementAbonnementSerializer(paiement_maj).data,
                "subscription": AbonnementEntrepriseSerializer(paiement_maj.abonnement).data,
            }
        )
