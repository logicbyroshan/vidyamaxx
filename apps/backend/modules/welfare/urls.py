from django.urls import path

from .views import LeaveRequests, PrincipalDecision

urlpatterns = [
    path("", LeaveRequests.as_view()),
    path("<uuid:pk>/decision/", PrincipalDecision.as_view()),
]
