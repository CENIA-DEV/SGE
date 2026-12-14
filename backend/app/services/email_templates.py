"""Branded HTML email templates for SGE."""

from __future__ import annotations

from html import escape

from app.core.config import get_settings

# Platform palette (gob tokens used in the product UI).
PRIMARY = "#00135a"
PRIMARY_BASE = "#0f69c4"
ACCENT = "#ff4731"
SURFACE = "#f2f2f2"
CARD = "#ffffff"
TEXT = "#373737"
MUTED = "#666666"
BORDER = "#e6e6e6"

settings = get_settings()

# Inline CID used when the logo is attached to the MIME message.
LOGO_CID = "sge-logo"


def logo_src() -> str:
    """Prefer CID attachment; fall back to a public frontend URL."""
    return f"cid:{LOGO_CID}"


def _shell(*, title: str, preheader: str, body_html: str) -> str:
    """Wrap content in the SGE branded email chrome."""
    safe_title = escape(title)
    safe_preheader = escape(preheader)
    logo = escape(logo_src())

    return f"""\
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{safe_title}</title>
</head>
<body style="margin:0;padding:0;background:{SURFACE};font-family:Roboto,Arial,Helvetica,sans-serif;color:{TEXT};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    {safe_preheader}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{SURFACE};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:{CARD};border-radius:12px;overflow:hidden;border:1px solid {BORDER};">
          <tr>
            <td style="background:{PRIMARY};padding:0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="height:4px;background:{PRIMARY_BASE};width:50%;font-size:0;line-height:0;">&nbsp;</td>
                  <td style="height:4px;background:{ACCENT};width:50%;font-size:0;line-height:0;">&nbsp;</td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:24px 28px;">
                <tr>
                  <td valign="middle" style="padding:0;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td valign="middle" style="padding-right:14px;">
                          <img
                            src="{logo}"
                            width="48"
                            height="48"
                            alt="SGE"
                            style="display:block;border:0;border-radius:50%;background:#ffffff;"
                          />
                        </td>
                        <td valign="middle">
                          <div style="font-size:18px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;line-height:1.2;">
                            SGE
                          </div>
                          <div style="font-size:12px;color:rgba(255,255,255,0.75);margin-top:2px;">
                            Sistema de Gestión de Evaluaciones
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 8px 28px;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 28px 28px;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:{MUTED};">
                Este mensaje fue enviado automáticamente por SGE.
                Si no esperabas este correo, puedes ignorarlo.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:{PRIMARY};padding:14px 28px;">
              <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.7);text-align:center;">
                SGE · Sistema de Gestión de Evaluaciones
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""


def _button(label: str, href: str) -> str:
    return f"""\
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
  <tr>
    <td align="center" bgcolor="{PRIMARY}" style="border-radius:8px;background:{PRIMARY};">
      <a href="{escape(href)}"
         style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
        {escape(label)}
      </a>
    </td>
  </tr>
</table>
"""


def _heading(text: str) -> str:
    return (
        f'<h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;'
        f'color:{PRIMARY};letter-spacing:-0.02em;">{escape(text)}</h1>'
    )


def _paragraph(text: str) -> str:
    return (
        f'<p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;'
        f'color:{TEXT};">{text}</p>'
    )


def _credential_box(*, email: str, password: str) -> str:
    return f"""\
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
       style="margin:8px 0 20px 0;background:{SURFACE};border:1px solid {BORDER};border-radius:10px;">
  <tr>
    <td style="padding:16px 18px;">
      <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;color:{MUTED};text-transform:uppercase;letter-spacing:0.06em;">
        Credenciales temporales
      </p>
      <p style="margin:0 0 6px 0;font-size:14px;line-height:1.5;color:{TEXT};">
        <strong>Correo:</strong> {escape(email)}
      </p>
      <p style="margin:0;font-size:14px;line-height:1.5;color:{TEXT};">
        <strong>Contraseña:</strong>
        <span style="font-family:ui-monospace,Consolas,monospace;background:#ffffff;border:1px solid {BORDER};border-radius:6px;padding:2px 8px;display:inline-block;margin-left:4px;">
          {escape(password)}
        </span>
      </p>
    </td>
  </tr>
