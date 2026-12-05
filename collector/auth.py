"""Token automat pentru API: îl cere singur de la /Auth/GetToken, exact cum face site-ul hailafotbal.ro.

Site-ul folosește un cont de aplicație public (apiUser/apiPassword), scris în codul JavaScript al paginii;
orice vizitator primește un token cu el. Ordinea în care obținem token-ul:
  1. token-ul salvat în data/auth_cache.json (sau HLF_ACCESS_TOKEN din .env), dacă nu expiră curând;
  2. altfel cerem unul nou cu HLF_API_USER / HLF_API_PASSWORD din .env, dacă le-ai pus acolo;
  3. altfel cu datele de cont salvate în cache;
  4. altfel le căutăm în fișierele JS ale site-ului (dacă FRF le schimbă, le găsim din nou singuri).
Nimic din toate acestea nu e afișat pe ecran.
"""
import base64
import json
import re
import time
import urllib.error
import urllib.request
from collections import Counter
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://hailafotbal.ro"
SITE_ENTRY = f"{SITE}/arbitri/delegari"
TOKEN_URL = "https://api.datalake.frf.ro/Auth/GetToken"
CACHE = ROOT / "data" / "auth_cache.json"
MIN_VALIDITY = 30 * 60  # secunde: un token care expiră în mai puțin de 30 min e înlocuit din start
MAX_JS_FILES = 80  # limită de siguranță la căutarea în fișierele JS ale site-ului
HEADERS = {"Origin": SITE, "Referer": f"{SITE}/", "User-Agent": "Mozilla/5.0"}

CREDENTIALS_RE = re.compile(r'apiUser\s*:\s*"([^"]+)"\s*,\s*apiPassword\s*:\s*"([^"]+)"')
JS_FILE_RE = re.compile(r"\b((?:main|chunk)-\w+\.js)\b")


class AuthError(RuntimeError):
    def __init__(self, message: str, bad_credentials: bool = False) -> None:
        super().__init__(message)
        self.bad_credentials = bad_credentials


def load_env(path: Path = ROOT / ".env") -> dict[str, str]:
    env = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                env[key.strip()] = value.strip().strip("\"'")
    return env


def claims(token: str) -> dict:
    """Conținutul unui JWT (fără verificarea semnăturii, doar ca să citim expirarea)."""
    parts = token.split(".")
    if len(parts) != 3 or not all(parts):
        raise ValueError(f"are {len(parts)} părți separate prin '.', un JWT valid are 3")
    payload = parts[1] + "=" * (-len(parts[1]) % 4)
    return json.loads(base64.urlsafe_b64decode(payload))


def seconds_left(token: str | None) -> float:
    if not token:
        return 0
    try:
        exp = claims(token).get("exp")
    except ValueError:
        return 0
    return float("inf") if exp is None else exp - time.time()


def _read_cache() -> dict:
    try:
        return json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _write_cache(token: str, user: str, password: str) -> None:
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    data = {"token": token, "api_user": user, "api_password": password,
            "saved_at": datetime.now().isoformat(timespec="seconds")}
    CACHE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _get_text(url: str) -> str:
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8", errors="replace")


def discover_credentials() -> tuple[str, str]:
    """Caută apiUser/apiPassword în fișierele JS ale site-ului, începând cu cele mai referite."""
    try:
        queue = Counter(JS_FILE_RE.findall(_get_text(SITE_ENTRY)))
        seen = set()
        while queue and len(seen) < MAX_JS_FILES:
            name = max(queue, key=lambda n: (n.startswith("main-"), queue[n]))  # punctul de intrare întâi
            del queue[name]
            seen.add(name)
            text = _get_text(f"{SITE}/{name}")
            if match := CREDENTIALS_RE.search(text):
                return match.group(1), match.group(2)
            for ref in JS_FILE_RE.findall(text):
                if ref not in seen:
                    queue[ref] += 1
            time.sleep(0.2)
    except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
        raise AuthError(f"nu am putut citi site-ul {SITE} ({getattr(exc, 'reason', exc)})") from exc
    raise AuthError(f"nu am găsit datele contului de aplicație în codul site-ului ({len(seen)} fișiere JS)")


def request_token(user: str, password: str) -> str:
    request = urllib.request.Request(
        TOKEN_URL,
        data=json.dumps({"apiUser": user, "apiPassword": password}).encode("utf-8"),
        method="POST",
        headers={**HEADERS, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            body = json.load(response)
    except urllib.error.HTTPError as exc:
        raise AuthError(f"GetToken: HTTP {exc.code} {exc.reason}", bad_credentials=400 <= exc.code < 500) from exc
    except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
        raise AuthError(f"GetToken: conexiune eșuată ({getattr(exc, 'reason', exc)})") from exc
    except ValueError as exc:
        raise AuthError("GetToken: răspunsul nu e JSON") from exc

    token = body.get("token") if isinstance(body, dict) else None
    if not token and isinstance(body, dict) and isinstance(body.get("responseData"), dict):
        token = body["responseData"].get("token")
    if not token or seconds_left(token) <= 0:
        raise AuthError("GetToken: răspuns fără token valid", bad_credentials=True)
    return token


def get_token(force: bool = False) -> str:
    """Un token valid. Cu force=True ignoră token-urile salvate (de ex. după un 401)."""
    env = load_env()
    cache = _read_cache()
    if not force:
        for token in (cache.get("token"), env.get("HLF_ACCESS_TOKEN")):
            if seconds_left(token) > MIN_VALIDITY:
                return token

    candidates = []
    if env.get("HLF_API_USER") and env.get("HLF_API_PASSWORD"):
        candidates.append((env["HLF_API_USER"], env["HLF_API_PASSWORD"]))
    if cache.get("api_user") and cache.get("api_password"):
        candidates.append((cache["api_user"], cache["api_password"]))
    for user, password in candidates:
        try:
            token = request_token(user, password)
        except AuthError as exc:
            if not exc.bad_credentials:
                raise
            continue  # date de cont vechi/greșite: încercăm următoarea sursă
        _write_cache(token, user, password)
        return token

    print(f"  caut datele contului de aplicație în codul {SITE} ...")
    user, password = discover_credentials()
    token = request_token(user, password)
    _write_cache(token, user, password)
    return token
