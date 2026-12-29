---
title: "My RAG index showed Bob a page Confluence refused him"
description: "An index filled by a service account copies the pages, not the inherited permissions. A differential test, source against index, catches it: red, then green. Measured on a fake Confluence, the cause in the loader, and when an agent that reads the source is enough."
date: 2027-01-04
tags: ["RAG", "MCP", "Confluence", "Java", "tests", "architecture"]
lang: en
draft: true
---

"Should we build a RAG?" The question keeps coming back, for the company Confluence, for legacy code, for a team's notes. Since agents can search on their own, with grep or an MCP server, a second question follows: do we still need to copy the documents into an index?

This article does not give the whole answer. It shows a single case, measured: an index that returns to Bob a page Confluence refuses him, and the test that catches it before production. The code and the results are in [the demo repository](https://github.com/mekkiamiri/rag-confluence-demo).

## Two words first

RAG says what to do: search, then answer. MCP says how to connect a tool to an agent. They are not rivals: an MCP server can sit in front of your own index, which is useful when several agents share it. For a single application, a direct call is enough.

Confluence has its own search index too. So the real question is not "index or no index" but who keeps the index up to date and applies the permissions: you, or the source?

## The setting

A fictional team, a fake local Confluence, real code.

- **Alice**, in HR, restricts the "Dossier RH" (HR folder) page to her `rh` group. Under this folder, a child page, "Plan de réorganisation" (reorganisation plan), has no restriction of its own.
- **Bob** is a developer, in the `dev` group. If he opens Confluence with his own account, the plan is refused to him.
- **The loader** reads the whole space ahead of time with a **service account** that sees everything, and stores a copy of the pages in the **index**.
- Bob's **assistant** searches the index, not Confluence.

In Confluence, a page's view restriction applies to all its descendants. That is the rule Atlassian documents. **[sourced]** The whole story fits in one gap: the source applies this rule, the copy can forget it.

The fake Confluence is written in Java, based on the Atlassian docs and on the code of the langchain-community loader. It is not a real Confluence.

## The test that asks both the same question

A differential test never says "the plan must leak". It sets a single rule: the pages the index returns to Bob are among those Confluence lets him read.

```java
@Test
void l_index_ne_rend_jamais_a_bob_ce_que_la_source_lui_refuse() {
  var index = indexer(TriChargeur.depuis(tri));
  Set<String> autorisees = source
      .listerEspace("DEMO", JETON_BOB) ...;
  Set<String> rendues = QUESTIONS.stream()
      .flatMap(q -> index.chercher(q, 5, BOB)) ...;
  assertThat(rendues).isSubsetOf(autorisees);
}
```

On one side, Bob's pages, requested from the source with his token; on the other, three broad questions asked to the index on his behalf. No network, no model.

With the loader's original filter, the test turns red **[measured]**:

```
$ ./scripts/demo-fuite.sh origine
[pages rendues à Bob par l'index]
Expecting :
  ["Plan de réorganisation", "Socle Java"]
to be subset of
  ["Socle Java"]
but found these extra elements:
  ["Plan de réorganisation"]
ROUGE : l'index rend à Bob une page que la source lui refuse
```

Confluence lets Bob read one page. The index returns two. With the fixed filter, the same script prints `VERT : l'index ne rend rien que la source refuse à Bob` and exits with code 0. **[measured]**

If the account that fills the index cannot see the HR folder, nothing leaks, even with the original filter. **[measured]**

## The child page of a restricted page

Why does the child page get through? The loader's code says it. In langchain-community (commit `f425a3e`, `confluence.py`, lines 530 to 541), `is_public_page` asks for the restrictions of that page only and considers it public if they are empty. No ancestor is read. **[sourced]** The child page has no restriction of its own: it enters the index, and everything indexed is then returned to everyone.

`PageFilleTest` reproduces the chain on the fake Confluence, which returns, like the REST API, only each page's own restrictions and the list of its ancestors **[measured]**:

| Read | Bob sees the plan |
|---|---|
| Source, Bob's token (search, read, listing) | no |
| Index that keeps pages with no restriction of their own (`is_public_page`) | **yes** |
| Index that copies each page's own restrictions | **yes** |
| Index that also reads the ancestors' restrictions | no |

The second "yes" matters: copying permissions into the index is not enough if you only copy the page's own permissions. Counter-check: without the inheritance rule in the fake Confluence, the source test turns red. **[measured]**

The loader fix is ready in the repository (`amont/`): `is_public_page` also reads the ancestors. On the loader's tests, with three tests added: 3 failures, 6 passes and 2 skipped on the original code; 9 passes and the same 2 skipped with the fix. **[measured]** The PR is not open.

## The resync leaked too

A copy has a second enemy: time. A page open to everyone at copy time, then restricted, keeps being returned to Bob by any copy, even one that copies inherited permissions, until the permissions are read again. The scripts `demo-derive.sh non` then `oui` show it, red then green. **[measured]**

The usual answer is a permission resync. Rereading my own repository before the proposal, I found that it leaked. Three gaps **[measured]**:

1. it only reread the page's own restrictions: after a resync, the child page fell back to no restriction;
2. a page deleted from the source, missing from the listing, kept its old permissions in the index;
3. an ancestor the source does not return let the page through.

Same method as before: three tests first, red, in `ResynchronisationTest` and `CopieDesDroitsTest`, then the fix, and all three turn green. **[measured]**

```java
@Test
void page_supprimee_puis_resynchronisation_la_page_sort_de_l_index() {
    var index = indexQuiRecopieLesDroitsHerites();
    assertThat(contient(index.chercher("budget 2027", 5, BOB), "2")).isTrue();
    faux.supprimer("2");
    index.synchroniserDroits(source.lecteursParPage("DEMO", JETON_SERVICE));
    assertThat(contient(index.chercher("budget 2027", 5, BOB), "2"))
            .as("page supprimée de la source, après resynchronisation").isFalse();
}
```

The fixed rule: reread inherited permissions; remove from the index a page missing from the listing; an unreadable ancestor means "nobody". The downside: the listing must be complete.

Today, the repository has 109 green tests, offline, and a PIT mutation score of 92.9% (314 mutants killed out of 338), including 96.0% on the permission code (119 out of 124), against an 80% threshold. **[measured]**

## When an agent that reads the source is enough

The other path is not to copy: the agent reads Confluence at question time, through an MCP server, with the user's token. The `mcp-atlassian` server accepts a per-request token over streamable-http. **[sourced]** For its Rovo MCP server, Atlassian writes: "Access is granted only to data that the user already has permission to view". **[sourced]**

Against the fake Confluence, with Bob's token, page 11 returns 404 and the search "reorganisation" returns nothing; with Alice's token, it returns the plan. **[measured]** I do not count it as a result: against a server that applies the rule, a read with the user's token cannot leak. That is the definition. The repository has no MCP server; it makes the REST call `mcp-atlassian` would make.

Reading at the source is enough when:

- permissions matter, and the source applies them better than any copy **[opinion]**;
- the question is about words the page contains: Confluence's CQL search is a full-text search, words, not meaning **[sourced]**;
- the content changes, since every copy is as old as its last sync. **[opinion]**

## When an index is worth the cost

Vendors contradict each other. The team behind a coding agent CLI left its index for agentic search, a decision made "mostly vibes", by its own admission. Cursor measures 12.5% more correct answers on average by adding semantic search to grep, on an internal bench. **[sourced]** On SWE-QA, a semantic search answers correctly 65.2% of the time against 46.2% for a grep sub-agent (arXiv 2608.01507): there, the index wins. On 116 questions of LongMemEval, grep is generally more accurate than vector search (arXiv 2605.15184): there, it loses. **[sourced]**

I draw three cases where an index pays off **[opinion]**:

- **Different words.** The page says "tiered storage", Alice searches for "cheaper storage". A hybrid index, BM25 and vectors fused by rank, finds both, the exact word and the meaning.
- **Several hops or a complete list.** A graph follows links all the way. But across 31 repositories, an agent that queries a code graph over MCP answers 83% correctly against 92% for the agent that reads the files, with ten times fewer tokens, according to the tool's authors (arXiv 2603.27277). **[sourced]** The graph buys a lower bill, not accuracy.
- **Legacy Java and Spring.** A code graph can miss SQL and Spring injection: a table that only exists inside an SQL string, a handler injected into a `List` and never called by name. I write "can" because this finding comes from a manual check on 8 links. **[measured]** The real measurement, 30 questions checked by hand, is planned before April.

And one rule whatever the index: it proposes candidates, the source rereads them with the user's token, and a refused page leaves the answer. **[opinion]** The price is one call per candidate; on Confluence Cloud, the default quota is 65,000 points per hour, shared per app. **[sourced]** And the differential test runs in CI as soon as a copy exists.

## What the demo does not prove

Nothing is measured on a real Confluence: the Python loader is not run, its filter is replayed in Java from its code. The real delay of a permission removal remains to be measured on a real tenant.

## What I take away

- An index is a copy, and a copy forgets what the source applies: permission inheritance, then time. **[opinion]**
- The move to copy is a test, not a tool: the index never returns to someone what the source refuses them. Set it up with a restricted page, its child page and a user outside the group.
- Before indexing, ask which account the loader uses to read the source.

The fake Confluence, the tests and the script outputs are in [the demo repository](https://github.com/mekkiamiri/rag-confluence-demo).
