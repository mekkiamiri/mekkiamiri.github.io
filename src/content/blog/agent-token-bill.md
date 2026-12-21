---
title: "48,000 tokens per turn before reading a single file: what really lowers an agent's bill"
description: "Headroom, shunt-anywhere, LEARNINGS.md, Spring AI's prompt cache: token-saving recipes count tokens, not a bill. My benches on Java: what goes out on every turn, zero delegations in 60 runs, a cache turned off by default and a counter 4.3 times too high."
date: 2026-12-21
tags: ["agents", "tokens", "cost", "Spring AI", "MCP", "measurement"]
lang: en
draft: true
---

Everyone promises to lower an agent's bill: a compressor, a plugin, a method, a configuration line. I put several of them on the bench, on Java, recomputing the bill message by message. Most promises do not show up on the bill. Two settings do.

This article shows the problem and three measurements. The rest, with the working methods for agents and the full protocol, is in my talk.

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

Where do they come from? From my configuration: 32 plugins and 290 tools loaded, sent again on every turn, before any file is read. **[measured]** That is where the savings are: what goes out again on every turn, not what the agent reads once. For comparison, on the agent-skills chains of another bench, full reads of more than 350 lines weigh 0.9 to 6.7% of input tokens, at most. **[measured]**

Others have measured it at scale. According to TurnCost (arXiv 2610.15093), the number of turns explains 84% of the variance in a trajectory's cost, against 4% for the average observation size. **[sourced]** Quesma benchmarked a token reducer over 1,740 runs: the cost per task goes up by 1% with Claude Code and by 17% with OpenCode and DeepSeek. **[sourced]** Removing tokens does not lower the bill if the tool adds a turn. **[opinion]**

## The real bill comes from four fields

A "token" counter adds up things that do not have the same price. The API returns four numbers per message: uncached input, cache read, cache write, output. A read costs 10% of the input price, a write 125%. **[sourced]**

```java
double realInputCost(CallUsage u) {
    return u.input()      * inputPerMillion / MILLION
         + u.cacheRead()  * inputPerMillion * 0.10 / MILLION
         + u.cacheWrite() * inputPerMillion * 1.25 / MILLION;
}
```

In this article, the real bill is this calculation, message by message, at the public price. Everything else follows from it.

## shunt: zero delegations in 60 runs

shunt-anywhere, a port of Spotify's plugin, refuses a full read of a file longer than 350 lines and hands it to a small model, Haiku, which returns only a few lines. The repository claims "~90% fewer tokens"; its README computes 97% on four scenarios, 28,027 tokens against 746. **[sourced]** That calculation compares reading the whole file with a summary, without the small model and without the cache.

My bench: 5 questions on three Spring Framework 6.2.0 files, Opus 5.5 and Sonnet 5.5, with and without shunt, 3 runs per cell, 60 runs, none in error. **[measured]**

```
$ jq -c 'select(.shunt)|{modele,question,appels_ouvrier}' runs.jsonl
{"modele":"sonnet","question":"Q1-constantes","appels_ouvrier":0}
{"modele":"opus","question":"Q4-flux-doDispatch","appels_ouvrier":0}
# 30 runs avec shunt : 0 appel à l'ouvrier
```

The small model was never called. The hook does block the full read; the agent runs a grep, then a targeted read, which the hook lets through. **[measured]** Cost drops by 7% with Opus ($5.887 against $5.494) and by 3% with Sonnet ($2.450 against $2.370), with 100% recall everywhere; these gaps come from the prompt cache, since no delegation happened. **[measured]**

I raised the objection "your questions were too short" myself. I ran the test again on three client documents of about 40,000 tokens: still 0 calls to the small model. **[measured]** Current models already stop reading the whole file when the question is precise. **[opinion]**

## Headroom: 1.2% on my workstation's counter

Headroom sits between the agent and the model and compresses what the agent reads. Its package promises "Cut costs by 50-90%"; the table in its README gives 21 to 57% fewer tokens on four of the vendor's scenarios. **[sourced]** These are compressed tokens, not a bill, and not a full task.

The proxy has been running on my workstation since November. Its own counter **[measured]**:

```
$ headroom savings
Last 30 days  1.2%  saved 15,098,274 / 1,278,294,638 tokens  · of new input 13.2%
```

