"""CLI script to train, cross-validate, and interactively test the College Enquiry NLP model."""

from nlp_engine import CollegeChatbotNLP


def main() -> None:
    nlp = CollegeChatbotNLP()
    metrics = nlp.train(save=True)
    print("=== NLP Model Evaluation Report ===")
    for key, value in metrics.items():
        print(f"  {key}: {value}")

    sample_queries = [
        "Hi there",
        "Tell me about B.Tech AI & ML",
        "What is its fee?",
        "How are the placements?",
        "Is hostel available?",
        "What documents do I need for admission?",
        "What is the weather on Mars?",
    ]
    print("\n=== Sample Inference Check ===")
    for query in sample_queries:
        res = nlp.predict(query, session_id="eval-demo")
        print(f"Q: {query}")
        print(f"   -> intent={res['intent']} | confidence={res['confidence']} | fallback={res['is_fallback']}")


if __name__ == "__main__":
    main()
