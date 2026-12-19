# Blog de Mekki Amiri

- Astro statique, sans JavaScript côté client par défaut. Articles dans `src/content/blog/` (Markdown ou MDX), frontmatter : `title`, `description`, `date`, `tags`, `lang` (`fr` par défaut, `en` possible), `draft`.
- Vérifier avant chaque commit : `npm run build` et `npm run verif:registre`. Après un `npm install`, lancer `npm run lock:public`.
- Code sans commentaire.
- Lire `LEARNINGS.md` en début de session et y noter chaque correction demandée ; noter dans `IMPOSSIBLE.md` les tâches non terminées.
- Déploiement : `.github/workflows/deploy.yml` (GitHub Pages, branche `master`).
