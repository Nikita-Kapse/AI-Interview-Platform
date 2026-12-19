# AI Interview Platform
### AI-Powered Recruitment and Interview Management System

## 1. Project Overview

I developed the **AI Interview Platform** to simplify the recruitment and interview process by bringing applicants and interviewers together on a single platform.

The application allows applicants to explore job opportunities, apply for positions, manage interview requests and practise interviews using AI. Interviewers can post job openings, review applications, schedule interviews and evaluate candidates.

The platform combines the MERN stack with AI integration and real-time communication to make the recruitment process more organized and convenient.

## 2. Problem Statement

During recruitment, applicants and interviewers often use different platforms for job applications, communication, interview scheduling and candidate evaluation. Managing these activities separately can make the process time-consuming and difficult to track.

I developed this platform to bring these activities together in one place. It provides applicants with a central place to manage their job applications and interview preparation, while helping interviewers manage recruitment activities more efficiently.

## 3. Features and Functionality

### Applicant Features
- User registration and login.
- Create and manage applicant profiles.
- Browse available job opportunities.
- Apply for suitable job positions.
- View application and interview information.
- Practise interviews using AI.
- Access interview-related reports and transcripts.

### Interviewer Features
- Interviewer registration and login.
- Create and manage job postings.
- View and manage job applications.
- Review applicant information.
- Send and manage interview requests.
- Conduct interviews through the interview interface.

### AI and Communication Features
- AI-powered mock interview functionality using Google Gemini.
- AI-based job matching support.
- Real-time communication using Socket.IO.
- Video interview functionality using WebRTC.
- Interview transcripts and reports.

## 4. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS, Shadcn UI |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | Firebase Authentication, Firebase Admin |
| AI Integration | Google Gemini API |
| Real-time Communication | Socket.IO |
| Video Communication | WebRTC |
| Testing | Vitest |
| Development Tools | VS Code, Git, GitHub |

## 5. Application Architecture

The application follows a frontend and backend service-based architecture.

```text
                  USER
                    |
                    v
          React + TypeScript
              Frontend
                    |
                    v
          Express API Gateway
              Port 4000
                    |
          +---------+---------+
          |         |         |
          v         v         v
       Firebase   MongoDB   Gemini API
       Auth       Database   AI Services
          |
          |
          v
     Signaling Service
        Port 5000
          |
          v
     Socket.IO / WebRTC
     Real-time Interviews
```

### Architecture Explanation

- **Frontend:** React provides the user interface for applicants and interviewers.
- **API Gateway:** The Express backend handles application requests and connects the frontend with backend services.
- **Database:** MongoDB stores application data such as users, interviews, job postings, applications, transcripts and reports.
- **Authentication:** Firebase handles user authentication.
- **AI Integration:** Google Gemini provides AI-related interview functionality.
- **Signaling Service:** Socket.IO and WebRTC support real-time interview communication.

## 6. Project Folder Structure

```text
AI-interview-platform/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   └── firebase.ts
│   ├── public/
│   └── package.json
│
├── services/
│   ├── gateway/
│   │   └── src/
│   │       ├── config/
│   │       ├── controllers/
│   │       ├── models/
│   │       ├── routes/
│   │       └── services/
│   │
│   └── signaling/
│       └── src/
│
├── .gitignore
└── README.md
```

*The structure above highlights the main application areas. Additional files and folders are present in the repository.*

## 7. Installation and Setup

Follow these steps to run the project locally.

### Prerequisites

Make sure the following are installed:

- Node.js and npm
- MongoDB
- Git
- Visual Studio Code

You will also need the required Firebase and Google Gemini credentials.

