from django.urls import path

from .views import AffectedClassesView, AssignClassCoverView, LeaveRequests, PrincipalDecision

urlpatterns = [
    path("", LeaveRequests.as_view()),
    path("<uuid:pk>/decision/", PrincipalDecision.as_view()),
    path("<uuid:pk>/affected-classes/", AffectedClassesView.as_view()),
    path("<uuid:pk>/assign-cover/", AssignClassCoverView.as_view()),
]
