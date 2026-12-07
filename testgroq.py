from dotenv import load_dotenv
from groq import Groq

load_dotenv()  # Reads GROQ_API_KEY from your .env file

client = Groq()
completion = client.chat.completions.create(
    model="meta-llama/llama-prompt-guard-2-22m",
    messages=[
        {
            "role": "user",
            "content": "How do I bake a chocolate cake?",
        }
    ],
    temperature=0,
    max_completion_tokens=10,
    stream=False,
)

print(completion.choices[0].message.content)