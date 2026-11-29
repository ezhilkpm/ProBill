# Amazon-Model

Monorepo prototype for an Amazon-style **Web Portal**, **Mobile App**, and **Backend API** sharing types and an API client.

## Structure

- `packages/shared` (`@amazon-model/shared`): Shared TypeScript domain models and `AmazonApiClient`.
- `apps/api` (`@amazon-model/api`): Express + TypeScript + built-in `node:sqlite` REST API (Auth, Catalog, Cart, Idempotent Checkout, Orders, Reviews).
- `apps/web` (`@amazon-model/web`): Next.js (App Router) web storefront.
- `apps/mobile` (`@amazon-model/mobile`): Expo / React Native mobile app.

## Quick Start

```bash
# 1. Install workspace dependencies
npm install

# 2. Build shared package
npm run build:shared

# 3. Start the API server (http://localhost:4000)
npm run dev:api

# 4. Start the Web Portal (http://localhost:3000)
npm run dev:web

# 5. Start the Mobile App (Expo)
npm run dev:mobile
```

## Demo Account

- **Email**: `demo@amazon-model.dev`
- **Password**: `Demo1234!`

## Tests & Verification

```bash
npm run test:api
npm run typecheck
npm run build:web
```
