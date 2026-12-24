"""
Seed reusable ShikshaElite agreement templates and optional legal clause library.
Faithfully preserves the reference SLA wording and commercial defaults.
"""

from django.core.management.base import BaseCommand

from apps.agreements.models import AgreementClauseTemplate, AgreementTemplate, AgreementType

DEFAULT_SLA_CLAUSES = [
    {
        "clause_number": "1",
        "title": "SCOPE OF SERVICES",
        "is_mandatory": True,
        "is_highlighted": False,
        "display_order": 1,
        "content": (
            "<p>{{party_a_name}} (Party A) agrees to provide professional manpower recruitment services "
            "to {{party_b_name}} (Party B). This includes sourcing, screening, and coordinating interviews "
            "for qualified teaching, academic leadership, and administrative personnel as per the requirements "
            "shared by Party B.</p>"
        ),
    },
    {
        "clause_number": "2",
        "title": "COMMERCIALS & PROFESSIONAL FEES",
        "is_mandatory": True,
        "is_highlighted": False,
        "display_order": 2,
        "content": (
            "<ul>"
            "<li><strong>Standard Professional Fee:</strong> Party B agrees to pay a consultancy fee equivalent to "
            "{{professional_fee}}.</li>"
            "<li><strong>Invoice Generation:</strong> Invoices will be raised on the date the candidate successfully "
            "joins the institution.</li>"
            "</ul>"
        ),
    },
    {
        "clause_number": "3",
        "title": "PAYMENT TERMS",
        "is_mandatory": True,
        "is_highlighted": False,
        "display_order": 3,
        "content": (
            "<ul>"
            "<li>All payments must be cleared within {{payment_due_days}} from the date of invoice generation.</li>"
            "<li>Payments shall be made directly to Party A's designated bank account via NEFT/RTGS/IMPS.</li>"
            "</ul>"
        ),
    },
    {
        "clause_number": "4",
        "title": "FREE REPLACEMENT GUARANTEE",
        "is_mandatory": True,
        "is_highlighted": False,
        "display_order": 4,
        "content": (
            "<ul>"
            "<li>If a candidate recruited through Party A leaves the institution due to securing a government job, "
            "a medical emergency, or any other adverse health condition within {{replacement_period}} of their "
            "joining date, Party A shall provide one free replacement for the same position.</li>"
            "<li>This replacement clause is valid only if the original invoice for the candidate has been paid in "
            "full within the stipulated timeline.</li>"
            "</ul>"
        ),
    },
    {
        "clause_number": "5",
        "title": "NON-SOLICITATION & CONFIDENTIALITY",
        "is_mandatory": True,
        "is_highlighted": False,
        "display_order": 5,
        "content": (
            "<ul>"
            "<li>Party B agrees not to directly hire any candidate introduced by Party A for a period of "
            "{{non_solicitation_period}} from the date of introduction without processing the standard "
            "consultancy fee.</li>"
            "<li>Both parties agree to maintain strict confidentiality regarding candidate data, salary structures, "
            "and internal school policies for a period of {{confidentiality_period}}.</li>"
            "</ul>"
        ),
    },
]

DEFAULT_SLA_COMMERCIALS = {
    "fee_structure": "30_DAYS_SALARY",
    "professional_fee_description": "Thirty (30) Days (One Month) of the gross monthly salary offered to the selected candidate",
    "payment_due_days": "Seven (7) to Fifteen (15) days",
    "payment_milestones": "100% upon candidate joining date",
    "advance_payment": "None",
    "payment_mode": "NEFT/RTGS/IMPS",
    "late_payment_terms": "",
    "replacement_period": "Ninety (90) Days",
    "replacement_reasons": "Securing a government job, medical emergency, or any other adverse health condition",
    "replacement_count": "One (1) free replacement for the same position",
    "replacement_conditions": "Original invoice for the candidate must be paid in full within the stipulated timeline",
    "replacement_exclusions": "",
    "non_solicitation_period": "12 months",
    "confidentiality_period": "24 months",
    "notice_period": "30 days",
}

