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

Cycle data stays in the browser. Export a backup from **More** if you want to restore it later.

## Tests

```bash
npm test
```

This is a calendar estimate. It is not medical advice and not a method of contraception.
