# LinkLens

**Look before you click.** A privacy-first cybersecurity awareness project that inspects the structure of HTTP and HTTPS URLs and explains potential warning signs.

LinkLens is designed as an offline educational tool, not an antivirus, website scanner, or phishing verdict service.

## Features

- Responsive dashboard with dark/light themes and subtle animations.
- Explainable risk-indicator score (0–100) using 13 deterministic checks.
- Parsed hostname, protocol, port, address type and query count.
- Signal-only and all-checks views, with each rule's point contribution.
- Session-only scan history, history statistics, and clear-history control.
- Copyable human-readable summaries and structured JSON report export.
- Built-in synthetic examples using reserved domains and IP ranges.
- No external API, backend, network requests, or runtime dependencies.
- Command-line interface and automated tests.

## Run the project

Open **index.html** in a modern browser. No npm install, web server, internet connection, or API key is required. For a public portfolio demo, you can serve the built index.html as a static page.

Try one of the synthetic examples, or paste an HTTP/HTTPS URL into the input. Never rely on the score as proof that clicking a link is safe.

## Development

Requires Node.js 18+ for building and testing.

```sh
npm run build
npm test
```

The build assembles the source into a self-contained index.html. There are no dependencies to install for these commands. The unit and UI wiring tests run with Node's built-in test runner.

For the command-line tool:

```sh
node cli.mjs https://example.test
node cli.mjs http://192.0.2.10:8080/verify --json
printf '%s\n' 'https://example.test' | node cli.mjs --stdin
```

Avoid putting sensitive URLs into shell arguments because shell history can retain them.

### Optional browser test

The included tests/browser-smoke.mjs tests actual browser interactions and layout. It requires Playwright and a compatible Chromium browser installed locally:

```sh
npm install --no-save playwright
npx playwright install chromium
node tests/browser-smoke.mjs
```

To use an existing installed Chromium executable, set the CHROMIUM_PATH environment variable. The SCREENSHOT_DIR environment variable optionally writes desktop, light theme and mobile screenshots to an existing directory.

## How scoring works

Triggered rules contribute these fixed points, capped at 100:

| Signal | Points |
|---|---:|
| Unencrypted HTTP | 12 |
| Direct IP address | 22 |
| Embedded user information | 30 |
| Internationalized hostname | 16 |
| Non-default port | 10 |
| Many hostname labels (5+) | 8 |
| Long hostname (>50 chars) | 8 |
| Many hostname hyphens (3+) | 7 |
| Account or verification wording | 6 |
| Multiple encoded characters (4+) | 7 |
| Many query parameters (6+) | 5 |
| Ambiguous backslash syntax | 12 |
| Internal or single-label hostname | 8 |

Score bands: 0–19 few indicators, 20–39 review recommended, 40–64 elevated indicators, 65–100 high indicators. The weights are educational design choices, not calibrated probabilities or validated detection accuracy.

## Privacy and limitations

- All URL analysis runs locally using the standard URL parser. The app does not visit the supplied URL, fetch DNS, follow redirects, check certificates, retrieve webpages, or query a reputation database.
- History is limited to the latest 50 successful scans and held only in page memory. It resets on refresh. History and reports omit full URLs, credentials, path contents, and query values. They include parsed hostnames and structural metadata, which may still be sensitive; review before sharing.
- The input itself remains visible while working; use Clear to remove it. Closing the browser tab ends the session.
- HTTPS alone is not a safety guarantee. Legitimate URLs can trigger rules and malicious URLs can trigger none. The analyzer is not a substitute for independent verification, browser protections, or your organization's security tools.
- The interface uses text-only rendering for user-derived content and a restrictive Content Security Policy.

## Project structure

```text
linklens/
├── index.html              # Standalone offline application
├── cli.mjs                 # Command-line entry point
├── package.json
├── src/
│   ├── analyzer.mjs        # URL parsing, rule engine and reports
│   ├── page.html           # HTML template
│   ├── styles.css          # Responsive themes and components
│   └── ui.js               # UI wiring and session state
├── scripts/
│   └── build.mjs           # Dependency-free bundler
└── tests/
    ├── analyzer.test.mjs   # Analyzer and privacy tests
    ├── ui-logic.test.mjs   # Built app logic with a mocked DOM
    └── browser-smoke.mjs   # Optional real-browser integration tests
```

## Test status

The 16 analyzer tests and 2 UI wiring tests pass. The real-browser integration test is supplied but could not be run in the build environment because its Chromium executable was missing. Responsive layout has been implemented with CSS media queries; visual rendering should be checked on actual desktop and mobile browsers.

## Portfolio description

LinkLens is a privacy-first URL inspection dashboard that analyzes suspicious structural indicators using a transparent, rule-based scoring engine. It presents explainable findings, local session statistics, exportable reports, responsive themes, and a command-line interface. All analysis runs offline without accessing the target website.
