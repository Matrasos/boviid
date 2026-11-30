import csv, io
from datetime import timedelta
from django.contrib.auth import authenticate, login, logout
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework.throttling import AnonRateThrottle
from rest_framework.exceptions import ValidationError, NotFound
from rest_framework.fields import DateTimeField
from .models import (
    Animal,
    Event,
    EventRevision,
    Issue,
    ImportBatch,
    Audit,
    Identifier,
    MilkHold,
    Bull,
)
from .domain import (
    text,
    parse_date,
    group_name,
    validate_event,
)
from .importer import import_workbook
from .access import require, permissions, user_json
from .event_workflows import (
    ensure_baseline,
    update_state,
    sync_hold,
    register_calves,
    linked_calves,
    validate_uniqueness,
    event_snapshot,
)
from .identity import (
    tag,
    related_issues,
    issues_for_animals,
    refresh_review,
    canonical_ids,
    merge_cards,
    identity_lock,
)


def animal_json(a):
    return {
        "id": str(a.id),
        "inventory": a.inventory,
        "inj": a.inj,
        "name": a.name,
        "birth_date": a.birth_date.isoformat() if a.birth_date else None,
        "sex": a.sex,
        "breed": a.breed,
        "group": a.group,
        "status": a.status,
        "origin": a.origin,
        "needs_review": a.needs_review,
        "version": a.version,
        "merged_into_id": str(a.merged_into_id) if a.merged_into_id else None,
        "mother_id": str(a.mother_id) if a.mother_id else None,
        "father_id": a.father_id,
        "mother_label": (a.mother.inj or a.mother.inventory) if a.mother_id else None,
        "father_label": f"{a.father.code} · {a.father.name}" if a.father_id else None,
    }


def event_json(e):
    return {
        "id": str(e.id),
        "kind": e.kind,
        "date": e.date,
        "animal_id": str(e.animal_id) if e.animal_id else None,
        "animal_label": (e.animal.inj or e.animal.inventory) if e.animal_id else None,
        "recorded_animal_id": str(e.recorded_animal_id)
        if e.recorded_animal_id
        else None,
        "payload": e.payload,
        "source_sheet": e.source_sheet,
        "source_row": e.source_row,
        "raw": e.raw,
        "author": e.author.username if e.author else "Миграция Excel",
        "version": e.version,
        "voided_at": e.voided_at,
        "void_reason": e.void_reason,
        "updated_by": e.updated_by.username if e.updated_by_id else None,
        "calves": [animal_json(a) for a in linked_calves(e)]
        if e.kind == "calving"
        else [],
    }


def issue_json(i):
    return {
        "id": i.id,
        "category": i.category,
        "title": i.title,
        "message": i.message,
        "status": i.status,
        "animal_id": str(i.animal_id) if i.animal_id else None,
        "event": event_json(i.event) if i.event else None,
        "candidates": [
            animal_json(a)
            for a in Animal.objects.filter(
                id__in=canonical_ids(i.candidates)
            ).select_related("mother", "father")
        ],
        "evidence": i.evidence,
        "resolution": i.resolution,
        "updated_at": i.updated_at,
        "resolved_by": i.resolved_by.username if i.resolved_by else None,
    }


def hold_json(h):
    due = h.last_dose + timedelta(days=h.days) if h.last_dose else None
    state = (
        "released"
        if h.released_at
        else (
            "missing" if not due else ("waiting" if timezone.now() < due else "review")
        )
    )
    if h.event.voided_at or h.days == 0:
        state = "cancelled"
    return {
        "id": h.id,
        "animal_id": str(h.animal_id),
        "inventory": h.animal.inventory,
        "drug": h.event.payload.get("drug"),
        "days": h.days,
        "last_dose": h.last_dose,
        "due": due,
        "state": state,
        "released_at": h.released_at,
        "release_note": h.release_note,
    }


def get_animal(pk, lock=False):
    try:
        qs = Animal.objects.select_for_update() if lock else Animal.objects
        a = qs.get(pk=pk)
        if lock and a.merged_into_id:
            raise ValidationError("Карточка объединена. Откройте актуальный паспорт.")
        return a
    except (Animal.DoesNotExist, ValueError, DjangoValidationError):
        raise NotFound("Карточка не найдена.")


