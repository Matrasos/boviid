"""Audited event corrections, cancellation and registration of newborn calves."""

from django.db import transaction
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, NotFound
from rest_framework.fields import DateTimeField
from .models import Animal, Event, EventRevision, MilkHold, Identifier, Audit
from .domain import validate_event, text
from .access import require
from .identity import identity_lock


def hold_snapshot(e):
    h = MilkHold.objects.filter(event=e).first()
    if not h:
        return None
    return {
        "id": h.pk,
        "days": h.days,
        "last_dose": h.last_dose.isoformat() if h.last_dose else None,
        "released_at": h.released_at.isoformat() if h.released_at else None,
        "released_by": h.released_by_id,
        "release_note": h.release_note,
    }


def event_snapshot(e):
    return {
        "date": e.date.isoformat(),
        "kind": e.kind,
        "payload": e.payload,
        "version": e.version,
        "voided_at": e.voided_at.isoformat() if e.voided_at else None,
        "void_reason": e.void_reason,
        "animal_id": str(e.animal_id) if e.animal_id else None,
        "hold": hold_snapshot(e),
    }


def ensure_baseline(a):
    if not a.state_baseline:
        a.state_baseline = {"group": a.group, "status": a.status}


def update_state(a, kind, historical_departure_cancelled=False):
    """Only movement/departure changes affect current state; observations never do."""
    if kind not in ("movement", "departure"):
        return
    active = a.events.filter(voided_at=None)
    movement = active.filter(kind="movement").order_by("-date", "-created_at").first()
    departure = active.filter(kind="departure").order_by("-date", "-created_at").first()
    if departure:
        a.status = departure.payload.get("departure_type") or a.status
        a.group = ""
    else:
        if kind == "departure":
            # Cancelling the only historical departure explicitly removes that fact.
            a.status = (
                "в стаде"
                if historical_departure_cancelled
                else a.state_baseline.get("status", "в стаде")
            )
        a.group = (
            text(movement.payload.get("to_group"))
            if movement
            else a.state_baseline.get("group", "")
        )


def sync_hold(e, *, reset=False):
    if e.kind != "treatment":
        return
    days = int(e.payload.get("withdrawal_days") or 0)
    h = MilkHold.objects.filter(event=e).first()
    if not h and not days:
        return
    dose = None
    if e.payload.get("last_dose"):
        dose = DateTimeField().run_validation(e.payload["last_dose"])
        if dose > timezone.now() or timezone.localtime(dose).date() < e.date:
            raise ValidationError(
                "Последняя доза должна быть между датой лечения и текущим временем."
            )
    if not h:
        h = MilkHold(event=e, animal=e.animal)
    h.days = days
    h.last_dose = dose
    if reset:
        h.released_at = None
        h.released_by = None
        h.release_note = ""
    h.save()


def linked_calves(e):
    ids = list(e.registered_calves.values_list("pk", flat=True))
    legacy = e.payload.get("calf_id")
    if legacy:
        try:
            ids.extend(Animal.objects.filter(pk=legacy).values_list("pk", flat=True))
        except (ValueError, DjangoValidationError):
            pass
    return Animal.objects.filter(pk__in=ids)


def validate_uniqueness(a, kind, day, exclude=None):
    qs = a.events.filter(voided_at=None).exclude(pk=exclude)
    if kind == "departure" and qs.filter(kind="departure").exists():
        raise ValidationError("Действующее выбытие уже зарегистрировано.")
    if kind == "calving" and qs.filter(kind="calving", date=day).exists():
        raise ValidationError("Отёл на эту дату уже зарегистрирован.")


def register_calves(e, rows, user):
    from .api import apply_animal, animal_json

    require(user, "calves.create")
    require(user, "events.calving")
    if e.kind != "calving" or e.voided_at or not e.animal_id:
        raise ValidationError(
            "Телята регистрируются только из действующего отёла с подтверждённой матерью."
        )
    if e.animal.sex in ("male", "М", "м", "бычок") or (
        e.animal.birth_date and e.animal.birth_date >= e.date
    ):
        raise ValidationError(
            "Проверьте пол и дату рождения матери: они не согласуются с отёлом."
        )
    if not isinstance(rows, list) or not 1 <= len(rows) <= 10:
        raise ValidationError("Укажите от 1 до 10 телят.")
    if linked_calves(e).exists():
        raise ValidationError(
            "У этого отёла уже есть связанные телята. Проверьте их паспорта, чтобы не создать дубли."
        )
    if len(rows) == 1 and isinstance(rows[0], dict):
        known_sex = {
            "самка": "female",
            "ж": "female",
            "female": "female",
            "самец": "male",
            "м": "male",
            "male": "male",
        }.get(text(e.payload.get("calf_sex")).casefold())
        old_inventory = text(e.payload.get("calf_inventory"))
        if (known_sex and rows[0].get("sex") != known_sex) or (
            old_inventory and text(rows[0].get("inventory")) != old_inventory
        ):
            raise ValidationError(
                "Пол или инвентарный номер телёнка отличаются от записи отёла. Сначала уточните сведения в отёле."
            )
    result = []
    for data in rows:
        if not isinstance(data, dict):
            raise ValidationError("Некорректные данные телёнка.")
        if data.get("sex") not in ("female", "male"):
            raise ValidationError("Выберите пол телёнка.")
        calf = Animal()
        allowed = {
            k: data.get(k, "")
            for k in ("inventory", "inj", "name", "sex", "breed", "group")
        }
        allowed.update(birth_date=e.date.isoformat(), origin="Рождён в хозяйстве")
        apply_animal(calf, allowed, True)
        calf.mother = e.animal
        calf.birth_event = e
        calf.save()
        for kind in ("inventory", "inj"):
            Identifier.objects.create(animal=calf, kind=kind, value=getattr(calf, kind))
        Audit.objects.create(
            user=user,
            action="calf.created",
            animal=calf,
            details={
                "event_id": str(e.pk),
                "mother_id": str(e.animal_id),
                "after": animal_json(calf),
            },
        )
        result.append(calf)
    return result


