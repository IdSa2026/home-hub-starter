# 🏠 Home Hub

A family hub for a kitchen touchscreen and everyone's phones: the family calendar, tasks and rewards, meal planning, recipes, the pantry, shopping lists, timers, a photo screensaver, a night clock and an hourly Australian bird chime.

This is your family's **own copy**. Everything you add lives in your own free Cloudflare account. No one else can see it, and it isn't connected to anyone else's Home Hub.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/IdSa2026/home-hub-starter)

## Setting it up (about 20 minutes)

You'll need:
- A computer (setting up is easier there than on a phone).
- An email address for each person who'll use Home Hub.
- A free **Cloudflare** account (the button helps you make one) and a free **GitHub** account (github.com → Sign up).

The full step-by-step guide, with what to click on each screen, is in **[DEPLOY.md](DEPLOY.md)**. In short:

1. **Press the Deploy to Cloudflare button above.** Sign in to (or create) your Cloudflare account, connect your GitHub account, and type **your email address** in `OWNER_EMAIL`. Leave the other boxes as they are and press **Deploy**. Cloudflare makes your copy, its database and its photo storage.
2. **Lock it to your family.** Turn on Cloudflare Access so only your family's email addresses can open it ([DEPLOY.md, step 2](DEPLOY.md#2-lock-it-to-your-family)). Until you do, Home Hub shows a page saying it isn't locked yet, and won't open.
3. **Open it and sign in** with your email. You'll be sent a code. Choose **Start fresh**, then add your family.
4. **Add the family's logins** and put Home Hub on the tablet and everyone's phones.

Optional extras, whenever you like: the AI meal planner and assistant, Google Calendar, Outlook calendar links, Philips Hue lights, phone alerts, and solar (Victron, EcoFlow).

## What it costs

Cloudflare's free plan covers a family easily. The only things that can cost money are photo storage beyond 10 GB, and the AI assistant if you add it (billed by Anthropic per use, cents per meal plan).

## Credits

The bird chime uses real recordings from Wikimedia Commons, credited in the app (Settings → Hourly bird chime → Recording credits). The Poppins font is used under the SIL Open Font Licence.
