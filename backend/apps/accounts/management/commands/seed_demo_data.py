"""
Centralized, idempotent, production-safe Demo Data Seeder for ShikshaElite.

Usage:
  python manage.py seed_demo_data             # Seed / safely update demo records
  python manage.py seed_demo_data --verify    # Run integrity checks & print report
  python manage.py seed_demo_data --reset     # Delete ONLY demo-tagged records (non-production)

Safety Guarantees:
  - Uses explicit demo namespaces (@*.demo.shikshaelite.example, demo-* slugs, DEMO-* refs).
  - Never modifies, overwrites, or deletes real users, recruiters, candidates, jobs, invoices, or agreements.
  - Never prints passwords or secrets to stdout/logs.
  - Refuses destructive --reset when DEBUG=False unless --allow-production-reset is passed.
"""

from __future__ import annotations

import os
import random
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.accounts.models import User
from apps.agreements.models import (
    Agreement,
    AgreementAuditLog,
    AgreementClause,
    AgreementParty,
    AgreementSignature,
    AgreementTemplate,
    AgreementVersion,
)
from apps.agreements.pdf_generator import generate_agreement_pdf_bytes
from apps.applications.models import ApplicationStatusHistory, JobApplication
from apps.billing.calculations import calculate_invoice_totals, current_financial_year
from apps.billing.models import (
    BankAccount,
    BusinessProfile,
    InvoiceClient,
    InvoiceDocument,
    InvoiceLineItem,
    InvoicePayment,
    InvoiceTemplate,
)
from apps.billing.pdf_generator import generate_invoice_pdf_bytes
from apps.candidates.models import (
    CandidateEducation,
    CandidateExperience,
    CandidateProfile,
    CandidateSkill,
)
from apps.employers.models import EmployerOrganisation, EmployerUser
from apps.interviews.models import Interview
from apps.jobs.models import Job
from apps.jobs.services import get_or_create_platform_organisation
from apps.notifications.models import Notification

DEMO_EMAIL_DOMAIN = "demo.shikshaelite.example"
DEMO_ADMIN_EMAILS = [
    "superadmin.demo@shikshaelite.example",
    "admin.demo@shikshaelite.example",
    "support.demo@shikshaelite.example",
]
DEMO_PASSWORD = os.environ.get("SHIKSHAELITE_DEMO_PASSWORD", "Demo@Shiksha2026!")

DEMO_RECRUITERS = [
    ("nextora-institutions", "Nextora Institutions", "Educational Consultancy", "Hyderabad", "Telangana", "VERIFIED", True, "Rajeshwar Rao"),
    ("bright-future-intl", "Bright Future International School", "CBSE School", "Hyderabad", "Telangana", "VERIFIED", True, "Meenakshi Iyer"),
    ("sunrise-public-school", "Sunrise Public School", "State Board School", "Nizamabad", "Telangana", "VERIFIED", True, "Srinivas Reddy"),
    ("green-valley-academy", "Green Valley International Academy", "International School", "Bengaluru", "Karnataka", "VERIFIED", True, "Ananya Deshmukh"),
    ("little-scholars-academy", "Little Scholars Academy", "Primary School", "Warangal", "Telangana", "VERIFIED", True, "Padma Lakshmi"),
    ("oxford-educational-group", "Oxford Educational Group", "Educational Group", "Vijayawada", "Andhra Pradesh", "VERIFIED", True, "Venkatesh Naidu"),
    ("wisdom-tree-school", "Wisdom Tree School", "CBSE School", "Pune", "Maharashtra", "VERIFIED", True, "Prakash Joshi"),
    ("starlight-intl-school", "Starlight International School", "International School", "Chennai", "Tamil Nadu", "PENDING", True, "Karthik Subramanian"),
    ("future-minds-academy", "Future Minds Academy", "Educational Institution", "Visakhapatnam", "Andhra Pradesh", "NEEDS_INFO", True, "Divya Prasad"),
    ("elite-learning-institutions", "Elite Learning Institutions", "Educational Consultancy", "Bengaluru", "Karnataka", "SUSPENDED", False, "Arjun Nair"),
]

CANDIDATE_ROLES = [
    ("TGT Mathematics Teacher", "TEACHING", "TGT", "Mathematics", "B.Sc Mathematics, B.Ed", 35000),
    ("PGT Physics Teacher", "TEACHING", "PGT", "Physics", "M.Sc Physics, B.Ed", 52000),
    ("PGT Chemistry Teacher", "TEACHING", "PGT", "Chemistry", "M.Sc Chemistry, B.Ed", 50000),
    ("Primary Teacher", "TEACHING", "PRT", "All Subjects", "B.A, D.El.Ed", 26000),
    ("Nursery Teacher", "TEACHING", "Pre-Primary", "Early Childhood", "Montessori Diploma, NTT", 22000),
    ("English Teacher", "TEACHING", "TGT", "English", "M.A English, B.Ed", 36000),
    ("Hindi Teacher", "TEACHING", "TGT", "Hindi", "M.A Hindi, B.Ed", 32000),
    ("Telugu Teacher", "TEACHING", "TGT", "Telugu", "M.A Telugu, B.Ed", 31000),
    ("Social Studies Teacher", "TEACHING", "TGT", "Social Studies", "M.A History, B.Ed", 33000),
    ("Computer Science Teacher", "TEACHING", "PGT", "Computer Science", "MCA, B.Ed", 48000),
    ("Biology Teacher", "TEACHING", "PGT", "Biology", "M.Sc Botany, B.Ed", 49000),
    ("Physical Education Teacher", "TEACHING", "Specialist", "Physical Education", "M.P.Ed", 34000),
    ("Academic Coordinator", "LEADERSHIP", "Academic Coordinator", "Academics", "M.Ed, M.Sc", 65000),
    ("Vice Principal", "LEADERSHIP", "Vice Principal", "School Leadership", "M.Ed, M.A", 85000),
    ("Principal", "LEADERSHIP", "Principal", "School Leadership", "Ph.D Education, M.Ed", 125000),
    ("Special Educator", "TEACHING", "Special Educator", "Inclusive Education", "B.Ed Special Education", 38000),
    ("Montessori Teacher", "TEACHING", "Pre-Primary", "Montessori", "AMI Montessori Diploma", 28000),
    ("Art Teacher", "TEACHING", "Specialist", "Fine Arts", "BFA, B.Ed", 29000),
    ("Music Teacher", "TEACHING", "Specialist", "Music", "M.A Music", 28000),
    ("School Counsellor", "NON_TEACHING", "Counselling", "Student Wellness", "M.Sc Psychology", 42000),
    ("Lab Assistant", "NON_TEACHING", "Academic Support", "Science Lab", "B.Sc Chemistry", 22000),
    ("Librarian", "NON_TEACHING", "Library", "Library Science", "M.Lib.I.Sc", 30000),
    ("Office Administrator", "NON_TEACHING", "Administration", "School Admin", "MBA / BBA", 32000),
    ("Admission Counsellor", "NON_TEACHING", "Admissions", "Admissions", "MBA Marketing", 30000),
    ("Accountant", "NON_TEACHING", "Accounts & Finance", "Finance", "M.Com, Tally", 35000),
]

