import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from groq import Groq
from supabase import create_client, Client
from dotenv import load_dotenv
from typing import Optional

load_dotenv()

app = FastAPI(title="Context-Aware Summarization API")

@app.get("/")
async def root():
    return {"message": "RADASLab API is live and running!"}

# CORS setup for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_credentials=True,
    allow_headers=["*"],
)

# Init Groq & Supabase
groq_client = Groq(api_key=os.getenv("GROQ_API_KEY"))
supabase: Client = create_client(os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_KEY"))

# --- UPDATE YOUR DATA MODELS ---
class SummarizeRequest(BaseModel):
    text: str
    max_length: int = 200
    user_id: Optional[str] = None

# --- UPDATE YOUR AUTH MODEL ---
class AuthRequest(BaseModel):
    email: str
    password: str
    username: Optional[str] = None  # NEW: Add an optional username field

# --- UPDATED AUTHENTICATION ENDPOINTS ---
@app.post("/signup")
async def signup(req: AuthRequest):
    try:
        # We pass the username into Supabase's secure "user_metadata"
        response = supabase.auth.sign_up({
            "email": req.email, 
            "password": req.password,
            "options": {
                "data": { "username": req.username }
            }
        })
        return {"user_id": response.user.id, "username": req.username, "message": "Signup successful"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/login")
async def login(req: AuthRequest):
    try:
        response = supabase.auth.sign_in_with_password({"email": req.email, "password": req.password})
        
        # Extract the username from Supabase metadata (fallback to "User" just in case)
        username = response.user.user_metadata.get("username", "User")
        
        return {"user_id": response.user.id, "username": username, "message": "Login successful"}
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid email or password")
# --- UPDATED SUMMARIZE ENDPOINT ---
@app.post("/summarize")
async def summarize_text(req: SummarizeRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty")
    
    try:
        # Call Groq API
        chat_completion = groq_client.chat.completions.create(
            messages=[
                {"role": "system", "content": f"You are a highly advanced context-aware text summarizer. Summarize accurately. Keep it under {req.max_length} words."},
                {"role": "user", "content": req.text}
            ],
            model="llama-3.1-8b-instant", temperature=0.3
        )
        summary = chat_completion.choices[0].message.content

        # Save to Supabase (Now with user_id!)
        db_data = {
            "input_text": req.text,
            "summary": summary,
            "user_id": req.user_id # If they are logged in, this gets saved
        }
        supabase.table("summaries").insert(db_data).execute()

        return {"summary": summary, "status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# --- NEW HISTORY ENDPOINT ---
@app.get("/history/{user_id}")
async def get_history(user_id: str):
    try:
        # Fetch all summaries that belong specifically to this user
        response = supabase.table("summaries").select("*").eq("user_id", user_id).order("created_at", desc=True).execute()
        return {"history": response.data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))