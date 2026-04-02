/* ================================================
   FAMILIEN BOARD — Application Logic
   ================================================ */

(function () {
    'use strict';

    // ─── Configuration ────────────────────────────────
    const STORAGE_KEY = 'familyBoardConfig';
    const DEFAULT_CORS_PROXY = 'https://api.allorigins.win/raw?url=';
    const DAY_NAMES = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
    const DAY_NAMES_FULL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
    const MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

    // ─── State ────────────────────────────────────────
    let config = loadConfig();
    let calendarEvents = [];
    let tasks = [];
    let selectedDayIndex = 0;
    let refreshTimer = null;
    let demoMode = false;

    // ─── DOM Elements ─────────────────────────────────
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    const els = {
        headerDate: $('#header-date'),
        allDaysList: $('#all-days-list'),
        calendarLoading: $('#calendar-loading'),
        calendarBadge: $('#calendar-badge'),
        tasksList: $('#tasks-list'),
        tasksLoading: $('#tasks-loading'),
        tasksBadge: $('#tasks-badge'),
        lastUpdate: $('#last-update'),
        settingsBtn: $('#settings-btn'),
        settingsModal: $('#settings-modal'),
        settingsClose: $('#settings-close'),
        settingsCancel: $('#settings-cancel'),
        settingsSave: $('#settings-save'),
        calendarUrl: $('#calendar-url'),
        tasksUrl: $('#tasks-url'),
        corsProxy: $('#cors-proxy'),
        refreshInterval: $('#refresh-interval'),
        refreshBtn: $('#refresh-btn'),
    };

    // ─── Initialization ───────────────────────────────
    function init() {
        setHeaderDate();
        wireEvents();
        loadAndRender();
        startAutoRefresh();
    }

    function setHeaderDate() {
        const now = new Date();
        els.headerDate.textContent = `${DAY_NAMES_FULL[now.getDay()]}, ${now.getDate()}. ${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
    }

    // ─── Config ───────────────────────────────────────
    function loadConfig() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) return JSON.parse(raw);
        } catch (e) { /* ignore */ }
        return {
            calendarUrl: '',
            tasksUrl: '',
            corsProxy: '',
            refreshInterval: 15,
            demoMode: true,
        };
    }

    function saveConfig(newConfig) {
        config = { ...config, ...newConfig };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    }

    function getCorsProxy() {
        return config.corsProxy || DEFAULT_CORS_PROXY;
    }

    // ─── Event Wiring ─────────────────────────────────
    function wireEvents() {
        els.settingsBtn.addEventListener('click', openSettings);
        els.settingsClose.addEventListener('click', closeSettings);
        els.settingsCancel.addEventListener('click', closeSettings);
        els.settingsSave.addEventListener('click', handleSaveSettings);
        els.settingsModal.addEventListener('click', (e) => {
            if (e.target === els.settingsModal) closeSettings();
        });
        els.refreshBtn.addEventListener('click', handleRefresh);

        // Also wire up setup buttons (created dynamically)
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('setup-btn')) {
                openSettings();
            }
        });
    }

    function openSettings() {
        els.calendarUrl.value = config.calendarUrl || '';
        els.tasksUrl.value = config.tasksUrl || '';
        els.corsProxy.value = config.corsProxy || '';
        els.refreshInterval.value = config.refreshInterval || 15;
        els.settingsModal.classList.add('visible');
    }

    function closeSettings() {
        els.settingsModal.classList.remove('visible');
    }

    function handleSaveSettings() {
        saveConfig({
            calendarUrl: els.calendarUrl.value.trim(),
            tasksUrl: els.tasksUrl.value.trim(),
            corsProxy: els.corsProxy.value.trim(),
            refreshInterval: parseInt(els.refreshInterval.value) || 15,
        });
        closeSettings();
        loadAndRender();
        restartAutoRefresh();
    }

    async function handleRefresh() {
        els.refreshBtn.classList.add('spinning');
        await loadAndRender();
        setTimeout(() => els.refreshBtn.classList.remove('spinning'), 600);
    }

    // ─── Auto Refresh ─────────────────────────────────
    function startAutoRefresh() {
        if (refreshTimer) clearInterval(refreshTimer);
        const interval = (config.refreshInterval || 15) * 60 * 1000;
        refreshTimer = setInterval(() => loadAndRender(), interval);
    }

    function restartAutoRefresh() {
        startAutoRefresh();
    }

    // ─── Data Helpers ─────────────────────────────────
    function getNext7Days() {
        const days = [];
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        for (let i = 0; i < 7; i++) {
            const d = new Date(today);
            d.setDate(d.getDate() + i);
            days.push(d);
        }
        return days;
    }

    // ─── Data Loading ─────────────────────────────────
    async function loadAndRender() {
        const hasCalendarUrl = config.calendarUrl && config.calendarUrl.length > 0;
        const hasTasksUrl = config.tasksUrl && config.tasksUrl.length > 0;
        demoMode = !hasCalendarUrl && !hasTasksUrl && config.demoMode !== false;

        const promises = [];

        if (hasCalendarUrl) {
            promises.push(loadCalendar());
        } else if (demoMode) {
            calendarEvents = generateDemoEvents();
            renderAllDaysEvents();
            updateCalendarBadge();
            els.calendarLoading.classList.add('hidden');
        } else {
            calendarEvents = [];
            showNoConfig('calendar');
        }

        if (hasTasksUrl) {
            promises.push(loadTasks());
        } else if (demoMode) {
            tasks = generateDemoTasks();
            renderTasks();
            updateTasksBadge();
            els.tasksLoading.classList.add('hidden');
        } else {
            tasks = [];
            showNoConfig('tasks');
        }

        if (promises.length > 0) {
            await Promise.allSettled(promises);
        }

        updateDemoBanner();
        updateLastRefresh();
    }

    async function fetchICS(url) {
        const proxy = getCorsProxy();
        const fetchUrl = proxy + encodeURIComponent(url);
        const response = await fetch(fetchUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.text();
    }

    async function loadCalendar() {
        els.calendarLoading.classList.remove('hidden');
        els.allDaysList.innerHTML = '';

        try {
            const icsText = await fetchICS(config.calendarUrl);
            calendarEvents = parseICSEvents(icsText);
            renderAllDaysEvents();
            updateCalendarBadge();
        } catch (err) {
            console.error('Calendar load error:', err);
            els.allDaysList.innerHTML = renderError('Kalender konnte nicht geladen werden', err.message);
        } finally {
            els.calendarLoading.classList.add('hidden');
        }
    }

    function parseICSEvents(icsText) {
        const events = [];
        try {
            const jcalData = ICAL.parse(icsText);
            const comp = new ICAL.Component(jcalData);
            const vevents = comp.getAllSubcomponents('vevent');
            const now = new Date();
            const rangeStart = new Date(now);
            rangeStart.setHours(0, 0, 0, 0);
            const rangeEnd = new Date(rangeStart);
            rangeEnd.setDate(rangeEnd.getDate() + 7);

            vevents.forEach((vevent) => {
                const event = new ICAL.Event(vevent);

                // Handle recurring events
                if (event.isRecurring()) {
                    try {
                        const iterator = event.iterator();
                        let next;
                        let count = 0;
                        const maxIterations = 365; // Safety limit

                        while ((next = iterator.next()) && count < maxIterations) {
                            count++;
                            const occurrence = next.toJSDate();

                            if (occurrence > rangeEnd) break;

                            const duration = event.duration;
                            const endDate = new Date(occurrence);
                            if (duration) {
                                endDate.setSeconds(endDate.getSeconds() +
                                    (duration.weeks * 604800) +
                                    (duration.days * 86400) +
                                    (duration.hours * 3600) +
                                    (duration.minutes * 60) +
                                    duration.seconds);
                            }

                            if (endDate >= rangeStart && occurrence < rangeEnd) {
                                events.push({
                                    summary: event.summary || 'Ohne Titel',
                                    start: occurrence,
                                    end: endDate,
                                    location: event.location || '',
                                    description: event.description || '',
                                    allDay: isAllDay(vevent),
                                });
                            }
                        }
                    } catch (recurErr) {
                        console.warn('Recurring event error:', recurErr);
                    }
                } else {
                    const start = event.startDate ? event.startDate.toJSDate() : null;
                    const end = event.endDate ? event.endDate.toJSDate() : start;

                    if (!start) return;
                    if (end < rangeStart || start >= rangeEnd) return;

                    events.push({
                        summary: event.summary || 'Ohne Titel',
                        start: start,
                        end: end,
                        location: event.location || '',
                        description: event.description || '',
                        allDay: isAllDay(vevent),
                    });
                }
            });
        } catch (e) {
            console.error('ICS Parse error:', e);
        }

        events.sort((a, b) => {
            // All-day events come first
            if (a.allDay && !b.allDay) return -1;
            if (!a.allDay && b.allDay) return 1;
            return a.start - b.start;
        });

        return events;
    }

    function isAllDay(vevent) {
        const dtstart = vevent.getFirstProperty('dtstart');
        if (!dtstart) return false;
        return dtstart.type === 'date';
    }

    // ─── Tasks Loading ────────────────────────────────
    async function loadTasks() {
        els.tasksLoading.classList.remove('hidden');
        els.tasksList.innerHTML = '';

        try {
            const icsText = await fetchICS(config.tasksUrl);
            tasks = parseICSTasks(icsText);
            renderTasks();
            updateTasksBadge();
        } catch (err) {
            console.error('Tasks load error:', err);
            els.tasksList.innerHTML = renderError('Aufgaben konnten nicht geladen werden', err.message);
        } finally {
            els.tasksLoading.classList.add('hidden');
        }
    }

    function parseICSTasks(icsText) {
        const tasksList = [];
        try {
            const jcalData = ICAL.parse(icsText);
            const comp = new ICAL.Component(jcalData);
            const vtodos = comp.getAllSubcomponents('vtodo');

            vtodos.forEach((vtodo) => {
                const summary = vtodo.getFirstPropertyValue('summary') || 'Ohne Titel';
                const status = vtodo.getFirstPropertyValue('status') || '';
                const priority = vtodo.getFirstPropertyValue('priority') || 0;
                const notes = vtodo.getFirstPropertyValue('description') || '';

                let due = null;
                const dueProp = vtodo.getFirstPropertyValue('due');
                if (dueProp) {
                    due = dueProp.toJSDate ? dueProp.toJSDate() : new Date(dueProp);
                }

                const completed = status === 'COMPLETED';

                tasksList.push({
                    summary,
                    completed,
                    priority: mapPriority(priority),
                    due,
                    notes,
                });
            });

            // Sort: incomplete first, then by priority, then by due date
            tasksList.sort((a, b) => {
                if (a.completed !== b.completed) return a.completed ? 1 : -1;
                const priOrder = { high: 0, medium: 1, low: 2, none: 3 };
                if (priOrder[a.priority] !== priOrder[b.priority]) {
                    return priOrder[a.priority] - priOrder[b.priority];
                }
                if (a.due && b.due) return a.due - b.due;
                if (a.due) return -1;
                if (b.due) return 1;
                return 0;
            });
        } catch (e) {
            console.error('Tasks parse error:', e);
        }
        return tasksList;
    }

    function mapPriority(val) {
        if (val >= 1 && val <= 4) return 'high';
        if (val === 5) return 'medium';
        if (val >= 6 && val <= 9) return 'low';
        return 'none';
    }

    // ─── Event Helpers ────────────────────────────────
    function getEventsForDay(date) {
        const dayStart = new Date(date);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(dayStart);
        dayEnd.setDate(dayEnd.getDate() + 1);

        return calendarEvents.filter((ev) => {
            return ev.start < dayEnd && ev.end > dayStart;
        });
    }

    function getEventColor(event) {
        const summary = (event.summary || '').toLowerCase();
        if (summary.includes('arbeit') || summary.includes('meeting') || summary.includes('work')) {
            return 'var(--event-work)';
        }
        if (summary.includes('schule') || summary.includes('school') || summary.includes('kita')) {
            return 'var(--event-school)';
        }
        if (summary.includes('arzt') || summary.includes('doctor') || summary.includes('sport') || summary.includes('gym')) {
            return 'var(--event-health)';
        }
        if (summary.includes('geburtstag') || summary.includes('birthday') || summary.includes('famili')) {
            return 'var(--event-family)';
        }
        return 'var(--event-default)';
    }

    function formatTime(date) {
        return date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    }

    function formatDateShort(date) {
        return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
    }

    // ─── Rendering ────────────────────────────────────
    function renderAllDaysEvents() {
        const days = getNext7Days();
        els.allDaysList.innerHTML = '';

        let totalEvents = 0;

        days.forEach((day, dayIndex) => {
            const events = getEventsForDay(day);
            totalEvents += events.length;

            let dayTitle = DAY_NAMES_FULL[day.getDay()];
            if (dayIndex === 0) dayTitle = 'Heute';
            if (dayIndex === 1) dayTitle = 'Morgen';
            
            const dateStr = formatDateShort(day);

            const dayBlock = document.createElement('div');
            dayBlock.className = 'day-block';

            const dayHeader = document.createElement('div');
            dayHeader.className = 'day-block-header';
            dayHeader.innerHTML = `
                <span class="day-num">${dateStr.split('.')[0]}.</span>
                <span class="day-lbl">${dayTitle}</span>
            `;
            if (dayIndex === 0) dayHeader.classList.add('today');

            const dayEventsContainer = document.createElement('div');
            dayEventsContainer.className = 'day-events';

            if (events.length === 0) {
                dayEventsContainer.innerHTML = `
                    <div class="empty-state-small">
                        <p>Keine Termine</p>
                    </div>
                `;
            } else {
                dayEventsContainer.innerHTML = events.map((ev, i) => {
                    const color = getEventColor(ev);
                    const delay = (dayIndex * 0.1) + (i * 0.05);

                    if (ev.allDay) {
                        return `
                            <div class="event-card" style="animation-delay: ${delay}s">
                                <div class="event-color-bar" style="background: ${color}"></div>
                                <div class="event-time">
                                    <span class="all-day-badge">Ganztägig</span>
                                </div>
                                <div class="event-info">
                                    <div class="event-title">${escapeHtml(ev.summary)}</div>
                                    ${ev.location ? `<div class="event-location">${escapeHtml(ev.location)}</div>` : ''}
                                </div>
                            </div>
                        `;
                    }

                    return `
                        <div class="event-card" style="animation-delay: ${delay}s">
                            <div class="event-color-bar" style="background: ${color}"></div>
                            <div class="event-time">
                                <span class="time-start">${formatTime(ev.start)}</span>
                                <span class="time-end">${formatTime(ev.end)}</span>
                            </div>
                            <div class="event-info">
                                <div class="event-title">${escapeHtml(ev.summary)}</div>
                                ${ev.location ? `<div class="event-location">${escapeHtml(ev.location)}</div>` : ''}
                            </div>
                        </div>
                    `;
                }).join('');
            }

            dayBlock.appendChild(dayHeader);
            dayBlock.appendChild(dayEventsContainer);
            els.allDaysList.appendChild(dayBlock);
        });

        if (totalEvents === 0) {
            els.allDaysList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📋</div>
                    <p>Keine Termine in den nächsten 7 Tagen</p>
                </div>
            `;
        }
    }

    function renderTasks() {
        if (tasks.length === 0) {
            els.tasksList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">✅</div>
                    <p>Keine Aufgaben vorhanden</p>
                </div>
            `;
            return;
        }

        els.tasksList.innerHTML = tasks.map((task, i) => {
            const delay = i * 0.05;
            const completedClass = task.completed ? ' completed' : '';
            const now = new Date();
            const isOverdue = task.due && !task.completed && task.due < now;

            let dueHtml = '';
            if (task.due) {
                const dueClass = isOverdue ? ' overdue' : '';
                const dueText = isOverdue ? '⚠️ ' : '📅 ';
                dueHtml = `<div class="task-due${dueClass}">${dueText}${formatDateShort(task.due)}</div>`;
            }

            return `
                <div class="task-card${completedClass}" style="animation-delay: ${delay}s">
                    <div class="task-priority ${task.priority}"></div>
                    <div class="task-checkbox"></div>
                    <div class="task-info">
                        <div class="task-title">${escapeHtml(task.summary)}</div>
                        ${task.notes ? `<div class="task-notes">${escapeHtml(truncate(task.notes, 80))}</div>` : ''}
                    </div>
                    ${dueHtml}
                </div>
            `;
        }).join('');
    }

    function showNoConfig(type) {
        if (type === 'calendar') {
            els.calendarLoading.classList.add('hidden');
            els.dayEvents.innerHTML = `
                <div class="no-config-state">
                    <div class="config-icon">📅</div>
                    <h3>Kalender einrichten</h3>
                    <p>Füge deine iCloud Kalender-Abonnement URL in den Einstellungen hinzu, um deine Termine hier zu sehen.</p>
                    <button class="setup-btn">Einstellungen öffnen</button>
                </div>
            `;
        } else {
            els.tasksLoading.classList.add('hidden');
            els.tasksList.innerHTML = `
                <div class="no-config-state">
                    <div class="config-icon">✅</div>
                    <h3>Aufgaben einrichten</h3>
                    <p>Füge deine iCloud Aufgaben/Erinnerungen URL in den Einstellungen hinzu, um deine Aufgaben hier zu sehen.</p>
                    <button class="setup-btn">Einstellungen öffnen</button>
                </div>
            `;
        }
    }

    function renderError(title, detail) {
        return `
            <div class="no-config-state">
                <div class="config-icon">⚠️</div>
                <h3>${escapeHtml(title)}</h3>
                <p>${escapeHtml(detail)}</p>
                <button class="setup-btn">Einstellungen prüfen</button>
            </div>
        `;
    }

    function updateCalendarBadge() {
        const days = getNext7Days();
        let totalEvents = 0;
        days.forEach((day) => {
            totalEvents += getEventsForDay(day).length;
        });
        els.calendarBadge.textContent = `${totalEvents} Termin${totalEvents !== 1 ? 'e' : ''}`;
    }

    function updateTasksBadge() {
        const incomplete = tasks.filter((t) => !t.completed).length;
        els.tasksBadge.textContent = `${incomplete} offen`;
    }

    function updateLastRefresh() {
        const now = new Date();
        els.lastUpdate.textContent = formatTime(now);
    }

    // ─── Demo Data ────────────────────────────────────
    function generateDemoEvents() {
        const days = getNext7Days();
        const events = [];

        const templates = [
            { summary: 'Kita — Zeyn Ali',         type: 'school',  startH: 8,  endH: 14, location: 'Kita Sonnenschein' },
            { summary: 'Arbeit',                   type: 'work',    startH: 9,  endH: 17, location: '' },
            { summary: 'Kinderarzt Yusha',          type: 'health',  startH: 10, endH: 11, location: 'Dr. Müller, Hauptstr. 12' },
            { summary: 'Familien Abendessen',       type: 'family',  startH: 18, endH: 20, location: '' },
            { summary: 'Sport / Fitnessstudio',     type: 'health',  startH: 7,  endH: 8,  location: 'FitX' },
            { summary: 'Meeting — Projekt Alpha',   type: 'work',    startH: 14, endH: 15, location: 'Online' },
            { summary: 'Schwimmkurs Zeyn Ali',      type: 'school',  startH: 15, endH: 16, location: 'Schwimmbad Nord' },
            { summary: 'Einkaufen',                 type: 'default', startH: 11, endH: 12, location: 'REWE' },
            { summary: 'Geburtstag — Oma',          type: 'family',  startH: 0,  endH: 0,  allDay: true, location: '' },
            { summary: 'Elternabend Kita',          type: 'school',  startH: 19, endH: 20, location: 'Kita Sonnenschein' },
            { summary: 'Zahnarzt',                  type: 'health',  startH: 9,  endH: 10, location: 'Dr. Schmidt, Gartenstr. 5' },
            { summary: 'Spielplatz mit Kindern',    type: 'family',  startH: 15, endH: 17, location: 'Stadtpark' },
        ];

        // Distribute events across the 7 days
        const distribution = [
            [0, 1, 3, 6],       // Today
            [1, 4, 7],          // Tomorrow
            [0, 5, 11],         // Day 3
            [1, 10, 3],         // Day 4
            [8],                // Day 5 (all-day event)
            [0, 1, 9],          // Day 6
            [4, 2, 11],         // Day 7
        ];

        distribution.forEach((templateIndices, dayOffset) => {
            const day = days[dayOffset];
            templateIndices.forEach((tmplIdx) => {
                const tmpl = templates[tmplIdx];
                const start = new Date(day);
                const end = new Date(day);

                if (tmpl.allDay) {
                    start.setHours(0, 0, 0, 0);
                    end.setDate(end.getDate() + 1);
                    end.setHours(0, 0, 0, 0);
                } else {
                    start.setHours(tmpl.startH, 0, 0, 0);
                    end.setHours(tmpl.endH, 0, 0, 0);
                }

                events.push({
                    summary: tmpl.summary,
                    start,
                    end,
                    location: tmpl.location,
                    description: '',
                    allDay: !!tmpl.allDay,
                });
            });
        });

        events.sort((a, b) => {
            if (a.allDay && !b.allDay) return -1;
            if (!a.allDay && b.allDay) return 1;
            return a.start - b.start;
        });

        return events;
    }

    function generateDemoTasks() {
        const now = new Date();
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const nextWeek = new Date(now);
        nextWeek.setDate(nextWeek.getDate() + 5);
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);

        return [
            { summary: 'Wocheneinkauf erledigen',       completed: false, priority: 'high',   due: tomorrow,  notes: 'Milch, Brot, Obst, Windeln' },
            { summary: 'Kita-Beitrag überweisen',       completed: false, priority: 'high',   due: yesterday, notes: '' },
            { summary: 'Geschenk für Oma besorgen',     completed: false, priority: 'medium', due: nextWeek,  notes: 'Sie wünscht sich ein Buch' },
            { summary: 'Wäsche waschen & aufhängen',    completed: false, priority: 'medium', due: null,      notes: '' },
            { summary: 'Termin beim Kinderarzt machen', completed: false, priority: 'low',    due: null,      notes: 'U-Untersuchung Yusha' },
            { summary: 'Altpapier rausbringen',         completed: true,  priority: 'none',   due: null,      notes: '' },
            { summary: 'Auto waschen',                  completed: true,  priority: 'low',    due: null,      notes: '' },
        ];
    }

    function updateDemoBanner() {
        let banner = document.getElementById('demo-banner');
        if (demoMode) {
            if (!banner) {
                banner = document.createElement('div');
                banner.id = 'demo-banner';
                banner.className = 'demo-banner';
                banner.innerHTML = `
                    <span>✨ Demo-Modus — </span>
                    <button class="demo-setup-btn setup-btn">iCloud verbinden</button>
                `;
                const header = document.getElementById('app-header');
                header.parentNode.insertBefore(banner, header.nextSibling);
            }
        } else if (banner) {
            banner.remove();
        }
    }

    // ─── Utility ──────────────────────────────────────
    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function truncate(str, max) {
        if (str.length <= max) return str;
        return str.substring(0, max) + '…';
    }

    // ─── Boot ─────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', init);
})();
