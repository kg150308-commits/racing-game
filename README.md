# Apex Rush

A 3D time-trial racing game for the browser. Drive an open-wheel car for three laps around Neon Coast, a 12-corner circuit at dusk, and set your best time.

## Features

- Three timed laps with a countdown, boost and shortcut protection
- Sign up with a display name, email and password, or play as a guest
- Leaderboard that shows display names, never emails
- Engine sound that follows your speed

## Getting started

You need [Node.js](https://nodejs.org) (a current LTS version).

```bash
npm install
npm run dev
```

Open the address shown in the terminal.

## Controls

| Key | Action |
| --- | --- |
| W / Up arrow | Accelerate |
| S / Down arrow | Brake |
| A, D / Left, Right arrows | Steer |
| Shift | Boost |
| R | Reset onto the track |
| M | Mute or unmute |
| Esc | Pause or resume |

A keyboard is required. There are no touch controls yet.

## Online accounts (optional)

Without Supabase, accounts and lap times are saved only in the current browser.

To share them between players:

1. Create a project at [supabase.com](https://supabase.com).
2. Copy `.env.example` to `.env` and add your project URL and anon (publishable) key.
3. Run `supabase.sql` in the Supabase SQL editor.
4. In the Authentication settings, turn off **Confirm email** so new players can play straight away.
5. Restart `npm run dev`.

## Deploying to Vercel

Import the project into Vercel. If you use Supabase, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables, then deploy.

## Project structure

```
index.html       Screens and HUD
src/main.js      Game, track, car, login and leaderboard
src/style.css    Styling
supabase.sql     Database table and access rules
```

## Built with

Three.js, Supabase and Vite.

## Known limitations

- Lap times are recorded in the browser, so they can be faked.
- Accounts saved without Supabase are for local play, not real security.
- Signing up without Supabase needs `localhost` or an `https` address.