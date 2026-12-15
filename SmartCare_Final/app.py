from flask import Flask, jsonify, request, render_template
from pathlib import Path
import sqlite3
from datetime import date, datetime
from scheduler import schedule_appointments

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "smartcare.db"

app = Flask(__name__)

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db():
    with get_db() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS patients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            age INTEGER NOT NULL CHECK(age BETWEEN 1 AND 120),
            gender TEXT NOT NULL,
            phone TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS doctors (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            specialty TEXT NOT NULL,
            start_time TEXT NOT NULL DEFAULT '09:00',
            end_time TEXT NOT NULL DEFAULT '17:00'
        );
        CREATE TABLE IF NOT EXISTS rooms (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS appointments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_id INTEGER NOT NULL,
            doctor_id TEXT NOT NULL,
            appointment_date TEXT NOT NULL,
            preferred_time TEXT NOT NULL,
            scheduled_time TEXT,
            duration INTEGER NOT NULL CHECK(duration IN (30, 60)),
            room_id TEXT,
            status TEXT NOT NULL DEFAULT 'Pending',
            FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE,
            FOREIGN KEY(doctor_id) REFERENCES doctors(id),
            FOREIGN KEY(room_id) REFERENCES rooms(id)
        );
        """)

        doctors = [
            ("D1", "Dr. Ali", "Cardiology", "09:00", "17:00"),
            ("D2", "Dr. Sara", "Pediatrics", "09:00", "17:00"),
            ("D3", "Dr. Mohamed", "Neurology", "09:00", "17:00"),
        ]
        rooms = [("R101", "Room 101"), ("R102", "Room 102"), ("R103", "Room 103")]
        db.executemany("INSERT OR IGNORE INTO doctors VALUES (?, ?, ?, ?, ?)", doctors)
        db.executemany("INSERT OR IGNORE INTO rooms VALUES (?, ?)", rooms)

        if db.execute("SELECT COUNT(*) FROM patients").fetchone()[0] == 0:
            demo_patients = [
                ("Test Patient 01", 21, "Male", "0000000001"),
                ("Test Patient 02", 24, "Female", "0000000002"),
                ("Test Patient 03", 29, "Male", "0000000003"),
                ("Test Patient 04", 32, "Female", "0000000004"),
                ("Test Patient 05", 27, "Male", "0000000005"),
                ("Test Patient 06", 35, "Female", "0000000006"),
                ("Test Patient 07", 41, "Male", "0000000007"),
                ("Test Patient 08", 23, "Female", "0000000008"),
                ("Test Patient 09", 38, "Male", "0000000009"),
                ("Test Patient 10", 30, "Female", "0000000010"),
            ]
            db.executemany(
                "INSERT INTO patients(name, age, gender, phone) VALUES (?, ?, ?, ?)",
                demo_patients
            )

def valid_appointment_values(appt_date, preferred_time):
    """Return True when date and time use the expected HTML input formats."""
    try:
        datetime.strptime(appt_date, "%Y-%m-%d")
        parsed_time = datetime.strptime(preferred_time, "%H:%M").time()
    except (TypeError, ValueError):
        return False

    # Doctors work from 09:00 to 17:00; the latest selectable start is 16:30.
    return datetime.strptime("09:00", "%H:%M").time() <= parsed_time <= datetime.strptime("16:30", "%H:%M").time()


def row_dict(row):
    return dict(row) if row else None

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/api/dashboard")
def dashboard():
    with get_db() as db:
        patients_count = db.execute("SELECT COUNT(*) FROM patients").fetchone()[0]
        doctors_count = db.execute("SELECT COUNT(*) FROM doctors").fetchone()[0]
        appointments_count = db.execute("SELECT COUNT(*) FROM appointments").fetchone()[0]
        rooms_count = db.execute("SELECT COUNT(*) FROM rooms").fetchone()[0]
        available_today = db.execute("""
            SELECT COUNT(*) FROM rooms r
            WHERE NOT EXISTS (
                SELECT 1 FROM appointments a
                WHERE a.room_id = r.id AND a.status='Confirmed'
                AND a.appointment_date=? 
            )
        """, (date.today().isoformat(),)).fetchone()[0]
        return jsonify({
            "totalPatients": patients_count,
            "totalDoctors": doctors_count,
            "totalAppointments": appointments_count,
            "availableRooms": available_today,
            "totalRooms": rooms_count
        })

@app.get("/api/patients")
def get_patients():
    with get_db() as db:
        rows = db.execute("SELECT * FROM patients ORDER BY id DESC").fetchall()
        return jsonify([row_dict(r) for r in rows])

@app.post("/api/patients")
def add_patient():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    gender = str(data.get("gender", "")).strip()
    phone = str(data.get("phone", "")).strip()
    try:
        age = int(data.get("age"))
    except (TypeError, ValueError):
        return jsonify(error="Age must be a whole number."), 400
    if not name or not gender or not phone or not 1 <= age <= 120:
        return jsonify(error="Enter a valid name, age, gender, and phone."), 400
    with get_db() as db:
        cur = db.execute(
            "INSERT INTO patients(name, age, gender, phone) VALUES (?, ?, ?, ?)",
            (name, age, gender, phone)
        )
        return jsonify({"id": cur.lastrowid, "name": name, "age": age,
                        "gender": gender, "phone": phone}), 201

@app.put("/api/patients/<int:patient_id>")
def update_patient(patient_id):
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    gender = str(data.get("gender", "")).strip()
    phone = str(data.get("phone", "")).strip()
    try:
        age = int(data.get("age"))
    except (TypeError, ValueError):
        return jsonify(error="Age must be a whole number."), 400
    if not name or not gender or not phone or not 1 <= age <= 120:
        return jsonify(error="Enter valid patient information."), 400
    with get_db() as db:
        cur = db.execute(
            "UPDATE patients SET name=?, age=?, gender=?, phone=? WHERE id=?",
            (name, age, gender, phone, patient_id)
        )
        if not cur.rowcount:
            return jsonify(error="Patient not found."), 404
        return jsonify(success=True)

@app.delete("/api/patients/<int:patient_id>")
def delete_patient(patient_id):
    with get_db() as db:
        db.execute("DELETE FROM appointments WHERE patient_id=?", (patient_id,))
        cur = db.execute("DELETE FROM patients WHERE id=?", (patient_id,))
        if not cur.rowcount:
            return jsonify(error="Patient not found."), 404
        return jsonify(success=True)

@app.get("/api/doctors")
def get_doctors():
    with get_db() as db:
        return jsonify([row_dict(r) for r in db.execute("SELECT * FROM doctors ORDER BY id")])

@app.get("/api/rooms")
def get_rooms():
    with get_db() as db:
        rows = db.execute("""
            SELECT r.id, r.name,
            CASE WHEN EXISTS (
                SELECT 1 FROM appointments a
                WHERE a.room_id=r.id AND a.status='Confirmed'
                AND a.appointment_date=? 
            ) THEN 0 ELSE 1 END AS available_today
            FROM rooms r ORDER BY r.id
        """, (date.today().isoformat(),)).fetchall()
        return jsonify([row_dict(r) for r in rows])

@app.get("/api/appointments")
def get_appointments():
    with get_db() as db:
        rows = db.execute("""
            SELECT a.*, p.name AS patient_name, d.name AS doctor_name,
                   r.name AS room_name
            FROM appointments a
            JOIN patients p ON p.id=a.patient_id
            JOIN doctors d ON d.id=a.doctor_id
            LEFT JOIN rooms r ON r.id=a.room_id
            ORDER BY a.appointment_date, COALESCE(a.scheduled_time,a.preferred_time)
        """).fetchall()
        return jsonify([row_dict(r) for r in rows])

@app.post("/api/appointments")
def add_appointment():
    data = request.get_json(silent=True) or {}
    try:
        patient_id = int(data.get("patient_id"))
        duration = int(data.get("duration", 30))
    except (TypeError, ValueError):
        return jsonify(error="Invalid patient or duration."), 400
    doctor_id = str(data.get("doctor_id", ""))
    appt_date = str(data.get("appointment_date", ""))
    preferred_time = str(data.get("preferred_time", ""))
    if duration not in (30, 60) or not valid_appointment_values(appt_date, preferred_time):
        return jsonify(error="Enter a valid date, time, and duration (30 or 60 minutes)."), 400
    with get_db() as db:
        if not db.execute("SELECT 1 FROM patients WHERE id=?", (patient_id,)).fetchone():
            return jsonify(error="Patient not found."), 400
        if not db.execute("SELECT 1 FROM doctors WHERE id=?", (doctor_id,)).fetchone():
            return jsonify(error="Doctor not found."), 400
        cur = db.execute("""
            INSERT INTO appointments(patient_id, doctor_id, appointment_date,
            preferred_time, duration, status) VALUES (?, ?, ?, ?, ?, 'Pending')
        """, (patient_id, doctor_id, appt_date, preferred_time, duration))
        return jsonify({"id": cur.lastrowid}), 201

@app.put("/api/appointments/<int:appointment_id>")
def update_appointment(appointment_id):
    data = request.get_json(silent=True) or {}
    try:
        patient_id = int(data.get("patient_id"))
        duration = int(data.get("duration", 30))
    except (TypeError, ValueError):
        return jsonify(error="Invalid patient or duration."), 400
    doctor_id = str(data.get("doctor_id", ""))
    appt_date = str(data.get("appointment_date", ""))
    preferred_time = str(data.get("preferred_time", ""))
    if duration not in (30, 60) or not valid_appointment_values(appt_date, preferred_time):
        return jsonify(error="Enter a valid date, time, and duration (30 or 60 minutes)."), 400
    with get_db() as db:
        valid = db.execute("SELECT 1 FROM patients WHERE id=?", (patient_id,)).fetchone()
        valid_doctor = db.execute("SELECT 1 FROM doctors WHERE id=?", (doctor_id,)).fetchone()
        if not valid or not valid_doctor:
            return jsonify(error="Choose an existing patient and doctor."), 400
        cur = db.execute("""
            UPDATE appointments SET patient_id=?, doctor_id=?, appointment_date=?,
            preferred_time=?, duration=?, scheduled_time=NULL, room_id=NULL, status='Pending'
            WHERE id=?
        """, (patient_id, doctor_id, appt_date, preferred_time, duration, appointment_id))
        if not cur.rowcount:
            return jsonify(error="Appointment not found."), 404
        return jsonify(success=True)

@app.delete("/api/appointments/<int:appointment_id>")
def delete_appointment(appointment_id):
    with get_db() as db:
        cur = db.execute("DELETE FROM appointments WHERE id=?", (appointment_id,))
        if not cur.rowcount:
            return jsonify(error="Appointment not found."), 404
        return jsonify(success=True)

@app.post("/api/schedule")
def run_scheduler():
    result = schedule_appointments(DB_PATH)
    return jsonify(result), (200 if result.get("success") else 409)

@app.get("/api/health")
def health():
    return jsonify(status="ok", database="sqlite")

init_db()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
