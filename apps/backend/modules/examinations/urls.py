from django.urls import path
from .online import ExamAction, OnlineExams
from .views import (
    ExaminationCycleListCreateView,
    ExaminationCycleLockView,
    StudentExamMarkListCreateView,
)

urlpatterns = [
    path("online/", OnlineExams.as_view()),
    path("online/<uuid:pk>/<str:action>/", ExamAction.as_view()),
    path("cycles/", ExaminationCycleListCreateView.as_view(), name="exam-cycles"),
    path("cycles/<uuid:pk>/lock/", ExaminationCycleLockView.as_view(), name="exam-cycle-lock"),
    path("marks/", StudentExamMarkListCreateView.as_view(), name="exam-marks"),
]
