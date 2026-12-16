# The trained model

A LoRA adapter (PEFT, rank 64) for Qwen3.5-4B, trained to validate a parsed dosing schedule (data format:
`dataset/train.jsonl`). The weights are on disk, not in git (340 MB):

`model/adaption_qwen3_5_4b_chitra_rx_indian_pharma_0a3462e4.tgz`

The file is a **Zstandard** tar despite its `.tgz` name. Keep your own backup: it is not on GitHub.

The backend calls it through a local llama.cpp server as an optional second opinion. Setup, settings, measurements
and limits are in [LOCAL_QWEN.md](LOCAL_QWEN.md). The earlier Kaggle-hosted server is no longer used.
