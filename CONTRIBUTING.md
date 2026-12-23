# Contributing

Issues and pull requests are welcome. By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately, as the [security policy](SECURITY.md) says, not in an issue.

## Reporting a bug

[Open an issue](https://github.com/ornadoc/website/issues/new) with the version you use, the steps or a minimal document that shows the problem, and what you expected to happen.

## Making a change

For anything larger than a small fix, open an issue first so we can agree on the approach.

Clone the repositories listed in the [README](README.md#build) next to this one. You need Go 1.27+, and Node 22+ and Chrome for the browser tests:

```sh
./build.sh
test/linkcheck.sh
node --test test/*.test.mjs
```

The example documents come from [ornadoc](https://github.com/ornadoc/ornadoc): change them there. See [Common changes](README.md#common-changes) for new pages and templates.

## Sending a pull request

- Keep it to one change, and say what it does and why.
- Look at changed pages in light and dark mode, and at phone width.
- Update the README when behavior changes.
- Start the commit message with a type, such as `fix: update broken links` or `feat: add an option`.
