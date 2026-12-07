import os
from dotenv import load_dotenv
from google import genai

loaded = load_dotenv(override=True)
print("Loaded .env:", loaded, "| Key present:", bool(os.getenv("GEMINI_API_KEY")))

with genai.Client() as client:
    response = client.interactions.create(
        model="gemini-3.5-flash-lite",
        input="Explain TCP congestion control in one sentence.",
    )
    print(response.output_text)