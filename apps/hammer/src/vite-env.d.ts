declare module "*.css";

interface ImportMetaEnv {
  readonly VITE_FORGE_HAMMER_STREAM_IMPORT?: string;
  readonly DEV: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
