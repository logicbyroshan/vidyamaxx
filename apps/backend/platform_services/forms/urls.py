from django.urls import path

from .views import Close, FormDetail, Forms, Respond, Results

urlpatterns = [
    path("", Forms.as_view()),
    path("<uuid:pk>/", FormDetail.as_view()),
    path("<uuid:pk>/respond/", Respond.as_view()),
    path("<uuid:pk>/close/", Close.as_view()),
    path("<uuid:pk>/results/", Results.as_view()),
]
