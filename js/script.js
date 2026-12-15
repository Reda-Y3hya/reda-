
/* SmartCare Hospital Management System
   Browser prototype: data is stored in localStorage.
   AI scheduling uses a backtracking CSP search.
*/

"use strict";

const $ = (id) => document.getElementById(id);

const ADMIN_EMAIL = "admin@smartcare.com";
const ADMIN_PASSWORD = "123456";

const DOCTORS = [
    { id: "D1", name: "Dr. Ali", specialty: "Cardiology", start: "09:00", end: "17:00" },
    { id: "D2", name: "Dr. Sara", specialty: "Pediatrics", start: "09:00", end: "17:00" },
    { id: "D3", name: "Dr. Mohamed", specialty: "Neurology", start: "09:00", end: "17:00" }
];

const ROOMS = [
    { id: "R101", name: "Room 101", initiallyAvailable: true },
    { id: "R102", name: "Room 102", initiallyAvailable: false },
    { id: "R103", name: "Room 103", initiallyAvailable: true },
    { id: "R104", name: "Room 104", initiallyAvailable: false },
    { id: "R105", name: "Room 105", initiallyAvailable: true },
    { id: "R106", name: "Room 106", initiallyAvailable: true },
    { id: "R107", name: "Room 107", initiallyAvailable: true },
    { id: "R108", name: "Room 108", initiallyAvailable: true }
];

// STORAGE

function readStore(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}

let patients = readStore("smartcare_patients");
let appointments = readStore("smartcare_appointments");

function saveStore() {
    localStorage.setItem("smartcare_patients", JSON.stringify(patients));
    localStorage.setItem("smartcare_appointments", JSON.stringify(appointments));
}

function safeText(value) {
    return String(value ?? "");
}

function addCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = safeText(value);
    row.appendChild(cell);
    return cell;
}

function addEmptyRow(tbody, columns, message) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = columns;
    cell.className = "empty-row";
    cell.textContent = message;

    row.appendChild(cell);
    tbody.appendChild(row);
}

// NAVIGATION

function showPage(pageId) {
    document.querySelectorAll(".page-view").forEach(page => {
        page.classList.add("hidden");
    });

    const page = $(pageId);

    if (page) {
        page.classList.remove("hidden");
    }

    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.toggle("active", link.dataset.page === pageId);
    });

    if (pageId === "appointments") {
        populateAppointmentPatients();
        populateAppointmentDoctors();
    }

    if (pageId === "scheduler") {
        renderDailySchedule();
    }
}

document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();
        showPage(link.dataset.page);
    });
});

document.querySelectorAll(".clickable-card").forEach(card => {
    card.addEventListener("click", () => {
        showPage(card.dataset.page);
    });
});

// PASSWORD VISIBILITY

$("togglePassword").addEventListener("click", () => {
    const input = $("password");
    const isPassword = input.type === "password";

    input.type = isPassword ? "text" : "password";
    $("togglePassword").textContent = isPassword ? "Hide" : "Show";
});

// LOGIN

$("loginForm").addEventListener("submit", function(event) {
    event.preventDefault();

    const email = $("email").value.trim().toLowerCase();
    const password = $("password").value.trim();

    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
        $("loginMessage").textContent = "";

        $("loginPage").classList.add("hidden");
        $("dashboardPage").classList.remove("hidden");

        showPage("dashboardView");
        updateDashboard();

    } else {
        $("loginMessage").textContent = "Invalid email or password.";
    }
});

// LOGOUT

$("logoutButton").addEventListener("click", () => {
    $("dashboardPage").classList.add("hidden");
    $("loginPage").classList.remove("hidden");

    $("loginForm").reset();
    $("loginMessage").textContent = "";

    $("password").type = "password";
    $("togglePassword").textContent = "Show";
});

// PATIENTS

