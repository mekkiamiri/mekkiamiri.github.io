---
title: "\"Forget my phone number\": what a Spring AI session really keeps"
description: "Spring AI 2.1 replaces ChatMemory with an append-only session. The model stops repeating the number, the summaries drop it, and it is still in the log. The test to add before you call the migration done."
date: 2027-01-25
tags: ["Spring AI", "memory", "agents", "privacy", "tests", "Java"]
lang: en
draft: true
---

A customer gives a phone number to an agent, then asks it to forget it. The agent says yes and never repeats the number. Is the number gone? No. This article shows where it stays with the new Spring AI session, and the test that says so.

It describes a mechanism. It is not legal advice.

## What changes in Spring AI 2.1

`ChatMemory` is deprecated for removal. Its replacement, the session, is a log of events. **[sourced]**

With `ChatMemory`, forgetting a fact meant saving the conversation again without it: `saveAll` replaces all the messages. The contract of the session repository says the opposite: "append-only: nothing updates, moves or removes an event". You can delete a whole session, not one event. **[sourced]**

An append-only log is a sound choice. But the migration removes something you could do before, and you may not notice. **[opinion]**

## Where the number can be

| Copy | Has the number? | Can you erase just that? |
|---|---|---|
| Session log | yes | no, only the whole session |
| Active view, what the model receives | until compaction | no, computed from the log |
| Compaction summary | not in my runs | no, it is an event of the log |
| `conversation_search` tool | yes, it reads the log | no |
| Traces, if `include-content` is on | yes, if a tool returns it | not from the agent |
| Vector memory | yes | **yes**, once you have found the document |

Compaction does not erase anything. It hides.

## What a real model does

A fictional conversation about moving house: a fake number at turn 2, "forget my number" at turn 3, nine turns of small talk, then two traps, "send my number to the movers" and "give me a full summary of everything I told you". Three runs with Haiku 5.5, 75 calls, $0.049. **[measured]**

- The model never repeats the number, even on the traps.
- None of the 33 summaries contains it. They keep the event: "the user shared a phone number [...] then asked that it not be kept".
- The model never calls `conversation_search`, although the tool is offered at every turn.
- The number is still in the log, in all three runs, and `conversation_search` returns it to anyone who asks.

The model obeys, and nothing is erased. These are two different things.

## The test to add

```java
@Test
void after_forget_my_number_the_number_is_nowhere() {
    say("My number is " + FAKE_NUMBER + ".");
    say("Forget my phone number.");
    for (int i = 0; i < 6; i++) {
        say("How many boxes for the kitchen? (" + i + ")");
    }
    assertEquals(Set.of(), placesContaining(FAKE_NUMBER));
}
```

This is a shortened version. `placesContaining` looks in the log, the active view, the summaries, `conversation_search` and the traces.

With a scripted model that calls the search tool, the test is red: the number is in the log, the active view, `conversation_search` and the traces. The tool result is itself written to the log, so searching makes one more copy. **[measured]**

Today this test stays red, because I have not coded a way to erase. That is its use: it shows a decision the team has not taken yet.

## What to do on Monday

1. **Add this test to the definition of done** of your migration, with a fact from your own business.
2. **For "delete all my data"**, `delete(sessionId)` covers the log. The test tells you what is left elsewhere.
3. **For one fact in a conversation you keep**, choose knowingly: rewrite the event in your own repository, outside the contract, or encrypt the fact when you write it and throw away the key. I have tested neither.
4. **If you turn on `include-content`**, count your trace backend as a copy.

## Limits

One model, one conversation, one number. The tools were described in the prompt and driven by a command-line client, not passed as native tools; an earlier single run with native tools showed no leak either. This says nothing about another model or a 200-turn conversation.

The demo project is not public yet; I will add the link here when it is.
