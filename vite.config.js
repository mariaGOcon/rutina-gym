import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Rutas relativas: funciona en usuario.github.io/rutina-gym/ y con cualquier otro nombre de repo
export default defineConfig({ base: './', plugins: [vue()] });
