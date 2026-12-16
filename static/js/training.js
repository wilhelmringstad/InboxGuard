/**
 * InboxGuard — Training Quiz Logic
 * Handles: start quiz, submit answers, show AI feedback, display summary.
 * Answer history is tracked client-side to keep session cookies small.
 */

document.addEventListener("DOMContentLoaded", function () {
    var startSection = document.getElementById("trainingStart");
    var quizSection = document.getElementById("trainingQuiz");
    var summarySection = document.getElementById("trainingSummary");

    var startBtn = document.getElementById("startTrainingBtn");
    var btnPhishing = document.getElementById("btnPhishing");
    var btnReal = document.getElementById("btnReal");
    var nextBtn = document.getElementById("nextEmailBtn");
    var restartBtn = document.getElementById("restartBtn");

    var answerButtons = document.getElementById("answerButtons");
    var feedbackSection = document.getElementById("feedbackSection");
    var feedbackLoading = document.getElementById("feedbackLoading");

    var totalEmails = 10;
    var isLastEmail = false;
    var nextEmailData = null;
    var answerHistory = [];

    startBtn.addEventListener("click", startTraining);
    restartBtn.addEventListener("click", startTraining);
    btnPhishing.addEventListener("click", function () { submitAnswer("phishing"); });
    btnReal.addEventListener("click", function () { submitAnswer("real"); });
    nextBtn.addEventListener("click", showNextEmail);

    function startTraining() {
        answerHistory = [];
        var nameInput = document.getElementById("playerName");
        var name = nameInput ? nameInput.value.trim() : "";

        startSection.classList.add("d-none");
        summarySection.classList.add("d-none");
        quizSection.classList.remove("d-none");
        feedbackSection.classList.add("d-none");
        feedbackLoading.classList.add("d-none");
        answerButtons.classList.remove("d-none");

        fetch("/api/training/start", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: name }),
        })
            .then(function (res) { return res.json(); })
            .then(function (data) {
                totalEmails = data.total;
                isLastEmail = false;
                displayEmail(data);
            })
            .catch(function () {
                alert("Failed to start training. Please try again.");
            });
    }

    function displayEmail(data) {
        document.getElementById("emailSender").textContent = data.sender || "Unknown";
        document.getElementById("emailSubject").textContent = data.subject || "No Subject";
        document.getElementById("emailBody").textContent = data.content;

        var progress = (data.current / data.total) * 100;
        document.getElementById("progressFill").style.width = progress + "%";
        document.getElementById("progressText").textContent = data.current + " / " + data.total;
        document.getElementById("progressPercent").textContent = Math.round(progress) + "%";
    }

    function submitAnswer(answer) {
        btnPhishing.disabled = true;
        btnReal.disabled = true;
        answerButtons.classList.add("d-none");
        feedbackLoading.classList.remove("d-none");

        fetch("/api/training/answer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ answer: answer }),
        })
            .then(function (res) { return res.json(); })
            .then(function (data) {
                feedbackLoading.classList.add("d-none");

                if (data.error) {
                    alert(data.error);
                    answerButtons.classList.remove("d-none");
                    btnPhishing.disabled = false;
                    btnReal.disabled = false;
                    return;
                }

                // Save answer for summary display
                answerHistory.push({
                    subject: data.subject || "",
                    sender: data.sender || "",
                    is_correct: data.is_correct,
                    correct_answer: data.correct_answer,
                    explanation: data.explanation,
                });

                var badge = document.getElementById("feedbackBadge");
                if (data.is_correct) {
                    badge.textContent = "Correct!";
                    badge.className = "feedback-badge feedback-correct";
                } else {
                    badge.textContent = "Wrong! The correct answer was: " + data.correct_answer;
                    badge.className = "feedback-badge feedback-wrong";
                }

                document.getElementById("feedbackExplanation").textContent = data.explanation;

                nextEmailData = data.next_email || null;
                isLastEmail = !nextEmailData;
                nextBtn.innerHTML = isLastEmail
                    ? '<i class="bi bi-trophy me-2"></i> See Results'
                    : '<i class="bi bi-arrow-right me-2"></i> Next Email';

                feedbackSection.classList.remove("d-none");
                btnPhishing.disabled = false;
                btnReal.disabled = false;
            })
            .catch(function () {
                feedbackLoading.classList.add("d-none");
                answerButtons.classList.remove("d-none");
                btnPhishing.disabled = false;
                btnReal.disabled = false;
                alert("Failed to submit answer. Please try again.");
            });
    }

    function showNextEmail() {
        if (isLastEmail) {
            showSummary();
            return;
        }

        if (nextEmailData) {
            displayEmail(nextEmailData);
            nextEmailData = null;
        }

        feedbackSection.classList.add("d-none");
        answerButtons.classList.remove("d-none");
    }

    function showSummary() {
        quizSection.classList.add("d-none");

        fetch("/api/training/summary")
            .then(function (res) { return res.json(); })
            .then(function (data) {
                document.getElementById("summaryScoreValue").textContent = data.score;
                document.getElementById("summaryScoreTotal").textContent = data.total;
                document.getElementById("summaryPercent").textContent =
                    "You got " + data.percentage + "% correct";

                var scoreFill = document.getElementById("trainingScoreFill");
                var circumference = 339.292;
                var offset = circumference - (data.percentage / 100) * circumference;
                scoreFill.style.strokeDashoffset = circumference;
                setTimeout(function () { scoreFill.style.strokeDashoffset = offset; }, 50);

                var color;
                if (data.percentage >= 80) {
                    color = "var(--safe)";
                } else if (data.percentage >= 50) {
                    color = "var(--warning)";
                } else {
                    color = "var(--danger)";
                }
                scoreFill.style.stroke = color;
                document.getElementById("summaryScoreValue").style.color = color;

                // Build summary details from client-side history
                var details = document.getElementById("summaryDetails");
                details.innerHTML = "";
                answerHistory.forEach(function (a, i) {
                    var card = document.createElement("div");
                    card.className = "card p-3 mb-3";

                    var header = document.createElement("div");
                    header.className = "d-flex justify-content-between align-items-center mb-2";

                    var title = document.createElement("strong");
                    title.textContent = (i + 1) + ". " + a.subject;

                    var badgeEl = document.createElement("span");
                    if (a.is_correct) {
                        badgeEl.className = "badge bg-success";
                        badgeEl.textContent = "Correct";
                    } else {
                        badgeEl.className = "badge bg-danger";
                        badgeEl.textContent = "Wrong";
                    }

                    header.appendChild(title);
                    header.appendChild(badgeEl);

                    var meta = document.createElement("div");
                    meta.className = "text-muted small mb-2";
                    meta.textContent = "From: " + a.sender + " | Answer: " + a.correct_answer;

                    var explanation = document.createElement("p");
                    explanation.className = "text-muted mb-0 small";
                    explanation.textContent = a.explanation;

                    card.appendChild(header);
                    card.appendChild(meta);
                    card.appendChild(explanation);
                    details.appendChild(card);
                });

                summarySection.classList.remove("d-none");
            })
            .catch(function () {
                alert("Failed to load summary. Please try again.");
            });
    }
});
