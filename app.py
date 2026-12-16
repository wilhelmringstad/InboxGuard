"""
InboxGuard — Flask application for phishing email detection.
Routes:
    /           -> Scanner page (main page)
    /training   -> Training quiz page
    /about      -> About page with usage guide
    /analyze    -> POST endpoint for email analysis (returns JSON)
"""

import os
import json
import base64
import random
import requests
from flask import Flask, render_template, request, jsonify, session
from dotenv import load_dotenv

# Load environment variables from .env file
basedir = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(basedir, ".env"))

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-secret-key")

# Maximum upload size: 5MB
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024

# Groq API configuration
GROQ_API_KEY = os.environ.get("GROQ_API_KEY")
GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_TEXT_MODEL = "llama-3.3-70b-versatile"
GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct"

# System prompt used for all analysis requests
SYSTEM_PROMPT = "You are a phishing detection AI. Always respond with valid JSON only."

# Analysis prompt template
ANALYSIS_PROMPT = """You are a cybersecurity expert specializing in phishing detection. Analyze the following email and determine if it is a phishing attempt.

Sender address: {sender}

Email body:
{body}

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{{
    "score": <number 0-100 representing phishing risk>,
    "risk_level": "<high/medium/low>",
    "summary": "<1-2 sentence summary of the analysis>",
    "issues": [
        {{
            "type": "<critical/warning/safe>",
            "text": "<description of the issue found>"
        }}
    ]
}}

Rules for scoring:
- 0-30: Low risk (appears legitimate)
- 31-69: Medium risk (some suspicious elements)
- 70-100: High risk (likely phishing)

Always include at least one item in the issues array. Use "critical" for serious red flags, "warning" for suspicious elements, and "safe" for positive indicators."""

# Prompt used when an image is provided
IMAGE_PROMPT = """You are a cybersecurity expert specializing in phishing detection. The user has uploaded a screenshot of an email. Analyze it for phishing indicators.

{extra_context}

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{{
    "score": <number 0-100 representing phishing risk>,
    "risk_level": "<high/medium/low>",
    "summary": "<1-2 sentence summary of the analysis>",
    "issues": [
        {{
            "type": "<critical/warning/safe>",
            "text": "<description of the issue found>"
        }}
    ]
}}

Rules for scoring:
- 0-30: Low risk (appears legitimate)
- 31-69: Medium risk (some suspicious elements)
- 70-100: High risk (likely phishing)

Always include at least one item in the issues array. Use "critical" for serious red flags, "warning" for suspicious elements, and "safe" for positive indicators."""


@app.route("/")
def guide():
    """Render the guide page with usage instructions and screenshot tips."""
    return render_template("guide.html")


@app.route("/scan")
def scanner():
    """Render the scanner page where users can analyze emails."""
    return render_template("scanner.html")


@app.route("/training")
def training():
    """Render the training/quiz page."""
    return render_template("training.html")


@app.route("/about")
def about():
    """Render the about page with project info."""
    return render_template("about.html")


@app.route("/education")
def education():
    """Render the education page about phishing motives, consequences, and recovery."""
    return render_template("education.html")


def parse_ai_response(ai_text):
    """
    Parse and validate the JSON response from the AI model.
    Handles markdown code fences and validates required fields.
    """
    # Clean up response if it has markdown code fences
    if ai_text.startswith("```"):
        ai_text = ai_text.split("\n", 1)[1]
        ai_text = ai_text.rsplit("```", 1)[0]
        ai_text = ai_text.strip()

    analysis = json.loads(ai_text)

    # Validate and sanitize the response
    analysis["score"] = max(0, min(100, int(analysis.get("score", 50))))

    if analysis.get("risk_level") not in ("high", "medium", "low"):
        if analysis["score"] >= 70:
            analysis["risk_level"] = "high"
        elif analysis["score"] >= 40:
            analysis["risk_level"] = "medium"
        else:
            analysis["risk_level"] = "low"

    if not analysis.get("issues"):
        analysis["issues"] = [{"type": "safe", "text": "No issues detected"}]

    return analysis


