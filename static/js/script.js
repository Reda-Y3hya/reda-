"use strict";
const $ = id => document.getElementById(id);
const state = { patients: [], doctors: [], rooms: [], appointments: [] };
const ADMIN_EMAIL = "admin@smartcare.com";
const ADMIN_PASSWORD = "123456";

async function api(url, options = {}) {
    const response = await fetch(url, {
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
        ...options
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.message || "Request failed.");
    return data;
}
function text(value) { return String(value ?? ""); }
function addCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = text(value);
    row.appendChild(cell);
}
function emptyRow(tbody, columns, message) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = columns;
    cell.className = "empty-row";
    cell.textContent = message;
    row.appendChild(cell);
    tbody.appendChild(row);
}
function showMessage(id, message, isError = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = message;
    el.style.color = isError ? "#d9485f" : "";
}
function showPage(pageId) {
    document.querySelectorAll(".page-view").forEach(p => p.classList.add("hidden"));
    $(pageId)?.classList.remove("hidden");
    document.querySelectorAll(".nav-link").forEach(link =>
        link.classList.toggle("active", link.dataset.page === pageId));
    if (pageId === "appointments") populateAppointmentSelects();
    if (pageId === "scheduler") renderDailySchedule();
}
document.querySelectorAll(".nav-link").forEach(link => link.addEventListener("click", e => {
    e.preventDefault(); showPage(link.dataset.page);
}));
document.querySelectorAll(".clickable-card").forEach(card =>
    card.addEventListener("click", () => showPage(card.dataset.page)));

$("togglePassword").addEventListener("click", () => {
    const input = $("password");
    input.type = input.type === "password" ? "text" : "password";
    $("togglePassword").textContent = input.type === "password" ? "Show" : "Hide";
});
$("loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("email").value.trim().toLowerCase();
    const password = $("password").value.trim();
    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
        showMessage("loginMessage", "");
        $("loginPage").classList.add("hidden");
        $("dashboardPage").classList.remove("hidden");
        try { await loadAll(); showPage("dashboardView"); }
        catch (error) { showMessage("loginMessage", error.message, true); }
    } else showMessage("loginMessage", "Invalid email or password.", true);
});
$("logoutButton").addEventListener("click", () => {
    $("dashboardPage").classList.add("hidden");
    $("loginPage").classList.remove("hidden");
    $("loginForm").reset();
    showMessage("loginMessage", "");
});