FIRST_NAMES = [
    "Aarav", "Priya", "Rohan", "Sneha", "Vikram", "Kavya", "Aditya", "Neha", "Siddharth", "Pooja",
    "Karthik", "Ananya", "Manish", "Divya", "Suresh", "Lakshmi", "Rahul", "Swathi", "Nikhil", "Deepika",
    "Arjun", "Bhavana", "Harish", "Meera", "Gaurav",
]
LAST_NAMES = [
    "Sharma", "Reddy", "Nair", "Iyer", "Patel", "Verma", "Rao", "Deshmukh", "Joshi", "Gupta",
    "Kulkarni", "Menon", "Pillai", "Choudhary", "Bansal", "Naidu", "Krishnan", "Bhat", "Saxena", "Tiwari",
]
INDIAN_CITIES = [
    ("Hyderabad", "Telangana"),
    ("Bengaluru", "Karnataka"),
    ("Nizamabad", "Telangana"),
    ("Vijayawada", "Andhra Pradesh"),
    ("Chennai", "Tamil Nadu"),
    ("Warangal", "Telangana"),
    ("Pune", "Maharashtra"),
    ("Visakhapatnam", "Andhra Pradesh"),
]

# 40 realistic jobs with exact status distribution:
# 18 ACTIVE (Published), 8 PENDING_REVIEW, 5 APPROVED, 4 REJECTED, 3 EXPIRED, 2 DRAFT
JOB_SPECS = [
    # 18 Published (ACTIVE)
    ("TGT Mathematics Teacher", "TEACHING", "TGT", "Mathematics", "Hyderabad", "Telangana", 35000, 48000, "ACTIVE", "RECRUITER"),
    ("PGT Physics Teacher", "TEACHING", "PGT", "Physics", "Bengaluru", "Karnataka", 50000, 68000, "ACTIVE", "ON_BEHALF_OF_RECRUITER"),
    ("Primary Teacher", "TEACHING", "PRT", "All Subjects", "Nizamabad", "Telangana", 22000, 30000, "ACTIVE", "RECRUITER"),
    ("PGT Chemistry Teacher", "TEACHING", "PGT", "Chemistry", "Vijayawada", "Andhra Pradesh", 45000, 60000, "ACTIVE", "RECRUITER"),
    ("English Language Teacher", "TEACHING", "TGT", "English", "Chennai", "Tamil Nadu", 32000, 44000, "ACTIVE", "ON_BEHALF_OF_RECRUITER"),
    ("Computer Science Teacher", "TEACHING", "PGT", "Computer Science", "Hyderabad", "Telangana", 42000, 58000, "ACTIVE", "ADMIN"),
    ("Nursery Teacher", "TEACHING", "Pre-Primary", "Early Childhood", "Warangal", "Telangana", 18000, 25000, "ACTIVE", "RECRUITER"),
    ("Academic Coordinator", "LEADERSHIP", "Academic Coordinator", "Academics", "Pune", "Maharashtra", 58000, 78000, "ACTIVE", "ON_BEHALF_OF_RECRUITER"),
    ("School Principal", "LEADERSHIP", "Principal", "School Leadership", "Bengaluru", "Karnataka", 110000, 150000, "ACTIVE", "ADMIN"),
    ("Vice Principal", "LEADERSHIP", "Vice Principal", "School Leadership", "Hyderabad", "Telangana", 75000, 98000, "ACTIVE", "RECRUITER"),
    ("Biology Teacher", "TEACHING", "PGT", "Biology", "Visakhapatnam", "Andhra Pradesh", 42000, 55000, "ACTIVE", "RECRUITER"),
    ("Social Studies Teacher", "TEACHING", "TGT", "Social Studies", "Nizamabad", "Telangana", 28000, 38000, "ACTIVE", "RECRUITER"),
    ("Hindi Teacher", "TEACHING", "TGT", "Hindi", "Hyderabad", "Telangana", 28000, 36000, "ACTIVE", "RECRUITER"),
    ("Telugu Teacher", "TEACHING", "TGT", "Telugu", "Warangal", "Telangana", 26000, 34000, "ACTIVE", "ON_BEHALF_OF_RECRUITER"),
    ("Physical Education Teacher", "TEACHING", "Specialist", "Physical Education", "Chennai", "Tamil Nadu", 30000, 40000, "ACTIVE", "RECRUITER"),
    ("Special Educator", "TEACHING", "Special Educator", "Inclusive Education", "Bengaluru", "Karnataka", 36000, 48000, "ACTIVE", "ADMIN"),
    ("Montessori Teacher", "TEACHING", "Pre-Primary", "Montessori", "Hyderabad", "Telangana", 24000, 32000, "ACTIVE", "RECRUITER"),
    ("PGT Mathematics Teacher", "TEACHING", "PGT", "Mathematics", "Chennai", "Tamil Nadu", 50000, 68000, "ACTIVE", "RECRUITER"),
    # 8 Pending Approval (PENDING_REVIEW)
    ("Art Teacher", "TEACHING", "Specialist", "Fine Arts", "Pune", "Maharashtra", 26000, 34000, "PENDING_REVIEW", "RECRUITER"),
    ("Music Teacher", "TEACHING", "Specialist", "Music", "Vijayawada", "Andhra Pradesh", 25000, 32000, "PENDING_REVIEW", "RECRUITER"),
    ("School Counsellor", "NON_TEACHING", "Counselling", "Student Wellness", "Hyderabad", "Telangana", 38000, 52000, "PENDING_REVIEW", "RECRUITER"),
    ("TGT Science Teacher", "TEACHING", "TGT", "Science", "Bengaluru", "Karnataka", 36000, 48000, "PENDING_REVIEW", "RECRUITER"),
    ("Primary English Teacher", "TEACHING", "PRT", "English", "Visakhapatnam", "Andhra Pradesh", 24000, 32000, "PENDING_REVIEW", "RECRUITER"),
    ("Admission Counsellor", "NON_TEACHING", "Admissions", "Admissions", "Hyderabad", "Telangana", 26000, 38000, "PENDING_REVIEW", "ON_BEHALF_OF_RECRUITER"),
    ("School Accountant", "NON_TEACHING", "Accounts & Finance", "Finance", "Warangal", "Telangana", 28000, 40000, "PENDING_REVIEW", "RECRUITER"),
    ("Lab Assistant", "NON_TEACHING", "Academic Support", "Science Lab", "Nizamabad", "Telangana", 18000, 24000, "PENDING_REVIEW", "RECRUITER"),
    # 5 Approved (Unpublished)
    ("Librarian", "NON_TEACHING", "Library", "Library Science", "Pune", "Maharashtra", 26000, 35000, "APPROVED", "RECRUITER"),
    ("Office Administrator", "NON_TEACHING", "Administration", "School Admin", "Hyderabad", "Telangana", 28000, 38000, "APPROVED", "ON_BEHALF_OF_RECRUITER"),
    ("Kindergarten Teacher", "TEACHING", "Pre-Primary", "Kindergarten", "Chennai", "Tamil Nadu", 22000, 30000, "APPROVED", "RECRUITER"),
    ("Academic Head", "LEADERSHIP", "Academic Director", "Academics", "Bengaluru", "Karnataka", 95000, 125000, "APPROVED", "ADMIN"),
    ("PGT Computer Science", "TEACHING", "PGT", "Computer Science", "Hyderabad", "Telangana", 52000, 68000, "APPROVED", "RECRUITER"),
    # 4 Rejected
    ("TGT Hindi Teacher", "TEACHING", "TGT", "Hindi", "Vijayawada", "Andhra Pradesh", 20000, 26000, "REJECTED", "RECRUITER"),
    ("Primary EVS Teacher", "TEACHING", "PRT", "EVS", "Visakhapatnam", "Andhra Pradesh", 18000, 24000, "REJECTED", "RECRUITER"),
    ("Curriculum Developer", "NON_TEACHING", "Curriculum", "Academics", "Hyderabad", "Telangana", 45000, 62000, "REJECTED", "RECRUITER"),
    ("School Operations Manager", "LEADERSHIP", "Operations Head", "Operations", "Bengaluru", "Karnataka", 65000, 88000, "REJECTED", "RECRUITER"),
    # 3 Expired
    ("Career Counsellor", "NON_TEACHING", "Counselling", "Guidance", "Pune", "Maharashtra", 35000, 48000, "EXPIRED", "RECRUITER"),
    ("Front Office Executive", "NON_TEACHING", "Administration", "Front Office", "Chennai", "Tamil Nadu", 20000, 28000, "EXPIRED", "RECRUITER"),
    ("PGT Biology Teacher", "TEACHING", "PGT", "Biology", "Hyderabad", "Telangana", 46000, 60000, "EXPIRED", "RECRUITER"),
    # 2 Draft
    ("TGT Social Studies", "TEACHING", "TGT", "Social Studies", "Warangal", "Telangana", 26000, 35000, "DRAFT", "RECRUITER"),
    ("School HR Executive", "NON_TEACHING", "HR", "Human Resources", "Bengaluru", "Karnataka", 32000, 44000, "DRAFT", "ADMIN"),
]


