# MémoireOS (nom de travail)

Application de bureau (Electron) pour rédiger un mémoire de A à Z : éditeur en pages A4 réelles, numérotation et pagination automatiques, sources et références, schémas, versions, hors ligne d'abord.

## Démarrer

```
npm install
npm run dev
```

## Organisation

- `src/core` : cœur du produit, TypeScript pur, **sans import d'Electron ni de Node**
- `src/shared` : types partagés entre les processus
- `src/main` : processus principal (fichiers, base locale, navigateur intégré, export PDF, synchronisation)
- `src/preload` : pont sécurisé entre l'interface et le processus principal
- `src/renderer/src` : interface React
- `supabase/` : migrations et fonctions serveur
- `docs/` : décisions, scénarios de contrôle manuels

Alias disponibles : `@core`, `@shared`, `@renderer`.

## Ajouter les dépendances au fil des étapes

- Étape 1 (pagination) : `@tiptap/react @tiptap/pm @tiptap/starter-kit`
- Étape 2 (socle) : `better-sqlite3` (module natif, recompilé pour Electron) et `@supabase/supabase-js`
- Plus tard : `docx` (export Word), Tailwind CSS (interface)

Ne jamais mettre la clé de service Supabase dans l'application ni dans le dépôt.