</table>
"""


def invitation_email_html(
    *,
    to: str,
    role_label: str,
    temporary_password: str,
    login_url: str,
) -> str:
    body = "".join(
        [
            _heading("Invitación a SGE"),
            _paragraph(
                f"Has sido invitado/a a <strong>SGE</strong> con el rol de "
                f"<strong>{escape(role_label)}</strong>."
            ),
            _paragraph(
                "Usa las credenciales temporales a continuación para ingresar. "
                "En tu primer acceso deberás completar tu perfil y cambiar la "
                "contraseña temporal."
            ),
            _credential_box(email=to, password=temporary_password),
            _button("Ingresar a la plataforma", login_url),
            _paragraph(
                f"Si el botón no funciona, copia y pega este enlace en tu navegador:<br />"
                f'<a href="{escape(login_url)}" style="color:{PRIMARY_BASE};word-break:break-all;">'
                f"{escape(login_url)}</a>"
            ),
        ]
    )
    return _shell(
        title="Invitación a SGE",
        preheader=f"Accede a SGE como {role_label} con tus credenciales temporales.",
        body_html=body,
    )


def invitation_email_text(
    *,
    to: str,
    role_label: str,
    temporary_password: str,
    login_url: str,
) -> str:
    return (
        "Hola,\n\n"
        f"Has sido invitado/a a SGE con el rol de {role_label}.\n\n"
        "Estas son tus credenciales de acceso temporales:\n"
        f"  Correo: {to}\n"
        f"  Contraseña temporal: {temporary_password}\n\n"
        f"Ingresa en {login_url} con estas credenciales.\n"
        "En tu primer acceso deberás completar tu perfil y cambiar la "
        "contraseña temporal antes de usar la plataforma.\n\n"
        "Si no esperabas este correo, contacta al administrador de la "
        "plataforma."
    )


def password_reset_email_html(
    *,
    name: str,
    reset_url: str,
) -> str:
    greeting = f"Hola {escape(name)}," if name.strip() else "Hola,"
    body = "".join(
        [
            _heading("Restablece tu contraseña"),
            _paragraph(greeting),
            _paragraph(
                "Recibimos una solicitud para restablecer tu contraseña en SGE. "
                "Abre el siguiente enlace para crear una nueva."
            ),
            _button("Crear nueva contraseña", reset_url),
            _paragraph(
                "Este enlace expira en <strong>1 hora</strong>. "
                "Si no solicitaste este cambio, ignora este correo."
            ),
            _paragraph(
                f"Si el botón no funciona, copia y pega este enlace:<br />"
                f'<a href="{escape(reset_url)}" style="color:{PRIMARY_BASE};word-break:break-all;">'
                f"{escape(reset_url)}</a>"
            ),
        ]
    )
    return _shell(
        title="Restablece tu contraseña · SGE",
        preheader="Crea una nueva contraseña para tu cuenta en SGE.",
        body_html=body,
    )


def password_reset_email_text(*, name: str, reset_url: str) -> str:
    greeting = f"Hola {name}," if name.strip() else "Hola,"
    return (
        f"{greeting}\n\n"
        "Recibimos una solicitud para restablecer tu contraseña.\n"
        "Abre el siguiente enlace para crear una nueva contraseña:\n\n"
        f"{reset_url}\n\n"
        "Este enlace expira en 1 hora. "
        "Si no solicitaste este cambio, ignora este correo."
    )


def work_group_added_email_html(
    *,
    name: str,
    group_name: str,
    added_by_name: str,
    group_url: str,
) -> str:
    greeting = f"Hola {escape(name)}," if name.strip() else "Hola,"
    by_line = (
        f" <strong>{escape(added_by_name)}</strong> te agregó"
        if added_by_name.strip()
        else " Te agregaron"
    )
    body = "".join(
        [
            _heading("Nuevo grupo de trabajo"),
            _paragraph(greeting),
            _paragraph(
                f"{by_line} al grupo de trabajo "
                f"<strong>{escape(group_name)}</strong> en SGE."
            ),
            _paragraph("Desde tu panel podrás ver a los integrantes del grupo."),
            _button("Ver grupo de trabajo", group_url),
            _paragraph(
                f"Si el botón no funciona, copia y pega este enlace:<br />"
                f'<a href="{escape(group_url)}" style="color:{PRIMARY_BASE};word-break:break-all;">'
                f"{escape(group_url)}</a>"
            ),
        ]
    )
    return _shell(
        title=f"Te agregaron al grupo {group_name} · SGE",
        preheader=f"Formas parte del grupo de trabajo {group_name} en SGE.",
        body_html=body,
    )


def work_group_added_email_text(
    *,
    name: str,
    group_name: str,
    added_by_name: str,
    group_url: str,
) -> str:
    greeting = f"Hola {name}," if name.strip() else "Hola,"
    by_line = f"{added_by_name} te agregó" if added_by_name.strip() else "Te agregaron"
    return (
        f"{greeting}\n\n"
        f"{by_line} al grupo de trabajo «{group_name}» en SGE.\n\n"
        "Desde tu panel podrás ver a los integrantes del grupo.\n\n"
        f"Abre: {group_url}\n"
    )


def _process_box(*, process_code: str, process_name: str, detail: str) -> str:
    return f"""\
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
       style="margin:8px 0 20px 0;background:{SURFACE};border:1px solid {BORDER};border-radius:10px;">
  <tr>
    <td style="padding:16px 18px;">
      <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;color:{MUTED};text-transform:uppercase;letter-spacing:0.06em;">
        {escape(process_code)}
      </p>
      <p style="margin:0 0 6px 0;font-size:15px;line-height:1.5;font-weight:600;color:{TEXT};">
        {escape(process_name)}
      </p>
      <p style="margin:0;font-size:14px;line-height:1.5;color:{MUTED};">
        {escape(detail)}
      </p>
    </td>
  </tr>
