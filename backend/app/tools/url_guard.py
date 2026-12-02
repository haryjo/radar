"""Protection SSRF : l'agent ne lit que des pages web publiques.

Une page web (ou une injection de prompt) peut pousser l'agent à lire une URL interne :
l'API Radar, le serveur MCP, Ollama, un routeur du réseau local ou le service de métadonnées
d'un cloud (169.254.169.254). Chaque URL, et chaque redirection, est donc vérifiée avant la requête :
schéma http(s), pas d'identifiants dans l'URL, et toutes les adresses IP résolues doivent être publiques.
"""
import asyncio
import ipaddress
import socket
from urllib.parse import urlsplit

from ..config import settings

ALLOWED_SCHEMES = {"http", "https"}
BLOCKED_HOSTNAMES = {"localhost", "localhost.localdomain", "metadata.google.internal", "metadata"}


class UnsafeURLError(ValueError):
    """URL refusée par la protection SSRF."""


def _is_public(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return ip.is_global and not (ip.is_multicast or ip.is_reserved or ip.is_loopback or ip.is_link_local
                                 or ip.is_private or ip.is_unspecified)


def check_url_syntax(url: str) -> str:
    """Contrôles sans réseau. Renvoie le nom d'hôte ou lève UnsafeURLError."""
    try:
        parts = urlsplit(url)
        port = parts.port  # lève ValueError si le port est invalide
    except ValueError as exc:
        raise UnsafeURLError("URL invalide") from exc
    if parts.scheme.lower() not in ALLOWED_SCHEMES:
        raise UnsafeURLError(f"schéma non autorisé : {parts.scheme or 'aucun'}")
    if parts.username or parts.password:
        raise UnsafeURLError("identifiants interdits dans l'URL")
    host = (parts.hostname or "").rstrip(".").lower()
    if not host:
        raise UnsafeURLError("hôte manquant")
    if port is not None and not 1 <= port <= 65535:
        raise UnsafeURLError("port invalide")
    if settings.allow_private_urls:
        return host
    if host in BLOCKED_HOSTNAMES or host.endswith((".localhost", ".local", ".internal", ".lan", ".home.arpa")):
        raise UnsafeURLError("hôte interne refusé")
    try:
        ip = ipaddress.ip_address(host.strip("[]"))
    except ValueError:
        if "." not in host:  # nom court : service Docker (api, mcp, ollama) ou machine du réseau local
            raise UnsafeURLError("hôte interne refusé") from None
        return host
    if not _is_public(ip):
        raise UnsafeURLError("adresse IP non publique refusée")
    return host


async def _resolve(host: str) -> set[str]:
    infos = await asyncio.get_running_loop().getaddrinfo(host, None, type=socket.SOCK_STREAM)
    return {info[4][0] for info in infos}


async def ensure_public_url(url: str) -> None:
    """Vérifie la syntaxe puis résout le nom : toutes les adresses obtenues doivent être publiques."""
    host = check_url_syntax(url)
    if settings.allow_private_urls:
        return
    try:
        ipaddress.ip_address(host.strip("[]"))
        return  # adresse IP littérale déjà vérifiée
    except ValueError:
        pass
    try:
        addresses = await _resolve(host)
    except socket.gaierror as exc:
        raise UnsafeURLError("nom de domaine introuvable") from exc
    if not addresses:
        raise UnsafeURLError("nom de domaine introuvable")
    for address in addresses:
        if not _is_public(ipaddress.ip_address(address.split("%")[0])):
            raise UnsafeURLError("le domaine pointe vers une adresse non publique")
