"""Tests for the WN8 module.

The expected numbers were computed once from the formula in the wot-stars
skill reference (references/wotstars-career-api.md) and verified in a
synthetic run; real-world validation was done against the WoTStars API on
2026-12-20 (wALTERwEGO 2361, holgi_blue 1553).
"""

import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))

import wn8  # noqa: E402

AVERAGES = {
    "dpb": 150.0,
    "spb": 1.2,
    "kpb": 0.8,
    "winrate": 50.0,
    "droppedCapturePointsPerBattle": 0.5,
}

TANK_A = {
    "battles": 100,
    "wins": 55,
    "damage_dealt": 20000,
    "frags": 100,
    "spotted": 100,
    "dropped_capture_points": 50,
}

TANK_B = {
    "battles": 50,
    "wins": 20,
    "damage_dealt": 5000,
    "frags": 20,
    "spotted": 40,
    "dropped_capture_points": 5,
}


def test_wn8_tank_known_value():
    assert wn8.wn8_tank(TANK_A, AVERAGES) == pytest.approx(2220.5386, abs=1e-3)


def test_account_wn8_single_tank_equals_tank_value():
    assert wn8.account_wn8([(TANK_A, AVERAGES)]) == pytest.approx(
        wn8.wn8_tank(TANK_A, AVERAGES)
    )


def test_account_wn8_is_battle_weighted_mean():
    expected = (
        wn8.wn8_tank(TANK_A, AVERAGES) * 100 + wn8.wn8_tank(TANK_B, AVERAGES) * 50
    ) / 150
    assert wn8.account_wn8([(TANK_A, AVERAGES), (TANK_B, AVERAGES)]) == pytest.approx(
        expected
    )
    # Sanity: the mean must sit between the two tank values.
    low = wn8.wn8_tank(TANK_B, AVERAGES)
    high = wn8.wn8_tank(TANK_A, AVERAGES)
    assert low < expected < high


def test_zero_battles_gives_zero():
    empty = dict(TANK_A, battles=0)
    assert wn8.wn8_tank(empty, AVERAGES) == 0.0
    assert wn8.account_wn8([]) == 0.0


def test_missing_dcpb_falls_back_to_tiny_denominator():
    av = dict(AVERAGES)
    av.pop("droppedCapturePointsPerBattle")
    # The fallback denominator 1e-4 makes the defence term saturate at k + 0.1.
    assert wn8.wn8_tank(TANK_A, av) == pytest.approx(2271.3260, abs=1e-3)
