// --- Routing Logic ---
function showApp() {
    document.getElementById('landingView').style.display = 'none';
    document.getElementById('appView').style.display = 'block';
    window.scrollTo(0, 0);
}

function showLanding() {
    document.getElementById('appView').style.display = 'none';
    document.getElementById('landingView').style.display = 'block';
}

// --- Theme Toggle Logic ---
const themeToggle = document.getElementById('themeToggle');
const htmlEl = document.documentElement;

themeToggle.addEventListener('click', () => {
    const currentTheme = htmlEl.getAttribute('data-theme');
    if (currentTheme === 'light') {
        htmlEl.setAttribute('data-theme', 'dark');
        themeToggle.innerText = '☀️';
    } else {
        htmlEl.setAttribute('data-theme', 'light');
        themeToggle.innerText = '🌙';
    }
});

// --- File Upload Logic (.txt support) ---
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const textArea = document.getElementById('inputText');

// Highlight drop zone
dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});
dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
});
dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) {
        handleFile(e.dataTransfer.files[0]);
    }
});
fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) {
        handleFile(e.target.files[0]);
    }
});

// --- File Parsing Logic (.txt and .pdf support) ---
async function handleFile(file) {
    const textArea = document.getElementById('inputText');

    // Handle Plain Text Files
    if (file.type === "text/plain") {
        const reader = new FileReader();
        reader.onload = (e) => {
            textArea.value = e.target.result;
        };
        reader.readAsText(file);
    } 
    // Handle PDF Files
    else if (file.type === "application/pdf") {
        // Show a loading message in the text box while the PDF processes
        textArea.value = "Extracting text from PDF, please wait...";
        
        try {
            // Read the file as an ArrayBuffer
            const arrayBuffer = await file.arrayBuffer();
            
            // Load the PDF document using PDF.js
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            let fullText = "";
            
            // Loop through every page in the PDF
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();
                
                // Map the text items and join them into a readable string
                const pageText = textContent.items.map(item => item.str).join(' ');
                fullText += pageText + "\n\n";
            }
            
            // Put the final extracted text into the text box
            textArea.value = fullText.trim();
            
        } catch (error) {
            console.error("PDF Parsing Error:", error);
            textArea.value = "";
            alert("Failed to extract text. The PDF might be an image-based scan or corrupted.");
        }
    } 
    // Reject anything else
    else {
        alert("Unsupported file type. Please upload a standard .txt or .pdf document.");
    }
}

// --- Backend API Integration ---
async function summarize() {
    const text = textArea.value;
    const btn = document.getElementById("summarizeBtn");
    const resultBox = document.getElementById("resultBox");
    const output = document.getElementById("summaryOutput");

    if (!text.trim()) {
        alert("Please enter or upload some text to summarize.");
        return;
    }

    // Loading State
    btn.disabled = true;
    btn.innerText = "Processing via Dual-Attention...";
    resultBox.style.display = "none";

    try {
        // Calling your FastAPI Backend
        const response = await fetch("https://radas-lab-b.onrender.com/summarize", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
                text: text, 
                max_length: 200, 
                user_id: currentUser 
            })
        });

        const data = await response.json();

        if (response.ok) {
            output.innerText = data.summary;
            resultBox.style.display = "block";
        } else {
            alert("API Error: " + data.detail);
        }
    } catch (error) {
        console.error("Fetch Error:", error);
        alert("Connection failed. Is your FastAPI server (uvicorn) running?");
    } finally {
        btn.disabled = false;
        btn.innerText = "Summarize Document";
    }
}

// --- AUTHENTICATION STATE ---
let currentUser = localStorage.getItem("radas_user_id");
let currentUsername = localStorage.getItem("radas_username"); // Retrieves saved username
let authMode = "login"; 

// Check on load if logged in
window.onload = () => {
    if (currentUser) {
        updateNavForUser();
    }
};