function renderPatients(filter = "") {
    const tbody = $("patientsTable");
    tbody.innerHTML = "";

    const term = filter.trim().toLowerCase();

    const visible = patients.filter(patient =>
        String(patient.name || "").toLowerCase().includes(term) ||
        String(patient.phone || "").toLowerCase().includes(term)
    );

    if (!visible.length) {
        addEmptyRow(
            tbody,
            6,
            patients.length
                ? "No matching patients found."
                : "No patients registered yet."
        );
        return;
    }

    visible.forEach(patient => {
        const row = document.createElement("tr");

        addCell(row, patient.id);
        addCell(row, patient.name);
        addCell(row, patient.age);
        addCell(row, patient.gender);
        addCell(row, patient.phone);

        const actions = document.createElement("td");

        const edit = document.createElement("button");
        edit.className = "edit-btn";
        edit.textContent = "Edit";
        edit.addEventListener("click", () => editPatient(patient.id));

        const del = document.createElement("button");
        del.className = "delete-btn";
        del.textContent = "Delete";
        del.addEventListener("click", () => deletePatient(patient.id));

        actions.append(edit, del);
        row.appendChild(actions);
        tbody.appendChild(row);
    });
}

function resetPatientForm() {
    $("patientForm").reset();
    $("patientId").value = "";
    $("savePatientButton").textContent = "Save Patient";
    $("patientForm").classList.add("hidden");
}

$("showPatientForm").addEventListener("click", () => {
    resetPatientForm();
    $("patientForm").classList.remove("hidden");
    $("patientName").focus();
});

$("cancelPatientButton").addEventListener("click", resetPatientForm);

$("patientForm").addEventListener("submit", event => {
    event.preventDefault();

    const id = $("patientId").value;

    const patientData = {
        name: $("patientName").value.trim(),
        age: Number($("patientAge").value),
        gender: $("patientGender").value,
        phone: $("patientPhone").value.trim()
    };

    if (
        !patientData.name ||
        !patientData.gender ||
        !patientData.phone ||
        !Number.isInteger(patientData.age) ||
        patientData.age < 1 ||
        patientData.age > 120
    ) {
        alert("Please enter valid patient information.");
        return;
    }

    if (id) {
        const patient = patients.find(p => p.id === id);

        if (patient) {
            Object.assign(patient, patientData);
        }
    } else {
        patients.push({
            id: "P" + Date.now(),
            ...patientData
        });
    }

    saveStore();
    resetPatientForm();
    updateDashboard();
});

