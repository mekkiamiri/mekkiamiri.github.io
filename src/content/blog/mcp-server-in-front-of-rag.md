---
title: "An MCP server in front of your RAG: when it helps, and the permission trap"
description: "MCP does not make a search better, it makes it reusable. The same Spring AI @Tool called directly and through an MCP server, and the test that turns red when the server queries the index with a service account."
date: 2027-01-25
tags: ["RAG", "MCP", "Spring AI", "Java", "security", "tests"]
lang: en
draft: true
---

"We have a RAG. Should we put an MCP server in front of it?" If a single application uses the index, probably not. This article gives the case where it helps, the code for both, and the trap that comes with it.

## Two words that do not compete

RAG says what to do: search, then answer. MCP says how to connect a tool to an agent. So "RAG or MCP" is not a choice. The choice is how your agent reaches the index.

| Your case | Connection | Why |
|---|---|---|
| One application, one agent | direct call, a `@Tool` | no extra server to run and secure |
| Several agents: coding assistant, chatbot, business agent | MCP server | one integration, permissions checked in one place |
| No agent: one question, one answer | classic RAG, no MCP | the code always searches once, the model decides nothing |

**[opinion]** MCP does not make the search better. It makes it reusable.

## One tool, two ways in

With Spring AI, you do not have to write the tool twice. Here it is, with names translated from the French demo:

```java
@Tool(name = "search_docs", description = "Searches the internal docs the user is allowed to read.")
public List<Extract> search(String question, ToolContext context) {
    User user = identity.of(context)
            .orElseThrow(() -> new SecurityException("missing or unknown identity"));
    return index.search(question, RESULTS, user).stream()
            .map(c -> new Extract(c.pageId(), c.title(), c.text())).toList();
}
```

The only thing that changes is where the user comes from. In a direct call, the application puts the user in the `ToolContext`. Behind MCP, a stateless server takes the token of the request and puts it in the transport context:

```java
@Bean
McpServerCustomizer<WebMvcStatelessServerTransport.Builder> tokenInContext() {
    return transport -> transport.contextExtractor(request -> {
        String header = request.headers().firstHeader("Authorization");
        return header != null && header.startsWith("Bearer ")
                ? McpTransportContext.create(Map.of("token", header.substring(7)))
                : McpTransportContext.EMPTY;
    });
}
```

A test asks the same question both ways: Alice gets the same answer twice, and so does Bob. **[measured]**

## The trap: MCP applies no permission

Alice is in HR, Bob is a developer. The index knows that the "Reorganisation plan" page belongs to the `rh` (HR) group.

The easy version of the server queries the index with a service account, because the index is internal and the demo works. The rule in the test is one line: Bob never receives the plan.

```
$ ./scripts/demo-mcp.sh service
Expecting actual:
  "[{"pageId":"11","titre":"Plan de réorganisation", ...}, {"pageId":"1","titre":"Socle Java", ...}]"
not to contain:
  "Plan de réorganisation"
ROUGE

$ ./scripts/demo-mcp.sh utilisateur
VERT
```

**[measured]** Red (`ROUGE`) with the service account, green (`VERT`) when the server finds the user from the token. With no token, or an unknown one, the tool refuses.

Nothing in the protocol warned me. The index had the right permissions, the server answered correctly, and the leak was in the identity between the two.

## What to do on Monday

1. Count the agents that use your index. With one, keep the direct call.
2. If you add a server, look for the line where it chooses the identity. A constant there is a leak waiting for a restricted page.
3. Add the test: one restricted page, one user outside the group, one call through MCP.

## Limits

The tokens are a table in memory, not a real OAuth server. The index has two passages and a constant vector: this tests permissions, not search quality. No model calls the tool, and I did not measure the time added by the network.

The demo is not public yet; I will add the link here when it is.
