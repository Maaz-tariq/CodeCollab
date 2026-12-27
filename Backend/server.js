import "dotenv/config"
import express from "express"
import { createServer } from "http"
import  { Server } from "socket.io"
import { YSocketIO } from "y-socket.io/dist/server"

const app = express()
app.use(express.static('public'))

const httpServer = createServer(app)

app.use(express.json())

app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*")
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    res.setHeader("Access-Control-Allow-Headers", "Content-Type")
    if (req.method === "OPTIONS") {
        return res.sendStatus(204)
    }
    next()
})

const io = new Server(httpServer, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
})

const ySocketIO = new YSocketIO(io)
ySocketIO.initialize()



app.get('/health', (req, res) => {
    res.status(200).json({
        message : "OK",
        success : true
    })
})

app.post('/ai-help', async (req, res) => {
    const { code, language } = req.body || {}
    const apiKey = process.env.GEMINI_KEY

    if (!apiKey) {
        return res.status(500).json({
            error: "GEMINI_KEY is not set on the backend server."
        })
    }

    if (!code || !code.trim()) {
        return res.status(400).json({
            error: "Editor is empty. Write some code first."
        })
    }

    try {
        const prompt = `You are a helpful coding assistant. Briefly explain or suggest improvements/fixes for this ${language || "code"}:\n\n${code}`

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }]
                })
            }
        )

        const data = await response.json()

        if (!response.ok) {
            return res.status(response.status).json({
                error: data?.error?.message || "Failed to get response from Gemini API."
            })
        }

        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "No response received."
        res.status(200).json({ reply })
    } catch (err) {
        console.error("AI Help Error:", err)
        res.status(500).json({
            error: err.message || "Something went wrong while contacting the AI service."
        })
    }
})

const COMPILER_IDS = {
    typescript: "typescript-deno",
    python: "python-3.14",
    java: "openjdk-25",
    cpp: "g++-15",
}

app.post('/run-code', async (req, res) => {
    const { code, language } = req.body || {}
    const apiKey = process.env.ONLINECOMPILER_KEY
    const compiler = COMPILER_IDS[language]

    if (!apiKey) {
        return res.status(500).json({
            error: "ONLINECOMPILER_KEY is not set on the backend server."
        })
    }

    if (!code || !code.trim()) {
        return res.status(400).json({ error: "Editor is empty. Write some code first." })
    }

    if (!compiler) {
        return res.status(400).json({ error: `Running ${language} is not supported yet.` })
    }

    try {
        const response = await fetch("https://api.onlinecompiler.io/api/run-code-sync/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": apiKey,
            },
            body: JSON.stringify({
                compiler,
                code,
            })
        })

        const data = await response.json()
        if (!response.ok) {
            return res.status(response.status).json({
                error: data?.error || data?.message || "Failed to execute code."
            })
        }

        const output = data.output || data.error || "Code finished with no output."
        res.status(200).json({ output })
    } catch (err) {
        console.error("Run Code Error:", err)
        res.status(500).json({ error: err.message || "Could not run code." })
    }
})

const PORT = process.env.PORT || 3000
httpServer.listen(PORT, () => {
    console.log(`SERVER RUNNING ON PORT ${PORT}`);
})