function editPatient(id) {
    const patient = patients.find(p => p.id === id);
    if (!patient) return;

    $("patientId").value = patient.id;
    $("patientName").value = patient.name;
    $("patientAge").value = patient.age;
    $("patientGender").value = patient.gender;
    $("patientPhone").value = patient.phone;

    $("savePatientButton").textContent = "Update Patient";
    $("patientForm").classList.remove("hidden");

    $("patientForm").scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

function deletePatient(id) {
    const patient = patients.find(p => p.id === id);

    if (
        !patient ||
        !confirm(`Delete ${patient.name}? Related appointments will also be deleted.`)
    ) {
        return;
    }

    patients = patients.filter(p => p.id !== id);
    appointments = appointments.filter(a => a.patientId !== id);

    saveStore();
    updateDashboard();
}

$("patientSearch").addEventListener("input", event => {
    renderPatients(event.target.value);
});

// DOCTORS

function renderDoctors() {
    const grid = $("doctorsGrid");
    grid.innerHTML = "";

    DOCTORS.forEach(doctor => {
        const card = document.createElement("article");
        card.className = "doctor-card";

        const name = document.createElement("h3");
        name.textContent = doctor.name;

        const specialty = document.createElement("p");
        specialty.textContent = doctor.specialty;

        const hours = document.createElement("p");
        hours.textContent = `Working hours: ${doctor.start} - ${doctor.end}`;

        const status = document.createElement("span");
        status.textContent = "Available";

        card.append(name, specialty, hours, status);
        grid.appendChild(card);
    });
}

// APPOINTMENT DROPDOWNS

function populateAppointmentPatients(selectedId = "") {
    const select = $("appointmentPatient");
    const current = selectedId || select.value;

    select.innerHTML = '<option value="">Select Patient</option>';

    patients.forEach(patient => {
        const option = document.createElement("option");

        option.value = patient.id;
        option.textContent = patient.name;

        select.appendChild(option);
    });

    if (patients.some(p => p.id === current)) {
        select.value = current;
    }
}

function populateAppointmentDoctors(selectedId = "") {
    const select = $("appointmentDoctor");
    const current = selectedId || select.value;

    select.innerHTML = '<option value="">Select Doctor</option>';

    DOCTORS.forEach(doctor => {
        const option = document.createElement("option");

        option.value = doctor.id;
        option.textContent = `${doctor.name} - ${doctor.specialty}`;

        select.appendChild(option);
    });

    if (DOCTORS.some(d => d.id === current)) {
        select.value = current;
    }
}

// APPOINTMENT FORM

function resetAppointmentForm() {
    $("appointmentForm").reset();
    $("appointmentId").value = "";
    $("saveAppointmentButton").textContent = "Save Appointment";
    $("appointmentForm").classList.add("hidden");
}

$("showAppointmentForm").addEventListener("click", () => {
    if (!patients.length) {
        alert("Register a patient before creating an appointment.");
        showPage("patients");
        return;
    }

    resetAppointmentForm();

    populateAppointmentPatients();
    populateAppointmentDoctors();

    $("appointmentDate").min = new Date().toISOString().slice(0, 10);

    $("appointmentForm").classList.remove("hidden");
});

$("cancelAppointmentButton").addEventListener("click", resetAppointmentForm);

$("appointmentForm").addEventListener("submit", event => {
    event.preventDefault();

    const id = $("appointmentId").value;
    const patientId = $("appointmentPatient").value;
    const doctorId = $("appointmentDoctor").value;
    const date = $("appointmentDate").value;
    const time = $("appointmentTime").value;
    const duration = Number($("appointmentDuration").value);

    if (
        !patients.some(p => p.id === patientId) ||
        !DOCTORS.some(d => d.id === doctorId) ||
        !date ||
        !time ||
        ![30, 60].includes(duration)
    ) {
        alert("Please complete all appointment fields.");
        return;
    }

    const existing = appointments.find(a => a.id === id);

    const appointment = {
        id: id || "A" + Date.now(),
        patientId,
        doctorId,
        date,
        preferredTime: time,
        time: existing?.time || time,
        duration,
        roomId: existing?.roomId || "",
        status: "Pending"
    };

    if (existing) {
        Object.assign(existing, appointment);
    } else {
        appointments.push(appointment);
    }

    saveStore();
    resetAppointmentForm();
    updateDashboard();
});

// APPOINTMENT HELPERS

function doctorName(id) {
    return DOCTORS.find(d => d.id === id)?.name || "Unknown doctor";
}

function patientName(id) {
    return patients.find(p => p.id === id)?.name || "Unknown patient";
}

function roomName(id) {
    return ROOMS.find(r => r.id === id)?.name || "Not assigned";
}

// RENDER APPOINTMENTS

function renderAppointments() {
    const tbody = $("appointmentsTable");
    tbody.innerHTML = "";

    if (!appointments.length) {
        addEmptyRow(tbody, 9, "No appointments created yet.");
        return;
    }

    [...appointments]
        .sort((a, b) =>
            (a.date + (a.time || a.preferredTime))
                .localeCompare(b.date + (b.time || b.preferredTime))
        )
        .forEach(a => {
            const row = document.createElement("tr");

            addCell(row, a.id);
            addCell(row, patientName(a.patientId));
            addCell(row, doctorName(a.doctorId));
            addCell(row, a.date);
            addCell(row, a.time || a.preferredTime);
            addCell(row, `${a.duration} min`);
            addCell(row, roomName(a.roomId));
            addCell(row, a.status);

            const actions = document.createElement("td");

            const edit = document.createElement("button");
            edit.className = "edit-btn";
            edit.textContent = "Edit";
            edit.addEventListener("click", () => editAppointment(a.id));

            const del = document.createElement("button");
            del.className = "delete-btn";
            del.textContent = "Delete";
            del.addEventListener("click", () => deleteAppointment(a.id));

            actions.append(edit, del);
            row.appendChild(actions);
            tbody.appendChild(row);
        });
}

function editAppointment(id) {
    const a = appointments.find(item => item.id === id);
    if (!a) return;

    populateAppointmentPatients(a.patientId);
    populateAppointmentDoctors(a.doctorId);

    $("appointmentId").value = a.id;
    $("appointmentDate").value = a.date;
    $("appointmentTime").value = a.preferredTime || a.time;
    $("appointmentDuration").value = String(a.duration || 30);

    $("saveAppointmentButton").textContent = "Update Appointment";
    $("appointmentForm").classList.remove("hidden");

    $("appointmentForm").scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

function deleteAppointment(id) {
    if (!confirm("Delete this appointment?")) return;

    appointments = appointments.filter(a => a.id !== id);

    saveStore();
    updateDashboard();
}

// SCHEDULER HELPERS

function timeToMinutes(value) {
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
}

function minutesToTime(value) {
    return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

function overlaps(startA, endA, startB, endB) {
    return startA < endB && startB < endA;
}

function isRoomInitiallyAvailable(room) {
    return room.initiallyAvailable;
}

// CSP BACKTRACKING SCHEDULER

function runCspScheduler() {
    const pending = appointments
        .filter(a => a.status === "Pending")
        .sort((a, b) =>
            a.date.localeCompare(b.date) ||
            timeToMinutes(a.preferredTime || a.time) -
            timeToMinutes(b.preferredTime || b.time)
        );

    if (!pending.length) {
        $("schedulerMessage").textContent =
            "There are no pending appointments to schedule.";
        return;
    }

    const schedulableRooms = ROOMS.filter(isRoomInitiallyAvailable);

    const assignments = [];
    const failed = [];

    function canPlace(appointment, start, room) {
        const end = start + appointment.duration;

        const doctor = DOCTORS.find(d => d.id === appointment.doctorId);

        if (!doctor) return false;

        if (
            start < timeToMinutes(doctor.start) ||
            end > timeToMinutes(doctor.end)
        ) {
            return false;
        }

        const conflict = assignments.some(item => {
            if (item.date !== appointment.date) return false;

            const otherEnd = item.start + item.duration;

            const sameDoctorConflict =
                item.doctorId === appointment.doctorId &&
                overlaps(start, end, item.start, otherEnd);

            const sameRoomConflict =
                item.roomId === room.id &&
                overlaps(start, end, item.start, otherEnd);

            return sameDoctorConflict || sameRoomConflict;
        });

        return !conflict;
    }

    function search(index) {
        if (index >= pending.length) return true;

        const appointment = pending[index];

        const requested = timeToMinutes(
            appointment.preferredTime || appointment.time || "09:00"
        );

        const firstSlot = Math.max(
            9 * 60,
            Math.ceil(requested / 30) * 30
        );

        for (
            let start = firstSlot;
            start + appointment.duration <= 17 * 60;
            start += 30
        ) {
            for (const room of schedulableRooms) {
                if (!canPlace(appointment, start, room)) continue;

                assignments.push({
                    appointmentId: appointment.id,
                    date: appointment.date,
                    doctorId: appointment.doctorId,
                    roomId: room.id,
                    start,
                    duration: appointment.duration
                });

                if (search(index + 1)) {
                    return true;
                }

                assignments.pop();
            }
        }

        return false;
    }

    function assignIndividually(index) {
        if (index >= pending.length) return;

        const appointment = pending[index];

        const requested = timeToMinutes(
            appointment.preferredTime || appointment.time || "09:00"
        );

        const firstSlot = Math.max(
            9 * 60,
            Math.ceil(requested / 30) * 30
        );

        let placed = false;

        for (
            let start = firstSlot;
            start + appointment.duration <= 17 * 60 && !placed;
            start += 30
        ) {
            for (const room of schedulableRooms) {
                if (!canPlace(appointment, start, room)) continue;

                assignments.push({
                    appointmentId: appointment.id,
                    date: appointment.date,
                    doctorId: appointment.doctorId,
                    roomId: room.id,
                    start,
                    duration: appointment.duration
                });

                placed = true;
                break;
            }
        }

        if (!placed) {
            failed.push(appointment.id);
        }

        assignIndividually(index + 1);
    }

    if (!search(0)) {
        assignments.length = 0;
        failed.length = 0;
        assignIndividually(0);
    }

    assignments.forEach(assignment => {
        const appointment = appointments.find(
            a => a.id === assignment.appointmentId
        );

        if (!appointment) return;

        appointment.time = minutesToTime(assignment.start);
        appointment.roomId = assignment.roomId;
        appointment.status = "Confirmed";
    });

    saveStore();
    updateDashboard();

    const assignedCount = assignments.length;
    const failedCount = pending.length - assignedCount;

    $("schedulerMessage").textContent =
        `${assignedCount} appointment(s) scheduled successfully. ` +
        `${failedCount} could not be scheduled because no valid time/room was available.`;
}

$("runScheduler").addEventListener("click", runCspScheduler);

// ROOMS

function renderRooms() {
    const grid = $("roomsGrid");
    grid.innerHTML = "";

    const today = new Date().toISOString().slice(0, 10);

    ROOMS.forEach(room => {
        const current = appointments.find(a =>
            a.status === "Confirmed" &&
            a.roomId === room.id &&
            a.date === today
        );

        const card = document.createElement("article");
        card.className = "room-card" + (current ? " occupied" : "");

        const heading = document.createElement("h3");
        heading.textContent = room.name;

        const desc = document.createElement("p");

        desc.textContent = current
            ? `Assigned to ${patientName(current.patientId)}`
            : (room.initiallyAvailable
                ? "Available for scheduling"
                : "Unavailable");

        const status = document.createElement("span");
        status.className = "room-status";

        status.textContent = current
            ? "Occupied today"
            : (room.initiallyAvailable ? "Available" : "Unavailable");

        card.append(heading, desc, status);
        grid.appendChild(card);
    });
}

// RECENT APPOINTMENTS

function renderRecentAppointments() {
    const tbody = $("recentAppointments");
    tbody.innerHTML = "";

    const recent = [...appointments]
        .sort((a, b) =>
            (b.date + (b.time || b.preferredTime))
                .localeCompare(a.date + (a.time || a.preferredTime))
        )
        .slice(0, 5);

    if (!recent.length) {
        addEmptyRow(tbody, 6, "No recent appointments.");
        return;
    }

    recent.forEach(a => {
        const row = document.createElement("tr");

        addCell(row, patientName(a.patientId));
        addCell(row, doctorName(a.doctorId));
        addCell(row, a.date);
        addCell(row, a.time || a.preferredTime);
        addCell(row, roomName(a.roomId));
        addCell(row, a.status);

        tbody.appendChild(row);
    });
}

// DAILY SCHEDULE

function renderDailySchedule() {
    const tbody = $("dailySchedule");
    if (!tbody) return;

    tbody.innerHTML = "";

    const scheduled = appointments
        .filter(a => a.status === "Confirmed")
        .sort((a, b) =>
            a.date.localeCompare(b.date) ||
            (a.time || "").localeCompare(b.time || "")
        );

    if (!scheduled.length) {
        addEmptyRow(
            tbody,
            7,
            "No scheduled appointments yet. Run the AI Scheduler."
        );
        return;
    }

    scheduled.forEach(a => {
        const row = document.createElement("tr");

        addCell(row, patientName(a.patientId));
        addCell(row, doctorName(a.doctorId));
        addCell(row, a.date);
        addCell(row, a.time);
        addCell(row, `${a.duration} min`);
        addCell(row, roomName(a.roomId));
        addCell(row, a.status);

        tbody.appendChild(row);
    });
}

// DASHBOARD UPDATE

function updateDashboard() {
    $("totalPatients").textContent = patients.length;
    $("totalDoctors").textContent = DOCTORS.length;
    $("totalAppointments").textContent = appointments.length;

    $("availableRooms").textContent =
        ROOMS.filter(r => r.initiallyAvailable).length;

    renderPatients($("patientSearch").value);
    renderDoctors();

    populateAppointmentPatients();
    populateAppointmentDoctors();

    renderAppointments();
    renderRecentAppointments();
    renderRooms();
    renderDailySchedule();
}

// INITIAL STATE

$("appointmentDate").min = new Date().toISOString().slice(0, 10);

updateDashboard();
