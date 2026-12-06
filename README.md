# UGN Radio

**UGN Radio — Beyond the Frequency**

Production-oriented React/TypeScript internet radio platform for Universal Gaming Network.

## Features

- Radio Browser API discovery with mirror failover and request cancellation
- Direct MP3/AAC/Ogg/Opus and HLS playback through a shared HTML5 audio engine
- Interactive Three.js Cosmic X1 receiver with accessible controls and WebGL fallback
- Six-model Radio Garage: Cosmic X1, Heritage R1, Studio Pro, BassStorm, Drive X and Orbit
- Radio Room, World Explorer, Station Directory, Audio Lab, Visualizer, My Library and UGN Live sections
- Persistent favorites and settings through localStorage
- Responsive desktop/mobile layouts and installable PWA application shell
- GitHub Pages base path support for `/UGN-Radio/`

## Development

```sh
npm install
npm run dev
```

## Verification

```sh
npm test -- --run
npm run lint
npm run build
npx playwright test
```

The application is configured to deploy to GitHub Pages from the `main` branch using `.github/workflows/ci-pages.yml`.

## Stream notice

Live streams remain hosted and controlled by their respective broadcasters. Playback availability depends on HTTPS, CORS, codec support, regional restrictions and the broadcaster's policies. UGN Radio does not proxy or redistribute streams.

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
