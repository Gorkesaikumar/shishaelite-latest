import uuid
from django.db import models
from common.utilities import generate_unique_slug


class CareerArticle(models.Model):
    class Category(models.TextChoices):
        INTERVIEW_PREP = "INTERVIEW_PREP", "Interview Preparation"
        DEMO_LESSON = "DEMO_LESSON", "Demo Lesson Guidance"
        CV_ADVICE = "CV_ADVICE", "CV & Resume Advice"
        CAREER_GROWTH = "CAREER_GROWTH", "Career Growth"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    category = models.CharField(max_length=32, choices=Category.choices, default=Category.INTERVIEW_PREP)
    summary = models.TextField()
    body = models.TextField()
    is_published = models.BooleanField(default=True)
    published_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-published_at"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = generate_unique_slug(CareerArticle, self.title)
        super().save(*args, **kwargs)


class ContactInquiry(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    email = models.EmailField()
    phone = models.CharField(max_length=25, blank=True)
    subject = models.CharField(max_length=200)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
