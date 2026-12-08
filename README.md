# AI College Enquiry Chatbot (Mini Project)

An intelligent, full-stack **AI College Enquiry Chatbot** built with **Python**, **Scikit-Learn (NLP)**, **SQLite**, and a responsive **HTML/CSS/JavaScript** web interface. It answers prospective students' and parents' queries about courses, eligibility, fees, admissions, scholarships, placements, hostels, and campus facilities in real time, tracks conversational course context, captures admission enquiries, and provides an Admin & ML Analytics Dashboard.

---

## Project Architecture

```text
User Browser (Chat UI & Admin Dashboard)
   │  static/index.html, static/admin.html, static/app.js, static/admin.js
   ▼
Python ThreadingHTTPServer (app.py)
   ├──► NLP Intent Engine (nlp_engine.py)
   │      • Text Normalization & Abbreviation Expansion
   │      • FeatureUnion: TF-IDF Word N-grams (1,2) + Char N-grams (3,5)
   │      • Logistic Regression Classifier + Cosine Similarity Fallback Guard
   │      • Course Entity Recognition & Session Context Follow-up
   │      • Knowledge Base: data/intents.json & data/college_info.json
   │
   └──► SQLite Database (database.py -> college_chatbot.db)
          • chat_logs (queries, predicted intents, confidence, 👍/👎 feedback)
          • enquiries (student callback & admission lead submissions)
```

---

## Features

1. **Machine Learning Intent Classification (`nlp_engine.py`)**:
   - Hybrid **TF-IDF (Word + Character N-grams) + Logistic Regression** classifier trained across 19 college enquiry intents.
   - **Typo tolerance** via character n-grams (`char_wb`, 3–5) and **cosine-similarity fallback guard** to flag unknown queries cleanly.
   - Automatic **3-Fold Stratified Cross-Validation** reporting CV Accuracy and Macro F1-score.
2. **Course Entity Recognition & Multi-Turn Context**:
   - Understands queries about specific courses (`B.Tech CSE`, `B.Tech AI & ML`, `B.Tech ECE`, `BCA`, `MCA`, `MBA`) and remembers the last discussed course for follow-up questions like *"What is its fee?"* or *"eligibility?"*.
3. **Interactive Chat Web App (`/`)**:
   - Quick-topic sidebar, clickable suggestion chips, intent & confidence badges, thumbs-up/down feedback, dark/light theme toggle, optional Web Speech API voice input, and an in-app **Submit Enquiry** modal.
4. **Admin & ML Analytics Dashboard (`/admin`)**:
   - Live KPIs (Total Chats, CV Accuracy / Macro F1, Avg Confidence, Satisfaction Rate, Total Enquiries).
   - Intent distribution chart, unanswered/fallback query log, enquiry status tracker (`New`, `Contacted`, `Admitted`, `Closed`), and one-click **Retrain NLP Model**.

---

## Folder Structure

```text
TEAM_3/
├── app.py                  # HTTP server and REST API endpoints
├── nlp_engine.py           # NLP preprocessing, ML pipeline, entity & context engine
├── database.py             # SQLite persistence for chat logs, feedback & enquiries
├── evaluate_model.py       # CLI model evaluation & sample inference script
├── requirements.txt        # Python dependencies
├── data/
│   ├── college_info.json   # College profile, contacts, and course catalog (editable)
│   └── intents.json        # Training patterns, responses, and follow-up suggestions
├── static/
│   ├── index.html          # Main chatbot web UI
│   ├── admin.html          # Admin & ML analytics dashboard
│   ├── styles.css          # Responsive light/dark styling
│   ├── app.js              # Frontend chat, voice & enquiry modal logic
│   └── admin.js            # Analytics & enquiry management logic
└── tests/
    └── test_chatbot.py     # Unit & end-to-end API integration tests
```

---

## Quick Start

### 1. Install Dependencies
*(Pre-installed on this system; only needed on a fresh machine)*
```bash
pip install -r requirements.txt
```

### 2. Evaluate the ML Model (Optional CLI Check)
```bash
python evaluate_model.py
```

### 3. Start the Web Server
```bash
python app.py
```
Then open in your browser:
- **Chatbot UI:** http://127.0.0.1:8000/
- **Admin Dashboard:** http://127.0.0.1:8000/admin

### 4. Run Automated Tests
```bash
python -m unittest discover -s tests -v
```

---

## Deploy to Vercel

This project is pre-configured for **Vercel Serverless Python (`@vercel/python`)**:

- **`api/index.py`**: Exposes Vercel's vanilla Python `handler(BaseHTTPRequestHandler)` entrypoint backed by `ChatbotRouter` in `app.py`.
- **`vercel.json`**: Routes all traffic (`/(.*)`) to `/api/index.py` without custom `functions` glob overrides (avoiding `[unused_function]` errors).
- **`.vercelignore`**: Excludes `tests/`, `*.db`, and local caches to keep the serverless bundle well under Vercel's 250 MB unzipped limit (and `nltk` was removed in favor of a built-in pure-Python stemmer).
- **Pre-trained Model & Read-Only Safety**: `models/intent_model.joblib` uses a SHA-256 hash of `data/intents.json` so Vercel cold starts load the model immediately without retraining, and `database.py` automatically stores SQLite in `/tmp/college_chatbot.db` when deployed on Vercel. *(Note: `/tmp` storage on serverless functions is ephemeral across cold starts; for permanent cloud storage, point `DATABASE_PATH` or swap in a managed database like Turso/Postgres.)*

Deploy using the Vercel CLI or Git integration:
```bash
npm i -g vercel
vercel --prod
```

---

## How to Customize for Your Own College

1. Open `data/college_info.json` and update `college_name`, `short_name`, `address`, `helpline`, `admissions_email`, and `courses`.
2. Open `data/intents.json` to add or edit FAQ patterns and responses.
3. Click **Retrain NLP Model** in `/admin` (or restart `app.py` — it automatically detects edits to `intents.json` and retrains!).

---

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health and model metrics |
| `GET` | `/api/college-info` | College profile & courses JSON |
| `POST` | `/api/chat` | Send `{ "message": "...", "session_id": "..." }` and get AI reply |
| `POST` | `/api/feedback` | Save `{ "chat_id": 1, "rating": 1 }` (`1` or `-1`) |
| `POST` | `/api/enquiry` | Submit admission enquiry form to SQLite |
| `POST` | `/api/enquiry/status` | Update enquiry status from Admin UI |
| `GET` | `/api/analytics` | Fetch KPIs, intent chart, enquiries & fallback logs |
| `POST` | `/api/retrain` | Retrain the ML model and save updated bundle |
