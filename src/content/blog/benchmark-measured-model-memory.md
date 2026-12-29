---
title: "My legacy code benchmark was mostly measuring the model's memory"
description: "Thirty questions on Apache Roller, an agent with grep, 95 to 100% correct. Then I took the tools away, and the model still answered 70 to 85% of the main set. The control to run before you compare an agent with a RAG or a code graph."
date: 2026-12-29
tags: ["agents", "benchmark", "legacy", "Java", "RAG", "measurement"]
lang: en
draft: false
---

Someone offers you a RAG or a code graph so that an agent "understands" your legacy code. To know what the tool adds, you need a baseline: the agent alone. I built that baseline on an open source project. The score was excellent, and it told me almost nothing.

## The setting

**Apache Roller** is a blog server in Java: about 70,000 lines, with Struts 2, JPA, Velocity and JSP. The code is frozen at commit `52e064a`.

I wrote 30 questions: 20 in the main set, then 10 harder ones. Each expected answer is proved by precise lines of the repository, and a script checks that those lines exist. For 14 questions, the proof is not in a `.java` file but in XML, properties or templates.

The agent alone, Sonnet 5.5 with file reading and text search, three runs per set: 96 to 97% on the main set, 95 to 100% on the hard one, for $0.047 and 15 seconds per question on the main set. **[measured]**

## The control: same questions, no tools

Roller has been public for years. The model may simply know it. So I asked the same questions to the same model, with no tool, an empty folder and one instruction: you have no access to the code, answer from memory.

I committed my prediction first: 30 to 55% correct. And a rule: above 60%, the benchmark mostly measures the memory of the model.

| Set | Agent with the code, keywords | Agent with the code, judge | No tools, keywords | No tools, judge |
|---|---|---|---|---|
| Main, 20 questions | 97%, 97%, 96% | 90%, 98%, 85% | 95%, 100% | 70%, 85% |
| Hard, 10 questions | 100%, 95%, 100% | 95%, 80%, 100% | 58%, 73% | 50%, 60% |

**[measured]** On the main set, my prediction was wrong and my rule applies: the code was hardly needed. With the judge, the agent is only about 13 points above a model that reads nothing. On the hard set, the gap is about 37 points. That is where reading the code pays.

I am not the first to see this: SWE-QA-Pro removes the questions that a model can solve from memory (arXiv 2603.16124). **[sourced]** I had not taken that precaution.

## The scoring lied too

My first scoring looked for expected words in the answer. On the first question, the control answered "Apache OpenJPA, and not Hibernate or EclipseLink". The right answer is EclipseLink. The keyword was there, inside a negation, so the score was 1.0. **[measured]**

It also fails the other way: a correct answer, "the startup fails", got zero because my keywords did not expect it. **[measured]**

So I added a judge: a small model that receives the question, the proved reference and the answer, without knowing which configuration produced it. A small judge adds its own noise. I reread 4 of its 35 disagreements with the keywords: it was clearly right twice, half right once, too strict once. **[measured]** I now quote both scores, never one alone.

## The agent corrected me

For one question, my reference said that a plugin existed without being enabled. In all three runs, the agent answered that the four plugins were enabled, and quoted a continuation line in `roller.properties`. It was right. I fixed the reference. **[measured]**

## What to do on Monday

1. **Remove the tools** and ask your questions again. This only matters for public code: on private code, the model has nothing to remember, though the control is cheap to run.
2. **Keep the questions the control fails.** They are the only ones that can separate an agent alone from an agent with an index or a graph.
3. **Reread ten answers by hand** before you trust a score, negations first.

## Limits

One project, one model, ten hard questions that I wrote after seeing the first scores. The control has two runs per set, not three: a network cut stopped the first launch. And I measured no context tool here: this article says nothing about what a RAG or a graph would add.

The questions, the runs of the agent and the keyword scoring are in [legacy-context-bench](https://github.com/mekkiamiri/legacy-context-bench). The runs of the no-tools control and of the judge are not in the repository yet: until they are, those figures rest on my word.
