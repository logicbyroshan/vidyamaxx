from django.urls import path
from .discussions import DiscussionBoard, Review
from .views import (
    LearningResourceDetailView,
    LearningResourceListCreateView,
    LessonPlanDetailView,
    LessonPlanListCreateView,
    OnlineClassSessionDetailView,
    OnlineClassSessionListCreateView,
    TeachingDiaryListCreateView,
)

urlpatterns = [
    path("discussions/", DiscussionBoard.as_view()),
    path("discussions/<uuid:pk>/", Review.as_view()),
    path("lesson-plans/", LessonPlanListCreateView.as_view(), name="teaching-lesson-plans"),
    path("lesson-plans/<uuid:pk>/", LessonPlanDetailView.as_view(), name="teaching-lesson-plan-detail"),
    path("diary/", TeachingDiaryListCreateView.as_view(), name="teaching-diary"),
    path("resources/", LearningResourceListCreateView.as_view(), name="lms-resources"),
    path("resources/<uuid:pk>/", LearningResourceDetailView.as_view(), name="lms-resource-detail"),
    path("online-classes/", OnlineClassSessionListCreateView.as_view(), name="lms-online-classes"),
    path("online-classes/<uuid:pk>/", OnlineClassSessionDetailView.as_view(), name="lms-online-class-detail"),
]
