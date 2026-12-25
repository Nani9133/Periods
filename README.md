# Periods

Menstrual cycle tracker. Log period starts, see fertile days and ovulation, and get alerts.

Live site: [https://nani9133.github.io/Periods/](https://nani9133.github.io/Periods/)

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43149](http://127.0.0.1:43149).

## What it tracks

- Period start and end dates
- Daily flow, symptoms, and notes
- Estimated fertile window and ovulation day
- Next expected period
- Browser alerts for fertile days, ovulation, and the coming period

Predictions use logged cycle history when you have it, otherwise the cycle length you enter. Ovulation is estimated as cycle length minus the luteal phase (14 days by default). The fertile window is the five days before ovulation plus ovulation day.

Open the app with **Sign in with Google**. Each Google account keeps its own cycle log in this browser. Export a backup from **More** if you want to restore it later.

## Google sign-in

Sign-in uses Google Identity Services in the browser. Create a **Web application** OAuth client in [Google Cloud credentials](https://console.cloud.google.com/apis/credentials) and add these authorized JavaScript origins:

- `https://nani9133.github.io`
- `http://localhost`
- `http://localhost:43149`
- `http://127.0.0.1:43149`

Then build with the client ID:

```bash
NEXT_PUBLIC_GOOGLE_CLIENT_ID=YOUR_CLIENT_ID.apps.googleusercontent.com npm run build
```

The GitHub Pages workflow reads the same value from `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.

## Tests

```bash
npm test
```

This is a calendar estimate. It is not medical advice and not a method of contraception.
