import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // JSX compilado no build (antes era traduzido no navegador pelo Babel).
  // Runtime automático: os componentes não precisam de `import React` para usar JSX.
  esbuild: { jsx: 'automatic' },
  plugins: [
    VitePWA({
      strategies: 'injectManifest',
      srcDir: '.',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      injectRegister: 'script',
      injectManifest: { globPatterns: ['**/*.{js,css,html,png,webp}'] }, // imagem trocada também é uma versão nova
      manifest: {
        lang: 'pt-BR',
        name: 'Hoje Dá',
        short_name: 'Hoje Dá',
        description: 'Seu dinheiro, seu dia, tudo sob controle.',
        theme_color: '#C3C6F6',
        background_color: '#C3C6F6',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Registrar gasto',
            short_name: 'Gastei!',
            description: 'Anotar um gasto rapidamente',
            url: '/?action=gasto',
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Registrar entrada',
            short_name: 'Recebi',
            description: 'Anotar uma entrada de dinheiro',
            url: '/?action=entrada',
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
    }),
  ],
})