SUGGESTED_CLAUSES = [
    {
        "title": "RESPONSIBILITIES OF PARTY A",
        "category": "Responsibilities",
        "default_clause_number": "6",
        "display_order": 10,
        "content": (
            "<ul>"
            "<li>Understand the role requirements, qualifications, and experience shared by Party B.</li>"
            "<li>Source, shortlist, and present relevant candidate profiles for review.</li>"
            "<li>Coordinate interview schedules and facilitate communication between Party B and candidates.</li>"
            "</ul>"
        ),
    },
    {
        "title": "RESPONSIBILITIES OF PARTY B",
        "category": "Responsibilities",
        "default_clause_number": "7",
        "display_order": 20,
        "content": (
            "<ul>"
            "<li>Provide accurate and complete job descriptions, salary ranges, and eligibility criteria.</li>"
            "<li>Share timely feedback on shortlisted candidates and interview outcomes.</li>"
            "<li>Promptly notify Party A upon issuing an offer letter and confirming a candidate's joining date.</li>"
            "</ul>"
        ),
    },
    {
        "title": "CANDIDATE SELECTION & APPROVAL",
        "category": "Recruitment Process",
        "default_clause_number": "8",
        "display_order": 30,
        "content": (
            "<p>Party B retains sole discretion and responsibility for evaluating candidates, conducting "
            "independent background or credential verification where required, and making final hiring decisions.</p>"
        ),
    },
    {
        "title": "TERMINATION OF AGREEMENT",
        "category": "Lifecycle",
        "default_clause_number": "9",
        "display_order": 40,
        "content": (
            "<p>Either party may terminate this Agreement by providing written notice of {{notice_period}} to the "
            "other party. Termination shall not relieve Party B of payment obligations for candidates already "
            "introduced and selected prior to the effective date of termination.</p>"
        ),
    },
    {
        "title": "FORCE MAJEURE",
        "category": "Legal",
        "default_clause_number": "10",
        "display_order": 50,
        "content": (
            "<p>Neither party shall be held liable for any failure or delay in performing its obligations due to "
            "events beyond its reasonable control, including natural disasters, government orders, pandemics, "
            "civil unrest, or acts of God.</p>"
        ),
    },
    {
        "title": "DISPUTE RESOLUTION",
        "category": "Legal",
        "default_clause_number": "11",
        "display_order": 60,
        "content": (
            "<p>Any dispute arising out of or in connection with this Agreement shall first be resolved amicably "
            "through good-faith discussions between authorized representatives of both parties within thirty (30) days. "
            "If unresolved, the dispute may be referred to mediation or the competent courts specified under "
            "Governing Law &amp; Jurisdiction.</p>"
        ),
    },
    {
        "title": "GOVERNING LAW & JURISDICTION",
        "category": "Legal",
        "default_clause_number": "12",
        "display_order": 70,
        "content": (
            "<p>This Agreement shall be governed by and construed in accordance with the laws of "
            "{{governing_country}}, and the competent courts in {{governing_state}} shall have jurisdiction, "
            "subject to applicable law.</p>"
        ),
    },
    {
        "title": "AMENDMENTS",
        "category": "Legal",
        "default_clause_number": "13",
        "display_order": 80,
        "content": (
            "<p>No amendment, modification, or waiver of any provision of this Agreement shall be effective unless "
            "made in writing and duly signed by authorized representatives of both Party A and Party B.</p>"
        ),
    },
    {
        "title": "ENTIRE AGREEMENT",
        "category": "Legal",
        "default_clause_number": "14",
        "display_order": 90,
        "content": (
            "<p>This Agreement constitutes the entire understanding between Party A and Party B regarding the "
            "subject matter herein and supersedes all prior discussions, understandings, or communications, "
            "whether written or oral.</p>"
        ),
    },
    {
        "title": "NOTICES & COMMUNICATION",
        "category": "General",
        "default_clause_number": "15",
        "display_order": 100,
        "content": (
            "<p>All official notices under this Agreement shall be sent in writing via email or registered post "
            "to the official addresses recorded for Party A ({{party_a_email}}) and Party B ({{party_b_email}}), "
            "or to such updated address as either party notifies in writing.</p>"
        ),
    },
]

