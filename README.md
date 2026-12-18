# Yathramithra – Flask backend

## Setup
1. Firebase console → create project → enable **Authentication → Email/Password**, **Firestore**, **Storage**.
2. Project settings → Service accounts → *Generate new private key* → save as `serviceAccountKey.json` here.
3. Google Cloud console → enable **Places API, Geocoding API, Directions API**; create an API key.
4. `cp .env.example .env` and fill the values.
5. Run:
```
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py        # http://localhost:5000/api/health
```
Production: `gunicorn app:app`. Deploy `firestore.rules` with `firebase deploy --only firestore:rules`.

## Auth flow (password + OTP)
1. `POST /api/auth/register` {name,email,password,accept_privacy:true}
2. Frontend: Firebase JS SDK `signInWithEmailAndPassword` → `idToken = await user.getIdToken()`
3. `POST /api/auth/otp/request` (Bearer idToken) → 6-digit code emailed
4. `POST /api/auth/otp/verify` {otp} → OTP session valid for `OTP_SESSION_HOURS`
5. Every other endpoint needs `Authorization: Bearer <idToken>` + a verified OTP session.

## Endpoints
| Method | Path | Purpose |
|---|---|---|
| POST | /api/trips | {destination,days,budget,travellers,interests[],start_date} → AI plan |
| GET | /api/trips, /api/trips/<id> | list / view saved plans |
| POST | /api/trips/<id>/reschedule | weather check + AI reroute |
| GET | /api/explore/{hotels,restaurants,local_food,attractions,transport,atms}?destination=… or lat&lng |
| GET | /api/explore/nearby-destinations, /place/<id>, /weather, /route?origin&destination&mode |
| GET | /api/safety/emergency?lat&lng | hospitals, police, emergency numbers |
| GET | /api/safety/tips?destination= | AI safety tips |
| POST/GET/DELETE | /api/favorites, /api/reviews, /api/photos | saved items (photos: multipart `photo`) |

## Frontend snippet
```js
const API = "http://localhost:5000/api";
async function api(path, opts = {}) {
  const token = await firebase.auth().currentUser.getIdToken();
  const res = await fetch(API + path, { ...opts, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...opts.headers } });
  return res.json();
}
// plan a trip
api("/trips", { method: "POST", body: JSON.stringify({ destination: "Munnar", days: 3, budget: 20000, travellers: 2, interests: ["nature","food"] }) });
```
Show maps in the browser with the Google Maps JS API; decode `polyline` from `/explore/route` using the `geometry` library.

## Security notes
Keep keys in `.env` (never commit). Restrict the Maps key by API/HTTP referrer. OTPs are HMAC-hashed, expire in 5 min, 5 attempts max.
