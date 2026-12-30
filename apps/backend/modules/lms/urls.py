from django.urls import path
from .discussions import DiscussionBoard, Review
from .parity_views import (
    DailyClassWorkDetailView,
    DailyClassWorkExportView,
    DailyClassWorkListCreateView,
    LessonPlanFieldDetailView,
    LessonPlanFieldListCreateView,
)
from .views import (
    LearningResourceDetailView,
    LearningResourceListCreateView,
    LessonPlanDetailView,
    LessonPlanListCreateView,
    OnlineClassSessionDetailView,
    OnlineClassSessionListCreateView,
    TeachingDiaryDetailView,
    TeachingDiaryListCreateView,
)

urlpatterns = [
    path("discussions/", DiscussionBoard.as_view()),
    path("discussions/<uuid:pk>/", Review.as_view()),
    path("lesson-plans/", LessonPlanListCreateView.as_view(), name="teaching-lesson-plans"),
    path("lesson-plans/<uuid:pk>/", LessonPlanDetailView.as_view(), name="teaching-lesson-plan-detail"),
    path("lesson-plan-fields/", LessonPlanFieldListCreateView.as_view(), name="teaching-lesson-plan-fields"),
    path("lesson-plan-fields/<uuid:pk>/", LessonPlanFieldDetailView.as_view(), name="teaching-lesson-plan-field-detail"),
    path("class-work/", DailyClassWorkListCreateView.as_view(), name="teaching-daily-classwork"),
    path("class-work/export/", DailyClassWorkExportView.as_view(), name="teaching-daily-classwork-export"),
    path("class-work/<uuid:pk>/", DailyClassWorkDetailView.as_view(), name="teaching-daily-classwork-detail"),
    path("diary/", TeachingDiaryListCreateView.as_view(), name="teaching-diary"),
    path("diary/<uuid:pk>/", TeachingDiaryDetailView.as_view(), name="teaching-diary-detail"),
    path("resources/", LearningResourceListCreateView.as_view(), name="lms-resources"),
    path("resources/<uuid:pk>/", LearningResourceDetailView.as_view(), name="lms-resource-detail"),
    path("online-classes/", OnlineClassSessionListCreateView.as_view(), name="lms-online-classes"),
    path("online-classes/<uuid:pk>/", OnlineClassSessionDetailView.as_view(), name="lms-online-class-detail"),
]