TEMPLATES = [
    {
        "code": "shikshaelite-educational-sla",
        "name": "ShikshaElite – Educational Institution Recruitment SLA",
        "description": "Default two-party SLA based on the ShikshaElite reference recruitment agreement (30-day fee, 7–15 day payment, 90-day replacement, 12-month non-solicitation).",
        "agreement_type": AgreementType.SLA,
        "default_title": "SERVICE LEVEL AGREEMENT",
        "default_prefix": "SE/SLA",
        "is_default": True,
        "default_commercial_terms": DEFAULT_SLA_COMMERCIALS,
        "default_clauses": DEFAULT_SLA_CLAUSES,
    },
    {
        "code": "shikshaelite-recruitment-mou",
        "name": "ShikshaElite – Recruitment MOU",
        "description": "Memorandum of Understanding for ongoing manpower sourcing and academic hiring partnership with schools and colleges.",
        "agreement_type": AgreementType.MOU,
        "default_title": "MEMORANDUM OF UNDERSTANDING",
        "default_prefix": "SE/MOU",
        "is_default": False,
        "default_commercial_terms": DEFAULT_SLA_COMMERCIALS,
        "default_clauses": DEFAULT_SLA_CLAUSES,
    },
    {
        "code": "general-consultancy-agreement",
        "name": "General Consultancy Agreement",
        "description": "Standard consultancy services agreement with configurable deliverables, fees, payment schedule, and confidentiality terms.",
        "agreement_type": AgreementType.CONSULTANCY_AGREEMENT,
        "default_title": "CONSULTANCY SERVICES AGREEMENT",
        "default_prefix": "SE/CON",
        "is_default": False,
        "default_commercial_terms": {
            **DEFAULT_SLA_COMMERCIALS,
            "fee_structure": "FIXED",
            "professional_fee_description": "the agreed consultancy fee specified in the applicable work order or invoice",
        },
        "default_clauses": [
            {
                "clause_number": "1",
                "title": "SCOPE OF CONSULTANCY",
                "is_mandatory": True,
                "is_highlighted": False,
                "display_order": 1,
                "content": "<p>{{party_a_name}} (Party A) agrees to provide advisory and consultancy services to {{party_b_name}} (Party B) as mutually defined in writing.</p>",
            },
            {
                "clause_number": "2",
                "title": "FEES & PAYMENT TERMS",
                "is_mandatory": True,
                "is_highlighted": False,
                "display_order": 2,
                "content": "<ul><li>Party B agrees to pay {{professional_fee}}.</li><li>Invoices shall be settled within {{payment_due_days}} from the invoice date via NEFT/RTGS/IMPS.</li></ul>",
            },
            {
                "clause_number": "3",
                "title": "CONFIDENTIALITY",
                "is_mandatory": True,
                "is_highlighted": False,
                "display_order": 3,
                "content": "<p>Both parties shall maintain strict confidentiality of all proprietary and business information shared during the engagement for {{confidentiality_period}}.</p>",
            },
        ],
    },
    {
        "code": "business-partnership-mou",
        "name": "Business Partnership MOU",
        "description": "Framework MOU for strategic institutional collaborations, joint initiatives, or referral partnerships.",
        "agreement_type": AgreementType.PARTNERSHIP_AGREEMENT,
        "default_title": "MEMORANDUM OF UNDERSTANDING",
        "default_prefix": "SE/PTR",
        "is_default": False,
        "default_commercial_terms": {
            **DEFAULT_SLA_COMMERCIALS,
            "fee_structure": "CUSTOM",
            "professional_fee_description": "as mutually agreed in writing prior to each initiative",
        },
        "default_clauses": [
            {
                "clause_number": "1",
                "title": "PURPOSE OF COLLABORATION",
                "is_mandatory": True,
                "is_highlighted": False,
                "display_order": 1,
                "content": "<p>This Memorandum of Understanding outlines the mutual understanding between {{party_a_name}} (Party A) and {{party_b_name}} (Party B) to collaborate on educational recruitment and institutional growth initiatives.</p>",
            },
            {
                "clause_number": "2",
                "title": "TERM & RENEWAL",
                "is_mandatory": True,
                "is_highlighted": False,
                "display_order": 2,
                "content": "<p>This MOU shall remain effective for {{agreement_duration}} starting from {{effective_date}}, unless renewed or terminated in writing with {{notice_period}} notice.</p>",
            },
            {
                "clause_number": "3",
                "title": "CONFIDENTIALITY",
                "is_mandatory": True,
                "is_highlighted": False,
                "display_order": 3,
                "content": "<p>Each party agrees to keep confidential information shared by the other party strictly private for a period of {{confidentiality_period}}.</p>",
            },
        ],
    },
    {
        "code": "custom-service-agreement",
        "name": "Custom Service Agreement",
        "description": "Clean blank-slate corporate service agreement ready for fully custom clauses and commercial structures.",
        "agreement_type": AgreementType.CUSTOM,
        "default_title": "SERVICE AGREEMENT",
        "default_prefix": "SE/AGR",
        "is_default": False,
        "default_commercial_terms": DEFAULT_SLA_COMMERCIALS,
        "default_clauses": [
            {
                "clause_number": "1",
                "title": "SCOPE OF SERVICES",
                "is_mandatory": True,
                "is_highlighted": False,
                "display_order": 1,
                "content": "<p>{{party_a_name}} (Party A) agrees to render the services described herein to {{party_b_name}} (Party B) starting {{effective_date}}.</p>",
            },
        ],
    },
]


class Command(BaseCommand):
    help = "Seeds default ShikshaElite agreement templates and optional reusable clause templates."

    def handle(self, *args, **options):
        tpl_created = 0
        for data in TEMPLATES:
            _, created = AgreementTemplate.objects.update_or_create(
                code=data["code"],
                defaults={
                    "name": data["name"],
                    "description": data["description"],
                    "agreement_type": data["agreement_type"],
                    "default_title": data["default_title"],
                    "default_prefix": data["default_prefix"],
                    "default_governing_state": "Karnataka",
                    "default_governing_country": "India",
                    "default_language": "English",
                    "default_intro_statement": (
                        "This {{agreement_title}} is executed on this {{agreement_date}}, "
                        "by and between:"
                    ),
                    "default_commercial_terms": data["default_commercial_terms"],
                    "default_clauses": data["default_clauses"],
                    "is_default": data["is_default"],
                    "is_active": True,
                },
            )
            if created:
                tpl_created += 1

        clause_created = 0
        for cdata in SUGGESTED_CLAUSES:
            _, created = AgreementClauseTemplate.objects.update_or_create(
                title=cdata["title"],
                defaults={
                    "category": cdata["category"],
                    "default_clause_number": cdata["default_clause_number"],
                    "content": cdata["content"],
                    "is_mandatory": False,
                    "is_suggested": True,
                    "is_active": True,
                    "display_order": cdata["display_order"],
                },
            )
            if created:
                clause_created += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded agreement templates ({tpl_created} created, {len(TEMPLATES)} total) "
                f"and optional clause library ({clause_created} created, {len(SUGGESTED_CLAUSES)} total)."
            )
        )
