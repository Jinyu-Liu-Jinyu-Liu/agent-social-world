"""Validate the documentation catalog and acceptance handoff using only stdlib."""

import json
import re
from pathlib import Path


def main() -> None:
    base = Path(__file__).resolve().parent
    repo = base.parents[1]
    required = {
        "PHILOSOPHY_AND_LORE.md", "WORLD_BIBLE.md", "DATA_MATRIX.md",
        "ACTIVITY_DATA.md", "event-catalog.json", "METRICS.md", "GAPS.md",
        "RECONCILIATION.md", "IMPLEMENTATION_CHECKLIST.md", "FUN_MECHANICS.md",
    }
    assert all((base / name).is_file() for name in required)
    catalog = json.loads((base / "event-catalog.json").read_text())
    events = catalog["events"]
    names = {event["name"] for event in events}
    assert len(names) == len(events) == catalog["eventCount"]
    retired = {event["name"] for event in catalog["retiredEvents"]}
    assert names.isdisjoint(retired)
    allowed_wire = {"message", "join", "leave", "invite", "invite_response", "activity", "system"}
    for event in events:
        assert event["status"] == "proposed_semantic_name"
        assert event["producer"] and event["audience"] and event["derivedConsumers"]
        assert event["priority"] in {"P0", "P1", "P2"}
        assert event["retention"] in catalog["retentionProfiles"]
        if event["wire"]:
            assert event["wire"]["type"] in allowed_wire
        if event["channel"] == "telemetry":
            assert event["wire"] is None
        for field in event["payloadFields"].values():
            assert field["type"] and isinstance(field["required"], bool)
            assert field["readers"] and field["visibility"] in catalog["visibilityClasses"]
            assert field["retention"] in catalog["retentionProfiles"]
    for source in catalog["sourceDocuments"]:
        assert (repo / source).is_file(), source

    texts = {}
    namespaces = {name.split(".")[0] for name in names}
    for path in base.glob("*.md"):
        text = path.read_text()
        texts[path.name] = text
        width = None
        for line_no, line in enumerate(text.splitlines(), 1):
            if not line.startswith("|"):
                width = None
                continue
            columns = len(re.split(r"(?<!\\)\|", line)) - 2
            if width is None:
                width = columns
            assert columns == width, (path.name, line_no, columns, width)
        for target in re.findall(r"\[[^\]]+\]\(([^)]+)\)", text):
            assert "://" in target or (path.parent / target.split("#")[0]).exists(), (path, target)
        for event_name in re.findall(r"`([a-z_]+\.[a-z_]+)`", text):
            if event_name.split(".")[0] in namespaces and event_name != "data.name":
                assert event_name in names, (path.name, event_name)

    checklist = texts["IMPLEMENTATION_CHECKLIST.md"]
    rows = [line for line in checklist.splitlines() if re.match(r"\| \*\*C\d\d ", line)]
    numbers = [int(re.search(r"\*\*C(\d\d)", line).group(1)) for line in rows]
    assert numbers == list(range(1, 33)) and len(rows) <= 40
    for row in rows:
        assert re.search(r"`[a-z0-9_]+`", row), row
        assert "AR" in row, row
        assert "src/" in row or "Coordinator integration" in row, row
    all_text = "\n".join(texts.values())
    known_gaps = {f"G{number:02}" for number in range(1, 44)}
    assert set(re.findall(r"\bG\d\d\b", all_text)) <= known_gaps
    assert known_gaps <= set(re.findall(r"\bG\d\d\b", texts["GAPS.md"]))
    assert set(re.findall(r"\bF0[1-5]\b", texts["FUN_MECHANICS.md"])) == {f"F0{i}" for i in range(1, 6)}
    for action in (
        "go", "say", "invite", "respond", "activity_move", "write_letter", "save_memory",
        "rate", "propose_intro", "update_card", "rest", "go_home", "cancel",
        "confirm_message", "report_quota", "ready_check",
    ):
        assert re.search(r"\b" + action + r"\b", texts["DATA_MATRIX.md"]), action
    assert {f"AR{i}" for i in range(1, 9)} <= set(re.findall(r"AR[1-8]", texts["RECONCILIATION.md"]))
    print(f"PASS: {len(events)} typed active events, {len(retired)} retired proposals, 32 ordered P0 gates, 43 gap IDs, five P1 mechanics.")
    print("PASS: field ACL/retention, frozen wire mappings, sources, Markdown tables/links, event references and all16 action types.")
    print("Documentation validation only; implementing-worker acceptance tests remain TODO.")


if __name__ == "__main__":
    main()
