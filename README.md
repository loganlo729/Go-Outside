# GoOutside

GoOutside is a web and mobile application designed to help users discover events, connect with local communities, and participate in shared activities. Users can find activities based on their interests and location, organize their own events, and manage their participation through a personal dashboard and calendar.

## Live Application

- **Website:** [GoOutside](https://go-outside-delta.vercel.app/)
- **API documentation:** [Swagger UI](https://go-outside-delta.vercel.app/docs)
- **Repository:** [Go-Outside](https://github.com/loganlo729/Go-Outside)

## Features

- **User accounts:** Account registration, authentication, profile customization, and location preferences.
- **Event discovery:** Browse events, filter by relevant criteria, view event details, and RSVP.
- **Event management:** Create, edit, save drafts, publish, and cancel events. Eligible users can feature events and use AI-assisted event creation.
- **Communities:** Discover, create, and join communities based on shared interests. Private communities support invitation codes or membership requests.
- **Community events:** Organize community-specific events and share existing public events with community members.
- **Dashboard and calendar:** View upcoming hosted and RSVP'd events, active communities, and pending join requests.
- **Subscription plans:** Basic, Pro, and Business plans provide different event allowances and feature permissions.
- **Location services:** State and city selection, address autocomplete, and location-based discovery.

## Technology Stack

| Component | Technology |
| --- | --- |
| Web application | Next.js, React, TypeScript |
| Mobile application | Expo, React Native, Expo Router, TypeScript |
| Backend | Next.js API routes and Supabase |
| Database | PostgreSQL (Supabase) |
| Authentication and storage | Supabase Auth and Storage |
| Address autocomplete | Geoapify |
| AI-assisted creation | OpenAI API |
| API documentation and testing | Swagger / OpenAPI and Postman |
| Package management | pnpm workspaces |
| Web deployment | Vercel |

## Project Structure

The application is organized as a monorepo containing the web application, mobile application, and shared packages.

```text
GoOutside/
├── apps/
│   ├── web/                 # Next.js web application
│   │   └── src/
│   │       ├── app/         # Pages and API routes
│   │       ├── components/  # Reusable web components
│   │       └── lib/         # API and Supabase utilities
│   └── mobile/              # Expo / React Native application
│       ├── app/             # Expo Router screens
│       └── src/             # Components, services, types and utilities
├── packages/                # Shared workspace packages
└── pnpm-lock.yaml
```

Both clients use the same Supabase backend. Next.js API routes provide REST endpoints, while some application features communicate directly with Supabase using authenticated clients and database functions.

## Getting Started

### Prerequisites

- Node.js compatible with the project's Next.js and Expo versions
- pnpm 10.28.0 (the version specified by the project)
- A configured Supabase project
- Android Studio and the Android SDK for local Android development builds
- Geoapify and OpenAI API keys for their respective optional features

### 1. Clone and install dependencies

```bash
git clone https://github.com/loganlo729/Go-Outside.git
cd Go-Outside/GoOutside
pnpm install
```

Run dependency installation from the monorepo root, where `pnpm-lock.yaml` is located.

### 2. Configure environment variables

Create `apps/web/.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
GEOAPIFY_API_KEY=your-geoapify-key
OPENAI_API_KEY=your-openai-key
```

The API helper also supports `NEXT_PUBLIC_SUPABASE_ANON_KEY` as a fallback for the publishable key. `OPENAI_MODEL` can optionally override the AI model used by the event generation endpoint.

Create `apps/mobile/.env`:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
EXPO_PUBLIC_API_URL=https://go-outside-delta.vercel.app
EXPO_PUBLIC_GEOAPIFY_API_KEY=your-geoapify-key
```

Use the same Supabase project for both applications. To test against a local web API from a physical device, use a reachable host address rather than the device's own `localhost`, or configure USB port forwarding.

These are the core settings for the documented features, not an exhaustive environment inventory. Configure any additional authentication providers and services required by your deployment.

Never commit `.env` files, access tokens, or private API keys. Variables prefixed with `NEXT_PUBLIC_` or `EXPO_PUBLIC_` are exposed to clients; server-only credentials must stay on the backend.

### 3. Run the web application

From the monorepo root:

```bash
cd apps/web
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

To check the production build:

```bash
pnpm run build
```

### 4. Run the mobile application

From the monorepo root:

```bash
cd apps/mobile
pnpm exec expo run:android --device
```

This builds and installs the Android development client. For subsequent JavaScript and TypeScript development, start Metro using:

```bash
pnpm exec expo start --dev-client
```

Use `--tunnel` if the device cannot reach Metro over the local network. For USB development, `adb reverse tcp:8081 tcp:8081` can forward the Metro port to the device.

Rebuild the native application after adding or changing native dependencies; restarting Metro alone is not sufficient.

### 5. Configure Supabase

For a new backend, reproduce the database schema, enum types, row-level security (RLS) policies, storage buckets, subscription data, functions, and triggers used by the existing project. Configure authentication redirect URLs for the web deployment and mobile app scheme where applicable.

The schema export is a reference, not a complete executable migration. In particular, event publishing allowances and community creation restrictions rely on database-side enforcement in addition to frontend validation.

## Subscription Permissions

| Community feature | Basic | Pro | Business |
| --- | --- | --- | --- |
| Browse and join eligible communities | Yes | Yes | Yes |
| Create public community drafts and publish public communities | No | Yes | Yes |
| Create private community drafts and publish private communities | No | No | Yes |

Event publishing and featured-event allowances are determined by the user's active package. Saving an event draft does not consume a monthly publication slot; canceled events are excluded from the monthly published-event count under the updated allowance rules.

AI-assisted event creation requires an eligible subscription with `aiAssistedCreation` enabled.

## API Documentation and Testing

The REST API is available under `/api`. Its OpenAPI specification is located at:

```text
apps/web/src/app/api/swagger.json
```

Major API groups include authentication, events, RSVPs, profiles, calendar, communities, categories, locations, states, packages, and conversations. Address autocomplete and AI-assisted event creation have dedicated endpoints.

The updated v1.3 API documentation includes 24 paths and 33 REST operations. Some community and event management functionality uses direct Supabase operations rather than dedicated REST routes.

To test the API in Postman:

1. Import `GoOutside-v1.3.postman_collection.json` and `GoOutside-v1.3.postman_environment.json`.
2. Set `baseUrl` to the local or deployed web application.
3. Configure `accessToken` with a valid Supabase session token, `userID`, and any required test record IDs.
4. For direct Supabase requests, set `supabaseUrl` and `supabasePublicKey`.
5. Keep `allowMutations` disabled unless intentionally testing writes against disposable data.

The collection includes example requests, response checks, and negative tests. Refer to `GoOutside-API-notes.md` for known differences between legacy REST handlers and the database schema. Documentation and collection validation do not constitute successful live endpoint tests.

## Accessibility

The web application was evaluated against WCAG 2.2 Level A and AA using the WebAIM checklist, screenshot inspection, and manual testing. The assessment covered the home dashboard, community browsing and management, account settings, and event creation.

| Assessment result | Count |
| --- | ---: |
| Manually verified passes | 21 |
| Screenshot-observed passes | 5 |
| Likely failure | 1 |
| Potential issues | 4 |
| Requires further testing | 17 |
| Potentially not applicable | 7 |
| **Total assessed criteria** | **55** |

The assessment identified text contrast, non-text contrast, color-dependent indicators, link context, and search field labeling as areas requiring improvement or further verification.

The completed assessment is available in `GoOutside_WCAG_2.2_Updated_Checklist.pdf`.

This is a partial accessibility assessment, not a claim of full WCAG 2.2 AA conformance. Additional keyboard, assistive technology, and interactive testing is required.
