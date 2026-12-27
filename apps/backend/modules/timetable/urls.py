from django.urls import path
from .generation import ScheduleGenerator
from .views import (
    PeriodSlotDetailView,
    PeriodSlotListCreateView,
    ProxySubstitutionDetailView,
    ProxySubstitutionListCreateView,
    TimetableEntryDetailView,
    TimetableEntryListCreateView,
)

urlpatterns = [
    path("generate/", ScheduleGenerator.as_view(), name="schedule-generation"),
    path("entries/", TimetableEntryListCreateView.as_view(), name="timetable-entries"),
    path("entries/<uuid:pk>/", TimetableEntryDetailView.as_view(), name="timetable-entry-detail"),
    path("periods/", PeriodSlotListCreateView.as_view(), name="timetable-periods"),
    path("periods/<uuid:pk>/", PeriodSlotDetailView.as_view(), name="timetable-period-detail"),
    path("substitutions/", ProxySubstitutionListCreateView.as_view(), name="timetable-substitutions"),
    path("substitutions/<uuid:pk>/", ProxySubstitutionDetailView.as_view(), name="timetable-substitution-detail"),
]
