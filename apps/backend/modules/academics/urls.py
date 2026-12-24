from django.urls import path
from .curriculum_views import ClassTeacherNoteView, CurriculumView, SyllabusProgressView
from .views import (
    AcademicMilestoneListCreateView,
    AcademicSessionListCreateView,
    ClassSubjectUpsertView,
    GradeClassDetailView,
    GradeClassListCreateView,
)

urlpatterns = [
    path("curriculum/", CurriculumView.as_view(), name="academics-curriculum"),
    path("curriculum/subjects/<uuid:pk>/", SyllabusProgressView.as_view(), name="academics-syllabus-progress"),
    path("curriculum/class-notes/<uuid:pk>/", ClassTeacherNoteView.as_view(), name="academics-class-teacher-note"),
    path("sessions/", AcademicSessionListCreateView.as_view(), name="academics-sessions"),
    path("classes/", GradeClassListCreateView.as_view(), name="academics-classes"),
    path("classes/<uuid:pk>/", GradeClassDetailView.as_view(), name="academics-class-detail"),
    path("class-subjects/", ClassSubjectUpsertView.as_view(), name="academics-class-subjects"),
    path("milestones/", AcademicMilestoneListCreateView.as_view(), name="academics-milestones"),
]
