---
title: "48,000 tokens per turn before reading a single file: what really lowers an agent's bill"
description: "Headroom, shunt-anywhere, LEARNINGS.md, Spring AI's prompt cache: token-saving recipes count tokens, not a bill. My benches on Java: what goes out on every turn, a plugin that never delegated in 30 runs, a tool description that broke the tool choice, a cache turned off by default and a token counter that must not be multiplied by the input price."
date: 2026-12-29
tags: ["agents", "tokens", "cost", "Spring AI", "MCP", "measurement"]
lang: en
draft: false
---

Everyone promises to lower an agent's bill: a compressor, a plugin, a method, a configuration line. I put several of them on the bench, on Java, recomputing the bill message by message. Most promises do not show up on the bill. One setting does: the prompt cache.

You pay for an agent's tokens in three places, and the person who chooses is not always the one who pays:

| Where | What goes out on every turn | Who pays |
|---|---|---|
| The developer's workstation | instructions, skills, installed tools, history | your team |
| The MCP server you expose | the description of every tool, then its answers | every client of your server |
| The agent you ship | system prompt, tools, conversation | your product, for every user |

Each statement below is marked **[measured]** by me, **[sourced]** from someone else, or **[opinion]**.

## What really goes out on every turn

A turn is a round trip between the agent and the model. The model keeps nothing: every request sends again the instructions (system prompt, CLAUDE.md, skills), the definition of every tool and the whole history.

```json
{
  "system": "...",
  "tools": [ ... ],
  "messages": [ ... ]
}
```

On my workstation, a short question about the Spring Framework code: 4 turns, 191,300 input tokens, that is about 47,800 per turn. **[measured]** Across the 60 runs of the same bench, the median is 47,817 tokens per turn with Sonnet and 48,278 with Opus. **[measured]**

This is an average over all the turns of a run, targeted reads included. Where do they come from? Mostly from my configuration: 32 plugins and 290 tools loaded, sent again on every turn, before any file is read. **[measured]** That is where I would look first: what goes out again on every turn, not what the agent reads once. For comparison, on the agent-skills chains of another bench, full reads of more than 350 lines weigh 0.9 to 6.7% of input tokens, at most. **[measured]**

