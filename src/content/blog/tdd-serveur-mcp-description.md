---
title: "Mes tests verts ne voyaient pas la description de mon outil MCP"
description: "Un serveur MCP Spring AI couvert par des tests unitaires, d'acceptation et de mutation reste vert quand une seule phrase de description change. Le modèle, lui, arrête de rembourser. Mesure, cause, et les tests qui manquaient."
date: 2026-12-21
tags: ["MCP", "TDD", "Spring AI", "Java", "craft", "tests"]
lang: fr
draft: false
---

Je développe un serveur MCP comme n'importe quel backend : en TDD, avec une suite de tests complète. Un jour, je change une seule phrase dans la description d'un outil. Le code Java ne bouge pas. Tous mes tests restent verts. Et l'agent qui utilise mon serveur arrête de rembourser les supporters.

Cet article raconte ce qui s'est passé, ce que j'ai mesuré, et les tests que j'ai ajoutés. Tout le code est public : [la démo](https://github.com/mekkiamiri/mcp-tdd-spring-ai) et [l'outil de test](https://github.com/mekkiamiri/mcp-tool-choice-test).

## Le contexte

Un club de foot expose trois outils à un agent qui répond aux supporters : `search_match`, `refund_ticket` et `exchange_ticket`. Le serveur est écrit avec Spring AI (Spring Boot 4.2, transport MCP de la spec 2026-07-28). La règle du club est dans le code Java : tout billet acheté est remboursable.

```java
@McpTool(name = "refund_ticket", description = """
        Refunds a purchased ticket.
        Use when the fan wants to return their ticket or can no longer come to the match.
        """)
String refund(@McpToolParam(description = "Ticket number") String ticket_number) {
    return office.refund(ticket_number);
}
```

Un outil MCP a deux moitiés. La méthode, que le serveur exécute. Et la description, que le modèle lit pour décider quel outil appeler. La spec MCP le dit : les outils sont « model-controlled ». **[sourcé]**

## Une suite de tests de crafter, toute verte

Un serveur MCP est un backend, donc je lui donne ce que je donne à tout backend :

| Famille | Outil | Ce qu'elle vérifie |
|---|---|---|
| Unitaires | JUnit 5, AssertJ | la règle du club (rembourser, échanger, billet inconnu) |
| Protocole et sécurité | `@SpringBootTest`, client du SDK MCP Java, Spring Security | l'appel `tools/call`, les erreurs, les jetons OAuth2 |
| Acceptation | Cucumber sur la plateforme JUnit | trois scénarios Gherkin joués par le protocole MCP, sans modèle |
| Mutation | PIT | que les tests rougissent quand on casse le code : 37 mutants tués sur 42, soit 88 % **[mesuré]** |

Tout est vert. Et ce ne sont pas des tests faibles : la mutation le prouve.

## Je change une phrase

Je remplace la deuxième ligne de la description par : « Reserved for matches cancelled by the club. » Le code Java ne change pas d'un caractère.

Pour qui connaît MCP, la suite est attendue : le modèle suit la description, pas le code. Il va refuser de rembourser un supporter malade.

Mes tests, eux, restent **tous verts** : unitaires, protocole, sécurité, acceptation. **[mesuré]** Ils testent le code. Aucun ne lit ce que lit le modèle.

## Le test qui manquait : un agent et un vrai modèle dans la pipeline

J'ajoute un module `e2e` : les mêmes scénarios Gherkin, joués cette fois par un agent de test (Spring AI `ChatClient`, avec les outils du serveur exposés par le client MCP Java) qui reçoit la phrase du supporter en langage naturel.

- Description d'origine : le supporter est remboursé 5 fois sur 5. **[mesuré]**
- Description changée : **0 remboursement sur 5**. Le modèle répond « Refunds are only available when the club cancels a match ». **[mesuré]**

Sur un banc plus large (11 demandes, 5 essais chacune, Haiku et Sonnet), les remboursements passent de 91 % à 0 % avec Haiku, et de 100 % à 0 % avec Sonnet. **[mesuré]**

L'e2e appelle un vrai modèle : il coûte un peu, il n'est pas déterministe, et il exécute vraiment les outils. Il tourne donc la nuit et à chaque changement du catalogue d'outils. En PR, il rejoue une cassette, sans clé.

## Industrialiser : figer le contrat, tester le choix

Un e2e dit que ça casse. Il ne dit pas pourquoi, et il coûte. Deux tests plus ciblés le complètent.

**Figer le contrat MCP.** L'idée existe ailleurs (mcp-tool-lock en Python, mcp-lock en TypeScript ; Pact, lui, ignore les descriptions). En Java, j'ai écrit `McpContractTester` : le test compare la liste des outils du serveur au fichier approuvé et montre le diff, phrase par phrase, dès la PR.

**Tester le choix d'outil.** [mcp-tool-choice-test](https://github.com/mekkiamiri/mcp-tool-choice-test) s'écrit comme un test Spring :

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

- En `record`, sur le poste et volontairement, il appelle le vrai modèle cinq fois, sans jamais exécuter l'outil, et écrit le fichier approuvé.
- En `replay`, par défaut et en CI, il n'appelle aucun modèle : il compare au fichier approuvé et échoue en nommant l'outil changé, par exemple `tool 'refund_ticket': description or input schema changed`.

Le contrat dit **ce qui** a changé. Le test de choix dit **si le modèle choisit autrement**.

## Ce que j'en retiens

- La description d'un outil MCP se comporte comme du code : elle change le comportement du système. C'est ma conclusion, pas une phrase de la spec. **[avis]**
- Le TDD n'est pas en cause. Ce sont nos outils de test, pensés pour du code, qui doivent s'adapter.
- Une suite de crafter pour un serveur MCP : unitaires, acceptation, mutation, plus un contrat figé, un test de choix d'outil en replay en PR, et un e2e avec un vrai modèle la nuit.

J'en ferai le sujet d'un talk : « Crafters, le TDD à l'heure de MCP ». Le code, les mesures et les protocoles sont dans [le dépôt de démo](https://github.com/mekkiamiri/mcp-tdd-spring-ai).