async function loadAll() {
    const [patients, doctors, rooms, appointments] = await Promise.all([
        api("/api/patients"), api("/api/doctors"), api("/api/rooms"), api("/api/appointments")
    ]);
    Object.assign(state, { patients, doctors, rooms, appointments });
    await updateDashboard();
}
async function updateDashboard() {
    const stats = await api("/api/dashboard");
    $("totalPatients").textContent = stats.totalPatients;
    $("totalDoctors").textContent = stats.totalDoctors;
    $("totalAppointments").textContent = stats.totalAppointments;
    $("availableRooms").textContent = stats.availableRooms;
    renderPatients($("patientSearch").value);
    renderDoctors();
    populateAppointmentSelects();
    renderAppointments();
    renderRecentAppointments();
    renderRooms();
    renderDailySchedule();
}
function renderPatients(filter = "") {
    const tbody = $("patientsTable"); tbody.innerHTML = "";
    const term = filter.trim().toLowerCase();
    const visible = state.patients.filter(p =>
        p.name.toLowerCase().includes(term) || p.phone.toLowerCase().includes(term));
    if (!visible.length) return emptyRow(tbody, 6, state.patients.length ? "No matching patients found." : "No patients registered yet.");
    visible.forEach(p => {
        const row = document.createElement("tr");
        [p.id, p.name, p.age, p.gender, p.phone].forEach(v => addCell(row, v));
        const actions = document.createElement("td");
        const edit = document.createElement("button"); edit.className = "edit-btn"; edit.textContent = "Edit";
        edit.addEventListener("click", () => editPatient(p.id));
        const del = document.createElement("button"); del.className = "delete-btn"; del.textContent = "Delete";
        del.addEventListener("click", () => deletePatient(p.id));
        actions.append(edit, del); row.appendChild(actions); tbody.appendChild(row);
    });
}
function resetPatientForm() {
    $("patientForm").reset(); $("patientId").value = "";
    $("savePatientButton").textContent = "Save Patient";
    $("patientForm").classList.add("hidden");
}
$("showPatientForm").addEventListener("click", () => {
    resetPatientForm(); $("patientForm").classList.remove("hidden"); $("patientName").focus();
});
$("cancelPatientButton").addEventListener("click", resetPatientForm);
$("patientForm").addEventListener("submit", async event => {
    event.preventDefault();
    const id = $("patientId").value;
    const payload = { name: $("patientName").value.trim(), age: Number($("patientAge").value),
        gender: $("patientGender").value, phone: $("patientPhone").value.trim() };
    try {
        if (id) await api(`/api/patients/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        else await api("/api/patients", { method: "POST", body: JSON.stringify(payload) });
        resetPatientForm(); await loadAll();
    } catch (error) { alert(error.message); }
});
function editPatient(id) {
    const p = state.patients.find(x => String(x.id) === String(id)); if (!p) return;
    $("patientId").value = p.id; $("patientName").value = p.name; $("patientAge").value = p.age;
    $("patientGender").value = p.gender; $("patientPhone").value = p.phone;
    $("savePatientButton").textContent = "Update Patient";
    $("patientForm").classList.remove("hidden");
    $("patientForm").scrollIntoView({ behavior: "smooth", block: "center" });
}
async function deletePatient(id) {
    const p = state.patients.find(x => String(x.id) === String(id));
    if (!p || !confirm(`Delete ${p.name}? Related appointments will also be deleted.`)) return;
    try { await api(`/api/patients/${id}`, { method: "DELETE" }); await loadAll(); }
    catch (error) { alert(error.message); }
}
$("patientSearch").addEventListener("input", e => renderPatients(e.target.value));

function renderDoctors() {
    const grid = $("doctorsGrid"); grid.innerHTML = "";
    state.doctors.forEach(d => {
        const card = document.createElement("article"); card.className = "doctor-card";
        const h = document.createElement("h3"); h.textContent = d.name;
        const specialty = document.createElement("p"); specialty.textContent = d.specialty;
        const hours = document.createElement("p"); hours.textContent = `Working hours: ${d.start_time} - ${d.end_time}`;
        const tag = document.createElement("span"); tag.textContent = "Registered";
        card.append(h, specialty, hours, tag); grid.appendChild(card);
    });
}
function populateAppointmentSelects(patientId = "", doctorId = "") {
    const patientSelect = $("appointmentPatient"), doctorSelect = $("appointmentDoctor");
    const pCurrent = patientId || patientSelect.value, dCurrent = doctorId || doctorSelect.value;
    patientSelect.innerHTML = '<option value="">Select Patient</option>';
    state.patients.forEach(p => {
        const option = document.createElement("option"); option.value = p.id; option.textContent = p.name;
        patientSelect.appendChild(option);
    });
    doctorSelect.innerHTML = '<option value="">Select Doctor</option>';
    state.doctors.forEach(d => {
        const option = document.createElement("option"); option.value = d.id;
        option.textContent = `${d.name} - ${d.specialty}`; doctorSelect.appendChild(option);
    });
    if (state.patients.some(p => String(p.id) === String(pCurrent))) patientSelect.value = pCurrent;
    if (state.doctors.some(d => d.id === dCurrent)) doctorSelect.value = dCurrent;
}
function resetAppointmentForm() {
    $("appointmentForm").reset(); $("appointmentId").value = "";
    $("saveAppointmentButton").textContent = "Save Appointment";
    $("appointmentForm").classList.add("hidden");
}
$("showAppointmentForm").addEventListener("click", () => {
    if (!state.patients.length) { alert("Register a patient before creating an appointment."); showPage("patients"); return; }
    resetAppointmentForm(); populateAppointmentSelects();
    $("appointmentDate").min = new Date().toISOString().slice(0, 10);
    $("appointmentForm").classList.remove("hidden");
});
$("cancelAppointmentButton").addEventListener("click", resetAppointmentForm);
$("appointmentForm").addEventListener("submit", async event => {
    event.preventDefault();
    const id = $("appointmentId").value;
    const payload = { patient_id: $("appointmentPatient").value, doctor_id: $("appointmentDoctor").value,
        appointment_date: $("appointmentDate").value, preferred_time: $("appointmentTime").value,
        duration: Number($("appointmentDuration").value) };
    try {
        if (id) await api(`/api/appointments/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        else await api("/api/appointments", { method: "POST", body: JSON.stringify(payload) });
        resetAppointmentForm(); await loadAll();
    } catch (error) { alert(error.message); }
});
function editAppointment(id) {
    const a = state.appointments.find(x => String(x.id) === String(id)); if (!a) return;
    populateAppointmentSelects(a.patient_id, a.doctor_id);
    $("appointmentId").value = a.id; $("appointmentDate").value = a.appointment_date;
    $("appointmentTime").value = a.preferred_time; $("appointmentDuration").value = String(a.duration);
    $("saveAppointmentButton").textContent = "Update Appointment";
    $("appointmentForm").classList.remove("hidden");
    $("appointmentForm").scrollIntoView({ behavior: "smooth", block: "center" });
}
async function deleteAppointment(id) {
    if (!confirm("Delete this appointment?")) return;
    try { await api(`/api/appointments/${id}`, { method: "DELETE" }); await loadAll(); }
    catch (error) { alert(error.message); }
}
function renderAppointments() {
    const tbody = $("appointmentsTable"); tbody.innerHTML = "";
    if (!state.appointments.length) return emptyRow(tbody, 10, "No appointments created yet.");
    state.appointments.forEach(a => {
        const row = document.createElement("tr");
        [a.id, a.patient_name, a.doctor_name, a.appointment_date, a.preferred_time,
         a.scheduled_time || "-", `${a.duration} min`, a.room_name || "-", a.status].forEach(v => addCell(row, v));
        const actions = document.createElement("td");
        const edit = document.createElement("button"); edit.className = "edit-btn"; edit.textContent = "Edit";
        edit.addEventListener("click", () => editAppointment(a.id));
        const del = document.createElement("button"); del.className = "delete-btn"; del.textContent = "Delete";
        del.addEventListener("click", () => deleteAppointment(a.id));
        actions.append(edit, del); row.appendChild(actions); tbody.appendChild(row);
    });
}
function renderRecentAppointments() {
    const tbody = $("recentAppointments"); tbody.innerHTML = "";
    const recent = [...state.appointments].slice(-5).reverse();
    if (!recent.length) return emptyRow(tbody, 6, "No recent appointments.");
    recent.forEach(a => {
        const row = document.createElement("tr");
        [a.patient_name, a.doctor_name, a.appointment_date, a.scheduled_time || a.preferred_time,
         a.room_name || "-", a.status].forEach(v => addCell(row, v));
        tbody.appendChild(row);
    });
}
function renderRooms() {
    const grid = $("roomsGrid"); grid.innerHTML = "";
    state.rooms.forEach(r => {
        const card = document.createElement("article");
        card.className = "room-card" + (r.available_today ? "" : " unavailable");
        const h = document.createElement("h3"); h.textContent = r.name;
        const p = document.createElement("p"); p.textContent = r.available_today ? "No confirmed booking today" : "Has a confirmed booking today";
        const status = document.createElement("span"); status.className = "room-status";
        status.textContent = r.available_today ? "Available today" : "Booked today";
        card.append(h, p, status); grid.appendChild(card);
    });
}
function renderDailySchedule() {
    const tbody = $("dailySchedule"); if (!tbody) return;
    tbody.innerHTML = "";
    const scheduled = state.appointments.filter(a => a.status === "Confirmed");
    if (!scheduled.length) return emptyRow(tbody, 7, "No scheduled appointments yet. Run the AI Scheduler.");
    scheduled.forEach(a => {
        const row = document.createElement("tr");
        [a.patient_name, a.doctor_name, a.appointment_date, a.scheduled_time,
         `${a.duration} min`, a.room_name || "-", a.status].forEach(v => addCell(row, v));
        tbody.appendChild(row);
    });
}
$("runScheduler").addEventListener("click", async () => {
    const button = $("runScheduler"); button.disabled = true; button.textContent = "Scheduling...";
    showMessage("schedulerMessage", "CSP engine is searching for a valid schedule...");
    try {
        const result = await api("/api/schedule", { method: "POST", body: "{}" });
        showMessage("schedulerMessage", `${result.message} Scheduled: ${result.scheduled}.`);
        await loadAll();
    } catch (error) {
        showMessage("schedulerMessage", error.message, true);
        await loadAll().catch(() => {});
    } finally { button.disabled = false; button.textContent = "Run AI Scheduler"; }
});
$("appointmentDate").min = new Date().toISOString().slice(0, 10);
