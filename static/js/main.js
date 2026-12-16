/**
 * InboxGuard — Minimal UI JavaScript
 * Only handles: drag & drop, image preview, and async form submit.
 * All validation and analysis logic is in Python (app.py).
 */

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("scannerForm");
    if (!form) return;

    const fileInput = document.getElementById("fileInput");
    const uploadZone = document.getElementById("uploadZone");
    const preview = document.getElementById("uploadPreview");
    const placeholder = document.getElementById("uploadPlaceholder");
    const previewImg = document.getElementById("previewImg");

    // Track pasted image (not in fileInput, so we store it separately)
    let pastedFile = null;

    // --- Image upload UI ---
    uploadZone.addEventListener("click", () => fileInput.click());

    uploadZone.addEventListener("dragover", (e) => { e.preventDefault(); uploadZone.classList.add("dragover"); });
    uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("dragover"));
    uploadZone.addEventListener("drop", (e) => {
        e.preventDefault();
        uploadZone.classList.remove("dragover");
        if (e.dataTransfer.files.length) { pastedFile = null; fileInput.files = e.dataTransfer.files; showPreview(e.dataTransfer.files[0]); }
    });

    fileInput.addEventListener("change", (e) => { if (e.target.files.length) { pastedFile = null; showPreview(e.target.files[0]); } });

    // --- Paste image from clipboard (Print Screen → Ctrl+V) ---
    document.addEventListener("paste", (e) => {
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith("image/")) {
                e.preventDefault();
                const file = items[i].getAsFile();
                pastedFile = file;
                fileInput.value = "";
                showPreview(file);
                break;
            }
        }
    });

    document.getElementById("removeImage").addEventListener("click", (e) => {
        e.stopPropagation();
        fileInput.value = "";
        pastedFile = null;
        previewImg.src = "";
        preview.classList.add("d-none");
        placeholder.classList.remove("d-none");
    });

    function showPreview(file) {
        if (!file.type.startsWith("image/")) return;
        const r = new FileReader();
        r.onload = (e) => { previewImg.src = e.target.result; placeholder.classList.add("d-none"); preview.classList.remove("d-none"); };
        r.readAsDataURL(file);
    }

    // --- Form submit (sends to Python backend, displays result) ---
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const formCard = form.closest(".card");
        const spinner = document.getElementById("loadingSpinner");
        const result = document.getElementById("resultSection");

        formCard.classList.add("d-none");
        result.classList.add("d-none");
        spinner.classList.remove("d-none");

        try {
            const fd = new FormData(form);
            if (pastedFile) { fd.set("image", pastedFile, "screenshot.png"); }
            const res = await fetch("/analyze", { method: "POST", body: fd });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Analysis failed");

            // Show results (all logic/scoring done in Python)
            const scoreFill = document.getElementById("scoreFill");
            const circumference = 339.292;
            const offset = circumference - (data.score / 100) * circumference;
            scoreFill.style.strokeDashoffset = circumference;
            setTimeout(() => { scoreFill.style.strokeDashoffset = offset; }, 50);

            const colors = { high: "var(--danger)", medium: "var(--warning)", low: "var(--safe)" };
            scoreFill.style.stroke = colors[data.risk_level] || "var(--accent)";

            document.getElementById("riskScore").textContent = data.score + "%";
            document.getElementById("riskScore").style.color = colors[data.risk_level] || "var(--accent)";
            document.getElementById("riskLabel").textContent = {high:"High Risk", medium:"Medium Risk", low:"Low Risk"}[data.risk_level];

            const summary = document.getElementById("resultSummary");
            summary.className = "alert alert-" + data.risk_level;
            summary.textContent = data.summary;

            const list = document.getElementById("issuesList");
            list.innerHTML = "";
            data.issues.forEach((i) => {
                const d = document.createElement("div");
                d.className = "issue-item issue-" + i.type;
                d.innerHTML = '<i class="bi ' + ({critical:"bi-exclamation-triangle-fill",warning:"bi-exclamation-circle-fill",safe:"bi-check-circle-fill"}[i.type] || "bi-exclamation-circle-fill") + ' issue-icon"></i><span>' + i.text + '</span>';
                list.appendChild(d);
            });

            result.classList.remove("d-none");
        } catch (err) {
            alert("Error: " + err.message);
            formCard.classList.remove("d-none");
        } finally {
            spinner.classList.add("d-none");
        }
    });

    // --- Scan again ---
    document.getElementById("scanAgainBtn").addEventListener("click", () => {
        form.reset();
        pastedFile = null;
        previewImg.src = "";
        preview.classList.add("d-none");
        placeholder.classList.remove("d-none");
        document.getElementById("resultSection").classList.add("d-none");
        form.closest(".card").classList.remove("d-none");
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
});
