# Frankencoin DApp

Frontend for the Frankencoin protocol — a decentralized, collateral-backed stablecoin (ZCHF) on Ethereum.

## Tech Stack

-   **Framework**: Next.js 14 with TypeScript (Pages Router — not App Router)
-   **Styling**: TailwindCSS + Flowbite components
-   **State / data**: TanStack Query, one `QueryClient` (`data/queryClient.ts`) shared with wagmi. No Redux
-   **Web3**: wagmi v2 + viem for wallet connections and contract interactions
-   **Data**: `fetch` against the Frankencoin API (REST) and the Ponder indexer (GraphQL), all through `data/`

## Project Structure

-   `pages/` - Route pages: index, equity, savings, swap, transfer, report, components, monitoring
-   `components/` - React components organized by feature; shared/general components live at the root level
-   `hooks/` - Custom React hooks for data fetching and Web3 interactions
-   `data/` - The data layer: typed queries and hooks (`@data`). The only place that talks to the API and the indexer
-   `utils/` - Utility functions: `format.ts`, `math.ts`, `helpers.ts`, `constant.ts`, `collateralCategories.ts`
-   `public/coin/` - Token logo assets
-   `app.config.ts` - Environment configuration

## Key Packages

-   `@frankencoin/zchf` - Smart contract ABIs and addresses
-   `@frankencoin/api` - API client for the Frankencoin backend
-   `@reown/appkit` - Wallet connection modal (formerly WalletConnect)

## Shared Components

General-purpose components at `components/` root level — always prefer these over building new ones:

-   **Layout**: `AppCard`, `AppBox`, `AppForm`, `AppTitle`, `AppHeroSteps`
-   **Buttons**: `AppButton`, `AppButtonSecondary`, `AppToggle`, `AppLink`, `NavButton`
-   **Display**: `DisplayAmount`, `DisplayLabel`, `DisplayOutputAlignedRight`
-   **Identity**: `TokenLogo`, `ChainLogo`, `AddressLabel`, `AppIcon`
-   **Feedback**: `LoadingScreen`, `LoadingSpin`, `TxToast`

Always reuse these components throughout the app. Extend an existing component if it almost fits; only create a new component if nothing suitable exists — and make it generic and reusable.

## Development Commands

```bash
yarn dev          # Start development server
yarn build        # Production build
yarn lint         # Run ESLint
yarn lint:fix     # Format with Prettier
```

## Environment Setup

Copy `.env.example` to `.env.local` and configure:

-   `NEXT_PUBLIC_CHAIN_NAME` - `testnet`
-   `NEXT_PUBLIC_WAGMI_ID` - WalletConnect project ID
-   `NEXT_PUBLIC_RPC_URL_MAINNET` - Ethereum RPC URL

## Code Conventions

-   Use TypeScript strict mode
-   Format with Prettier (configured in `.prettierrc.json`)
-   Components use functional style with hooks
-   Web3 interactions go through custom hooks in `hooks/`
-   Reuse shared components; extend before creating; create generic before specific

## Deployment

-   `main` branch → app.frankencoin.com
-   `...` branch → app.test.frankencoin.com

## Data layer (`data/`, import from `@data`)

-   One cache: the `QueryClient`. Never fetch in components or keep server data in local state or a second store.
-   One module per domain (`positions`, `challenges`, `prices`, `ecosystem`, `savings`, `analytics`, `ponder`, ...), each exporting `queryOptions` (for prefetch/invalidate) and hooks that return stable empty defaults while loading.
-   `meta: { live: true }` marks chain-dependent datasets. `LiveSync` refetches them every 10 mainnet blocks. After a transaction call `queryClient.invalidateQueries({ queryKey: ["api", ...] })`.
-   `DataGate` loads the core datasets at start and shows the loading screen (15 s cap).
-   Clock-dependent values (auction price/phase, expiry) are computed at render (`auctionState`), not taken from the API.
-   API types come from `@frankencoin/api` (v0.5, from `api` branch `refactor/v2-architecture`; locally via `yarn link`).
