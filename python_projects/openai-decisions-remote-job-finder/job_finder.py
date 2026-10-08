import argparse
import getpass
import json
import os
import sys

import serpapi
from openai import APIError, OpenAI


REMOTE_QUESTION = {
    "type": "predicate",
    "name": "fully_remote",
    "instructions": "Does this listing allow fully remote work without required office visits?",
}

MATCH_QUESTION = {
    "type": "choice",
    "name": "match",
    "instructions": (
        "Does this job meet the stated preferences? Check the duties, employment type, "
        "remote work, and any requested country or time zone. "
        "Choose skip for a clear conflict, even if other details are missing. "
        "Otherwise, use needs_review if a requirement cannot be checked from the listing."
    ),
    "choices": [
        {
            "value": "shortlist",
            "description": "The listing explicitly supports all required preferences.",
        },
        {
            "value": "skip",
            "description": "The listing clearly conflicts with a required preference.",
        },
        {
            "value": "needs_review",
            "description": (
                "There is no clear conflict, but a required detail is missing or unclear."
            ),
        },
    ],
}

FIT_QUESTION = {
    "type": "score",
    "name": "role_fit",
    "instructions": (
        "Rate how closely the listed duties and skills match the requested role. "
        "Evaluate role content only, independently of location and working arrangements."
    ),
    "levels": [
        {"label": "weak", "description": "Different work, or too little role detail to assess."},
        {"label": "partial", "description": "Some relevant duties, but the main focus differs."},
        {"label": "strong", "description": "The main duties and skills match the requested role."},
    ],
}

QUESTIONS = [REMOTE_QUESTION, MATCH_QUESTION, FIT_QUESTION]


def search_jobs(query, key, country="us", location=None, limit=5):
    params = {
        "engine": "google_jobs",
        "q": query,
        "gl": country,
        "hl": "en",
        "json_restrictor": "jobs_results",
    }
    if location:
        params["location"] = location

    client = serpapi.Client(api_key=key, timeout=60)
    data = client.search(params)
    if data.get("error"):
        raise RuntimeError("SerpApi could not return job results for this search.")

    return data.get("jobs_results", [])[:limit]


def assess_job(job, preferences, client):
    decision = client.decisions.create(
        model="gpt-6-luna",
        input=json.dumps({"preferences": preferences, "job": job}, ensure_ascii=False),
        questions=QUESTIONS,
    )
    answers = {}
    for answer in decision.answers:
        answers[answer.name] = answer.model_dump()

    match = answers.get("match", {})
    status = "needs_review"
    if match.get("type") == "choice":
        status = match["choice"]
    return {"job": job, "status": status, "answers": answers}


def show_results(report):
    print(f"Query: {report['query']}\n")
    if not report["results"]:
        print("No jobs returned for this search.")
        return

    for result in report["results"]:
        job, answers = result["job"], result["answers"]
        print(f"{job.get('title', 'Untitled role')} | {job.get('company_name', 'Unknown company')}")
        print(f"Location: {job.get('location', 'Not stated')}")
        print(f"Decision: {result['status']}")
        for name, label, field in (
            ("match", "Decision confidence", "confidence"),
            ("fully_remote", "Fully remote probability", "probability"),
            ("role_fit", "Role fit (0-2)", "score"),
        ):
            answer = answers.get(name, {})
            value = answer.get(field)
            display = f"{value:.2f}" if value is not None else "unavailable"
            print(f"{label}: {display}")
        if any(a.get("type") == "refusal" for a in answers.values()):
            print("At least one question was refused; review this listing manually.")
        description = " ".join(job.get("description", "").split())
        print(f"Description: {description[:400]}{'...' if len(description) > 400 else ''}")
        links = [item for item in job.get("apply_options", []) if item.get("link")]
        for item in links[:2]:
            print(f"Apply ({item.get('title', 'listing')}): {item['link']}")
        if not links and job.get("share_link"):
            print(f"Listing: {job['share_link']}")
        print()


def get_key(name):
    key = os.environ.get(name) or getpass.getpass(f"{name}: ")
    if not key.strip():
        raise RuntimeError(f"{name} is required.")
    return key.strip()


def main():
    parser = argparse.ArgumentParser(description="Find remote jobs with SerpApi and OpenAI Decisions.")
    parser.add_argument("query", help="Search query, such as 'remote Python developer'")
    parser.add_argument("--preferences", required=True, help="Role and remote-work requirements")
    parser.add_argument("--country", default="us", help="Google Jobs country code (default: us)")
    parser.add_argument("--location", help="Search origin, such as 'London, England, United Kingdom'")
    parser.add_argument("--limit", type=int, choices=range(1, 11), default=5)
    parser.add_argument("--json", action="store_true", help="Print full results as JSON")
    args = parser.parse_args()
    if not args.query.strip() or not args.preferences.strip():
        parser.error("The query and preferences must not be blank.")

    jobs = search_jobs(args.query, get_key("SERPAPI_API_KEY"), args.country, args.location, args.limit)
    results = []
    if jobs:
        with OpenAI(api_key=get_key("OPENAI_API_KEY"), timeout=60, max_retries=2) as client:
            for job in jobs:
                results.append(assess_job(job, args.preferences, client))

    report = {"query": args.query, "preferences": args.preferences, "results": results}
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        show_results(report)


if __name__ == "__main__":
    try:
        main()
    except (serpapi.HTTPError, serpapi.TimeoutError):
        sys.exit("SerpApi request failed. Check your key, search parameters, and connection.")
    except APIError:
        sys.exit("OpenAI request failed. Check your key, API access, billing, and connection.")
    except RuntimeError as exc:
        sys.exit(str(exc))
