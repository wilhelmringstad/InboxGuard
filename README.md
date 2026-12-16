# InboxGuard

**Detect · Learn · Safety**

InboxGuard is a web app that helps you figure out whether an email is phishing. You paste the email text or upload a screenshot, and the app gives you a risk score from 0 to 100 with a short explanation of what looks suspicious. There's also a training mode where you practise telling phishing emails from real ones.

This was a group project at Inland Norway University (INN), spring 2026.

<p>
  <img src="docs/scanner.jpg" alt="The InboxGuard scanner with a fake PayPal email pasted in" width="49%">
  <img src="docs/result.jpg" alt="Analysis result showing 95% high risk with three red flags" width="49%">
</p>

## Features

- **Scanner.** Paste the sender address and email text, or drop in a screenshot. You get a risk score, a risk level (low, medium or high) and a list of red flags and positive signs, for example a spoofed sender domain, a suspicious link or urgency tactics.
- **Screenshot analysis.** Screenshots are analysed by a vision model, so you can check an email straight from your phone or mail client without copying text.
- **Training.** A quiz with 10 random emails from a set of 40. For each email you decide "phishing" or "real", and you get an explanation after every answer and a summary at the end. The emails are personalised with your name to make them feel more realistic.
- **Education and guide pages** about common phishing signs and how to take screenshots on Windows, Mac, iPhone and Android.
- Dark and light mode.
- Nothing is stored. Emails are only sent to the model for analysis and then thrown away.

## How it works

The backend is a Flask app. When you click Analyze, the frontend sends the email to the `/analyze` endpoint. The backend builds a prompt and sends it to the Groq API:

- Text is analysed with **Llama 3.3 70B**
- Screenshots are analysed with **Llama 4 Scout** (vision)

The model has to answer in a fixed JSON format with a score, a risk level, a summary and a list of issues. The backend parses that and the frontend shows it as an animated score ring with colour-coded findings.

## Tech stack

Python 3.12, Flask, Groq API (Llama 3.3 70B and Llama 4 Scout), JavaScript, HTML/Jinja templates, CSS

## Run it locally

You need Python 3.12 and a free Groq API key from [console.groq.com](https://console.groq.com).

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env               # then paste your key into .env
python app.py
```

Open http://localhost:5000.

## Project structure

```
app.py              Flask routes, prompts and the Groq API calls
data/emails.json    the 40 emails used in training mode
templates/          the pages (guide, scanner, training, education, about)
static/             CSS, JavaScript and logos
```

## What I learned

This project taught me a lot about prompt engineering and working with LLMs in practice, for example how to get a model to answer consistently in a fixed format, and which model to use for text and which for images. It was also my first time leading the planning of a project from the very start: getting everyone to agree on one vision, splitting up the work and handling the presentation.

## Team

Made by Wilhelm, Tage and Joachim, students in the bachelor's programme *Artificial Intelligence – Development and Application* at INN.

<!-- TODO: add full names / GitHub usernames if the others want to be credited -->

My part ([@wilhelmringstad](https://github.com/wilhelmringstad)) was mainly planning and organizing the project, writing and testing prompts together with the team, and the presentation.

**Disclaimer:** InboxGuard is a student project and only an indicator tool. Always use your own judgement with suspicious emails.
