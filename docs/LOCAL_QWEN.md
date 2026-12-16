# Local Qwen cross-check

The fine-tuned Qwen3.5-4B adapter runs on this laptop with llama.cpp. It is a second opinion only: the shorthand
parser stays authoritative. A disagreement or an unusable answer adds `needs_review` paths; it never changes a
value, clears a flag or approves a plan. Everything below was verified on 16 December 2026.

```
/extract -> Gemini reads the image -> shorthand parser -> local Qwen cross-check -> needs_review -> pharmacist
                                                         (llama-server, 127.0.0.1:8080)
```

## Files

| What | Where |
|---|---|
| Original adapter archive (Zstandard tar despite its name) | `<repo>\model\adaption_qwen3_5_4b_chitra_rx_indian_pharma_0a3462e4.tgz` |
| Extracted adapter (PEFT) | `C:\chitra-llm\best-checkpoint` |
| Converted adapter | `C:\chitra-llm\adapter.gguf` (GGUF LoRA, F16, 256 tensors, 170 MB) |
| Base model | `C:\chitra-llm\models\Qwen3.5-4B-Q4_K_M.gguf` (2,707,513,696 bytes) |
| llama.cpp b13304, Windows x64 CUDA 13.5 | `C:\chitra-llm\llama.cpp\llama-server.exe` |
| Start script | `C:\chitra-llm\start-chitra-llm.ps1` |

SHA-256: archive `bd780dcb279becc86c3389319201b8eb39158e5d003d4b49231e238d8786f757`,
base model `25082a7dd3776cc3c741c6347d3bd04523f05796607b3fbc32fa3a25dfa1418c`
(from [lmstudio-community/Qwen3.5-4B-GGUF](https://huggingface.co/lmstudio-community/Qwen3.5-4B-GGUF)).

## Base model compatibility

The adapter names `togethercomputer/Qwen3.5-4B` as its base (LoRA rank 64, alpha 128, task `CAUSAL_LM`, targets
`q/k/v/o_proj` and `gate/up/down_proj`, vision tower excluded). That repository is not publicly readable, so the
public `Qwen/Qwen3.5-4B` it mirrors was used. What was checked:

- text vocabulary (248,044) and merges identical; all 256 LoRA tensors match the base weight shapes;
- config differences are serialisation only;
- the adapter's tokenizer adds 7 audio tokens in unused slots, and its chat template drops one tool-calling guard.
  The server is started with the adapter's own `chat_template.jinja`.

Not checkable: whether Together's weights are byte-identical to the public ones.

## GPU

RTX 4060 Laptop (8 GB), driver 621.01. The llama.cpp build needs `cudart64_13.dll`, `cublas64_13.dll` and
`cublasLt64_13.dll` next to the executables; they come from the release asset
`cudart-llama-bin-win-cuda-13.5-x64.zip`. The CUDA Toolkit is not needed.

Server log: `offloaded 33/33 layers to GPU`, `loaded 256 tensors from lora file`. Context 4096, one slot.

## Start

```powershell
C:\chitra-llm\start-chitra-llm.ps1
```

It checks every file first and listens on `127.0.0.1:8080` only, with CORS limited to localhost. There is no API
key, so other programs on this laptop can call it. Stop with Ctrl+C. `-LogVerbosity 4` prints adapter loading and
offload lines. `http://127.0.0.1:8080/lora-adapters` lists the loaded adapter.

Endpoint: `POST http://127.0.0.1:8080/v1/chat/completions`. The backend sends the training system prompt, a JSON
user message (`raw_ocr_line`, `gemini_extraction`, `shorthand_draft`), `temperature 0`, and thinking switched off.

## Settings (`backend\.env`)

| Variable | Default when unset | Meaning |
|---|---|---|
| `LOCAL_QWEN_ENABLED` | off | `1` switches the cross-check on, `0` off |
| `LOCAL_QWEN_BASE_URL` | `http://127.0.0.1:8080/v1` | Server address |
| `LOCAL_QWEN_MODEL` | `local-qwen` | Model name sent in the request |
| `LOCAL_QWEN_TIMEOUT` | `15` | Seconds per request. Keep it low: the browser gives up on `/extract` after 60 s |
| `LOCAL_QWEN_COOLDOWN` | `30` | Seconds to skip the server after it fails |

Restart the backend after changing `.env`. No retries; requests are sent one at a time.

## What gets compared

Dose (morning, noon, night), meal, days, and drug name and form when both sides state one. Medicines that are
as-needed, QID, STAT or have no schedule are not sent: they are already flagged.

## When it fails

| Situation | Result |
|---|---|
| Server not running, timeout, HTTP error | Parser result unchanged, one warning in the log, no extra flags |
| Answer empty, cut off, not JSON or not a valid `MedicinePlan` | Values unchanged, `slots` flagged |

**An unavailable model is silent in the app.** The pharmacist sees no sign that the second check did not run; look
for `Qwen cross-check unavailable` in the backend log.

## Measured on this laptop

| Measure | Value |
|---|---|
| One cross-check | 2 to 3 s (median 2.6 s over 40 cases, max 3.2 s), about 48 tokens/s |
| VRAM in use, whole GPU | 1.0 GB before start, 4.1 GB loaded and during inference |
| Peak GPU use | 97 %, about 51 W |
| `/extract` including Gemini, demo images | 9 to 12 s |

40 random cases from `dataset/eval.jsonl` (fixed seed):

| | Valid `MedicinePlan` | All of morning, noon, night, meal, days, needs_review correct |
|---|---|---|
| Adapter on | 40/40 | 24/40 |
| Adapter off (LoRA scale 0) | 0/40 | 0/40 |

This is a small sample from the same generator as the training data, not evidence of accuracy on real prescriptions.

## Known limitations

- **It can miss a wrong draft.** With a draft saying "after food" for `1-0-0 AC`, the model echoed "after food"
  and nothing was flagged.
- **It is often over-cautious.** `x 1/12` is read as ambiguous, so `days` gets flagged on that common notation.
- The model's own `needs_review` opinion is ignored when its values match the parser's.
- `raw_ocr_line` and `gemini_extraction` are rebuilt from the reviewed reading, so the model cannot catch a drug name
  that was misread from the image.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `--list-devices` shows none | CUDA runtime DLLs missing from `C:\chitra-llm\llama.cpp` |
| Port 8080 in use | Another server is running; stop it or pass `-Port` and set `LOCAL_QWEN_BASE_URL` |
| No `chat/completions` lines in the backend log | `LOCAL_QWEN_ENABLED` is not `1`, the backend was not restarted, or `DEMO_MODE=1` (saved answers skip the review) |

## Tests

`pytest` uses mocked HTTP and needs no model. The real-model test is opt-in (from `backend\`, server running):

```powershell
$env:LOCAL_QWEN_LIVE="1"; ..\.venv\Scripts\python -m pytest tests\test_qwen_live.py -q; Remove-Item Env:LOCAL_QWEN_LIVE
```

## Rebuilding `adapter.gguf`

Uses the llama.cpp b13304 source in `C:\chitra-llm\source` and `C:\chitra-llm\.venv`; `base-config` holds the public
model's `config.json`.

```powershell
C:\chitra-llm\.venv\Scripts\python.exe C:\chitra-llm\source\llama.cpp-b13304\convert_lora_to_gguf.py C:\chitra-llm\best-checkpoint --base C:\chitra-llm\base-config --outfile C:\chitra-llm\adapter.gguf --outtype f16
```
