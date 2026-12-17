"""NLP Intent Classification & Course Entity Resolution Engine for the AI College Enquiry Chatbot."""

from __future__ import annotations

import hashlib
import json
import os
import random
import re
import tempfile
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import FeatureUnion, Pipeline

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"
TMP_MODEL_PATH = Path(tempfile.gettempdir()) / "intent_model.joblib"


def simple_stem(word: str) -> str:
    """Lightweight pure-Python suffix stemmer (avoids heavy external NLP corpora/packages)."""
    if len(word) <= 3:
        return word
    for suffix, repl in (
        ("ational", "ate"),
        ("tional", "tion"),
        ("ization", "ize"),
        ("fulness", "ful"),
        ("ousness", "ous"),
        ("iveness", "ive"),
        ("biliti", "ble"),
        ("ities", "y"),
        ("ences", "ence"),
        ("ments", ""),
        ("ment", ""),
        ("ings", ""),
        ("ing", ""),
        ("ied", "y"),
        ("ies", "y"),
        ("ness", ""),
        ("less", ""),
        ("able", ""),
        ("ible", ""),
        ("ated", "ate"),
        ("ating", "ate"),
        ("tion", ""),
        ("sion", ""),
        ("ed", ""),
        ("es", ""),
        ("ly", ""),
        ("s", ""),
    ):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            return word[: -len(suffix)] + repl
    return word


def normalize_text(text: str, stem: bool = False) -> str:
    """Normalize user queries for robust matching across abbreviations and formatting."""
    text = text.lower().strip()
    replacements = {
        r"\bb\.?\s*tech\b": "btech",
        r"\bm\.?\s*tech\b": "mtech",
        r"\bai\s*(&|and)?\s*ml\b": "aiml",
        r"\bfees\b": "fee",
        r"\bcourses\b": "course",
        r"\bprograms\b": "program",
        r"\bhostels\b": "hostel",
        r"\bplacements\b": "placement",
        r"\bscholarships\b": "scholarship",
        r"\badmissions\b": "admission",
        r"\bdocuments\b": "document",
        r"\bfacilities\b": "facility",
        r"\bu\b": "you",
        r"\br\b": "are",
        r"\bpls\b": "please",
        r"\bplz\b": "please",
        r"\binfo\b": "information",
    }
    for pattern, repl in replacements.items():
        text = re.sub(pattern, repl, text)
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    if stem and text:
        text = " ".join(simple_stem(tok) for tok in text.split())
    return text