class EventDetail(APIView):
    def get(self, request, pk):
        from .api import event_json

        require(request.user, "events.view")
        e = (
            Event.objects.select_related("animal", "author", "updated_by")
            .filter(pk=pk)
            .first()
        )
        if not e:
            raise NotFound()
        result = event_json(e)
        result["revisions"] = [
            {
                "version": r.version,
                "action": r.action,
                "before": r.before,
                "after": r.after,
                "reason": r.reason,
                "user": r.user.username if r.user else "Система",
                "created_at": r.created_at,
            }
            for r in e.revisions.select_related("user").order_by("-version")
        ]
        return Response(result)

    @transaction.atomic
    def patch(self, request, pk):
        from .api import get_animal, event_json

        action = request.data.get("action", "edit")
        if action not in ("edit", "void", "restore"):
            raise ValidationError("Неизвестное действие.")
        require(request.user, "events.edit" if action == "edit" else "events.void")
        identity_lock()
        original = Event.objects.filter(pk=pk).first()
        if not original:
            raise NotFound()
        require(request.user, f"events.{original.kind}")
        if (
            original.kind == "treatment"
            and MilkHold.objects.filter(event=original).exists()
        ):
            require(request.user, "holds.manage")
        if not original.animal_id:
            raise ValidationError(
                "Сначала главный администратор должен подтвердить связь события с животным."
            )
        a = get_animal(original.animal_id, True)
        e = Event.objects.select_for_update().get(pk=pk)
        if request.data.get("version") != e.version:
            raise ValidationError(
                "Событие уже изменено. Обновите историю и откройте запись заново."
            )
        reason = text(request.data.get("reason"))
        if not 8 <= len(reason) <= 4000:
            raise ValidationError("Укажите причину: от 8 до 4000 символов.")
        if (action == "restore") != bool(e.voided_at):
            raise ValidationError(
                "Запись уже аннулирована либо уже действует. Обновите историю."
            )
        before = event_snapshot(e)
        if e.kind in ("movement", "departure"):
            ensure_baseline(a)
        if action == "edit":
            day, payload = validate_event(e.kind, request.data, a, exclude_event=e.pk)
            validate_uniqueness(a, e.kind, day, e.pk)
            if e.kind == "calving":
                calves = linked_calves(e)
                if calves.exists() and (
                    day != e.date
                    or payload.get("calf_sex") != e.payload.get("calf_sex")
                    or payload.get("calf_inventory") != e.payload.get("calf_inventory")
                ):
                    raise ValidationError(
                        "Отёл связан с паспортом телёнка. Дату и сведения о телёнке нельзя менять отдельно от этих паспортов."
                    )
                if e.payload.get("calf_id"):
                    payload["calf_id"] = e.payload["calf_id"]
                else:
                    payload.pop("calf_id", None)
            e.date, e.payload = day, payload
        elif action == "void":
            if e.kind == "calving" and linked_calves(e).exists():
                raise ValidationError(
                    "Отёл связан с паспортами телят и не может быть аннулирован отдельно. Исправьте несвязанные поля или передайте вопрос главному администратору."
                )
            e.voided_at = timezone.now()
            e.void_reason = reason
        else:
            validate_event(
                e.kind,
                {"date": e.date.isoformat(), "payload": e.payload},
                a,
                exclude_event=e.pk,
            )
            validate_uniqueness(a, e.kind, e.date, e.pk)
            e.voided_at = None
            e.void_reason = ""
        e.version += 1
        e.updated_by = request.user
        e.save()
        if action != "void":
            sync_hold(e, reset=True)
        update_state(
            a,
            e.kind,
            historical_departure_cancelled=bool(action == "void" and e.batch_id),
        )
        a.version += 1
        a.save()
        after = event_snapshot(e)
        EventRevision.objects.create(
            event=e,
            version=e.version,
            action=action,
            before=before,
            after=after,
            reason=reason,
            user=request.user,
        )
        Audit.objects.create(
            user=request.user,
            action={
                "edit": "event.updated",
                "void": "event.voided",
                "restore": "event.restored",
            }[action],
            animal=a,
            details={
                "event_id": str(e.pk),
                "kind": e.kind,
                "before": before,
                "after": after,
                "reason": reason,
            },
        )
        return Response(event_json(e))


class EventCalves(APIView):
    @transaction.atomic
    def post(self, request, pk):
        from .api import get_animal, animal_json

        require(request.user, "calves.create")
        identity_lock()
        e = Event.objects.filter(pk=pk).first()
        if not e or not e.animal_id:
            raise NotFound("Отёл с подтверждённой матерью не найден.")
        a = get_animal(e.animal_id, True)
        e = Event.objects.select_for_update().get(pk=pk)
        if request.data.get("version") != e.version:
            raise ValidationError("Отёл уже изменён. Обновите историю.")
        calves = register_calves(e, request.data.get("calves"), request.user)
        before = event_snapshot(e)
        e.version += 1
        e.updated_by = request.user
        e.save()
        EventRevision.objects.create(
            event=e,
            version=e.version,
            action="calves",
            before=before,
            after={**event_snapshot(e), "calves": [str(c.pk) for c in calves]},
            reason="Регистрация телят из отёла",
            user=request.user,
        )
        a.version += 1
        a.save()
        return Response({"calves": [animal_json(c) for c in calves]}, status=201)