</table>
"""


def evaluation_ready_email_html(
    *,
    name: str,
    process_code: str,
    process_name: str,
    applicant_count: int,
    process_url: str,
) -> str:
    greeting = f"Hola {escape(name)}," if name.strip() else "Hola,"
    detail = (
        f"{applicant_count} postulantes evaluados"
        if applicant_count
        else "Resultados disponibles"
    )
    body = "".join(
        [
            _heading("Evaluación curricular lista"),
            _paragraph(greeting),
            _paragraph(
                "Terminamos de evaluar las postulaciones de tu proceso. "
                "Ya puedes revisar el ranking de candidatos en SGE."
            ),
            _process_box(
                process_code=process_code,
                process_name=process_name,
                detail=detail,
            ),
            _button("Ver resultados", process_url),
            _paragraph(
                f"Si el botón no funciona, copia y pega este enlace:<br />"
                f'<a href="{escape(process_url)}" style="color:{PRIMARY_BASE};word-break:break-all;">'
                f"{escape(process_url)}</a>"
            ),
        ]
    )
    return _shell(
        title=f"Evaluación lista · {process_code} · SGE",
        preheader=f"Los resultados de {process_name} ya están disponibles.",
        body_html=body,
    )


def evaluation_ready_email_text(
    *,
    name: str,
    process_code: str,
    process_name: str,
    applicant_count: int,
    process_url: str,
) -> str:
    greeting = f"Hola {name}," if name.strip() else "Hola,"
    detail = (
        f"{applicant_count} postulantes evaluados"
        if applicant_count
        else "Resultados disponibles"
    )
    return (
        f"{greeting}\n\n"
        "Terminamos de evaluar las postulaciones de tu proceso. "
        "Ya puedes revisar el ranking de candidatos en SGE.\n\n"
        f"{process_code} — {process_name}\n"
        f"{detail}\n\n"
        f"Abre: {process_url}\n"
    )


def evaluation_failed_email_html(
    *,
    name: str,
    process_code: str,
    process_name: str,
    process_url: str,
) -> str:
    greeting = f"Hola {escape(name)}," if name.strip() else "Hola,"
    body = "".join(
        [
            _heading("No pudimos completar la evaluación"),
            _paragraph(greeting),
            _paragraph(
                "La evaluación curricular de tu proceso se interrumpió y no "
                "generó resultados. La pauta y el Excel de postulaciones siguen "
                "asociados, así que puedes volver a lanzarla desde el proceso."
            ),
            _process_box(
                process_code=process_code,
                process_name=process_name,
                detail="Evaluación interrumpida",
            ),
            _button("Ir al proceso", process_url),
            _paragraph(
                f"Si el botón no funciona, copia y pega este enlace:<br />"
                f'<a href="{escape(process_url)}" style="color:{PRIMARY_BASE};word-break:break-all;">'
                f"{escape(process_url)}</a>"
            ),
        ]
    )
    return _shell(
        title=f"Evaluación interrumpida · {process_code} · SGE",
        preheader=f"La evaluación de {process_name} no pudo completarse.",
        body_html=body,
    )


def evaluation_failed_email_text(
    *,
    name: str,
    process_code: str,
    process_name: str,
    process_url: str,
) -> str:
    greeting = f"Hola {name}," if name.strip() else "Hola,"
    return (
        f"{greeting}\n\n"
        "La evaluación curricular de tu proceso se interrumpió y no generó "
        "resultados. La pauta y el Excel de postulaciones siguen asociados, "
        "así que puedes volver a lanzarla desde el proceso.\n\n"
        f"{process_code} — {process_name}\n\n"
        f"Abre: {process_url}\n"
    )