Others have measured it at scale. According to TurnCost (arXiv 2610.15093), the number of turns explains 84% of the variance in the (log) cost of a trajectory, against 4% for the average observation size. **[sourced]** [Quesma](https://quesma.com/blog/does-rtk-make-ai-coding-cheaper/) benchmarked RTK, a token reducer, over 1,740 runs. The average cost per task goes up by 1% with Claude Code, with no clear difference from zero, and by 17% with OpenCode and DeepSeek; the total bill moves by -5% and +5%. **[sourced]** Removing tokens does not lower the bill if the tool adds a turn. **[opinion]**

## The real bill comes from four fields

A "token" counter adds up things that do not have the same price. The API returns four numbers per message: uncached input, cache read, cache write, output. On Haiku 5.5, a read costs 10% of the input price and a 5-minute write 125%. On Opus 5.5 and Sonnet 5.5, a read costs only 5%: make the ratio a parameter. **[sourced]** ([price list](https://platform.claude.com/docs/en/about-claude/pricing), read on December 29, 2026)

```java
double realCost(CallUsage u) {
    return u.input()      * inputPerMillion / MILLION
         + u.cacheRead()  * inputPerMillion * 0.10 / MILLION
                 + u.cacheWrite() * inputPerMillion * 1.25 / MILLION
         + u.output()     * outputPerMillion       / MILLION;
}
```

This is the version for Haiku 5.5. In this article, the real bill is this calculation, message by message, at the public price. Everything else follows from it.

## Workstation: shunt, zero delegations in 30 runs

shunt-anywhere, a port of Spotify's plugin, refuses a full read of a file longer than 350 lines and hands it to a small model, Haiku, which returns only a few lines. The repository claims "~90% fewer tokens"; its README computes 97% on four scenarios, 28,027 tokens against 746. **[sourced]** That calculation compares reading the whole file with a summary, without the small model and without the cache. [Spotify's own article](https://engineering.atspotify.com/2026/9/portal-by-spotify-cut-my-claude-code-token-usage-by-90) reports 82 to 94% on three large reads: these are tokens entering Claude's context, not a bill. **[sourced]**

My bench: 5 questions on three Spring Framework 6.2.0 files, Opus 5.5 and Sonnet 5.5, with and without shunt, 3 runs per cell: 60 runs, 30 of them with shunt, none in error. **[measured]**

```
$ jq -c 'select(.shunt)|{modele,question,appels_ouvrier}' runs.jsonl
{"modele":"sonnet","question":"Q1-constantes","appels_ouvrier":0}
{"modele":"opus","question":"Q4-flux-doDispatch","appels_ouvrier":0}
```

`appels_ouvrier` is the number of calls to the small model. Over the 30 runs with shunt, it was never called. The hook does block the full read; the agent runs a grep, then a targeted read, which the hook lets through. **[measured]** Cost drops by 7% with Opus ($5.887 against $5.494) and by 3% with Sonnet ($2.450 against $2.370), with 100% recall everywhere; no delegation happened, so these gaps are not a saving from delegation, and 15 runs per arm cannot tell them from chance. **[measured]** [An independent test](https://www.xda-developers.com/claudes-token-burn-problem-borrowed-spotifys-playbook/) saw the same with Opus 5.5: the read was never delegated. **[sourced]**

This does not mean shunt is useless. If your agent does read whole files, my calculation for a 15,000-token read followed by 20 turns with Opus 5.5 gives about $0.135 without shunt and $0.014 with it. It is a calculation, not a measurement: first check whether your agent reads that way.

Current models already stop reading the whole file when the question is precise. **[opinion]**

## Workstation: Headroom, 1.2% on my workstation's counter

Headroom sits between the agent and the model and compresses what the agent reads. Its README gives 21 to 57% fewer input tokens on four of the vendor's scenarios. **[sourced]** These are compressed tokens, not a bill, and not a full task.

The proxy has been running on my workstation since November. Its own counter **[measured]**:

```
$ headroom savings
Last 30 days  1.2%  saved 15,098,274 / 1,278,294,638 tokens  · of new input 13.2%
```

1.2% of the relayed input, 13.2% of new tokens. The gap has an explanation: the history reread on every turn is already cached, and Headroom leaves it alone so as not to break the cache. **[sourced]** This is the tool's counter, not an A/B test: it mixes all my sessions and says nothing about task success. The effect on the bill for the same task is not measured; it will be before April, 10 tasks, 3 runs, with and without. I claim nothing more.

## MCP server: your tool descriptions are on your clients' bill

An MCP server does not consume any token itself. The client's model does: the name, the parameters and the description of every tool go out with each of its requests, then every tool answer stays in the history and goes out again.

On my [demo server](https://github.com/mekkiamiri/mcp-tdd-spring-ai), a football club's ticket office with 3 tools, one request with Haiku 5.5 weighs 761 input tokens, instructions and question included. **[measured]** I have not isolated the share of the tools alone.

The obvious recipe is to shorten the descriptions. Be careful: the description is also what the model reads to choose a tool. I changed the description of `refund_ticket`, without touching the code. The model picked the right tool 32 times out of 35 before, 0 times out of 35 after, and the 17 JUnit tests stayed green. **[measured]** A tool that is no longer chosen saves nothing.

So: few tools, fair descriptions, paginated answers, and a test of the tool choice before you shorten anything. The gain of each of these on the bill remains to be measured. **[opinion]** The test is described in [the previous article](/blog/testing-mcp-tool-descriptions/).

## Shipped agent: Spring AI's cache is off by default

This is the measurement that surprised me most. With Spring AI's Anthropic client, the cache strategy defaults to `NONE`: the prefix is paid at full price on every turn. **[sourced]**

```java
AnthropicChatOptions.builder()
    .model("claude-haiku-5-5")
    .toolCallbacks(tools)
    .cacheOptions(AnthropicCacheOptions.builder()
        .strategy(AnthropicCacheStrategy.CONVERSATION_HISTORY)
        .cacheToolResults(true)
        .build())
    .build();
```

On a scripted 20-turn conversation, with Haiku 5.5, predictions committed before the measurement **[measured]**:

| Run | Strategy | Real cost | Real / no cache |
|---|---|---|---|
| none-1 | `NONE` | $0.0822 | 1.000 |
| ch-false-1 | `CONVERSATION_HISTORY` | $0.0194 | 0.235 |
| ch-true-1 | `CONVERSATION_HISTORY` + `cacheToolResults` | $0.0166 | 0.213 |

Turning the cache on brings the cost down to 23% of the cost without cache. With `cacheToolResults=false`, the default setting, 15.4% of the input cost stays at full price; `true` brings it down to 0.1%. **[measured]** Limit: a single conversation of this kind, a single model.

## Shipped agent: getPromptTokens() times the input price, a bill 4.3 times too high

The cache is on, and you want to see it in your dashboard. Second trap: in Spring AI 2.1.0, `getPromptTokens()` adds up input, cache read and cache write. This is not a bug: [issue #7268](https://github.com/spring-projects/spring-ai/issues/7268) asked for it, to follow the OpenTelemetry convention. The mistake is to multiply this total by the input price. **[sourced]** On every run, the sum of `getPromptTokens()` equals `input + cache_read + cache_creation` to the token. **[measured]**

```java
Usage u = response.getMetadata().getUsage();
double naive = u.getPromptTokens() * inputPerMillion / MILLION;
CallUsage call = new CallUsage(input, cacheRead, cacheWrite, output);
double real = tariff.realCost(call);
```

On the 20-turn conversation, cache on: $0.083 on the naive counter, $0.019 on the real bill, a ratio of 4.3. **[measured]** The counter hides the savings; it would hide an extra charge just as well, cache writes never read back, since it does not tell reads from writes. **[opinion]**

One more line for anyone who deploys several instances: over 30 JVM starts, the `@Tool` methods came out in 2 different orders, and each new order makes the cached prefix get written again (0 tokens read, 5,859 written). **[measured]** Sort your tools by name.

## What does not lower the bill, and what does

On another bench, the same Java app coded 3 times by the agent alone and by 8 spec-driven tools, which make the agent write a spec before the code ([Agent Skills](https://github.com/addyosmani/agent-skills), [Spec Kit](https://github.com/github/spec-kit), GSD, OpenSpec, Superpowers…), 30 runs in all, 3 of them with a guided variant of Agent Skills, $610, judged by 169 hidden tests written beforehand. **[measured]** None of them proves a lower cost than the agent alone at equal quality, and 3 runs only show gaps of 46 to 69%: GSD and OpenSpec cost the same ($15.65 and $15.25 against $16.65) but pass 85 and 90 tests against 109; only Superpowers stands out from the noise on cost (1.57 times the agent alone, Welch's t of 3.96). **[measured]** In the provisional ranking of 14/12 (autonomous mode; a guided ranking, with a product reviewer at every turn, is in progress), Agent Skills comes second and is the best of the 8 methods on hidden tests: 108 out of 169, on par with the agent alone, for $23.82, 1.43 times its cost, a gap that 3 runs are not enough to confirm. **[measured]** [Another bench](https://uvik.net/blog/spec-driven-development-benchmark/), by a services company, on 50 Python tickets, is kinder on quality: 42 tickets accepted with OpenSpec against 36 without a spec, at $2.71 against $2.43 per accepted ticket. **[sourced]** You choose a method for quality, not for the bill; in this bench, Agent Skills is the one to try first. **[opinion]**

What remains is whatever avoids redoing turns. Addy Osmani, in his X post of 02/12/2026, "Your Ambition is your Agent's Bottleneck.", writes: "Keep an IMPOSSIBLE.md in your repo: what your agent tried and failed at, with the task, the prompt, the context and the check that failed". **[sourced]** He also mentions a "learning log" on the product side; my `LEARNINGS.md` is the agent-side adaptation: an inbox of corrections, reread at the start of each session. Osmani does not talk about saving tokens. The link with the bill is my hypothesis **[opinion]**; its measurement is planned before April, same tasks replayed after a week of recorded lessons.

What to do on Monday:

- **Turn the cache on** in Spring AI, plus `cacheToolResults(true)`: cost at 23% over 20 turns. **[measured]**
- **Count correctly**: the bill from the four fields, never from `getPromptTokens()`. **[measured]**
- **Look at what goes out on every turn**: input tokens divided by the number of turns. For me, a median of 47,817. **[measured]** The gain from a trimmed configuration remains to be measured.
- **Test the tool choice** before you shorten a tool description: 32 out of 35, then 0. **[measured]**

And one rule for everything else: before keeping a recipe, measure the real bill of 10 of your cases, 3 runs each, as cost per success. With a standard deviation of 20 to 30% from one run to the next (on my bench, 21% for the agent alone), 3 runs per arm only detect a gap of 46 to 69%; 30 runs per arm, a gap of 14 to 22% (calculation, 5% risk, 80% power). **[measured]** Below that, keep the simplest configuration. **[opinion]**

The benches behind these numbers are not public yet; I will add the links to this article when they are.
