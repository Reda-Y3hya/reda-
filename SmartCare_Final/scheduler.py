"""CSP appointment scheduler: Backtracking + MRV + Degree + Forward Checking."""
import sqlite3
from pathlib import Path

def to_minutes(value):
    hour, minute = map(int, value.split(":"))
    return hour * 60 + minute

def from_minutes(value):
    return f"{value // 60:02d}:{value % 60:02d}"

def overlaps(start_a, end_a, start_b, end_b):
    return start_a < end_b and start_b < end_a

def schedule_appointments(db_path):
    db = sqlite3.connect(db_path)
    db.row_factory = sqlite3.Row
    try:
        doctors = {r["id"]: dict(r) for r in db.execute("SELECT * FROM doctors")}
        rooms = [dict(r) for r in db.execute("SELECT * FROM rooms")]
        pending = [dict(r) for r in db.execute(
            "SELECT * FROM appointments WHERE status='Pending' ORDER BY appointment_date, preferred_time"
        )]
        fixed = [dict(r) for r in db.execute(
            "SELECT * FROM appointments WHERE status='Confirmed'"
        )]

        if not pending:
            return {
                "success": True,
                "message": "There are no pending appointments to schedule.",
                "scheduled": 0,
                "failed": 0,
                "algorithm": ["Backtracking", "MRV", "Degree Heuristic", "Forward Checking"],
                "assignments": []
            }

        # Existing confirmed appointments are fixed constraints.
        fixed_assignments = []
        for a in fixed:
            if not a["scheduled_time"] or not a["room_id"]:
                continue
            start = to_minutes(a["scheduled_time"])
            fixed_assignments.append({
                "id": a["id"], "date": a["appointment_date"], "doctor_id": a["doctor_id"],
                "room_id": a["room_id"], "start": start, "end": start + a["duration"]
            })

        domains = {}
        for appointment in pending:
            doctor = doctors.get(appointment["doctor_id"])
            if not doctor:
                domains[appointment["id"]] = []
                continue
            requested = to_minutes(appointment["preferred_time"])
            first = max(to_minutes(doctor["start_time"]), ((requested + 29) // 30) * 30)
            last = to_minutes(doctor["end_time"])
            values = []
            for start in range(first, last - appointment["duration"] + 1, 30):
                end = start + appointment["duration"]
                for room in rooms:
                    candidate = {
                        "appointment_id": appointment["id"],
                        "date": appointment["appointment_date"],
                        "doctor_id": appointment["doctor_id"],
                        "room_id": room["id"],
                        "start": start,
                        "end": end
                    }
                    if any(
                        f["date"] == candidate["date"] and
                        ((f["doctor_id"] == candidate["doctor_id"] and overlaps(start, end, f["start"], f["end"])) or
                         (f["room_id"] == candidate["room_id"] and overlaps(start, end, f["start"], f["end"])))
                        for f in fixed_assignments
                    ):
                        continue
                    values.append(candidate)
            domains[appointment["id"]] = values

        by_id = {a["id"]: a for a in pending}
        assignments = {}

        def compatible(candidate, other):
            if candidate["date"] != other["date"]:
                return True
            same_doctor = candidate["doctor_id"] == other["doctor_id"]
            same_room = candidate["room_id"] == other["room_id"]
            return not (
                (same_doctor or same_room) and
                overlaps(candidate["start"], candidate["end"], other["start"], other["end"])
            )

        def degree(var_id, unassigned):
            # Count actual neighboring variables in the constraint graph:
            # two appointments are neighbors only if at least one pair of
            # their candidate values violates a doctor/room non-overlap constraint.
            count = 0
            for other_id in unassigned:
                if other_id == var_id:
                    continue
                has_conflict = any(
                    not compatible(value_a, value_b)
                    for value_a in domains[var_id]
                    for value_b in domains[other_id]
                )
                if has_conflict:
                    count += 1
            return count

        def choose_mrv(unassigned, current_domains):
            # MRV first; Degree Heuristic breaks ties.
            return min(
                unassigned,
                key=lambda var_id: (
                    len(current_domains[var_id]),
                    -degree(var_id, unassigned),
                    by_id[var_id]["appointment_date"],
                    by_id[var_id]["preferred_time"]
                )
            )

        def backtrack(unassigned, current_domains):
            if not unassigned:
                return True
            var_id = choose_mrv(unassigned, current_domains)
            remaining = [x for x in unassigned if x != var_id]

            for value in current_domains[var_id]:
                if any(not compatible(value, chosen) for chosen in assignments.values()):
                    continue

                assignments[var_id] = value

                # Forward Checking: remove values that conflict with this assignment.
                next_domains = {}
                dead_end = False
                for other_id in remaining:
                    filtered = [
                        option for option in current_domains[other_id]
                        if compatible(value, option)
                    ]
                    if not filtered:
                        dead_end = True
                        break
                    next_domains[other_id] = filtered

                if not dead_end and backtrack(remaining, next_domains):
                    return True

                assignments.pop(var_id, None)

            return False

        solved = backtrack(list(by_id.keys()), domains)
        if not solved:
            return {
                "success": False,
                "message": "No complete conflict-free schedule was found. No appointments were changed. Try changing preferred times or adding capacity.",
                "scheduled": 0,
                "failed": len(pending),
                "algorithm": ["Backtracking", "MRV", "Degree Heuristic", "Forward Checking"]
            }

        for appointment_id, value in assignments.items():
            db.execute("""
                UPDATE appointments
                SET scheduled_time=?, room_id=?, status='Confirmed'
                WHERE id=?
            """, (from_minutes(value["start"]), value["room_id"], appointment_id))
        db.commit()

        return {
            "success": True,
            "message": "All pending appointments were scheduled without doctor or room conflicts.",
            "scheduled": len(assignments),
            "failed": 0,
            "algorithm": ["Backtracking", "MRV", "Degree Heuristic", "Forward Checking"],
            "assignments": [
                {"appointment_id": aid, "time": from_minutes(val["start"]), "room_id": val["room_id"]}
                for aid, val in assignments.items()
            ]
        }
    finally:
        db.close()
