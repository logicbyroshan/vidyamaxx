from django.urls import path
from .generation import ScheduleGenerator
from .views import (
    ProxySubstitutionListCreateView,
    TimetableEntryDetailView,
    TimetableEntryListCreateView,
)

urlpatterns = [
    path("generate/", ScheduleGenerator.as_view(), name="schedule-generation"),
    path("entries/", TimetableEntryListCreateView.as_view(), name="timetable-entries"),
    path("entries/<uuid:pk>/", TimetableEntryDetailView.as_view(), name="timetable-entry-detail"),
    path("substitutions/", ProxySubstitutionListCreateView.as_view(), name="timetable-substitutions"),
]
