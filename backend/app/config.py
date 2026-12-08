import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
# Local runs read the repository's .env (GEMINI_API_KEY, ...). Real process
# environment variables keep priority, and a missing file is not an error.
load_dotenv(BASE_DIR.parent / ".env")

DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "ipl.duckdb"

# Allow overriding DB path via environment variable for Render persistent disk
DB_PATH = Path(os.getenv("DUCKDB_PATH", str(DB_PATH)))

RAW_MATCHES_DIR = DATA_DIR / "raw" / "matches"
SAMPLE_MATCHES_DIR = DATA_DIR / "sample_matches"

# Gemini API configuration
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# Adaptive AI Match Catch-Up
# Narrative model for the catch-up pipeline. 1.5 Flash is retired on the public
# Gemini API, so this defaults to a model that is currently available.
CATCHUP_GEMINI_MODEL = os.getenv("CATCHUP_GEMINI_MODEL", "gemini-3.5-flash-lite")
# Retired model ids are refused for new API keys; one retry keeps the card
# working when the configured default model is no longer served.
CATCHUP_GEMINI_FALLBACK_MODEL = os.getenv(
    "CATCHUP_GEMINI_FALLBACK_MODEL", "gemini-3.5-flash"
)

# Bounded generation latency so a slow model can never stall the live card.
CATCHUP_GEMINI_TIMEOUT_SECONDS = float(os.getenv("CATCHUP_GEMINI_TIMEOUT_SECONDS", "25"))

# Opt-in comparison only. These never select the production catch-up provider.
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
COMPARISON_GROQ_MODEL = os.getenv("COMPARISON_GROQ_MODEL", "openai/gpt-oss-120b")
COMPARISON_TIMEOUT_SECONDS = 30

# Manually saved viewing checkpoints (SQLite, standard library only).
CHECKPOINT_DB_PATH = Path(
    os.getenv("CHECKPOINT_DB_PATH", str(DATA_DIR / "checkpoints.sqlite"))
)

# Flagship demo; replay rules remain driven by each match's metadata.
DEFAULT_MATCH_ID = os.getenv("DEFAULT_MATCH_ID", "1529297")
DEMO_MATCH_ONLY = os.getenv("DEMO_MATCH_ONLY", "false").lower() == "true"
DEMO_ENTRY_OVER = int(os.getenv("DEMO_ENTRY_OVER", "18"))

# Optional local highlights, played only through mapped key moments.
HIGHLIGHTS_VIDEO_PATH = Path(os.getenv("HIGHLIGHTS_VIDEO_PATH", str(BASE_DIR.parent / "RCB VS MI Match - 54 Highlights IPL 2026 Bengaluru vs Mumbai Cri.mp4")))
