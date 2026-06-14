# Run and Agent Testing

## Local Smoke Test

```bash
testdev test .
testdev test ./my-app --port 4000
```

The command detects the package manager, installs dependencies, typechecks TypeScript, runs the test and build scripts, starts the app, and requests up to 15 discovered routes.

## AI Browser Agent

Set an API key and install Chromium:

```bash
npx playwright install chromium
export OPENAI_API_KEY="sk-..."
testdev agent https://example.com --steps 12
```

Optional configuration:

- `OPENAI_BASE_URL`: OpenAI-compatible API base URL
- `TESTDEV_MODEL`: model name, default `gpt-4o-mini`
- `TESTDEV_LLM_KEY`: fallback API key

The agent avoids destructive actions, records browser errors, and reports HTTP responses with status 400 or greater.
