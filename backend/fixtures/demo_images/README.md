# Demo prescription images (DEMO_MODE=1)

Invented prescriptions, each labelled "DEMO - NOT A REAL PRESCRIPTION". Upload these files **byte for byte**:
`POST /extract` in demo mode finds the saved response by the SHA-256 of the exact uploaded bytes, so any
resize, recompression or re-photograph returns 404 (API_CONTRACT section 7).

| File | Saved response | Shows |
|---|---|---|
| demo_pharmacist.png | fixtures/prescription.json | 5 medicines: half dose, SOS, unreadable duration, QID |
| demo_patient.png | fixtures/prescription_patient.json | unclear lines, flagged values |

Rebuild: `python backend/scripts/make_demo_fixtures.py` (needs Pillow). New hashes must be committed with the images.

## Frontend

The frontend normally re-encodes uploads to a resized JPEG, which changes the bytes and gives a 404 in demo mode.
Build or run it with `VITE_DEMO_MODE=1` to send the chosen file untouched (`frontend/src/screens/Capture.tsx`):

    VITE_DEMO_MODE=1 npm run build      # or: VITE_DEMO_MODE=1 npm run dev
    DEMO_MODE=1 uvicorn app.main:app --port 8000     # from backend/
