"""Obține (sau reînnoiește) token-ul automat și face un singur apel de test (GetSeasons).

Rulare:  python collector/check_token.py           # folosește token-ul salvat, dacă e încă valid
         python collector/check_token.py --new     # cere oricum un token nou
Nu afișează token-ul. Salvează răspunsul în samples/GetSeasons.json.
"""
import sys
from datetime import datetime, timezone

import auth
from api import ApiError, Client, save_sample


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        token = auth.get_token(force="--new" in sys.argv)
    except auth.AuthError as exc:
        print(f"Nu am putut obține token: {exc}")
        return 1

    claims = auth.claims(token)
    if exp := claims.get("exp"):
        exp_dt = datetime.fromtimestamp(exp, tz=timezone.utc).astimezone()
        print(f"Token OK, expiră la: {exp_dt.isoformat(timespec='minutes')} (salvat în {auth.CACHE.relative_to(auth.ROOT)})")
    roles = []
    for key, value in claims.items():
        if key.endswith("/role"):
            roles.extend(value if isinstance(value, list) else [value])
    print(f"Endpoint-uri permise: {len(roles)}")
    for role in sorted(roles):
        print("  ", role.split("/", 1)[-1])

    try:
        data = Client().post("GetSeasons") or []
    except ApiError as exc:
        print(f"Apel GetSeasons eșuat: {exc}")
        return 1
    out = save_sample("GetSeasons", data)
    print(f"GetSeasons OK: {len(data)} sezoane, salvat în {out.relative_to(auth.ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
