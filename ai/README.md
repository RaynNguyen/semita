# Local AI

Semita reads emails, busy-week messages and notes photos with one open model on this Mac: `mlx-community/Ministral-3-14B-Instruct-2512-4bit` (Apache-2.0). It needs an Apple silicon Mac. Without it, the rest of the app still works.

Set up once, from the repo root. The model is a download of several gigabytes:

```sh
python3.12 -m venv ai/.venv
ai/.venv/bin/pip install -r ai/requirements.txt
ai/.venv/bin/hf download mlx-community/Ministral-3-14B-Instruct-2512-4bit
```

Run `ai/serve.sh` next to `npm run dev`. It listens on 127.0.0.1:8010 only and runs offline; the app reaches it at `/ai`. Set `SEMITA_PYTHON` to use another Python. Stop it with Ctrl+C when you finish: while it runs, any web page open in your browser could send it requests, because mlx-vlm allows every origin.

The model only suggests. `src/ai/client.ts` checks its answers, and the student confirms before anything changes.

Accuracy: [RESULTS.md](RESULTS.md). To repeat it, run `node ai/eval/run.mjs tune`, `held` or `fresh` with the server running.
