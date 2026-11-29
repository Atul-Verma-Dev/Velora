"""The support assistant's UI knowledge must match the storefront source.

These tests are the guard against the assistant describing a button or a page
that does not exist: every route and every label in `site_knowledge` is checked
against the frontend, and every frontend route must be described.
"""

import pathlib
import re

from app.services import site_knowledge

FRONTEND_SRC = pathlib.Path(__file__).resolve().parents[2] / "frontend" / "src"
APP_JSX = FRONTEND_SRC / "App.jsx"

ROUTE_PARAM = re.compile(r"<([A-Za-z]+)>")


def _app_routes() -> set[str]:
    paths = set(re.findall(r'path="([^"]+)"', APP_JSX.read_text(encoding="utf-8")))
    return {p for p in paths if p != "*"}


def _normalise(route: str) -> str:
    return ROUTE_PARAM.sub(lambda m: f":{m.group(1)}", route)


def _knowledge_routes() -> set[str]:
    routes: set[str] = set()
    for page in site_knowledge.PAGES:
        routes.add(_normalise(page["route"]))
        routes.update(_normalise(route) for route in page.get("also", []))
    return routes


def test_every_frontend_route_is_described():
    missing = _app_routes() - _knowledge_routes()
    assert not missing, f"routes shipped but not described to the assistant: {sorted(missing)}"


def test_every_described_route_exists():
    extra = _knowledge_routes() - _app_routes()
    assert not extra, f"assistant describes routes that do not exist: {sorted(extra)}"


def test_every_label_exists_in_the_frontend_source():
    source = "\n".join(
        path.read_text(encoding="utf-8", errors="ignore")
        for path in FRONTEND_SRC.rglob("*")
        if path.suffix in {".jsx", ".js"}
    ).lower()
    missing = sorted(
        {
            label
            for page in site_knowledge.PAGES
            for label in page["labels"]
            if label.lower() not in source
        }
    )
    assert not missing, f"assistant names labels that are not in the UI: {missing}"


def test_absent_features_are_stated():
    rendered = site_knowledge.render_knowledge()
    assert "WHAT THIS SITE DOES NOT HAVE" in rendered
    assert "No customer-care phone number" in rendered
    assert "No real payments" in rendered
    assert "No separate 'Order History' page" in rendered


def test_knowledge_covers_the_tricky_facts():
    rendered = site_knowledge.render_knowledge()
    # These are the facts the assistant used to get wrong.
    assert "VELORA10" in rendered
    assert "no price slider" in rendered
    assert "pincode box exists only here" in rendered
    assert "there is no separate tracking page" in rendered
    assert "Image search is supported" in rendered