// --- MODAL LOGIC ---
function openAuth(mode) {
    authMode = mode;
    document.getElementById("authTitle").innerText = mode === "login" ? "Log In" : "Sign Up";
    document.querySelector(".auth-switch").innerHTML = mode === "login" ? "Need an account? <span>Sign Up</span>" : "Already have an account? <span>Log In</span>";
    
    // Show username field ONLY during sign up
    const usernameInput = document.getElementById("authUsername");
    if(usernameInput) {
        usernameInput.style.display = mode === "signup" ? "block" : "none";
    }
    
    document.getElementById("authModal").style.display = "flex";
}

function closeAuth() { document.getElementById("authModal").style.display = "none"; }
function toggleAuthMode() { openAuth(authMode === "login" ? "signup" : "login"); }

// --- API LOGIN/SIGNUP ---
async function submitAuth() {
    const email = document.getElementById("authEmail").value;
    const password = document.getElementById("authPassword").value;
    
    // Safely get username value if the element exists
    const usernameEl = document.getElementById("authUsername");
    const username = usernameEl ? usernameEl.value : "";
    
    if(!email || !password) return alert("Please enter email and password.");
    if(authMode === "signup" && !username) return alert("Please enter a username.");

    const endpoint = authMode === "login" ? "/login" : "/signup";
    
    // Add username to payload only if signing up
    const payload = authMode === "login" ? { email, password } : { email, password, username };
    
    try {
        const res = await fetch(`https://radas-lab-b.onrender.com${endpoint}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        
        if (res.ok) {
            // Save user AND username to browser storage
            currentUser = data.user_id;
            currentUsername = data.username || "User"; // Fallback to "User" if null
            localStorage.setItem("radas_user_id", currentUser);
            localStorage.setItem("radas_username", currentUsername);
            
            alert(data.message);
            closeAuth();
            updateNavForUser();
        } else {
            alert(data.detail);
        }
    } catch (err) {
        console.error(err);
        alert("Server error. Is FastAPI running?");
    }
}

// --- UI UPDATES & LOGOUT ---
function updateNavForUser() {
    const navArea = document.getElementById("navAuthArea");
    if(navArea) {
        navArea.innerHTML = `
            <button id="themeToggle" class="icon-btn" onclick="location.reload()">🌙/☀️</button>
            <button class="btn text-btn" onclick="loadHistory()">My History</button>
            <button class="btn primary-btn" onclick="logout()">Log Out</button>
        `;
    }

    // Show the Welcome Message in the Hero Section
    const welcomeMsg = document.getElementById("welcomeMessage");
    if (welcomeMsg && currentUsername) {
        welcomeMsg.innerText = `Welcome back, ${currentUsername}!`;
        welcomeMsg.style.display = "block";
    }
}

function logout() {
    currentUser = null;
    currentUsername = null;
    localStorage.removeItem("radas_user_id");
    localStorage.removeItem("radas_username");
    location.reload(); 
}

// --- HISTORY LOGIC ---
async function loadHistory() {
    document.getElementById('landingView').style.display = 'none';
    document.getElementById('appView').style.display = 'none';
    document.getElementById('historyView').style.display = 'block';

    const historyList = document.getElementById("historyList");
    historyList.innerHTML = "<p>Loading history...</p>";

    try {
        const res = await fetch(`https://radas-lab-b.onrender.com/history/${currentUser}`);
        const data = await res.json();

        if (data.history.length === 0) {
            historyList.innerHTML = "<p>No summaries yet. Go summarize something!</p>";
            return;
        }

        historyList.innerHTML = ""; // Clear loading text
        data.history.forEach(item => {
            const date = new Date(item.created_at).toLocaleString();
            historyList.innerHTML += `
                <div class="history-item">
                    <h4>${date}</h4>
                    <p><strong>Input snippet:</strong> ${item.input_text.substring(0, 80)}...</p>
                    <p style="margin-top: 10px; color: var(--primary-color);"><strong>Summary:</strong> ${item.summary}</p>
                </div>
            `;
        });
    } catch (error) {
        historyList.innerHTML = "<p>Error loading history.</p>";
    }
}