from django.urls import path, re_path
from django.views.generic import TemplateView
from herd import api, access, event_workflows, merge_workflows, operations, reports
from herd.review_mode import ReviewMode

urlpatterns = [
    path("api/review/", ReviewMode.as_view()),
    path("api/tasks/", operations.Tasks.as_view()),
    path("api/tasks/directory/", operations.TaskDirectory.as_view()),
    path("api/tasks/<int:pk>/", operations.TaskDetail.as_view()),
    path("api/operations/insights/", operations.Insights.as_view()),
    path("api/operations/rules/", operations.Rules.as_view()),
    path("api/animals/<uuid:pk>/report/", reports.PassportReport.as_view()),
    path("api/staff/", access.Staff.as_view()),
    path("api/staff/<int:pk>/", access.StaffDetail.as_view()),
    path("api/roles/", access.Roles.as_view()),
    path("api/roles/base/<str:code>/", access.BaseRoleDetail.as_view()),
    path("api/roles/<int:pk>/", access.RoleDetail.as_view()),
    path("api/csrf/", api.Csrf.as_view()),
    path("api/login/", api.Login.as_view()),
    path("api/logout/", api.Logout.as_view()),
    path("api/me/", api.Me.as_view()),
    path("api/dashboard/", api.Dashboard.as_view()),
    path("api/animals/", api.Animals.as_view()),
    path("api/animals/<uuid:pk>/", api.AnimalDetail.as_view()),
    path("api/events/", api.Events.as_view()),
    path("api/events/<uuid:pk>/", event_workflows.EventDetail.as_view()),
    path("api/events/<uuid:pk>/calves/", event_workflows.EventCalves.as_view()),
    path("api/merges/<int:pk>/undo/", merge_workflows.UndoMerge.as_view()),
    path("api/issues/", api.Issues.as_view()),
    path("api/issues/<int:pk>/resolve/", api.ResolveIssue.as_view()),
    path("api/imports/", api.Imports.as_view()),
    path("api/audit/", api.AuditLog.as_view()),
    path("api/audit/<int:pk>/", api.AuditDetail.as_view()),
    path("api/holds/", api.Holds.as_view()),
    path("api/holds/<int:pk>/", api.HoldDetail.as_view()),
    path("api/export/", api.Export.as_view()),
    path("api/references/", api.References.as_view()),
    re_path(
        r"^(?!api/|assets/|static/).*$",
        TemplateView.as_view(template_name="index.html"),
    ),
]
