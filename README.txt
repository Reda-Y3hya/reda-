SMARTCARE HOSPITAL MANAGEMENT SYSTEM
====================================

This version follows the project document's technology stack:
- Frontend: HTML, CSS, JavaScript
- Backend: Python Flask
- Database: SQLite (smartcare.db is created automatically)
- AI: CSP appointment scheduler in Python

RUN ON WINDOWS
--------------
1. Install Python 3.10 or newer.
2. Extract the ZIP.
3. Double-click run.bat.
   Or open Command Prompt in this folder and run:
      py -m pip install -r requirements.txt
      py app.py
4. Open this address in your browser:
      http://127.0.0.1:5000

DEMO LOGIN
----------
Email: admin@smartcare.com
Password: 123456

The demo login is a front-end classroom demonstration only. It is not production authentication.
Do not enter real patient or confidential medical information.

DATABASE
--------
SQLite database is created automatically as smartcare.db when app.py starts.
The database is stored locally in this project folder.
Three doctors and three examination rooms are inserted automatically.
Patients and appointments are added through the interface.

AI SCHEDULER
------------
The Python CSP engine uses:
1. Backtracking
2. MRV (Minimum Remaining Values)
3. Degree Heuristic as an MRV tie-breaker
4. Forward Checking

Hard constraints:
- No overlapping appointments for the same doctor.
- No overlapping appointments in the same room.
- Appointment must fit within the doctor's working hours.
- Appointment duration must be respected.

The scheduler confirms all pending appointments only if it finds a complete valid assignment.
If no complete assignment exists, it leaves pending appointments unchanged and reports failure.

TESTS
-----
Run:
    py -m unittest discover -s tests -v

The tests use temporary SQLite databases and do not modify the main project database.

IMPORTANT PROJECT LIMITATIONS
-----------------------------
This is an educational prototype, not a real hospital system.
The login is a demo gate, not secure user authentication.
No real patient data should be entered.
Scheduling is a hard-constraint CSP prototype. It does not provide medical triage,
emergency prioritization, or a guarantee of minimum waiting time.
