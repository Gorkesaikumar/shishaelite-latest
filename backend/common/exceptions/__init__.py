import logging
import uuid

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def _extract_first_error_message(detail) -> str | None:
    if isinstance(detail, dict):
        if "detail" in detail:
            return str(detail["detail"])
        for value in detail.values():
            extracted = _extract_first_error_message(value)
            if extracted:
                return extracted
    elif isinstance(detail, list) and detail:
        return _extract_first_error_message(detail[0])
    elif detail is not None:
        return str(detail)
    return None


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is not None:
        detail = response.data
        message = _extract_first_error_message(detail) or "Request failed."
        response.data = {
            "error": True,
            "status_code": response.status_code,
            "message": message,
            "errors": detail,
        }
        return response

    correlation_id = uuid.uuid4().hex[:12]
    view = context.get("view")
    logger.exception(
        "Unhandled API exception [correlation_id=%s, view=%s]",
        correlation_id,
        view.__class__.__name__ if view else "unknown",
        exc_info=exc,
    )
    return Response(
        {
            "error": True,
            "status_code": status.HTTP_500_INTERNAL_SERVER_ERROR,
            "correlation_id": correlation_id,
            "message": "We couldn't complete your request. Please try again later.",
            "errors": {},
        },
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
