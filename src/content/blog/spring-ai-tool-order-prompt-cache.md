---
title: "Spring AI: your @Tool methods can change order at startup, so sort them"
description: "On one machine, thirty JVM starts of the same jar gave two tool orders, and the prompt cache was written again instead of read. On another, ninety starts gave one. Why a sort by name is still the right fix, and the test that keeps it."
date: 2027-01-11
tags: ["Spring AI", "Java", "cache", "agents", "tests"]
lang: en
draft: true
---

The order in which the model receives your `@Tool` methods is not the order of your source file. It is the order the JVM returns at startup, and it can change from one start to the next.

It matters because a prompt cache only reads a prefix that is identical byte for byte, and the tools come first in that prefix. Two orders mean two cache entries, each one written at full price.

## Why the order moves

`MethodToolCallbackProvider` builds the list with `ReflectionUtils.getDeclaredMethods` and does not sort it. The Javadoc of `Class#getDeclaredMethods` says that the array is not in any particular order. **[sourced]**

On my bench, with Spring AI 2.1.0, 10 tools and GraalVM CE 25.0.5, I started the same jar 30 times: 2 orders, 24 starts with one and 6 with the other. Neither is the order of the source file. The native binary gave a single order over 30 starts, but a third one. **[measured]**

Then I tried to prove myself wrong on another machine: Temurin 25.0.5.1 on a Mac, another class with 10 tools, 90 separate starts, 30 of them without the shared class archive. One order, every time, and it was the order of the source file. **[measured]** I changed the JVM, the machine and the class at once, so I cannot say which one matters.

That is the trap: your laptop can show a stable order for months, and the Javadoc still promises you nothing.

## What the cache sees

A local proxy between Spring AI and the model records the order of the tools, a fingerprint of the `tools` block and the usage. The prefix weighs 5,859 tokens **[measured]**:

| Start | First tool | Fingerprint | Read | Written |
|---|---|---|---|---|
| JVM 1 | `calendrierMatchs` | `eaeabc51b8ab` | 0 | 5,859 |
| JVM 2 | `historiqueConfrontations` | `05ffbb3da191` | 5,859 | 0 |
| Reversed by hand | `boutique` | `f1ab3e71ea20` | 0 | 5,859 |
| Native | `historiqueConfrontations` | `f80131c91117` | 0 | 5,859 |

The second line reads the cache because that order had already been sent. A new order reads nothing and writes everything.

Let's be honest about the amount: about $0.0007 per write with Haiku 5.5. For one instance, that is almost nothing. It grows with the size of the catalogue, the number of restarts and the price of the model. **[opinion]** The first benefit is a cache rate you can read after each deployment.

## Reproduce it in a test

Inside one JVM the order is stable, so the test must start new ones:

```java
@Test
void several_jvm_starts_give_the_same_sorted_order() throws Exception {
    List<List<String>> orders = new ArrayList<>();
    for (int i = 0; i < STARTS; i++) {
        orders.add(orderInANewJvm());
    }
    assertEquals(1, orders.stream().distinct().count());
    assertEquals(sortedByName(orders.get(0)), orders.get(0));
}
```

Before the fix, with 8 starts on the first bench, this test was red: 2 orders, none sorted. **[measured]** On a machine where the order is stable, the second assertion still catches a missing sort, unless the source file happens to be in alphabetical order. It needs no network and no model, so it runs in CI.

## Fix it with a sort

Spring AI requires unique tool names, so a sort by name gives a single order:

```java
public final class SortedTools implements ToolCallbackProvider {

    private final ToolCallbackProvider delegate;

    public SortedTools(ToolCallbackProvider delegate) {
        this.delegate = delegate;
    }

    @Override
    public ToolCallback[] getToolCallbacks() {
        return Arrays.stream(delegate.getToolCallbacks())
                .sorted(Comparator.comparing((ToolCallback t) -> t.getToolDefinition().name()))
                .toArray(ToolCallback[]::new);
    }
}
```

With it, the test is green. On the second machine too, 30 starts out of 30 gave the sorted order. **[measured]**

## What I did not prove

The sort gives one order, so one fingerprint. That new JVMs then read the cache follows from the byte-for-byte rule; I did not manage to measure it end to end. I tried through an MCP server and a command-line client, but that client does not pass the order on as it is, so the result says nothing.

For the cache figures: one model, one workstation, starts one after the other. And one call read nothing although the fingerprints were equal, which I cannot explain: compare fingerprints, not a single "0 read".

## What to do on Monday

1. Log a fingerprint of your tool block at startup and compare it between instances.
2. If you see two, sort by name.
3. Add the multi-JVM test to your CI.
4. If you see only one, look elsewhere: a cold cache, or a date in the system prompt.

The bench is not public yet; I will add the link here when it is.
