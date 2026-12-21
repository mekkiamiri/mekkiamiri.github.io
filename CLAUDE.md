# Blog de Mekki Amiri

- Astro statique, sans JavaScript côté client par défaut. Articles dans `src/content/blog/` (Markdown ou MDX), frontmatter : `title`, `description`, `date`, `tags`, `lang` (`en` par défaut, `fr` possible), `draft`.
- Les marques `**[measured]**`, `**[sourced]**` et `**[opinion]**` d'un article sont rendues en étiquettes par `src/plugins/preuves.mjs` (plugin hast de Sätteri), qui enveloppe aussi chaque tableau dans un bloc défilable.
- Vérifier avant chaque commit : `npm run build` et `npm run verif:registre`. Après un `npm install`, lancer `npm run lock:public`.
- Site et articles en anglais. Une ancienne adresse d'article se garde par `redirects` dans `astro.config.mjs`.
- Code sans commentaire.
- Lire `LEARNINGS.md` en début de session et y noter chaque correction demandée ; noter dans `IMPOSSIBLE.md` les tâches non terminées.
- Déploiement : `.github/workflows/deploy.yml` (GitHub Pages, branche `master`).
