"""WN8 calculation for World of Tanks: Modern Armor (WoTStars conventions).

WN8 on an account level, the way WoTStars shows it:
the battle-weighted mean of the per-tank WN8 values.

Verified against WoTStars on 2026-12-20:
  wALTERwEGO lifetime -> 2361.1 (WoTStars search: live.wn8 = 2361)
  holgi_blue lifetime -> 1553.6 (WoTStars search: live.wn8 = 1553)
"""

from __future__ import annotations


def wn8_tank(stats: dict, averages: dict) -> float:
    """WN8 for one tank.

    stats: dict with battles, wins, damage_dealt, frags, spotted,
           dropped_capture_points (Wargaming field names).
    averages: the tankopedia "averages.special" dict for the tank.
    """
    battles = stats.get("battles", 0)
    if not battles:
        return 0.0

    r_dmg = stats["damage_dealt"] / battles
    r_spot = stats["spotted"] / battles
    r_frag = stats["frags"] / battles
    r_win = stats["wins"] / battles * 100.0
    r_dcp = stats.get("dropped_capture_points", 0) / battles

    a = r_dmg / averages["dpb"]
    u = r_spot / averages["spb"]
    h = r_frag / averages["kpb"]
    m = r_win / averages["winrate"]
    exp_dcp = averages.get("droppedCapturePointsPerBattle") or 1e-4
    v = r_dcp / exp_dcp

    w = max(0.0, (m - 0.71) / (1.0 - 0.71))
    k = max(0.0, (a - 0.22) / (1.0 - 0.22))
    o = max(0.0, min(k + 0.2, (h - 0.12) / (1.0 - 0.12)))
    c = max(0.0, min(k + 0.1, (u - 0.38) / (1.0 - 0.38)))
    f = max(0.0, min(k + 0.1, (v - 0.1) / (1.0 - 0.1)))

    return 980 * k + 210 * k * o + 155 * o * c + 75 * f * o + 145 * min(1.8, w)


def account_wn8(tanks: list[tuple[dict, dict]]) -> float:
    """Battle-weighted mean of per-tank WN8.

    tanks: list of (stats, averages) pairs, one per tank that has battles
           in the period. Tanks without tankopedia averages should not be
           passed in.
    """
    counted = sum(s.get("battles", 0) for s, _ in tanks)
    if counted <= 0:
        return 0.0
    return sum(wn8_tank(s, a) * s.get("battles", 0) for s, a in tanks) / counted
