"""Comptes, sessions et jetons de réinitialisation de mot de passe."""
import hashlib
import hmac
import secrets
import smtplib
import ssl
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

from . import db
from .config import settings

SESSION_COOKIE = "radar_session"
SESSION_DAYS = 30
RESET_MINUTES = 30


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _password_hash(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=64)
    return f"scrypt${salt.hex()}${digest.hex()}"


def _password_matches(password: str, stored: str) -> bool:
    try:
        algorithm, salt_hex, digest_hex = stored.split("$")
        if algorithm != "scrypt":
            return False
        expected = bytes.fromhex(digest_hex)
        actual = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), n=2**14, r=8, p=1, dklen=64)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def has_user() -> bool:
    with db.get_conn() as conn:
        return conn.execute("SELECT 1 FROM auth_users LIMIT 1").fetchone() is not None


def register(email: str, password: str) -> int | None:
    """Crée le seul compte autorisé, même en cas de deux inscriptions simultanées."""
    with db.get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if conn.execute("SELECT 1 FROM auth_users LIMIT 1").fetchone():
            return None
        cursor = conn.execute(
            "INSERT INTO auth_users(email, password_hash, created_at) VALUES (?, ?, ?)",
            (email, _password_hash(password), db.now_iso()),
        )
        return cursor.lastrowid


def authenticate(email: str, password: str) -> int | None:
    with db.get_conn() as conn:
        user = conn.execute("SELECT id, password_hash FROM auth_users WHERE email = ?", (email,)).fetchone()
    if user is None or not _password_matches(password, user["password_hash"]):
        return None
    return user["id"]


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires_at = (datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)).isoformat(timespec="seconds")
    with db.get_conn() as conn:
        conn.execute("DELETE FROM auth_sessions WHERE expires_at <= ?", (db.now_iso(),))
        conn.execute("INSERT INTO auth_sessions(token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                     (_token_hash(token), user_id, expires_at))
    return token


def session_user(token: str) -> dict | None:
    if not token:
        return None
    with db.get_conn() as conn:
        user = conn.execute(
            """SELECT u.id, u.email FROM auth_sessions s JOIN auth_users u ON u.id = s.user_id
               WHERE s.token_hash = ? AND s.expires_at > ?""",
            (_token_hash(token), db.now_iso()),
        ).fetchone()
    return dict(user) if user else None


def revoke_session(token: str) -> None:
    if token:
        with db.get_conn() as conn:
            conn.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (_token_hash(token),))


def create_reset_token(email: str) -> tuple[str, str] | None:
    token = secrets.token_urlsafe(32)
    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=RESET_MINUTES)).isoformat(timespec="seconds")
    with db.get_conn() as conn:
        user = conn.execute("SELECT id FROM auth_users WHERE email = ?", (email,)).fetchone()
        if user is None:
            return None
        conn.execute("DELETE FROM password_reset_tokens WHERE user_id = ?", (user["id"],))
        conn.execute(
            "INSERT INTO password_reset_tokens(token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (_token_hash(token), user["id"], expires_at),
        )
    return email, token


def delete_reset_token(token: str) -> None:
    with db.get_conn() as conn:
        conn.execute("DELETE FROM password_reset_tokens WHERE token_hash = ?", (_token_hash(token),))


def send_reset_email(email: str, token: str) -> None:
    if not settings.smtp_host or not (settings.smtp_from or settings.smtp_user):
        raise RuntimeError("La récupération par e-mail n'est pas configurée (SMTP_HOST et SMTP_FROM).")
    link = f"{settings.app_url.rstrip('/')}/reset-password?token={token}"
    message = EmailMessage()
    message["Subject"] = "Réinitialisation de votre mot de passe Radar"
    message["From"] = settings.smtp_from or settings.smtp_user
    message["To"] = email
    message.set_content(
        f"Une demande de réinitialisation de mot de passe a été reçue.\n\n"
        f"Choisissez un nouveau mot de passe ici (lien valable {RESET_MINUTES} minutes) :\n{link}\n\n"
        "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail."
    )
    if settings.smtp_use_ssl:
        with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, context=ssl.create_default_context(),
                              timeout=15) as server:
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(message)
    else:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
            server.starttls(context=ssl.create_default_context())
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(message)


def reset_password(token: str, password: str) -> bool:
    with db.get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute(
            "SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND expires_at > ?",
            (_token_hash(token), db.now_iso()),
        ).fetchone()
        if row is None:
            return False
        conn.execute("UPDATE auth_users SET password_hash = ? WHERE id = ?",
                     (_password_hash(password), row["user_id"]))
        conn.execute("DELETE FROM password_reset_tokens WHERE user_id = ?", (row["user_id"],))
        conn.execute("DELETE FROM auth_sessions WHERE user_id = ?", (row["user_id"],))
        return True
