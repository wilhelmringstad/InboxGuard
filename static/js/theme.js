/**
 * InboxGuard — Theme Toggle (dark/light mode)
 * Uses Bootstrap 5.3 data-bs-theme and localStorage for persistence.
 */

document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.getElementById("themeToggle");
    var icon = document.getElementById("themeIcon");
    if (!toggle || !icon) return;

    function updateIcon() {
        var current = document.documentElement.getAttribute("data-bs-theme");
        icon.className = current === "dark" ? "bi bi-moon-fill" : "bi bi-sun-fill";
    }

    updateIcon();

    toggle.addEventListener("click", function () {
        var current = document.documentElement.getAttribute("data-bs-theme");
        var next = current === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-bs-theme", next);
        localStorage.setItem("theme", next);
        updateIcon();
    });
});
