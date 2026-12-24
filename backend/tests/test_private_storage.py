import os
import re
from pathlib import Path

import pytest
from django.core.files.base import ContentFile
from django.db.migrations.writer import MigrationWriter
from django.test import override_settings

from apps.agreements.models import (
    Agreement,
    AgreementSignature,
    AgreementVersion,
    agreement_pdf_upload_path,
    agreement_signature_upload_path,
    agreement_version_pdf_upload_path,
    private_agreement_storage,
)
from apps.audit.models import (
    AuthorizedSignature,
    authorized_signature_upload_path,
    private_signature_storage,
)
from apps.candidates.models import CandidateDocument, private_storage
from common.storage import PrivateFileSystemStorage


class TestPrivateFileSystemStorage:
    def test_deconstruct_and_serialize_no_absolute_paths(self):
        cases = [
            (PrivateFileSystemStorage(), "common.storage.PrivateFileSystemStorage()"),
            (
                PrivateFileSystemStorage(subdirectory="agreements"),
                "common.storage.PrivateFileSystemStorage(subdirectory='agreements')",
            ),
            (
                PrivateFileSystemStorage(subdirectory="signatures"),
                "common.storage.PrivateFileSystemStorage(subdirectory='signatures')",
            ),
            (
                PrivateFileSystemStorage(
                    location_setting="PRIVATE_MEDIA_ROOT",
                    subdirectory="agreements",
                ),
                "common.storage.PrivateFileSystemStorage(location_setting='PRIVATE_MEDIA_ROOT', subdirectory='agreements')",
            ),
        ]

        for storage, expected in cases:
            path, args, kwargs = storage.deconstruct()
            assert path == "common.storage.PrivateFileSystemStorage"
            assert args == ()
            serialized, imports = MigrationWriter.serialize(storage)
            assert serialized == expected
            assert "import common.storage" in imports
            assert not re.search(r"D:\\|D:/|/app/uploads|/opt/shikshaelite", serialized)

    def test_base_url_strictly_none_and_url_raises(self):
        for storage in (
            PrivateFileSystemStorage(),
            private_agreement_storage,
            private_signature_storage,
            private_storage,
        ):
            assert storage.base_url is None
            with pytest.raises(ValueError, match="not accessible via a URL"):
                storage.url("candidate_docs/2026/12/resume.pdf")

    def test_dynamic_resolution_across_environments(self, tmp_path):
        linux_like_root = tmp_path / "app" / "uploads"
        alt_root = tmp_path / "local" / "uploads"

        with override_settings(PRIVATE_MEDIA_ROOT=linux_like_root):
            assert Path(private_storage.location) == linux_like_root.resolve()
            assert Path(private_agreement_storage.location) == (linux_like_root / "agreements").resolve()
            assert Path(private_signature_storage.location) == (linux_like_root / "signatures").resolve()

        with override_settings(PRIVATE_MEDIA_ROOT=alt_root):
            assert Path(private_storage.location) == alt_root.resolve()
            assert Path(private_agreement_storage.location) == (alt_root / "agreements").resolve()
            assert Path(private_signature_storage.location) == (alt_root / "signatures").resolve()

    def test_save_and_read_roundtrip_creates_directories(self, tmp_path):
        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            saved_candidate = private_storage.save(
                "candidate_docs/2026/12/test_resume.pdf",
                ContentFile(b"%PDF-1.4 candidate"),
            )
            saved_agreement = private_agreement_storage.save(
                "pdfs/2026-27/agr-1/agreement.pdf",
                ContentFile(b"%PDF-1.4 agreement"),
            )
            saved_signature = private_signature_storage.save(
                "official/sig.png",
                ContentFile(b"\x89PNG\r\n\x1a\nsig"),
            )

            assert os.path.exists(private_storage.path(saved_candidate))
            assert os.path.exists(private_agreement_storage.path(saved_agreement))
            assert os.path.exists(private_signature_storage.path(saved_signature))

            assert private_storage.open(saved_candidate, "rb").read() == b"%PDF-1.4 candidate"
            assert private_agreement_storage.open(saved_agreement, "rb").read() == b"%PDF-1.4 agreement"
            assert private_signature_storage.open(saved_signature, "rb").read() == b"\x89PNG\r\n\x1a\nsig"

    def test_model_fields_use_private_storage_and_preserve_upload_to(self):
        assert isinstance(Agreement._meta.get_field("pdf_file").storage, PrivateFileSystemStorage)
        assert Agreement._meta.get_field("pdf_file").storage.subdirectory == "agreements"
        assert Agreement._meta.get_field("pdf_file").upload_to is agreement_pdf_upload_path

        assert isinstance(AgreementVersion._meta.get_field("pdf_file").storage, PrivateFileSystemStorage)
        assert AgreementVersion._meta.get_field("pdf_file").storage.subdirectory == "agreements"
        assert AgreementVersion._meta.get_field("pdf_file").upload_to is agreement_version_pdf_upload_path

        assert isinstance(AgreementSignature._meta.get_field("signature_image").storage, PrivateFileSystemStorage)
        assert AgreementSignature._meta.get_field("signature_image").storage.subdirectory == "agreements"
        assert AgreementSignature._meta.get_field("signature_image").upload_to is agreement_signature_upload_path

        assert isinstance(AgreementSignature._meta.get_field("seal_image").storage, PrivateFileSystemStorage)
        assert AgreementSignature._meta.get_field("seal_image").storage.subdirectory == "agreements"
        assert AgreementSignature._meta.get_field("seal_image").upload_to is agreement_signature_upload_path

        assert isinstance(AuthorizedSignature._meta.get_field("signature_image").storage, PrivateFileSystemStorage)
        assert AuthorizedSignature._meta.get_field("signature_image").storage.subdirectory == "signatures"
        assert AuthorizedSignature._meta.get_field("signature_image").upload_to is authorized_signature_upload_path

        assert isinstance(CandidateDocument._meta.get_field("file").storage, PrivateFileSystemStorage)
        assert CandidateDocument._meta.get_field("file").storage.subdirectory == ""
        assert CandidateDocument._meta.get_field("file").upload_to == "candidate_docs/%Y/%m/"

    def test_upload_path_helpers_unchanged(self):
        class DummyAgreement:
            id = "agr-123"
            financial_year = "2026/27"

        class DummyVersion:
            agreement_id = "agr-123"
            version_number = "1.0"

        class DummySig:
            agreement_id = "agr-123"

        assert agreement_pdf_upload_path(DummyAgreement(), "doc.pdf") == "pdfs/2026-27/agr-123/doc.pdf"
        assert agreement_version_pdf_upload_path(DummyVersion(), "v1.pdf") == "versions/agr-123/1.0/v1.pdf"

        sig_path = agreement_signature_upload_path(DummySig(), "sign.PNG")
        assert re.fullmatch(r"signatures/agr-123/[0-9a-f]{32}\.png", sig_path)

        auth_sig_path = authorized_signature_upload_path(None, "official.webp")
        assert re.fullmatch(r"official/[0-9a-f]{32}\.webp", auth_sig_path)

        auth_sig_fallback = authorized_signature_upload_path(None, "official.exe")
        assert re.fullmatch(r"official/[0-9a-f]{32}\.png", auth_sig_fallback)
