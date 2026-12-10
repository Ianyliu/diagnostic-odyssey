#!/usr/bin/env python3
"""Build an UNREVIEWED county-level candidate for the map and spatial-association preview.

Outputs a candidate artifact (never a reviewed one) holding, for every county of one state:
  * CDC PLACES county estimates (crude prevalence with the published 95% confidence limits) for a
    fixed list of access, health-status and social-need measures (issue #29);
  * when CENSUS_API_KEY is set, the four ACS 5-year Data Profile percentages already used statewide
    (same variable ids and vintage as acs_2024_5year_variables.v1.json) with their 90% margins;
  * a generalized boundary, pre-projected to SVG path data;
  * first-order contiguity from the Census County Adjacency File.

Nothing is computed, smoothed or imputed here: every value is copied from its publisher, and a
withheld or annotated value becomes null. PLACES values are themselves model-based small-area
estimates, which the artifact states. The candidate stays outside the Planning Brief and its
exports until it passes the review and promotion workflow in docs/analytical-release-workflow.md.

Standard library only. Usage:
    python3 analysis/local_context/county_candidate.py --output artifacts/candidates/<dir>
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
ACS_CONFIG_PATH = Path(__file__).resolve().parent / "config" / "acs_2024_5year_variables.v1.json"
# Generic client string: no project or operator identity is sent to the data provider.
USER_AGENT = "county-context-candidate/1.0"
ADJACENCY_URLS = (
    "https://www2.census.gov/geo/docs/reference/county_adjacency/county_adjacency2024.txt",
    "https://www2.census.gov/geo/docs/reference/county_adjacency/county_adjacency2023.txt",
)
TIGERWEB_SERVICE = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer"
# CDC PLACES county release on the CDC open-data portal (Socrata). Keyless; one state per request.
PLACES_URL = "https://data.cdc.gov/resource/swc5-untb.json"
# Fixed, ordered measure list. A measure absent from the current release is skipped, never substituted.
PLACES_MEASURES = (
    "ACCESS2",     # no health insurance, adults 18-64
    "CHECKUP",     # routine checkup within the past year
    "MHLTH",       # frequent mental distress
    "DEPRESSION",  # depression
    "GHLTH",       # fair or poor self-rated health
    "DISABILITY",  # any disability
    "LACKTRPT",    # lack of reliable transportation
    "ISOLATION",   # feeling socially isolated
)
PLACES_DISPLAY_LABELS = {"ACCESS2": "Lack of health insurance (ages 18–64)", "GHLTH": "Fair or poor self-rated health"}
VIEWBOX_WIDTH = 960.0
VIEWBOX_PADDING = 12.0
# Census uses large negative sentinels for estimates that are suppressed or not applicable.
SENTINEL_FLOOR = -1_000_000.0


class CandidateError(RuntimeError):
    """The upstream contract changed or the candidate would be incomplete."""


def fetch(url: str, attempts: int = 3, *, public_url: str | None = None) -> bytes:
    last: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=90) as response:
                return response.read()
        except Exception as exc:  # noqa: BLE001 - retried, then reported with the URL
            last = exc
            time.sleep(0.8 * attempt)
    detail = type(last).__name__ if public_url else str(last)
    raise CandidateError(f"Failed to fetch {public_url or url}: {detail}")


def source_record(name: str, url: str, payload: bytes, retrieved_at: str) -> dict[str, Any]:
    return {
        "source_name": name,
        "source_locator": url,
        "sha256": hashlib.sha256(payload).hexdigest(),
        "byte_size": len(payload),
        "retrieved_at": retrieved_at,
    }


def parse_number(raw: Any) -> float | None:
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(value) or value <= SENTINEL_FLOOR:
        return None
    return value


def fetch_places(state_abbr: str, state_fips: str, retrieved_at: str) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    query = urllib.parse.urlencode({
        "$where": f"stateabbr='{state_abbr}' AND datavaluetypeid='CrdPrv'",
        "$limit": "20000",
        "$order": "locationid,measureid,year",
    })
    url = f"{PLACES_URL}?{query}"
    payload = fetch(url)
    try:
        rows = json.loads(payload)
    except json.JSONDecodeError as exc:
        raise CandidateError(f"PLACES response was not JSON ({exc.msg})") from exc
    if not isinstance(rows, list) or not rows:
        raise CandidateError("PLACES returned no county rows for the state")
    counties: dict[str, dict[str, Any]] = {}
    described: dict[str, dict[str, Any]] = {}
    for row in rows:
        fips = str(row.get("locationid", ""))
        measure = row.get("measureid")
        if len(fips) != 5 or not fips.startswith(state_fips) or measure not in PLACES_MEASURES:
            continue
        indicator_id = f"county.places.{measure.lower()}"
        value = parse_number(row.get("data_value"))
        low = parse_number(row.get("low_confidence_limit"))
        high = parse_number(row.get("high_confidence_limit"))
        county = counties.setdefault(fips, {"name": str(row.get("locationname", "")).strip(), "values": {}})
        # Rows are ordered by year, so the latest release year wins for each county and measure.
        county["values"][indicator_id] = (
            None if value is None else {"value": value, "interval_low": low, "interval_high": high}
        )
        described[indicator_id] = {
            "indicator_id": indicator_id,
            "label": PLACES_DISPLAY_LABELS.get(measure) or str(row.get("short_question_text") or row.get("measure") or measure),
            "definition": str(row.get("measure", "")),
            "unit": "percent",
            "category": str(row.get("category", "")),
            "source_ref": "cdc-places-county",
            "source_measure_id": measure,
            "source_release_vintage": f"CDC PLACES county release; {row.get('datasource', 'BRFSS')} {row.get('year', '')}".strip(),
            "estimate_type": "Model-based crude prevalence (small-area estimate)",
            "interval_label": "95% confidence limits as published",
        }
    if not counties:
        raise CandidateError("PLACES rows did not contain any of the configured measures")
    indicators = [described[f"county.places.{m.lower()}"] for m in PLACES_MEASURES if f"county.places.{m.lower()}" in described]
    for county in counties.values():
        for indicator in indicators:
            county["values"].setdefault(indicator["indicator_id"], None)
    return counties, indicators, source_record("CDC PLACES: Local Data for Better Health, County Data", url, payload, retrieved_at)


def fetch_acs(config: dict[str, Any], state_fips: str, api_key: str, retrieved_at: str) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    fields = ["NAME"]
    for spec in config["variables"]:
        fields += [spec["estimate"], spec["moe"], spec["estimate_annotation"], spec["moe_annotation"]]
    public_query = urllib.parse.urlencode({"get": ",".join(fields), "for": "county:*", "in": f"state:{state_fips}"})
    public_url = f"{config['base_url']}?{public_query}"
    # The key authenticates the request only; it is never written to the artifact or to logs.
    payload = fetch(f"{public_url}&{urllib.parse.urlencode({'key': api_key})}", public_url=public_url)
    try:
        rows = json.loads(payload)
    except json.JSONDecodeError as exc:
        raise CandidateError(f"ACS response was not JSON ({exc.msg})") from exc
    header, body = rows[0], rows[1:]
    if header[: len(fields)] != fields or "county" not in header:
        raise CandidateError("ACS response header does not match the requested variables")
    counties: dict[str, dict[str, Any]] = {}
    for row in body:
        record = dict(zip(header, row))
        fips = f"{record['state']}{record['county']}"
        values: dict[str, Any] = {}
        for spec in config["variables"]:
            annotated = bool(record.get(spec["estimate_annotation"])) or bool(record.get(spec["moe_annotation"]))
            estimate = parse_number(record.get(spec["estimate"]))
            moe = parse_number(record.get(spec["moe"]))
            # An annotated or withheld estimate is carried as missing, never as zero.
            values[spec["indicator_id"].replace("wv.acs.", "county.acs.")] = (
                None if annotated or estimate is None else {
                    "value": estimate,
                    "interval_low": None if moe is None else round(estimate - moe, 4),
                    "interval_high": None if moe is None else round(estimate + moe, 4),
                }
            )
        counties[fips] = {"name": record["NAME"].split(",")[0].strip(), "values": values}
    indicators = [
        {
            "indicator_id": spec["indicator_id"].replace("wv.acs.", "county.acs."),
            "label": spec["label"],
            "definition": spec["expected_estimate_label"].replace("!!", " / "),
            "unit": "percent",
            "category": "Census ACS access conditions",
            "source_ref": "acs-5year-profile-county",
            "source_measure_id": spec["estimate"],
            "source_release_vintage": config["vintage"],
            "estimate_type": "Survey estimate",
            "interval_label": "Published 90% margin of error",
        }
        for spec in config["variables"]
    ]
    return counties, indicators, source_record(config["dataset"], public_url, payload, retrieved_at)


def fetch_adjacency(state_fips: str, known: set[str], retrieved_at: str) -> tuple[dict[str, list[str]], dict[str, Any]]:
    last: Exception | None = None
    for url in ADJACENCY_URLS:
        try:
            payload = fetch(url, attempts=2)
        except CandidateError as exc:
            last = exc
            continue
        neighbours: dict[str, set[str]] = {fips: set() for fips in known}
        for line in payload.decode("utf-8", errors="replace").splitlines()[1:]:
            parts = [part.strip() for part in line.split("|")]
            if len(parts) < 4:
                continue
            origin, neighbour = parts[1], parts[3]
            # Within-state contiguity only: the preview describes one state.
            if origin in known and neighbour in known and origin != neighbour:
                neighbours[origin].add(neighbour)
                neighbours[neighbour].add(origin)
        if not any(neighbours.values()):
            raise CandidateError(f"No within-state adjacency rows found in {url}")
        return {fips: sorted(values) for fips, values in sorted(neighbours.items())}, source_record(
            "Census County Adjacency File", url, payload, retrieved_at
        )
    raise CandidateError(f"County adjacency file unavailable: {last}")


def fetch_boundaries(state_fips: str, retrieved_at: str) -> tuple[dict[str, list[list[list[float]]]], dict[str, Any]]:
    layers = json.loads(fetch(f"{TIGERWEB_SERVICE}?f=json")).get("layers", [])
    layer_id = next((layer["id"] for layer in layers if layer.get("name") == "Counties"), None)
    if layer_id is None:
        raise CandidateError("TIGERweb State_County service has no layer named Counties")
    query = urllib.parse.urlencode({
        "where": f"STATE='{state_fips}'",
        "outFields": "GEOID,BASENAME",
        "outSR": "4326",
        "f": "geojson",
        "maxAllowableOffset": "0.004",
        "geometryPrecision": "4",
    })
    url = f"{TIGERWEB_SERVICE}/{layer_id}/query?{query}"
    payload = fetch(url)
    features = json.loads(payload).get("features", [])
    rings: dict[str, list[list[list[float]]]] = {}
    for feature in features:
        geometry = feature["geometry"]
        polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
        # Exterior rings only: interior holes do not occur for county boundaries in this state.
        rings[feature["properties"]["GEOID"]] = [polygon[0] for polygon in polygons]
    return rings, source_record("TIGERweb generalized county boundaries", url, payload, retrieved_at)


def project(rings: dict[str, list[list[list[float]]]]) -> tuple[dict[str, dict[str, Any]], list[float]]:
    """Equirectangular projection at the state's mid-latitude, fitted to a fixed-width viewBox."""
    points = [point for county in rings.values() for ring in county for point in ring]
    lon_min, lon_max = min(p[0] for p in points), max(p[0] for p in points)
    lat_min, lat_max = min(p[1] for p in points), max(p[1] for p in points)
    k = math.cos(math.radians((lat_min + lat_max) / 2))
    scale = (VIEWBOX_WIDTH - 2 * VIEWBOX_PADDING) / ((lon_max - lon_min) * k)
    height = (lat_max - lat_min) * scale + 2 * VIEWBOX_PADDING

    def to_xy(point: list[float]) -> tuple[float, float]:
        return (
            round((point[0] - lon_min) * k * scale + VIEWBOX_PADDING, 1),
            round((lat_max - point[1]) * scale + VIEWBOX_PADDING, 1),
        )

    shapes: dict[str, dict[str, Any]] = {}
    for fips, county in rings.items():
        segments: list[str] = []
        largest: list[tuple[float, float]] = []
        for ring in county:
            xy = [to_xy(point) for point in ring]
            deduped = [xy[0]] + [b for a, b in zip(xy, xy[1:]) if a != b]
            if len(deduped) < 4:
                continue
            segments.append("M" + "L".join(f"{x:g},{y:g}" for x, y in deduped[:-1]) + "Z")
            if len(deduped) > len(largest):
                largest = deduped
        if not segments:
            raise CandidateError(f"County {fips} has no usable boundary ring")
        shapes[fips] = {
            "path": "".join(segments),
            # Label anchor: vertex mean of the largest ring (adequate for compact county shapes).
            "centroid": [round(sum(x for x, _ in largest) / len(largest), 1), round(sum(y for _, y in largest) / len(largest), 1)],
        }
    return shapes, [0, 0, VIEWBOX_WIDTH, round(height, 1)]


