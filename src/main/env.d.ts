/// <reference types="electron-vite/node" />

interface ImportMetaEnv {
  /** Adresse du projet Supabase (fichier .env, lue à la compilation). */
  readonly MAIN_VITE_SUPABASE_URL?: string
  /** Clé PUBLIQUE du projet Supabase. Jamais la clé de service. */
  readonly MAIN_VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
