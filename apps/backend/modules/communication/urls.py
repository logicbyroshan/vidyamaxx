from django.urls import path
from .views import Conversation, Inbox
from .template_views import (
    MessageTemplateDetailView,
    MessageTemplateListCreateView,
    MessageTemplatePreviewView,
)

urlpatterns = [
    path("templates/", MessageTemplateListCreateView.as_view(), name="comm-templates"),
    path("templates/<uuid:pk>/", MessageTemplateDetailView.as_view(), name="comm-template-detail"),
    path("templates/<uuid:pk>/preview/", MessageTemplatePreviewView.as_view(), name="comm-template-preview"),
    path("", Inbox.as_view()),
    path("<uuid:pk>/", Conversation.as_view()),
]
