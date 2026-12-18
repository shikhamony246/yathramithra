# Yathramithra – frontend

Plain HTML, CSS and JavaScript (ES modules). No build step.

## Run
```
cd yathramithra-frontend
python -m http.server 5500     # or VS Code "Live Server" on port 5500
```
Open http://localhost:5500

* **Demo mode (default):** `js/config.js` has `DEMO: true`. No backend needed. Verification code is `123456`.
* **Real mode:** set `DEMO: false`, paste your Firebase web config, and keep the Flask backend running on port 5000
  (its `ALLOWED_ORIGINS` already allows port 5500).

## Flow
1. Yathramithra home → Create account / Sign in
2. Password → email OTP → account confirmed
3. Preferences (destination, days, travellers, budget, interests, pace) → AI plan with weather and reroute
