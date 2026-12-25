from django.urls import path
from .online import ExamAction, OnlineExams
from .question_bank import QuestionBankDetailView, QuestionBankListCreateView
from .seating_views import SeatingCycleOptionsView, SeatingPlanDetailView, SeatingPlanListView, SeatingRosterView
from .views import (
    ExaminationCycleListCreateView,
    ExaminationCycleLockView,
    StudentExamMarkListCreateView,
)

urlpatterns = [
    path("online/", OnlineExams.as_view()),
    path("online/<uuid:pk>/<str:action>/", ExamAction.as_view()),
    path("question-bank/", QuestionBankListCreateView.as_view(), name="exam-question-bank"),
    path("question-bank/<uuid:pk>/", QuestionBankDetailView.as_view(), name="exam-question-bank-detail"),
    path("cycles/", ExaminationCycleListCreateView.as_view(), name="exam-cycles"),
    path("cycles/<uuid:pk>/lock/", ExaminationCycleLockView.as_view(), name="exam-cycle-lock"),
    path("marks/", StudentExamMarkListCreateView.as_view(), name="exam-marks"),
    path("seating/", SeatingPlanListView.as_view(), name="exam-seating-list"),
    path("seating/cycles/", SeatingCycleOptionsView.as_view(), name="exam-seating-cycles"),
    path("seating/roster/", SeatingRosterView.as_view(), name="exam-seating-roster"),
    path("seating/<uuid:pk>/", SeatingPlanDetailView.as_view(), name="exam-seating-detail"),
]
