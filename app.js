/* PHY321 — logique du tableau de progression.
   Fonctionnement identique à la version d'origine (mêmes clés de sauvegarde localStorage),
   avec corrections de bugs signalées par « Correction ». */
"use strict";

// ------------------------------------------------------------ Progression
const STORAGE_KEY = "phy321_progress_48h_v1";
const boxes = [...document.querySelectorAll('.task input[type="checkbox"]')];
const RING_LENGTH = 2 * Math.PI * 52;

function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(boxes.map((x) => x.checked))); update(); }

function update() {
  const total = boxes.length, done = boxes.filter((x) => x.checked).length;
  const pct = Math.round(done / total * 100);
  document.getElementById("doneCount").textContent = `${done} / ${total}`;
  document.getElementById("percent").textContent = `${pct} %`;
  document.getElementById("progressbar").style.width = pct + "%";
  document.getElementById("progress").setAttribute("aria-valuenow", pct);
  document.getElementById("ringPercent").textContent = `${pct} %`;
  document.getElementById("ringValue").style.strokeDashoffset = String(RING_LENGTH * (1 - pct / 100));
  const day1 = [...document.querySelector('[data-day="1"]').querySelectorAll(".task input")];
  const d1 = day1.filter((x) => x.checked).length;
  const p1 = Math.round(d1 / day1.length * 100);
  document.getElementById("dayCount").textContent = `Jour 1 : ${p1} %`;
  // Correction : le Jour 2 était écrit à la place de la légende de la carte Jour 1.
  const day2 = boxes.slice(day1.length);
  const p2 = Math.round(day2.filter((x) => x.checked).length / day2.length * 100);
  document.getElementById("day2Count").textContent = `Jour 2 : ${p2} %`;
}

function resetProgress() {
  if (!confirm("Réinitialiser toutes les cases cochées ?")) return;
  boxes.forEach((x) => (x.checked = false)); save();
}
window.resetProgress = resetProgress;

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  if (Array.isArray(saved)) boxes.forEach((x, i) => (x.checked = !!saved[i]));
} catch (e) { /* sauvegarde illisible : on repart de zéro */ }
boxes.forEach((x) => x.addEventListener("change", save));
document.getElementById("ringValue").style.strokeDasharray = String(RING_LENGTH);
update();

// --------------------------------------------------------- Notifications
// Correction : sur Android, « new Notification() » est interdit ; on passe par le service worker.
let swRegistration = null;
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").then((reg) => { swRegistration = reg; }).catch(() => {});
}
function notify(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options = { body, icon: "icons/icon-192.png", badge: "icons/icon-192.png" };
  if (swRegistration && swRegistration.showNotification) {
    swRegistration.showNotification(title, options).catch(() => { try { new Notification(title, options); } catch (e) {} });
    return;
  }
  try { new Notification(title, options); } catch (e) {}
}

// ----------------------------------------------------------- Chronomètres
// Chronomètres indépendants et rappels locaux pour chaque séance.
const timerPanels = [...document.querySelectorAll("[data-timer]")];
const timerStates = timerPanels.map((panel) => ({ panel, remaining: Number(panel.dataset.minutes) * 60, deadline: 0, interval: null, running: false }));

