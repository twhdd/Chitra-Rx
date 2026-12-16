# The trained model

## What it is

A LoRA adapter (PEFT, rank 64) for the base model `togethercomputer/Qwen3.5-4B`, for validating a parsed dosing
schedule (training data format: `dataset/train.jsonl`). The weights are on disk, not in git (340 MB):

`model/adaption_qwen3_5_4b_chitra_rx_indian_pharma_0a3462e4.tgz`

The file is a **Zstandard** tar despite its `.tgz` name. To unpack: `mkdir model\adapter; tar -xf <file> -C model\adapter`.
Keep your own backup: it is not on GitHub.

## How the app uses it

The backend calls the model served from a Kaggle notebook (`POST /generate`, `backend/app/qwen.py`). It is a second
opinion only: the shorthand parser stays authoritative, and a disagreement or an invalid answer only adds
`needs_review` flags. It cannot change a dose or approve a plan. With no URL set, the app works without it.

**Local inference is not implemented**, so the adapter file above is not loaded by this app. It would need the base
model download (several GB), `peft`, probably `bitsandbytes` (for an 8 GB GPU), and a small local server with the same
`/generate` contract. Whether the Kaggle notebook serves exactly this adapter has not been checked from this repository.

## Switching it on (`backend/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `KAGGLE_QWEN_URL` | empty (off) | Tunnel URL printed by the running notebook |
| `KAGGLE_QWEN_ENABLED` | `true` | `false` switches it off |
| `KAGGLE_QWEN_TIMEOUT` | `60` | Seconds per request |
| `KAGGLE_QWEN_MAX_RETRIES` | `1` | For connection errors, timeouts and 502/503/504 |
| `KAGGLE_QWEN_COOLDOWN` | `30` | Seconds to skip a service that just failed |

Run the notebook, copy the new `https://....trycloudflare.com` URL into `.env`, restart the backend, then check it
with an invented line (from `backend\`):

```powershell
$env:KAGGLE_QWEN_LIVE="1"; $env:KAGGLE_QWEN_URL="https://<tunnel>.trycloudflare.com"; ..\.venv\Scripts\python -m pytest tests\test_qwen_live.py -q
```

## Limits

- About 15 to 20 seconds per scheduled medicine, one request at a time. Leave it off for a live presentation.
- The tunnel is public, unauthenticated and temporary. Send no real patient data. Only medicine name, strength,
  dosing text and the parsed schedule are sent.
- When the notebook stops, the app logs `Qwen cross-check unavailable` and carries on unchanged.
- The Kaggle notebook itself is not in this repository.