def git_head() -> str | None:
    """Return the revision only when it contains the generator and config used for this run."""
    try:
        git = ["git", "-C", str(ROOT)]
        commit = subprocess.check_output([*git, "rev-parse", "HEAD"], text=True, timeout=5).strip()
        for path in (Path(__file__).resolve(), ACS_CONFIG_PATH):
            committed = subprocess.check_output(
                [*git, "show", f"{commit}:{path.relative_to(ROOT).as_posix()}"], stderr=subprocess.DEVNULL, timeout=5
            )
            if committed != path.read_bytes():
                return None
        return commit
    except (OSError, subprocess.SubprocessError):
        return None


STATE_ABBREVIATIONS = {"54": "WV"}


def build(output: Path) -> Path:
    config = json.loads(ACS_CONFIG_PATH.read_text(encoding="utf-8"))
    state_fips = config["geography"]["state_fips"]
    state_abbr = STATE_ABBREVIATIONS[state_fips]
    retrieved_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    counties, indicators, places_source = fetch_places(state_abbr, state_fips, retrieved_at)
    sources = [places_source]
    api_key = os.environ.get("CENSUS_API_KEY", "").strip()
    if api_key:
        acs, acs_indicators, acs_source = fetch_acs(config, state_fips, api_key, retrieved_at)
        if set(acs) != set(counties):
            raise CandidateError("County sets differ between PLACES and ACS")
        for fips, record in acs.items():
            counties[fips]["values"].update(record["values"])
        indicators += acs_indicators
        sources.append(acs_source)

    adjacency, adjacency_source = fetch_adjacency(state_fips, set(counties), retrieved_at)
    rings, boundary_source = fetch_boundaries(state_fips, retrieved_at)
    shapes, view_box = project(rings)
    if set(counties) != set(shapes) or set(counties) != set(adjacency):
        raise CandidateError("County sets differ between indicator values, boundaries and adjacency")

    artifact = {
        "manifest": {
            "artifact_version": output.name,
            "release_status": "candidate_unreviewed",
            "generated_at": retrieved_at,
            "code_commit": git_head(),
            "generator": "analysis/local_context/county_candidate.py",
        },
        "geography": {
            "state": config["geography"]["name"],
            "state_fips": state_fips,
            "geography_type": "county",
            "county_count": len(counties),
        },
        "indicators": indicators,
        "view_box": view_box,
        "counties": [
            {"fips": fips, "name": counties[fips]["name"], **shapes[fips], "values": counties[fips]["values"]}
            for fips in sorted(counties)
        ],
        "adjacency": adjacency,
        "sources": sources + [boundary_source, adjacency_source],
        "limitations": [
            "Unreviewed candidate: not part of the reviewed release and excluded from the Planning Brief and every export.",
            "CDC PLACES values are model-based small-area estimates for the population stated in each indicator definition. They are not Long COVID prevalence, burden or cost, and neighbouring counties can look alike partly because the model shares information across areas.",
            "County estimates carry wide intervals; small counties can differ by chance alone.",
            "Boundaries are generalized for display; contiguity comes from the Census County Adjacency File, within the state only.",
        ],
    }
    output.mkdir(parents=True, exist_ok=True)
    target = output / "county-context.candidate.json"
    body = json.dumps(artifact, ensure_ascii=False, separators=(",", ":"), sort_keys=False) + "\n"
    target.write_text(body, encoding="utf-8")
    (output / "SHA256SUMS").write_text(
        f"{hashlib.sha256(body.encode('utf-8')).hexdigest()}  county-context.candidate.json\n", encoding="utf-8"
    )
    return target


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--output", required=True, type=Path, help="Candidate directory to create")
    args = parser.parse_args()
    try:
        target = build(args.output)
    except CandidateError as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1
    artifact = json.loads(target.read_text(encoding="utf-8"))
    missing = sum(1 for county in artifact["counties"] for value in county["values"].values() if value is None)
    print(f"PASS: {len(artifact['counties'])} counties, {len(artifact['indicators'])} indicators "
          f"({', '.join(i['source_measure_id'] for i in artifact['indicators'])}), {missing} missing values, "
          f"{target.stat().st_size} bytes -> {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
