# CrickAuction — starter backend

A multiplayer cricket auction for a private group. This starter establishes the backend foundation and core auction rules.

## Locked defaults
- Initial purse: ₹5,000 per team
- Default player base price: ₹50 (editable per player)
- Minimum bid increment: ₹20
- Captains are separate from auction squads
- Dynamic number of teams
- Google and email/password sign-in through Firebase Authentication
- Spectators can view using a room link (read-only)
- Unsold players return in admin-started rounds
- Teams must reserve enough money for every remaining squad slot

## Stack
- Node.js + Express
- MongoDB + Mongoose
- Socket.IO for live updates
- Firebase Authentication (client sign-in; server verifies Firebase ID tokens)

## Important squad-size rule
For `N` selected players and `T` teams, each team receives `floor(N / T)` auction slots. The remainder is automatically designated as shared player(s), outside team ownership. With exactly two teams and one remainder, this is the two-sider. For more teams or a larger remainder, the remainder becomes a shared-player pool. Captains do not count toward squad size.

This is an explicit, predictable interpretation of the automatic two-sider rule. If you want the extra player chosen randomly rather than by selection order, change the planner before the UI is built.

## Setup
1. Install Node.js 20+ and MongoDB (local or hosted).
2. Copy `.env.example` to `.env` and fill in values.
3. Create a Firebase project. Enable Google and Email/Password providers.
4. Create a Firebase Admin service account and set `FIREBASE_SERVICE_ACCOUNT_JSON` to its JSON contents (one line), or configure Application Default Credentials.
5. Run:

```bash
npm install
npm run dev
```

The API runs at `http://localhost:4000`.

## Current endpoints
- `GET /health`
- `GET /api/players` — list permanent players
- `POST /api/players` — register a player (Firebase-authenticated admin)
- `POST /api/auctions` — create an auction (authenticated admin)
- `GET /api/auctions/:id` — get auction state; public read access is intended for spectators with the room code/link (room access hardening is a next step)
- `POST /api/auctions/:id/rounds/start` — admin starts the next round
- `POST /api/auctions/:id/bids` — captain bid (authenticated; captain/team authorization enforced)

For local development, send `x-dev-user-id` and `x-dev-role` headers. Example roles: `admin` or `captain`. This bypass is strictly for local development and must never be enabled in production. The starter intentionally does not yet include the React UI, production-grade invite-link security, or full transactional bid persistence. Those are next implementation milestones.

## Bid reserve rule
For a team with purse `P`, remaining slots `S` (including the player currently being bid on), and base price `B`:

`maximumBid = P - ((S - 1) * B)`

A bid is valid only when it is at least the current bid plus ₹20, does not exceed `maximumBid`, and the team has a remaining slot.

## Suggested next steps
1. Add Firebase sign-in screens in React.
2. Add admin/captain/spectator room UI.
3. Add MongoDB transactions or atomic conditional updates for simultaneous bids.
4. Add room-code access controls and reconnect/recovery behavior.
5. Add auction completion and historical squad views.


## React frontend (player registration milestone)

Open a second terminal:

```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173`. Keep the backend running in the first terminal at `http://localhost:4000`.

The current UI supports listing and registering players. The POST request uses the temporary local-development identity headers (`x-dev-user-id`, `x-dev-role`). Do not expose this setup to the public internet. Edit/deactivate and auction workflows are planned next.