class Command(BaseCommand):
    help = "Seed, verify, or safely reset comprehensive synthetic demo data for ShikshaElite."

    def add_arguments(self, parser):
        parser.add_argument("--verify", action="store_true", help="Verify demo data integrity without modifying records.")
        parser.add_argument("--reset", action="store_true", help="Delete ONLY demo-tagged records.")
        parser.add_argument(
            "--allow-production-reset",
            action="store_true",
            help="Explicit override required to allow --reset when DEBUG=False.",
        )

    def handle(self, *args, **options):
        if options["verify"]:
            self._verify()
            return

        if options["reset"]:
            if not settings.DEBUG and not options["allow_production_reset"]:
                raise CommandError(
                    "Refusing to run destructive demo --reset when DEBUG=False. "
                    "Pass --allow-production-reset only in an authorized non-production environment."
                )
            self._reset()
            return

        rng = random.Random(20261219)
        today = timezone.localdate()

        # Ensure templates exist first
        call_command("seed_agreement_templates", verbosity=0)

        with transaction.atomic():
            admins = self._seed_admins()
            super_admin = admins[0]
            recruiters = self._seed_recruiters()
            candidates = self._seed_candidates(rng, today)
            jobs = self._seed_jobs(recruiters, super_admin, today)
            apps, interviews = self._seed_applications_and_interviews(jobs, candidates, super_admin, rng, today)
            bp, clients, invoices = self._seed_invoices(super_admin, today)
            mous, slas = self._seed_agreements(bp, clients, super_admin, today)
            notifs = self._seed_notifications(admins, recruiters, candidates, today)

        self.stdout.write(self.style.SUCCESS("\nDEMO DATA SEED REPORT"))
        self.stdout.write(f"  Demo Admins:        {len(admins)}")
        self.stdout.write(f"  Recruiters / Orgs:  {len(recruiters)}")
        self.stdout.write(f"  Candidates:         {len(candidates)}")
        self.stdout.write(f"  Jobs:               {len(jobs)}")
        self.stdout.write(f"  Applications:       {len(apps)}")
        self.stdout.write(f"  Interviews:         {interviews}")
        self.stdout.write(f"  Invoice Clients:    {len(clients)}")
        self.stdout.write(f"  Invoices:           {len(invoices)}")
        self.stdout.write(f"  MOUs:               {len(mous)}")
        self.stdout.write(f"  SLAs:               {len(slas)}")
        self.stdout.write(f"  Notifications:      {notifs}")
        self.stdout.write(self.style.SUCCESS("\nRunning post-seed integrity verification..."))
        self._verify()

    # ------------------------------------------------------------------
    # Seed Helpers
    # ------------------------------------------------------------------

    def _seed_admins(self) -> list[User]:
        specs = [
            ("superadmin.demo@shikshaelite.example", "Demo Super Admin", User.Role.SUPER_ADMIN, True),
            ("admin.demo@shikshaelite.example", "Demo Operations Admin", User.Role.ADMIN, True),
            ("support.demo@shikshaelite.example", "Demo Support Moderator", User.Role.MODERATOR, True),
        ]
        users = []
        for email, name, role, is_staff in specs:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    "full_name": name,
                    "role": role,
                    "is_staff": is_staff,
                    "is_superuser": role == User.Role.SUPER_ADMIN,
                    "is_email_verified": True,
                    "is_mobile_verified": True,
                    "consent_accepted": True,
                    "consent_accepted_at": timezone.now(),
                    "mobile_number": "9000000100",
                },
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save(update_fields=["password"])
            users.append(user)
        return users

    def _seed_recruiters(self) -> list[tuple[EmployerOrganisation, User]]:
        pairs = []
        for idx, (slug_part, name, org_type, city, state, ver_status, is_active, contact_name) in enumerate(DEMO_RECRUITERS, start=1):
            slug = f"demo-{slug_part}"
            email = f"recruiter.{slug_part}@{DEMO_EMAIL_DOMAIN}"
            org, _ = EmployerOrganisation.objects.get_or_create(
                slug=slug,
                defaults={
                    "name": name,
                    "organisation_type": org_type,
                    "website": f"https://{slug_part}.example.edu",
                    "official_email": email,
                    "contact_person": contact_name,
                    "contact_mobile": f"91000001{idx:02d}",
                    "address": f"Plot {idx * 10}, Education Enclave, {city}",
                    "city": city,
                    "state": state,
                    "pin_code": f"5000{idx:02d}",
                    "description": f"{name} is a synthetic demo {org_type.lower()} in {city}, {state}.",
                    "verification_status": ver_status,
                    "verified_at": timezone.now() - timedelta(days=90 - idx * 5) if ver_status == "VERIFIED" else None,
                    "is_platform": False,
                },
            )
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    "full_name": contact_name,
                    "role": User.Role.EMPLOYER_OWNER,
                    "is_active": is_active,
                    "is_email_verified": ver_status == "VERIFIED",
                    "consent_accepted": True,
                    "consent_accepted_at": timezone.now(),
                    "mobile_number": f"91000001{idx:02d}",
                },
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save(update_fields=["password"])
            EmployerUser.objects.get_or_create(
                organisation=org,
                user=user,
                defaults={"member_role": EmployerUser.MemberRole.OWNER, "designation": "HR / Director", "is_active": is_active},
            )
            pairs.append((org, user))
        return pairs

    def _seed_candidates(self, rng: random.Random, today: date) -> list[CandidateProfile]:
        profiles = []
        exp_buckets = [0, 1, 2, 3, 4, 5, 7, 9, 11, 13]
        for i in range(1, 51):
            role_title, track, _cat, subject, qual, base_sal = CANDIDATE_ROLES[(i - 1) % len(CANDIDATE_ROLES)]
            fname = FIRST_NAMES[(i - 1) % len(FIRST_NAMES)]
            lname = LAST_NAMES[((i - 1) * 3) % len(LAST_NAMES)]
            full_name = f"{fname} {lname}"
            email = f"candidate.{i:02d}@{DEMO_EMAIL_DOMAIN}"
            city, state = INDIAN_CITIES[(i - 1) % len(INDIAN_CITIES)]
            exp_yrs = Decimal(str(exp_buckets[(i - 1) % len(exp_buckets)]))
            if "Principal" in role_title and exp_yrs < 8:
                exp_yrs = Decimal("10.0")
            elif "Coordinator" in role_title and exp_yrs < 4:
                exp_yrs = Decimal("5.0")

            user, u_created = User.objects.get_or_create(
                email=email,
                defaults={
                    "full_name": full_name,
                    "role": User.Role.CANDIDATE,
                    "mobile_number": f"9200000{i:03d}",
                    "is_email_verified": True,
                    "is_mobile_verified": i % 3 != 0,
                    "consent_accepted": True,
                    "consent_accepted_at": timezone.now() - timedelta(days=rng.randint(15, 220)),
                },
            )
            if u_created:
                user.set_password(DEMO_PASSWORD)
                user.save(update_fields=["password"])

            profile, p_created = CandidateProfile.objects.get_or_create(
                user=user,
                defaults={
                    "primary_category": track,
                    "current_designation": role_title,
                    "total_experience_years": exp_yrs,
                    "current_employer": f"Demo School {((i - 1) % 8) + 1}",
                    "preferred_role": role_title,
                    "bio": f"Dedicated {role_title} with {exp_yrs} years of experience in {subject}.",
                    "city": city,
                    "state": state,
                    "teaching_subjects": [subject] if track == "TEACHING" else [],
                    "grade_levels": ["Grade 6-10"] if "TGT" in role_title else ["Grade 11-12"] if "PGT" in role_title else [],
                    "curriculum_boards": ["CBSE", "ICSE"] if i % 2 == 0 else ["CBSE", "State Board"],
                    "languages_known": ["English", "Hindi"],
                    "job_skills": [subject, "Communication", "Classroom Management" if track == "TEACHING" else "Administration"],
                    "preferred_locations": [city, INDIAN_CITIES[i % len(INDIAN_CITIES)][0]],
                    "expected_salary_amount": int(base_sal + float(exp_yrs) * 2000),
                    "expected_salary_period": CandidateProfile.SalaryPeriod.MONTHLY,
                    "notice_period_days": [0, 15, 30, 60][i % 4],
                    "completeness_score": rng.randint(68, 96),
                },
            )
            if p_created:
                CandidateEducation.objects.create(
                    candidate=profile,
                    qualification=qual,
                    institution=f"{city} Demo University",
                    completion_year=max(2005, today.year - int(exp_yrs) - 2),
                    subject_specialisation=subject,
                    is_teacher_training="B.Ed" in qual or "M.Ed" in qual or "D.El.Ed" in qual,
                )
                if exp_yrs > 0:
                    CandidateExperience.objects.create(
                        candidate=profile,
                        employer_name=f"Demo Academy {city}",
                        role_title=role_title,
                        start_date=today - timedelta(days=int(exp_yrs) * 365),
                        is_current=True,
                        responsibilities=f"Handled {subject} instruction, student mentoring, and academic planning.",
                    )
                CandidateSkill.objects.get_or_create(
                    candidate=profile,
                    skill=subject,
                    defaults={"proficiency": "ADVANCED" if exp_yrs >= 4 else "INTERMEDIATE", "years_of_experience": max(1, int(exp_yrs))},
                )
            profiles.append(profile)
        return profiles

    def _seed_jobs(self, recruiters, super_admin: User, today: date) -> list[Job]:
        verified_orgs = [org for org, _ in recruiters if org.verification_status == "VERIFIED"]
        platform_org = get_or_create_platform_organisation()
        jobs = []

        for idx, (title, track, cat, subj, city, state, smin, smax, jstatus, mode) in enumerate(JOB_SPECS, start=1):
            slug = f"demo-job-{idx:02d}-{title.lower().replace(' ', '-')[:40]}"
            if mode == "ADMIN":
                org = platform_org
                poster = super_admin
            else:
                org = verified_orgs[(idx - 1) % len(verified_orgs)]
                poster = super_admin if mode == "ON_BEHALF_OF_RECRUITER" else EmployerUser.objects.filter(organisation=org).first().user

            created_dt = timezone.now() - timedelta(days=max(5, 180 - idx * 3))
            pub_dt = created_dt + timedelta(days=2) if jstatus in ("ACTIVE", "EXPIRED") else None
            app_dt = created_dt + timedelta(days=1) if jstatus in ("ACTIVE", "APPROVED", "EXPIRED") else None
            closing = (
                today - timedelta(days=10 + idx % 15)
                if jstatus == "EXPIRED"
                else today + timedelta(days=25 + idx % 45)
            )
            notes = "Salary band incomplete; please revise and resubmit." if jstatus == "REJECTED" else ""

            job, _ = Job.objects.get_or_create(
                slug=slug,
                defaults={
                    "organisation": org,
                    "posted_by": poster,
                    "title": title,
                    "track": track,
                    "category_name": cat,
                    "subject_or_department": subj,
                    "institution_type": org.organisation_type,
                    "board_curriculum": "CBSE" if idx % 2 == 0 else "ICSE",
                    "city": city,
                    "state": state,
                    "country": "India",
                    "work_mode": Job.WorkMode.ON_SITE,
                    "min_experience_years": 2 if "TGT" in title else 4 if "PGT" in title else 8 if "Principal" in title else 1,
                    "max_experience_years": 6 if "TGT" in title else 10 if "PGT" in title else 15 if "Principal" in title else 5,
                    "qualification_required": "M.Ed / B.Ed with relevant degree" if track != "NON_TEACHING" else "Graduate / Post-Graduate",
                    "salary_min": smin,
                    "salary_max": smax,
                    "salary_period": Job.SalaryPeriod.MONTHLY,
                    "employment_type": Job.EmploymentType.FULL_TIME,
                    "number_of_openings": (idx % 3) + 1,
                    "description": (
                        f"Demo vacancy #{idx}: {org.name} is seeking a qualified {title} in {city}, {state}. "
                        f"Responsible for {subj} excellence, student outcomes, and collaborative institutional growth."
                    ),
                    "responsibilities": [
                        f"Deliver structured {subj} programs aligned with curriculum goals.",
                        "Maintain student progress records and parent communication.",
                        "Participate in faculty development and institutional initiatives.",
                    ],
                    "required_skills": [subj, "Communication", "Curriculum Planning"],
                    "benefits": ["PF & Gratuity", "Annual Increment", "Professional Development"],
                    "closing_date": closing,
                    "status": jstatus,
                    "publishing_mode": mode,
                    "created_by_role": poster.role,
                    "moderation_notes": notes,
                    "moderated_by": super_admin if jstatus in ("ACTIVE", "APPROVED", "REJECTED", "EXPIRED") else None,
                    "moderated_at": app_dt if jstatus in ("ACTIVE", "APPROVED", "REJECTED", "EXPIRED") else None,
                    "approved_by": super_admin if jstatus in ("ACTIVE", "APPROVED", "EXPIRED") else None,
                    "approved_at": app_dt,
                    "published_by": super_admin if jstatus in ("ACTIVE", "EXPIRED") else None,
                    "published_at": pub_dt,
                    "confirm_accurate_no_fee": jstatus != "DRAFT",
                    "is_featured": idx <= 4,
                },
            )
            jobs.append(job)
        return jobs

    def _seed_applications_and_interviews(self, jobs, candidates, super_admin, rng: random.Random, today: date):
        published_jobs = [j for j in jobs if j.status == Job.Status.ACTIVE]
        statuses = [
            JobApplication.Status.SUBMITTED,
            JobApplication.Status.VIEWED,
            JobApplication.Status.SHORTLISTED,
            JobApplication.Status.INTERVIEW,
            JobApplication.Status.OFFERED,
            JobApplication.Status.HIRED,
            JobApplication.Status.REJECTED,
            JobApplication.Status.WITHDRAWN,
        ]
        created_apps = []
        interviews_count = 0
        target = 108
        pair_idx = 0
        for job in published_jobs:
            for k in range(6):
                if len(created_apps) >= target:
                    break
                cand = candidates[(pair_idx + k) % len(candidates)]
                pair_idx += 3
                app_status = statuses[(len(created_apps)) % len(statuses)]
                app, created = JobApplication.objects.get_or_create(
                    job=job,
                    candidate=cand,
                    defaults={
                        "cover_note": f"Interested in the {job.title} role at {job.organisation.name}. (Demo Application)",
                        "status": app_status,
                        "employer_notes": "Strong subject knowledge." if app_status in ("SHORTLISTED", "INTERVIEW", "OFFERED", "HIRED") else "",
                        "viewed_at": timezone.now() - timedelta(days=rng.randint(1, 20)) if app_status != "SUBMITTED" else None,
                    },
                )
                if created:
                    ApplicationStatusHistory.objects.create(
                        application=app,
                        from_status="",
                        to_status=app_status,
                        changed_by=super_admin,
                        notes="Seeded demo application history.",
                    )
                if app_status in ("INTERVIEW", "OFFERED", "HIRED") and not app.interviews.exists():
                    is_upcoming = app_status == "INTERVIEW"
                    sched_date = today + timedelta(days=rng.randint(2, 14)) if is_upcoming else today - timedelta(days=rng.randint(3, 20))
                    Interview.objects.create(
                        application=app,
                        scheduled_by=super_admin,
                        scheduled_at=timezone.make_aware(datetime.combine(sched_date, time(11, 0))),
                        mode=Interview.Mode.VIDEO if is_upcoming else Interview.Mode.DEMO_LESSON,
                        location_or_link="https://meet.example.com/demo-interview" if is_upcoming else f"{job.city} Campus",
                        instructions="Demo synthetic interview record.",
                        status=Interview.Status.SCHEDULED if is_upcoming else Interview.Status.COMPLETED,
                    )
                    interviews_count += 1
                created_apps.append(app)
        return created_apps, interviews_count

    def _seed_invoices(self, super_admin: User, today: date):
        bp, _ = BusinessProfile.objects.get_or_create(
            brand_name="ShikshaElite",
            defaults={
                "owner": super_admin,
                "legal_name": "SHIKSHAELITE DEMO ENTITY",
                "address_line": "Govind Nivas Vali Layout, Bidar Main Road, Mahagaon",
                "district": "Kalaburagi",
                "state": "Karnataka",
                "state_code": "29",
                "pin_code": "585316",
                "country": "India",
                "email": "billing.demo@shikshaelite.example",
                "phone": "9000000001",
                "signatory_name": "Mr. Chiranjivi",
                "signatory_designation": "Authorized Signatory",
                "tagline": "Complete Educational Solutions | Empowering Education | Elevating Futures",
                "default_invoice_prefix": "SE",
                "is_default": True,
            },
        )
        bank, _ = BankAccount.objects.get_or_create(
            account_number="0000DEMO123456",
            defaults={
                "business_profile": bp,
                "label": "Demo Synthetic Bank Account",
                "account_holder_name": "SHIKSHAELITE DEMO",
                "bank_name": "Demo National Bank (Synthetic)",
                "branch": "Bengaluru Main",
                "ifsc_code": "DEMO0001234",
                "account_type": BankAccount.AccountType.CURRENT,
                "is_default": True,
            },
        )

        # Ensure 2 Invoice Templates exist
        InvoiceTemplate.objects.get_or_create(
            name="Standard Recruitment Invoice",
            defaults={
                "description": "Default exempt teacher recruitment consultancy invoice template.",
                "invoice_type": "CONSULTANCY",
                "tax_treatment": "EXEMPT",
                "default_prefix": "SE",
                "is_default": True,
            },
        )
        InvoiceTemplate.objects.get_or_create(
            name="Consultancy Invoice (GST 18%)",
            defaults={
                "description": "GST-exclusive institutional consultancy invoice template.",
                "invoice_type": "TAX_INVOICE",
                "tax_treatment": "EXCLUSIVE",
                "default_tax_rate": Decimal("18.00"),
                "default_prefix": "SE",
                "is_default": False,
            },
        )

        # Create 8 demo InvoiceClient records
        clients = []
        for idx, (slug_part, name, org_type, city, state, ver_status, _act, contact) in enumerate(DEMO_RECRUITERS[:8], start=1):
            c_email = f"accounts.{slug_part}@{DEMO_EMAIL_DOMAIN}"
            cl, _ = InvoiceClient.objects.get_or_create(
                email=c_email,
                defaults={
                    "organisation_name": name,
                    "legal_name": name,
                    "contact_person": contact,
                    "phone": f"93000001{idx:02d}",
                    "billing_address": f"Campus Road {idx}, {city}",
                    "city": city,
                    "state": state,
                    "country": "India",
                    "affiliation_number": f"CBSE-DEMO-{idx:03d}" if "CBSE" in org_type or "International" in org_type else "",
                    "organization_type": org_type,
                    "created_by": super_admin,
                },
            )
            clients.append(cl)

        # 15 demo invoices: 4 DRAFT, 3 GENERATED, 2 SENT, 2 PARTIALLY_PAID, 3 PAID, 1 OVERDUE
        inv_statuses = [
            "DRAFT", "DRAFT", "DRAFT", "DRAFT",
            "GENERATED", "GENERATED", "GENERATED",
            "SENT", "SENT",
            "PARTIALLY_PAID", "PARTIALLY_PAID",
            "PAID", "PAID", "PAID",
            "OVERDUE",
        ]
        service_labels = [
            ("Teacher Recruitment Service", "Placement of TGT Mathematics Faculty", "35000.00"),
            ("PGT Mathematics Recruitment", "Senior secondary Mathematics placement", "52000.00"),
            ("Academic Coordinator Recruitment", "Leadership hiring consultancy fee", "65000.00"),
            ("School Consultancy Charges", "Annual manpower advisory retainer", "40000.00"),
            ("Candidate Placement Fee", "Placement of PGT Physics Teacher", "48000.00"),
        ]
        fy = current_financial_year(today)
        invoices = []
        for i, st in enumerate(inv_statuses, start=1):
            inv_num = f"SE-DEMO/{fy}/{i:03d}"
            client = clients[(i - 1) % len(clients)]
            svc_cat, svc_desc, price = service_labels[(i - 1) % len(service_labels)]
            inv_date = today - timedelta(days=45 if st == "OVERDUE" else (180 - i * 9))
            due_date = today - timedelta(days=15) if st == "OVERDUE" else inv_date + timedelta(days=15)
            tax_mode = "EXCLUSIVE" if i % 4 == 0 else "EXEMPT"
            tax_rate = "18" if tax_mode == "EXCLUSIVE" else "0"

            raw_items = [{"quantity": "1", "unit_price": price, "tax_rate": tax_rate}]
            calc = calculate_invoice_totals(
                raw_items=raw_items,
                tax_treatment=tax_mode,
                supply_type="INTRA_STATE",
                apply_round_off=True,
            )

            paid_amt = Decimal("0.00")
            if st == "PAID":
                paid_amt = calc.grand_total
            elif st == "PARTIALLY_PAID":
                paid_amt = (calc.grand_total / Decimal("2")).quantize(Decimal("0.01"))

            inv, created = InvoiceDocument.objects.get_or_create(
                invoice_number=inv_num,
                defaults={
                    "invoice_date": inv_date,
                    "due_date": due_date,
                    "financial_year": fy,
                    "invoice_type": InvoiceDocument.InvoiceType.TAX_INVOICE if tax_mode == "EXCLUSIVE" else InvoiceDocument.InvoiceType.CONSULTANCY,
                    "place_of_supply": client.state,
                    "business_profile": bp,
                    "client": client,
                    "bank_account": bank,
                    "created_by": super_admin,
                    "supplier_snapshot": bp.to_snapshot(),
                    "client_snapshot": client.to_snapshot(),
                    "bank_snapshot": bank.to_snapshot(),
                    "tax_treatment": tax_mode,
                    "subtotal": calc.subtotal,
                    "taxable_value": calc.taxable_value,
                    "cgst_amount": calc.cgst_amount,
                    "sgst_amount": calc.sgst_amount,
                    "total_tax": calc.total_tax,
                    "round_off": calc.round_off,
                    "grand_total": calc.grand_total,
                    "amount_paid": paid_amt,
                    "balance_due": calc.grand_total - paid_amt,
                    "amount_in_words": calc.amount_in_words,
                    "notes": "[DEMO] Synthetic invoice record for demonstration only.",
                    "status": st,
                    "is_locked": st != "DRAFT",
                    "generated_at": timezone.now() if st != "DRAFT" else None,
                },
            )
            if created:
                comp = calc.items[0]
                InvoiceLineItem.objects.create(
                    invoice=inv,
                    sort_order=1,
                    service_category=svc_cat,
                    description=svc_desc,
                    sac_hsn_code="998512",
                    quantity=comp.quantity,
                    unit_price=comp.unit_price,
                    tax_rate=comp.tax_rate,
                    base_value=comp.base_value,
                    tax_amount=comp.tax_amount,
                    total_amount=comp.total_amount,
                )
                if paid_amt > 0:
                    InvoicePayment.objects.create(
                        invoice=inv,
                        amount=paid_amt,
                        payment_date=inv_date + timedelta(days=7),
                        payment_method=["BANK_TRANSFER", "UPI"][i % 2],
                        reference_number=f"DEMO-UTR-{i:04d}",
                        notes="Synthetic demo payment record.",
                        recorded_by=super_admin,
                    )
                if st != "DRAFT" and not inv.pdf_file:
                    pdf_bytes = generate_invoice_pdf_bytes(inv)
                    inv.pdf_file.save(f"{inv_num.replace('/', '_')}.pdf", ContentFile(pdf_bytes), save=True)
            invoices.append(inv)
        return bp, clients, invoices

    def _seed_agreements(self, bp: BusinessProfile, clients: list[InvoiceClient], super_admin: User, today: date):
        sla_tpl = AgreementTemplate.objects.filter(code="shikshaelite-educational-sla").first()
        mou_tpl = AgreementTemplate.objects.filter(code="shikshaelite-recruitment-mou").first()
        fy = current_financial_year(today)
        statuses = ["DRAFT", "GENERATED", "SENT", "AWAITING_SIGNATURE", "SIGNED", "SIGNED", "EXPIRED", "GENERATED"]

        mous, slas = [], []
        for idx, client in enumerate(clients[:8], start=1):
            for kind, tpl, prefix, title, target_list in (
                ("MOU", mou_tpl, "SE-DEMO/MOU", "MEMORANDUM OF UNDERSTANDING", mous),
                ("SLA", sla_tpl, "SE-DEMO/SLA", "SERVICE LEVEL AGREEMENT", slas),
            ):
                agr_num = f"{prefix}/{fy}/{idx:03d}"
                st = statuses[(idx - 1) % len(statuses)]
                doc_date = today - timedelta(days=200 - idx * 18) if st != "EXPIRED" else today - timedelta(days=400)
                exp_date = today - timedelta(days=20) if st == "EXPIRED" else doc_date + timedelta(days=365)

                agr, created = Agreement.objects.get_or_create(
                    agreement_number=agr_num,
                    defaults={
                        "title": title,
                        "agreement_type": kind,
                        "document_date": doc_date,
                        "effective_date": doc_date,
                        "expiry_date": exp_date,
                        "duration_label": "12 Months",
                        "reference_number": f"DEMO-{kind}-{idx:03d}",
                        "version_number": "1.0",
                        "governing_state": "Karnataka",
                        "governing_country": "India",
                        "language": "English",
                        "financial_year": fy,
                        "intro_statement": "This {{agreement_title}} is executed on this {{agreement_date}}, by and between:",
                        "business_profile": bp,
                        "client": client,
                        "template": tpl,
                        "created_by": super_admin,
                        "party_a_snapshot": bp.to_snapshot(),
                        "party_b_snapshot": client.to_snapshot(),
                        "commercial_terms": tpl.default_commercial_terms if tpl else {},
                        "signature_placement": "INLINE",
                        "legal_disclaimer_acknowledged": st != "DRAFT",
                        "status": st,
                        "is_locked": st != "DRAFT",
                        "generated_at": timezone.now() if st != "DRAFT" else None,
                        "sent_at": timezone.now() if st in ("SENT", "AWAITING_SIGNATURE", "SIGNED") else None,
                        "signed_at": timezone.now() if st == "SIGNED" else None,
                    },
                )
                if created:
                    AgreementParty.objects.create(
                        agreement=agr,
                        party_role="PARTY_A",
                        display_name=bp.brand_name,
                        legal_name=bp.legal_name,
                        address=bp.address_line,
                        district=bp.district,
                        state=bp.state,
                        pin_code=bp.pin_code,
                        country=bp.country,
                        email=bp.email,
                        phone=bp.phone,
                        representative_name=bp.signatory_name,
                        representative_designation=bp.signatory_designation,
                    )
                    AgreementParty.objects.create(
                        agreement=agr,
                        party_role="PARTY_B",
                        display_name=client.organisation_name,
                        legal_name=client.legal_name,
                        organization_type=client.organization_type,
                        affiliation_number=client.affiliation_number,
                        address=client.billing_address,
                        city=client.city,
                        state=client.state,
                        country=client.country,
                        email=client.email,
                        phone=client.phone,
                        representative_name=client.contact_person,
                        representative_designation="President / Authorized Signatory",
                    )
                    for c_data in (tpl.default_clauses if tpl else []):
                        AgreementClause.objects.create(
                            agreement=agr,
                            clause_number=str(c_data.get("clause_number", "1")),
                            title=c_data.get("title", ""),
                            content=c_data.get("content", ""),
                            is_mandatory=bool(c_data.get("is_mandatory", True)),
                            display_order=int(c_data.get("display_order", 1)),
                        )
                    AgreementSignature.objects.create(
                        agreement=agr,
                        party_role="PARTY_A",
                        signatory_name=bp.signatory_name,
                        designation=bp.signatory_designation,
                        is_signed=(st == "SIGNED"),
                        signed_at=timezone.now() if st == "SIGNED" else None,
                    )
                    AgreementSignature.objects.create(
                        agreement=agr,
                        party_role="PARTY_B",
                        signatory_name=client.contact_person,
                        designation="President / Authorized Signatory",
                        is_signed=(st == "SIGNED"),
                        signed_at=timezone.now() if st == "SIGNED" else None,
                    )
                    AgreementAuditLog.objects.create(
                        agreement=agr,
                        actor=super_admin,
                        actor_email=super_admin.email,
                        action="DEMO_SEEDED",
                        metadata={"demo_only": True, "simulated_status": st},
                    )
                    if st != "DRAFT":
                        pdf_bytes = generate_agreement_pdf_bytes(agr)
                        fname = f"{agr_num.replace('/', '_')}_v1.0.pdf"
                        agr.pdf_file.save(fname, ContentFile(pdf_bytes), save=True)
                        ver = AgreementVersion.objects.create(
                            agreement=agr,
                            version_number="1.0",
                            change_summary="[DEMO] Initial simulated agreement PDF.",
                            created_by=super_admin,
                        )
                        ver.pdf_file.save(fname, ContentFile(pdf_bytes), save=True)
                target_list.append(agr)
        return mous, slas

    def _seed_notifications(self, admins, recruiters, candidates, today: date) -> int:
        super_admin = admins[0]
        events = [
            ("New job submitted for approval", "A demo recruiter submitted a new vacancy for review.", "/admin/jobs/pending"),
            ("Job approved", "TGT Mathematics Teacher passed moderation and is ready to publish.", "/admin/jobs"),
            ("Job published", "PGT Physics Teacher is now live on ShikshaElite.", "/admin/jobs"),
            ("New candidate application", "A candidate applied to one of your published vacancies.", "/admin/applications"),
            ("Candidate shortlisted", "A demo candidate has been shortlisted for interview.", "/admin/applications"),
            ("Interview scheduled", "A video interview has been scheduled for next week.", "/admin/applications"),
            ("Invoice generated", "Demo invoice generated successfully.", "/admin/invoices"),
            ("Invoice payment received", "Partial or full synthetic payment recorded.", "/admin/invoices"),
            ("Invoice overdue", "A demo invoice has passed its due date.", "/admin/invoices"),
            ("New agreement created", "Demo SLA agreement created from default template.", "/admin/agreements"),
            ("Agreement sent for signature", "Demo MOU has been sent to client.", "/admin/agreements"),
            ("Recruiter verification pending", "Starlight International School awaits review.", "/admin/employers"),
        ]
        count = 0
        # 24 admin notifications + 6 recruiter + 6 candidate = 36 total
        for i in range(24):
            title, msg, link = events[i % len(events)]
            _, created = Notification.objects.get_or_create(
                recipient=super_admin,
                title=f"[DEMO #{i + 1}] {title}",
                defaults={"message": msg, "link": link, "is_read": i < 8},
            )
            if created:
                count += 1
        for i in range(6):
            _, rec_user = recruiters[i]
            _, created = Notification.objects.get_or_create(
                recipient=rec_user,
                title=f"[DEMO] Application update #{i + 1}",
                defaults={"message": "A new candidate applied to your published job.", "link": "/employer/applicants"},
            )
            if created:
                count += 1
        for i in range(6):
            cand_user = candidates[i].user
            _, created = Notification.objects.get_or_create(
                recipient=cand_user,
                title=f"[DEMO] Application status #{i + 1}",
                defaults={"message": "Your application status has been updated.", "link": "/candidate/applications"},
            )
            if created:
                count += 1
        return Notification.objects.filter(recipient__email__icontains="demo").count()

    # ------------------------------------------------------------------
    # Verification & Safe Reset
    # ------------------------------------------------------------------

    def _verify(self):
        demo_users = User.objects.filter(email__icontains="demo.shikshaelite.example").count() + User.objects.filter(
            email__in=DEMO_ADMIN_EMAILS
        ).count()
        demo_orgs = EmployerOrganisation.objects.filter(slug__startswith="demo-").count()
        demo_jobs = Job.objects.filter(slug__startswith="demo-job-").count()
        demo_apps = JobApplication.objects.filter(job__slug__startswith="demo-job-").count()
        bad_apps = JobApplication.objects.filter(job__slug__startswith="demo-job-").exclude(job__status="ACTIVE").count()
        demo_invs = InvoiceDocument.objects.filter(invoice_number__startswith="SE-DEMO/").count()
        overpaid = 0
        for inv in InvoiceDocument.objects.filter(invoice_number__startswith="SE-DEMO/"):
            total_paid = inv.payments.aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
            if total_paid > inv.grand_total:
                overpaid += 1
        demo_mous = Agreement.objects.filter(agreement_number__startswith="SE-DEMO/MOU/").count()
        demo_slas = Agreement.objects.filter(agreement_number__startswith="SE-DEMO/SLA/").count()

        self.stdout.write("\nINTEGRITY VERIFICATION")
        self.stdout.write(f"  Demo Users:            {demo_users}")
        self.stdout.write(f"  Demo Organisations:    {demo_orgs}")
        self.stdout.write(f"  Demo Jobs:             {demo_jobs}")
        self.stdout.write(f"  Demo Applications:     {demo_apps} (on non-published jobs: {bad_apps})")
        self.stdout.write(f"  Demo Invoices:         {demo_invs} (overpaid: {overpaid})")
        self.stdout.write(f"  Demo MOUs:             {demo_mous}")
        self.stdout.write(f"  Demo SLAs:             {demo_slas}")

        if bad_apps > 0 or overpaid > 0:
            raise CommandError("Integrity check FAILED: found invalid applications or overpaid invoices.")
        self.stdout.write(self.style.SUCCESS("All demo data integrity checks PASSED."))

    def _reset(self):
        with transaction.atomic():
            Notification.objects.filter(recipient__email__endswith=DEMO_EMAIL_DOMAIN).delete()
            Notification.objects.filter(recipient__email__in=DEMO_ADMIN_EMAILS).delete()
            Agreement.objects.filter(agreement_number__startswith="SE-DEMO/").delete()
            InvoiceDocument.objects.filter(invoice_number__startswith="SE-DEMO/").delete()
            InvoiceClient.objects.filter(email__endswith=DEMO_EMAIL_DOMAIN).delete()
            Job.objects.filter(slug__startswith="demo-job-").delete()
            EmployerOrganisation.objects.filter(slug__startswith="demo-").delete()
            User.objects.filter(email__endswith=DEMO_EMAIL_DOMAIN).delete()
            User.objects.filter(email__in=DEMO_ADMIN_EMAILS).delete()
        self.stdout.write(self.style.SUCCESS("Demo records safely removed. Real records were untouched."))
