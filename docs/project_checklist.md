# SmartCare — Requirements Checklist

| Professor requirement | Implementation status in this package |
|---|---|
| Real problem and proposed solution | Documented in the project PDF supplied by the student; retained in README/context |
| PEAS and environment | Present in the project document; see notes below |
| CSP method | Implemented in `scheduler.py` |
| Backtracking | Implemented |
| MRV | Implemented as minimum current domain size |
| Degree heuristic | Implemented as tie-breaker among remaining same-day variables |
| Forward checking | Implemented by filtering remaining domains after each assignment |
| Patient registration / CRUD | Flask + SQLite |
| Doctor management display | Flask + SQLite seeded doctors |
| Appointment management | Flask + SQLite |
| Room management | Flask + SQLite; availability computed from confirmed bookings today |
| Daily schedule | Displayed in UI |
| Test data | 3 doctors, 3 rooms and 10 clearly fictitious demo patients are seeded; test cases create appointment requests |
| Test report | Automated unit tests in `tests/test_scheduler.py`; run and record actual output |
| Architecture visual | `docs/system_architecture.svg` |
| CSP flowchart | `docs/csp_flowchart.mmd` |
| Example constraint graph | `docs/constraint_graph_example.mmd` |
| Evaluation template | `docs/evaluation_template.csv` (fill with measured run results; no results are fabricated) |
| Constraint graph / flowchart / evaluation charts | Still should be added to the presentation using actual test data; do not invent evaluation values |

## PEAS reminder
- Performance: avoid doctor/room conflicts, schedule as many valid requests as possible, reduce avoidable waiting.
- Environment: hospital, patients, doctors, departments, rooms, appointment requests and schedules.
- Actuators: assign a time and room, confirm appointments, update the schedule, report conflicts.
- Sensors: patient requests, doctor hours, room records, appointment duration and existing bookings.

## Environment classification
The project PDF describes the environment as partially observable, dynamic and multi-agent. Be ready to explain these classifications in the presentation.

## Important
The current scheduler seeks a complete valid assignment for all pending appointments. If any pending appointment makes the full CSP unsatisfiable, it leaves all pending appointments unchanged and reports that no complete schedule was found.
