const NIVEAUX = { "mesuré": "mesure", "sourcé": "source", "avis": "avis" };

export const preuves = {
  name: "preuves",
  before(_root, ctx) {
    ctx.data.tableaux = 0;
  },
  element: [
    {
      filter: ["strong"],
      visit(node, ctx) {
        const trouve = ctx.textContent(node).trim().match(/^\[(mesuré|sourcé|avis)\]$/);
        if (!trouve) return;
        ctx.replaceNode(node, {
          type: "element",
          tagName: "span",
          properties: { className: ["preuve", `preuve-${NIVEAUX[trouve[1]]}`] },
          children: [{ type: "text", value: trouve[1] }],
        });
      },
    },
    {
      filter: ["table"],
      visit(node, ctx) {
        ctx.data.tableaux += 1;
        ctx.wrapNode(node, {
          type: "element",
          tagName: "div",
          properties: {
            className: ["tableau"],
            tabIndex: 0,
            role: "region",
            ariaLabel: `Tableau ${ctx.data.tableaux}, défilable horizontalement`,
          },
          children: [],
        });
      },
    },
  ],
};
