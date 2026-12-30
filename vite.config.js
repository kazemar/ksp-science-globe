import { defineConfig } from 'vite';

// base relatif : le même build marche sur GitHub Pages (/<repo>/), en Docker et en local.
export default defineConfig({ base: './', build: { target: 'es2022' } });
