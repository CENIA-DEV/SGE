import logging
from email.message import EmailMessage
from pathlib import Path

import aiosmtplib

from app.core.config import get_settings
from app.services.email_templates import (
    LOGO_CID,
    evaluation_failed_email_html,
    evaluation_failed_email_text,
    evaluation_ready_email_html,
    evaluation_ready_email_text,
    invitation_email_html,
    invitation_email_text,
    password_reset_email_html,
    password_reset_email_text,
    work_group_added_email_html,
    work_group_added_email_text,
)

settings = get_settings()
logger = logging.getLogger("app.email")

ROLE_LABELS = {"admin": "Administrador", "evaluador": "Evaluador"}

LOGO_PATH = Path(__file__).resolve().parent.parent / "assets" / "sge-logo.png"


def _attach_logo(message: EmailMessage) -> None:
    """Embed the SGE logo as an inline CID image (works without a public URL)."""
    if not LOGO_PATH.is_file():
        logger.warning("Email logo missing at %s", LOGO_PATH)
        return

    # HTML alternative is the last payload after set_content + add_alternative.
    payload = message.get_payload()
    if not isinstance(payload, list) or len(payload) < 2:
        logger.warning("Cannot attach logo: HTML alternative missing")
        return

    html_part = payload[-1]
    with LOGO_PATH.open("rb") as fh:
        html_part.add_related(
            fh.read(),
            maintype="image",
            subtype="png",
            cid=f"<{LOGO_CID}>",
            filename="sge-logo.png",
            disposition="inline",
        )


async def send_email(
    to: str,
    subject: str,
    body: str,
    html: str | None = None,
) -> None:
    """Send an email over SMTP (plain text + optional HTML).

    If no SMTP host is configured, the email is logged to the console
    (development mode) so email-dependent flows are not blocked.
    """
    if not settings.smtp_host:
        logger.info(
            "No SMTP configured — printing email to console\n"
            "To: %s\nSubject: %s\n%s",
            to,
            subject,
            body,
        )
        if html:
            logger.info("HTML version available (%s chars)", len(html))
        return

    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    if html:
        message.add_alternative(html, subtype="html")
        _attach_logo(message)

    await aiosmtplib.send(
        message,
        hostname=settings.smtp_host,
        port=settings.smtp_port,
        username=settings.smtp_user or None,
        password=settings.smtp_password or None,
        use_tls=settings.smtp_secure,
        start_tls=not settings.smtp_secure,
    )


async def send_welcome_email(to: str, role: str, temporary_password: str) -> None:
    """Send an invitation email with temporary credentials."""
    role_label = ROLE_LABELS.get(role, role)
    login_url = settings.frontend_url.rstrip("/")
    text = invitation_email_text(
        to=to,
        role_label=role_label,
        temporary_password=temporary_password,
        login_url=login_url,
    )
    html = invitation_email_html(
        to=to,
        role_label=role_label,
        temporary_password=temporary_password,
        login_url=login_url,
    )
    await send_email(
        to=to,
        subject="Invitación a SGE · Credenciales de acceso",
        body=text,
        html=html,
    )


async def send_password_reset_email(*, to: str, name: str, reset_url: str) -> None:
    """Send a branded password-reset email."""
    text = password_reset_email_text(name=name, reset_url=reset_url)
    html = password_reset_email_html(name=name, reset_url=reset_url)
    await send_email(
        to=to,
        subject="Restablece tu contraseña · SGE",
        body=text,
        html=html,
    )


async def send_work_group_added_email(
    *,
    to: str,
    name: str,
    group_name: str,
    added_by_name: str,
    group_id: str,
) -> None:
    """Notify an evaluator that they were added to a work group."""
    group_url = f"{settings.frontend_url.rstrip('/')}/grupo-de-trabajo?grupo={group_id}"
    text = work_group_added_email_text(
        name=name,
        group_name=group_name,
        added_by_name=added_by_name,
        group_url=group_url,
    )
    html = work_group_added_email_html(
        name=name,
        group_name=group_name,
        added_by_name=added_by_name,
        group_url=group_url,
    )
    await send_email(
        to=to,
        subject=f"Te agregaron al grupo {group_name} · SGE",
        body=text,
        html=html,
    )


def process_detail_url(*, process_id: str, role: str) -> str:
    """Where this user sees the process — the two route groups differ."""
    base = settings.frontend_url.rstrip("/")
    section = "/admin/procesos" if role == "admin" else "/procesos"
    return f"{base}{section}/{process_id}"


async def send_evaluation_ready_email(
    *,
    to: str,
    name: str,
    role: str,
    process_id: str,
    process_code: str,
    process_name: str,
    applicant_count: int,
) -> None:
    """Notify the owner that the curricular evaluation finished.

    This is what replaces polling: the UI says results will arrive by email,
    and this message is the signal to go back and reload the process.
    """
    process_url = process_detail_url(process_id=process_id, role=role)
    text = evaluation_ready_email_text(
        name=name,
        process_code=process_code,
        process_name=process_name,
        applicant_count=applicant_count,
        process_url=process_url,
    )
    html = evaluation_ready_email_html(
        name=name,
        process_code=process_code,
        process_name=process_name,
        applicant_count=applicant_count,
        process_url=process_url,
    )
    await send_email(
        to=to,
        subject=f"Evaluación lista · {process_code} · SGE",
        body=text,
        html=html,
    )


async def send_evaluation_failed_email(
    *,
    to: str,
    name: str,
    role: str,
    process_id: str,
    process_code: str,
    process_name: str,
) -> None:
    """Notify the owner that the run failed, so nobody waits for an email that
    is never coming."""
    process_url = process_detail_url(process_id=process_id, role=role)
    text = evaluation_failed_email_text(
        name=name,
        process_code=process_code,
        process_name=process_name,
        process_url=process_url,
    )
    html = evaluation_failed_email_html(
        name=name,
        process_code=process_code,
        process_name=process_name,
        process_url=process_url,
    )
    await send_email(
        to=to,
        subject=f"Evaluación interrumpida · {process_code} · SGE",
        body=text,
        html=html,
    )
