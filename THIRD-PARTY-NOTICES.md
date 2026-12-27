# Third-party notices

## mattpocock/skills

Most skills in `.agents/skills/`, and their mirror under `.claude/skills/`, are adapted from https://github.com/mattpocock/skills at commit `d81f3a183412e71a5b1e84ca21bc1a35eea03a60`: all except `code-review` and `ship`. Some are edited here. `docs/agents/issue-tracker.md`, `docs/agents/domain.md`, and `docs/agents/triage-labels.md` are adapted from that repository's setup templates. The Standards portion and smell baseline in `.agents/skills/code-review/REVIEWERS.md`, and the two-axis structure that skill extends, are adapted from its `code-review` skill.

MIT License

Copyright (c) 2026 Matt Pocock

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## code-review

The Bugs and Proof reviewers in `.agents/skills/code-review/` were written for this template. Their approach draws on published review skills, with no text copied from them: the fresh-context reviewer and its "set aside" list from obra/superpowers (`requesting-code-review`), entry-point mapping and the closing "not reviewed" audit from getsentry/skills (`find-bugs`), confidence filtering from Anthropic's `code-review` plugin, and the test and silent-failure checks from Anthropic's `pr-review-toolkit`.

## TMDB

`public/tmdb.svg` is TMDB's logo, unmodified, from https://www.themoviedb.org/about/logos-attribution. TMDB requires applications that use its API to show it with the notice in the page footer.