function fmt(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return [Math.floor(sec / 3600), Math.floor(sec % 3600 / 60), sec % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
function paintTimer(st) {
  st.panel.querySelector(".timer-display").textContent = fmt(st.remaining);
  st.panel.querySelector(".timer-start").disabled = st.running || st.remaining <= 0;
  st.panel.querySelector(".timer-pause").disabled = !st.running;
  st.panel.classList.toggle("is-running", st.running);
}
function stopTimer(st) { clearInterval(st.interval); st.interval = null; st.running = false; }
function tickTimer(st) {
  st.remaining = Math.max(0, Math.ceil((st.deadline - Date.now()) / 1000));
  paintTimer(st);
  if (st.remaining <= 0) {
    stopTimer(st); paintTimer(st);
    st.panel.querySelector(".timer-status").textContent = "Séance terminée ! Bien joué.";
    notify("Séance terminée", st.panel.dataset.label + " est terminée.");
  }
}
function startTimer(st) {
  if (st.remaining <= 0) st.remaining = Number(st.panel.dataset.minutes) * 60;
  st.running = true;
  st.deadline = Date.now() + st.remaining * 1000;
  st.panel.querySelector(".timer-status").textContent = "Séance en cours. Tu peux mettre en pause à tout moment.";
  st.interval = setInterval(() => tickTimer(st), 250);
  paintTimer(st);
}
timerStates.forEach((st) => {
  st.panel.querySelector(".timer-start").addEventListener("click", () => { if (!st.running) startTimer(st); });
  st.panel.querySelector(".timer-pause").addEventListener("click", () => {
    if (!st.running) return;
    st.remaining = Math.max(0, Math.ceil((st.deadline - Date.now()) / 1000));
    stopTimer(st);
    st.panel.querySelector(".timer-status").textContent = "En pause — reprends quand tu es prêt.";
    paintTimer(st);
  });
  st.panel.querySelector(".timer-reset").addEventListener("click", () => {
    stopTimer(st);
    st.remaining = Number(st.panel.dataset.minutes) * 60;
    st.panel.querySelector(".timer-status").textContent = "Chronomètre réinitialisé.";
    paintTimer(st);
  });
  paintTimer(st);
});

// ---------------------------------------------------------------- Rappels
const REMINDER_STORE = "phy321_reminders_v2";
const MAX_DELAY = 2147483647; // limite de setTimeout (~24,8 jours)
let reminderTimers = {};
let reminders = {};
try { reminders = JSON.parse(localStorage.getItem(REMINDER_STORE) || "{}"); } catch (e) {}

// Correction : l'heure réaffichée après rechargement était en UTC au lieu de l'heure locale.
function toLocalInput(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function persistReminders() { localStorage.setItem(REMINDER_STORE, JSON.stringify(reminders)); }

function scheduleReminder(id, when, label) {
  clearTimeout(reminderTimers[id]);
  if (when <= Date.now()) return;
  const delay = when - Date.now();
  // Correction : au-delà de ~24,8 jours, setTimeout se déclenchait immédiatement.
  if (delay > MAX_DELAY) {
    reminderTimers[id] = setTimeout(() => scheduleReminder(id, when, label), MAX_DELAY);
    return;
  }
  reminderTimers[id] = setTimeout(() => {
    notify("Rappel d’étude", "C’est l’heure de commencer : " + label + ".");
    delete reminders[id];
    persistReminders();
  }, delay);
}

async function allowNotifications() {
  if (!("Notification" in window)) { alert("Les notifications ne sont pas prises en charge par ce navigateur."); return false; }
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") { alert("Les notifications sont bloquées dans les paramètres du navigateur."); return false; }
  return (await Notification.requestPermission()) === "granted";
}

let cleaned = false;
timerPanels.forEach((panel, i) => {
  const field = panel.querySelector(".reminder-time"), btn = panel.querySelector(".reminder-set");
  const id = String(i), label = panel.dataset.label;
  const saved = reminders[id];
  if (saved) {
    if (saved.when > Date.now()) {
      field.value = toLocalInput(saved.when);
      scheduleReminder(id, saved.when, label);
    } else { // Correction : les rappels déjà passés restaient stockés indéfiniment.
      delete reminders[id]; cleaned = true;
    }
  }
  btn.addEventListener("click", async () => {
    const when = new Date(field.value).getTime();
    if (!field.value || !Number.isFinite(when) || when <= Date.now()) { alert("Choisis une date et une heure futures."); return; }
    if (!await allowNotifications()) return;
    reminders[id] = { when, label };
    persistReminders();
    scheduleReminder(id, when, label);
    panel.querySelector(".timer-status").textContent = "Rappel programmé pour le " + new Date(when).toLocaleString("fr-FR") + ".";
  });
});
if (cleaned) persistReminders();

// ------------------------------------------------------------ Installation
// Correction : le manifeste était généré en mémoire (blob), ce qui empêche l'installation.
// Il est désormais un vrai fichier (manifest.webmanifest) avec des icônes réparées.
let installPrompt = null;
const installBtn = document.getElementById("installBtn");
const installHelp = document.getElementById("installHelp");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); installPrompt = e; installBtn.hidden = false;
  installHelp.textContent = "Ton navigateur permet l’installation : utilise le bouton ci-dessus.";
});
installBtn.addEventListener("click", async () => {
  if (installPrompt) {
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice && choice.outcome === "accepted") {
      installBtn.textContent = "✓ Installation acceptée"; installBtn.hidden = true;
      installHelp.textContent = "Tu peux maintenant ouvrir PHY321 depuis ton écran d’accueil.";
    }
    installPrompt = null;
  } else {
    installHelp.textContent = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      ? "Sur iPhone/iPad : ouvre le menu Partager de Safari, puis « Sur l’écran d’accueil »."
      : "Si l’installation n’est pas proposée, ouvre le menu ⋮ de Chrome puis choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ». Le fichier doit être hébergé en HTTPS (ou ouvert depuis localhost) pour être installable.";
    installBtn.hidden = false;
  }
});
window.addEventListener("appinstalled", () => { installBtn.hidden = true; installHelp.textContent = "PHY321 est installé sur cet appareil."; });
if (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true) {
  installBtn.hidden = true; installHelp.textContent = "PHY321 est ouvert comme une application.";
}