def analyze_text_with_groq(sender, body):
    """
    Send email text to Groq API for phishing analysis.
    Uses the text-only Llama 3.3 model.
    """
    prompt = ANALYSIS_PROMPT.format(
        sender=sender if sender else "Not provided",
        body=body if body else "Not provided"
    )

    payload = {
        "model": GROQ_TEXT_MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt}
        ],
        "temperature": 0.3,
        "max_tokens": 1024
    }

    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }

    response = requests.post(GROQ_API_URL, headers=headers, json=payload, timeout=30)
    response.raise_for_status()

    result = response.json()
    ai_text = result["choices"][0]["message"]["content"].strip()
    return parse_ai_response(ai_text)


def analyze_image_with_groq(image_b64, mime_type, sender="", body=""):
    """
    Send an email screenshot to Groq API for phishing analysis.
    Uses the vision-capable Llama 4 Scout model.
    """
    # Build extra context from text fields if provided
    extra_parts = []
    if sender:
        extra_parts.append(f"The user also provided the sender address: {sender}")
    if body:
        extra_parts.append(f"The user also provided this email text: {body}")
    extra_context = "\n".join(extra_parts) if extra_parts else ""

    prompt = IMAGE_PROMPT.format(extra_context=extra_context)

    # Build multimodal message with image and text
    user_content = [
        {
            "type": "image_url",
            "image_url": {
                "url": f"data:{mime_type};base64,{image_b64}"
            }
        },
        {
            "type": "text",
            "text": prompt
        }
    ]

    payload = {
        "model": GROQ_VISION_MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content}
        ],
        "temperature": 0.3,
        "max_tokens": 1024
    }

    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }

    response = requests.post(GROQ_API_URL, headers=headers, json=payload, timeout=60)
    response.raise_for_status()

    result = response.json()
    ai_text = result["choices"][0]["message"]["content"].strip()
    return parse_ai_response(ai_text)


@app.route("/analyze", methods=["POST"])
def analyze():
    """
    Analyze an email for phishing indicators using Groq AI.
    Accepts form data with 'sender', 'body', and optional 'image' file.
    Returns a risk score and list of flagged issues.
    """
    sender = request.form.get("sender", "").strip()
    body = request.form.get("body", "").strip()
    image = request.files.get("image")

    # If no input provided, return an error
    if not sender and not body and not image:
        return jsonify({"error": "Please provide a sender address, email body, or screenshot."}), 400

    # Check if Groq API key is configured
    if not GROQ_API_KEY:
        return jsonify({"error": "Groq API key not configured. Add GROQ_API_KEY to .env file."}), 500

    try:
        # If an image is uploaded, use the vision model
        if image and image.filename:
            # Validate file type in Python
            allowed_types = {"image/png", "image/jpeg", "image/webp"}
            mime_type = image.content_type or ""
            if mime_type not in allowed_types:
                return jsonify({"error": "Invalid image format. Please upload PNG, JPG, or WEBP."}), 400

            # Read and encode the image
            image_data = image.read()
            if len(image_data) > 5 * 1024 * 1024:
                return jsonify({"error": "Image too large. Maximum size is 5MB."}), 400

            image_b64 = base64.b64encode(image_data).decode("utf-8")
            analysis = analyze_image_with_groq(image_b64, mime_type, sender, body)
        else:
            analysis = analyze_text_with_groq(sender, body)

        return jsonify(analysis)

    except requests.exceptions.Timeout:
        return jsonify({"error": "Analysis timed out. Please try again."}), 504

    except requests.exceptions.HTTPError as e:
        return jsonify({"error": f"AI service error: {e.response.status_code}"}), 502

    except (json.JSONDecodeError, KeyError):
        return jsonify({"error": "Failed to parse AI response. Please try again."}), 500

    except Exception as e:
        return jsonify({"error": f"Analysis failed: {str(e)}"}), 500


def load_emails():
    """Load the training email dataset from data/emails.json."""
    path = os.path.join(os.path.dirname(__file__), "data", "emails.json")
    with open(path, "r") as f:
        return json.load(f)


