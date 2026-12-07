# Ogrini topish

Ogrini topish — rozilik bergan ishtirokchilarni yuz orqali tekshirishga mo'ljallangan Face Check veb-ilovasi. Ilova yuz profillarini shu qurilma brauzerida saqlaydi.

## Face Check'ni ishga tushirish

1. Copy `.env.example` to `.env`.
2. Set `APP_LOGIN`, an `APP_PASSWORD` (at least 8 characters), and a random `SESSION_SECRET` (at least 32 characters).
3. Run `npm install`, then `npm run dev`.
4. Open `http://localhost:5173`.

The Node server validates login credentials and signs an HttpOnly, SameSite session cookie. Do not commit `.env`; `.gitignore` excludes it. For a public deployment, use a Node.js host, set the three secrets in its environment, enable HTTPS, and set `COOKIE_SECURE=true` (or `NODE_ENV=production`).

The Face AI scanner uses Face API in the browser to compare a live camera frame with profiles that were enrolled with consent. Face profiles and descriptors remain in the browser's local storage; frames and profiles are not uploaded to this server. The Face API library and model files are downloaded from jsDelivr.

## Deploy to Render

1. Push this project to GitHub without `.env`, then create a new **Blueprint** in Render and connect the repository. Render reads `render.yaml` and creates the Node.js web service.
2. Set `APP_LOGIN`, `APP_PASSWORD`, and `SESSION_SECRET` when Render prompts for the secret environment variables. Use a strong password for the public deployment and a random secret of at least 32 characters.
3. Open the public `onrender.com` URL after the first deploy.

The free Render service may spin down after inactivity, so the first visit after a quiet period can take longer while it starts. Upgrade the service plan if it must remain continuously awake.
