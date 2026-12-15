import sqlite3
import tempfile
import unittest
from pathlib import Path
from scheduler import schedule_appointments

class SchedulerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp.name) / "test.db"
        db = sqlite3.connect(self.db_path)
        db.executescript("""
        CREATE TABLE doctors(id TEXT PRIMARY KEY, name TEXT, specialty TEXT, start_time TEXT, end_time TEXT);
        CREATE TABLE rooms(id TEXT PRIMARY KEY, name TEXT);
        CREATE TABLE appointments(
          id INTEGER PRIMARY KEY, patient_id INTEGER, doctor_id TEXT, appointment_date TEXT,
          preferred_time TEXT, scheduled_time TEXT, duration INTEGER, room_id TEXT, status TEXT
        );
        INSERT INTO doctors VALUES ('D1','Dr A','General','09:00','17:00');
        INSERT INTO doctors VALUES ('D2','Dr B','General','09:00','17:00');
        INSERT INTO rooms VALUES ('R1','Room 1');
        INSERT INTO rooms VALUES ('R2','Room 2');
        """)
        db.commit()
        db.close()

    def tearDown(self):
        self.temp.cleanup()

    def add_appt(self, patient, doctor, time="09:00", duration=30, day="2030-01-01"):
        db = sqlite3.connect(self.db_path)
        db.execute("""INSERT INTO appointments(patient_id,doctor_id,appointment_date,
          preferred_time,scheduled_time,duration,room_id,status)
          VALUES(?,?,?,?,NULL,?,NULL,'Pending')""",
          (patient, doctor, day, time, duration))
        db.commit()
        db.close()

    def test_two_doctors_can_start_at_same_time_in_different_rooms(self):
        self.add_appt(1, "D1")
        self.add_appt(2, "D2")
        result = schedule_appointments(self.db_path)
        self.assertTrue(result["success"])
        self.assertEqual(result["scheduled"], 2)

    def test_same_doctor_appointments_do_not_overlap(self):
        self.add_appt(1, "D1", "09:00", 60)
        self.add_appt(2, "D1", "09:00", 30)
        result = schedule_appointments(self.db_path)
        self.assertTrue(result["success"])
        db = sqlite3.connect(self.db_path)
        rows = db.execute("SELECT scheduled_time,duration FROM appointments ORDER BY scheduled_time").fetchall()
        db.close()
        self.assertNotEqual(rows[0][0], rows[1][0])

    def test_no_pending_appointments_is_a_successful_noop(self):
        result = schedule_appointments(self.db_path)
        self.assertTrue(result["success"])
        self.assertEqual(result["scheduled"], 0)
        self.assertEqual(result["assignments"], [])

    def test_impossible_request_stays_pending(self):
        self.add_appt(1, "D1", "16:30", 60)
        result = schedule_appointments(self.db_path)
        self.assertFalse(result["success"])
        db = sqlite3.connect(self.db_path)
        status = db.execute("SELECT status FROM appointments").fetchone()[0]
        db.close()
        self.assertEqual(status, "Pending")

if __name__ == "__main__":
    unittest.main()
