# Remote job finder with OpenAI Decisions and SerpApi

Search Google Jobs with SerpApi, then assess each listing against your preferences with OpenAI's Decisions API. The script asks a Predicate, Choice, and Score question and prints the decisions beside job descriptions and application links.

## Run

Install Python 3.10 or newer and [uv](https://docs.astral.sh/uv/getting-started/installation/). From this folder:

```bash
uv sync --locked
uv run job_finder.py "SerpApi remote jobs" \
  --country us \
  --preferences "Full-time Python developer advocacy, including tutorials and example projects. Fully remote. Full-time contract roles are acceptable."
```

The script uses `SERPAPI_API_KEY` and `OPENAI_API_KEY`, or asks for missing keys through hidden terminal prompts. Get keys from the [SerpApi dashboard](https://serpapi.com/dashboard) and [OpenAI platform](https://platform.openai.com/api-keys).

Change the query and preferences for another role or country. `--country` controls Google Jobs localization; `--location` is the search origin. Include where you want to work in your preferences so the model can assess stated hiring restrictions.

The default limit is five listings from the first page. Use `--limit 10` for up to ten, or `--json` for complete descriptions and structured answers. The terminal view shows a description excerpt; the model receives the full description returned by SerpApi. The script does not open the employer's website.

The script uses the model's Choice answer as the job's status. If that answer is refused or missing, it uses `needs_review`. The JSON output includes all three answers. Check the employer's listing before applying.

The example uses the public beta [OpenAI Decisions API](https://developers.openai.com/api/docs/guides/decisions), `gpt-6-luna`, and the official `serpapi` and `openai` packages.
