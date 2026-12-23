# Secret Task

A private secret-mission game for one team. One host account creates logins for everyone; players sign in, privately choose the person they picked on paper (optionally uploading a photo of the slip), send anonymous tasks, and chat.

## Run

```bash
npm install
npm run dev        # development, http://localhost:3000
npm start          # build and run for real use
```

## Database

The app picks its storage automatically:

1. **MongoDB** if `MONGODB_URI` is set (recommended). Data goes in database `secret_task` (change with `MONGODB_DB`), collection `kv`.
2. Upstash Redis if `KV_REST_API_URL` and `KV_REST_API_TOKEN` are set.
3. Otherwise plain files in `data/` (local use only).

To use MongoDB locally, create `.env.local` containing `MONGODB_URI=mongodb+srv://...` and restart `npm run dev`.

The first time you open the app it asks you to create the **host account**.

## Deploy on Vercel

1. Create a free MongoDB Atlas cluster. Add a database user, and under **Network Access** allow `0.0.0.0/0` (Vercel has no fixed IP). Copy the connection string (Connect, Drivers).
2. In the Vercel project, Settings, Environment Variables: add `MONGODB_URI` with that string (include your user's password).
3. Deploy (or redeploy). Framework preset: Vite; the defaults are right.
4. Open your Vercel URL and create the host account yourself right away, before sharing the link.

Notes: the app checks for updates every 10 seconds, and your own actions show up instantly. Photos are shrunk to about 100 KB before upload and stored in the same database.

## Flow

1. **Host** opens **Team (host)** and adds each player. The app generates a user ID and password and gives you a message to send them privately.
2. **Players** sign in and choose their pick from the team list, optionally attaching a photo of their paper.
3. **Host** presses **Start game** once everyone has picked.
4. Players send anonymous missions to their person; recipients accept and complete them. Group chat is open to all.
5. **Host** presses **Reveal everyone** to show who picked whom (and the photos). **Reset game** starts a new round.

## Notes

- Passwords are hashed (scrypt). Nobody, including the host, can see who picked whom through the app before the reveal. Anyone who can open `data/db.json` can.
- Failed logins are delayed 1 second. Keep the link within your team.
- If two people act in the same instant, one action can occasionally be lost (for example a chat message). Just resend.
