# Care Compass — AI-Powered Elderly Care Coordination

**Care Compass** is an AI-powered elderly care coordination platform designed to support elderly individuals living alone by making everyday care, medical coordination, and communication easier.

The platform aims to bridge the gap between elderly individuals and their distant family members through intelligent appointment management, personalized daily routine tracking, family updates, and a multilingual voice companion.

The goal is to create a supportive digital companion that helps seniors maintain their daily routines while keeping their families informed and connected.

---

## 🌟 Core Features

### 1. Smart Recurring Doctor Appointment Agent
An intelligent appointment coordination system that helps families manage recurring medical appointments.

- Reminds caregivers when a doctor's appointment needs to be arranged.
- Prepares appointment request emails.
- Asks the elderly person for confirmation before proceeding.
- Tracks consent, appointment requests, and doctor's responses.
- Keeps family members informed about appointment progress.

### 2. Personalized Daily Routine Tracking
A daily checklist that helps elderly individuals follow their personalized routines.

- Caregivers can create and manage recurring daily tasks.
- Seniors can mark tasks as completed through a simple interface.
- Completion timestamps are recorded.
- Daily reports summarize completed and missed tasks.
- Family members can stay informed about the elderly person's daily routine.

### 3. Multilingual Voice Companion & Assistance Agent
A conversational AI companion designed to make interaction easier for elderly individuals.

- Voice-based conversations with a friendly AI companion.
- Text-based interaction as an alternative.
- Initial language support for English, Hindi, and Bengali.
- A dedicated assistance mode for practical questions and help.
- Designed to provide accessible, natural, and safety-conscious interactions.

---

## 🏗️ Technology Stack

The project uses a modern web application architecture with a Python backend and AI service integrations.

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI |
| Database | SQLite, SQLAlchemy |
| Data Validation | Pydantic |
| Database Migrations | Alembic |
| Testing | Pytest |
| AI Integration | Pretrained LLM APIs and AI services (planned) |
| Speech Processing | Speech-to-Text and Text-to-Speech (planned) |
| Version Control | Git and GitHub |

---

## 🧠 Planned AI Architecture

The application is designed around a modular architecture where the frontend communicates with the Python backend, which coordinates database operations, application logic, and external AI services.

The planned AI integration includes:

- **Large Language Models (LLMs):** For natural, context-aware conversations.
- **Speech-to-Text (STT):** To convert spoken input into text.
- **Text-to-Speech (TTS):** To generate spoken responses.
- **Agent Logic:** To manage conversations, interpret user requests, and coordinate permitted application actions.
- **Safety Handling:** To recognize potentially urgent situations and guide users toward appropriate human or professional assistance.

The project will use pretrained models and APIs rather than training models from scratch.

---

## 🏛️ Project Architecture

```text
                 ┌──────────────────────┐
                 │     React Frontend   │
                 │                      │
                 │  Elderly User UI     │
                 │  Caregiver Dashboard│
                 └──────────┬───────────┘
                            │
                            ▼
                 ┌──────────────────────┐
                 │   FastAPI Backend    │
                 │                      │
                 │  API Routes          │
                 │  Business Logic      │
                 │  Authentication      │
                 └──────────┬───────────┘
                            │
                ┌───────────┴────────────┐
                ▼                        ▼
       ┌────────────────┐      ┌──────────────────┐
       │    Database    │      │  AI Services     │
       │                │      │                  │
       │  SQLite        │      │  LLM             │
       │  SQLAlchemy    │      │  STT             │
       │                │      │  TTS             │
       └────────────────┘      └──────────────────┘
```

*The diagram represents the intended architecture. AI service integrations are planned and are not yet functional.*

---

## 🚧 Development Status

Care Compass is currently under active development.

| Component | Status |
|---|---|
| Frontend prototype | Completed |
| Backend foundation | Completed |
| Backend feature implementation | Implemented; final review in progress |
| Historical report preservation | Under final implementation/review |
| Frontend–backend integration | Upcoming |
| LLM integration | Planned |
| Speech-to-Text integration | Planned |
| Text-to-Speech integration | Planned |
| Real email and notification integration | Planned |

The application is being developed incrementally, with each phase reviewed and tested before moving forward.

---

## 🔐 Privacy & Safety

Privacy and reliability are important considerations in this project.

- Secure authentication and access control.
- Protected caregiver and elderly user information.
- No exposure of API credentials in frontend code.
- Clear distinction between self-reported and independently verified task completion.
- Safety-conscious AI responses, especially for health-related or emergency situations.
- Human confirmation for sensitive actions such as appointment requests.

Care Compass is intended to support care coordination, not replace doctors, professional caregivers, or emergency services.

---

## 🎯 Project Vision

The long-term vision of Care Compass is to build a reliable, accessible, and intelligent elderly care coordination system that combines AI-powered assistance with practical everyday support.

By bringing together automation, conversational AI, and family coordination, the project aims to make independent living safer and more connected for elderly individuals.

---

**Built with the goal of making technology more accessible, supportive, and meaningful for everyday life.**