from django.urls import path
from .views import Conversation, Inbox

urlpatterns = [
    path("", Inbox.as_view()),
    path("<uuid:pk>/", Conversation.as_view()),
]
