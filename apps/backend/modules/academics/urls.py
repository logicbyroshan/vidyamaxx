from django.urls import path
from .curriculum_views import ClassTeacherNoteView, CurriculumView, SyllabusProgressView
from .views import (
    AcademicMilestoneDetailView,
    AcademicMilestoneListCreateView,
    AcademicSessionListCreateView,
    ClassSubjectDetailView,
    ClassSubjectUpsertView,
    GradeClassDetailView,
    GradeClassListCreateView,
    SectionDetailView,
    SectionListCreateView,
)

urlpatterns = [
    path("curriculum/", CurriculumView.as_view(), name="academics-curriculum"),
    path("curriculum/subjects/<uuid:pk>/", SyllabusProgressView.as_view(), name="academics-syllabus-progress"),
    path("curriculum/class-notes/<uuid:pk>/", ClassTeacherNoteView.as_view(), name="academics-class-teacher-note"),
    path("sessions/", AcademicSessionListCreateView.as_view(), name="academics-sessions"),
    path("classes/", GradeClassListCreateView.as_view(), name="academics-classes"),
    path("classes/<uuid:pk>/", GradeClassDetailView.as_view(), name="academics-class-detail"),
    path("sections/", SectionListCreateView.as_view(), name="academics-sections"),
    path("sections/<uuid:pk>/", SectionDetailView.as_view(), name="academics-section-detail"),
    path("class-subjects/", ClassSubjectUpsertView.as_view(), name="academics-class-subjects"),
    path("class-subjects/<uuid:pk>/", ClassSubjectDetailView.as_view(), name="academics-class-subject-detail"),
    path("milestones/", AcademicMilestoneListCreateView.as_view(), name="academics-milestones"),
    path("milestones/<uuid:pk>/", AcademicMilestoneDetailView.as_view(), name="academics-milestone-detail"),
]
