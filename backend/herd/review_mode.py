"""Password-free role selection for explicitly prepared local review instances."""

from django.conf import settings
from django.contrib.auth import login
from django.contrib.auth.models import User
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .access import employee_identity, user_json
from .models import Audit

REVIEW_ACCOUNTS = ("admin", "zootech", "vet", "operator", "manager")


def review_enabled():
    # A flag alone must never expose password-free access to an existing farm DB.
    return settings.BOVIID_REVIEW_MODE and Audit.objects.filter(
        action="system.seed_loaded"
    ).exists()


class ReviewThrottle(AnonRateThrottle):
    rate = "30/min"


@method_decorator(csrf_protect, name="dispatch")
class ReviewMode(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ReviewThrottle]

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        if not review_enabled():
            return Response({"enabled": False, "roles": [], "current_role": None})
        accounts = {
            user.username: user
            for user in User.objects.filter(
                username__in=REVIEW_ACCOUNTS, is_active=True
            )
        }
        roles = []
        for key in REVIEW_ACCOUNTS:
            if key not in accounts:
                continue
            identity = employee_identity(accounts[key])
            roles.append(
                {
                    "key": key,
                    "label": identity["role_name"],
                    "full_name": identity["full_name"],
                }
            )
        return Response(
            {
                "enabled": True,
                "roles": roles,
                "current_role": request.user.username
                if request.user.is_authenticated and request.user.username in accounts
                else None,
            }
        )

    def post(self, request):
        if not review_enabled():
            raise NotFound()
        key = request.data.get("role")
        if key not in REVIEW_ACCOUNTS:
            raise ValidationError("Выберите одну из доступных ролей проверки.")
        user = User.objects.filter(username=key, is_active=True).first()
        if not user:
            raise ValidationError("Эта учётная запись недоступна для проверки.")
        previous = request.user.username if request.user.is_authenticated else None
        # Normal Django sessions retain the same CSRF and backend permission checks.
        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        Audit.objects.create(
            user=user,
            action="session.review_role",
            details={
                "previous_role": previous,
                "role_name": employee_identity(user)["role_name"],
            },
        )
        return Response(user_json(user))
