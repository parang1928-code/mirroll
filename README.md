# Mirroll

**Your camera roll knows what you value.** https://parang1928-code.github.io/mirroll/

Reads your ~100 most recent photos and shows which human values they keep returning to. Photos never leave your device: the model runs in the browser, and anything that looks like an ID, card, document or screenshot is excluded before analysis.

## mirroll for code: what does your codebase value?

```
npx github:parang1928-code/mirroll
```

Every file is scored against eight values by what its lines actually do, and drawn as one line in `mirroll.svg`:

| Value | What counts |
| --- | --- |
| Reliability | tests, assertions, error handling, retries |
| Clarity | comments, docs, types |
| Security | auth, validation, hashing, rate limits |
| Speed | caching, memoization, concurrency, streaming |
| Craft | styles, components, accessibility, motion |
| Reach | i18n, locales, time zones |
| Data | schemas, migrations, queries |
| Automation | CI, scripts, Docker, infrastructure |

```
mirroll  8 files in leakproof

  ┃┃┃┃┃┃┃┃

  This codebase values Security and Automation.
  It guards the door before it opens it.
```

Put the picture in your README:

```md
![What this codebase values](./mirroll.svg)
```

Options: `--svg path` to choose where the picture goes, `--no-svg`, `--json`. Zero dependencies, nothing leaves your machine.

MIT · made by Junik Park
