import tseslint from 'typescript-eslint';

export default tseslint.config(
  {ignores:['.next/**','.postgres/**','.npm-cache/**','next-env.d.ts']},
  ...tseslint.configs.recommended,
  {files:['scripts/dev.cjs'],rules:{'@typescript-eslint/no-require-imports':'off'}}
);
