const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const clock = document.getElementById('datetime-display');
const dateDisplay = clock?.querySelector('[data-clock-date]');
const timeDisplay = clock?.querySelector('[data-clock-time]');

if (clock && dateDisplay && timeDisplay) {
    function updateClock() {
        const now = new Date();
        const month = months[now.getMonth()];
        const day = String(now.getDate()).padStart(2, '0');
        const year = now.getFullYear();
        const [hours, minutes, seconds] = [now.getHours(), now.getMinutes(), now.getSeconds()]
            .map((part) => String(part).padStart(2, '0'));
        dateDisplay.textContent = `${month} : ${day} : ${year}`;
        timeDisplay.textContent = `TOD ⟿ ${hours} : ${minutes} : ${seconds}`;
        clock.dateTime = now.toISOString();
        window.setTimeout(updateClock, 1000 - now.getMilliseconds());
    }

    updateClock();
    clock.hidden = false;
}