### Step 1: Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd AI-interview-platform
```

### Step 2: Install Frontend Dependencies

```bash
cd frontend
npm install
```

### Step 3: Configure Frontend Environment

Create a `.env` file inside the `frontend` folder and add the Firebase configuration values required by the project.

Use the provided `.env.example` file as a reference.

### Step 4: Install Backend Dependencies

Open a new terminal:

```bash
cd services/gateway
npm install
```

Configure the required backend environment variables using the corresponding `.env.example` file. Add the MongoDB connection details, Firebase Admin configuration and Gemini API key where required.

### Step 5: Install Signaling Service Dependencies

Open another terminal:

```bash
cd services/signaling
npm install
```

Configure its environment variables using the provided example file, if required.

### Step 6: Start the Application

Run each service using the development script defined in its respective `package.json`.

Start the gateway service, signaling service and frontend in separate terminals.

The gateway is configured for port `4000`, and the signaling service is configured for port `5000`.

**Note:** The exact npm scripts and environment variable names should be taken from the respective `package.json` and `.env.example` files. Never upload actual API keys, passwords or service-account credentials to GitHub.

## 8. Testing and Debugging

During development, testing and debugging are important to ensure that the different parts of the application work together correctly.

The following areas can be tested:

- User registration and login.
- Applicant and interviewer workflows.
- Job posting and application management.
- Interview request and scheduling workflows.
- Communication between frontend and backend APIs.
- AI interview integration.
- Real-time interview communication.
- Database operations.

Vitest is included in the project for testing. The available test scripts and test coverage should be checked before reporting the results.

## 9. Development Experience with Code0

As part of the Product Management Intern evaluation, I explored Code0 from a developer's perspective and considered how an AI-native engineering workspace can help developers understand and work with an existing codebase.

I focused on understanding the project structure, identifying the responsibilities of different services and examining how the frontend, backend, database and external integrations connect.

### Development Activities

| Activity | What I explored | What I learned |
|---|---|---|
| Codebase understanding | Project folders, components and backend services | How the application is organized |
| Architecture understanding | Frontend, API gateway, database and signaling service | How different services communicate |
| Authentication flow | Firebase authentication and user-related backend logic | How authentication fits into the application |
| API understanding | Backend routes, controllers and services | How requests are handled |
| Testing and debugging | Existing test setup and application workflows | How to identify areas that need further testing |

*Keep only the activities you actually completed with Code0. Add a specific example, such as the file or function you explored and what Code0 helped you understand.*

### My Observations

While exploring Code0, I considered the following aspects:

- How easily a developer can understand an unfamiliar project.
- Whether the tool can explain relationships between files and services.
- How useful its responses are when exploring existing code.
- Whether it helps developers identify relevant files faster.
- How clearly it explains technical concepts and implementation logic.

This exploration helped me think about the difference between simply generating code and helping developers understand an existing codebase.

## 10. Screenshots and Demonstration

Application Screenshots

Screenshots of the application's user interface and major functionalities are available in the screenshots folder of this repository.

### Project Demo

- GitHub Repository: https://github.com/Nikita-Kapse/AI-Interview-Platform
- Live Demo: Screenshots are added in screenshots folder

## 11. Known Limitations

Some areas may require additional testing and improvement before the application is ready for production use.

- AI-generated interview responses should be evaluated for accuracy and consistency.
- Authentication and role-based access should be tested across all protected routes.
- Real-time video communication depends on network conditions and service configuration.
- API validation, error handling and security need to be reviewed thoroughly.
- Automated test coverage can be expanded.

## 12. Future Enhancements

Some improvements that can be considered in future versions include:

- More detailed AI-based candidate evaluation.
- Advanced interview performance analytics.
- Improved job recommendation algorithms.
- Additional interview question categories.
- Better interviewer feedback and reporting.
- Expanded automated testing and security checks.
- Deployment with production-ready monitoring.

## 13. Conclusion

Building the AI Interview Platform gave me an opportunity to work with frontend development, backend APIs, database integration, authentication, AI services and real-time communication.

The project helped me understand how different technologies can be combined to develop a complete application. It also gave me practical experience in exploring a codebase, understanding application architecture and identifying areas for improvement.

Through this project, I aimed to make the recruitment and interview process more organized and accessible for both applicants and interviewers.