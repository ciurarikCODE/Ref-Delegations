"""Client minimal pentru API-ul folosit de hailafotbal.ro (api.datalake.frf.ro)."""
import json
import time
import urllib.error
import urllib.request
from pathlib import Path

import auth

ROOT = Path(__file__).resolve().parent.parent
API = "https://api.datalake.frf.ro/HaiLaFotbal"
SAMPLES = ROOT / "samples"
PAUSE_SECONDS = 2.0  # pauză între apeluri, ca să nu încărcăm serverul
# Serverul refuză temporar conexiunile după câteva sute de cereri; așteptăm din ce în ce mai mult.
RETRY_DELAYS = (30, 60, 120, 300)

# Listele pe care pagina /arbitri/delegari le încarcă la deschidere (endpoint -> corp cerere).
LIST_ENDPOINTS = {
    "GetCounties": {},
    "GetSeasons": {},
    "GetCompetitions": {"SportsCategoryId": 1},
    "GetCompetitionStages": {},
    "GetCompetitionStageSeries": {},
    "GetCompetitionStageSeriesTourRounds": {},
}


class ApiError(RuntimeError):
    def __init__(self, message: str, status: int | None = None,
                 errors: list | None = None, retryable: bool = False) -> None:
        super().__init__(message)
        self.status = status
        self.errors = errors or []
        self.retryable = retryable


def fetch_token(force: bool = False) -> str:
    try:
        return auth.get_token(force=force)
    except auth.AuthError as exc:
        raise ApiError(f"nu am putut obține token: {exc}", 401) from exc


class Client:
    def __init__(self) -> None:
        self.token = fetch_token()
        self._last_call = 0.0

    def post(self, endpoint: str, payload: dict | None = None):
        delays = iter(RETRY_DELAYS)
        refreshed = False
        while True:
            try:
                return self._post_once(endpoint, payload)
            except ApiError as exc:
                if exc.status == 401 and not refreshed:
                    # token expirat între timp: cerem altul o singură dată, apoi reluăm apelul
                    print(f"  {exc} -> cer un token nou")
                    self.token = fetch_token(force=True)
                    refreshed = True
                    continue
                delay = next(delays, None)
                if not exc.retryable or delay is None:
                    raise
                print(f"  {exc} -> reîncerc în {delay} s")
                time.sleep(delay)

    def _post_once(self, endpoint: str, payload: dict | None):
        wait = PAUSE_SECONDS - (time.monotonic() - self._last_call)
        if wait > 0:
            time.sleep(wait)
        request = urllib.request.Request(
            f"{API}/{endpoint}",
            data=json.dumps(payload or {}).encode("utf-8"),
            method="POST",
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
                "Origin": "https://hailafotbal.ro",
                "Referer": "https://hailafotbal.ro/",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                body = json.load(response)
        except urllib.error.HTTPError as exc:
            hint = " (token respins)" if exc.code == 401 else ""
            retryable = exc.code == 429 or exc.code >= 500
            raise ApiError(f"{endpoint}: HTTP {exc.code} {exc.reason}{hint}", exc.code, retryable=retryable) from exc
        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            reason = getattr(exc, "reason", exc)
            raise ApiError(f"{endpoint}: conexiune eșuată ({reason})", retryable=True) from exc
        finally:
            self._last_call = time.monotonic()

        errors = body.get("erorrMessages") or []  # sic: așa e scris în API
        if errors:
            raise ApiError(f"{endpoint}: {errors}", errors=errors)
        return body.get("responseData")


def save_sample(name: str, data) -> Path:
    SAMPLES.mkdir(exist_ok=True)
    path = SAMPLES / f"{name}.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return path