1.2% of the relayed input, 13.2% of new tokens. The gap has an explanation: the history reread on every turn is already cached, and Headroom leaves it alone so as not to break the cache. **[sourced]** This is the tool's counter, not an A/B test: it mixes all my sessions and says nothing about task success. The effect on the bill for the same task is not measured; it will be before April, 10 tasks, 3 runs, with and without. I claim nothing more.

## Spring AI: the cache is off by default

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

## getPromptTokens(): a bill 4.3 times too high

The cache is on, and you want to see it in your dashboard. Second trap: in Spring AI 2.1.0, `getPromptTokens()` adds up input, cache read and cache write. **[sourced]** On every run, the sum of `getPromptTokens()` equals `input + cache_read + cache_creation` to the token. **[measured]**

```java
Usage u = response.getMetadata().getUsage();
double naive = u.getPromptTokens() * inputPerMillion / MILLION;
CallUsage call = new CallUsage(input, cacheRead, cacheWrite, output);
double real = tariff.realCost(call);
```

On the 20-turn conversation, cache on: $0.083 on the naive counter, $0.019 on the real bill, a ratio of 4.3. **[measured]** The counter hides the savings; it would hide an extra charge just as well, cache writes never read back, since it does not tell reads from writes. **[opinion]**

One more line for anyone who deploys several instances: over 30 JVM starts, the `@Tool` methods came out in 2 different orders, and each new order makes the cached prefix get written again (0 tokens read, 5,859 written). **[measured]** Sort your tools by name.

## What does not lower the bill, and what does

On another bench, the same Java app coded 3 times by the agent alone and by 8 working methods ([Agent Skills](https://github.com/addyosmani/agent-skills), [Spec Kit](https://github.com/github/spec-kit), GSD, OpenSpec, Superpowers…), 30 runs, $610, judged by 169 hidden tests written beforehand. **[measured]** No method costs less than the agent alone at equal quality: GSD and OpenSpec cost the same ($15.65 and $15.25 against $16.65) but pass 85 and 90 tests against 109; only Superpowers stands out from the noise on cost (1.57 times the agent alone, Welch's t of 3.96). **[measured]** In the provisional ranking of 14/12 (autonomous mode; a guided ranking, with a product reviewer at every turn, is in progress), Agent Skills comes second and is the best of the 8 methods on hidden tests: 108 out of 169, on par with the agent alone, for $23.82, 1.43 times its cost, a gap that 3 runs are not enough to confirm. **[measured]** You choose a method for quality, not for the bill; in this bench, Agent Skills is the one to try first. **[opinion]**

What remains is whatever avoids redoing turns. Addy Osmani, in his X post of 02/12/2026, "Your Ambition is your Agent's Bottleneck.", writes: "Keep an IMPOSSIBLE.md in your repo: what your agent tried and failed at, with the task, the prompt, the context and the check that failed". **[sourced]** He also mentions a "learning log" on the product side; my `LEARNINGS.md` is the agent-side adaptation: an inbox of corrections, reread at the start of each session. Osmani does not talk about saving tokens. The link with the bill is my hypothesis **[opinion]**; its measurement is planned before April, same tasks replayed after a week of recorded lessons.

What lowered my bill, measured:

- **Turn the cache on** in Spring AI, plus `cacheToolResults(true)`: cost at 23% over 20 turns. **[measured]**
- **Count correctly**: the bill from the four fields, never from `getPromptTokens()`. **[measured]**
- **Look at what goes out on every turn**: input tokens divided by the number of turns. For me, 47,817 before any read. The gain from a trimmed configuration remains to be measured. **[measured]**

And one rule for everything else: before keeping a recipe, measure the real bill of 10 of your cases, 3 runs each, as cost per success. With a standard deviation of 20 to 30% from one run to the next (on my bench, 21% for the agent alone), 3 runs per arm only detect a gap of 46 to 69%; 30 runs per arm, a gap of 14 to 22% (calculation, 5% risk, 80% power). **[measured]** Below that, keep the simplest configuration. **[opinion]**

This is the thread of the talk I am proposing to Devoxx France: "Moins de tokens, facture plus basse ? Les recettes d'agent au banc d'essai" (Fewer tokens, lower bill? Agent recipes on the test bench). The benches will be published before the talk; I will post the links here, on this blog.
