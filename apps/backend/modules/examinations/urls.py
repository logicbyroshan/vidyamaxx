from django.urls import path
from .online import ExamAction, OnlineExams
from .question_bank import QuestionBankDetailView, QuestionBankListCreateView
from .seating_views import (
    MyExamSeatsView,
    SeatingCycleOptionsView,
    SeatingPlanDetailView,
    SeatingPlanListView,
    SeatingPlanPublishView,
    SeatingPlanUnpublishView,
    SeatingRosterView,
)
from .persistence_views import (
    ExamDateSheetDeleteView,
    ExamDateSheetListCreateView,
    ExamGradingScaleView,
    GeneratedReportCardListCreateView,
    ReportCardTemplateView,
    StudentExamMarkBulkUpsertView,
)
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
    path("marks/bulk/", StudentExamMarkBulkUpsertView.as_view(), name="exam-marks-bulk"),
    path("grading-scale/", ExamGradingScaleView.as_view(), name="exam-grading-scale"),
    path("cycles/<uuid:pk>/date-sheet/", ExamDateSheetListCreateView.as_view(), name="exam-date-sheet"),
    path("date-sheet/<uuid:pk>/", ExamDateSheetDeleteView.as_view(), name="exam-date-sheet-delete"),
    path("report-card-template/", ReportCardTemplateView.as_view(), name="exam-report-card-template"),
    path("report-cards/", GeneratedReportCardListCreateView.as_view(), name="exam-report-cards"),
    path("seating/", SeatingPlanListView.as_view(), name="exam-seating-list"),
    path("seating/cycles/", SeatingCycleOptionsView.as_view(), name="exam-seating-cycles"),
    path("seating/roster/", SeatingRosterView.as_view(), name="exam-seating-roster"),
    path("seating/<uuid:pk>/", SeatingPlanDetailView.as_view(), name="exam-seating-detail"),
    path("seating/<uuid:pk>/publish/", SeatingPlanPublishView.as_view(), name="exam-seating-legacy-publish"),
    path("seating/<uuid:pk>/unpublish/", SeatingPlanUnpublishView.as_view(), name="exam-seating-legacy-unpublish"),
    path("seating-plans/my-seats/", MyExamSeatsView.as_view(), name="exam-seating-my-seats"),
    path("seating-plans/<uuid:pk>/publish/", SeatingPlanPublishView.as_view(), name="exam-seating-publish"),
    path("seating-plans/<uuid:pk>/unpublish/", SeatingPlanUnpublishView.as_view(), name="exam-seating-unpublish"),
]
