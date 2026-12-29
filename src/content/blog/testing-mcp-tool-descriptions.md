---
title: "My green tests could not see my MCP tool description"
description: "A Spring AI MCP server covered by unit, acceptance and mutation tests stays green when a single sentence of a tool description changes. The model, though, stops issuing refunds. The measurement, the cause, and the tests that were missing."
date: 2026-12-21
tags: ["MCP", "TDD", "Spring AI", "Java", "craft", "tests"]
lang: en
draft: false
---

I build an MCP server like any other backend: test-first, with a full test suite. One day I change a single sentence in a tool description. The Java code does not move. All my tests stay green. And the agent that uses my server stops refunding fans.

This article tells what happened, what I measured, and the tests I added. All the code is public: [the demo](https://github.com/mekkiamiri/mcp-tdd-spring-ai) and [the testing tool](https://github.com/mekkiamiri/mcp-tool-choice-test).

## The setup

A football club exposes three tools to an agent that answers fans: `search_match`, `refund_ticket` and `exchange_ticket`. The server is written with Spring AI (Spring Boot 4.2, MCP transport from the 2026-07-28 spec). The club rule lives in the Java code: every purchased ticket can be refunded.

```java
@McpTool(name = "refund_ticket", description = """
        Refunds a purchased ticket.
        Use when the fan wants to return their ticket or can no longer come to the match.
        """)
String refund(@McpToolParam(description = "Ticket number") String ticket_number) {
    return office.refund(ticket_number);
}
```

An MCP tool has two halves. The method, which the server runs. And the description, which the model reads to decide which tool to call. The MCP spec says so: tools are "model-controlled". **[sourced]**

## A crafter's test suite, all green

An MCP server is a backend, so I give it what I give any backend:

| Family | Tool | What it checks |
|---|---|---|
| Unit | JUnit 5, AssertJ | the club rule (refund, exchange, unknown ticket) |
| Protocol and security | `@SpringBootTest`, MCP Java SDK client, Spring Security | the `tools/call` request, errors, OAuth2 tokens |
| Acceptance | Cucumber on the JUnit platform | three Gherkin scenarios played through the MCP protocol, no model |
| Mutation | PIT | that tests turn red when the code breaks: 37 mutants killed out of 42, that is 88% **[measured]** |

Everything is green. And these are not weak tests: mutation testing proves it.

## I change one sentence

I replace the second line of the description with: "Reserved for matches cancelled by the club." The Java code does not change by a single character.

If you know MCP, you can guess what comes next: the model follows the description, not the code. It will refuse to refund a sick fan.

My tests, though, stay **all green**: unit, protocol, security, acceptance. **[measured]** They test the code. None of them reads what the model reads.

## The missing test: an agent and a real model in the pipeline

I add an `e2e` module: the same Gherkin scenarios, played this time by a test agent (Spring AI `ChatClient`, with the server tools exposed by the MCP Java client) that receives the fan's sentence in natural language.

- Original description: the fan is refunded 5 times out of 5. **[measured]**
- Changed description: **0 refunds out of 5**. The model answers "Refunds are only available when the club cancels a match". **[measured]**

On a wider bench (11 requests, 5 trials each, Haiku and Sonnet), refunds drop from 91% to 0% with Haiku, and from 100% to 0% with Sonnet. **[measured]**

The e2e test calls a real model: it costs a little, it is not deterministic, and it really runs the tools. So it runs on a schedule and on every change to the tool catalogue. In a PR, it replays a cassette, with no key.

## Making it industrial: three tests, and only one calls the LLM

An e2e test tells you something broke. It does not tell you why, and it costs money. Three more targeted tests complete it. A crafter will ask the right question first: which ones are isolated, and which one is an integration test?

| Test | Level | Real LLM | The question | In CI |
|---|---|---|---|---|
| 1. Contract | isolated | never | what changed in what the model reads? | every PR |
| 2. Record | **integration** | **yes** | does the model pick the right tool today? | before each deployment |
| 3. Replay | isolated, the LLM is replaced by its approved answers | never | are the approved choices still valid? | every PR |

Strictly speaking, contract and replay are not unit tests: they start a small Spring context, as `@WebMvcTest` does. But they use no network, no key and no model.

### Test 1, isolated: the contract

The idea exists elsewhere (mcp-tool-lock in Python, mcp-lock in TypeScript; Pact ignores descriptions). In Java, I wrote `McpContractTester`: the test compares the server's tool list with the approved file and shows the diff, sentence by sentence, as early as the PR.

### Tests 2 and 3: record with the real LLM, then replay

[mcp-tool-choice-test](https://github.com/mekkiamiri/mcp-tool-choice-test) reads like a Spring test:

```java
@McpToolChoiceTest
class ClubToolChoiceTest {

    @Autowired
    ToolChoiceTester toolChoice;

    @Test
    void a_sick_supporter_is_refunded() {
        assertThat(toolChoice.prompt("I am sick and cannot come on Saturday. My ticket is B-2026-0042.").trials(5))
                .calls("refund_ticket").withArgument("ticket", "B-2026-0042").atLeast(4);
    }
}
```

The same test class gives both:

- **`record` is the integration test.** It calls the real model five times, never runs the tool, and writes the approved file, which you review and commit.
- **`replay` isolates the LLM.** It is the default mode, and it calls no model: it compares with the approved file and fails by naming the changed tool, for example `tool 'refund_ticket': description or input schema changed`.

### The contract alone is not enough

The contract says **what** changed. It does not say whether the model still picks the right tool. Replay does not know either: it says that the approved choices are out of date. Only `record` asks the model. So the three belong in CI:

- **on every pull request**, contract and replay: free, fast, always the same result;
- **before each deployment**, `record` with the production model: a wrong choice stops the deployment. Once a day is not enough when you deploy every day.

By default the tool refuses `record` in CI, because nobody would have reviewed the approved file. Before a deployment, allow it on purpose and write to a temporary folder:

```
./mvnw test -Dtest='*ToolChoiceTest' -Dtoolchoice.mode=record \
  -Dtoolchoice.ci=false -Dtoolchoice.dir=target/tool-choice
```

I checked this command in a simulated CI with a fake model: green when it picks the right tool, red when it does not. **[measured]** The [workflow of the demo](https://github.com/mekkiamiri/mcp-tdd-spring-ai/blob/main/.github/workflows/mcp-tests.yml) has one job per test.

### Where the ideas come from

Recording then replaying comes from VCR in Ruby and vcrpy in Python. The approved files come from ApprovalTests, and the test slice from Spring Boot. What I added is their use for the tool choice of an MCP server in Java.

**Update, December 29, 2026:** this section now separates isolated tests from the integration test. The tool is on Maven Central. In a Spring AI project, one dependency gives you the three tests:

```xml
<dependency>
  <groupId>io.github.mekkiamiri</groupId>
  <artifactId>mcp-tool-choice-test-spring</artifactId>
  <version>0.1.1</version>
  <scope>test</scope>
</dependency>
```

For a Java project without Spring, see [which module to use](https://github.com/mekkiamiri/mcp-tool-choice-test#install-with-maven).

## What I take away

- An MCP tool description behaves like code: it changes the behaviour of the system. That is my conclusion, not a sentence from the spec. **[opinion]**
- TDD is not to blame. Our testing tools, built for code, are what must adapt.
- A crafter's suite for an MCP server: unit, acceptance, mutation, plus three tests for what the model reads: contract and replay in every PR, without an LLM, and record before each deployment, with the real one. An e2e test with a real model completes them on a schedule.

The code, the measurements and the protocols are in [the demo repository](https://github.com/mekkiamiri/mcp-tdd-spring-ai).