def personalize_email(email, name):
    """Replace placeholder names with the player's name in email fields."""
    if not name:
        return email
    slug = name.lower().replace(" ", "")
    result = {}
    for key in email:
        if isinstance(email[key], str):
            val = email[key]
            val = val.replace("Joachim Helland", name)
            val = val.replace("Bing291985", slug)
            val = val.replace("Joachim", name)
            val = val.replace("j.helland", slug)
            val = val.replace("Fred", name)
            result[key] = val
        else:
            result[key] = email[key]
    return result


@app.route("/api/training/start", methods=["POST"])
def training_start():
    """Start a new training session with 10 random emails."""
    data = request.get_json() or {}
    name = data.get("name", "").strip()

    all_emails = load_emails()
    indices = list(range(len(all_emails)))
    selected = random.sample(indices, min(10, len(indices)))
    session["training_indices"] = selected
    session["training_index"] = 0
    session["training_score"] = 0
    session["training_total"] = len(selected)
    session["training_name"] = name

    email = personalize_email(all_emails[selected[0]], name)
    return jsonify({
        "current": 1,
        "total": len(selected),
        "subject": email.get("subject", ""),
        "sender": email.get("sender", ""),
        "content": email.get("content", ""),
    })


@app.route("/api/training/answer", methods=["POST"])
def training_answer():
    """Submit an answer for the current training email and get AI feedback."""
    data = request.get_json()
    user_answer = data.get("answer")

    all_emails = load_emails()
    indices = session.get("training_indices", [])
    index = session.get("training_index", 0)
    total = session.get("training_total", 0)
    name = session.get("training_name", "")

    if index >= total:
        return jsonify({"error": "Training session is over."}), 400

    email = personalize_email(all_emails[indices[index]], name)
    correct = email["label"]
    is_correct = user_answer == correct

    if is_correct:
        session["training_score"] = session.get("training_score", 0) + 1

    # Get explanation from Groq
    try:
        explanation_payload = {
            "model": GROQ_TEXT_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an email security educator. Explain in 2-3 sentences why "
                        "the following email is " + correct + ". Be specific about the "
                        "indicators that reveal whether it is phishing or legitimate."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Subject: {email.get('subject', 'N/A')}\n"
                        f"From: {email.get('sender', 'N/A')}\n\n"
                        f"{email['content']}"
                    ),
                },
            ],
            "temperature": 0.5,
            "max_tokens": 256,
        }

        headers = {
            "Authorization": f"Bearer {GROQ_API_KEY}",
            "Content-Type": "application/json",
        }

        resp = requests.post(GROQ_API_URL, headers=headers, json=explanation_payload, timeout=30)
        resp.raise_for_status()
        explanation = resp.json()["choices"][0]["message"]["content"].strip()
    except Exception:
        explanation = (
            f"This email is {correct}."
            + (
                " It contains typical phishing indicators such as urgency, suspicious links, or requests for personal information."
                if correct == "phishing"
                else " It appears to be a legitimate email with no obvious phishing indicators."
            )
        )

    session["training_index"] = index + 1

    result = {
        "is_correct": is_correct,
        "correct_answer": correct,
        "explanation": explanation,
        "subject": email.get("subject", ""),
        "sender": email.get("sender", ""),
        "current": index + 1,
        "total": total,
    }

    # Include next email if available
    if index + 1 < total:
        next_email = personalize_email(all_emails[indices[index + 1]], name)
        result["next_email"] = {
            "current": index + 2,
            "total": total,
            "subject": next_email.get("subject", ""),
            "sender": next_email.get("sender", ""),
            "content": next_email.get("content", ""),
        }

    return jsonify(result)


@app.route("/api/training/summary", methods=["GET"])
def training_summary():
    """Return the final score for the training session."""
    total = session.get("training_total", 0)
    score = session.get("training_score", 0)

    if total == 0:
        return jsonify({"error": "No training session found."}), 400

    return jsonify({
        "score": score,
        "total": total,
        "percentage": round((score / total) * 100),
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", debug=True)
