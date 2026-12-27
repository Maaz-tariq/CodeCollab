# 💻 CodeCollab - Real-time collaboration code editor

A real-time collaborative code editor. Create a room, share the link, write code together, chat, run it and ask AI for help.

> **Deployment status: paused.** CodeCollab was deployed on AWS ECS Fargate. I stopped the live service to save my free AWS credits for bigger projects. Screenshots of the deployment are below.

<p align="center">
  <img src="./Images/LP.png" width="700" alt="CodeCollab landing page"/>
</p>

### Inside a room

<p align="center">
  <img src="./Images/app.png" width="700" alt="CodeCollab room running on AWS"/>
</p>

---

## 📌 Table of Contents

- [Architecture](#architecture)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Deployment](#deployment)
- [License](#license)

---

<a id="architecture"></a>
## 🗺 Architecture

![System architecture](Images/architecture.svg)

---

<a id="features"></a>
## ✨ Features

- Rooms with a shareable link and a live list of people
- Shared Monaco editor with live cursor selections, synced using Yjs
- Room chat
- Owner controls: remove users, ban from chat, review removal requests and close the room
- Run JavaScript in the browser, and TypeScript, Python, Java and C++ through OnlineCompiler.io
- AI help powered by Google Gemini
- Three themes: Paper, Graphite and Soft Brutalism

---

<a id="tech-stack"></a>
## 🛠 Tech Stack

| Part | Tools |
|---|---|
| Frontend | React, Vite, Tailwind CSS, Monaco Editor |
| Real-time sync | Yjs, y-socket.io, Socket.IO |
| Backend | Node.js, Express |
| APIs | Google Gemini, OnlineCompiler.io |
| Deployment | Docker, Amazon ECR, Amazon ECS (Fargate), CloudWatch |

---

<a id="project-structure"></a>
## 📁 Project Structure

```
CodeCollab/
├── Backend/          server.js, package.json
├── Frontend/         React + Vite app
├── images/           architecture diagram and screenshots
└── dockerfile
```

---

<a id="getting-started"></a>
## 🚀 Getting Started

Run it with Docker.

Create `Backend/.env` (no quotes around values):

```env
GEMINI_KEY=your_gemini_key
ONLINECOMPILER_KEY=your_onlinecompiler_key
```

Then run:

```bash
docker build -t codecollab .
docker run -p 3000:3000 --env-file Backend/.env codecollab
```

Open `http://localhost:3000`.

---

<a id="deployment"></a>
## ☁️ Deployment

1. A multi-stage Dockerfile builds the React frontend and serves it from the Express server.
2. The image is pushed to a private Amazon ECR repository.
3. An ECS service runs it on Fargate (0.25 vCPU, 0.5 GB) in Mumbai (`ap-south-1`).
4. A security group allows traffic on port 3000, and logs go to CloudWatch.

**What I learned:** Run and Ask AI first failed online because the frontend called `http://localhost:3000`. Switching to relative URLs fixed it.

### Proof of Deployment

#### Image in Amazon ECR
![ECR repository](Images/ecr.png)

#### ECS cluster
![ECS cluster](Images/ecs.png)

#### Running Fargate task
![ECS task](Images/task.png)

---

<a id="license"></a>
## 📄 License

MIT © [Maaz Tariq](https://github.com/Maaz-tariq)
