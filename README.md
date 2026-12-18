# VPM Campus Simulator (Multiplayer)

Interactive 3D simulator of the VPM Jnanadweepa Campus (Thane West) built with Three.js, Vite, and a lightweight Node.js WebSocket multiplayer server.

## Features
- **Live Multiplayer**: See other players walking, sprinting, jumping, and sitting in the Computer Lab in real time with floating nametags.
- **Avatar Customization**: Choose your display name and shirt color on join (or anytime via Pause → Edit Avatar).
- **Campus Chat & Online Roster**: Press `Enter` to chat with everyone on campus and view the live online players list.
- **Free-Host Ready**: `server.js` serves both the built `dist/` static site and WebSocket `/ws` on the same port (`process.env.PORT`).

## Local Development

```bash
npm install
npm run dev
```

This starts both the WebSocket server (`http://localhost:3000`) and Vite dev server (`http://localhost:5173`) with `/ws` proxied automatically.

To test the production bundle locally:

```bash
npm run build
npm start
```

Then open `http://localhost:3000`.

## Deploying on a Free Web Hosting Service

### Render (Recommended, includes `render.yaml`)
1. Push this project to a GitHub repository.
2. In Render, click **New → Blueprint** (or **New → Web Service**), connect your repo, and select the **Free** plan.
3. Render automatically uses:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`

### Koyeb / Railway / Fly.io
- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`
- **Port**: Automatically reads `process.env.PORT` (defaults to `3000`).

### Optional Split Hosting
If you host the static frontend on Vercel/Netlify and the WebSocket backend on Render/Koyeb, set `VITE_WS_URL=wss://your-backend-host/ws` during the frontend build.
