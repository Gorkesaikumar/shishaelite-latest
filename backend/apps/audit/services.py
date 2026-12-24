from .models import AuditLog


def log_audit_event(
    *,
    actor=None,
    action: str,
    target_type: str,
    target_id: str = "",
    metadata: dict | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    return AuditLog.objects.create(
        actor=actor if (actor and getattr(actor, "is_authenticated", False)) else None,
        actor_email=getattr(actor, "email", "") if actor else "",
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        metadata=metadata or {},
        ip_address=ip_address,
    )
