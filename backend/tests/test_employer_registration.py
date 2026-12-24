from unittest.mock import patch

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.employers.models import EmployerOrganisation, EmployerUser


def _valid_payload(**overrides):
    data = {
        "institution_name": "Nextora Public School",
        "organisation_type": "K-12 School",
        "full_name": "Sai Kumar",
        "designation": "Principal / HR Manager",
        "email": "principal@nextoracreations.online",
        "mobile_number": "9876543210",
        "website": "nextoracreations.online",
        "registration_number": "AP25AA1311",
        "address": "6-16-268",
        "city": "Nizamabad",
        "state": "Telangana",
        "description": "K-12 institution",
        "password": "StrongPassword#2026",
        "consent_accepted": True,
    }
    data.update(overrides)
    return data


@pytest.mark.django_db
def test_employer_registration_success_and_db_records():
    client = APIClient()
    resp = client.post("/api/v1/employers/register/", _valid_payload(), format="json")

    assert resp.status_code == 201
    assert resp.data["portal"] == "employer"
    assert resp.data["message"] == "Institution registered and submitted for verification."
    assert "access" in resp.data
    assert resp.data["user"]["email"] == "principal@nextoracreations.online"
    assert resp.data["user"]["role"] == User.Role.EMPLOYER_OWNER
    assert resp.data["organisation"]["name"] == "Nextora Public School"
    assert resp.data["organisation"]["website"] == "https://nextoracreations.online"
    assert resp.data["organisation"]["verification_status"] == "PENDING"

    user = User.objects.get(email="principal@nextoracreations.online")
    assert user.password != "StrongPassword#2026"
    assert user.check_password("StrongPassword#2026")
    assert not user.is_superuser
    assert not user.is_staff

    org = EmployerOrganisation.objects.get(official_email="principal@nextoracreations.online")
    assert org.verification_status == EmployerOrganisation.VerificationStatus.PENDING

    membership = EmployerUser.objects.get(organisation=org, user=user)
    assert membership.member_role == EmployerUser.MemberRole.OWNER
    assert membership.is_active is True

    # Pending institution cannot publish jobs before admin verification
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
    blocked = client.post(
        "/api/v1/jobs/employer/",
        {
            "title": "TGT Mathematics",
            "track": "TEACHING",
            "category_name": "TGT",
            "city": "Nizamabad",
            "state": "Telangana",
            "description": "Teach mathematics.",
        },
        format="json",
    )
    assert blocked.status_code == 403


@pytest.mark.django_db
def test_employer_registration_validation_errors():
    client = APIClient()

    # Missing institution name
    r1 = client.post("/api/v1/employers/register/", _valid_payload(institution_name=""), format="json")
    assert r1.status_code == 400
    assert r1.data["error"] is True
    assert r1.data["message"] != "Request failed."
    assert "institution_name" in r1.data["errors"]

    # Invalid email
    r2 = client.post("/api/v1/employers/register/", _valid_payload(email="not-an-email"), format="json")
    assert r2.status_code == 400
    assert "email" in r2.data["errors"]

    # Invalid mobile number
    r3 = client.post("/api/v1/employers/register/", _valid_payload(mobile_number="123"), format="json")
    assert r3.status_code == 400
    assert "mobile_number" in r3.data["errors"]

    # Weak password
    r4 = client.post("/api/v1/employers/register/", _valid_payload(password="12345678"), format="json")
    assert r4.status_code == 400
    assert "password" in r4.data["errors"]

    # Missing authorization confirmation
    r5 = client.post("/api/v1/employers/register/", _valid_payload(consent_accepted=False), format="json")
    assert r5.status_code == 400
    assert "consent_accepted" in r5.data["errors"]

    # Invalid website URL
    r6 = client.post("/api/v1/employers/register/", _valid_payload(website="not a valid url"), format="json")
    assert r6.status_code == 400
    assert r6.data["message"] == "Please enter a valid website URL."
    assert "website" in r6.data["errors"]


@pytest.mark.django_db
def test_employer_registration_duplicates_and_rollback():
    client = APIClient()
    first = client.post("/api/v1/employers/register/", _valid_payload(), format="json")
    assert first.status_code == 201

    # Duplicate email
    dup_email = client.post(
        "/api/v1/employers/register/",
        _valid_payload(institution_name="Another School", registration_number="REG-999"),
        format="json",
    )
    assert dup_email.status_code == 400
    assert dup_email.data["message"] == "An account with this email already exists."

    # Duplicate institution (name + city)
    dup_org = client.post(
        "/api/v1/employers/register/",
        _valid_payload(email="other@nextoracreations.online", registration_number="REG-888"),
        format="json",
    )
    assert dup_org.status_code == 400
    assert "institution_name" in dup_org.data["errors"]

    # Transaction rollback on failure inside atomic block
    user_count_before = User.objects.count()
    org_count_before = EmployerOrganisation.objects.count()
    with patch(
        "apps.employers.views.EmployerOrganisation.objects.create",
        side_effect=RuntimeError("Simulated DB failure"),
    ):
        err_resp = client.post(
            "/api/v1/employers/register/",
            _valid_payload(
                email="rollback@school.edu.in",
                institution_name="Rollback School",
                registration_number="REG-ROLLBACK",
            ),
            format="json",
        )
    assert err_resp.status_code == 500
    assert "correlation_id" in err_resp.data
    assert User.objects.count() == user_count_before
    assert EmployerOrganisation.objects.count() == org_count_before
