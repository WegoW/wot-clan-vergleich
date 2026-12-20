#!/usr/bin/env python3
"""Collect the WoT clan comparison numbers from WoTStars and write data/stats.json.

Runs with the standard library only (Python 3.11+ for zoneinfo).

Data sources
  https://www.wotstars.com/api/tankopedia        expected values per tank
  https://www.wotstars.com/api/tankhistory/<p>:<id>  snapshot timeline per tank

The timeline is the key: every entry is a cumulative snapshot for one tank.
Periods are differences between the latest snapshot and the last snapshot
at or before the period start (WoTStars computes its 30/60/90 days the
same way; verified 2026-12-20 against the WoTStars search values).
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from wn8 import account_wn8

BERLIN = ZoneInfo("Europe/Berlin")
BASE = "https://www.wotstars.com/api"
UA = "Mozilla/5.0 (compatible; wot-clan-vergleich data script; +https://github.com/WegoW/wot-clan-vergleich)"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "stats.json")

CLAN = "BOING"
PLATFORM_LABELS = {"xbox": "Xbox", "ps": "PlayStation", "ps4": "PlayStation", "pc": "PC"}

PLAYERS = [
    {
        "key": "walter",
        "name": "wALTERwEGO",
        "platform": "xbox",
        "account_id": 6062761,
        "since": "2015-07-06",
    },
    {
        "key": "holgi",
        "name": "holgi_blue",
        "platform": "ps",
        "account_id": 1077339650,
        "since": "2016-12-10",
    },
]

# Stats we carry through from the Wargaming snapshot fields.
FIELDS = [
    "battles",
    "wins",
    "damage_dealt",
    "frags",
    "spotted",
    "dropped_capture_points",
    "survived_battles",
    "damage_assisted_track",
    "damage_assisted_radio",
    "damage_assisted_wheel",
]


def fetch_json(url: str, attempts: int = 3) -> dict:
    last_error: Exception | None = None
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(request, timeout=90) as response:
                return json.loads(response.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, ValueError) as error:  # noqa: PERF203
            last_error = error
            if attempt < attempts - 1:
                time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"fetch failed: {url}: {last_error}")


def snapshot_stats(entry_all: dict) -> dict:
    return {field: int(entry_all.get(field, 0) or 0) for field in FIELDS}


def subtract(newer: dict, older: dict) -> dict:
    return {field: int(newer.get(field, 0)) - int(older.get(field, 0)) for field in FIELDS}


def metrics(period: list[tuple[dict, dict]]) -> dict:
    """Aggregate one period from a list of (stats, averages_special) pairs."""
    battles = sum(stats["battles"] for stats, _ in period)
    if battles <= 0:
        return {"battles": 0}

    wins = sum(stats["wins"] for stats, _ in period)
    damage = sum(stats["damage_dealt"] for stats, _ in period)
    frags = sum(stats["frags"] for stats, _ in period)
    spotted = sum(stats["spotted"] for stats, _ in period)
    dcp = sum(stats["dropped_capture_points"] for stats, _ in period)
    survived = sum(stats["survived_battles"] for stats, _ in period)
    assisted = sum(
        stats["damage_assisted_track"]
        + stats["damage_assisted_radio"]
        + stats["damage_assisted_wheel"]
        for stats, _ in period
    )

    return {
        "battles": battles,
        "wins": wins,
        "wn8": int(round(account_wn8(period))),
        "winrate": round(wins / battles * 100, 2),
        "dpb": round(damage / battles, 1),
        "dapb": round((damage + assisted) / battles, 1),
        "kpb": round(frags / battles, 3),
        "kdr": round(frags / max(1, battles - survived), 3),
        "survival": round(survived / battles * 100, 2),
        "spb": round(spotted / battles, 2),
        "dcpb": round(dcp / battles, 2),
    }


def tank_snaps(history: list[dict]) -> dict[int, list[dict]]:
    per_tank: dict[int, list[dict]] = {}
    for entry in history:
        per_tank.setdefault(int(entry["tank_id"]), []).append(entry)
    for snaps in per_tank.values():
        snaps.sort(key=lambda snap: snap["last_battle_time"])
    return per_tank


def base_snapshot(snaps: list[dict], cutoff_ts: float) -> dict | None:
    """Last snapshot at or before the cutoff, or None if all snapshots are newer."""
    chosen = None
    for snap in snaps:
        if snap["last_battle_time"] <= cutoff_ts:
            chosen = snap
        else:
            break
    return chosen


def period_pairs(
    per_tank: dict[int, list[dict]],
    tankopedia: dict,
    cutoff_ts: float | None,
) -> list[tuple[dict, dict]]:
    """Per-tank stats for the period ending now.

    cutoff_ts None means lifetime. Otherwise a tank contributes the
    difference between its latest snapshot and its last snapshot at or
    before the cutoff; tanks with no snapshot at or before the cutoff
    count all their battles (they are new in the window).
    """
    pairs: list[tuple[dict, dict]] = []
    for tank_id, snaps in per_tank.items():
        averages = tankopedia.get(str(tank_id), {}).get("averages", {}).get("special")
        if not averages:
            continue
        latest = snapshot_stats(snaps[-1]["all"])
        if cutoff_ts is None:
            delta = latest
        else:
            base = base_snapshot(snaps, cutoff_ts)
            delta = subtract(latest, snapshot_stats(base["all"])) if base else latest
        if delta["battles"] > 0:
            pairs.append((delta, averages))
    return pairs


def snapshots_for_player(player: dict) -> dict[int, list[dict]]:
    url = f"{BASE}/tankhistory/{player['platform']}:{player['account_id']}"
    payload = fetch_json(url)
    history = payload.get("history") or []
    if not history:
        raise RuntimeError(f"no tank history for {player['name']} ({url})")
    return tank_snaps(history)


def sanity_check(result: dict) -> None:
    problems: list[str] = []

    for key, player in result["players"].items():
        lifetime = player["lifetime"]
        p30 = player["p30"]
        session = player["last_session"]

        if lifetime["battles"] < 1000:
            problems.append(f"{key}: lifetime battles suspiciously low: {lifetime['battles']}")
        if not 0 < lifetime["wn8"] < 6000:
            problems.append(f"{key}: lifetime wn8 out of range: {lifetime['wn8']}")
        if not 0 <= lifetime["winrate"] <= 100:
            problems.append(f"{key}: lifetime winrate out of range: {lifetime['winrate']}")
        if p30.get("battles", 0) > lifetime["battles"]:
            problems.append(f"{key}: p30 battles exceed lifetime")
        if session.get("battles", 0) > p30.get("battles", 0):
            problems.append(f"{key}: session battles exceed p30 battles")
        if session.get("battles", 0) and not 0 <= session.get("winrate", 0) <= 100:
            problems.append(f"{key}: session winrate out of range")

    if problems:
        raise SystemExit("sanity check failed:\n  " + "\n  ".join(problems))


def build_result(now: datetime | None = None) -> dict:
    now = now or datetime.now(BERLIN)
    session_start = now.replace(hour=5, minute=0, second=0, microsecond=0)
    if now < session_start:
        session_start -= timedelta(days=1)
    cutoff30_ts = (now - timedelta(days=30)).timestamp()
    session_start_ts = session_start.timestamp()

    tankopedia = fetch_json(f"{BASE}/tankopedia")

    players_out: dict[str, dict] = {}
    for player in PLAYERS:
        per_tank = snapshots_for_player(player)

        lifetime = metrics(period_pairs(per_tank, tankopedia, None))
        p30 = metrics(period_pairs(per_tank, tankopedia, cutoff30_ts))
        p30["from"] = (now - timedelta(days=30)).date().isoformat()
        p30["to"] = now.date().isoformat()

        # Session: only tanks whose latest snapshot falls inside the session window.
        session_snaps = {
            tank_id: snaps
            for tank_id, snaps in per_tank.items()
            if snaps[-1]["last_battle_time"] >= session_start_ts
        }
        session = metrics(period_pairs(session_snaps, tankopedia, session_start_ts))
        session["date"] = session_start.date().isoformat()

        players_out[player["key"]] = {
            "name": player["name"],
            "platform": player["platform"],
            "platform_label": PLATFORM_LABELS.get(player["platform"], player["platform"]),
            "account_id": player["account_id"],
            "since": player["since"],
            "clan": CLAN,
            "profile_url": f"https://www.wotstars.com/{player['platform']}/{player['account_id']}",
            "lifetime": lifetime,
            "p30": p30,
            "last_session": session,
        }

    return {
        "generated_at": now.isoformat(timespec="seconds"),
        "generated_ts": int(now.timestamp()),
        "source": {"name": "WoTStars", "url": "https://www.wotstars.com"},
        "clan": CLAN,
        "session": {
            "date": session_start.date().isoformat(),
            "starts_at": session_start.isoformat(timespec="seconds"),
            "cutoff_local": "05:00",
        },
        "players": players_out,
    }


def main() -> int:
    try:
        result = build_result()
        sanity_check(result)
    except Exception as error:  # noqa: BLE001
        print(f"ERROR: {error}", file=sys.stderr)
        return 1

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    os.replace(tmp, OUT)

    for key, player in result["players"].items():
        print(
            f"{player['name']:<12} lifetime {player['lifetime']['battles']} battles wn8 "
            f"{player['lifetime']['wn8']} wr {player['lifetime']['winrate']}% | 30d "
            f"{player['p30'].get('battles', 0)} battles wn8 {player['p30'].get('wn8', 0)} | "
            f"session {player['last_session'].get('battles', 0)} battles"
        )
    print(f"wrote {os.path.normpath(OUT)} at {result['generated_at']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
