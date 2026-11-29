from django.http import HttpResponse
from django.template.loader import render_to_string
from django.utils import timezone
from rest_framework.views import APIView
from .access import require, permissions
from .models import MilkHold
from .identity import related_issues

LABELS = {
    "bull": "Бык",
    "sexed": "Семя с заданным полом",
    "technician": "Техник",
    "detection": "Выявление охоты",
    "ultrasound_date": "Дата УЗИ",
    "ultrasound_result": "Результат УЗИ",
    "lactation": "Лактация",
    "course": "Ход отёла",
    "calf_sex": "Пол телёнка",
    "weight": "Вес, кг",
    "calf_inventory": "Номер телёнка",
    "note": "Примечание",
    "milk_kg": "Удой, кг/сут.",
    "fat": "Жир, %",
    "protein": "Белок, %",
    "scc": "Соматические клетки, тыс./мл",
    "dim": "День лактации",
    "diagnosis": "Диагноз",
    "drug": "Препарат / метод",
    "dose": "Доза",
    "route": "Способ введения",
    "course_days": "Курс, дней",
    "withdrawal_days": "Ожидание по молоку, дней",
    "vet": "Ветврач",
    "procedure": "Мероприятие",
    "series": "Серия",
    "result": "Результат",
    "from_group": "Откуда",
    "to_group": "Куда",
    "reason": "Основание",
    "departure_type": "Вид выбытия",
    "act": "Акт",
    "act_number": "Акт",
    "last_dose": "Фактическая последняя доза",
}


class PassportReport(APIView):
    def get(self, request, pk):
        from .api import get_animal, hold_json

        require(request.user, "passport.export")
        a = get_animal(pk)
        if a.merged_into_id:
            a = get_animal(a.merged_into_id)
        events = []
        for e in a.events.select_related("author").order_by("date", "created_at"):
            events.append(
                {
                    "day": e.date,
                    "kind": e.get_kind_display(),
                    "fields": [
                        (LABELS.get(k, k), v)
                        for k, v in e.payload.items()
                        if v not in (None, "") and k != "calf_id"
                    ],
                    "voided": bool(e.voided_at),
                    "void_reason": e.void_reason,
                    "version": e.version,
                    "source": f"{e.source_sheet}, строка {e.source_row}"
                    if e.source_sheet
                    else f"Внёс: {e.author.username if e.author else 'Система'}",
                }
            )
        hold_access = "holds.view" in permissions(request.user)
        holds = (
            [
                hold_json(h)
                for h in MilkHold.objects.filter(animal=a).select_related(
                    "event", "animal"
                )
            ]
            if hold_access
            else []
        )
        states = {
            "missing": "Не подтверждена последняя доза",
            "waiting": "Ожидание",
            "review": "Нужен допуск ветврача",
            "released": "Допуск подтверждён",
            "cancelled": "Ограничение отменено",
        }
        for h in holds:
            h["state_label"] = states[h["state"]]
        html = render_to_string(
            "herd/passport_report.html",
            {
                "a": a,
                "events": events,
                "holds": holds,
                "hold_access": hold_access,
                "issues": related_issues(a)
                .filter(status__in=["open", "deferred"])
                .count(),
                "identifiers": a.identifiers.all(),
                "merged_sources": a.merged_cards.all(),
                "offspring": a.offspring.filter(merged_into=None),
                "now": timezone.localtime(),
                "user": request.user.username,
                "sex_label": "Самец"
                if a.sex in ("male", "М", "м")
                else "Самка"
                if a.sex in ("female", "Ж", "ж")
                else "Не указан",
            },
        )
        response = HttpResponse(html, content_type="text/html; charset=utf-8")
        response["Cache-Control"] = "private, no-store"
        response["Content-Security-Policy"] = (
            "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'"
        )
        return response