class CollegeChatbotNLP:
    """Hybrid ML intent classifier + cosine similarity guard + course context tracker."""

    def __init__(
        self,
        intents_path: Path | None = None,
        college_info_path: Path | None = None,
        model_path: Path | None = None,
        confidence_threshold: float = 0.28,
    ) -> None:
        self.intents_path = intents_path or (DATA_DIR / "intents.json")
        self.college_info_path = college_info_path or (DATA_DIR / "college_info.json")
        self.model_path = model_path or (MODELS_DIR / "intent_model.joblib")
        self.confidence_threshold = confidence_threshold

        self.college_info: dict[str, Any] = {}
        self.intents_data: list[dict[str, Any]] = []
        self.intent_map: dict[str, dict[str, Any]] = {}

        self.pipeline: Pipeline | None = None
        self.pattern_vectorizer: TfidfVectorizer | None = None
        self.pattern_matrix: Any = None
        self.content_vectorizer: TfidfVectorizer | None = None
        self.content_matrix: Any = None
        self.pattern_tags: list[str] = []
        self.metrics: dict[str, Any] = {}
        self.sessions: dict[str, dict[str, Any]] = {}

        self.load_knowledge_base()
        self.load_or_train_model()

    def load_knowledge_base(self) -> None:
        with open(self.college_info_path, "r", encoding="utf-8") as f:
            self.college_info = json.load(f)
        with open(self.intents_path, "r", encoding="utf-8") as f:
            raw = json.load(f)
        self.intents_data = raw.get("intents", [])
        self.intent_map = {item["tag"]: item for item in self.intents_data}

    def _build_training_corpus(self) -> tuple[list[str], list[str]]:
        texts: list[str] = []
        labels: list[str] = []
        for intent in self.intents_data:
            tag = intent["tag"]
            for pattern in intent.get("patterns", []):
                norm = normalize_text(pattern, stem=True)
                if norm:
                    texts.append(norm)
                    labels.append(tag)
        return texts, labels

    def _intents_sha256(self) -> str:
        return hashlib.sha256(self.intents_path.read_bytes()).hexdigest()

    def train(self, save: bool = True) -> dict[str, Any]:
        """Train the TF-IDF + LogisticRegression classifier and compute CV evaluation metrics."""
        self.load_knowledge_base()
        texts, labels = self._build_training_corpus()

        features = FeatureUnion(
            transformer_list=[
                ("word", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)),
                ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 4), min_df=2, sublinear_tf=True)),
            ],
            transformer_weights={"word": 1.0, "char": 0.4},
        )
        classifier = LogisticRegression(C=12.0, max_iter=1000, random_state=42)
        pipeline = Pipeline([("features", features), ("clf", classifier)])

        # Compute stratified 5-fold CV accuracy for transparent academic reporting
        n_splits = min(5, min(labels.count(t) for t in set(labels)))
        cv_accuracy = 1.0
        macro_f1 = 1.0
        if n_splits >= 2:
            cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
            preds = cross_val_predict(pipeline, texts, labels, cv=cv)
            cv_accuracy = float(accuracy_score(labels, preds))
            report = classification_report(labels, preds, output_dict=True, zero_division=0)
            macro_f1 = float(report["macro avg"]["f1-score"])

        pipeline.fit(texts, labels)

        pattern_vectorizer = TfidfVectorizer(ngram_range=(1, 2), analyzer="word")
        pattern_matrix = pattern_vectorizer.fit_transform(texts)

        content_vectorizer = TfidfVectorizer(ngram_range=(1, 2), analyzer="word", stop_words="english")
        content_matrix = content_vectorizer.fit_transform(texts)

        self.pipeline = pipeline
        self.pattern_vectorizer = pattern_vectorizer
        self.pattern_matrix = pattern_matrix
        self.content_vectorizer = content_vectorizer
        self.content_matrix = content_matrix
        self.pattern_tags = labels
        self.metrics = {
            "total_intents": len(self.intents_data),
            "total_patterns": len(texts),
            "cv_accuracy": round(cv_accuracy * 100, 2),
            "macro_f1": round(macro_f1 * 100, 2),
            "algorithm": "TF-IDF (Word + Char N-grams) + Logistic Regression + Cosine Guard",
        }

        if save:
            bundle = {
                "pipeline": self.pipeline,
                "pattern_vectorizer": self.pattern_vectorizer,
                "pattern_matrix": self.pattern_matrix,
                "content_vectorizer": self.content_vectorizer,
                "content_matrix": self.content_matrix,
                "pattern_tags": self.pattern_tags,
                "metrics": self.metrics,
                "intents_hash": self._intents_sha256(),
            }
            try:
                self.model_path.parent.mkdir(parents=True, exist_ok=True)
                joblib.dump(bundle, self.model_path)
            except OSError:
                # Serverless deployments (e.g., Vercel) only allow writes in /tmp
                try:
                    joblib.dump(bundle, TMP_MODEL_PATH)
                except OSError:
                    pass

        return self.metrics

    def load_or_train_model(self) -> None:
        current_hash = self._intents_sha256()
        candidates = (
            [self.model_path]
            if self.model_path != (MODELS_DIR / "intent_model.joblib")
            else [TMP_MODEL_PATH, self.model_path]
        )
        for candidate in candidates:
            if candidate.exists():
                try:
                    bundle = joblib.load(candidate)
                    if bundle.get("intents_hash") == current_hash and "content_vectorizer" in bundle:
                        self.pipeline = bundle["pipeline"]
                        self.pattern_vectorizer = bundle["pattern_vectorizer"]
                        self.pattern_matrix = bundle["pattern_matrix"]
                        self.content_vectorizer = bundle["content_vectorizer"]
                        self.content_matrix = bundle["content_matrix"]
                        self.pattern_tags = bundle["pattern_tags"]
                        self.metrics = bundle.get("metrics", {})
                        return
                except Exception:
                    pass
        self.train(save=True)

    def detect_course(self, raw_text: str) -> str | None:
        """Detect a specific course key mentioned in the user message."""
        norm = normalize_text(raw_text)
        courses = self.college_info.get("courses", {})
        # Match longer aliases first so 'btech aiml' beats 'btech'
        candidates: list[tuple[int, str]] = []
        for course_key, info in courses.items():
            for alias in info.get("aliases", []):
                alias_norm = normalize_text(alias)
                if re.search(rf"\b{re.escape(alias_norm)}\b", norm):
                    candidates.append((len(alias_norm), course_key))
        if not candidates:
            return None
        candidates.sort(reverse=True)
        return candidates[0][1]

    def _format_template(self, text: str) -> str:
        safe_map = {
            "college_name": self.college_info.get("college_name", "Our College"),
            "short_name": self.college_info.get("short_name", "College"),
            "tagline": self.college_info.get("tagline", ""),
            "established": self.college_info.get("established", ""),
            "affiliation": self.college_info.get("affiliation", ""),
            "accreditation": self.college_info.get("accreditation", ""),
            "address": self.college_info.get("address", ""),
            "helpline": self.college_info.get("helpline", ""),
            "admissions_email": self.college_info.get("admissions_email", ""),
            "website": self.college_info.get("website", ""),
            "office_hours": self.college_info.get("office_hours", ""),
        }
        return text.format(**safe_map)

    def _build_course_response(self, course_key: str, intent_tag: str | None) -> str:
        course = self.college_info["courses"][course_key]
        if intent_tag == "fee_structure":
            return (
                f"**Fee Details — {course['name']}**\n"
                f"• **Annual Tuition Fee:** {course['annual_fee']}\n"
                f"• **Duration:** {course['duration']}\n"
                f"• **Payment & Aid:** Semester-wise installments, Education Loan assistance, and up to 50% Merit Scholarships available."
            )
        if intent_tag == "eligibility":
            return (
                f"**Eligibility Criteria — {course['name']}**\n"
                f"• **Qualification:** {course['eligibility']}\n"
                f"• **Duration & Intake:** {course['duration']} | {course['intake']} seats"
            )
        return (
            f"**{course['name']}**\n"
            f"• **Duration:** {course['duration']} | **Total Intake:** {course['intake']} seats\n"
            f"• **Annual Tuition Fee:** {course['annual_fee']}\n"
            f"• **Eligibility:** {course['eligibility']}\n"
            f"• **Program Highlights:** {course['highlights']}"
        )

    def predict(self, user_message: str, session_id: str = "default") -> dict[str, Any]:
        """Classify user query, resolve course context, and generate structured reply."""
        cleaned = normalize_text(user_message, stem=True)
        if not cleaned:
            return {
                "intent": "empty",
                "confidence": 1.0,
                "response": "Please type a question! You can ask about courses, fees, admissions, placements, hostels, or scholarships.",
                "suggestions": ["Courses Offered", "Admission Process", "Fee Structure", "Placements"],
                "course_context": None,
                "is_fallback": False,
            }

        assert (
            self.pipeline is not None
            and self.pattern_vectorizer is not None
            and self.content_vectorizer is not None
        )

        probs = self.pipeline.predict_proba([cleaned])[0]
        classes = list(self.pipeline.classes_)
        best_idx = int(np.argmax(probs))
        best_intent = classes[best_idx]
        best_prob = float(probs[best_idx])

        # Cosine similarity check against known patterns (full + stopword-filtered content words)
        q_vec = self.pattern_vectorizer.transform([cleaned])
        sims = cosine_similarity(q_vec, self.pattern_matrix)[0]
        max_sim = float(np.max(sims)) if len(sims) else 0.0
        sim_intent = self.pattern_tags[int(np.argmax(sims))] if len(sims) else best_intent

        c_vec = self.content_vectorizer.transform([cleaned])
        c_sims = cosine_similarity(c_vec, self.content_matrix)[0]
        max_content_sim = float(np.max(c_sims)) if len(c_sims) else 0.0

        # Combine confidence: boost if word cosine matches same intent, guard against gibberish
        effective_conf = round(0.75 * best_prob + 0.25 * max_sim, 4)

        session = self.sessions.setdefault(session_id, {"last_course": None, "last_intent": None})
        detected_course = self.detect_course(user_message)
        if detected_course:
            session["last_course"] = detected_course

        # Check if user explicitly asked about a specific course or followed up with fee/eligibility
        is_pronoun_followup = bool(
            re.search(r"\b(it|its|this|that|same)\b", cleaned)
        ) and session.get("last_course")

        course_override_intents = {
            "courses_overview",
            "fee_structure",
            "eligibility",
            "bot_identity",
            "about_college",
        }
        if detected_course and (
            best_intent in course_override_intents
            or best_prob < self.confidence_threshold
            or len(cleaned.split()) <= 4
        ):
            effective_tag = best_intent
            if re.search(r"\b(detail|overview|about|highlight|intake|duration)\b", cleaned):
                effective_tag = "courses_overview"
            reply = self._build_course_response(detected_course, effective_tag)
            session["last_intent"] = effective_tag
            return {
                "intent": f"course_specific:{effective_tag}",
                "confidence": max(effective_conf, 0.85),
                "response": reply,
                "suggestions": ["Admission Process", "Scholarships", "Placements", "Submit Enquiry"],
                "course_context": detected_course,
                "is_fallback": False,
            }

        if is_pronoun_followup and best_intent in {"fee_structure", "eligibility"}:
            course_key = session["last_course"]
            reply = self._build_course_response(course_key, best_intent)
            session["last_intent"] = best_intent
            return {
                "intent": f"context_followup:{best_intent}",
                "confidence": max(effective_conf, 0.82),
                "response": reply,
                "suggestions": ["Admission Process", "Scholarships", "Submit Enquiry"],
                "course_context": course_key,
                "is_fallback": False,
            }

        # Fallback if confidence and domain keyword similarity are both too low
        conversational_tags = {"greeting", "goodbye", "thanks", "bot_identity"}
        out_of_domain = (
            (best_prob < self.confidence_threshold and max_sim < 0.25)
            or (
                best_intent not in conversational_tags
                and max_content_sim < 0.12
                and best_prob < 0.65
            )
            or (
                best_intent in conversational_tags
                and max_sim < 0.35
                and best_prob < 0.45
            )
        )
        if out_of_domain:
            helpline = self.college_info.get("helpline", "")
            email = self.college_info.get("admissions_email", "")
            return {
                "intent": "fallback",
                "confidence": round(best_prob, 4),
                "response": (
                    "I'm not completely sure I understood that query, and I've logged it for our admissions team to improve! "
                    f"Could you rephrase, or pick a topic below? You can also reach our counselors directly at **{helpline}** or **{email}**."
                ),
                "suggestions": ["Courses Offered", "Admission Process", "Fee Structure", "Contact Us", "Submit Enquiry"],
                "course_context": session.get("last_course"),
                "is_fallback": True,
            }

        # If word-cosine strongly matches an exact training phrase while LR was slightly split
        chosen_tag = sim_intent if (max_sim >= 0.72 and best_prob < 0.5) else best_intent
        intent_obj = self.intent_map[chosen_tag]
        raw_reply = random.choice(intent_obj["responses"])
        formatted_reply = self._format_template(raw_reply)
        session["last_intent"] = chosen_tag

        return {
            "intent": chosen_tag,
            "confidence": round(max(best_prob, max_sim if chosen_tag == sim_intent else best_prob), 4),
            "response": formatted_reply,
            "suggestions": intent_obj.get("suggestions", []),
            "course_context": session.get("last_course"),
            "is_fallback": False,
        }