def page(qs, request, serializer):
    try:
        n = max(1, int(request.query_params.get("page", 1)))
    except ValueError:
        n = 1
    size = 30
    count = qs.count()
    return {
        "results": [serializer(x) for x in qs[(n - 1) * size : n * size]],
        "count": count,
        "page": n,
        "pages": max(1, (count + size - 1) // size),
    }


def audit(user, action, animal=None, **details):
    Audit.objects.create(user=user, action=action, animal=animal, details=details)


class Csrf(APIView):
    permission_classes = [AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response({"ok": True})


class LoginThrottle(AnonRateThrottle):
    rate = "10/min"


@method_decorator(csrf_protect, name="dispatch")
class Login(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        user = authenticate(
            request,
            username=request.data.get("username", ""),
            password=request.data.get("password", ""),
        )
        if not user:
            raise ValidationError("Неверный логин или пароль.")
        login(request, user)
        audit(user, "session.login")
        return Response(user_json(user))


class Logout(APIView):
    def post(self, request):
        audit(request.user, "session.logout")
        logout(request)
        return Response({"ok": True})


class Me(APIView):
    def get(self, request):
        return Response(user_json(request.user))


class Dashboard(APIView):
    def get(self, request):
        require(request.user, "overview.view")
        batch = ImportBatch.objects.order_by("-created_at").first()
        return Response(
            {
                "animals": Animal.objects.filter(merged_into=None).count(),
                "active": Animal.objects.filter(
                    status__iexact="в стаде", merged_into=None
                ).count(),
                "issues": Issue.objects.filter(status="open").count(),
                "unlinked": Event.objects.filter(animal=None, voided_at=None).count(),
                "events": Event.objects.filter(voided_at=None).count(),
                "groups": list(
                    Animal.objects.filter(status__iexact="в стаде", merged_into=None)
                    .values("group")
                    .annotate(count=Count("id"))
                    .order_by("-count")
                ),
                "statuses": list(
                    Animal.objects.filter(merged_into=None)
                    .values("status")
                    .annotate(count=Count("id"))
                    .order_by("-count")
                ),
                "issue_categories": list(
                    Issue.objects.filter(status="open")
                    .values("category")
                    .annotate(count=Count("id"))
                    .order_by("-count")
                ),
                "as_of": batch.report.get("as_of") if batch else None,
                "recent_events": [
                    event_json(e)
                    for e in Event.objects.filter(voided_at=None)
                    .select_related("author", "animal")
                    .filter(
                        pk__in=Event.objects.values("pk")
                        if "events.view" in permissions(request.user)
                        else []
                    )
                    .order_by("-created_at", "-date")[:6]
                ],
                "holds": [
                    hold_json(h)
                    for h in MilkHold.objects.filter(
                        released_at=None,
                        event__voided_at=None,
                        days__gt=0,
                        pk__in=MilkHold.objects.values("pk")
                        if "holds.view" in permissions(request.user)
                        else [],
                    ).select_related("animal", "event")[:20]
                ],
            }
        )


def search_animals(qs, q):
    if q:
        qs = qs.filter(
            Q(inventory__icontains=q)
            | Q(inj__icontains=q)
            | Q(inj__icontains=tag(q))
            | Q(name__icontains=q)
            | Q(identifiers__value__icontains=q)
            | Q(merged_cards__inj__icontains=q)
            | Q(merged_cards__inventory__icontains=q)
            | Q(merged_cards__identifiers__value__icontains=q)
        )
    return qs.distinct()


def animal_query(request):
    qs = search_animals(
        Animal.objects.filter(merged_into=None).select_related("mother", "father"),
        request.query_params.get("q", "").strip(),
    )
    if request.query_params.get("status"):
        qs = qs.filter(status=request.query_params["status"])
    if request.query_params.get("group"):
        qs = qs.filter(group=request.query_params["group"])
    if request.query_params.get("review") == "1":
        qs = qs.filter(needs_review=True)
    if request.query_params.get("parent") == "mother":
        qs = qs.filter(sex__in=["female", "Ж", "ж", "тёлка"])
        if request.query_params.get("exclude"):
            qs = qs.exclude(pk=get_animal(request.query_params["exclude"]).pk)
        if request.query_params.get("born_before"):
            try:
                born = parse_date(request.query_params["born_before"])
            except ValueError as e:
                raise ValidationError({"born_before": str(e)})
            qs = qs.filter(birth_date__lt=born).exclude(
                pk__in=Event.objects.filter(
                    kind="departure",
                    date__lt=born,
                    voided_at=None,
                    animal__isnull=False,
                ).values("animal_id")
            )
    return qs.distinct().order_by("inj", "inventory", "birth_date")


class Animals(APIView):
    def get(self, request):
        require(request.user, "animals.view")
        return Response(page(animal_query(request), request, animal_json))

    @transaction.atomic
    def post(self, request):
        require(request.user, "animals.create")
        identity_lock()
        a = Animal()
        apply_animal(a, request.data, True)
        a.save()
        for k in ("inventory", "inj"):
            if getattr(a, k):
                Identifier.objects.create(animal=a, kind=k, value=getattr(a, k))
        audit(request.user, "animal.created", a, after=animal_json(a))
        return Response(animal_json(a), status=201)


def validate_mother(a, mother):
    if mother.merged_into_id:
        raise ValidationError(
            {"mother_id": "Карточка матери объединена. Выберите актуальную карточку."}
        )
    if mother.pk == a.pk:
        raise ValidationError(
            {"mother_id": "Животное не может быть собственной матерью."}
        )
    if mother.sex not in ("female", "Ж", "ж", "тёлка"):
        raise ValidationError({"mother_id": "Выбранное животное не является самкой."})
    if not mother.birth_date or mother.birth_date >= a.birth_date:
        raise ValidationError(
            {"mother_id": "Мать должна родиться раньше своего потомства."}
        )
    if mother.events.filter(
        kind="departure", date__lt=a.birth_date, voided_at=None
    ).exists():
        raise ValidationError(
            {
                "mother_id": "У матери отмечено выбытие до даты рождения потомства. Уточните историю."
            }
        )
    seen = {a.pk}
    ancestor = mother
    while ancestor is not None:
        if ancestor.pk in seen:
            raise ValidationError(
                {
                    "mother_id": "Связь создаёт цикл в происхождении. Проверьте родителей."
                }
            )
        seen.add(ancestor.pk)
        ancestor = ancestor.mother


def apply_animal(a, data, create=False):
    for field, limit in [
        ("inventory", 80),
        ("inj", 80),
        ("name", 120),
        ("sex", 16),
        ("breed", 120),
        ("group", 120),
        ("origin", 200),
    ]:
        if field in data:
            value = text(data[field])
            if len(value) > limit:
                raise ValidationError({field: f"Не более {limit} символов."})
            setattr(a, field, group_name(value) if field == "group" else value)
    if create and not a.inj:
        raise ValidationError({"inj": "Укажите номер бирки (ИНЖ)."})
    if "inj" in data:
        a.inj = tag(a.inj)
    if not a.inventory:
        raise ValidationError({"inventory": "Укажите инвентарный номер."})
    if "birth_date" in data:
        try:
            a.birth_date = parse_date(data["birth_date"])
        except ValueError as e:
            raise ValidationError(str(e))
    if not a.birth_date or a.birth_date > timezone.localdate():
        raise ValidationError(
            {"birth_date": "Укажите дату рождения не позже сегодняшней."}
        )
    if a.sex not in ("female", "male", "Ж", "М", "ж", "м"):
        raise ValidationError({"sex": "Выберите пол."})
    if a.inj and (
        create or "inj" in data and tag(Animal.objects.get(pk=a.pk).inj) != a.inj
    ):
        if any(
            tag(v) == a.inj
            for v in Animal.objects.filter(merged_into=None)
            .exclude(pk=a.pk)
            .values_list("inj", flat=True)
        ):
            raise ValidationError(
                {
                    "inj": "Такая бирка уже есть. Откройте существующий паспорт или отметьте совпадение для администратора."
                }
            )
    if (
        create
        and Animal.objects.filter(
            inventory=a.inventory, status="в стаде", merged_into=None
        ).exists()
    ):
        raise ValidationError(
            {
                "inventory": "Этот номер уже занят активной карточкой. Требуется проверка идентификации."
            }
        )
    if "mother_id" in data:
        if data["mother_id"] in (None, ""):
            a.mother = None
        else:
            try:
                mother = Animal.objects.get(pk=data["mother_id"])
            except (Animal.DoesNotExist, ValueError, DjangoValidationError, TypeError):
                raise ValidationError(
                    {"mother_id": "Карточка матери не найдена. Выберите её заново."}
                )
            validate_mother(a, mother)
            a.mother = mother
    elif "mother_inventory" in data and text(data["mother_inventory"]):
        matches = Animal.objects.exclude(pk=a.pk).filter(
            merged_into=None,
            inventory=text(data["mother_inventory"]),
            birth_date__lt=a.birth_date,
        )
        matches = [
            m
            for m in matches
            if not m.events.filter(
                kind="departure", date__lt=a.birth_date, voided_at=None
            ).exists()
        ]
        if len(matches) != 1:
            raise ValidationError(
                {
                    "mother_inventory": "Мать не определена однозначно по номеру и датам. Сначала уточните карточки."
                }
            )
        if matches[0].sex not in ("female", "Ж", "ж", "тёлка"):
            raise ValidationError(
                {"mother_inventory": "Выбранное животное не является самкой."}
            )
        a.mother = matches[0]
    if (
        a.birth_event_id
        and ("mother_id" in data or text(data.get("mother_inventory")))
        and a.mother_id != a.birth_event.animal_id
    ):
        raise ValidationError(
            {"mother_id": "Мать связана с зарегистрированным отёлом. Исправьте происхождение вместе с записью отёла."}
        )
    if "father_id" in data:
        if data["father_id"] in (None, ""):
            a.father = None
        else:
            try:
                a.father = Bull.objects.get(pk=data["father_id"])
            except (Bull.DoesNotExist, ValueError, DjangoValidationError, TypeError):
                raise ValidationError(
                    {"father_id": "Бык не найден в справочнике. Выберите его заново."}
                )
    elif "father_code" in data and text(data["father_code"]):
        a.father = Bull.objects.filter(code=text(data["father_code"])).first()
        if not a.father:
            raise ValidationError(
                {"father_code": "Такого кода нет в справочнике быков."}
            )


class AnimalDetail(APIView):
    def get(self, request, pk):
        require(request.user, "animals.view")
        a = get_animal(pk)
        if a.merged_into_id:
            return Response(
                {
                    "merged_into_id": str(a.merged_into_id),
                    "archived": animal_json(a),
                    "raw": a.raw,
                }
            )
        result = animal_json(a)
        qs = a.events.filter(voided_at=None).select_related("author")
        result.update(
            {
                "raw": a.raw,
                "source_row": a.source_row,
                "mother": animal_json(a.mother) if a.mother else None,
                "father": {"code": a.father.code, "name": a.father.name}
                if a.father
                else None,
                "offspring": [
                    animal_json(x) for x in a.offspring.filter(merged_into=None)
                ],
                "identifiers": list(
                    a.identifiers.values("kind", "value", "current", "recorded_at")
                ),
                "counts": list(qs.values("kind").annotate(count=Count("id"))),
                "issues": [
                    issue_json(i)
                    for i in related_issues(a)
                    .filter(status__in=["open", "deferred"])
                    .select_related("event__author")[:30]
                ],
                "holds": [
                    hold_json(h)
                    for h in MilkHold.objects.filter(animal=a).select_related(
                        "event", "animal"
                    )
                ],
                "milk": [
                    {"date": e.date, **e.payload}
                    for e in qs.filter(kind="milk").order_by("date")
                ],
                "calvings": [
                    {"date": e.date, **e.payload}
                    for e in qs.filter(kind="calving").order_by("date")
                ],
                "audit": list(
                    Audit.objects.filter(Q(animal=a) | Q(animal__merged_into=a))
                    .order_by("-created_at")
                    .values("action", "details", "created_at", "user__username")[:30]
                ),
            }
        )
        rights = permissions(request.user)
        if "events.view" not in rights:
            result.update(counts=[], milk=[], calvings=[])
        if "holds.view" not in rights:
            result["holds"] = []
        if "issues.view" not in rights:
            result["issues"] = []
        result["merged_sources"] = [
            {
                "id": str(x.pk),
                "inventory": x.inventory,
                "inj": x.inj,
                "raw": x.raw,
                "source_row": x.source_row,
            }
            for x in a.merged_cards.all()
        ]
        from .models import MergeRecord
        from .merge_workflows import merge_json

        result["merges"] = [
            merge_json(m)
            for m in MergeRecord.objects.filter(Q(target=a) | Q(source=a))
            .select_related("source", "target", "user")
            .order_by("-created_at")[:20]
        ]
        return Response(result)

    @transaction.atomic
    def patch(self, request, pk):
        require(request.user, "animals.edit")
        identity_lock()
        a = get_animal(pk, True)
        if request.data.get("version") != a.version:
            raise ValidationError(
                "Карточка уже изменена. Обновите её и повторите действие."
            )
        if not text(request.data.get("reason")):
            raise ValidationError("Укажите причину исправления.")
        before = animal_json(a)
        apply_animal(a, request.data)
        if a.events.filter(voided_at=None, date__lt=a.birth_date).exists():
            raise ValidationError("Новая дата рождения позже событий в истории.")
        for k in ("inventory", "inj"):
            if before[k] != getattr(a, k):
                a.identifiers.filter(kind=k, current=True).update(current=False)
                if getattr(a, k):
                    Identifier.objects.create(animal=a, kind=k, value=getattr(a, k))
        a.version += 1
        a.save()
        audit(
            request.user,
            "animal.updated",
            a,
            before=before,
            after=animal_json(a),
            reason=text(request.data["reason"]),
        )
        return Response(animal_json(a))


class Events(APIView):
    def get(self, request):
        require(request.user, "events.view")
        qs = Event.objects.select_related("author", "animal", "updated_by").order_by(
            "-date", "-created_at"
        )
        if request.query_params.get("animal"):
            qs = qs.filter(animal_id=request.query_params["animal"])
        if request.query_params.get("kind"):
            qs = qs.filter(kind=request.query_params["kind"])
        if request.query_params.get("include_voided") != "1":
            qs = qs.filter(voided_at=None)
        return Response(page(qs, request, event_json))

    @transaction.atomic
    def post(self, request):
        kind = request.data.get("kind")
        require(request.user, f"events.{kind}")
        require(request.user, "animals.view")
        identity_lock()
        a = get_animal(request.data.get("animal_id"), True)
        day, p = validate_event(kind, request.data, a)
        p.pop("calf_id", None)
        validate_uniqueness(a, kind, day)
        if kind in ("movement", "departure"):
            ensure_baseline(a)
        e = Event.objects.create(
            animal=a, kind=kind, date=day, payload=p, author=request.user
        )
        sync_hold(e)
        update_state(a, kind)
        if request.data.get("calves"):
            register_calves(e, request.data["calves"], request.user)
        a.version += 1
        a.save()
        audit(
            request.user,
            "event.created",
            a,
            event_id=str(e.id),
            kind=kind,
            date=day.isoformat(),
            payload=p,
        )
        return Response(event_json(e), status=201)


class Issues(APIView):
    def get(self, request):
        require(request.user, "issues.view")
        qs = (
            Issue.objects.select_related("event__author", "event__animal", "event__updated_by", "resolved_by")
            .order_by("id")
        )
        status = request.query_params.get("status", "open")
        if status == "unresolved":
            qs = qs.filter(status__in=["open", "deferred"])
        elif status in ("open", "resolved", "deferred"):
            qs = qs.filter(status=status)
        elif status != "all":
            raise ValidationError("Неизвестный статус проверки.")
        if request.query_params.get("category"):
            qs = qs.filter(category=request.query_params["category"])
        a = None
        if request.query_params.get("animal"):
            a = get_animal(request.query_params["animal"])
            qs = qs.filter(pk__in=related_issues(a).values("pk"))
        q = request.query_params.get("q", "").strip()
        if q:
            animals = search_animals(Animal.objects.filter(merged_into=None), q)
            related = issues_for_animals(animals.values_list("pk", flat=True))
            qs = qs.filter(
                Q(title__icontains=q) | Q(message__icontains=q)
                | Q(pk__in=related.values("pk"))
            )
        result = page(qs, request, issue_json)
        result["filter_animal"] = (
            {"id": str(a.pk), "inj": a.inj, "inventory": a.inventory, "name": a.name}
            if a else None
        )
        return Response(result)

    @transaction.atomic
    def post(self, request):
        require(request.user, "issues.flag")
        require(request.user, "animals.view")
        identity_lock()
        a = get_animal(request.data.get("animal_id"), True)
        note = text(request.data.get("note"))
        if len(note) < 8 or len(note) > 4000:
            raise ValidationError("Опишите проблему: от 8 до 4000 символов.")
        candidates = [str(a.pk)]
        other = request.data.get("other_id")
        if other:
            b = get_animal(other)
            if b.pk == a.pk or b.merged_into_id:
                raise ValidationError("Выберите другую актуальную карточку.")
            candidates.append(str(b.pk))
        i = Issue.objects.create(
            category="identity" if other else "data",
            title="Возможное совпадение карточек" if other else "Уточнить паспорт",
            message=note,
            animal=a,
            candidates=candidates,
            evidence={"reported_by": request.user.username},
        )
        refresh_review(candidates)
        audit(
            request.user,
            "issue.created",
            a,
            issue=i.pk,
            reason=note,
            candidates=candidates,
        )
        return Response(issue_json(i), status=201)


class ResolveIssue(APIView):
    @transaction.atomic
    def post(self, request, pk):
        action = request.data.get("action")
        require(
            request.user, "issues.flag" if action == "comment" else "issues.resolve"
        )
        identity_lock()
        try:
            i = Issue.objects.select_for_update().get(pk=pk)
        except Issue.DoesNotExist:
            raise NotFound()
        if request.data.get("updated_at") and request.data[
            "updated_at"
        ] != i.updated_at.isoformat().replace("+00:00", "Z"):
            raise ValidationError("Замечание уже изменено. Откройте его заново.")
        note = text(request.data.get("note"))
        if len(note) < 8 or len(note) > 4000:
            raise ValidationError("Добавьте основание решения: от 8 до 4000 символов.")
        if action == "comment":
            comments = i.evidence.get("comments", [])
            comments.append(
                {
                    "username": request.user.username,
                    "text": note,
                    "date": timezone.now().isoformat(),
                }
            )
            i.evidence = {**i.evidence, "comments": comments}
            audit(request.user, "issue.commented", i.animal, issue=i.id, reason=note)
        elif action == "reopen":
            if i.status == "open":
                raise ValidationError("Замечание уже открыто.")
            i.status = "open"
            i.resolution = note
            audit(request.user, "issue.reopened", i.animal, issue=i.id, reason=note)
        else:
            if i.status not in ("open", "deferred"):
                raise ValidationError("Это замечание уже обработано.")
            if action == "merge":
                if i.category != "identity":
                    raise ValidationError(
                        "Объединение доступно только для совпадений карточек."
                    )
                a = merge_cards(i, request.data, request.user, note)
                i.animal = a
            elif action == "different":
                if i.category != "identity" or len(canonical_ids(i.candidates)) < 2:
                    raise ValidationError("Нужны как минимум две разные карточки.")
                # A different-animal decision does not make duplicate physical tags valid.
                cards = list(Animal.objects.filter(pk__in=canonical_ids(i.candidates)))
                tags = [tag(a.inj) for a in cards if a.inj]
                if len(tags) != len(set(tags)):
                    raise ValidationError(
                        "У разных животных не может быть одинаковой бирки. Сначала исправьте номер в одном из паспортов."
                    )
                i.status = "resolved"
                audit(
                    request.user,
                    "issue.different",
                    i.animal,
                    issue=i.id,
                    candidates=i.candidates,
                    reason=note,
                )
            elif action == "link":
                if i.category != "link" or not i.event_id:
                    raise ValidationError(
                        "Для этой проблемы нельзя назначить связь с событием."
                    )
                a = get_animal(request.data.get("animal_id"), True)
                e = Event.objects.select_for_update().get(pk=i.event_id)
                if e.animal_id:
                    raise ValidationError("Событие уже связано. Обновите список.")
                if a.birth_date and e.date < a.birth_date:
                    raise ValidationError(
                        "Событие раньше рождения выбранного животного."
                    )
                if a.events.filter(
                    kind="departure", date__lt=e.date, voided_at=None
                ).exists():
                    raise ValidationError("Событие позже выбытия выбранного животного.")
                if e.kind in ("milk", "calving", "insemination") and a.sex in (
                    "male",
                    "М",
                    "м",
                    "бычок",
                ):
                    raise ValidationError("Это событие возможно только у самки.")
                e.animal = a
                e.save(update_fields=["animal"])
                a.version += 1
                a.save()
                i.status = "resolved"
                audit(
                    request.user,
                    "issue.linked",
                    a,
                    issue=i.id,
                    event_id=str(e.id),
                    reason=note,
                )
            elif action in ("defer", "resolve"):
                if action == "resolve" and i.category == "link":
                    raise ValidationError("Сначала подтвердите связь события.")
                if (
                    action == "resolve"
                    and i.category == "identity"
                    and len(canonical_ids(i.candidates)) > 1
                ):
                    raise ValidationError(
                        "Выберите объединение или решение «Разные животные»."
                    )
                i.status = "deferred" if action == "defer" else "resolved"
                audit(
                    request.user,
                    "issue.deferred" if action == "defer" else "issue.resolved",
                    i.animal,
                    issue=i.id,
                    reason=note,
                )
            else:
                raise ValidationError("Неизвестное решение.")
            i.resolution = note
            i.resolved_by = request.user
        i.save()
        # Linking an event also changes the animals related to its other issues.
        # Recompute as one batch, including the owner of event-only issues.
        refresh_review()
        return Response({"ok": True, "status": i.status})


class Imports(APIView):
    def get(self, request):
        require(request.user, "imports.manage")
        return Response(
            list(
                ImportBatch.objects.order_by("-created_at").values(
                    "id", "filename", "created_at", "report"
                )
            )
        )

    def post(self, request):
        require(request.user, "imports.manage")
        f = request.FILES.get("file")
        if not f or not f.name.lower().endswith(".xlsx"):
            raise ValidationError("Выберите XLSX-файл кейса.")
        batch, repeated = import_workbook(f, f.name, request.user)
        return Response(
            {"id": str(batch.id), "repeated": repeated, "report": batch.report}
        )


def audit_json(entry):
    return {
        "id": entry.id,
        "action": entry.action,
        "animal_label": (entry.animal.inj or entry.animal.inventory) if entry.animal else None,
        "username": entry.user.username if entry.user else "Система",
        "full_name": entry.user.get_full_name().strip() if entry.user else "Система",
        "created_at": entry.created_at,
        "details": entry.details,
        "animal_id": str(entry.animal_id) if entry.animal_id else None,
    }


class AuditDetail(APIView):
    def get(self, request, pk):
        require(request.user, "audit.view")
        entry = Audit.objects.select_related("user", "animal").filter(pk=pk).first()
        if not entry:
            raise NotFound("Запись журнала не найдена.")
        return Response(audit_json(entry))


class AuditLog(APIView):
    def get(self, request):
        require(request.user, "audit.view")
        qs = Audit.objects.select_related("user", "animal").order_by("-created_at")
        if request.query_params.get("q"):
            q = request.query_params["q"]
            qs = qs.filter(
                Q(user__username__icontains=q)
                | Q(user__first_name__icontains=q)
                | Q(user__last_name__icontains=q)
                | Q(animal__inj__icontains=q)
                | Q(animal__inventory__icontains=q)
            )
        if request.query_params.get("action"):
            qs = qs.filter(action=request.query_params["action"])
        for key, lookup in (
            ("from", "created_at__date__gte"),
            ("to", "created_at__date__lte"),
        ):
            if request.query_params.get(key):
                try:
                    date = parse_date(request.query_params[key])
                except ValueError:
                    raise ValidationError("Проверьте дату фильтра.")
                qs = qs.filter(**{lookup: date})
        return Response(page(qs, request, audit_json))


class Holds(APIView):
    def get(self, request):
        require(request.user, "holds.view")
        return Response(
            [
                hold_json(h)
                for h in MilkHold.objects.select_related("animal", "event").order_by(
                    "-id"
                )[:200]
            ]
        )


class HoldDetail(APIView):
    @transaction.atomic
    def post(self, request, pk):
        require(request.user, "holds.manage")
        identity_lock()
        try:
            h = (
                MilkHold.objects.select_for_update()
                .select_related("event", "animal")
                .get(pk=pk)
            )
        except MilkHold.DoesNotExist:
            raise NotFound()
        if h.event.voided_at or h.days == 0:
            raise ValidationError(
                "Лечение аннулировано или ожидание отменено исправлением. Ограничение не действует."
            )
        if h.released_at:
            raise ValidationError("Ограничение уже снято.")
        before = event_snapshot(h.event)
        if request.data.get("action") == "dose":
            d = DateTimeField().run_validation(request.data.get("last_dose"))
            if d > timezone.now() or timezone.localtime(d).date() < h.event.date:
                raise ValidationError("Проверьте фактическое время последней дозы.")
            h.last_dose = d
            h.save()
            h.event.payload = {**h.event.payload, "last_dose": d.isoformat()}
            audit(
                request.user,
                "hold.dose_confirmed",
                h.animal,
                hold=h.id,
                last_dose=d.isoformat(),
            )
        elif request.data.get("action") == "release":
            if not h.last_dose or timezone.now() < h.last_dose + timedelta(days=h.days):
                raise ValidationError(
                    "Период ожидания не завершён либо последняя доза не подтверждена."
                )
            note = text(request.data.get("note"))
            if len(note) < 8:
                raise ValidationError("Укажите основание ветеринарного допуска.")
            h.released_at = timezone.now()
            h.released_by = request.user
            h.release_note = note
            h.save()
            audit(request.user, "hold.released", h.animal, hold=h.id, note=note)
        else:
            raise ValidationError("Неизвестное действие.")
        h.event.version += 1
        h.event.updated_by = request.user
        h.event.save()
        EventRevision.objects.create(
            event=h.event,
            version=h.event.version,
            action="hold_dose"
            if request.data.get("action") == "dose"
            else "hold_release",
            before=before,
            after=event_snapshot(h.event),
            user=request.user,
            reason="Подтверждена фактическая последняя доза"
            if request.data.get("action") == "dose"
            else note,
        )
        return Response(hold_json(h))


class Export(APIView):
    def get(self, request):
        require(request.user, "export")
        require(request.user, "animals.view")
        buffer = io.StringIO()
        writer = csv.writer(buffer, delimiter=";")
        writer.writerow(
            [
                "ID карточки",
                "Инв. №",
                "ИНЖ",
                "Кличка",
                "Дата рождения",
                "Группа",
                "Статус",
                "Требует проверки",
            ]
        )

        def safe(v):
            s = str(v or "")
            return (
                "'" + s
                if s.lstrip().startswith(("=", "+", "-", "@", "\t", "\r"))
                else s
            )

        for a in animal_query(request).iterator():
            writer.writerow(
                [
                    safe(v)
                    for v in [
                        a.id,
                        a.inventory,
                        a.inj,
                        a.name,
                        a.birth_date,
                        a.group,
                        a.status,
                        "Да" if a.needs_review else "Нет",
                    ]
                ]
            )
        response = HttpResponse(
            "\ufeff" + buffer.getvalue(), content_type="text/csv; charset=utf-8"
        )
        response["Content-Disposition"] = 'attachment; filename="stado-registry.csv"'
        return response


class References(APIView):
    def get(self, request):
        return Response(
            {
                "groups": list(
                    Animal.objects.exclude(group="")
                    .values_list("group", flat=True)
                    .distinct()
                    .order_by("group")
                ),
                "statuses": list(
                    Animal.objects.values_list("status", flat=True)
                    .distinct()
                    .order_by("status")
                ),
                "bulls": list(
                    Bull.objects.order_by("code").values("id", "code", "name")
                ),
            }
        )
